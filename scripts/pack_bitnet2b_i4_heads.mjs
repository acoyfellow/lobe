// Pack 2 INT4 SIMD Head shards (64,128 rows each = 128,256 vocab) for 7-DO BitNet-b1.58-2B-4T spine.
import { openSync, readSync, closeSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

const ggufPath = "/Users/jcoeyman/cloudflare/bitnet-wasm/models/bitnet-2b4t-tq2_0.gguf";
const wasmPath = "src/bitnet_transformer.wasm";
const outDir = "/tmp/bitnet-2b4t-i4-heads";
mkdirSync(outDir, { recursive: true });

const wasmBytes = readFileSync(wasmPath);
const inst = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), {});
const e = inst.exports;
e.reset_heap();

const fd = openSync(ggufPath, "r");
const hdrBuf = Buffer.alloc(16 * 1024 * 1024);
readSync(fd, hdrBuf, 0, hdrBuf.length, 0);
const dv = new DataView(hdrBuf.buffer, hdrBuf.byteOffset, hdrBuf.byteLength);
let p = 4;
const u8 = () => hdrBuf[p++];
const u32 = () => { const v = dv.getUint32(p, true); p += 4; return v; };
const i32 = () => { const v = dv.getInt32(p, true); p += 4; return v; };
const f32 = () => { const v = dv.getFloat32(p, true); p += 4; return v; };
const u64 = () => { const v = Number(dv.getBigUint64(p, true)); p += 8; return v; };
const rstr = () => { const n = u64(); const s = hdrBuf.toString("utf8", p, p + n); p += n; return s; };
const ver = u32(), nTensors = u64(), nKv = u64();
const skipVal = (t) => {
  if (t === 0 || t === 1 || t === 7) return u8();
  if (t === 2 || t === 3) { p += 2; return 0; }
  if (t === 4) return u32();
  if (t === 5) return i32();
  if (t === 6) return f32();
  if (t === 8) return rstr();
  if (t === 9) {
    const et = u32(), ln = u64();
    if (et === 8) { for (let i = 0; i < ln; i++) rstr(); return null; }
    const sz = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 }[et];
    p += sz * ln;
    return null;
  }
  if (t === 10 || t === 11 || t === 12) return u64();
  throw new Error("Unknown GGUF type " + t);
};
for (let i = 0; i < nKv; i++) { rstr(); skipVal(u32()); }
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

const dModel = 2560, vocabTotal = 128256, nHeads = 2, rowsPerHead = vocabTotal / nHeads; // 64128
const normT = tensors.get("output_norm.weight");
const outputNorm = Buffer.alloc(dModel * 4);
readSync(fd, outputNorm, 0, dModel * 4, dataOff + normT.off);

const embT = tensors.get("token_embd.weight");
const chunkRows = 2048;
const tmpF16 = e.alloc(chunkRows * dModel * 2);
const tmpI4 = e.alloc(chunkRows * (dModel / 2));
const tmpSc = e.alloc(chunkRows * 4);

for (let h = 0; h < nHeads; h++) {
  const rowStart = h * rowsPerHead;
  const hdr = Buffer.alloc(16);
  hdr.writeUInt32LE(rowsPerHead, 0);
  hdr.writeUInt32LE(dModel, 4);
  hdr.writeUInt32LE(rowStart, 8);
  hdr.writeUInt32LE(3, 12); // emb_is_f16 = 3 (INT4 SIMD + f32 scales)

  const i4Parts = [];
  const scParts = [];
  for (let r = 0; r < rowsPerHead; r += chunkRows) {
    const n = Math.min(chunkRows, rowsPerHead - r);
    const f16Bytes = n * dModel * 2;
    const fileOff = dataOff + embT.off + (rowStart + r) * dModel * 2;
    readSync(fd, new Uint8Array(e.memory.buffer, tmpF16, f16Bytes), 0, f16Bytes, fileOff);
    e.quantize_f16_rows_to_i4(tmpF16, tmpI4, tmpSc, n, dModel);
    i4Parts.push(Buffer.from(new Uint8Array(e.memory.buffer, tmpI4, n * (dModel / 2))));
    scParts.push(Buffer.from(new Uint8Array(e.memory.buffer, tmpSc, n * 4)));
  }
  const out = Buffer.concat([hdr, outputNorm, ...i4Parts, ...scParts]);
  const fname = `head_i4_${h}.bin`;
  writeFileSync(`${outDir}/${fname}`, out);
  console.log(`Packed ${fname}: rows ${rowStart}..${rowStart + rowsPerHead - 1}, ${(out.length / 1048576).toFixed(2)} MiB, sha256=${createHash("sha256").update(out).digest("hex").slice(0, 16)}`);
}
closeSync(fd);
