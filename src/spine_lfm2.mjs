import { DurableObject } from "cloudflare:workers";
import wasmMod from "./lfm2.wasm";
import manifest from "./lfm2_manifest.json";
import { BpeTokenizer } from "./tokenizers.mjs";
import { decodeLobe, composeLobes, applyComposedDeltas, mintLobe } from "./lobe.mjs";
import { StreamCritic, benchmarkCriticKernel } from "./critic.mjs";

const H = 2048, FF = 8192, N_HEADS = 32, N_KV = 8, HDIM = 64, EPS = 1e-5, MAX_CTX = 1024;
const FREQ_BASE = 1000000.0;
const R2_PREFIX = "swarm/lfm2";
const LOBE_PREFIX = "soma/lobes";

async function streamR2IntoWasm(bucket, key, mem, base, expectedBytes) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const obj = await bucket.get(key);
      if (!obj) throw new Error(`R2 missing ${key}`);
      const reader = obj.body.getReader();
      let off = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        new Uint8Array(mem.buffer, base + off, value.byteLength).set(value);
        off += value.byteLength;
      }
      if (off !== expectedBytes) throw new Error(`Short read ${key}: ${off} != ${expectedBytes}`);
      return off;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

function splitmix32Uniform(seed) {
  let z = (seed + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  z = (z ^ (z >>> 16)) >>> 0;
  return (z + 1) / 4294967297;
}

// Single-pass logit scan after sparse .lobe bias injection:
// returns exact top1, top2, argmaxLocal, sumExp, sumExpD, plus exact
// multi-shard Gumbel-max sample (sampledVal, sampledLocal) when temperature > 0.
export function scanHeadLogitsWithMargin(lview, biasIds, biasVals, sampleOpts = null) {
  const nB = biasIds ? biasIds.length : 0;
  for (let i = 0; i < nB; i++) {
    const idx = biasIds[i];
    if (idx < lview.length) lview[idx] += biasVals[i];
  }

  const allowed = sampleOpts && Array.isArray(sampleOpts.allowedLocalIds) ? sampleOpts.allowedLocalIds : null;
  if (allowed && allowed.length === 0) {
    return { maxVal: -Infinity, secondMaxVal: -Infinity, argmaxLocal: 0, sampledVal: -Infinity, sampledLocal: 0, sumExp: 0, sumExpD: 0 };
  }
  let maxVal = -Infinity;
  let secondMaxVal = -Infinity;
  let argmaxLocal = 0;
  if (allowed) {
    for (let k = 0; k < allowed.length; k++) {
      const i = allowed[k];
      if (i < 0 || i >= lview.length) continue;
      const v = lview[i];
      if (v > maxVal) {
        secondMaxVal = maxVal;
        maxVal = v;
        argmaxLocal = i;
      } else if (v > secondMaxVal) {
        secondMaxVal = v;
      }
    }
    let sumExp = 0, sumExpD = 0;
    for (let k = 0; k < allowed.length; k++) {
      const i = allowed[k];
      if (i < 0 || i >= lview.length) continue;
      const d = lview[i] - maxVal;
      if (d > -20) { const e = Math.exp(d); sumExp += e; sumExpD += e * d; }
    }
    const allowedScores = {};
    for (let k = 0; k < allowed.length; k++) { const i = allowed[k]; if (i >= 0 && i < lview.length) allowedScores[i] = +lview[i].toFixed(4); }
    return { maxVal, secondMaxVal, argmaxLocal, sampledVal: maxVal, sampledLocal: argmaxLocal, sumExp, sumExpD, allowedScores };
  }
  for (let i = 0; i < lview.length; i++) {
    const v = lview[i];
    if (v > maxVal) {
      secondMaxVal = maxVal;
      maxVal = v;
      argmaxLocal = i;
    } else if (v > secondMaxVal) {
      secondMaxVal = v;
    }
  }

  const temp = sampleOpts && Number(sampleOpts.temperature) > 0 ? Number(sampleOpts.temperature) : 0;
  const seed = sampleOpts && Number.isFinite(Number(sampleOpts.seed)) ? (Number(sampleOpts.seed) >>> 0) : 0;
  const rowStart = sampleOpts && Number.isFinite(Number(sampleOpts.rowStart)) ? (Number(sampleOpts.rowStart) >>> 0) : 0;
  const cutoff = temp > 0 ? maxVal - 12 * temp : Infinity;
  let sampledVal = -Infinity;
  let sampledLocal = argmaxLocal;

  let sumExp = 0;
  let sumExpD = 0;
  for (let i = 0; i < lview.length; i++) {
    const v = lview[i];
    const d = v - maxVal;
    if (d > -20) {
      const e = Math.exp(d);
      sumExp += e;
      sumExpD += e * d;
    }
    if (temp > 0 && v >= cutoff) {
      const u = splitmix32Uniform((seed ^ Math.imul((rowStart + i) >>> 0, 0x9e3779b1)) >>> 0);
      const g = -Math.log(-Math.log(u));
      const score = (v / temp) + g;
      if (score > sampledVal) {
        sampledVal = score;
        sampledLocal = i;
      }
    }
  }
  return { maxVal, secondMaxVal, argmaxLocal, sumExp, sumExpD, sampledVal, sampledLocal };
}

class LfmTrunkBase extends DurableObject {
  constructor(ctx, env, shardName) {
    super(ctx, env);
    this.env = env;
    this.shardName = shardName;
    this.ready = null;
  }

  async ensureLoaded() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      const t0 = performance.now();
      const meta = manifest.trunks[this.shardName];
      const inst = await WebAssembly.instantiate(wasmMod, {});
      this.e = (inst.instance || inst).exports;
      this.mem = this.e.memory;
      this.top = (this.e.__heap_base.value + 63) & ~63;

      const stateReserve = meta.kind === "attn" ? (MAX_CTX * N_KV * HDIM * 4 * 2) : (2 * H * 4);
      const reserve = meta.total_bytes + stateReserve + 512 * 1024;
      const need = this.top + reserve - this.mem.buffer.byteLength;
      if (need > 0) this.mem.grow(Math.ceil(need / 65536));

      this.base = this.alloc(meta.total_bytes);
      const off = await streamR2IntoWasm(this.env.SHARDS, `${R2_PREFIX}/${this.shardName}.bin`, this.mem, this.base, meta.total_bytes);

      this.meta = meta;
      if (meta.kind === "attn") {
        this.kvK = this.alloc(MAX_CTX * N_KV * HDIM * 4);
        this.kvV = this.alloc(MAX_CTX * N_KV * HDIM * 4);
        this.q = this.alloc(N_HEADS * HDIM * 4);
        this.k = this.alloc(N_KV * HDIM * 4);
        this.v = this.alloc(N_KV * HDIM * 4);
        this.attnOut = this.alloc(N_HEADS * HDIM * 4);
        this.scores = this.alloc(MAX_CTX * 4);
      } else {
        this.convState = this.alloc(2 * H * 4);
        this.bcx = this.alloc(3 * H * 4);
        this.convGated = this.alloc(H * 4);
      }
      this.x = this.alloc(H * 4);
      this.xn = this.alloc(H * 4);
      this.opOut = this.alloc(H * 4);
      this.gate = this.alloc(FF * 4);
      this.up = this.alloc(FF * 4);
      this.ffnAct = this.alloc(FF * 4);
      this.ffnOut = this.alloc(H * 4);

      this.wasmMib = this.mem.buffer.byteLength / 1048576;
      this.loadMs = performance.now() - t0;
      this.r2Bytes = off;
      return { shard: this.shardName, kind: meta.kind, wasmMib: this.wasmMib, loadMs: this.loadMs, r2Bytes: off };
    })();
    return this.ready;
  }

  alloc(n) {
    const p = this.top;
    this.top = (this.top + n + 63) & ~63;
    const need = this.top - this.mem.buffer.byteLength;
    if (need > 0) this.mem.grow(Math.ceil(need / 65536));
    return p;
  }

  f32(p, n) { return new Float32Array(this.mem.buffer, p, n); }

  async wake() {
    const wasLoaded = this.ready !== null;
    const info = await this.ensureLoaded();
    return { ...info, wasCold: !wasLoaded };
  }

  async reset() {
    await this.ensureLoaded();
    if (this.meta.kind === "shortconv") this.f32(this.convState, 2 * H).fill(0);
    return { ok: true, wasmMib: this.wasmMib };
  }

  runLayerAt(pos) {
    const e = this.e;
    const T = this.meta.tensors;
    const ptr = (nm) => this.base + T[nm].off;
    const typ = (nm) => T[nm].type;

    e.rmsnorm(this.x, ptr("attn_norm.weight"), this.xn, H, EPS);
    if (pos === 0 && this.meta.kind === "shortconv") this.f32(this.convState, 2 * H).fill(0);
    if (this.meta.kind === "shortconv") {
      e.matmul_dispatch(typ("shortconv.in_proj.weight"), ptr("shortconv.in_proj.weight"), this.xn, this.bcx, 3 * H, H);
      e.shortconv_step(this.bcx, ptr("shortconv.conv.weight"), this.convState, this.convGated, H);
      e.matmul_dispatch(typ("shortconv.out_proj.weight"), ptr("shortconv.out_proj.weight"), this.convGated, this.opOut, H, H);
    } else {
      e.matmul_dispatch(typ("attn_q.weight"), ptr("attn_q.weight"), this.xn, this.q, N_HEADS * HDIM, H);
      e.matmul_dispatch(typ("attn_k.weight"), ptr("attn_k.weight"), this.xn, this.k, N_KV * HDIM, H);
      e.matmul_dispatch(typ("attn_v.weight"), ptr("attn_v.weight"), this.xn, this.v, N_KV * HDIM, H);
      for (let h = 0; h < N_HEADS; h++) e.rmsnorm(this.q + h * HDIM * 4, ptr("attn_q_norm.weight"), this.q + h * HDIM * 4, HDIM, EPS);
      for (let h = 0; h < N_KV; h++) e.rmsnorm(this.k + h * HDIM * 4, ptr("attn_k_norm.weight"), this.k + h * HDIM * 4, HDIM, EPS);
      e.rope_neox(this.q, N_HEADS, HDIM, pos, FREQ_BASE);
      e.rope_neox(this.k, N_KV, HDIM, pos, FREQ_BASE);
      const kvOff = pos * N_KV * HDIM * 4;
      this.f32(this.kvK + kvOff, N_KV * HDIM).set(this.f32(this.k, N_KV * HDIM));
      this.f32(this.kvV + kvOff, N_KV * HDIM).set(this.f32(this.v, N_KV * HDIM));
      e.attn_gqa_step(this.q, this.kvK, this.kvV, this.attnOut, pos, N_HEADS, N_KV, HDIM, 1.0 / Math.sqrt(HDIM), this.scores);
      e.matmul_dispatch(typ("attn_output.weight"), ptr("attn_output.weight"), this.attnOut, this.opOut, H, N_HEADS * HDIM);
    }
    e.vec_add(this.x, this.opOut, H);
    e.rmsnorm(this.x, ptr("ffn_norm.weight"), this.xn, H, EPS);
    e.matmul_dispatch(typ("ffn_gate.weight"), ptr("ffn_gate.weight"), this.xn, this.gate, FF, H);
    e.matmul_dispatch(typ("ffn_up.weight"), ptr("ffn_up.weight"), this.xn, this.up, FF, H);
    e.swiglu(this.gate, this.up, this.ffnAct, FF);
    e.matmul_dispatch(typ("ffn_down.weight"), ptr("ffn_down.weight"), this.ffnAct, this.ffnOut, H, FF);
    e.vec_add(this.x, this.ffnOut, H);
    if (this.meta.has_output_norm) {
      e.rmsnorm(this.x, this.base + this.meta.output_norm.off, this.x, H, EPS);
    }
  }

  async forward(xBuf, pos) {
    await this.ensureLoaded();
    const t0 = performance.now();
    this.f32(this.x, H).set(new Float32Array(xBuf));
    const tc0 = performance.now();
    this.runLayerAt(pos);
    const computeMs = performance.now() - tc0;
    const outArr = new Float32Array(H);
    outArr.set(this.f32(this.x, H));
    return { x: outArr.buffer, computeMs, totalMs: performance.now() - t0, wasmMib: this.wasmMib };
  }

  async forwardBatch(xBuf, startPos, count) {
    await this.ensureLoaded();
    const t0 = performance.now();
    const inp = new Float32Array(xBuf);
    const out = new Float32Array(count * H);
    let computeMs = 0;
    for (let i = 0; i < count; i++) {
      this.f32(this.x, H).set(inp.subarray(i * H, (i + 1) * H));
      const tc0 = performance.now();
      this.runLayerAt(startPos + i);
      computeMs += performance.now() - tc0;
      out.set(this.f32(this.x, H), i * H);
    }
    return { x: out.buffer, computeMs, totalMs: performance.now() - t0, wasmMib: this.wasmMib };
  }
}

class LfmHeadBase extends DurableObject {
  constructor(ctx, env, shardName) {
    super(ctx, env);
    this.env = env;
    this.shardName = shardName;
    this.ready = null;
    this.lobeBiasCache = new Map();
    this.activeLobeName = "base";
    this.activeBiasIds = null;
    this.activeBiasVals = null;
  }

  async ensureLoaded() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      const t0 = performance.now();
      const meta = manifest.heads[this.shardName];
      const inst = await WebAssembly.instantiate(wasmMod, {});
      this.e = (inst.instance || inst).exports;
      this.mem = this.e.memory;
      this.top = (this.e.__heap_base.value + 63) & ~63;

      const reserve = meta.total_bytes + meta.rows * 4 + 131072;
      const need = this.top + reserve - this.mem.buffer.byteLength;
      if (need > 0) this.mem.grow(Math.ceil(need / 65536));

      this.base = this.alloc(meta.total_bytes);
      const off = await streamR2IntoWasm(this.env.SHARDS, `${R2_PREFIX}/${this.shardName}.bin`, this.mem, this.base, meta.total_bytes);

      this.meta = meta;
      this.x = this.alloc(H * 4);
      this.logits = this.alloc(meta.rows * 4);
      this.summary = this.alloc(16);
      this.wasmMib = this.mem.buffer.byteLength / 1048576;
      this.loadMs = performance.now() - t0;
      this.r2Bytes = off;
      return { shard: this.shardName, wasmMib: this.wasmMib, loadMs: this.loadMs, r2Bytes: off };
    })();
    return this.ready;
  }

  alloc(n) {
    const p = this.top;
    this.top = (this.top + n + 63) & ~63;
    const need = this.top - this.mem.buffer.byteLength;
    if (need > 0) this.mem.grow(Math.ceil(need / 65536));
    return p;
  }

  f32(p, n) { return new Float32Array(this.mem.buffer, p, n); }

  async wake() {
    const wasLoaded = this.ready !== null;
    const info = await this.ensureLoaded();
    return { ...info, wasCold: !wasLoaded };
  }

  // Hot-swap sparse logit bias table inside the head DO without touching frozen weights.
  async setLobeBiases(lobeName, localIdsBuf, valuesBuf) {
    await this.ensureLoaded();
    if (!lobeName || lobeName === "base") {
      this.activeLobeName = "base";
      this.activeBiasIds = null;
      this.activeBiasVals = null;
      return { ok: true, lobe: "base", nBiases: 0, cached: true };
    }
    if (localIdsBuf && valuesBuf) {
      const ids = new Uint32Array(localIdsBuf);
      const vals = new Float32Array(valuesBuf);
      this.lobeBiasCache.set(lobeName, { ids, vals });
      this.activeLobeName = lobeName;
      this.activeBiasIds = ids;
      this.activeBiasVals = vals;
      return { ok: true, lobe: lobeName, nBiases: ids.length, cached: false };
    }
    const hit = this.lobeBiasCache.get(lobeName);
    if (hit) {
      this.activeLobeName = lobeName;
      this.activeBiasIds = hit.ids;
      this.activeBiasVals = hit.vals;
      return { ok: true, lobe: lobeName, nBiases: hit.ids.length, cached: true };
    }
    return { ok: false, error: `lobe ${lobeName} not cached in ${this.shardName}` };
  }

  async embed(tokenId) {
    await this.ensureLoaded();
    const local = tokenId - this.meta.row_start;
    this.e.dequant_row_q6_k(this.base, local, H, this.x);
    const out = new Float32Array(H);
    out.set(this.f32(this.x, H));
    return { x: out.buffer, wasmMib: this.wasmMib };
  }

  async embedBatch(tokenIds) {
    await this.ensureLoaded();
    const out = new Float32Array(tokenIds.length * H);
    for (let i = 0; i < tokenIds.length; i++) {
      const local = tokenIds[i] - this.meta.row_start;
      this.e.dequant_row_q6_k(this.base, local, H, this.x);
      out.set(this.f32(this.x, H), i * H);
    }
    return { x: out.buffer, wasmMib: this.wasmMib };
  }

  async project(xBuf, sampleOpts = null) {
    await this.ensureLoaded();
    const t0 = performance.now();
    this.f32(this.x, H).set(new Float32Array(xBuf));
    const tc0 = performance.now();
    this.e.head_logits_summary_q6k(this.base, this.x, this.meta.rows, H, this.logits, this.summary);
    const computeMs = performance.now() - tc0;
    const lview = this.f32(this.logits, this.meta.rows);
    const scan = scanHeadLogitsWithMargin(
      lview,
      this.activeBiasIds,
      this.activeBiasVals,
      sampleOpts ? { ...sampleOpts, rowStart: this.meta.row_start } : null,
    );
    return {
      maxVal: scan.maxVal,
      secondMaxVal: scan.secondMaxVal,
      argmaxId: this.meta.row_start + scan.argmaxLocal,
      sampledVal: scan.sampledVal,
      sampledId: this.meta.row_start + scan.sampledLocal,
      sumExp: scan.sumExp,
      sumExpD: scan.sumExpD,
      allowedScores: scan.allowedScores || null,
      computeMs,
      totalMs: performance.now() - t0,
      wasmMib: this.wasmMib,
      activeLobe: this.activeLobeName,
    };
  }
}

export class LfmTrunk0DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-0"); } }
export class LfmTrunk1DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-1"); } }
export class LfmTrunk2DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-2"); } }
export class LfmTrunk3DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-3"); } }
export class LfmTrunk4DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-4"); } }
export class LfmTrunk5DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-5"); } }
export class LfmTrunk6DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-6"); } }
export class LfmTrunk7DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-7"); } }
export class LfmTrunk8DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-8"); } }
export class LfmTrunk9DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-9"); } }
export class LfmTrunk10DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-10"); } }
export class LfmTrunk11DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-11"); } }
export class LfmTrunk12DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-12"); } }
export class LfmTrunk13DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-13"); } }
export class LfmTrunk14DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-14"); } }
export class LfmTrunk15DO extends LfmTrunkBase { constructor(c, e) { super(c, e, "trunk-15"); } }
export class LfmHead0DO extends LfmHeadBase { constructor(c, e) { super(c, e, "head-0"); } }
export class LfmHead1DO extends LfmHeadBase { constructor(c, e) { super(c, e, "head-1"); } }

function formatLfm2WithSystem(systemPrompt, userPrompt) {
  if (systemPrompt && systemPrompt.trim()) {
    return `<|im_start|>system\n${systemPrompt.trim()}<|im_end|>\n<|im_start|>user\n${userPrompt}<|im_end|>\n<|im_start|>assistant\n`;
  }
  return `<|im_start|>user\n${userPrompt}<|im_end|>\n<|im_start|>assistant\n`;
}

// The spine counts as ready this long after all 19 DOs last answered.
const SPINE_READY_MS = 60_000;

export class LfmCoordDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    this.tok = null;
    this.queue = Promise.resolve();
    this.lobeCache = new Map();
    this.activeLobeName = "base";
    this.activeLobe = null;
    this.deltaScratch = new Float32Array(16);
    this.inFlight = 0;
    this.lastOkAt = 0;
    this.lastFailed = false;
    this.lastRun = null;
  }

  // Read-only and in-memory: never wakes trunk/head DOs, so it is safe to poll.
  status() {
    const spine = this.inFlight > 0 ? "busy"
      : this.lastFailed ? "error"
      : Date.now() - this.lastOkAt < SPINE_READY_MS ? "ready" : "idle";
    return {
      stack: this.activeLobeName === "base" ? [] : this.activeLobeName.split("+"),
      spine,
      dosTotal: 19,
      tokPerSec: this.lastRun?.tokPerSec,
      latencyMs: this.lastRun?.totalMs,
      adapterBytes: this.activeLobe?.totalBytes ?? 0,
    };
  }

  async track(work) {
    this.inFlight++;
    try {
      const result = await work();
      this.lastOkAt = Date.now();
      this.lastFailed = false;
      return result;
    } catch (e) {
      this.lastFailed = true;
      this.lastRun = null;
      throw e;
    } finally {
      this.inFlight--;
    }
  }

  getStubs() {
    const trunks = [];
    for (let i = 0; i < 16; i++) {
      const ns = this.env[`LFM_TRUNK_${i}`];
      trunks.push(ns.get(ns.idFromName(`trunk-${i}`)));
    }
    const heads = [
      this.env.LFM_HEAD_0.get(this.env.LFM_HEAD_0.idFromName("head-0")),
      this.env.LFM_HEAD_1.get(this.env.LFM_HEAD_1.idFromName("head-1")),
    ];
    return { trunks, heads };
  }

  async ensureTok() {
    if (this.tok) return this.tok;
    const obj = await this.env.SHARDS.get(`${R2_PREFIX}/tokenizer.json`);
    if (!obj) throw new Error(`R2 missing ${R2_PREFIX}/tokenizer.json`);
    const data = await obj.json();
    this.tok = new BpeTokenizer(data);
    return this.tok;
  }

  wakeAll() {
    return this.track(() => this.wakeSpine());
  }

  async wakeSpine() {
    const t0 = performance.now();
    const S = this.getStubs();
    const [res] = await Promise.all([
      Promise.all([...S.trunks.map(t => t.wake()), ...S.heads.map(h => h.wake())]),
      this.ensureTok(),
    ]);
    return {
      spine: "lfm2-1.2b-frozen",
      dosTotal: 19,
      wasCold: res.some(r => r.wasCold),
      wakeMs: Math.round(performance.now() - t0),
      maxWasmMib: +Math.max(...res.map(r => r.wasmMib)).toFixed(2),
      activeLobe: this.activeLobeName,
      cachedLobes: [...this.lobeCache.keys()],
    };
  }

  async benchCritic(iterations = 10000) {
    const it = Math.max(1000, Math.min(Number(iterations) || 10000, 100000));
    return benchmarkCriticKernel(it, H);
  }

  async fetchLobeFromR2(id) {
    const keys = [`lobe/cartridges/${id}.lobe`, `${LOBE_PREFIX}/${id}.lobe`];
    for (const key of keys) {
      const obj = await this.env.SHARDS.get(key);
      if (obj) {
        const ab = await obj.arrayBuffer();
        return { decoded: decodeLobe(new Uint8Array(ab)), r2Key: key };
      }
    }
    throw new Error(`R2 missing .lobe cartridge: ${id}`);
  }

  async mintAndStore(opts = {}) {
    await this.ensureTok();
    const minted = await mintLobe({ ...opts, tokenizer: this.tok });
    const r2Key = `lobe/cartridges/${minted.lobeId}.lobe`;
    await this.env.SHARDS.put(r2Key, minted.binary, {
      httpMetadata: { contentType: "application/octet-stream" },
      customMetadata: {
        lobeId: minted.lobeId,
        sha256: minted.sha256,
        crc32: minted.crc32,
        spine: minted.spine,
        spineHash: minted.spineHash,
        task: String(opts.task || "").slice(0, 200),
      },
    });
    const decoded = decodeLobe(minted.binary);
    this.lobeCache.set(minted.lobeId, decoded);
    return {
      ok: true,
      lobeId: minted.lobeId,
      sha256: minted.sha256,
      bytes: minted.bytes,
      crc32: minted.crc32,
      spine: minted.spine,
      spineHash: minted.spineHash,
      r2Key,
      manifest: minted.manifest,
    };
  }

  // Mount & compose 1..N .lobe cartridges on the same frozen 19-DO spine.
  async swapLobe(lobeOrList = "base", opts = {}) {
    const t0 = performance.now();
    const rawList = Array.isArray(lobeOrList)
      ? lobeOrList
      : String(lobeOrList || "base").split("+").map(x => x.trim()).filter(Boolean);
    const list = rawList.filter(x => x && x !== "base");
    if (list.length > 4) {
      throw new Error("cannot stack more than 4 cartridges at once");
    }
    const stackKey = list.length ? list.join("+") : "base";
    const forceReload = Boolean(opts.forceReload);
    const S = this.getStubs();

    if (!list.length) {
      if (this.activeLobeName === "base" && !forceReload) {
        return {
          lobe: "base",
          stack: [],
          source: "already_active",
          swapMs: +(performance.now() - t0).toFixed(2),
          bytes: 0,
          dosTouched: 0,
        };
      }
      await Promise.all(S.heads.map(h => h.setLobeBiases("base", null, null)));
      this.activeLobeName = "base";
      this.activeLobe = null;
      return {
        lobe: "base",
        stack: [],
        source: "reset_to_base",
        swapMs: +(performance.now() - t0).toFixed(2),
        bytes: 0,
        dosTouched: 2,
      };
    }

    if (!forceReload && this.activeLobeName === stackKey && this.activeLobe) {
      return {
        lobe: stackKey,
        stack: list,
        source: "already_active",
        swapMs: +(performance.now() - t0).toFixed(2),
        bytes: this.activeLobe.totalBytes,
        crc32s: this.activeLobe.crc32s,
        rank: this.activeLobe.totalRank,
        nBiases: this.activeLobe.biasIds.length,
        dosTouched: 0,
      };
    }

    let r2Fetches = 0;
    const decodedList = [];
    for (const id of list) {
      let d = !forceReload ? this.lobeCache.get(id) : null;
      if (!d) {
        const res = await this.fetchLobeFromR2(id);
        d = res.decoded;
        this.lobeCache.set(id, d);
        r2Fetches++;
      }
      decodedList.push(d);
    }

    const composed = composeLobes(decodedList);
    const source = r2Fetches > 0 ? "r2_cold_load" : "do_cache_hit";

    // Partition merged sparse biases across the 2 head DOs
    const h0Meta = manifest.heads["head-0"];
    const h1Meta = manifest.heads["head-1"];
    const h0Start = h0Meta.row_start;
    const h0End = h0Start + h0Meta.rows;
    const h1Start = h1Meta.row_start;
    const h0Ids = [], h0Vals = [], h1Ids = [], h1Vals = [];
    for (let i = 0; i < composed.biasIds.length; i++) {
      const tid = composed.biasIds[i];
      const val = composed.biasVals[i];
      if (tid >= h0Start && tid < h0End) {
        h0Ids.push(tid - h0Start);
        h0Vals.push(val);
      } else if (tid >= h1Start) {
        h1Ids.push(tid - h1Start);
        h1Vals.push(val);
      }
    }

    await Promise.all([
      S.heads[0].setLobeBiases(
        stackKey,
        h0Ids.length ? new Uint32Array(h0Ids).buffer : new Uint32Array(0).buffer,
        h0Vals.length ? new Float32Array(h0Vals).buffer : new Float32Array(0).buffer
      ),
      S.heads[1].setLobeBiases(
        stackKey,
        h1Ids.length ? new Uint32Array(h1Ids).buffer : new Uint32Array(0).buffer,
        h1Vals.length ? new Float32Array(h1Vals).buffer : new Float32Array(0).buffer
      ),
    ]);

    this.activeLobeName = stackKey;
    this.activeLobe = composed;
    return {
      lobe: stackKey,
      stack: list,
      source,
      r2Fetches,
      swapMs: +(performance.now() - t0).toFixed(2),
      bytes: composed.totalBytes,
      crc32s: composed.crc32s,
      rank: composed.totalRank,
      nBiases: composed.biasIds.length,
      dosTouched: 2,
    };
  }

  async generate(prompt, opts = {}) {
    const run = () => this.track(async () => {
      const tTotal = performance.now();
      const maxTokens = Math.min(Number(opts.maxTokens) || 24, 96);
      const requestedStack = Array.isArray(opts.lobes)
        ? opts.lobes
        : (opts.lobe ? [opts.lobe] : ["base"]);
      const criticEnabled = opts.critic !== false;
      const temperature = Math.max(0, Math.min(Number(opts.temperature) || 0, 1.5));
      const baseSeed = Number.isFinite(Number(opts.seed)) ? (Number(opts.seed) >>> 0) : 1337;

      const swapInfo = await this.swapLobe(requestedStack, { forceReload: Boolean(opts.forceReload) });
      const S = this.getStubs();
      const tok = await this.ensureTok();

      const sysPrompt = opts.systemPrompt !== undefined
        ? opts.systemPrompt
        : (this.activeLobe?.systemPrompt || "");
      const formatted = formatLfm2WithSystem(sysPrompt, prompt);
      const promptIds = tok.encode(formatted);
      if (!promptIds.length) throw new Error("empty prompt");

      const criticCfg = {
        ...(this.activeLobe?.critic || {}),
        ...(opts.criticConfig || {}),
      };
      const critic = new StreamCritic(criticCfg, this.activeLobe?.jepaCentroid || null);

      const h0End = manifest.heads["head-0"].rows;
      let maxWasmMib = 0;
      let pos = 0;

      const forwardOne = async (tokenId, p, needLogits, sampleStep = 0) => {
        const headIdx = tokenId < h0End ? 0 : 1;
        const emb = await S.heads[headIdx].embed(tokenId);
        if (emb.wasmMib > maxWasmMib) maxWasmMib = emb.wasmMib;
        let xBuf = emb.x;
        for (let i = 0; i < 16; i++) {
          const r = await S.trunks[i].forward(xBuf, p);
          xBuf = r.x;
          if (r.wasmMib > maxWasmMib) maxWasmMib = r.wasmMib;
        }
        if (!needLogits) return null;
        const xArr = new Float32Array(xBuf);
        if (this.activeLobe) applyComposedDeltas(xArr, this.activeLobe);
        const sampleOpts = temperature > 0
          ? { temperature, seed: (baseSeed + Math.imul(sampleStep + 1, 2654435761)) >>> 0 }
          : null;
        const [p0, p1] = await Promise.all([
          S.heads[0].project(xArr.buffer, sampleOpts),
          S.heads[1].project(xArr.buffer, sampleOpts),
        ]);
        if (p0.wasmMib > maxWasmMib) maxWasmMib = p0.wasmMib;
        if (p1.wasmMib > maxWasmMib) maxWasmMib = p1.wasmMib;
        return { p0, p1, hidden: xArr };
      };

      const tPrefill = performance.now();
      let lastProj = null;
      if (promptIds.length > 1 && typeof S.heads[0].embedBatch === "function" && typeof S.trunks[0].forwardBatch === "function") {
        const h0Idx = [];
        const h0Toks = [];
        const h1Idx = [];
        const h1Toks = [];
        for (let i = 0; i < promptIds.length; i++) {
          if (promptIds[i] < h0End) { h0Idx.push(i); h0Toks.push(promptIds[i]); }
          else { h1Idx.push(i); h1Toks.push(promptIds[i]); }
        }
        const [e0, e1] = await Promise.all([
          h0Toks.length ? S.heads[0].embedBatch(h0Toks) : null,
          h1Toks.length ? S.heads[1].embedBatch(h1Toks) : null,
        ]);
        const batchArr = new Float32Array(promptIds.length * H);
        if (e0) {
          if (e0.wasmMib > maxWasmMib) maxWasmMib = e0.wasmMib;
          const v0 = new Float32Array(e0.x);
          for (let j = 0; j < h0Idx.length; j++) batchArr.set(v0.subarray(j * H, (j + 1) * H), h0Idx[j] * H);
        }
        if (e1) {
          if (e1.wasmMib > maxWasmMib) maxWasmMib = e1.wasmMib;
          const v1 = new Float32Array(e1.x);
          for (let j = 0; j < h1Idx.length; j++) batchArr.set(v1.subarray(j * H, (j + 1) * H), h1Idx[j] * H);
        }
        // Wavefront pipelined prefill: run chunks of C=4 tokens across all 16 DOs in parallel!
        const CHUNK = 4;
        const chunks = [];
        for (let off = 0; off < promptIds.length; off += CHUNK) {
          const len = Math.min(CHUNK, promptIds.length - off);
          const slice = new Float32Array(len * H);
          slice.set(batchArr.subarray(off * H, (off + len) * H));
          chunks.push({ startPos: pos + off, len, buf: slice.buffer });
        }
        const W = chunks.length;
        for (let wave = 0; wave < 16 + W - 1; wave++) {
          const tasks = [];
          for (let c = 0; c < W; c++) {
            const stage = wave - c;
            if (stage < 0 || stage >= 16) continue;
            const ch = chunks[c];
            tasks.push(
              S.trunks[stage].forwardBatch(ch.buf, ch.startPos, ch.len).then((r) => {
                ch.buf = r.x;
                if (r.wasmMib > maxWasmMib) maxWasmMib = r.wasmMib;
              })
            );
          }
          await Promise.all(tasks);
        }
        pos += promptIds.length;
        const lastCh = chunks[W - 1];
        const lastOut = new Float32Array(lastCh.buf);
        const xArr = new Float32Array(H);
        xArr.set(lastOut.subarray((lastCh.len - 1) * H, lastCh.len * H));
        if (this.activeLobe) applyComposedDeltas(xArr, this.activeLobe);
        const enumMap = new Map();
        let h0Allowed = null, h1Allowed = null;
        if (Array.isArray(opts.enumValues) && opts.enumValues.length > 0) {
          h0Allowed = [];
          h1Allowed = [];
          for (const val of opts.enumValues) {
            const ids = tok.encode(String(val), false);
            if (!ids.length) continue;
            const tid = ids[0];
            if (!enumMap.has(tid)) enumMap.set(tid, String(val));
            if (tid < h0End) h0Allowed.push(tid);
            else h1Allowed.push(tid - h0End);
          }
        }
        const baseSampleOpts = temperature > 0
          ? { temperature, seed: (baseSeed + Math.imul(1, 2654435761)) >>> 0 }
          : {};
        const p0Opts = h0Allowed ? { ...baseSampleOpts, allowedLocalIds: h0Allowed } : (temperature > 0 ? baseSampleOpts : null);
        const p1Opts = h1Allowed ? { ...baseSampleOpts, allowedLocalIds: h1Allowed } : (temperature > 0 ? baseSampleOpts : null);
        const [p0, p1] = await Promise.all([
          S.heads[0].project(xArr.buffer, p0Opts),
          S.heads[1].project(xArr.buffer, p1Opts),
        ]);
        if (p0.wasmMib > maxWasmMib) maxWasmMib = p0.wasmMib;
        if (p1.wasmMib > maxWasmMib) maxWasmMib = p1.wasmMib;
        lastProj = { p0, p1, hidden: xArr };
      } else {
        lastProj = await forwardOne(promptIds[0], pos++, true);
      }
      const prefillMs = Math.round(performance.now() - tPrefill);

      const generated = [];
      const criticTrace = [];
      let abortedEarly = false;
      let abortReason = null;
      let abortStep = -1;
      const tDecode = performance.now();

      if (Array.isArray(opts.enumValues) && opts.enumValues.length > 0) {
        const { p0, p1 } = lastProj;
        const winId = p0.maxVal >= p1.maxVal ? p0.argmaxId : p1.argmaxId;
        let winLabel = null;
        for (const val of opts.enumValues) {
          const ids = tok.encode(String(val), false);
          if (ids.length && ids[0] === winId) { winLabel = String(val); break; }
        }
        if (winLabel !== null) {
          const totalMs = Math.round(performance.now() - tTotal);
          return {
            ok: true,
            text: winLabel,
            tokens: 1,
            promptTokens: promptIds.length,
            prefillMs,
            decodeMs: 0,
            totalMs,
            enumConstrained: true,
            enumLogits: Object.fromEntries(opts.enumValues.map((val) => {
              const ids = tok.encode(String(val), false);
              if (!ids.length) return [String(val), null];
              const tid = ids[0];
              const sc = tid < h0End ? p0.allowedScores?.[tid] : p1.allowedScores?.[tid - h0End];
              return [String(val), sc ?? null];
            })),
            abortedEarly: false,
            abortReason: null,
            abortStep: -1,
            criticTrace: [],
            lobeSwap: swapInfo,
            maxWasmMib,
          };
        }
      }

      for (let step = 0; step < maxTokens; step++) {
        const { p0, p1, hidden } = lastProj;
        const top1 = p0.maxVal >= p1.maxVal
          ? { val: p0.maxVal, id: p0.argmaxId }
          : { val: p1.maxVal, id: p1.argmaxId };
        const top2Val = p0.maxVal >= p1.maxVal
          ? Math.max(p0.secondMaxVal, p1.maxVal)
          : Math.max(p1.secondMaxVal, p0.maxVal);

        const M = top1.val;
        const w0 = Math.exp(p0.maxVal - M);
        const w1 = Math.exp(p1.maxVal - M);
        const Z = p0.sumExp * w0 + p1.sumExp * w1;
        const sumExpD =
          w0 * (p0.sumExpD + p0.sumExp * (p0.maxVal - M)) +
          w1 * (p1.sumExpD + p1.sumExp * (p1.maxVal - M));
        const entropy = Math.max(0, Math.log(Z) - sumExpD / Z);
        const top1Prob = 1 / Z;
        const margin = Math.max(0, top1.val - top2Val);
        const nextId = temperature > 0 && Number.isFinite(p0.sampledVal) && Number.isFinite(p1.sampledVal)
          ? (p0.sampledVal >= p1.sampledVal ? p0.sampledId : p1.sampledId)
          : top1.id;

        if (nextId === tok.eosId || (tok.imEndId != null && nextId === tok.imEndId)) break;

        let ev = null;
        if (criticEnabled) {
          const surprise = -Math.log(Math.max(1e-12, top1Prob));
          ev = critic.evaluate({
            step,
            tokenId: nextId,
            entropy,
            surprise,
            margin,
            top1Prob,
            xArr: hidden,
            recordTrace: true,
          });
          const m = ev.metrics || {};
          criticTrace.push({
            step,
            tokenId: nextId,
            entropy: +Number(m.entropy ?? entropy).toFixed(4),
            emaEntropy: +Number(m.entropyEma ?? entropy).toFixed(4),
            surprise: +Number(m.surprise ?? surprise).toFixed(4),
            margin: +Number(m.margin ?? margin).toFixed(4),
            top1Prob: +Number(m.top1Prob ?? top1Prob).toFixed(4),
            jepaEnergy: +Number(m.jepaEnergy ?? 0).toFixed(4),
            abort: Boolean(ev.abort),
            reason: ev.reason || null,
          });
        }

        generated.push(nextId);
        if (ev && ev.abort) {
          abortedEarly = true;
          abortReason = ev.reason;
          abortStep = step;
          break;
        }
        if (step + 1 < maxTokens) {
          lastProj = await forwardOne(nextId, pos++, true, step + 1);
        }
      }

      const decodeMs = Math.round(performance.now() - tDecode);
      const totalMs = Math.round(performance.now() - tTotal);
      const text = tok.decode(generated).trim();
      const meanEntropy = criticTrace.length
        ? +(criticTrace.reduce((a, b) => a + b.entropy, 0) / criticTrace.length).toFixed(4)
        : 0;

      return {
        model: "lfm2-1.2b",
        spine: "lfm2-1.2b-frozen",
        dosUsed: 19,
        lobe: this.activeLobeName,
        stack: swapInfo.stack || [],
        lobeSwap: swapInfo,
        text,
        tokens: generated.length,
        promptTokens: promptIds.length,
        prefillMs,
        decodeMs,
        totalMs,
        tokPerSec: decodeMs > 0 ? +((generated.length * 1000) / decodeMs).toFixed(2) : 0,
        maxWasmMib: +maxWasmMib.toFixed(2),
        criticEnabled,
        abortedEarly,
        abortReason,
        abortStep,
        meanEntropy,
        criticTrace,
      };
    });

    const p = this.queue.then(run, run).then((result) => {
      this.lastRun = { tokPerSec: result.tokPerSec, totalMs: result.totalMs };
      return result;
    });
    this.queue = p.catch(() => {});
    return p;
  }
}
