// Real local workerd integration test for BitNet-2B hardening:
// - fixed session & single-flight ensureLoaded (5 parallel cold loads -> load_count=1)
// - input/maxTokens/token-budget 400 validation before taking lease
// - overlapping generations (winner 200 solo-exact, loser 429 + Retry-After)
// - expired owner 409
// - generation longer than initial lease TTL that renews and completes with solo-exact IDs
// - /step whose lease changes while its body is still arriving -> 409 post-await
// - stale stamp (lower epoch) on Trunks 1..4 -> 409, does not overwrite current owner
// - failed stamp on Trunk 1..4 -> releases Trunk 0 lease immediately
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const workerdBin = process.argv[2];
if (!workerdBin) throw new Error("Pass path to workerd binary as argv[2]");

const tmpDir = "/tmp/lobe_hardening_workerd";
fs.rmSync(tmpDir, { recursive: true, force: true });
fs.mkdirSync(tmpDir, { recursive: true });

fs.copyFileSync("src/bitnet_transformer.wasm", path.join(tmpDir, "bitnet_transformer.wasm"));
fs.copyFileSync("src/spine_bitnet.mjs", path.join(tmpDir, "spine_bitnet.mjs"));
fs.copyFileSync("src/bitnet_client.mjs", path.join(tmpDir, "bitnet_client.mjs"));

const D_MODEL = 2560, D_FF = 640, KV_DIM = 640, ROWS = 128;
function makeTrunkShard(seed) {
  const parts = [];
  const hdr = Buffer.alloc(16);
  hdr.writeUInt32LE(1, 0);
  hdr.writeUInt32LE(D_MODEL, 4);
  hdr.writeUInt32LE(D_FF, 8);
  hdr.writeUInt32LE(KV_DIM, 12);
  parts.push(hdr);
  const f32Vec = (n, val) => {
    const b = Buffer.alloc(n * 4);
    for (let i = 0; i < n; i++) b.writeFloatLE(val, i * 4);
    return b;
  };
  const tl1Mat = (m, k, s) => {
    const sc = Buffer.alloc(4);
    sc.writeFloatLE(0.05, 0);
    const n = Math.ceil(m / 16) * Math.ceil(k / 16) * 64;
    const w = Buffer.alloc(n);
    for (let i = 0; i < n; i++) w[i] = ((i * 31 + s * 17) & 0xff);
    return Buffer.concat([sc, w]);
  };
  parts.push(f32Vec(D_MODEL, 1.0), f32Vec(D_MODEL, 1.0), f32Vec(D_MODEL, 1.0), f32Vec(D_FF, 1.0));
  parts.push(tl1Mat(D_MODEL, D_MODEL, seed + 1));
  parts.push(tl1Mat(KV_DIM, D_MODEL, seed + 2));
  parts.push(tl1Mat(KV_DIM, D_MODEL, seed + 3));
  parts.push(tl1Mat(D_MODEL, D_MODEL, seed + 4));
  parts.push(tl1Mat(D_FF, D_MODEL, seed + 5));
  parts.push(tl1Mat(D_FF, D_MODEL, seed + 6));
  parts.push(tl1Mat(D_MODEL, D_FF, seed + 7));
  return Buffer.concat(parts);
}

function makeHeadShard(shardIdx) {
  const hdr = Buffer.alloc(16);
  hdr.writeUInt32LE(ROWS, 0);
  hdr.writeUInt32LE(D_MODEL, 4);
  hdr.writeUInt32LE(shardIdx * 64128, 8);
  hdr.writeUInt32LE(0, 12);
  const norm = Buffer.alloc(D_MODEL * 4);
  for (let i = 0; i < D_MODEL; i++) norm.writeFloatLE(1.0, i * 4);
  const emb = Buffer.alloc(ROWS * (D_MODEL / 2) + ROWS * 4);
  for (let r = 0; r < ROWS; r++) {
    const off = r * (D_MODEL / 2);
    for (let j = 0; j < D_MODEL / 2; j++) {
      emb[off + j] = (((r + shardIdx * ROWS + 1) * 13 + j * 7) & 0xff);
    }
  }
  const scOff = ROWS * (D_MODEL / 2);
  for (let r = 0; r < ROWS; r++) emb.writeFloatLE(0.02 + r * 0.0005, scOff + r * 4);
  return Buffer.concat([hdr, norm, emb]);
}

const tokens = new Array(128).fill("").map((_, i) => {
  if (i === 0) return "<|begin_of_text|>";
  if (i === 1) return "<|eot_id|>";
  if (i === 2) return "\u0120";
  return String.fromCharCode(33 + ((i - 3) % 94));
});
const shardMap = new Map([
  ["swarm/bitnet-2b4t/tokenizer.json", Buffer.from(JSON.stringify({ bos_id: 0, eos_id: 1, tokens }))],
  ["swarm/bitnet-2b4t/head_i4_0.bin", makeHeadShard(0)],
  ["swarm/bitnet-2b4t/head_i4_1.bin", makeHeadShard(1)],
]);
for (let i = 0; i < 5; i++) shardMap.set(`swarm/bitnet-2b4t/trunk_${i}.bin`, makeTrunkShard(i));

fs.writeFileSync(path.join(tmpDir, "entry.mjs"), `
import {
  BitNetTrunk0DO, BitNetTrunk1DO, BitNetTrunk2DO, BitNetTrunk3DO, BitNetTrunk4DO,
  BitNetHead0DO, BitNetHead1DO,
} from "./spine_bitnet.mjs";
import {
  warmBitNetSpine, statusBitNetSpine, generateBitNetSpine,
  acquireSpineLease, checkBitNetAuth, BitNetBusyError, BitNetLeaseError, FIXED_BITNET_SESSION,
} from "./bitnet_client.mjs";

function wrapShards(env) {
  return {
    ...env,
    SHARDS: {
      async get(key) {
        const res = await env.SHARD_ORIGIN.fetch("http://origin.local/" + key);
        if (!res.ok) return null;
        return {
          size: Number(res.headers.get("content-length") || 0),
          body: res.body,
          async json() { return res.json(); },
        };
      },
    },
  };
}

class PatchedTrunk0 extends BitNetTrunk0DO {
  constructor(c, e) { super(c, wrapShards(e)); }
  async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/step" || p === "/step_batch") await new Promise((r) => setTimeout(r, 12));
    return super.fetch(req);
  }
}
class PatchedTrunk1 extends BitNetTrunk1DO { constructor(c, e) { super(c, wrapShards(e)); } }
class PatchedTrunk2 extends BitNetTrunk2DO { constructor(c, e) { super(c, wrapShards(e)); } }
class PatchedTrunk3 extends BitNetTrunk3DO { constructor(c, e) { super(c, wrapShards(e)); } }
class PatchedTrunk4 extends BitNetTrunk4DO { constructor(c, e) { super(c, wrapShards(e)); } }
class PatchedHead0 extends BitNetHead0DO { constructor(c, e) { super(c, wrapShards(e)); } }
class PatchedHead1 extends BitNetHead1DO { constructor(c, e) { super(c, wrapShards(e)); } }

export {
  PatchedTrunk0 as BitNetTrunk0DO,
  PatchedTrunk1 as BitNetTrunk1DO,
  PatchedTrunk2 as BitNetTrunk2DO,
  PatchedTrunk3 as BitNetTrunk3DO,
  PatchedTrunk4 as BitNetTrunk4DO,
  PatchedHead0 as BitNetHead0DO,
  PatchedHead1 as BitNetHead1DO,
};

export default {
  async fetch(request, env) {
    const wenv = wrapShards(env);
    const url = new URL(request.url);
    if (url.pathname === "/health") return Response.json({ ok: true });
    if (url.pathname === "/v1/bitnet/status" && request.method === "GET") {
      return Response.json(await statusBitNetSpine(wenv));
    }
    if (url.pathname === "/v1/bitnet/warm" && request.method === "POST") {
      const authErr = checkBitNetAuth(request, wenv);
      if (authErr) return Response.json({ ok: false, error: authErr.error }, { status: authErr.status });
      return Response.json(await warmBitNetSpine(wenv));
    }
    if (url.pathname === "/v1/bitnet/generate" && request.method === "POST") {
      const authErr = checkBitNetAuth(request, wenv);
      if (authErr) return Response.json({ ok: false, error: authErr.error }, { status: authErr.status });
      const body = await request.json().catch(() => ({}));
      try {
        return Response.json(await generateBitNetSpine(wenv, {
          prompt: body.prompt,
          maxTokens: body.maxTokens !== undefined ? body.maxTokens : body.max_tokens,
          speculate: false,
          leaseTtlMs: body.leaseTtlMs || 30000,
        }));
      } catch (e) {
        if (e instanceof RangeError) {
          return Response.json({ ok: false, error: e.message }, { status: 400 });
        }
        if (e instanceof BitNetBusyError) {
          return Response.json(
            { ok: false, error: e.message, retry_after_s: e.retryAfterSec },
            { status: 429, headers: { "retry-after": String(e.retryAfterSec) } }
          );
        }
        if (e instanceof BitNetLeaseError) {
          return Response.json({ ok: false, error: e.message }, { status: 409 });
        }
        return Response.json({ ok: false, error: String(e?.message || e) }, { status: 500 });
      }
    }
    if (url.pathname === "/test/expired_lease" && request.method === "POST") {
      const t0 = env.BITNET_TRUNK_0.get(env.BITNET_TRUNK_0.idFromName(FIXED_BITNET_SESSION));
      const acq = await t0.fetch("https://do/lease/acquire", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: "stale-owner", ttlMs: 100 }),
      });
      const { epoch } = await acq.json();
      await new Promise((r) => setTimeout(r, 150));
      const step = await t0.fetch("https://do/step?pos=0", {
        method: "POST",
        headers: { "x-bitnet-lease": "stale-owner", "x-bitnet-epoch": String(epoch) },
        body: new Uint8Array(2560 * 4),
      });
      return Response.json({ acquire_status: acq.status, expired_step_status: step.status, body: await step.json() });
    }
    if (url.pathname === "/test/mid_body_lease_change" && request.method === "POST") {
      // Acquire lease for owner-1 with 120ms TTL, start streaming /step body slowly (200ms),
      // while body is still arriving let lease expire and owner-2 acquire a new epoch!
      const t1 = env.BITNET_TRUNK_1.get(env.BITNET_TRUNK_1.idFromName(FIXED_BITNET_SESSION));
      const now = Date.now();
      await t1.fetch("https://do/lease/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: "owner-1", epoch: 900, expiresAt: now + 5000 }),
      });
      const slowBody = new ReadableStream({
        async start(controller) {
          controller.enqueue(new Uint8Array(2560 * 2));
          await new Promise((r) => setTimeout(r, 80));
          controller.enqueue(new Uint8Array(2560 * 2));
          controller.close();
        },
      });
      const stepPromise = t1.fetch("https://do/step?pos=0", {
        method: "POST",
        headers: { "x-bitnet-lease": "owner-1", "x-bitnet-epoch": "900" },
        body: slowBody,
      });
      // After 25ms (while slowBody is still mid-flight!), stamp a newer owner-2 with epoch 901
      await new Promise((r) => setTimeout(r, 25));
      const stamp2 = await t1.fetch("https://do/lease/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: "owner-2", epoch: 901, expiresAt: Date.now() + 5000 }),
      });
      const stepRes = await stepPromise;
      return Response.json({ stamp2_status: stamp2.status, mid_body_step_status: stepRes.status, body: await stepRes.json() });
    }
    if (url.pathname === "/test/stale_stamp" && request.method === "POST") {
      // Trunk 1 is already at epoch 901 (owner-2); send stale stamp epoch 900 (owner-1) -> must 409!
      const t1 = env.BITNET_TRUNK_1.get(env.BITNET_TRUNK_1.idFromName(FIXED_BITNET_SESSION));
      const stale = await t1.fetch("https://do/lease/stamp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: "owner-1", epoch: 900, expiresAt: Date.now() + 5000 }),
      });
      // Verify owner-2 (epoch 901) is still valid on Trunk 1!
      const renew2 = await t1.fetch("https://do/lease/renew", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: "owner-2", epoch: 901, ttlMs: 5000 }),
      });
      return Response.json({ stale_stamp_status: stale.status, owner2_still_valid_status: renew2.status });
    }
    if (url.pathname === "/test/failed_stamp_releases_lease" && request.method === "POST") {
      const t0 = env.BITNET_TRUNK_0.get(env.BITNET_TRUNK_0.idFromName(FIXED_BITNET_SESSION));
      const t1 = env.BITNET_TRUNK_1.get(env.BITNET_TRUNK_1.idFromName(FIXED_BITNET_SESSION));
      const failingTrunk = {
        async fetch(u) {
          if (String(u).includes("/lease/stamp")) return new Response("boom", { status: 500 });
          return new Response(JSON.stringify({ ok: true }));
        },
      };
      let caught = false;
      try {
        await acquireSpineLease([t0, failingTrunk, t1, t1, t1], "doomed-owner", 30000);
      } catch (e) {
        caught = e instanceof BitNetLeaseError;
      }
      // Immediately try acquiring Trunk 0 with a new owner -> MUST succeed with 200 (not 429!)
      const nextAcq = await t0.fetch("https://do/lease/acquire", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: "next-owner", ttlMs: 500 }),
      });
      const nextData = await nextAcq.json();
      await t0.fetch("https://do/lease/release", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ owner: "next-owner", epoch: nextData.epoch }),
      });
      return Response.json({ stamp_error_caught: caught, immediate_reacquire_status: nextAcq.status });
    }
    return Response.json({ ok: false, error: "not found" }, { status: 404 });
  },
};
`);

const shardFetches = new Map();
const origin = http.createServer((req, res) => {
  const key = req.url.replace(/^\//, "");
  shardFetches.set(key, (shardFetches.get(key) || 0) + 1);
  const buf = shardMap.get(key);
  if (!buf) { res.writeHead(404); res.end(); return; }
  setTimeout(() => {
    res.writeHead(200, { "content-type": "application/octet-stream", "content-length": String(buf.length) });
    res.end(buf);
  }, 40);
});
await new Promise((r) => origin.listen(0, "127.0.0.1", r));
const originPort = origin.address().port;
const port = 39120;

const capnp = `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "main", worker = .workerMain),
    (name = "shardOrigin", external = (address = "127.0.0.1:${originPort}", http = ())),
  ],
  sockets = [
    (name = "httpMain", address = "127.0.0.1:${port}", http = (), service = "main"),
  ],
);
const workerMain :Workerd.Worker = (
  modules = [
    (name = "entry.mjs", esModule = embed "entry.mjs"),
    (name = "spine_bitnet.mjs", esModule = embed "spine_bitnet.mjs"),
    (name = "bitnet_client.mjs", esModule = embed "bitnet_client.mjs"),
    (name = "bitnet_transformer.wasm", wasm = embed "bitnet_transformer.wasm"),
  ],
  compatibilityDate = "2026-01-01",
  durableObjectNamespaces = [
    (className = "BitNetTrunk0DO", uniqueKey = "t0"),
    (className = "BitNetTrunk1DO", uniqueKey = "t1"),
    (className = "BitNetTrunk2DO", uniqueKey = "t2"),
    (className = "BitNetTrunk3DO", uniqueKey = "t3"),
    (className = "BitNetTrunk4DO", uniqueKey = "t4"),
    (className = "BitNetHead0DO", uniqueKey = "h0"),
    (className = "BitNetHead1DO", uniqueKey = "h1"),
  ],
  durableObjectStorage = (inMemory = void),
  bindings = [
    (name = "BITNET_API_TOKEN", text = "test-secret"),
    (name = "SHARD_ORIGIN", service = "shardOrigin"),
    (name = "BITNET_TRUNK_0", durableObjectNamespace = "BitNetTrunk0DO"),
    (name = "BITNET_TRUNK_1", durableObjectNamespace = "BitNetTrunk1DO"),
    (name = "BITNET_TRUNK_2", durableObjectNamespace = "BitNetTrunk2DO"),
    (name = "BITNET_TRUNK_3", durableObjectNamespace = "BitNetTrunk3DO"),
    (name = "BITNET_TRUNK_4", durableObjectNamespace = "BitNetTrunk4DO"),
    (name = "BITNET_HEAD_0", durableObjectNamespace = "BitNetHead0DO"),
    (name = "BITNET_HEAD_1", durableObjectNamespace = "BitNetHead1DO"),
  ],
);`;
fs.writeFileSync(path.join(tmpDir, "config.capnp"), capnp);

const proc = spawn(workerdBin, ["serve", path.join(tmpDir, "config.capnp")], { cwd: tmpDir, stdio: ["ignore", "pipe", "pipe"] });
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/health`);
    if (r.ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 100));
}

try {
  const JSON_H = { "content-type": "application/json", authorization: "Bearer test-secret" };
  const noTok = await fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", body: "{}" });
  const wrongTok = await fetch(`http://127.0.0.1:${port}/v1/bitnet/warm`, { method: "POST", headers: { authorization: "Bearer bad" } });
  assert.equal(noTok.status, 401);
  assert.equal(wrongTok.status, 401);

  // 1. 5 parallel cold loads -> load_count = 1 everywhere
  const warm5 = await Promise.all([0, 1, 2, 3, 4].map((i) =>
    fetch(`http://127.0.0.1:${port}/v1/bitnet/warm`, { method: "POST", headers: JSON_H, body: JSON.stringify({ session: `s-${i}` }) }).then((r) => r.json())
  ));
  assert.ok(warm5.every((w) => w.ok));
  const status = await fetch(`http://127.0.0.1:${port}/v1/bitnet/status?session=evil`).then((r) => r.json());
  for (const t of status.trunks) assert.equal(t.load_count, 1);
  for (const h of status.heads) assert.equal(h.load_count, 1);

  // 2. Input validation -> 400 before lease
  const badMax = await fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", headers: JSON_H, body: JSON.stringify({ prompt: "hi", maxTokens: "abc" }) });
  const badChars = await fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", headers: JSON_H, body: JSON.stringify({ prompt: "a".repeat(6145), maxTokens: 4 }) });
  const badToks = await fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", headers: JSON_H, body: JSON.stringify({ prompt: "a".repeat(2040), maxTokens: 16 }) });
  assert.equal(badMax.status, 400);
  assert.equal(badChars.status, 400);
  assert.equal(badToks.status, 400);

  // 3. Baseline solo runs
  const soloA = await fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", headers: JSON_H, body: JSON.stringify({ prompt: "Alpha prompt", maxTokens: 16 }) }).then((r) => r.json());
  const soloB = await fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", headers: JSON_H, body: JSON.stringify({ prompt: "Beta different prompt", maxTokens: 16 }) }).then((r) => r.json());
  assert.ok(soloA.ok && soloB.ok);

  // 4. Two overlapping generations -> winner 200 solo-exact, loser 429 + Retry-After
  const [ovA, ovB] = await Promise.all([
    fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", headers: JSON_H, body: JSON.stringify({ prompt: "Alpha prompt", maxTokens: 16 }) })
      .then(async (r) => ({ status: r.status, retryAfter: r.headers.get("retry-after"), body: await r.json(), expected: soloA.generated_ids })),
    fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, { method: "POST", headers: JSON_H, body: JSON.stringify({ prompt: "Beta different prompt", maxTokens: 16 }) })
      .then(async (r) => ({ status: r.status, retryAfter: r.headers.get("retry-after"), body: await r.json(), expected: soloB.generated_ids })),
  ]);
  const winner = ovA.status === 200 ? ovA : ovB;
  const loser = ovA.status === 200 ? ovB : ovA;
  assert.equal(winner.status, 200);
  assert.deepEqual(winner.body.generated_ids, winner.expected);
  assert.equal(loser.status, 429);
  assert.ok(Number(loser.retryAfter) >= 1);

  // 5. Generation LONGER than initial lease TTL (150ms TTL, ~350ms wall) -> renews & completes with exact solo IDs!
  const tRenew0 = Date.now();
  const renewedRes = await fetch(`http://127.0.0.1:${port}/v1/bitnet/generate`, {
    method: "POST", headers: JSON_H,
    body: JSON.stringify({ prompt: "Alpha prompt", maxTokens: 16, leaseTtlMs: 150 }),
  });
  const renewedBody = await renewedRes.json();
  const renewedWallMs = Date.now() - tRenew0;
  assert.equal(renewedRes.status, 200);
  assert.ok(renewedWallMs > 150, `expected wall (${renewedWallMs}ms) > initial lease TTL (150ms)`);
  assert.deepEqual(renewedBody.generated_ids, soloA.generated_ids);

  // 6. Expired owner -> 409
  const exp = await fetch(`http://127.0.0.1:${port}/test/expired_lease`, { method: "POST" }).then((r) => r.json());
  assert.equal(exp.acquire_status, 200);
  assert.equal(exp.expired_step_status, 409);

  // 7. Failed stamp on Trunk 1..4 -> releases Trunk 0 lease immediately
  const failStamp = await fetch(`http://127.0.0.1:${port}/test/failed_stamp_releases_lease`, { method: "POST" }).then((r) => r.json());
  assert.equal(failStamp.stamp_error_caught, true);
  assert.equal(failStamp.immediate_reacquire_status, 200);

  // 8. Step whose lease changes while body is still arriving -> 409 post-await!
  const midBody = await fetch(`http://127.0.0.1:${port}/test/mid_body_lease_change`, { method: "POST" }).then((r) => r.json());
  assert.equal(midBody.stamp2_status, 200);
  assert.equal(midBody.mid_body_step_status, 409);

  // 9. Stale stamp (lower epoch) on Trunk 1 -> 409 & does not overwrite owner-2!
  const staleStamp = await fetch(`http://127.0.0.1:${port}/test/stale_stamp`, { method: "POST" }).then((r) => r.json());
  assert.equal(staleStamp.stale_stamp_status, 409);
  assert.equal(staleStamp.owner2_still_valid_status, 200);

  console.log(JSON.stringify({
    ok: true,
    auth_401: { missing_token: noTok.status, wrong_token: wrongTok.status },
    cold_loads_5_parallel: { trunks: status.trunks.map((t) => t.load_count), heads: status.heads.map((h) => h.load_count) },
    input_400: { bad_maxTokens: badMax.status, over_6144_chars: badChars.status, over_token_budget: badToks.status },
    overlapping_generations: { winner: winner.status, matches_solo: true, loser: loser.status, retry_after: loser.retryAfter },
    lease_renewal_past_initial_ttl: { initial_ttl_ms: 150, wall_ms: renewedWallMs, status: renewedRes.status, matches_solo: true },
    expired_owner: exp.expired_step_status,
    failed_stamp_releases_lease: failStamp,
    mid_body_lease_change: midBody.mid_body_step_status,
    stale_stamp_rejected: staleStamp,
  }, null, 2));
} finally {
  proc.kill("SIGKILL");
  origin.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
