import { DEFAULT_BLOOD_GUARD_B64, b64ToUint8, verifyZeroImportWasm, instantiateBloodGuard } from "../src/blood_guard.mjs";
import { normalizeVerifySpec, runDeterministicCheck } from "../src/verifier.mjs";
import { runLobeStack } from "../src/router.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import {
  encodeLobe,
  decodeLobe,
  composeLobes,
  applyComposedDeltas,
  mintLobe,
  inspectLobeBinary,
  StreamCritic,
  createLobe,
} from "../src/index.mjs";
import { handleFetch } from "../src/router.mjs";
import { SKILL_MD } from "../src/skill.mjs";
import { renderLobeUi } from "../src/ui.mjs";

function createMockEnv() {
  const store = new Map();
  let lastListOpts = null;

  const SHARDS = {
    async put(key, value, opts = {}) {
      const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
      store.set(key, {
        key,
        bytes,
        size: bytes.byteLength,
        customMetadata: opts.customMetadata || {},
        uploaded: new Date(),
      });
    },
    async get(key) {
      const item = store.get(key);
      if (!item) return null;
      return {
        key: item.key,
        size: item.size,
        customMetadata: item.customMetadata,
        async arrayBuffer() {
          return item.bytes.buffer.slice(item.bytes.byteOffset, item.bytes.byteOffset + item.bytes.byteLength);
        },
      };
    },
    async list(opts = {}) {
      lastListOpts = opts;
      const prefix = opts.prefix || "";
      const includeMeta = Array.isArray(opts.include) && opts.include.includes("customMetadata");
      const objects = [];
      for (const item of store.values()) {
        if (!item.key.startsWith(prefix)) continue;
        objects.push({
          key: item.key,
          size: item.size,
          uploaded: item.uploaded,
          ...(includeMeta ? { customMetadata: item.customMetadata } : {}),
        });
      }
      return { objects };
    },
  };

  const coord = {
    async mintAndStore(opts) {
      const minted = await mintLobe(opts);
      const r2Key = `lobe/cartridges/${minted.lobeId}.lobe`;
      await SHARDS.put(r2Key, minted.binary, {
        customMetadata: {
          sha256: minted.sha256,
          crc32: minted.crc32,
          spine: minted.spine,
          spineHash: minted.spineHash,
          task: String(opts.task || "").slice(0, 200),
        },
      });
      return {
        ok: true,
        lobeId: minted.lobeId,
        sha256: minted.sha256,
        bytes: minted.bytes,
        crc32: minted.crc32,
        spine: minted.spine,
        spineHash: minted.spineHash,
        r2Key,
        manifest: minted.manifest,
      };
    },
    async generate(prompt, opts = {}) {
      const stack = (opts.lobes || ["base"]).filter((x) => x !== "base");
      return {
        model: "lfm2-1.2b",
        spine: "lfm2-1.2b-frozen",
        dosUsed: 19,
        lobe: stack.length ? stack.join("+") : "base",
        stack,
        lobeSwap: { swapMs: 12.4, source: "do_cache_hit" },
        text: prompt.includes("17 * 23") ? "391" : '{"ok":true}',
        tokens: 4,
        promptTokens: 12,
        prefillMs: 18,
        decodeMs: 42,
        totalMs: 60,
        tokPerSec: 95.2,
        maxWasmMib: 44.1,
        criticEnabled: opts.critic !== false,
        abortedEarly: false,
        abortReason: null,
        abortStep: -1,
        meanEntropy: 0.21,
        criticTrace: [],
      };
    },
    async wakeAll() {
      return { ok: true, dosWarmed: 19, wallMs: 110 };
    },
    async benchCritic(iterations) {
      return { ok: true, iterations, usPerTok: 1.35 };
    },
  };

  return {
    env: { SHARDS },
    getCoord: () => coord,
    getLastListOpts: () => lastListOpts,
  };
}

test("codec: mint -> encode -> decode -> inspect -> compose round-trip & CRC32 tamper check", async () => {
  const m1 = await mintLobe({ name: "strict-json", task: "Valid minified JSON only" });
  const m2 = await mintLobe({ name: "code-regex", task: "Anchored JS regex only" });

  assert.equal(m1.lobeId, "strict-json");
  assert.ok(m1.bytes > 30000 && m1.bytes < 40000);

  const d1 = decodeLobe(m1.binary);
  const d2 = decodeLobe(m2.binary);
  assert.equal(d1.version, 2);
  assert.equal(d1.spineHash, "4c464d3231326230");
  assert.equal(d1.crc32, m1.crc32);

  // Tamper one byte -> CRC32 must throw
  const bad = new Uint8Array(m1.binary);
  bad[25] ^= 0xff;
  assert.throws(() => decodeLobe(bad), /crc32 mismatch/i);

  // Compose 2 cartridges (default 1/N mean normalization prevents norm blow-up)
  const composed = composeLobes([d1, d2]);
  assert.equal(composed.name, "strict-json+code-regex");
  assert.equal(composed.totalRank, 4);
  assert.equal(composed.scaleMode, "mean");
  assert.equal(composed.deltaScale, 0.5);
  assert.equal(composed.deltas.length, 2);
  assert.equal(composed.deltas[0].alpha, (d1.alpha ?? 0.08) * 0.5);

  const composedSum = composeLobes([d1, d2], { scale: "sum" });
  assert.equal(composedSum.scaleMode, "sum");
  assert.equal(composedSum.deltaScale, 1);
  assert.equal(composedSum.deltas[0].alpha, d1.alpha ?? 0.08);

  const hidden = new Float32Array(2048).fill(1.0);
  applyComposedDeltas(hidden, composed);
  assert.notEqual(hidden[0], 1.0);

  const info = inspectLobeBinary(m1.binary);
  assert.equal(info.magic, "LOBE");
  assert.equal(info.name, "strict-json");
});

test("StreamCritic: maps .lobe header keys, accepts centroid, and triggers aborts", () => {
  const centroid = new Float32Array(64).fill(0.125);
  const critic = new StreamCritic({ maxEntropy: 1.9, emaEntropy: 1.1, jepaMaxEnergy: 0.85 }, centroid);
  assert.equal(critic.cfg.entropySpikeMax, 1.9);
  assert.equal(critic.cfg.entropyEmaMax, 1.1);
  assert.equal(critic.cfg.jepaEnergyMax, 0.85);
  assert.equal(critic.centroid, centroid);

  const xArr = new Float32Array(2048).fill(0.5);
  // Entropy spike abort
  const spike = critic.evaluate({
    step: 0,
    tokenId: 42,
    entropy: 2.0,
    surprise: 1.5,
    margin: 0.4,
    top1Prob: 0.5,
    xArr,
  });
  assert.equal(spike.abort, true);
  assert.match(spike.reason, /^entropy_spike/);

  // Repetition loop abort (4x same token)
  const c2 = new StreamCritic({}, centroid);
  let last;
  for (let i = 0; i < 4; i++) {
    last = c2.evaluate({ step: i, tokenId: 99, entropy: 0.2, surprise: 0.1, margin: 3.0, top1Prob: 0.9, xArr });
  }
  assert.equal(last.abort, true);
  assert.equal(last.reason, "repetition_loop_1gram");
});

test("HTTP API: list metadata, inspect, download, validation status codes, run, eval", async () => {
  const { env, getCoord, getLastListOpts } = createMockEnv();
  const call = (url, init) => handleFetch(new Request(`https://lobe.customer0.dev${url}`, init), env, { getCoord });

  // Mint one cartridge
  const mintRes = await call("/v1/lobe/mint", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "sql-lite", task: "Reply with valid SQLite SQL only" }),
  });
  assert.equal(mintRes.status, 200);
  const minted = await mintRes.json();
  assert.equal(minted.lobeId, "sql-lite");

  // List must pass include: ["customMetadata"] and expose sha256/crc32/task
  const listRes = await call("/v1/lobe/list");
  assert.equal(listRes.status, 200);
  const listed = await listRes.json();
  assert.deepEqual(getLastListOpts().include, ["customMetadata"]);
  assert.equal(listed.count, 1);
  assert.equal(listed.lobes[0].sha256, minted.sha256);
  assert.equal(listed.lobes[0].crc32, minted.crc32);
  assert.equal(listed.lobes[0].task, "Reply with valid SQLite SQL only");

  // Inspect 200 / 400 / 404
  const inspRes = await call("/v1/lobe/inspect?id=sql-lite");
  assert.equal(inspRes.status, 200);
  const insp = await inspRes.json();
  assert.equal(insp.sha256, minted.sha256);

  assert.equal((await call("/v1/lobe/inspect")).status, 400);
  assert.equal((await call("/v1/lobe/inspect?id=../etc/passwd")).status, 400);
  assert.equal((await call("/v1/lobe/inspect?id=does-not-exist")).status, 404);

  // Download raw binary
  const dlRes = await call("/v1/lobe/download?id=sql-lite");
  assert.equal(dlRes.status, 200);
  assert.equal(dlRes.headers.get("content-type"), "application/octet-stream");
  assert.equal(dlRes.headers.get("x-lobe-sha256"), minted.sha256);
  assert.equal(dlRes.headers.get("x-lobe-crc32"), minted.crc32);
  const dlBytes = new Uint8Array(await dlRes.arrayBuffer());
  assert.equal(decodeLobe(dlBytes).name, "sql-lite");

  // Validation errors -> 400 / 405
  assert.equal((await call("/v1/lobe/mint", { method: "GET" })).status, 405);
  assert.equal((await call("/v1/lobe/mint", { method: "POST", body: "{bad json" })).status, 400);
  assert.equal((await call("/v1/lobe/mint", { method: "POST", body: JSON.stringify({ task: "" }) })).status, 400);
  assert.equal((await call("/v1/lobe/mint", { method: "POST", body: JSON.stringify({ task: "x", rank: 9 }) })).status, 400);
  assert.equal((await call("/v1/lobe/run", { method: "POST", body: JSON.stringify({ prompt: "" }) })).status, 400);
  assert.equal(
    (await call("/v1/lobe/run", {
      method: "POST",
      body: JSON.stringify({ prompt: "hi", lobes: ["a", "b", "c", "d", "e"] }),
    })).status,
    400
  );

  // Run & Eval 200
  const runRes = await call("/v1/lobe/run", {
    method: "POST",
    body: JSON.stringify({ prompt: "hello", lobes: ["sql-lite"] }),
  });
  assert.equal(runRes.status, 200);
  assert.equal((await runRes.json()).ok, true);

  const evalRes = await call("/v1/lobe/eval", {
    method: "POST",
    body: JSON.stringify({ lobes: ["sql-lite"] }),
  });
  assert.equal(evalRes.status, 200);
  const ev = await evalRes.json();
  assert.equal(ev.passed, 1);
  assert.equal(ev.receiptSha256.length, 64);
});

test("MCP server: GET, initialize, 5 tools including lobe_inspect, resources, batch RPC", async () => {
  const { env, getCoord } = createMockEnv();
  const call = (init) => handleFetch(new Request("https://lobe.customer0.dev/mcp", init), env, { getCoord });

  await getCoord().mintAndStore({ name: "strict-json", task: "Valid JSON only" });

  // GET discovery
  const getRes = await call({ method: "GET" });
  assert.equal(getRes.status, 200);
  const info = await getRes.json();
  assert.deepEqual(
    info.tools.map((t) => t.name),
    ["lobe_list", "lobe_inspect", "lobe_mint", "lobe_run", "lobe_eval", "lobe_distill"]
  );
  assert.equal(info.resources.length, 2);

  // initialize
  const initRes = await call({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
  });
  assert.equal(initRes.headers.get("mcp-protocol-version"), "2025-03-26");
  const initJson = await initRes.json();
  assert.ok(initJson.result.capabilities.tools);
  assert.ok(initJson.result.capabilities.resources);

  // tools/call lobe_inspect
  const inspRes = await call({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "lobe_inspect", arguments: { id: "strict-json" } },
    }),
  });
  const inspJson = await inspRes.json();
  assert.equal(inspJson.result.structuredContent.name, "strict-json");

  // resources/read lobe://skill
  const skillRes = await call({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "resources/read",
      params: { uri: "lobe://skill" },
    }),
  });
  const skillJson = await skillRes.json();
  assert.equal(skillJson.result.contents[0].text, SKILL_MD);

  // Batch RPC
  const batchRes = await call({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify([
      { jsonrpc: "2.0", id: 10, method: "ping" },
      { jsonrpc: "2.0", id: 11, method: "resources/list" },
    ]),
  });
  const batchJson = await batchRes.json();
  assert.equal(batchJson.length, 2);
  assert.equal(batchJson[0].id, 10);
  assert.equal(batchJson[1].result.resources.length, 2);
});

test("JS client SDK & CLI tool", async () => {
  const { env, getCoord } = createMockEnv();
  const client = createLobe({
    baseUrl: "https://lobe.customer0.dev",
    fetch: (url, init) => handleFetch(new Request(url, init), env, { getCoord }),
  });

  const minted = await client.mint({ name: "cli-test", task: "Valid JSON only" });
  const listed = await client.list();
  assert.equal(listed.count, 1);

  const raw = await client.download("cli-test");
  assert.equal(raw.byteLength, minted.bytes);

  // Test CLI --version, --help, and local file inspect
  const versionOut = execFileSync("node", ["bin/lobe.mjs", "--version"], { encoding: "utf8" }).trim();
  assert.equal(versionOut, "2.0.0");

  const helpOut = execFileSync("node", ["bin/lobe.mjs", "--help"], { encoding: "utf8" });
  assert.match(helpOut, /lobe download <id>/);

  const tmpFile = path.join(os.tmpdir(), `cli-test-${Date.now()}.lobe`);
  fs.writeFileSync(tmpFile, raw);
  try {
    const cliInsp = JSON.parse(execFileSync("node", ["bin/lobe.mjs", "inspect", tmpFile], { encoding: "utf8" }));
    assert.equal(cliInsp.ok, true);
    assert.equal(cliInsp.name, "cli-test");
    assert.equal(cliInsp.sha256, minted.sha256);
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test("docs sync: src/skill.mjs matches SKILL.md and index.html matches renderLobeUi", () => {
  assert.equal(fs.readFileSync("SKILL.md", "utf8"), SKILL_MD);
  assert.equal(fs.readFileSync("index.html", "utf8"), renderLobeUi("EDGE"));
});

test("normalizeVerifySpec auto-detects json, regex, and explicit specs", () => {
  assert.deepEqual(normalizeVerifySpec(true, null, "Return strict JSON with ok=true"), { type: "json" });
  assert.deepEqual(normalizeVerifySpec(true, null, "Give a JavaScript regex for emails"), { type: "regex_test", cases: [] });
  assert.deepEqual(normalizeVerifySpec(true, null, "Say hello"), { type: "nonempty" });
  assert.deepEqual(normalizeVerifySpec("json", null, "anything"), { type: "json" });
  assert.deepEqual(normalizeVerifySpec(false, { type: "math", expected: "42" }, ""), { type: "math", expected: "42" });
  assert.equal(normalizeVerifySpec(false, null, "hello"), null);
});

test("runLobeStack Best-of-4 early-stops on candidate 0 when verified", async () => {
  let calls = 0;
  const mockCoord = {
    async generate(prompt, opts) {
      calls++;
      return {
        text: '{"ok":true}',
        lobe: "strict-json",
        stack: ["strict-json"],
        tokens: 5,
        promptTokens: 10,
        totalMs: 40,
        abortedEarly: false,
      };
    },
  };
  const r = await runLobeStack({}, mockCoord, {
    prompt: "Return JSON with ok=true",
    lobes: ["strict-json"],
    verify: true,
  });
  assert.equal(calls, 1);
  assert.equal(r.verified, true);
  assert.equal(r.bestOf.requested, 4);
  assert.equal(r.bestOf.attempts, 1);
  assert.equal(r.bestOf.winningIndex, 0);
  assert.equal(r.bestOf.repaired, false);
});

test("runLobeStack Best-of-4 self-heals on candidate 2 via temperature diversity", async () => {
  const temps = [];
  const outputs = ["not json at all", "{broken", '{"ok":true,"n":2}', '{"ok":true,"n":3}'];
  let idx = 0;
  const mockCoord = {
    async generate(prompt, opts) {
      temps.push(opts.temperature);
      const text = outputs[idx++];
      return {
        text,
        lobe: "strict-json",
        stack: ["strict-json"],
        tokens: 6,
        promptTokens: 10,
        totalMs: 35,
        abortedEarly: false,
      };
    },
  };
  const r = await runLobeStack({}, mockCoord, {
    prompt: "Return JSON with ok=true",
    lobes: ["strict-json"],
    verify: { type: "json", requiredKeys: ["ok"] },
    best_of: 4,
  });
  assert.equal(r.verified, true);
  assert.equal(r.finalText, '{"ok":true,"n":2}');
  assert.equal(r.bestOf.attempts, 3);
  assert.equal(r.bestOf.winningIndex, 2);
  assert.equal(r.bestOf.repaired, false);
  assert.deepEqual(temps, [0, 0.35, 0.65]);
});

test("runLobeStack runs 1-hop repair when all best_of candidates fail", async () => {
  const prompts = [];
  let idx = 0;
  const outputs = ["bad1", "bad2", '{"ok":true,"repaired":1}'];
  const mockCoord = {
    async generate(prompt, opts) {
      prompts.push(prompt);
      return {
        text: outputs[idx++],
        lobe: "strict-json",
        stack: ["strict-json"],
        tokens: 8,
        promptTokens: 12,
        totalMs: 30,
        abortedEarly: false,
      };
    },
  };
  const r = await runLobeStack({}, mockCoord, {
    prompt: "Return JSON with ok=true",
    lobes: ["strict-json"],
    verify: "json",
    best_of: 2,
    repair: true,
  });
  assert.equal(r.verified, true);
  assert.equal(r.bestOf.repaired, true);
  assert.equal(r.bestOf.attempts, 3);
  assert.equal(r.bestOf.winningIndex, 2);
  assert.match(prompts[2], /Previous output failed verification/);
});

test("Blood v0.0.19 lobe_guard.wasm has 0 imports and passes critic, ragged, and json checks", async () => {
  const bytes = b64ToUint8(DEFAULT_BLOOD_GUARD_B64);
  const meta = await verifyZeroImportWasm(bytes);
  assert.equal(meta.imports, 0);
  assert.ok(meta.bytes > 1000 && meta.bytes < 8192);
  assert.ok(meta.exports.includes("lobe_critic_step"));
  assert.ok(meta.exports.includes("lobe_validate_ragged"));
  assert.ok(meta.exports.includes("lobe_validate_json_bytes"));

  const guard = await instantiateBloodGuard(bytes);
  assert.equal(guard.criticStep(5, 0.8, 1.2, 0.9), 0);
  assert.equal(guard.criticStep(5, 2.5, 1.2, 0.9), 1);
  assert.equal(guard.validateRagged(64, 4096, 128, 1048576).ok, true);
  assert.equal(guard.validateRagged(3, 4096, 128, 1048576).code, -2);
  assert.equal(guard.validateRagged(1000000, 4096, 128, 1048576).code, -3);
  assert.equal(guard.validateJsonBytes('{"ok":true,"msg":"a\\"b"}'), true);
  assert.equal(guard.validateJsonBytes('{"ok":true'), false);
});

test("Hostile Wasm module with 1 import is hard-rejected by verifyZeroImportWasm and POST /v1/lobe/mint", async () => {
  // Minimal valid Wasm module importing env.f: () -> ()
  const hostileWasm = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
    0x02, 0x09, 0x01, 0x03, 0x65, 0x6e, 0x76, 0x01, 0x66, 0x00, 0x00,
  ]);
  await assert.rejects(() => verifyZeroImportWasm(hostileWasm), /must have 0 imports/);

  const res = await handleFetch(
    new Request("https://lobe.customer0.dev/v1/lobe/mint", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "bad-wasm",
        task: "test",
        criticWasmB64: Buffer.from(hostileWasm).toString("base64"),
      }),
    }),
    {},
    { getCoord: () => ({}) },
  );
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.error, /must have 0 imports/);
});

test("Cartridge carrying 0-import Blood-Wasm round-trips encode -> decode -> inspect", async () => {
  const minted = await mintLobe({
    name: "blood-json",
    task: "Valid JSON only",
    criticWasmB64: DEFAULT_BLOOD_GUARD_B64,
  });
  const dec = decodeLobe(minted.binary);
  assert.equal(dec.criticWasmB64, DEFAULT_BLOOD_GUARD_B64);
  const info = inspectLobeBinary(minted.binary);
  assert.equal(info.bloodGuard.embedded, true);
  assert.equal(info.bloodGuard.wasmBytes, b64ToUint8(DEFAULT_BLOOD_GUARD_B64).length);
});

test("POST /v1/lobe/validate-ragged runs 0-import Blood-Wasm bounds check", async () => {
  const okRes = await handleFetch(
    new Request("https://lobe.customer0.dev/v1/lobe/validate-ragged", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ r2Offset: 64, rowBytes: 4096, numRows: 128, maxShardBytes: 1048576 }),
    }),
    {},
    { getCoord: () => ({}) },
  );
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.ok, true);
  assert.equal(okBody.imports, 0);

  const badRes = await handleFetch(
    new Request("https://lobe.customer0.dev/v1/lobe/validate-ragged", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ r2Offset: 1000000, rowBytes: 4096, numRows: 128, maxShardBytes: 1048576 }),
    }),
    {},
    { getCoord: () => ({}) },
  );
  assert.equal(badRes.status, 422);
  const badBody = await badRes.json();
  assert.equal(badBody.ok, false);
  assert.equal(badBody.code, -3);
});
