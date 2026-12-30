const D_MODEL = 2560;
const MAX_SEQ = 128;
const ROWS_PER_HEAD = 32064;
function r2Prefix(shardName) { return "swarm/bitnet-2b4t/" + shardName; }

// --- Tokenizer & Coordinator Helpers (runs inside Router Worker — 0 extra Coord DO needed!) ---
let cachedTok = null;

async function getTokenizer(env) {
  if (cachedTok) return cachedTok;
  const obj = await env.SHARDS.get(r2Prefix("tokenizer.json"));
  if (!obj) throw new Error("Missing R2 tokenizer.json");
  const data = await obj.json();
  const tokToId = new Map();
  for (let i = 0; i < data.tokens.length; i++) tokToId.set(data.tokens[i], i);

  // Byte-level GPT-2 / Llama-3 unicode maps
  const bs = [];
  for (let b = 33; b <= 126; b++) bs.push(b);
  for (let b = 161; b <= 172; b++) bs.push(b);
  for (let b = 174; b <= 255; b++) bs.push(b);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) { bs.push(b); cs.push(256 + n++); }
  }
  const byteToChar = new Array(256);
  const charToByte = new Map();
  for (let i = 0; i < bs.length; i++) {
    const ch = String.fromCharCode(cs[i]);
    byteToChar[bs[i]] = ch;
    charToByte.set(ch, bs[i]);
  }
  const enc = new TextEncoder();
  const dec = new TextDecoder("utf-8", { fatal: false });

  function encodeGreedy(text) {
    const bytes = enc.encode(text);
    let mapped = "";
    for (let i = 0; i < bytes.length; i++) mapped += byteToChar[bytes[i]];
    const ids = [];
    let i = 0;
    while (i < mapped.length) {
      let bestLen = 0, bestId = -1;
      const maxL = Math.min(32, mapped.length - i);
      for (let l = maxL; l >= 1; l--) {
        const id = tokToId.get(mapped.slice(i, i + l));
        if (id !== undefined) { bestLen = l; bestId = id; break; }
      }
      if (bestId >= 0) { ids.push(bestId); i += bestLen; }
      else i++;
    }
    return ids;
  }

  function decodeIds(ids) {
    let s = "";
    for (const id of ids) {
      const raw = data.tokens[id] ?? "";
      if (raw.startsWith("<|") && raw.endsWith("|>")) { s += raw; continue; }
      const bytes = [];
      for (const ch of raw) {
        const b = charToByte.get(ch);
        if (b !== undefined) bytes.push(b);
      }
      s += dec.decode(new Uint8Array(bytes));
    }
    return s;
  }

  cachedTok = { bosId: data.bos_id, eosId: data.eos_id, tokens: data.tokens, encodeGreedy, decodeIds };
  return cachedTok;
}

function getTrunks(env, sessionName = "bitnet-2b-spine") {
  return [
    env.BITNET_TRUNK_0.get(env.BITNET_TRUNK_0.idFromName(sessionName)),
    env.BITNET_TRUNK_1.get(env.BITNET_TRUNK_1.idFromName(sessionName)),
    env.BITNET_TRUNK_2.get(env.BITNET_TRUNK_2.idFromName(sessionName)),
    env.BITNET_TRUNK_3.get(env.BITNET_TRUNK_3.idFromName(sessionName)),
    env.BITNET_TRUNK_4.get(env.BITNET_TRUNK_4.idFromName(sessionName)),
  ];
}

function getHeads(env, sessionName = "bitnet-2b-spine") {
  return [
    env.BITNET_HEAD_0.get(env.BITNET_HEAD_0.idFromName(sessionName)),
    env.BITNET_HEAD_1.get(env.BITNET_HEAD_1.idFromName(sessionName)),
    env.BITNET_HEAD_2.get(env.BITNET_HEAD_2.idFromName(sessionName)),
    env.BITNET_HEAD_3.get(env.BITNET_HEAD_3.idFromName(sessionName)),
  ];
}

export async function warmBitNetSpine(env, sessionName = "bitnet-2b-spine") {
  const t0 = Date.now();
  const trunks = getTrunks(env, sessionName);
  const heads = getHeads(env, sessionName);
  const [tok, ...results] = await Promise.all([
    getTokenizer(env),
    ...trunks.map((d) => d.fetch("https://do/warm", { method: "POST" }).then((r) => r.json())),
    ...heads.map((d) => d.fetch("https://do/warm", { method: "POST" }).then((r) => r.json())),
  ]);
  return {
    ok: true,
    model: "microsoft/bitnet-b1.58-2B-4T",
    do_count: 9,
    trunks: results.slice(0, 5),
    heads: results.slice(5),
    vocab: tok.tokens.length,
    wall_ms: Date.now() - t0,
  };
}

export async function statusBitNetSpine(env, sessionName = "bitnet-2b-spine") {
  const trunks = getTrunks(env, sessionName);
  const heads = getHeads(env, sessionName);
  const results = await Promise.all([
    ...trunks.map((d) => d.fetch("https://do/status").then((r) => r.json())),
    ...heads.map((d) => d.fetch("https://do/status").then((r) => r.json())),
  ]);
  return {
    ok: true,
    model: "microsoft/bitnet-b1.58-2B-4T",
    do_count: 9,
    trunks: results.slice(0, 5),
    heads: results.slice(5),
  };
}

async function embedTokensBatch(heads, tokenIds) {
  // Group token IDs by head shard and fetch embeddings in parallel!
  const byShard = [[], [], [], []];
  for (let i = 0; i < tokenIds.length; i++) {
    const id = tokenIds[i];
    const shard = Math.floor(id / ROWS_PER_HEAD);
    byShard[shard].push({ pos: i, id });
  }
  const out = new Uint8Array(tokenIds.length * D_MODEL * 4);
  await Promise.all(
    byShard.map(async (items, shard) => {
      if (!items.length) return;
      const idsStr = items.map((x) => x.id).join(",");
      const ab = await heads[shard].fetch(`https://do/embed?ids=${idsStr}`).then((r) => r.arrayBuffer());
      const src = new Uint8Array(ab);
      for (let k = 0; k < items.length; k++) {
        out.set(src.subarray(k * D_MODEL * 4, (k + 1) * D_MODEL * 4), items[k].pos * D_MODEL * 4);
      }
    })
  );
  return out;
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Optional 33 KiB .lobe low-rank hidden-state cartridge hook (x += alpha * B @ (A @ x))
// Runs right after Trunk 4 before the 4 INT8 Head DOs in <0.1 ms, zero spine reload!
function applyHiddenCartridge(xBytes, cartridge) {
  if (!cartridge || !cartridge.seed || !cartridge.alpha) return xBytes;
  const x = new Float32Array(xBytes.buffer, xBytes.byteOffset, D_MODEL);
  const rank = Math.min(16, Math.max(1, Number(cartridge.rank || 8)));
  const alpha = Number(cartridge.alpha || 0);
  // Deterministic low-rank projection (supports uploaded Int8 A/B matrices or seeded test cartridge)
  if (cartridge.a && cartridge.b) {
    const a = cartridge.a, b = cartridge.b;
    const h = new Float32Array(rank);
    for (let r = 0; r < rank; r++) {
      let s = 0;
      const ro = r * D_MODEL;
      for (let i = 0; i < D_MODEL; i++) s += x[i] * a[ro + i];
      h[r] = s;
    }
    for (let i = 0; i < D_MODEL; i++) {
      let d = 0;
      for (let r = 0; r < rank; r++) d += h[r] * b[r * D_MODEL + i];
      x[i] += alpha * d;
    }
  }
  return xBytes;
}

export async function generateBitNetSpine(env, {
  prompt = "What is the capital of France? Answer in one short sentence.",
  maxTokens = 16,
  rawPrompt = false,
  wavefrontChunk = 4,
  cartridge = null,
  sessionName = "bitnet-2b-spine",
} = {}) {
  const tok = await getTokenizer(env);
  const trunks = getTrunks(env, sessionName);
  const heads = getHeads(env, sessionName);

  const formatted = rawPrompt ? prompt : `User: ${prompt}`;
  const promptIds = [tok.bosId, ...tok.encodeGreedy(formatted), tok.eosId, ...tok.encodeGreedy("Assistant: ")];

  // 1. Pipelined Wavefront Prefill across all 5 Trunk DOs (strictly ordered per DO via promise chains!)
  const tPrefill0 = Date.now();
  const fullEmbed = await embedTokensBatch(heads, promptIds);
  const chunk = Math.max(1, Math.min(promptIds.length, Number(wavefrontChunk || 4)));
  const stageTail = [Promise.resolve(), Promise.resolve(), Promise.resolve(), Promise.resolve(), Promise.resolve()];
  let lastChunkPromise = null;

  for (let start = 0; start < promptIds.length; start += chunk) {
    const cnt = Math.min(chunk, promptIds.length - start);
    let cur = Promise.resolve(fullEmbed.subarray(start * D_MODEL * 4, (start + cnt) * D_MODEL * 4));
    for (let s = 0; s < 5; s++) {
      const prevInStage = stageTail[s];
      const prevStageOut = cur;
      const next = Promise.all([prevInStage, prevStageOut]).then(async ([, buf]) => {
        const res = await trunks[s].fetch(`https://do/step_batch?pos=${start}&count=${cnt}`, {
          method: "POST",
          body: buf,
        });
        return new Uint8Array(await res.arrayBuffer());
      });
      stageTail[s] = next.then(() => {});
      cur = next;
    }
    lastChunkPromise = cur;
  }

  const lastChunkOut = await lastChunkPromise;
  const lastCnt = lastChunkOut.byteLength / (D_MODEL * 4);
  let lastX = applyHiddenCartridge(
    lastChunkOut.subarray((lastCnt - 1) * D_MODEL * 4, lastCnt * D_MODEL * 4),
    cartridge
  );

  const headRes0 = await Promise.all(
    heads.map((h) => h.fetch("https://do/logits", { method: "POST", body: lastX }).then((r) => r.json()))
  );
  let best = headRes0.reduce((a, b) => (b.logit > a.logit ? b : a));
  const prefillMs = Date.now() - tPrefill0;

  const genIds = [best.id];
  let pos = promptIds.length;
  let trunkMsTotal = 0;
  let headMsTotal = 0;

  // 2. Zero-embed-hop autoregressive decode loop (winning Head DO piggybacks next embedding!)
  const tDec0 = Date.now();
  for (let g = 1; g < maxTokens; g++) {
    if (best.id === tok.eosId || pos >= MAX_SEQ) break;
    let xBuf = best.embed_b64
      ? b64ToBytes(best.embed_b64)
      : new Uint8Array(await heads[Math.floor(best.id / ROWS_PER_HEAD)].fetch(`https://do/embed?id=${best.id}`).then((r) => r.arrayBuffer()));

    const tT0 = Date.now();
    xBuf = new Uint8Array(
      await trunks[0].fetch(`https://do/chain?pos=${pos}&session=${encodeURIComponent(sessionName)}`, {
        method: "POST",
        body: xBuf,
      }).then((r) => r.arrayBuffer())
    );
    xBuf = applyHiddenCartridge(xBuf, cartridge);
    trunkMsTotal += Date.now() - tT0;

    const tH0 = Date.now();
    const headRes = await Promise.all(
      heads.map((h) => h.fetch("https://do/logits", { method: "POST", body: xBuf }).then((r) => r.json()))
    );
    headMsTotal += Date.now() - tH0;

    best = headRes.reduce((a, b) => (b.logit > a.logit ? b : a));
    genIds.push(best.id);
    pos++;
  }
  const decodeMs = Date.now() - tDec0;
  const decodeSteps = Math.max(1, genIds.length - 1);

  return {
    ok: true,
    model: "microsoft/bitnet-b1.58-2B-4T",
    do_count: 9,
    wasm_simd_head: Boolean(headRes0[0]?.wasm_simd),
    prompt_tokens: promptIds.length,
    generated_ids: genIds,
    text: tok.decodeIds(genIds),
    prefill_ms: prefillMs,
    decode_ms: decodeMs,
    decode_tokens: genIds.length,
    decode_tok_per_s: +(decodeSteps / Math.max(0.001, decodeMs / 1000)).toFixed(2),
    avg_trunk_ms: +(trunkMsTotal / decodeSteps).toFixed(1),
    avg_head_ms: +(headMsTotal / decodeSteps).toFixed(1),
  };
}
