import test from "node:test";
import assert from "node:assert/strict";
import {
  FIXED_BITNET_SESSION,
  MAX_SEQ,
  MAX_PROMPT_CHARS,
  BitNetBusyError,
  BitNetLeaseError,
  parseBitNetMaxTokens,
  validateBitNetPrompt,
  validateBitNetTokenBudget,
} from "../src/bitnet_client.mjs";

test("BitNet hardening input/token limits and error types", () => {
  assert.equal(FIXED_BITNET_SESSION, "bitnet-2b-spine");
  assert.equal(new BitNetBusyError("busy", 3).retryAfterSec, 3);
  assert.equal(new BitNetLeaseError("expired").name, "BitNetLeaseError");

  assert.equal(parseBitNetMaxTokens(undefined), 16);
  assert.equal(parseBitNetMaxTokens(null), 16);
  assert.equal(parseBitNetMaxTokens(1), 1);
  assert.equal(parseBitNetMaxTokens(64), 64);
  assert.equal(parseBitNetMaxTokens("12"), 12);
  for (const bad of ["abc", "", NaN, Infinity, 0, -1, 1.5, 65, true]) {
    assert.throws(() => parseBitNetMaxTokens(bad), RangeError, `expected RangeError for ${String(bad)}`);
  }

  assert.throws(() => validateBitNetPrompt(""), RangeError);
  assert.throws(() => validateBitNetPrompt("a".repeat(MAX_PROMPT_CHARS + 1)), RangeError);
  validateBitNetPrompt("a".repeat(MAX_PROMPT_CHARS));

  validateBitNetTokenBudget(MAX_SEQ - 16, 16);
  assert.throws(() => validateBitNetTokenBudget(MAX_SEQ - 15, 16), RangeError);
});
