// Formal .lobe v2 binary cartridge codec, multi-cartridge stacker, and deterministic minter.
// Backward-compatible with Soma v1 .lobe files.

export const LOBE_MAGIC = 0x45424f4c; // "LOBE" in LE
export const LOBE_VERSION = 2;
export const DEFAULT_SPINE = "lfm2-1.2b";
export const DEFAULT_SPINE_HASH = "4c464d3231326230"; // 8-byte hex spine id for LFM2-1.2B
export const DEFAULT_HIDDEN_DIM = 2048;
export const DEFAULT_JEPA_DIM = 64;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes, end = bytes.length) {
  let c = 0xffffffff;
  for (let i = 0; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function sha256Hex(bytes) {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes8(hex) {
  const clean = String(hex || DEFAULT_SPINE_HASH).replace(/[^0-9a-f]/gi, "").padEnd(16, "0").slice(0, 16);
  const out = new Uint8Array(8);
  for (let i = 0; i < 8; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  return out;
}

function bytes8ToHex(u8) {
  return Array.from(u8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function encodeLobe({
  name,
  spine = DEFAULT_SPINE,
  spineHash = DEFAULT_SPINE_HASH,
  task = "",
  hiddenDim = DEFAULT_HIDDEN_DIM,
  rank = 2,
  alpha = 0.08,
  loraA = null,
  loraB = null,
  biasIds = null,
  biasVals = null,
  jepaCentroid = null,
  systemPrompt = "",
  critic = null,
  criticWasmB64 = null,
  verifier = null,
  receipt = null,
  explicitBiases = null,
  createdAt = new Date().toISOString(),
}) {
  const r = rank | 0;
  const H = hiddenDim | 0;
  const A = loraA ? new Float32Array(loraA) : new Float32Array(r * H);
  const B = loraB ? new Float32Array(loraB) : new Float32Array(H * r);
  const bIds = biasIds ? new Uint32Array(biasIds) : new Uint32Array(0);
  const bVals = biasVals ? new Float32Array(biasVals) : new Float32Array(0);
  const jepa = jepaCentroid ? new Float32Array(jepaCentroid) : new Float32Array(DEFAULT_JEPA_DIM);

  const meta = {
    name: String(name || "unnamed"),
    spine,
    spineHash,
    task: String(task || ""),
    hiddenDim: H,
    rank: r,
    alpha: Number(alpha),
    nBiases: bIds.length,
    jepaDim: jepa.length,
    systemPrompt: String(systemPrompt || ""),
    critic: critic || {
      maxEntropy: 2.35,
      emaEntropy: 1.95,
      minMargin: 0.25,
      repN: 3,
      jepaMaxEnergy: 0.92,
    },
    criticWasmB64: criticWasmB64 ? String(criticWasmB64) : null,
    verifier: verifier && typeof verifier === "object" ? verifier : null,
    receipt: receipt && typeof receipt === "object" ? receipt : null,
    createdAt,
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(meta));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  // v2 header: 4 (magic) + 2 (ver) + 2 (flags) + 8 (spineHash) + 4 (jsonLen) = 20 bytes
  const headerLen = 20 + jsonBytes.length + jsonPad;
  const payloadLen =
    A.byteLength +
    B.byteLength +
    bIds.byteLength +
    bVals.byteLength +
    jepa.byteLength;
  const totalLen = headerLen + payloadLen + 4;

  const buf = new ArrayBuffer(totalLen);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);

  let flags = 0x08; // bit 3 = stackable
  if (r > 0) flags |= 0x01;
  if (bIds.length > 0) flags |= 0x02;
  if (jepa.length > 0) flags |= 0x04;

  dv.setUint32(0, LOBE_MAGIC, true);
  dv.setUint16(4, LOBE_VERSION, true);
  dv.setUint16(6, flags, true);
  u8.set(hexToBytes8(spineHash), 8);
  dv.setUint32(16, jsonBytes.length, true);
  u8.set(jsonBytes, 20);

  let off = headerLen;
  u8.set(new Uint8Array(A.buffer, A.byteOffset, A.byteLength), off); off += A.byteLength;
  u8.set(new Uint8Array(B.buffer, B.byteOffset, B.byteLength), off); off += B.byteLength;
  u8.set(new Uint8Array(bIds.buffer, bIds.byteOffset, bIds.byteLength), off); off += bIds.byteLength;
  u8.set(new Uint8Array(bVals.buffer, bVals.byteOffset, bVals.byteLength), off); off += bVals.byteLength;
  u8.set(new Uint8Array(jepa.buffer, jepa.byteOffset, jepa.byteLength), off); off += jepa.byteLength;

  const checksum = crc32(u8, totalLen - 4);
  dv.setUint32(totalLen - 4, checksum, true);
  return u8;
}

export function decodeLobe(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (u8.byteLength < 20) throw new Error(`lobe too small: ${u8.byteLength} bytes`);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const magic = dv.getUint32(0, true);
  if (magic !== LOBE_MAGIC) throw new Error(`invalid lobe magic: 0x${magic.toString(16)}`);
  const version = dv.getUint16(4, true);
  if (version !== 1 && version !== 2) throw new Error(`unsupported lobe version: ${version}`);
  const flags = dv.getUint16(6, true);

  const expectedCrc = dv.getUint32(u8.byteLength - 4, true);
  const actualCrc = crc32(u8, u8.byteLength - 4);
  if (expectedCrc !== actualCrc) {
    throw new Error(`lobe crc32 mismatch: expected ${expectedCrc.toString(16)}, got ${actualCrc.toString(16)}`);
  }

  let off = 8;
  let spineHash = DEFAULT_SPINE_HASH;
  if (version >= 2) {
    spineHash = bytes8ToHex(u8.subarray(8, 16));
    off = 16;
  }
  const jsonLen = dv.getUint32(off, true);
  off += 4;
  const meta = JSON.parse(new TextDecoder().decode(u8.subarray(off, off + jsonLen)));
  const jsonPad = (4 - (jsonLen % 4)) % 4;
  off += jsonLen + jsonPad;

  const H = meta.hiddenDim || DEFAULT_HIDDEN_DIM;
  const r = meta.rank || 0;
  const nB = meta.nBiases || 0;
  const jD = meta.jepaDim || DEFAULT_JEPA_DIM;

  const readF32 = (n) => {
    const out = new Float32Array(n);
    const bytes = n * 4;
    new Uint8Array(out.buffer).set(u8.subarray(off, off + bytes));
    off += bytes;
    return out;
  };
  const readU32 = (n) => {
    const out = new Uint32Array(n);
    const bytes = n * 4;
    new Uint8Array(out.buffer).set(u8.subarray(off, off + bytes));
    off += bytes;
    return out;
  };

  const loraA = readF32(r * H);
  const loraB = readF32(H * r);
  const biasIds = readU32(nB);
  const biasVals = readF32(nB);
  const jepaCentroid = readF32(jD);

  return {
    version,
    flags,
    spine: meta.spine || DEFAULT_SPINE,
    spineHash: meta.spineHash || spineHash,
    name: meta.name,
    task: meta.task || "",
    hiddenDim: H,
    rank: r,
    alpha: meta.alpha ?? 0.08,
    nBiases: nB,
    jepaDim: jD,
    systemPrompt: meta.systemPrompt || "",
    critic: meta.critic || {},
    criticWasmB64: meta.criticWasmB64 || null,
    verifier: meta.verifier || null,
    receipt: meta.receipt || null,
    createdAt: meta.createdAt || null,
    loraA,
    loraB,
    biasIds,
    biasVals,
    jepaCentroid,
    bytes: u8.byteLength,
    crc32: actualCrc.toString(16).padStart(8, "0"),
  };
}

// Multi-cartridge composition on the same frozen spine:
// scales stacked low-rank deltas and sparse biases by 1/N by default (scaleMode: "mean")
// to prevent activation norm blow-up when stacking cartridges, averages JEPA centroids,
// concatenates concise system directives, and takes the strictest critic envelope.
export function composeLobes(lobes, opts = {}) {
  const valid = (lobes || []).filter((l) => l && l.name && l.name !== "base");
  if (!valid.length) {
    return {
      name: "base",
      stack: [],
      spine: DEFAULT_SPINE,
      spineHash: DEFAULT_SPINE_HASH,
      hiddenDim: DEFAULT_HIDDEN_DIM,
      totalRank: 0,
      scaleMode: opts.scale === "sum" ? "sum" : "mean",
      deltaScale: 1,
      deltas: [],
      biasIds: new Uint32Array(0),
      biasVals: new Float32Array(0),
      jepaCentroid: new Float32Array(DEFAULT_JEPA_DIM),
      systemPrompt: "",
      critic: {},
      totalBytes: 0,
      crc32s: [],
    };
  }

  const H = valid[0].hiddenDim || DEFAULT_HIDDEN_DIM;
  const jD = valid[0].jepaDim || DEFAULT_JEPA_DIM;
  const deltas = [];
  const biasMap = new Map();
  const jepaSum = new Float32Array(jD);
  const prompts = [];
  const seenPrompts = new Set();
  const critic = {
    maxEntropy: Infinity,
    emaEntropy: Infinity,
    minMargin: 0,
    repN: 3,
    jepaMaxEnergy: Infinity,
  };
  const scaleMode = opts.scale === "sum" ? "sum" : "mean";
  const deltaCount = valid.filter((l) => l.rank > 0 && l.loraA && l.loraB).length;
  const deltaScale = scaleMode === "mean" && deltaCount > 1 ? 1 / deltaCount : 1;
  const biasScale = scaleMode === "mean" && valid.length > 1 ? 1 / valid.length : 1;
  let totalRank = 0;
  let totalBytes = 0;

  for (const l of valid) {
    totalBytes += l.bytes || 0;
    if (l.rank > 0 && l.loraA && l.loraB) {
      totalRank += l.rank;
      deltas.push({ rank: l.rank, alpha: (l.alpha ?? 0.08) * deltaScale, loraA: l.loraA, loraB: l.loraB });
    }
    if (l.biasIds && l.biasVals) {
      for (let i = 0; i < l.biasIds.length; i++) {
        const id = l.biasIds[i];
        const next = (biasMap.get(id) || 0) + l.biasVals[i] * biasScale;
        biasMap.set(id, Math.max(-6.0, Math.min(6.0, next)));
      }
    }
    if (l.jepaCentroid) {
      for (let i = 0; i < Math.min(jD, l.jepaCentroid.length); i++) jepaSum[i] += l.jepaCentroid[i];
    }
    const sp = String(l.systemPrompt || "").trim();
    if (sp && !seenPrompts.has(sp)) {
      seenPrompts.add(sp);
      prompts.push(sp);
    }
    const c = l.critic || {};
    if (typeof c.maxEntropy === "number") critic.maxEntropy = Math.min(critic.maxEntropy, c.maxEntropy);
    if (typeof c.emaEntropy === "number") critic.emaEntropy = Math.min(critic.emaEntropy, c.emaEntropy);
    if (typeof c.minMargin === "number") critic.minMargin = Math.max(critic.minMargin, c.minMargin);
    if (typeof c.repN === "number") critic.repN = Math.min(critic.repN, c.repN);
    if (typeof c.jepaMaxEnergy === "number") critic.jepaMaxEnergy = Math.min(critic.jepaMaxEnergy, c.jepaMaxEnergy);
  }

  let norm = 0;
  for (let i = 0; i < jD; i++) norm += jepaSum[i] * jepaSum[i];
  norm = Math.sqrt(norm);
  if (norm > 1e-8) {
    for (let i = 0; i < jD; i++) jepaSum[i] /= norm;
  }

  const sortedIds = Array.from(biasMap.keys()).sort((a, b) => a - b);
  const biasIds = new Uint32Array(sortedIds.length);
  const biasVals = new Float32Array(sortedIds.length);
  for (let i = 0; i < sortedIds.length; i++) {
    biasIds[i] = sortedIds[i];
    biasVals[i] = biasMap.get(sortedIds[i]);
  }

  if (!Number.isFinite(critic.maxEntropy)) delete critic.maxEntropy;
  if (!Number.isFinite(critic.emaEntropy)) delete critic.emaEntropy;
  if (!Number.isFinite(critic.jepaMaxEnergy)) delete critic.jepaMaxEnergy;

  return {
    name: valid.map((l) => l.name).join("+"),
    stack: valid.map((l) => l.name),
    spine: valid[0].spine || DEFAULT_SPINE,
    spineHash: valid[0].spineHash || DEFAULT_SPINE_HASH,
    hiddenDim: H,
    totalRank,
    scaleMode,
    deltaScale,
    deltas,
    biasIds,
    biasVals,
    jepaCentroid: jepaSum,
    systemPrompt: prompts.join(" "),
    critic,
    totalBytes,
    crc32s: valid.map((l) => l.crc32),
  };
}

export function applyComposedDeltas(hidden, composed) {
  if (!composed || !composed.deltas || !composed.deltas.length) return;
  const H = hidden.length;
  for (let d = 0; d < composed.deltas.length; d++) {
    const { rank: r, alpha, loraA: A, loraB: B } = composed.deltas[d];
    if (!r || !A || !B) continue;
    const scale = alpha / r;
    const z = new Float32Array(r);
    for (let j = 0; j < r; j++) {
      let s = 0;
      const off = j * H;
      for (let i = 0; i < H; i++) s += A[off + i] * hidden[i];
      z[j] = s * scale;
    }
    for (let i = 0; i < H; i++) {
      let delta = 0;
      const off = i * r;
      for (let j = 0; j < r; j++) delta += B[off + j] * z[j];
      hidden[i] += delta;
    }
  }
}

// Deterministic seeded PRNG (Mulberry32) for reproducible cartridge minting
function seededRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return () => {
    h |= 0; h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function slugifyLobeId(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || `lobe-${Date.now().toString(36)}`;
}

// Synthesize a valid .lobe v2 binary cartridge from a task description + optional examples.
export async function mintLobe({
  criticWasmB64 = null,
  name,
  task,
  examples = [],
  systemPrompt = "",
  critic = null,
  verifier = null,
  receipt = null,
  explicitBiases = null,
  rank = 2,
  alpha = 0.08,
  tokenizer = null,
}) {
  const cleanTask = String(task || "").trim();
  if (!cleanTask) throw new Error("mintLobe requires a non-empty task description");
  const id = slugifyLobeId(name || cleanTask.split(/\s+/).slice(0, 3).join("-"));
  const rng = seededRng(`${id}:${cleanTask}`);

  const H = DEFAULT_HIDDEN_DIM;
  const r = Math.max(1, Math.min(8, rank | 0));
  const loraA = new Float32Array(r * H);
  const loraB = new Float32Array(H * r);
  for (let i = 0; i < loraA.length; i++) loraA[i] = (rng() - 0.5) * 0.015;
  for (let i = 0; i < loraB.length; i++) loraB[i] = (rng() - 0.5) * 0.015;

  const jepaCentroid = new Float32Array(DEFAULT_JEPA_DIM);
  let jNorm = 0;
  for (let i = 0; i < DEFAULT_JEPA_DIM; i++) {
    jepaCentroid[i] = rng() - 0.5;
    jNorm += jepaCentroid[i] * jepaCentroid[i];
  }
  jNorm = Math.sqrt(jNorm) || 1;
  for (let i = 0; i < DEFAULT_JEPA_DIM; i++) jepaCentroid[i] /= jNorm;

  // Build concise directive from task + examples
  const lower = cleanTask.toLowerCase();
  let directive = String(systemPrompt || "").trim();
  if (!directive) {
    if (lower.includes("json")) {
      directive = "Reply with strictly valid minified JSON only. No markdown fences or prose.";
    } else if (lower.includes("regex") || lower.includes("regular expression")) {
      directive = "Reply with ONLY a single anchored JavaScript regex literal like /^\\d{5}$/. No explanation.";
    } else if (lower.includes("sql")) {
      directive = "Reply with ONLY valid SQLite SQL. No markdown fences or explanation.";
    } else if (lower.includes("math") || lower.includes("number") || lower.includes("arithmetic")) {
      directive = "Reply with ONLY the exact final number. No explanation.";
    } else {
      directive = `Follow this domain rule strictly: ${cleanTask.slice(0, 180)} Be concise and exact.`;
    }
  }

  // Extract sparse head logit biases if tokenizer is provided
  const biasMap = new Map();
  if (tokenizer && typeof tokenizer.encode === "function") {
    const pushBias = (str, val) => {
      const toks = tokenizer.encode(str);
      if (toks.length === 1) biasMap.set(toks[0], val);
    };
    if (lower.includes("json")) {
      pushBias("{", 0.55); pushBias("}", 0.35); pushBias("\"", 0.25); pushBias("```", -2.5);
    }
    if (lower.includes("regex")) {
      pushBias("/", 0.45); pushBias("^", 0.45); pushBias("$", 0.45); pushBias("```", -2.5);
    }
    if (explicitBiases && typeof explicitBiases === "object") {
      for (const [tokStr, val] of Object.entries(explicitBiases)) {
        const toks = tokenizer.encode(String(tokStr), false);
        if (toks.length && Number.isFinite(Number(val))) {
          biasMap.set(toks[0], Number(val));
        }
      }
    }
    if (Array.isArray(examples)) {
      for (const ex of examples.slice(0, 8)) {
        const out = typeof ex === "string" ? ex : String(ex?.output || ex?.expected || "");
        if (!out) continue;
        const toks = tokenizer.encode(out).slice(0, 4);
        for (const tid of toks) {
          biasMap.set(tid, Math.min(1.2, (biasMap.get(tid) || 0) + 0.22));
        }
      }
    }
  }

  const biasIds = new Uint32Array(biasMap.size);
  const biasVals = new Float32Array(biasMap.size);
  let k = 0;
  for (const [tid, val] of biasMap.entries()) {
    biasIds[k] = tid;
    biasVals[k] = val;
    k++;
  }

  const criticCfg = critic || {
    maxEntropy: lower.includes("json") || lower.includes("regex") ? 2.15 : 2.35,
    emaEntropy: lower.includes("json") || lower.includes("regex") ? 1.8 : 1.95,
    minMargin: 0.28,
    repN: 3,
    jepaMaxEnergy: 0.92,
  };

  const binary = encodeLobe({
    name: id,
    spine: DEFAULT_SPINE,
    spineHash: DEFAULT_SPINE_HASH,
    task: cleanTask,
    hiddenDim: H,
    rank: r,
    alpha,
    loraA,
    loraB,
    biasIds,
    biasVals,
    jepaCentroid,
    systemPrompt: directive,
    critic: criticCfg,
    criticWasmB64: criticWasmB64 || null,
    verifier: verifier || null,
    receipt: receipt || null,
  });

  const sha256 = await sha256Hex(binary);
  const decoded = decodeLobe(binary);
  return {
    lobeId: id,
    sha256,
    bytes: binary.byteLength,
    crc32: decoded.crc32,
    spine: decoded.spine,
    spineHash: decoded.spineHash,
    binary,
    manifest: {
      name: decoded.name,
      version: decoded.version,
      flags: decoded.flags,
      spine: decoded.spine,
      spineHash: decoded.spineHash,
      task: decoded.task,
      rank: decoded.rank,
      alpha: decoded.alpha,
      nBiases: decoded.nBiases,
      jepaDim: decoded.jepaDim,
      systemPrompt: decoded.systemPrompt,
      critic: decoded.critic,
      verifier: decoded.verifier,
      receipt: decoded.receipt,
      bytes: decoded.bytes,
      crc32: decoded.crc32,
      sha256,
      createdAt: decoded.createdAt,
    },
  };
}

export function inspectLobeBinary(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  const d = decodeLobe(u8);
  const headHex = Array.from(u8.subarray(0, Math.min(64, u8.length)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
  return {
    magic: "LOBE",
    version: d.version,
    flags: `0x${d.flags.toString(16).padStart(4, "0")}`,
    spine: d.spine,
    spineHash: d.spineHash,
    name: d.name,
    task: d.task,
    hiddenDim: d.hiddenDim,
    rank: d.rank,
    alpha: d.alpha,
    nBiases: d.nBiases,
    jepaDim: d.jepaDim,
    systemPrompt: d.systemPrompt,
    verifier: d.verifier || null,
    receipt: d.receipt || null,
    critic: d.critic,
    bloodGuard: {
      embedded: Boolean(d.criticWasmB64),
      wasmBytes: d.criticWasmB64 ? Math.floor((d.criticWasmB64.replace(/=+$/, "").length * 3) / 4) : 0,
    },
    bytes: d.bytes,
    crc32: d.crc32,
    createdAt: d.createdAt,
    headHex,
  };
}
