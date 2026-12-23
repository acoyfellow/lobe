import test from "node:test";
import assert from "node:assert/strict";
import { getDefaultBloodGuard, inspectWasmBinarySections } from "../src/blood_guard.mjs";
import { runLobeStack } from "../src/router.mjs";

test("Blood Wasm ragged bounds: exact boundary vs +1 OOB vs alignment", async () => {
  const g = await getDefaultBloodGuard();
  // r2Offset, rowBytes, numRows, maxShardBytes
  assert.equal(g.validateRagged(0, 16, 4, 64).ok, true);
  assert.equal(g.validateRagged(48, 16, 1, 64).ok, true);
  // +1 row past exact boundary -> OOB (-3)
  const oob = g.validateRagged(48, 16, 2, 64);
  assert.equal(oob.ok, false);
  assert.equal(oob.code, -3);
  // Misaligned r2Offset or rowBytes -> alignment error (-2)
  const misOff = g.validateRagged(15, 16, 1, 1024);
  assert.equal(misOff.ok, false);
  assert.equal(misOff.code, -2);
  const misRow = g.validateRagged(16, 17, 1, 1024);
  assert.equal(misRow.ok, false);
  assert.equal(misRow.code, -2);
});

test("Blood Wasm JSON framing & critic step boundary parity", async () => {
  const g = await getDefaultBloodGuard();
  assert.equal(g.validateJsonBytes('{"ok":true}'), true);
  assert.equal(g.validateJsonBytes('{"unclosed":1'), false);
  assert.equal(g.validateJsonBytes(""), false);
  assert.equal(g.criticStep(0, 0.1, 4.5, 0.05), 0);
  assert.notEqual(g.criticStep(4, 6.5, 0.01, 5.0), 0);
});

test("Pure-JS Wasm 0-import verifier rejects truncated binary and accepts 0-import binary", () => {
  assert.throws(() => inspectWasmBinarySections(new Uint8Array([0x00, 0x61, 0x73])), /truncated|magic/i);
  const minimalValid = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
  const info = inspectWasmBinarySections(minimalValid);
  assert.equal(info.imports, 0);
});

test("runLobeStack best_of: 'auto' early-exits in 1 pass when Blood critic & verifier are clean", async () => {
  let calls = 0;
  const fakeCoord = {
    async generate() {
      calls++;
      return {
        text: '{"answer": 42}',
        lobe: "strict-json",
        stack: ["strict-json"],
        promptTokens: 12,
        tokens: 6,
        totalMs: 42,
        abortedEarly: false,
        criticTrace: [{ step: 0, entropy: 0.12, margin: 4.2, surprise: 0.05 }],
      };
    },
  };
  const res = await runLobeStack({}, fakeCoord, {
    prompt: 'Return JSON {"answer":42}',
    lobe: "strict-json",
    verify: "json",
    best_of: "auto",
  });
  assert.equal(calls, 1);
  assert.equal(res.verified, true);
  assert.equal(res.bestOf.requested, "auto");
  assert.equal(res.bestOf.adaptive, true);
  assert.equal(res.bestOf.adaptiveEarlyExit, true);
  assert.equal(res.bestOf.attempts, 1);
  assert.equal(res.bloodGuard.criticCode, 0);
});

test("runLobeStack best_of: 'auto' escalates when Blood critic flags high entropy/low margin", async () => {
  let calls = 0;
  const fakeCoord = {
    async generate() {
      calls++;
      return {
        text: '{"answer": 42}',
        lobe: "strict-json",
        stack: ["strict-json"],
        promptTokens: 12,
        tokens: 6,
        totalMs: 45,
        abortedEarly: false,
        criticTrace: calls === 1
          ? [{ step: 3, entropy: 6.8, margin: 0.01, surprise: 5.2 }]
          : [{ step: 0, entropy: 0.1, margin: 4.5, surprise: 0.05 }],
      };
    },
  };
  const res = await runLobeStack({}, fakeCoord, {
    prompt: 'Return JSON {"answer":42}',
    lobe: "strict-json",
    verify: "json",
    best_of: "auto",
  });
  assert.equal(calls, 2);
  assert.equal(res.bestOf.adaptive, true);
  assert.equal(res.bestOf.adaptiveEarlyExit, false);
  assert.equal(res.bestOf.criticEscalated, true);
  assert.equal(res.bestOf.attempts, 2);
});
