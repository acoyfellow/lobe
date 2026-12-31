// Extract { bos_id, eos_id, tokens, merges } from bitnet-2b4t-tq2_0.gguf into tokenizer-v2.json.
// Leaves legacy tokenizer.json untouched on R2 for easy rollback.
import { openSync, readSync, closeSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const ggufPath = process.argv[2] || "/Users/jcoeyman/cloudflare/bitnet-wasm/models/bitnet-2b4t-tq2_0.gguf";
const outPath = process.argv[3] || "/tmp/tokenizer-v2.json";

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

u32(); // version
u64(); // nTensors
const nKv = u64();
const meta = {};
const readVal = (t, keep) => {
  if (t === 0 || t === 1 || t === 7) return u8();
  if (t === 2 || t === 3) { p += 2; return 0; }
  if (t === 4) return u32();
  if (t === 5) return i32();
  if (t === 6) return f32();
  if (t === 8) return rstr();
  if (t === 9) {
    const et = u32(), ln = u64();
    if (et === 8) {
      if (!keep) { for (let i = 0; i < ln; i++) { const n = u64(); p += n; } return null; }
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
const WANT = new Set([
  "tokenizer.ggml.tokens",
  "tokenizer.ggml.merges",
  "tokenizer.ggml.bos_token_id",
  "tokenizer.ggml.eos_token_id",
]);
for (let i = 0; i < nKv; i++) {
  const k = rstr(), t = u32();
  const v = readVal(t, WANT.has(k));
  if (WANT.has(k)) meta[k] = v;
}
closeSync(fd);

const doc = {
  bos_id: meta["tokenizer.ggml.bos_token_id"],
  eos_id: meta["tokenizer.ggml.eos_token_id"],
  tokens: meta["tokenizer.ggml.tokens"],
  merges: meta["tokenizer.ggml.merges"],
};
const json = JSON.stringify(doc);
writeFileSync(outPath, json);
console.log(JSON.stringify({
  outPath,
  tokens: doc.tokens.length,
  merges: doc.merges.length,
  bos_id: doc.bos_id,
  eos_id: doc.eos_id,
  bytes: Buffer.byteLength(json),
  mib: +(Buffer.byteLength(json) / 1048576).toFixed(2),
  sha256: createHash("sha256").update(json).digest("hex"),
}, null, 2));
