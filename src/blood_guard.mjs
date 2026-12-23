// Capability-safe 0-import Blood v0.0.19 Wasm guard for .lobe cartridges & ragged R2 manifests.
// Source: blood/lobe_guard/src/lib.blood (compiled with blood v0.0.19 --target wasm32-unknown-unknown --emit cdylib --release --opt z)

export const BLOOD_GUARD_ENGINE = "blood-wasm-0.0.19";
export const MAX_CARTRIDGE_WASM_BYTES = 65536;
export const DEFAULT_BLOOD_GUARD_B64 = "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";
export const DEFAULT_BLOOD_GUARD_BYTES = 2677;

let bundledWasmMod = null;
let cachedDefaultGuard = null;

export function registerBundledBloodGuard(wasmModule) {
  bundledWasmMod = wasmModule;
  cachedDefaultGuard = null;
}

export function b64ToUint8(b64) {
  const clean = String(b64 || "").trim();
  if (!clean) return new Uint8Array(0);
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function readU32Leb(u8, pos) {
  let val = 0, shift = 0, p = pos;
  while (p < u8.length && shift <= 28) {
    const b = u8[p++];
    val |= (b & 0x7f) << shift;
    if ((b & 0x80) === 0) return { val: val >>> 0, next: p };
    shift += 7;
  }
  throw new Error("Invalid cartridge Wasm: malformed LEB128");
}

// Pure-JS Wasm binary section verifier (works inside Cloudflare Workers without WebAssembly.compile).
export function inspectWasmBinarySections(wasmBytes) {
  if (!(wasmBytes instanceof Uint8Array) || wasmBytes.length < 8) {
    throw new Error("Invalid cartridge Wasm: empty or truncated binary");
  }
  if (wasmBytes.length > MAX_CARTRIDGE_WASM_BYTES) {
    throw new Error(`Rejected cartridge Wasm: ${wasmBytes.length} bytes exceeds ${MAX_CARTRIDGE_WASM_BYTES} byte limit`);
  }
  if (wasmBytes[0] !== 0x00 || wasmBytes[1] !== 0x61 || wasmBytes[2] !== 0x73 || wasmBytes[3] !== 0x6d) {
    throw new Error("Invalid cartridge Wasm: bad magic header");
  }
  if (wasmBytes[4] !== 0x01 || wasmBytes[5] !== 0x00 || wasmBytes[6] !== 0x00 || wasmBytes[7] !== 0x00) {
    throw new Error("Invalid cartridge Wasm: unsupported version");
  }
  let pos = 8;
  let importCount = 0;
  const exportNames = [];
  const dec = new TextDecoder();
  while (pos < wasmBytes.length) {
    const secId = wasmBytes[pos++];
    const sz = readU32Leb(wasmBytes, pos);
    pos = sz.next;
    const end = pos + sz.val;
    if (end > wasmBytes.length) throw new Error("Invalid cartridge Wasm: truncated section");
    if (secId === 2) {
      // Import section
      const cnt = readU32Leb(wasmBytes, pos);
      importCount += cnt.val;
    } else if (secId === 7) {
      // Export section
      const cnt = readU32Leb(wasmBytes, pos);
      let ep = cnt.next;
      for (let i = 0; i < cnt.val && ep < end; i++) {
        const nLen = readU32Leb(wasmBytes, ep);
        const name = dec.decode(wasmBytes.subarray(nLen.next, nLen.next + nLen.val));
        exportNames.push(name);
        ep = nLen.next + nLen.val + 1; // kind byte
        ep = readU32Leb(wasmBytes, ep).next; // index
      }
    }
    pos = end;
  }
  if (importCount > 0) {
    throw new Error(`Rejected cartridge code: Wasm module must have 0 imports (found ${importCount})`);
  }
  return { bytes: wasmBytes.length, imports: 0, exports: exportNames };
}

export async function verifyZeroImportWasm(wasmBytes) {
  const staticCheck = inspectWasmBinarySections(wasmBytes);
  try {
    const mod = await WebAssembly.compile(wasmBytes);
    const imports = WebAssembly.Module.imports(mod);
    if (imports.length > 0) {
      const names = imports.slice(0, 3).map((i) => `${i.module}.${i.name}`).join(", ");
      throw new Error(`Rejected cartridge code: Wasm module must have 0 imports (found ${imports.length}: ${names})`);
    }
    const exports = WebAssembly.Module.exports(mod).map((e) => e.name);
    return { mod, bytes: wasmBytes.length, imports: 0, exports };
  } catch (e) {
    // Cloudflare Workers disallows dynamic WebAssembly.compile(); static binary verification already enforced 0 imports.
    if (e instanceof Error && /disallowed by embedder/i.test(e.message)) {
      return { mod: null, ...staticCheck };
    }
    throw e;
  }
}

async function wrapModule(mod, byteLen) {
  const imports = WebAssembly.Module.imports(mod);
  if (imports.length > 0) {
    throw new Error(`Rejected cartridge code: Wasm module must have 0 imports (found ${imports.length})`);
  }
  const exports = WebAssembly.Module.exports(mod).map((e) => e.name);
  const inst = await WebAssembly.instantiate(mod, {});
  const e = inst.exports;
  if (typeof e.__wasm_call_ctors === "function") e.__wasm_call_ctors();

  const encoder = new TextEncoder();
  return {
    engine: BLOOD_GUARD_ENGINE,
    bytes: byteLen,
    imports: 0,
    exports,
    criticStep(step, entropy, margin, surprise, maxEntropy = 2.2, minMargin = 0.35) {
      if (typeof e.lobe_critic_step !== "function") return 0;
      return e.lobe_critic_step(
        step | 0,
        Math.round((Number(entropy) || 0) * 1000) | 0,
        Math.round((Number(margin) || 0) * 1000) | 0,
        Math.round((Number(surprise) || 0) * 1000) | 0,
        Math.round((Number(maxEntropy) || 2.2) * 1000) | 0,
        Math.round((Number(minMargin) || 0.35) * 1000) | 0,
      );
    },
    validateRagged(r2Offset, rowBytes, numRows, maxShardBytes) {
      if (typeof e.lobe_validate_ragged !== "function") return { ok: false, code: -99, detail: "missing export" };
      const code = e.lobe_validate_ragged(
        BigInt(r2Offset),
        Number(rowBytes) >>> 0,
        Number(numRows) >>> 0,
        BigInt(maxShardBytes),
      );
      const detail =
        code === 0 ? "ok"
        : code === -1 ? "zero row_bytes or num_rows"
        : code === -2 ? "unaligned r2_offset (must be 16B aligned) or odd row_bytes"
        : "offset + span exceeds max_shard_bytes";
      return { ok: code === 0, code, detail };
    },
    validateJsonBytes(text) {
      if (typeof e.lobe_validate_json_bytes !== "function" || typeof e.blood_alloc !== "function") {
        return null;
      }
      const raw = encoder.encode(String(text || ""));
      if (raw.length === 0) return false;
      const ptr = e.blood_alloc(raw.length, 1) >>> 0;
      if (!ptr) return false;
      try {
        new Uint8Array(e.memory.buffer, ptr, raw.length).set(raw);
        return e.lobe_validate_json_bytes(ptr, raw.length) === 1;
      } finally {
        e.blood_free(ptr, raw.length);
      }
    },
  };
}

export async function instantiateBloodGuard(wasmBytes) {
  const meta = await verifyZeroImportWasm(wasmBytes);
  if (!meta.mod) throw new Error("Runtime does not allow dynamic Wasm compilation");
  return wrapModule(meta.mod, meta.bytes);
}

export function getDefaultBloodGuard() {
  if (!cachedDefaultGuard) {
    cachedDefaultGuard = (async () => {
      if (bundledWasmMod) {
        return wrapModule(bundledWasmMod, DEFAULT_BLOOD_GUARD_BYTES);
      }
      return instantiateBloodGuard(b64ToUint8(DEFAULT_BLOOD_GUARD_B64));
    })();
  }
  return cachedDefaultGuard;
}
