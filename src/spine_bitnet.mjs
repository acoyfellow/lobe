// BitNet-b1.58-2B-4T 9-DO Spine (5 TL1 Trunk DOs x 6 layers + 4 INT8 SIMD Head DOs x 32,064 vocab)
// Zero-copy R2 stream -> Wasm linear memory loader (eliminates 100 MiB ArrayBuffer peak RAM spike!).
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

// Streaming binary reader over R2 ReadableStream — zero full-file ArrayBuffer allocation!
class StreamReader {
  constructor(readable) {
    this.reader = readable.getReader();
    this.chunk = new Uint8Array(0);
    this.pos = 0;
  }
  async readInto(dst, dstOffset, n) {
    let remaining = n;
    let outPos = dstOffset;
    while (remaining > 0) {
      if (this.pos >= this.chunk.length) {
        const { value, done } = await this.reader.read();
        if (done) throw new Error(`Unexpected EOF reading R2 stream (${remaining} bytes left)`);
        this.chunk = value;
        this.pos = 0;
      }
      const avail = this.chunk.length - this.pos;
      const take = avail < remaining ? avail : remaining;
      dst.set(this.chunk.subarray(this.pos, this.pos + take), outPos);
      this.pos += take;
      outPos += take;
      remaining -= take;
    }
  }
  async readBytes(n) {
    const buf = new Uint8Array(n);
    await this.readInto(buf, 0, n);
    return buf;
  }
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
    this.shardBytes = obj.size;
    const sr = new StreamReader(obj.body);

    const hdr = await sr.readBytes(16);
    const dv = new DataView(hdr.buffer, hdr.byteOffset, 16);
    const nLayers = dv.getUint32(0, true);
    const dModel = dv.getUint32(4, true);
    const dFf = dv.getUint32(8, true);
    const kvDim = dv.getUint32(12, true);

    const inst = new WebAssembly.Instance(bitnetWasmMod, {});
    const e = inst.exports;
    e.reset_heap();

    // vocab=0 -> zero embedding/logits allocation (104.75 MiB total Wasm RAM!)
    const rc = e.init_model(
      0, dModel, nLayers, N_HEADS, N_KV_HEADS, dFf, MAX_SEQ,
      EPS, ROPE_THETA, /*neox*/ 1, /*relu2*/ 1, /*emb*/ 0, /*TL1*/ 1, 0, 0
    );
    if (rc !== 0) throw new Error(`init_model failed: ${rc}`);

    const streamToWasm = async (n) => {
      const ptr = e.alloc(n);
      await sr.readInto(new Uint8Array(e.memory.buffer, ptr, n), 0, n);
      return ptr;
    };
    const streamTl1 = async (m, k) => {
      const scBytes = await sr.readBytes(4);
      const sc = new DataView(scBytes.buffer, scBytes.byteOffset, 4).getFloat32(0, true);
      const n = Math.ceil(m / 16) * Math.ceil(k / 16) * 64;
      const ptr = await streamToWasm(n);
      return [ptr, sc];
    };

    for (let l = 0; l < nLayers; l++) {
      const an = await streamToWasm(dModel * 4);
      const asn = await streamToWasm(dModel * 4);
      const fn = await streamToWasm(dModel * 4);
      const fsn = await streamToWasm(dFf * 4);
      const [wq, sq] = await streamTl1(dModel, dModel);
      const [wk, sk] = await streamTl1(kvDim, dModel);
      const [wv, sv] = await streamTl1(kvDim, dModel);
      const [wo, so] = await streamTl1(dModel, dModel);
      const [wg, sg] = await streamTl1(dFf, dModel);
      const [wu, su] = await streamTl1(dFf, dModel);
      const [wd, sd] = await streamTl1(dModel, dFf);
      e.set_layer(l, an, asn, fn, fsn, wq, sq, wk, sk, wv, sv, wo, so, wg, sg, wu, su, wd, sd);
    }

    this.inst = inst;
    this.e = e;
    this.loadMs = Date.now() - t0;
    this.ready = true;
  }

  async rpcWarm() {
    await this.ensureLoaded();
    return { ok: true, role: "trunk", shard: this.shardIndex, load_ms: this.loadMs, wasm_mem_mib: +(this.e.memory.buffer.byteLength / 1048576).toFixed(2) };
  }
  async rpcStep(pos, inU8) {
    await this.ensureLoaded();
    const xPtr = this.e.get_x_ptr();
    new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4).set(inU8);
    this.e.forward_hidden(pos);
    const out = new Uint8Array(D_MODEL * 4);
    out.set(new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4));
    return out;
  }
  async rpcStepBatch(posStart, count, inU8) {
    await this.ensureLoaded();
    const out = new Uint8Array(count * D_MODEL * 4);
    const xPtr = this.e.get_x_ptr();
    for (let i = 0; i < count; i++) {
      const off = i * D_MODEL * 4;
      new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4).set(inU8.subarray(off, off + D_MODEL * 4));
      this.e.forward_hidden(posStart + i);
      out.set(new Uint8Array(this.e.memory.buffer, xPtr, D_MODEL * 4), off);
    }
    return out;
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

export class BitNetTrunk0DO extends BitNetTrunkBaseDO {
  constructor(c, e) { super(c, e, 0); }
  rpcWarm() { return super.rpcWarm(); }
  rpcStep(pos, inU8) { return super.rpcStep(pos, inU8); }
  rpcStepBatch(posStart, count, inU8) { return super.rpcStepBatch(posStart, count, inU8); }
}
export class BitNetTrunk1DO extends BitNetTrunkBaseDO {
  constructor(c, e) { super(c, e, 1); }
  rpcWarm() { return super.rpcWarm(); }
  rpcStep(pos, inU8) { return super.rpcStep(pos, inU8); }
  rpcStepBatch(posStart, count, inU8) { return super.rpcStepBatch(posStart, count, inU8); }
}
export class BitNetTrunk2DO extends BitNetTrunkBaseDO {
  constructor(c, e) { super(c, e, 2); }
  rpcWarm() { return super.rpcWarm(); }
  rpcStep(pos, inU8) { return super.rpcStep(pos, inU8); }
  rpcStepBatch(posStart, count, inU8) { return super.rpcStepBatch(posStart, count, inU8); }
}
export class BitNetTrunk3DO extends BitNetTrunkBaseDO {
  constructor(c, e) { super(c, e, 3); }
  rpcWarm() { return super.rpcWarm(); }
  rpcStep(pos, inU8) { return super.rpcStep(pos, inU8); }
  rpcStepBatch(posStart, count, inU8) { return super.rpcStepBatch(posStart, count, inU8); }
}
export class BitNetTrunk4DO extends BitNetTrunkBaseDO {
  constructor(c, e) { super(c, e, 4); }
  rpcWarm() { return super.rpcWarm(); }
  rpcStep(pos, inU8) { return super.rpcStep(pos, inU8); }
  rpcStepBatch(posStart, count, inU8) { return super.rpcStepBatch(posStart, count, inU8); }
}

class BitNetHeadBaseDO extends DurableObject {
  constructor(ctx, env, shardIndex) {
    super(ctx, env);
    this.shardIndex = shardIndex;
    this.rowStart = shardIndex * ROWS_PER_HEAD;
    this.rows = ROWS_PER_HEAD;
    this.e = null;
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
    this.shardBytes = obj.size;
    const sr = new StreamReader(obj.body);

    const hdr = await sr.readBytes(16);
    const dv = new DataView(hdr.buffer, hdr.byteOffset, 16);
    this.rows = dv.getUint32(0, true);
    const dModel = dv.getUint32(4, true);
    this.rowStart = dv.getUint32(8, true);

    const inst = new WebAssembly.Instance(bitnetWasmMod, {});
    const e = inst.exports;
    e.reset_heap();

    // Stream output_norm + INT8 embeddings + f32 scales directly into Wasm linear memory (~80 MiB total RAM!)
    const normPtr = e.alloc(dModel * 4);
    await sr.readInto(new Uint8Array(e.memory.buffer, normPtr, dModel * 4), 0, dModel * 4);
    const embBytes = this.rows * dModel + this.rows * 4;
    const embPtr = e.alloc(embBytes);
    await sr.readInto(new Uint8Array(e.memory.buffer, embPtr, embBytes), 0, embBytes);

    const rc = e.init_model(
      this.rows, dModel, 0, N_HEADS, N_KV_HEADS, D_FF, 1,
      EPS, ROPE_THETA, 1, 1, /*emb_is_f16=2 INT8*/ 2, 1, embPtr, normPtr
    );
    if (rc !== 0) throw new Error(`head init_model failed: ${rc}`);

    this.e = e;
    this.loadMs = Date.now() - t0;
    this.ready = true;
  }

  embedLocal(localId) {
    const ptr = this.e.embed_token(localId);
    const out = new Float32Array(D_MODEL);
    out.set(new Float32Array(this.e.memory.buffer, ptr, D_MODEL));
    return out;
  }

  scoreLogits(xF32) {
    const xPtr = this.e.get_x_ptr();
    new Float32Array(this.e.memory.buffer, xPtr, D_MODEL).set(xF32);
    const logitsPtr = this.e.project_hidden();
    const bestLocal = this.e.sample_argmax();
    const logits = new Float32Array(this.e.memory.buffer, logitsPtr, this.rows);
    return { id: this.rowStart + bestLocal, logit: logits[bestLocal] };
  }

  async rpcWarm() {
    await this.ensureLoaded();
    return { ok: true, role: "head", shard: this.shardIndex, wasm_simd: true, load_ms: this.loadMs, wasm_mem_mib: +(this.e.memory.buffer.byteLength / 1048576).toFixed(2) };
  }
  async rpcEmbedBatch(ids) {
    await this.ensureLoaded();
    const out = new Float32Array(ids.length * D_MODEL);
    for (let i = 0; i < ids.length; i++) out.set(this.embedLocal(ids[i] - this.rowStart), i * D_MODEL);
    return new Uint8Array(out.buffer);
  }
  async rpcLogits(xU8) {
    await this.ensureLoaded();
    const xF32 = new Float32Array(xU8.buffer, xU8.byteOffset, D_MODEL);
    const t0 = Date.now();
    const best = this.scoreLogits(xF32);
    const emb = this.embedLocal(best.id - this.rowStart);
    return { ok: true, shard: this.shardIndex, wasm_simd: true, ms: Date.now() - t0, ...best, embed_u8: new Uint8Array(emb.buffer) };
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
        wasm_simd: true,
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
        role: "head",
        shard: this.shardIndex,
        wasm_simd: true,
        load_ms: this.loadMs,
        wasm_mem_mib: +(this.e.memory.buffer.byteLength / 1048576).toFixed(2),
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
      // Piggyback winning token embedding so next decode step skips the /embed DO RPC hop!
      const emb = this.embedLocal(best.id - this.rowStart);
      const u8 = new Uint8Array(emb.buffer);
      let bin = "";
      for (let i = 0; i < u8.length; i += 4096) {
        bin += String.fromCharCode(...u8.subarray(i, Math.min(u8.length, i + 4096)));
      }
      return Response.json({ ok: true, shard: this.shardIndex, wasm_simd: true, ms: Date.now() - t0, ...best, embed_b64: btoa(bin) });
    }
    return Response.json({ ok: false, error: "not found" }, { status: 404 });
  }
}

export class BitNetHead0DO extends BitNetHeadBaseDO {
  constructor(c, e) { super(c, e, 0); }
  rpcWarm() { return super.rpcWarm(); }
  rpcEmbedBatch(ids) { return super.rpcEmbedBatch(ids); }
  rpcLogits(xU8) { return super.rpcLogits(xU8); }
}
export class BitNetHead1DO extends BitNetHeadBaseDO {
  constructor(c, e) { super(c, e, 1); }
  rpcWarm() { return super.rpcWarm(); }
  rpcEmbedBatch(ids) { return super.rpcEmbedBatch(ids); }
  rpcLogits(xU8) { return super.rpcLogits(xU8); }
}
export class BitNetHead2DO extends BitNetHeadBaseDO {
  constructor(c, e) { super(c, e, 2); }
  rpcWarm() { return super.rpcWarm(); }
  rpcEmbedBatch(ids) { return super.rpcEmbedBatch(ids); }
  rpcLogits(xU8) { return super.rpcLogits(xU8); }
}
export class BitNetHead3DO extends BitNetHeadBaseDO {
  constructor(c, e) { super(c, e, 3); }
  rpcWarm() { return super.rpcWarm(); }
  rpcEmbedBatch(ids) { return super.rpcEmbedBatch(ids); }
  rpcLogits(xU8) { return super.rpcLogits(xU8); }
}
