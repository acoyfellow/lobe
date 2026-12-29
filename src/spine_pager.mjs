// Multi-model 1-DO SQLite Layer-Streaming Spine (LobePagerDO) for lobe.
// Supports both LFM2-1.2B (694.8 MiB) and LFM2-700M (444.6 MiB) using the same 0-import lfm2.wasm kernel
// and fail-closed ctx.storage.sql 64 KiB FNV-1a chunk streaming into a fixed 16 MiB Wasm scratchpad.

import { DurableObject } from "cloudflare:workers";
import lfm2Wasm from "./lfm2.wasm";
import manifest12b from "./lfm2_manifest.json";
import manifest700m from "./lfm2_700m_manifest.json";
import { BpeTokenizer } from "./tokenizers.mjs";
import { decodeLobe, composeLobes, applyComposedDeltas } from "./lobe.mjs";
import { SqliteLayerStore, CHUNK_BYTES } from "./lobe-pager.mjs";

const MODELS = {
  "lfm2-1.2b": {
    id: "lfm2-1.2b-1do-pager",
    r2Prefix: "swarm/lfm2",
    tokKey: "swarm/lfm2/tokenizer.json",
    manifest: manifest12b,
    dims: { H: 2048, FF: 8192, N_HEADS: 32, N_KV: 8, HDIM: 64 },
  },
  "lfm2-700m": {
    id: "lfm2-700m-1do-pager",
    r2Prefix: "swarm/lfm2-700m",
    tokKey: "swarm/lfm2/tokenizer.json",
    manifest: manifest700m,
    dims: manifest700m.dims,
  },
};

const EPS = 1e-5, FREQ_BASE = 1e6, F32 = 0;
const SCRATCH_BYTES = 16 * 1024 * 1024;
const MAX_PROMPT = 160;
const CTX_LEN = 256;

function formatLfm2WithSystem(sys, user) {
  const s = (sys || "").trim();
  if (!s) return `<|im_start|>user\n${user}<|im_end|>\n<|im_start|>assistant\n`;
  return `<|im_start|>system\n${s}<|im_end|>\n<|im_start|>user\n${user}<|im_end|>\n<|im_start|>assistant\n`;
}

function getShards(manifest) {
  return [
    ...Object.keys(manifest.trunks).map((k, idx) => ({ idx, name: k, meta: manifest.trunks[k], kind: "trunk" })),
    ...Object.keys(manifest.heads).map((k, i) => ({ idx: Object.keys(manifest.trunks).length + i, name: k, meta: manifest.heads[k], kind: "head" })),
  ];
}

class WasmArena {
  constructor(wasm) {
    this.e = new WebAssembly.Instance(wasm, {}).exports;
    this.mem = this.e.memory;
    this.top = (this.e.__heap_base.value + 63) & ~63;
  }
  alloc(n) {
    const p = this.top;
    this.top = (this.top + n + 63) & ~63;
    const need = this.top - this.mem.buffer.byteLength;
    if (need > 0) this.mem.grow(Math.ceil(need / 65536));
    return p;
  }
  u8(p, n) { return new Uint8Array(this.mem.buffer, p, n); }
  f32(p, n) { return new Float32Array(this.mem.buffer, p, n); }
  get bytes() { return this.mem.buffer.byteLength; }
}

class PagedLfm2Spine {
  constructor(wasm, store, modelSpec) {
    const a = this.a = new WasmArena(wasm);
    const { H, FF, N_HEADS, N_KV, HDIM } = modelSpec.dims;
    const KV = N_KV * HDIM;
    this.d = { H, FF, N_HEADS, N_KV, HDIM, KV, SCALE: 1 / Math.sqrt(HDIM) };
    this.store = store;
    this.trunks = Object.values(modelSpec.manifest.trunks);
    this.heads = Object.values(modelSpec.manifest.heads);
    this.scratchBytes = SCRATCH_BYTES;
    this.scratch = a.alloc(SCRATCH_BYTES);
    this.small = a.alloc(64 * 1024);
    this.X = a.alloc(MAX_PROMPT * H * 4);
    this.N = a.alloc(MAX_PROMPT * H * 4);
    this.gate = a.alloc(MAX_PROMPT * FF * 4);
    this.up = a.alloc(MAX_PROMPT * FF * 4);
    this.act = a.alloc(FF * 4);
    this.out = a.alloc(H * 4);
    this.scores = a.alloc(CTX_LEN * 4);
    this.logits = a.alloc(64 * 4);
    this.summary = a.alloc(16);
    this.state = this.trunks.map((t) =>
      t.kind === "attn"
        ? { kvK: a.alloc(CTX_LEN * KV * 4), kvV: a.alloc(CTX_LEN * KV * 4) }
        : { conv: a.alloc(2 * H * 4) }
    );
    this.bytesRead = 0;
    this.sqliteMs = 0;
    this.reset();
  }

  reset() {
    for (const s of this.state) {
      if (s.conv) this.a.f32(s.conv, 2 * this.d.H).fill(0);
    }
    this.bytesRead = 0;
    this.sqliteMs = 0;
  }

  page(layer, off, len, dest = this.scratch) {
    const t0 = performance.now();
    this.store.readRangeInto(layer, off, len, this.a.u8(dest, dest === this.scratch ? this.scratchBytes : len));
    this.sqliteMs += performance.now() - t0;
    this.bytesRead += len;
  }

  enter(layer) {
    const m = this.trunks[layer];
    this.at = {};
    let p = this.small;
    const f32s = Object.entries(m.tensors).filter(([, t]) => t.type === F32);
    if (m.has_output_norm) f32s.push(["output_norm", m.output_norm]);
    for (const [n, t] of f32s) {
      this.page(layer, t.off, t.bytes, p);
      this.at[n] = p;
      p += t.bytes;
    }
  }

  mul(layer, n, P, src, dst) {
    const t = this.trunks[layer].tensors[n];
    const [cols, rows] = t.dims;
    const { e } = this.a;
    const rowBytes = t.bytes / rows;
    const step = Math.floor(this.scratchBytes / rowBytes);
    for (let r = 0; r < rows; r += step) {
      const k = Math.min(step, rows - r);
      this.page(layer, t.off + r * rowBytes, k * rowBytes);
      for (let p = 0; p < P; p++) {
        e.matmul_dispatch(t.type, this.scratch, src(p), dst(p) + r * 4, k, cols);
      }
    }
  }

  headFor(id) { return id < this.heads[0].row_end ? 0 : 1; }

  embed(id, dest) {
    const h = this.headFor(id);
    const m = this.heads[h];
    this.page(this.trunks.length + h, (id - m.row_start) * m.row_bytes, m.row_bytes, this.small);
    this.a.e.dequant_row_q6_k(this.small, 0, this.d.H, dest);
  }

  forward(ids) {
    const { a, X, N, gate, up, act, d } = this;
    const { H, FF, N_HEADS, N_KV, HDIM, KV, SCALE } = d;
    const { e } = a;
    const P = ids.length;
    if (P > MAX_PROMPT) throw new Error(`Prompt ${P} exceeds 1-DO pager maxPrompt (${MAX_PROMPT})`);
    this.reset();
    const row = (b, w) => (p) => b + p * w * 4;
    const x = row(X, H);
    const xn = row(N, H);
    for (let p = 0; p < P; p++) this.embed(ids[p], x(p));

    for (let l = 0; l < this.trunks.length; l++) {
      const m = this.trunks[l];
      const s = this.state[l];
      this.enter(l);
      const w = this.at;
      for (let p = 0; p < P; p++) e.rmsnorm(x(p), w["attn_norm.weight"], xn(p), H, EPS);

      if (m.kind === "shortconv") {
        const bcx = row(gate, 3 * H);
        this.mul(l, "shortconv.in_proj.weight", P, xn, bcx);
        for (let p = 0; p < P; p++) e.shortconv_step(bcx(p), w["shortconv.conv.weight"], s.conv, xn(p), H);
        this.mul(l, "shortconv.out_proj.weight", P, xn, row(up, H));
      } else {
        const q = row(gate, H);
        const k = (p) => s.kvK + p * KV * 4;
        const v = (p) => s.kvV + p * KV * 4;
        this.mul(l, "attn_q.weight", P, xn, q);
        this.mul(l, "attn_k.weight", P, xn, k);
        this.mul(l, "attn_v.weight", P, xn, v);
        for (let p = 0; p < P; p++) {
          for (let h = 0; h < N_HEADS; h++) e.rmsnorm(q(p) + h * HDIM * 4, w["attn_q_norm.weight"], q(p) + h * HDIM * 4, HDIM, EPS);
          for (let h = 0; h < N_KV; h++) e.rmsnorm(k(p) + h * HDIM * 4, w["attn_k_norm.weight"], k(p) + h * HDIM * 4, HDIM, EPS);
          e.rope_neox(q(p), N_HEADS, HDIM, p, FREQ_BASE);
          e.rope_neox(k(p), N_KV, HDIM, p, FREQ_BASE);
        }
        for (let p = 0; p < P; p++) {
          e.attn_gqa_step(q(p), s.kvK, s.kvV, xn(p), p, N_HEADS, N_KV, HDIM, SCALE, this.scores);
        }
        this.mul(l, "attn_output.weight", P, xn, row(up, H));
      }

      for (let p = 0; p < P; p++) {
        e.vec_add(x(p), up + p * H * 4, H);
        e.rmsnorm(x(p), w["ffn_norm.weight"], xn(p), H, EPS);
      }
      this.mul(l, "ffn_gate.weight", P, xn, row(gate, FF));
      this.mul(l, "ffn_up.weight", P, xn, row(up, FF));
      for (let p = 0; p < P; p++) {
        e.swiglu(gate + p * FF * 4, up + p * FF * 4, act, FF);
        a.u8(gate + p * FF * 4, FF * 4).set(a.u8(act, FF * 4));
      }
      this.mul(l, "ffn_down.weight", P, row(gate, FF), xn);
      for (let p = 0; p < P; p++) {
        e.vec_add(x(p), xn(p), H);
        if (m.has_output_norm) e.rmsnorm(x(p), w.output_norm, x(p), H, EPS);
      }
    }
    return a.f32(x(P - 1), H).slice();
  }

  projectTokens(hidden, tokenIds) {
    const { a, d } = this;
    a.f32(this.out, d.H).set(hidden);
    const out = {};
    for (const tid of tokenIds) {
      const h = this.headFor(tid);
      const m = this.heads[h];
      this.page(this.trunks.length + h, (tid - m.row_start) * m.row_bytes, m.row_bytes, this.small);
      a.e.head_logits_summary_q6k(this.small, this.out, 1, d.H, this.logits, this.summary);
      out[tid] = a.f32(this.logits, 1)[0];
    }
    return out;
  }
}

export class LobePagerDO extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.store = new SqliteLayerStore((q, ...p) => ctx.storage.sql.exec(q, ...p), { chunkBytes: CHUNK_BYTES });
    this.spine = null;
    this.spineModelKey = null;
    this.tok = null;
    this.lobeCache = new Map();
  }

  spec(modelKey = "lfm2-1.2b") {
    return MODELS[modelKey] || MODELS["lfm2-1.2b"];
  }

  async ensureTok(modelSpec) {
    if (this.tok) return this.tok;
    const obj = await this.env.SHARDS.get(modelSpec.tokKey);
    if (!obj) throw new Error(`R2 missing ${modelSpec.tokKey}`);
    this.tok = new BpeTokenizer(await obj.json());
    return this.tok;
  }

  ensureSpine(modelKey = "lfm2-1.2b") {
    const modelSpec = this.spec(modelKey);
    if (!this.spine || this.spineModelKey !== modelSpec.id) {
      this.spine = new PagedLfm2Spine(lfm2Wasm, this.store, modelSpec);
      this.spineModelKey = modelSpec.id;
    }
    return this.spine;
  }

  status(modelKey = "lfm2-1.2b") {
    const modelSpec = this.spec(modelKey);
    const shards = getShards(modelSpec.manifest);
    const layers = this.store.listLayers();
    const have = new Set(layers.map((l) => l.layer));
    const missing = shards.filter((s) => !have.has(s.idx)).map((s) => ({ idx: s.idx, name: s.name, bytes: s.meta.total_bytes }));
    const totalBytes = layers.reduce((acc, l) => acc + l.totalBytes, 0);
    return {
      ok: true,
      spine: modelSpec.id,
      modelKey,
      durableObjects: 1,
      strategy: "sqlite_layer_stream",
      scratchpadMib: +(SCRATCH_BYTES / 1048576).toFixed(2),
      wasmMib: this.spine ? +(this.spine.a.bytes / 1048576).toFixed(2) : null,
      layersIngested: layers.length,
      layersTotal: shards.length,
      totalSqliteMib: +(totalBytes / 1048576).toFixed(2),
      ready: missing.length === 0,
      missing,
    };
  }

  async ingestLayer(layerIdx, { force = false, modelKey = "lfm2-1.2b" } = {}) {
    const modelSpec = this.spec(modelKey);
    const shards = getShards(modelSpec.manifest);
    const spec = shards[layerIdx];
    if (!spec) throw new Error(`Unknown layerIdx ${layerIdx}`);
    const existing = this.store.getLayerMeta(layerIdx);
    if (existing && existing.totalBytes === spec.meta.total_bytes && !force) {
      return { ok: true, modelKey, layerIdx, name: spec.name, skipped: true, totalBytes: existing.totalBytes };
    }
    const t0 = performance.now();
    const obj = await this.env.SHARDS.get(`${modelSpec.r2Prefix}/${spec.name}.bin`);
    if (!obj) throw new Error(`R2 missing ${modelSpec.r2Prefix}/${spec.name}.bin`);
    const reader = obj.body.getReader();
    const chunkSize = CHUNK_BYTES;
    let carry = new Uint8Array(0);
    let totalWritten = 0;
    let chunkIndex = 0;
    const pending = [];

    const flushBatch = () => {
      if (!pending.length) return;
      this.ctx.storage.transactionSync(() => {
        for (const item of pending) this.store.putChunk(layerIdx, item.idx, item.buf);
      });
      pending.length = 0;
    };

    if (existing) this.store.deleteLayer(layerIdx);

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const merged = new Uint8Array(carry.length + value.length);
      merged.set(carry, 0);
      merged.set(value, carry.length);
      let off = 0;
      while (merged.length - off >= chunkSize) {
        pending.push({ idx: chunkIndex++, buf: merged.slice(off, off + chunkSize) });
        off += chunkSize;
        totalWritten += chunkSize;
        if (pending.length >= 16) flushBatch();
      }
      carry = merged.slice(off);
    }
    if (carry.length > 0) {
      pending.push({ idx: chunkIndex++, buf: carry });
      totalWritten += carry.length;
    }
    flushBatch();
    this.store.finalizeLayer(layerIdx, totalWritten);
    return {
      ok: true,
      modelKey,
      layerIdx,
      name: spec.name,
      skipped: false,
      totalBytes: totalWritten,
      chunks: chunkIndex,
      ms: Math.round(performance.now() - t0),
    };
  }

  async loadLobeStack(lobeIds = [], forceReload = false) {
    const decodedList = [];
    for (const id of lobeIds) {
      if (!id || id === "base") continue;
      let decoded = forceReload ? null : this.lobeCache.get(id);
      if (!decoded) {
        const obj = await this.env.SHARDS.get(`lobe/cartridges/${id}.lobe`);
        if (obj) {
          decoded = decodeLobe(new Uint8Array(await obj.arrayBuffer()));
          this.lobeCache.set(id, decoded);
        }
      }
      if (decoded) decodedList.push(decoded);
    }
    const composed = decodedList.length ? composeLobes(decodedList) : null;
    const biasMap = new Map();
    if (composed && composed.biasIds && composed.biasVals) {
      for (let i = 0; i < composed.biasIds.length; i++) {
        biasMap.set(composed.biasIds[i], (biasMap.get(composed.biasIds[i]) || 0) + composed.biasVals[i]);
      }
    }
    return { composed, biasMap, systemPrompt: composed?.systemPrompt || "" };
  }

  async classifyEnum({ userPrompt, systemPrompt = "", lobeIds = [], enumValues = ["SAFE", "DANGEROUS"], modelKey = "lfm2-1.2b", forceReload = false, extraBias = null }) {
    const modelSpec = this.spec(modelKey);
    const st = this.status(modelKey);
    if (!st.ready) {
      return { ok: false, error: `${modelSpec.id} not ready: ${st.layersIngested}/${st.layersTotal} layers ingested. Call POST /v1/pager/warm first.` };
    }
    const t0 = performance.now();
    const tok = await this.ensureTok(modelSpec);
    const spine = this.ensureSpine(modelKey);
    const { composed, biasMap, systemPrompt: lobeSys } = await this.loadLobeStack(lobeIds, forceReload);
    const sys = systemPrompt || lobeSys || "";
    const formatted = formatLfm2WithSystem(sys, userPrompt);
    const promptIds = tok.encode(formatted);

    const hidden = spine.forward(promptIds);
    // Only apply LFM2-1.2B rank-2 hidden deltas when hidden dimension matches
    if (composed && composed.dim === modelSpec.dims.H) applyComposedDeltas(hidden, composed);

    const tidByVal = new Map();
    const tids = [];
    for (const val of enumValues) {
      const ids = tok.encode(String(val), false);
      if (!ids.length) continue;
      tidByVal.set(String(val), ids[0]);
      tids.push(ids[0]);
    }
    const rawScores = spine.projectTokens(hidden, tids);
    const enumLogits = {};
    let bestVal = enumValues[0];
    let bestScore = -Infinity;
    for (const val of enumValues) {
      const tid = tidByVal.get(String(val));
      const override = extraBias && typeof extraBias[val] === "number" ? extraBias[val] : null;
      const biasVal = override !== null ? override : (biasMap.get(tid) || 0);
      const score = (rawScores[tid] ?? -Infinity) + biasVal;
      enumLogits[String(val)] = +score.toFixed(4);
      if (score > bestScore) { bestScore = score; bestVal = String(val); }
    }

    const totalMs = Math.round(performance.now() - t0);
    const mbRead = spine.bytesRead / 1048576;
    return {
      ok: true,
      spine: modelSpec.id,
      modelKey,
      durableObjects: 1,
      text: bestVal,
      tokens: 1,
      promptTokens: promptIds.length,
      enumConstrained: true,
      enumLogits,
      bytesRead: spine.bytesRead,
      mbRead: +mbRead.toFixed(2),
      scratchpadMib: +(SCRATCH_BYTES / 1048576).toFixed(2),
      wasmMib: +(spine.a.bytes / 1048576).toFixed(2),
      totalMs,
    };
  }
}
