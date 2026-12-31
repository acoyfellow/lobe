import { makeBpeEncoder } from "./llama3_bpe.mjs";

export const MAX_PROMPT_CHARS = 6144;
export const R2_TOKENIZER_KEY = "swarm/bitnet-2b4t/tokenizer-v2.json";

let cachedTokPromise = null;

export function validatePromptLength(text) {
  if (typeof text !== "string" || text.length === 0) {
    throw new RangeError("Prompt must be a non-empty string");
  }
  if (text.length > MAX_PROMPT_CHARS) {
    throw new RangeError(`Prompt too long (${text.length} chars > max ${MAX_PROMPT_CHARS})`);
  }
}

export function buildBitNetTokenizer(data) {
  const encodePlain = makeBpeEncoder(data.tokens, data.merges);
  const specialToId = new Map();
  for (let i = 0; i < data.tokens.length; i++) {
    const t = data.tokens[i];
    if (t.startsWith("<|") && t.endsWith("|>")) specialToId.set(t, i);
  }

  // Byte-level GPT-2 / Llama-3 unicode map for decoding
  const bs = [];
  for (let b = 33; b <= 126; b++) bs.push(b);
  for (let b = 161; b <= 172; b++) bs.push(b);
  for (let b = 174; b <= 255; b++) bs.push(b);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) { bs.push(b); cs.push(256 + n++); }
  }
  const charToByte = new Map();
  for (let i = 0; i < bs.length; i++) charToByte.set(String.fromCharCode(cs[i]), bs[i]);
  const dec = new TextDecoder("utf-8", { fatal: false });

  // Normal user prompts: plain BPE only (literal "<|eot_id|>" in user text is NEVER promoted to a control token).
  function encode(text) {
    return encodePlain(text);
  }

  // Only for rawPrompt=true: splits out known <|...|> control tokens by exact ID.
  function encodeWithSpecials(text) {
    if (!text.includes("<|")) return encodePlain(text);
    const ids = [];
    const re = /(<\|[^|]+\|>)/g;
    let last = 0;
    for (const m of text.matchAll(re)) {
      if (m.index > last) ids.push(...encodePlain(text.slice(last, m.index)));
      const sid = specialToId.get(m[1]);
      if (sid !== undefined) ids.push(sid);
      else ids.push(...encodePlain(m[1]));
      last = m.index + m[0].length;
    }
    if (last < text.length) ids.push(...encodePlain(text.slice(last)));
    return ids;
  }

  function decodeIds(ids) {
    let s = "";
    let bytes = [];
    for (const id of ids) {
      const raw = data.tokens[id] ?? "";
      if (raw.startsWith("<|") && raw.endsWith("|>")) {
        if (bytes.length) { s += dec.decode(new Uint8Array(bytes)); bytes = []; }
        s += raw;
        continue;
      }
      for (const ch of raw) {
        const b = charToByte.get(ch);
        if (b !== undefined) bytes.push(b);
      }
    }
    if (bytes.length) s += dec.decode(new Uint8Array(bytes));
    return s;
  }

  return {
    bosId: data.bos_id,
    eosId: data.eos_id,
    vocabSize: data.tokens.length,
    encode,
    encodeWithSpecials,
    decodeIds,
  };
}

export function resetTokenizerCacheForTest() {
  cachedTokPromise = null;
}

export async function getTokenizer(env) {
  if (!cachedTokPromise) {
    cachedTokPromise = (async () => {
      const obj = await env.SHARDS.get(R2_TOKENIZER_KEY);
      if (!obj) throw new Error(`Missing R2 ${R2_TOKENIZER_KEY}`);
      const data = await obj.json();
      return buildBitNetTokenizer(data);
    })().catch((err) => {
      cachedTokPromise = null;
      throw err;
    });
  }
  return cachedTokPromise;
}
