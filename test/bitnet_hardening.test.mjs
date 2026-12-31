import { buildCorsHeaders } from "../src/router.mjs";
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
  checkBitNetAuth,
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

test("checkBitNetAuth fails closed when BITNET_API_TOKEN is unset and rejects missing/wrong Bearer tokens", () => {
  const reqNoAuth = new Request("https://lobe.customer0.dev/v1/bitnet/generate", { method: "POST" });
  const reqWrong = new Request("https://lobe.customer0.dev/v1/bitnet/generate", { method: "POST", headers: { authorization: "Bearer nope" } });
  const reqGood = new Request("https://lobe.customer0.dev/v1/bitnet/generate", { method: "POST", headers: { authorization: "Bearer live-secret" } });
  assert.equal(checkBitNetAuth(reqGood, {})?.status, 503);
  assert.equal(checkBitNetAuth(reqNoAuth, { BITNET_API_TOKEN: "live-secret" })?.status, 401);
  assert.equal(checkBitNetAuth(reqWrong, { BITNET_API_TOKEN: "live-secret" })?.status, 401);
  assert.equal(checkBitNetAuth(reqGood, { BITNET_API_TOKEN: "live-secret" }), null);
});

test("CORS uses explicit origin allowlist (never wildcard *)", () => {
  const allowed = buildCorsHeaders(new Request("https://lobe.customer0.dev/v1/bitnet/generate", {
    headers: { origin: "https://lobe.customer0.dev" },
  }));
  assert.equal(allowed["access-control-allow-origin"], "https://lobe.customer0.dev");
  assert.equal(allowed.vary, "Origin");

  const catalog = buildCorsHeaders(new Request("https://lobe.customer0.dev/v1/bitnet/generate", {
    headers: { origin: "https://catalog.customer0.dev" },
  }));
  assert.equal(catalog["access-control-allow-origin"], "https://catalog.customer0.dev");

  const evil = buildCorsHeaders(new Request("https://lobe.customer0.dev/v1/bitnet/generate", {
    headers: { origin: "https://evil.example" },
  }));
  assert.equal(evil["access-control-allow-origin"], undefined);
  assert.equal(evil.vary, "Origin");
});
