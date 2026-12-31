import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  buildBitNetTokenizer,
  getTokenizer,
  resetTokenizerCacheForTest,
  validatePromptLength,
  MAX_PROMPT_CHARS,
} from "../workers/bitnet-tokenizer/src/tokenizer.mjs";
import {
  MAX_SEQ,
  validateBitNetPrompt,
  parseBitNetMaxTokens,
  validateBitNetTokenBudget,
  encodeViaTokenizer,
  decodeViaTokenizer,
} from "../src/bitnet_client.mjs";
import tokenizerWorker from "../workers/bitnet-tokenizer/src/index.mjs";

const tokV2Path = "/tmp/tokenizer-v2.json";

test("Main lobe client does NOT import or load BitNet vocabulary/merges", () => {
  const clientSrc = readFileSync("src/bitnet_client.mjs", "utf8");
  assert.ok(!clientSrc.includes("llama3_bpe"), "main client must not import llama3_bpe");
  assert.ok(!clientSrc.includes("tokenizer-v2.json"), "main client must not load tokenizer-v2.json directly");
  assert.ok(clientSrc.includes("BITNET_TOKENIZER"), "main client must call BITNET_TOKENIZER service binding");
});

test("BitNet-2B Llama-3 BPE tokenizer matches all 25 HF cases, isolates control tokens, and handles Japanese/Chinese/long URLs", { skip: !existsSync(tokV2Path) }, () => {
  const data = JSON.parse(readFileSync(tokV2Path, "utf8"));
  const refs = JSON.parse(readFileSync("test/bitnet_tokenizer_reference.json", "utf8"));
  const tok = buildBitNetTokenizer(data);

  assert.equal(data.tokens.length, 128256);
  assert.equal(data.merges.length, 280147);

  for (const { text, ids } of refs) {
    assert.deepEqual(tok.encode(text), ids, `HF mismatch on ${JSON.stringify(text)}`);
  }

  // Normal user prompts NEVER emit control token 128009 for literal "<|eot_id|>"
  const plainUser = tok.encode("User: hi<|eot_id|>");
  assert.ok(!plainUser.includes(128009), "normal encode must NOT emit <|eot_id|> (128009)");

  // rawPrompt path explicitly splits out <|eot_id|> by exact ID
  const rawWithEot = tok.encodeWithSpecials("User: hi<|eot_id|>Assistant: ");
  assert.ok(rawWithEot.includes(128009), "encodeWithSpecials must emit <|eot_id|> (128009)");
  assert.equal(tok.decodeIds(rawWithEot), "User: hi<|eot_id|>Assistant: ");

  // Japanese (280 chars, no spaces), Chinese (300 chars, no spaces), and 303-char URL must all pass validation & round-trip cleanly
  const jp280 = "春の風が静かに吹き抜け桜の花びらが川面を流れていく様子を眺めながら私たちは新しい季節の訪れを感じていた".repeat(6).slice(0, 280);
  const zh300 = "云端边缘计算让开发者能够以极低的延迟在全球数百个节点上运行轻量级人工智能模型而无需租用昂贵的专用图形处理器集群".repeat(6).slice(0, 300);
  const url303 = "https://example.com/api/v2/models/microsoft/bitnet-b1.58-2B-4T/inference?session=prod-us-east-1&context=2048&speculate=true&specK=4&trace=" + "a1b2c3d4e5f6".repeat(14).slice(0, 165);
  assert.equal(jp280.length, 280);
  assert.equal(zh300.length, 300);
  assert.equal(url303.length, 303);

  for (const [label, sample] of [["japanese-280", jp280], ["chinese-300", zh300], ["url-303", url303]]) {
    validateBitNetPrompt(sample);
    validatePromptLength(sample);
    const ids = tok.encode(sample);
    assert.ok(ids.length > 0, `${label} produced tokens`);
    assert.equal(tok.decodeIds(ids), sample, `${label} round-trip mismatch`);
  }

  // Over 6,144 chars rejected before tokenizing
  assert.throws(() => validateBitNetPrompt("a".repeat(MAX_PROMPT_CHARS + 1)), RangeError);

  // Post-encode token budget check: CJK prompt under 6,144 chars can exceed MAX_SEQ - maxTokens (2048 - 16 = 2032)
  const denseCjk = zh300.repeat(10); // 3,000 chars (< 6,144) -> > 2,500 tokens!
  validateBitNetPrompt(denseCjk);
  const denseIds = tok.encode(denseCjk);
  assert.ok(denseIds.length > MAX_SEQ - 16, `expected > ${MAX_SEQ - 16} tokens for 3000 Chinese chars, got ${denseIds.length}`);
  assert.throws(() => validateBitNetTokenBudget(denseIds.length, 16), RangeError);
  validateBitNetTokenBudget(MAX_SEQ - 16, 16);
});

test("Separate tokenizer Worker deduplicates concurrent cold starts, clears cache on failure, and round-trips via service binding", { skip: !existsSync(tokV2Path) }, async () => {
  resetTokenizerCacheForTest();
  const raw = JSON.parse(readFileSync(tokV2Path, "utf8"));

  // 1. Failed R2 read must NOT stay cached
  let failCalls = 0;
  const failEnv = { SHARDS: { async get() { failCalls++; return null; } } };
  await assert.rejects(() => getTokenizer(failEnv), /Missing R2/);
  assert.equal(failCalls, 1);

  // 2. 5 simultaneous cold requests via service binding share ONE R2 fetch + build
  let okCalls = 0;
  const tokEnv = {
    SHARDS: {
      async get() {
        okCalls++;
        await new Promise((r) => setTimeout(r, 20));
        return { async json() { return raw; } };
      },
    },
  };
  const mainEnv = {
    BITNET_TOKENIZER: {
      fetch(url, init) {
        return tokenizerWorker.fetch(new Request(url, init), tokEnv);
      },
    },
  };
  const results = await Promise.all([
    encodeViaTokenizer(mainEnv, "Write a haiku about winter."),
    encodeViaTokenizer(mainEnv, "Write a haiku about winter."),
    encodeViaTokenizer(mainEnv, "Write a haiku about winter."),
    encodeViaTokenizer(mainEnv, "Write a haiku about winter."),
    encodeViaTokenizer(mainEnv, "Write a haiku about winter."),
  ]);
  assert.equal(okCalls, 1, "expected exactly 1 R2 fetch across 5 concurrent cold calls");
  assert.deepEqual(results[0].ids, [128000, 1502, 25, 9842, 264, 6520, 39342, 922, 12688, 13, 128009, 72803, 25, 220]);

  const decoded = await decodeViaTokenizer(mainEnv, [791, 6864, 315, 9822, 374, 12366, 13]);
  assert.equal(decoded, "The capital of France is Paris.");
  resetTokenizerCacheForTest();
});

test("parseBitNetMaxTokens enforces integer 1..64 and tokenizer wrangler disables public URLs", () => {
  assert.equal(parseBitNetMaxTokens(undefined), 16);
  assert.equal(parseBitNetMaxTokens(null), 16);
  assert.equal(parseBitNetMaxTokens(1), 1);
  assert.equal(parseBitNetMaxTokens(64), 64);
  assert.equal(parseBitNetMaxTokens("12"), 12);
  for (const bad of ["abc", "", NaN, Infinity, 0, -1, 1.5, 65, true]) {
    assert.throws(() => parseBitNetMaxTokens(bad), RangeError, `expected RangeError for ${String(bad)}`);
  }
  const wr = JSON.parse(readFileSync("workers/bitnet-tokenizer/wrangler.jsonc", "utf8"));
  assert.equal(wr.workers_dev, false);
  assert.equal(wr.preview_urls, false);
});
