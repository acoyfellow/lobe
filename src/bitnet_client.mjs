const D_MODEL = 2560;
export const MAX_SEQ = 2048;
export const MAX_PROMPT_CHARS = 6144;
export const FIXED_BITNET_SESSION = "bitnet-2b-spine";
const ROWS_PER_HEAD = 64128;
function r2Prefix(shardName) { return "swarm/bitnet-2b4t/" + shardName; }

// --- Tokenizer & Coordinator Helpers (runs inside Router Worker — 0 extra Coord DO needed!) ---

function timingSafeEqualStr(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export function checkBitNetAuth(request, env) {
  const expected = env?.BITNET_API_TOKEN;
  if (typeof expected !== "string" || expected.length === 0) {
    return { status: 503, error: "BitNet API token not configured" };
  }
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) {
    return { status: 401, error: "Missing Bearer token" };
  }
  if (!timingSafeEqualStr(auth.slice(7), expected)) {
    return { status: 401, error: "Invalid Bearer token" };
  }
  return null;
}

export class BitNetBusyError extends Error {
  constructor(message, retryAfterSec = 1) {
    super(message);
    this.name = "BitNetBusyError";
    this.retryAfterSec = Math.max(1, Number(retryAfterSec) || 1);
  }
}

export class BitNetLeaseError extends Error {
  constructor(message) {
    super(message);
    this.name = "BitNetLeaseError";
  }
}

export function parseBitNetMaxTokens(raw) {
  if (raw === undefined || raw === null) return 16;
  let n;
  if (typeof raw === "number") n = raw;
  else if (typeof raw === "string" && /^\d+$/.test(raw.trim())) n = Number(raw.trim());
  else n = NaN;
  if (!Number.isInteger(n) || n < 1 || n > 64) {
    throw new RangeError(`maxTokens must be an integer between 1 and 64 (got ${JSON.stringify(raw)})`);
  }
  return n;
}

export function validateBitNetPrompt(prompt) {
  if (typeof prompt !== "string" || prompt.length === 0) {
    throw new RangeError("Prompt must be a non-empty string");
  }
  if (prompt.length > MAX_PROMPT_CHARS) {
    throw new RangeError(`Prompt too long (${prompt.length} chars > max ${MAX_PROMPT_CHARS})`);
  }
}

export function validateBitNetTokenBudget(promptTokenCount, maxTokens) {
  const maxPromptTokens = MAX_SEQ - maxTokens;
  if (promptTokenCount > maxPromptTokens) {
    throw new RangeError(`Encoded prompt too long (${promptTokenCount} tokens > max ${maxPromptTokens} for max_seq=${MAX_SEQ}, maxTokens=${maxTokens})`);
  }
}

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

function getTrunks(env) {
  return [
    env.BITNET_TRUNK_0.get(env.BITNET_TRUNK_0.idFromName(FIXED_BITNET_SESSION)),
    env.BITNET_TRUNK_1.get(env.BITNET_TRUNK_1.idFromName(FIXED_BITNET_SESSION)),
    env.BITNET_TRUNK_2.get(env.BITNET_TRUNK_2.idFromName(FIXED_BITNET_SESSION)),
    env.BITNET_TRUNK_3.get(env.BITNET_TRUNK_3.idFromName(FIXED_BITNET_SESSION)),
    env.BITNET_TRUNK_4.get(env.BITNET_TRUNK_4.idFromName(FIXED_BITNET_SESSION)),
  ];
}

function getHeads(env) {
  return [
    env.BITNET_HEAD_0.get(env.BITNET_HEAD_0.idFromName(FIXED_BITNET_SESSION)),
    env.BITNET_HEAD_1.get(env.BITNET_HEAD_1.idFromName(FIXED_BITNET_SESSION)),
  ];
}

export async function acquireSpineLease(trunks, owner, ttlMs = 30000) {
  const res = await trunks[0].fetch("https://do/lease/acquire", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ owner, ttlMs }),
  });
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get("retry-after") || 1);
    throw new BitNetBusyError("BitNet spine busy; retry later", retryAfter);
  }
  if (!res.ok) throw new Error(`Lease acquire failed (${res.status})`);
  const { epoch, expiresAt } = await res.json();
  try {
    const stampResults = await Promise.all(trunks.slice(1).map((t) =>
      t.fetch("https://do/lease/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner, epoch, expiresAt }),
      })
    ));
    for (let i = 0; i < stampResults.length; i++) {
      if (!stampResults[i].ok) {
        throw new BitNetLeaseError(`Lease stamp failed on trunk ${i + 1} (${stampResults[i].status})`);
      }
    }
  } catch (err) {
    await releaseSpineLease(trunks, owner, epoch);
    throw err;
  }
  return { owner, epoch, expiresAt };
}

export async function renewSpineLease(trunks, owner, epoch, ttlMs = 30000) {
  const results = await Promise.all(trunks.map((t) =>
    t.fetch("https://do/lease/renew", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ owner, epoch, ttlMs }),
    })
  ));
  for (let i = 0; i < results.length; i++) {
    if (!results[i].ok) {
      throw new BitNetLeaseError(`Lease renew failed on trunk ${i} (${results[i].status})`);
    }
  }
  return Date.now() + ttlMs;
}

export async function releaseSpineLease(trunks, owner, epoch = 0) {
  await Promise.allSettled(trunks.map((t) =>
    t.fetch("https://do/lease/release", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ owner, epoch }),
    })
  ));
}

async function trunkStepFetch(trunk, url, body, leaseOwner, leaseEpoch) {
  const res = await trunk.fetch(url, {
    method: "POST",
    headers: { "x-bitnet-lease": leaseOwner, "x-bitnet-epoch": String(leaseEpoch) },
    body,
  });
  if (res.status === 409) throw new BitNetLeaseError("BitNet lease rejected or expired");
  if (!res.ok) throw new Error(`Trunk step failed (${res.status})`);
  return res.arrayBuffer();
}

export async function warmBitNetSpine(env) {
  const t0 = Date.now();
  const trunks = getTrunks(env);
  const heads = getHeads(env);
  const [tok, ...results] = await Promise.all([
    getTokenizer(env),
    ...trunks.map((d) => d.fetch("https://do/warm", { method: "POST" }).then((r) => r.json())),
    ...heads.map((d) => d.fetch("https://do/warm", { method: "POST" }).then((r) => r.json())),
  ]);
  return {
    ok: true,
    model: "microsoft/bitnet-b1.58-2B-4T",
    do_count: 7,
    trunks: results.slice(0, 5),
    heads: results.slice(5),
    vocab: tok.tokens.length,
    wall_ms: Date.now() - t0,
  };
}

export async function statusBitNetSpine(env) {
  const trunks = getTrunks(env);
  const heads = getHeads(env);
  const results = await Promise.all([
    ...trunks.map((d) => d.fetch("https://do/status").then((r) => r.json())),
    ...heads.map((d) => d.fetch("https://do/status").then((r) => r.json())),
  ]);
  return {
    ok: true,
    model: "microsoft/bitnet-b1.58-2B-4T",
    do_count: 7,
    trunks: results.slice(0, 5),
    heads: results.slice(5),
  };
}

async function embedTokensBatch(heads, tokenIds) {
  // Group token IDs by head shard and fetch embeddings in parallel!
  const byShard = [[], []];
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

function lookupDraftTokens(history, maxDraft) {
  if (maxDraft <= 0 || history.length < 2) return [];
  const n = history.length;
  for (let ngram = Math.min(3, n - 1); ngram >= 1; ngram--) {
    for (let i = n - ngram - 1; i >= 0; i--) {
      let match = true;
      for (let j = 0; j < ngram; j++) {
        if (history[i + j] !== history[n - ngram + j]) { match = false; break; }
      }
      if (match) {
        const out = [];
        for (let d = 0; d < maxDraft && i + ngram + d < n; d++) {
          out.push(history[i + ngram + d]);
        }
        if (out.length > 0) return out;
      }
    }
  }
  return [];
}

export async function generateBitNetSpine(env, {
  prompt = "What is the capital of France? Answer in one short sentence.",
  maxTokens = 16,
  rawPrompt = false,
  wavefrontChunk = 4,
  cartridge = null,
  speculate = false,
  specK = 4,
  leaseTtlMs = 30000,
} = {}) {
  const safeMaxTokens = parseBitNetMaxTokens(maxTokens);
  validateBitNetPrompt(prompt);
  const tok = await getTokenizer(env);
  const formatted = rawPrompt ? prompt : `User: ${prompt}`;
  const promptIds = [tok.bosId, ...tok.encodeGreedy(formatted), tok.eosId, ...tok.encodeGreedy("Assistant: ")];
  validateBitNetTokenBudget(promptIds.length, safeMaxTokens);
  maxTokens = safeMaxTokens;

  const trunks = getTrunks(env);
  const heads = getHeads(env);
  const leaseOwner = crypto.randomUUID();
  const lease = await acquireSpineLease(trunks, leaseOwner, leaseTtlMs);
  const leaseEpoch = lease.epoch;
  let nextRenewAt = Date.now() + Math.max(50, Math.floor(leaseTtlMs / 2));
  const maybeRenew = async () => {
    if (Date.now() >= nextRenewAt) {
      await renewSpineLease(trunks, leaseOwner, leaseEpoch, leaseTtlMs);
      nextRenewAt = Date.now() + Math.max(50, Math.floor(leaseTtlMs / 2));
    }
  };
  try {

  // 1. Pipelined Wavefront Prefill across all 5 Trunk DOs (strictly ordered per DO via promise chains!)
  const tPrefill0 = Date.now();
  const fullEmbed = await embedTokensBatch(heads, promptIds);
  const chunk = Math.max(1, Math.min(promptIds.length, Number(wavefrontChunk || 4)));
  const stageTail = [Promise.resolve(), Promise.resolve(), Promise.resolve(), Promise.resolve(), Promise.resolve()];
  let lastChunkPromise = null;

  for (let start = 0; start < promptIds.length; start += chunk) {
    await maybeRenew();
    const cnt = Math.min(chunk, promptIds.length - start);
    let cur = Promise.resolve(fullEmbed.subarray(start * D_MODEL * 4, (start + cnt) * D_MODEL * 4));
    for (let s = 0; s < 5; s++) {
      const prevInStage = stageTail[s];
      const prevStageOut = cur;
      const next = Promise.all([prevInStage, prevStageOut]).then(async ([, buf]) => {
        await maybeRenew();
        return new Uint8Array(await trunkStepFetch(trunks[s], `https://do/step_batch?pos=${start}&count=${cnt}`, buf, leaseOwner, leaseEpoch));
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
  const history = [...promptIds, best.id];
  let pos = promptIds.length;
  let trunkMsTotal = 0;
  let headMsTotal = 0;
  let specPasses = 0;
  let specDrafted = 0;
  let specAccepted = 0;

  // 2. Autoregressive decode loop (with optional Lossless Prompt-Lookup Speculative Batch Verification!)
  const tDec0 = Date.now();
  while (genIds.length < maxTokens) {
    await maybeRenew();
    if (best.id === tok.eosId || pos >= MAX_SEQ) break;
    const remBudget = Math.min(maxTokens - genIds.length, MAX_SEQ - pos);
    const maxDraft = speculate ? Math.min(Math.max(1, specK - 1), remBudget - 1) : 0;
    const drafts = maxDraft > 0 ? lookupDraftTokens(history, maxDraft) : [];

    if (drafts.length > 0) {
      // Speculative batch verification: run [best.id, ...drafts] in ONE forward_hidden_batch pass across 5 Trunks + 2 Heads!
      specPasses++;
      specDrafted += drafts.length;
      const k = 1 + drafts.length;
      const curEmb = best.embed_b64
        ? b64ToBytes(best.embed_b64)
        : new Uint8Array(await heads[Math.floor(best.id / ROWS_PER_HEAD)].fetch(`https://do/embed?id=${best.id}`).then((r) => r.arrayBuffer()));
      const draftEmb = await embedTokensBatch(heads, drafts);
      let batchX = new Uint8Array(k * D_MODEL * 4);
      batchX.set(curEmb, 0);
      batchX.set(draftEmb, D_MODEL * 4);

      const tT0 = Date.now();
      for (let s = 0; s < 5; s++) {
        batchX = new Uint8Array(
          await trunkStepFetch(trunks[s], `https://do/step_batch?pos=${pos}&count=${k}`, batchX, leaseOwner, leaseEpoch)
        );
      }
      if (cartridge) {
        for (let i = 0; i < k; i++) {
          applyHiddenCartridge(batchX.subarray(i * D_MODEL * 4, (i + 1) * D_MODEL * 4), cartridge);
        }
      }
      trunkMsTotal += Date.now() - tT0;

      const tH0 = Date.now();
      const headBatches = await Promise.all(
        heads.map((h) => h.fetch(`https://do/logits_batch?count=${k}`, { method: "POST", body: batchX }).then((r) => r.json()))
      );
      headMsTotal += Date.now() - tH0;

      // Exact greedy verification across all k positions
      const verified = [];
      for (let i = 0; i < k; i++) {
        let win = headBatches[0].results[i];
        for (let h = 1; h < headBatches.length; h++) {
          if (headBatches[h].results[i].logit > win.logit) win = headBatches[h].results[i];
        }
        verified.push(win);
      }

      let matched = 0;
      for (let i = 0; i < drafts.length; i++) {
        if (verified[i].id === drafts[i]) {
          genIds.push(verified[i].id);
          history.push(verified[i].id);
          best = verified[i];
          matched++;
          specAccepted++;
          pos++;
          if (best.id === tok.eosId || genIds.length >= maxTokens) break;
        } else {
          // First mismatch: emit true greedy token verified[i], rewind pos so next step overwrites rejected KV slots!
          genIds.push(verified[i].id);
          history.push(verified[i].id);
          best = verified[i];
          pos++;
          matched = -1;
          break;
        }
      }
      if (matched === drafts.length && best.id !== tok.eosId && genIds.length < maxTokens && pos < MAX_SEQ) {
        // All drafts matched! Also collect the free bonus token verified[drafts.length]!
        const bonus = verified[drafts.length];
        genIds.push(bonus.id);
        history.push(bonus.id);
        best = bonus;
        pos++;
      }
      continue;
    }

    // Standard single-token zero-embed-hop path
    specPasses++;
    let xBuf = best.embed_b64
      ? b64ToBytes(best.embed_b64)
      : new Uint8Array(await heads[Math.floor(best.id / ROWS_PER_HEAD)].fetch(`https://do/embed?id=${best.id}`).then((r) => r.arrayBuffer()));

    const tT0 = Date.now();
    for (let s = 0; s < 5; s++) {
      xBuf = new Uint8Array(
        await trunkStepFetch(trunks[s], `https://do/step?pos=${pos}`, xBuf, leaseOwner, leaseEpoch)
      );
    }
    xBuf = applyHiddenCartridge(xBuf, cartridge);
    trunkMsTotal += Date.now() - tT0;

    const tH0 = Date.now();
    const headRes = await Promise.all(
      heads.map((h) => h.fetch("https://do/logits", { method: "POST", body: xBuf }).then((r) => r.json()))
    );
    headMsTotal += Date.now() - tH0;

    best = headRes.reduce((a, b) => (b.logit > a.logit ? b : a));
    genIds.push(best.id);
    history.push(best.id);
    pos++;
  }
  const decodeMs = Date.now() - tDec0;
  const decodeSteps = Math.max(1, genIds.length - 1);

  return {
    ok: true,
    model: "microsoft/bitnet-b1.58-2B-4T",
    do_count: 7,
    wasm_simd_head: Boolean(headRes0[0]?.wasm_simd),
    head_quant: "INT4_SIMD",
    max_seq: MAX_SEQ,
    kv_quant: "INT8_PER_HEAD",
    spec_enabled: Boolean(speculate),
    spec_drafted: specDrafted,
    spec_accepted: specAccepted,
    spec_passes: specPasses,
    tokens_per_pass: +(decodeSteps / Math.max(1, specPasses)).toFixed(2),
    prompt_tokens: promptIds.length,
    generated_ids: genIds,
    text: tok.decodeIds(genIds),
    prefill_ms: prefillMs,
    decode_ms: decodeMs,
    decode_tokens: genIds.length,
    decode_tok_per_s: +(decodeSteps / Math.max(0.001, decodeMs / 1000)).toFixed(2),
    avg_trunk_ms: +(trunkMsTotal / Math.max(1, specPasses)).toFixed(1),
    avg_head_ms: +(headMsTotal / Math.max(1, specPasses)).toFixed(1),
  };
  } finally {
    await releaseSpineLease(trunks, leaseOwner, leaseEpoch);
  }
}
