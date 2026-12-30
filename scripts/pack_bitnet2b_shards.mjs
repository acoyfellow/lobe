// Pack Microsoft BitNet-b1.58-2B-4T (TQ2_0 GGUF) into 9 Cloudflare Durable Object shards:
//   - 5 Trunk shards (6 pre-repacked TL1 layers each, ~99.71 MiB each -> 104.75 MiB Wasm RAM)
//   - 4 INT8 Head shards (32,064 rows each of INT8 + f32 scale + output_norm.weight, ~82.22 MiB each)
//   - 1 tokenizer.json (vocab + bos/eos IDs)
import { openSync, readSync, closeSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

const ggufPath = process.argv[2] || "/Users/jcoeyman/cloudflare/bitnet-wasm/models/bitnet-2b4t-tq2_0.gguf";
const wasmPath = process.argv[3] || "/Users/jcoeyman/cloudflare/bitnet-wasm/track-b/wasm/transformer-relaxed.wasm";
const outDir = process.argv[4] || "/tmp/bitnet-2b4t-shards";
mkdirSync(outDir, { recursive: true });

const wasmBytes = readFileSync(wasmPath);
const inst = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {});
const e = inst.exports;
e.reset_heap();

const fd = openSync(ggufPath, "r");
const hdrBuf = Buffer.alloc(16 * 1024 * 1024);
readSync(fd, hdrBuf, 0, hdrBuf.length, 0);
const dv = new DataView(hdrBuf.buffer, hdrBuf.byteOffset, hdrBuf.byteLength);
let p = 0;
const u8 = () => hdrBuf[p++];
const u32 = () => { const v = dv.getUint32(p, true); p += 4; return v; };
const i32 = () => { const v = dv.getInt32(p, true); p += 4; return v; };
const f32 = () => { const v = dv.getFloat32(p, true); p += 4; return v; };
const u64 = () => { const v = Number(dv.getBigUint64(p, true)); p += 8; return v; };
const rstr = () => { const n = u64(); const s = hdrBuf.toString("utf8", p, p + n); p += n; return s; };

p += 4; // GGUF
const ver = u32(), nTensors = u64(), nKv = u64();
const meta = {};
const skipVal = (t) => {
  if (t === 0 || t === 1 || t === 7) return u8();
  if (t === 2 || t === 3) { p += 2; return 0; }
  if (t === 4) return u32();
  if (t === 5) return i32();
  if (t === 6) return f32();
  if (t === 8) return rstr();
  if (t === 9) {
    const et = u32(), ln = u64();
    if (et === 8) {
      const arr = new Array(ln);
      for (let i = 0; i < ln; i++) arr[i] = rstr();
      return arr;
    }
    const sz = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 }[et];
    p += sz * ln;
    return null;
  }
  if (t === 10 || t === 11 || t === 12) return u64();
  throw new Error("Unknown GGUF type " + t);
};
for (let i = 0; i < nKv; i++) {
  const k = rstr(), t = u32();
  const v = skipVal(t);
  if (k === "tokenizer.ggml.tokens" || k.startsWith("tokenizer.ggml.bos") || k.startsWith("tokenizer.ggml.eos")) {
    meta[k] = v;
  }
}
const tensors = new Map();
for (let i = 0; i < nTensors; i++) {
  const name = rstr();
  const nd = u32();
  const dims = [];
  for (let d = 0; d < nd; d++) dims.push(u64());
  const type = u32();
  const off = u64();
  tensors.set(name, { dims, type, off });
}
const dataOff = Math.ceil(p / 32) * 32;

const dModel = 2560, dFf = 6912, kvDim = 640, nLayersTotal = 30, layersPerTrunk = 6;
const vocabTotal = meta["tokenizer.ggml.tokens"].length; // 128256
const nHeadShards = 4;
const rowsPerHead = vocabTotal / nHeadShards; // 32064 exact

const readF32 = (name, n) => {
  const t = tensors.get(name);
  const b = Buffer.alloc(n * 4);
  readSync(fd, b, 0, n * 4, dataOff + t.off);
  return b;
};

// Allocate scratch in Wasm for TQ2 -> TL1 repacking
const tmpTq2 = e.alloc((dFf * dModel / 256) * 66);
const tmpTl1 = e.alloc(Math.ceil(dFf / 16) * Math.ceil(dModel / 16) * 64);

const repackTl1 = (name, m, k) => {
  const t = tensors.get(name);
  const rawBytes = (m * k / 256) * 66;
  readSync(fd, new Uint8Array(e.memory.buffer, tmpTq2, rawBytes), 0, rawBytes, dataOff + t.off);
  const scale = e.repack_tq2_to_tl1(tmpTq2, tmpTl1, m, k);
  const tl1Bytes = Math.ceil(m / 16) * Math.ceil(k / 16) * 64;
  const scBuf = Buffer.alloc(4);
  scBuf.writeFloatLE(scale, 0);
  const wBuf = Buffer.from(new Uint8Array(e.memory.buffer, tmpTl1, tl1Bytes));
  return [scBuf, wBuf];
};

const manifest = {
  model: "microsoft/bitnet-b1.58-2B-4T",
  d_model: dModel,
  d_ff: dFf,
  n_layers: nLayersTotal,
  n_heads: 20,
  n_kv_heads: 5,
  vocab: vocabTotal,
  bos_id: meta["tokenizer.ggml.bos_token_id"],
  eos_id: meta["tokenizer.ggml.eos_token_id"],
  trunks: [],
  heads: [],
};

// 1. Pack 5 Trunk Shards (6 layers each)
for (let s = 0; s < nLayersTotal / layersPerTrunk; s++) {
  const lStart = s * layersPerTrunk;
  const chunks = [];
  const hdr = Buffer.alloc(16);
  hdr.writeUInt32LE(layersPerTrunk, 0);
  hdr.writeUInt32LE(dModel, 4);
  hdr.writeUInt32LE(dFf, 8);
  hdr.writeUInt32LE(kvDim, 12);
  chunks.push(hdr);
  for (let l = lStart; l < lStart + layersPerTrunk; l++) {
    chunks.push(readF32(`blk.${l}.attn_norm.weight`, dModel));
    chunks.push(readF32(`blk.${l}.attn_sub_norm.weight`, dModel));
    chunks.push(readF32(`blk.${l}.ffn_norm.weight`, dModel));
    chunks.push(readF32(`blk.${l}.ffn_sub_norm.weight`, dFf));
    for (const [suf, m, k] of [
      ["attn_q.weight", dModel, dModel],
      ["attn_k.weight", kvDim, dModel],
      ["attn_v.weight", kvDim, dModel],
      ["attn_output.weight", dModel, dModel],
      ["ffn_gate.weight", dFf, dModel],
      ["ffn_up.weight", dFf, dModel],
      ["ffn_down.weight", dModel, dFf],
    ]) {
      chunks.push(...repackTl1(`blk.${l}.${suf}`, m, k));
    }
  }
  const out = Buffer.concat(chunks);
  const fname = `trunk_${s}.bin`;
  writeFileSync(`${outDir}/${fname}`, out);
  const sha = createHash("sha256").update(out).digest("hex");
  manifest.trunks.push({ shard: s, layers: [lStart, lStart + layersPerTrunk - 1], file: fname, bytes: out.length, sha256: sha });
  console.log(`Packed ${fname}: layers ${lStart}..${lStart + layersPerTrunk - 1}, ${(out.length / 1048576).toFixed(2)} MiB`);
}

// 2. Pack 4 INT8 Head Shards (using exact Wasm quantize_f16_rows_to_i8!)
const outputNorm = readF32("output_norm.weight", dModel);
const embTensor = tensors.get("token_embd.weight");
e.reset_heap();
const chunkRows = 2048;
const tmpF16 = e.alloc(chunkRows * dModel * 2);
const tmpI8 = e.alloc(chunkRows * dModel);
const tmpSc = e.alloc(chunkRows * 4);

for (let h = 0; h < nHeadShards; h++) {
  const rowStart = h * rowsPerHead;
  const hdr = Buffer.alloc(16);
  hdr.writeUInt32LE(rowsPerHead, 0);
  hdr.writeUInt32LE(dModel, 4);
  hdr.writeUInt32LE(rowStart, 8);
  hdr.writeUInt32LE(2, 12); // emb_is_f16 = 2 (INT8 + f32 scales)

  const i8Parts = [];
  const scParts = [];
  for (let r = 0; r < rowsPerHead; r += chunkRows) {
    const n = Math.min(chunkRows, rowsPerHead - r);
    const f16Bytes = n * dModel * 2;
    const fileOff = dataOff + embTensor.off + (rowStart + r) * dModel * 2;
    readSync(fd, new Uint8Array(e.memory.buffer, tmpF16, f16Bytes), 0, f16Bytes, fileOff);
    e.quantize_f16_rows_to_i8(tmpF16, tmpI8, tmpSc, n, dModel);
    i8Parts.push(Buffer.from(new Uint8Array(e.memory.buffer, tmpI8, n * dModel)));
    scParts.push(Buffer.from(new Uint8Array(e.memory.buffer, tmpSc, n * 4)));
  }
  // Layout: [16B hdr][output_norm f32 (10240B)][rows*dModel int8][rows*4 f32 scales]
  const out = Buffer.concat([hdr, outputNorm, ...i8Parts, ...scParts]);
  const fname = `head_${h}.bin`;
  writeFileSync(`${outDir}/${fname}`, out);
  const sha = createHash("sha256").update(out).digest("hex");
  manifest.heads.push({ shard: h, row_start: rowStart, rows: rowsPerHead, file: fname, bytes: out.length, sha256: sha });
  console.log(`Packed ${fname}: rows ${rowStart}..${rowStart + rowsPerHead - 1}, ${(out.length / 1048576).toFixed(2)} MiB`);
}

// 3. Save tokenizer.json
const tokJson = JSON.stringify({
  bos_id: meta["tokenizer.ggml.bos_token_id"],
  eos_id: meta["tokenizer.ggml.eos_token_id"],
  tokens: meta["tokenizer.ggml.tokens"],
});
writeFileSync(`${outDir}/tokenizer.json`, tokJson);
manifest.tokenizer = { file: "tokenizer.json", bytes: Buffer.byteLength(tokJson), sha256: createHash("sha256").update(tokJson).digest("hex") };
writeFileSync(`${outDir}/manifest.json`, JSON.stringify(manifest, null, 2));
closeSync(fd);
console.log("DONE! Manifest saved to", `${outDir}/manifest.json`);
