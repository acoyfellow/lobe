import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { emitLobeCosm, emitLobeOsc9999, MAX_COSM_BYTES, mintLobe } from "../src/index.mjs";
import { handleFetch } from "../src/router.mjs";
// Unmodified copy of https://cosmic.customer0.dev/cosm2-parser.js (2,471 B).
import { parseCOSM } from "./fixtures/cosm2-parser.mjs";

const LIVE = {
  stack: ["strict-json", "code-regex"], spine: "ready", dosTotal: 19,
  tokPerSec: 95.24, latencyMs: 60, adapterBytes: 67584,
};
const LIVE_WIRE = 'c[h "Lobe 2/4";r[m Spine "19 DO ready";m Tok/s 95.2;m Adapter "66 KiB"];t strict-json+code-regex]';

function card(wire) {
  assert.ok(Buffer.byteLength(wire) <= MAX_COSM_BYTES, `${Buffer.byteLength(wire)} B`);
  assert.match(wire, /^[\x20-\x7e]+$/);
  const { root } = parseCOSM(wire);
  const [h, r, t, ...rest] = root.children;
  assert.deepEqual([root.type, h.type, r.type, t.type, rest.length], ["col", "h", "row", "t", 0]);
  assert.deepEqual(r.children.map((m) => m.type), ["m", "m", "m"]);
  return { title: h.text, stack: t.text, ...Object.fromEntries(r.children.map((m) => [m.label, m.value])) };
}

test("cosm: live state emits exact wire and parses with the canonical parser", () => {
  assert.equal(emitLobeCosm(LIVE), LIVE_WIRE);
  assert.deepEqual(card(LIVE_WIRE), {
    title: "Lobe 2/4", stack: "strict-json+code-regex", Spine: "19 DO ready", "Tok/s": "95.2", Adapter: "66 KiB",
  });
});

test("cosm: empty state, base spine, and latency fallback", () => {
  for (const s of [undefined, null, {}]) {
    assert.deepEqual(card(emitLobeCosm(s)), {
      title: "Lobe 0/4", stack: "base", Spine: "19 DO unknown", "Tok/s": "-", Adapter: "-",
    });
  }
  const c = card(emitLobeCosm({ stack: ["base"], spine: "idle", tokPerSec: 0, latencyMs: 60, adapterBytes: 0 }));
  assert.equal(c.stack, "base");
  assert.equal(c.Latency, "60ms");
  assert.equal(c.Adapter, "0 KiB");
});

test("cosm: worst-case state stays within 220 B", () => {
  const wire = emitLobeCosm({
    stack: Array(9).fill("x".repeat(128)), spine: "unknown", dosTotal: 1e99,
    tokPerSec: 123456.78, latencyMs: 1e99, adapterBytes: Number.MAX_VALUE,
  });
  const c = card(wire);
  assert.equal(c.title, "Lobe 4/4");
  assert.ok(c.stack.endsWith("~"));
});

test("cosm: hostile input in any field never reaches the wire or the OSC frame", () => {
  const attacks = [
    "<script>alert(1)</script>", '"];b #pwn Run p;t "', "x];b #pwn Run", "a\nwin Evil", 'a\\"b', "\\",
    "a\x07\x1b]0;pwned\x07", "a\x1b\\", "a\x9c", "\u202eevil", "💥", "", "../x", { toString: () => "<b>" }, null, 7,
  ];
  for (const a of attacks) {
    const wire = emitLobeCosm({ stack: [a], spine: a, dosTotal: String(a), tokPerSec: String(a), latencyMs: String(a), adapterBytes: String(a) });
    assert.deepEqual(card(wire), {
      title: "Lobe 1/4", stack: "invalid", Spine: "- DO unknown", "Tok/s": "-", Adapter: "-",
    });
    assert.match(emitLobeOsc9999({ stack: [a], spine: a }), /^\x1b\]9999;[\x20-\x7e]+\x07$/);
  }
});

test("GET /api/cosm serves the wire, ?format=osc frames it, other methods get 405", async () => {
  const deps = { getCoord: () => ({ status: async () => LIVE }) };
  const get = (q = "", init) => handleFetch(new Request(`https://lobe.customer0.dev/api/cosm${q}`, init), {}, deps);

  const res = await get();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  assert.equal(res.headers.get("vary"), "Origin");
  assert.equal(await res.text(), LIVE_WIRE);
  assert.equal(await (await get("?format=osc")).text(), `\x1b]9999;${LIVE_WIRE}\x07`);
  assert.equal((await get("", { method: "POST" })).status, 405);
});

test("LfmCoordDO.status() tracks idle, busy, ready, error, and staleness without waking the spine", async (t) => {
  // Stub only the Workers-specific imports so the real coordinator class runs under Node.
  register("data:text/javascript," + encodeURIComponent(`
    export async function resolve(s, c, next) {
      return s === "cloudflare:workers" || s.endsWith(".wasm") ? { url: "stub:" + s, shortCircuit: true } : next(s, c);
    }
    export async function load(u, c, next) {
      return u.startsWith("stub:")
        ? { format: "module", shortCircuit: true, source: "export class DurableObject {}; export default null;" }
        : next(u, { ...c, importAttributes: u.endsWith(".json") ? { type: "json" } : c.importAttributes });
    }`));
  const { LfmCoordDO } = await import("../src/spine_lfm2.mjs");

  const minted = await mintLobe({ name: "strict-json", task: "Valid JSON only" });
  let calls = 0;
  let fail = false;
  const logits = { maxVal: 1, secondMaxVal: 0, argmaxId: 1, sumExp: 1, sumExpD: 0, wasmMib: 1 };
  const x = new Float32Array(1024).buffer;
  const reply = (v) => async () => { calls++; if (fail) throw new Error("DO down"); return v; };
  const stub = {
    wake: reply({ wasCold: true, wasmMib: 1 }), embed: reply({ x, wasmMib: 1 }), forward: reply({ x, wasmMib: 1 }),
    project: reply(logits), setLobeBiases: reply(null),
  };
  const ns = { idFromName: (n) => n, get: () => stub };
  const env = {
    LFM_HEAD_0: ns, LFM_HEAD_1: ns,
    SHARDS: { get: async (k) => (k.endsWith("strict-json.lobe") ? { arrayBuffer: async () => minted.binary.slice().buffer } : null) },
  };
  for (let i = 0; i < 16; i++) env[`LFM_TRUNK_${i}`] = ns;
  const coord = new LfmCoordDO({}, env);
  coord.tok = { encode: () => [1, 2], decode: () => "ok", eosId: 0, imEndId: null };

  assert.equal(coord.status().spine, "idle");
  assert.equal(calls, 0);

  const waking = coord.wakeAll();
  assert.equal(coord.status().spine, "busy");
  await waking;
  assert.equal(coord.status().spine, "ready");

  const run = await coord.generate("hi", { lobes: ["strict-json"], maxTokens: 2, critic: false });
  const before = calls;
  const s = coord.status();
  assert.equal(calls, before);
  assert.deepEqual(s, {
    stack: ["strict-json"], spine: "ready", dosTotal: 19,
    tokPerSec: run.tokPerSec, latencyMs: run.totalMs, adapterBytes: minted.bytes,
  });
  assert.equal(card(emitLobeCosm(s)).stack, "strict-json");

  const now = Date.now();
  t.mock.method(Date, "now", () => now + 120_000);
  assert.equal(coord.status().spine, "idle");
  t.mock.restoreAll();

  fail = true;
  await assert.rejects(coord.generate("hi", { lobes: ["strict-json"], maxTokens: 2 }), /DO down/);
  assert.equal(coord.status().spine, "error");
  assert.equal(coord.status().tokPerSec, undefined);

  fail = false;
  await coord.wakeAll();
  assert.equal(coord.status().spine, "ready");
});
