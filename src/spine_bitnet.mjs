// BitNet-b1.58-2B-4T 9-DO Spine (5 TL1 Trunk DOs x 6 layers + 4 INT8 Head DOs x 32,064 vocab)
// Uses acoyfellow/bitnet-wasm 34,986 B 0-import Wasm (commit 633fe3a).
import { DurableObject } from "cloudflare:workers";
import bitnetWasmMod from "./bitnet_transformer.wasm";

const D_MODEL = 2560;
const D_FF = 6912;
const KV_DIM = 640;
const N_HEADS = 20;
const N_KV_HEADS = 5;
const LAYERS_PER_TRUNK = 6;
const MAX_SEQ = 128;
const ROWS_PER_HEAD = 32064;
const EPS = 1e-5;
const ROPE_THETA = 500000.0;

function r2Prefix(shardName) {
  return "swarm/bitnet-2b4t/" + shardName;
}

class BitNetTrunkBaseDO extends DurableObject {
  constructor(ctx, env, shardIndex) {
    super(ctx, env);
    this.shardIndex = shardIndex;
    this.inst = null;
    this.e = null;
    this.loadMs = 0;
    this.shardBytes = 0;
    this.ready = false;
  }

  async ensureLoaded() {
    if (this.ready) return;
    const t0 = Date.now();
    const key = r2Prefix(`trunk_${this.shardIndex}.bin`);
    const obj = await this.env.SHARDS.get(key);
    if (!obj) throw new Error(`Missing R2 shard: ${key}`);
    const ab = await obj.arrayBuffer();
    this.shardBytes = ab.byteLength;
    const bin = new Uint8Array(ab);
    const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);

    const nLayers = dv.getUint32(0, true);
    const dModel = dv.getUint32(4, true);
    const dFf = dv.getUint32(8, true);
    const kvDim = dv.getUint32(12, true);
    let off = 16;

    const inst = new WebAssembly.Instance(bitnetWasmMod, {});
    const e = inst.exports;
    e.reset_heap();

    // vocab=0 -> zero embedding/logits allocation (104.75 MiB total Wasm RAM!)
    const rc = e.init_model(
      0, dModel, nLayers, N_HEADS, N_KV_HEADS, dFf, MAX_SEQ,
      EPS, ROPE_THETA, /*neox*/ 1, /*relu2*/ 1, /*emb*/ 0, /*TL1*/ 1, 0, 0
    );
    if (rc !== 0) throw new Error(`init_model failed: ${rc}`);

    const copyBytes = (n) => {
      const ptr = e.alloc(n);
      new Uint8Array(e.memory.buffer, ptr, n).set(bin.subarray(off, off + n));
      off += n;
      return ptr;
    };
    const loadTl1 = (m, k) => {
      const sc = dv.getFloat32(off, true);
      off += 4;
      const n = Math.ceil(m / 16) * Math.ceil(k / 16) * 64;
      return [copyBytes(n), sc];
    };

    for (let l = 0; l < nLayers; l++) {
      const an = copyBytes(dModel * 4);
      const asn = copyBytes(dModel * 4);
      const fn = copyBytes(dModel * 4);
      const fsn = copyBytes(dFf * 4);
      const [wq, sq] = loadTl1(dModel, dModel);
      const [wk, sk] = loadTl1(kvDim, dModel);
      const [wv, sv] = loadTl1(kvDim, dModel);
      const [wo, so] = loadTl1(dModel, dModel);
      const [wg, sg] = loadTl1(dFf, dModel);
      const [wu, su] = loadTl1(dFf, dModel);
      const [wd, sd] = loadTl1(dModel, dFf);
      e.set_layer(l, an, asn, fn, fsn, wq, sq, wk, sk, wv, sv, wo, so, wg, sg, wu, su, wd, sd);
    }

    this.inst = inst;
    this.e = e;
    this.loadMs = Date.now() - t0;
    this.ready = true;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/status") {
      return Response.json({
        ok: true,
        role: "trunk",
        shard: this.shardIndex,
        layers: [this.shardIndex * LAYERS_PER_TRUNK, (this.shardIndex + 1) * LAYERS_PER_TRUNK - 1],
        ready: this.ready,
        load_ms: this.loadMs,
        shard_mib: +(this.shardBytes / 1048576).toFixed(2),
        wasm_mem_mib: this.e ? +(this.e.memory.buffer.byteLength / 1048576).toFixed(2) : 0,
      });
    }
    if (url.pathname === "/warm") {
      await this.ensureLoaded();
      return Response.json({
        ok: true,
        role: "trunk",
        shard: this.shardIndex,
        load_ms: this.loadMs,
        wasm_mem_mib: +(this.e.memory.buffer.byteLength / 1048576).toFixed(2),
      });
    }
    if (url.pathname === "/step") {
      await this.ensureLoaded();
      const pos = Number(url.searchParams.get("pos") || 0);
      const inBuf = await request.arrayBuffer();
      const xPtr = this.e.get_x_ptr();
      new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4).set(new Uint8Array(inBuf));
      this.e.forward_hidden(pos);
      const out = new Uint8Array(D_MODEL * 4);
      out.set(new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4));
      return new Response(out, { headers: { "content-type": "application/octet-stream" } });
    }
    if (url.pathname === "/step_batch") {
      // Sequential multi-token prefill in ONE RPC hop (amortizes DO RPC overhead across prompt tokens!)
      await this.ensureLoaded();
      const posStart = Number(url.searchParams.get("pos") || 0);
      const count = Number(url.searchParams.get("count") || 1);
      const inBuf = new Uint8Array(await request.arrayBuffer());
      const out = new Uint8Array(count * D_MODEL * 4);
      const xPtr = this.e.get_x_ptr();
      for (let i = 0; i < count; i++) {
        const off = i * D_MODEL * 4;
        new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4).set(inBuf.subarray(off, off + D_MODEL * 4));
        this.e.forward_hidden(posStart + i);
        out.set(new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4), off);
      }
      return new Response(out, { headers: { "content-type": "application/octet-stream" } });
    }
    return Response.json({ ok: false, error: "not found" }, { status: 404 });
  }
}

export class BitNetTrunk0DO extends BitNetTrunkBaseDO { constructor(c, e) { super(c, e, 0); } }
export class BitNetTrunk1DO extends BitNetTrunkBaseDO { constructor(c, e) { super(c, e, 1); } }
export class BitNetTrunk2DO extends BitNetTrunkBaseDO { constructor(c, e) { super(c, e, 2); } }
export class BitNetTrunk3DO extends BitNetTrunkBaseDO { constructor(c, e) { super(c, e, 3); } }
export class BitNetTrunk4DO extends BitNetTrunkBaseDO { constructor(c, e) { super(c, e, 4); } }

class BitNetHeadBaseDO extends DurableObject {
  constructor(ctx, env, shardIndex) {
    super(ctx, env);
    this.shardIndex = shardIndex;
    this.rowStart = shardIndex * ROWS_PER_HEAD;
    this.rows = ROWS_PER_HEAD;
    this.outputNorm = null;
    this.embI8 = null;
    this.scales = null;
    this.e = null;
    this.useWasmHead = false;
    this.loadMs = 0;
    this.shardBytes = 0;
    this.ready = false;
  }

  async ensureLoaded() {
    if (this.ready) return;
    const t0 = Date.now();
    const key = r2Prefix(`head_${this.shardIndex}.bin`);
    const obj = await this.env.SHARDS.get(key);
    if (!obj) throw new Error(`Missing R2 shard: ${key}`);
    const ab = await obj.arrayBuffer();
    this.shardBytes = ab.byteLength;
    const dv = new DataView(ab);
    this.rows = dv.getUint32(0, true);
    const dModel = dv.getUint32(4, true);
    this.rowStart = dv.getUint32(8, true);

    const normOff = 16;
    const i8Off = normOff + dModel * 4;
    const scOff = i8Off + this.rows * dModel;

    // If bitnet_transformer.wasm exposes project_hidden(), load into Wasm INT8 SIMD engine!
    const inst = new WebAssembly.Instance(bitnetWasmMod, {});
    const e = inst.exports;
    if (typeof e.project_hidden === "function") {
      e.reset_heap();
      const embPtr = e.alloc(this.rows * dModel + this.rows * 4);
      new Uint8Array(e.memory.buffer, embPtr, this.rows * dModel + this.rows * 4).set(
        new Uint8Array(ab, i8Off, this.rows * dModel + this.rows * 4)
      );
      const normPtr = e.alloc(dModel * 4);
      new Uint8Array(e.memory.buffer, normPtr, dModel * 4).set(new Uint8Array(ab, normOff, dModel * 4));
      const rc = e.init_model(
        this.rows, dModel, 0, N_HEADS, N_KV_HEADS, D_FF, 1,
        EPS, ROPE_THETA, 1, 1, /*emb_is_f16=2 INT8*/ 2, 1, embPtr, normPtr
      );
      if (rc !== 0) throw new Error(`head init_model failed: ${rc}`);
      this.e = e;
      this.embPtr = embPtr;
      this.useWasmHead = true;
    } else {
      // Zero-copy typed array views directly over the single ArrayBuffer (78.4 MiB total RAM!)
      this.outputNorm = new Float32Array(ab, normOff, dModel);
      this.embI8 = new Int8Array(ab, i8Off, this.rows * dModel);
      this.scales = new Float32Array(ab, scOff, this.rows);
      this.useWasmHead = false;
    }

    this.loadMs = Date.now() - t0;
    this.ready = true;
  }

  embedLocal(localId) {
    const out = new Float32Array(D_MODEL);
    if (this.useWasmHead) {
      if (typeof this.e.embed_token === "function") {
        const ptr = this.e.embed_token(localId);
        out.set(new Float32Array(this.e.memory.buffer, ptr, D_MODEL));
        return out;
      }
      const embI8 = new Int8Array(this.e.memory.buffer, this.embPtr + localId * D_MODEL, D_MODEL);
      const sc = new Float32Array(this.e.memory.buffer, this.embPtr + this.rows * D_MODEL + localId * 4, 1)[0];
      for (let i = 0; i < D_MODEL; i++) out[i] = embI8[i] * sc;
      return out;
    }
    const sc = this.scales[localId];
    const base = localId * D_MODEL;
    for (let i = 0; i < D_MODEL; i++) out[i] = this.embI8[base + i] * sc;
    return out;
  }

  scoreLogits(xF32) {
    if (this.useWasmHead) {
      const xPtr = this.e.get_x_ptr();
      new Float32Array(this.e.memory.buffer, xPtr, D_MODEL).set(xF32);
      const logitsPtr = this.e.project_hidden();
      const bestLocal = this.e.sample_argmax();
      const logits = new Float32Array(this.e.memory.buffer, logitsPtr, this.rows);
      return { id: this.rowStart + bestLocal, logit: logits[bestLocal] };
    }
    // Exact RMSNorm + INT8 activation quantization matching lib.rs forward_step (emb_is_f16 == 2)
    let ss = 0;
    for (let i = 0; i < D_MODEL; i++) ss += xF32[i] * xF32[i];
    const invRms = 1.0 / Math.sqrt(ss / D_MODEL + EPS);
    const xb = new Float32Array(D_MODEL);
    let maxAbs = 0;
    for (let i = 0; i < D_MODEL; i++) {
      const v = xF32[i] * invRms * this.outputNorm[i];
      xb[i] = v;
      const a = v < 0 ? -v : v;
      if (a > maxAbs) maxAbs = a;
    }
    const xScale = maxAbs > 1e-12 ? maxAbs / 127.0 : 1.0 / 127.0;
    const inv = maxAbs > 1e-12 ? 127.0 / maxAbs : 0.0;
    const xq = new Int8Array(D_MODEL);
    for (let i = 0; i < D_MODEL; i++) {
      const y = xb[i] * inv;
      const r = y >= 0 ? Math.floor(y + 0.5) : -Math.floor(-y + 0.5);
      xq[i] = r > 127 ? 127 : r < -127 ? -127 : r;
    }
    const emb = this.embI8;
    const scs = this.scales;
    let bestId = 0;
    let bestLogit = -1e30;
    for (let r = 0; r < this.rows; r++) {
      const base = r * D_MODEL;
      let acc = 0;
      for (let i = 0; i < D_MODEL; i += 4) {
        acc +=
          emb[base + i] * xq[i] +
          emb[base + i + 1] * xq[i + 1] +
          emb[base + i + 2] * xq[i + 2] +
          emb[base + i + 3] * xq[i + 3];
      }
      const logit = acc * (scs[r] * xScale);
      if (logit > bestLogit) {
        bestLogit = logit;
        bestId = r;
      }
    }
    return { id: this.rowStart + bestId, logit: bestLogit };
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/status") {
      return Response.json({
        ok: true,
        role: "head",
        shard: this.shardIndex,
        row_start: this.rowStart,
        rows: this.rows,
        wasm_simd: this.useWasmHead,
        ready: this.ready,
        load_ms: this.loadMs,
        shard_mib: +(this.shardBytes / 1048576).toFixed(2),
      });
    }
    if (url.pathname === "/warm") {
      await this.ensureLoaded();
      return Response.json({
        ok: true,
        role: "head",
        shard: this.shardIndex,
        wasm_simd: this.useWasmHead,
        load_ms: this.loadMs,
        shard_mib: +(this.shardBytes / 1048576).toFixed(2),
      });
    }
    if (url.pathname === "/embed") {
      await this.ensureLoaded();
      const idsParam = url.searchParams.get("ids");
      if (idsParam) {
        const ids = idsParam.split(",").map(Number);
        const out = new Float32Array(ids.length * D_MODEL);
        for (let i = 0; i < ids.length; i++) {
          out.set(this.embedLocal(ids[i] - this.rowStart), i * D_MODEL);
        }
        return new Response(out.buffer, { headers: { "content-type": "application/octet-stream" } });
      }
      const id = Number(url.searchParams.get("id") || 0);
      const vec = this.embedLocal(id - this.rowStart);
      return new Response(vec.buffer, { headers: { "content-type": "application/octet-stream" } });
    }
    if (url.pathname === "/logits") {
      await this.ensureLoaded();
      const xF32 = new Float32Array(await request.arrayBuffer());
      const t0 = Date.now();
      const best = this.scoreLogits(xF32);
      return Response.json({ ok: true, shard: this.shardIndex, wasm_simd: this.useWasmHead, ms: Date.now() - t0, ...best });
    }
    return Response.json({ ok: false, error: "not found" }, { status: 404 });
  }
}

export class BitNetHead0DO extends BitNetHeadBaseDO { constructor(c, e) { super(c, e, 0); } }
export class BitNetHead1DO extends BitNetHeadBaseDO { constructor(c, e) { super(c, e, 1); } }
export class BitNetHead2DO extends BitNetHeadBaseDO { constructor(c, e) { super(c, e, 2); } }
export class BitNetHead3DO extends BitNetHeadBaseDO { constructor(c, e) { super(c, e, 3); } }

