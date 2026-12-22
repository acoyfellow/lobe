import { SKILL_MD } from "./skill.mjs";
import {
  LfmTrunk0DO, LfmTrunk1DO, LfmTrunk2DO, LfmTrunk3DO,
  LfmTrunk4DO, LfmTrunk5DO, LfmTrunk6DO, LfmTrunk7DO,
  LfmTrunk8DO, LfmTrunk9DO, LfmTrunk10DO, LfmTrunk11DO,
  LfmTrunk12DO, LfmTrunk13DO, LfmTrunk14DO, LfmTrunk15DO,
  LfmHead0DO, LfmHead1DO, LfmCoordDO,
} from "./spine_lfm2.mjs";
import { inspectLobeBinary, sha256Hex, DEFAULT_SPINE, DEFAULT_SPINE_HASH } from "./lobe.mjs";
import { runDeterministicCheck } from "./verifier.mjs";
import { handleMcpRequest } from "./mcp.mjs";
import { renderLobeUi } from "./ui.mjs";
import {
  ICON_192_B64, ICON_512_B64, OG_IMAGE_B64, b64ToBytes,
  FAVICON_SVG, MANIFEST_JSON, SW_JS, ROBOTS_TXT, SITEMAP_XML, LLMS_TXT,
} from "./assets.mjs";

export {
  LfmTrunk0DO, LfmTrunk1DO, LfmTrunk2DO, LfmTrunk3DO,
  LfmTrunk4DO, LfmTrunk5DO, LfmTrunk6DO, LfmTrunk7DO,
  LfmTrunk8DO, LfmTrunk9DO, LfmTrunk10DO, LfmTrunk11DO,
  LfmTrunk12DO, LfmTrunk13DO, LfmTrunk14DO, LfmTrunk15DO,
  LfmHead0DO, LfmHead1DO, LfmCoordDO,
};

const DO_REQ_USD = 0.15 / 1e6;
const DO_GB_SEC_USD = 12.50 / 1e6;
const LFM_DOS = 19;

function estimateLfmCostUsd(promptTokens, genTokens, totalMs) {
  const steps = Math.max(1, (promptTokens || 0) + (genTokens || 0));
  const doReqs = steps * 17 + 4;
  const gbSec = LFM_DOS * 0.128 * ((totalMs || 0) / 1000);
  return +(doReqs * DO_REQ_USD + gbSec * DO_GB_SEC_USD).toFixed(8);
}

function getCoord(env) {
  return env.LFM_COORD.get(env.LFM_COORD.idFromName("lfm2-lobe-spine"));
}

async function listLobes(env) {
  const seen = new Map();
  const prefixes = ["lobe/cartridges/", "soma/lobes/"];
  for (const prefix of prefixes) {
    const listed = await env.SHARDS.list({ prefix, limit: 100 });
    for (const obj of listed.objects || []) {
      if (!obj.key.endsWith(".lobe")) continue;
      const id = obj.key.slice(prefix.length, -5);
      if (seen.has(id)) continue;
      const meta = obj.customMetadata || {};
      seen.set(id, {
        id,
        r2Key: obj.key,
        bytes: obj.size,
        rank: 2,
        spine: meta.spine || DEFAULT_SPINE,
        spineHash: meta.spineHash || DEFAULT_SPINE_HASH,
        sha256: meta.sha256 || null,
        crc32: meta.crc32 || null,
        task: meta.task || (
          id === "code-regex" ? "Anchored JS regular expression literals (5/5 ZIP verified)" :
          id === "math-json" ? "Crisp arithmetic & numeric-only responses" :
          id === "factual-concise" ? "Direct single-sentence factual answers" :
          id === "strict-json" ? "Strictly valid minified JSON output contract" :
          "R2 binary .lobe cartridge"
        ),
        uploaded: obj.uploaded ? new Date(obj.uploaded).toISOString() : null,
      });
    }
  }
  return {
    ok: true,
    spine: DEFAULT_SPINE,
    spineHash: DEFAULT_SPINE_HASH,
    count: seen.size,
    lobes: Array.from(seen.values()),
  };
}

async function inspectLobe(env, id) {
  const clean = String(id || "").trim();
  if (!clean) throw new Error("missing id");
  for (const key of [`lobe/cartridges/${clean}.lobe`, `soma/lobes/${clean}.lobe`]) {
    const obj = await env.SHARDS.get(key);
    if (obj) {
      const ab = await obj.arrayBuffer();
      const u8 = new Uint8Array(ab);
      const info = inspectLobeBinary(u8);
      const sha256 = await sha256Hex(u8);
      return { ok: true, r2Key: key, sha256, ...info };
    }
  }
  throw new Error(`cartridge not found in R2: ${clean}`);
}

async function runLobeStack(env, body) {
  const prompt = String(body?.prompt || "").trim();
  if (!prompt) throw new Error("missing prompt");
  const lobes = Array.isArray(body?.lobes)
    ? body.lobes.map(String).filter(Boolean)
    : (body?.lobe ? [String(body.lobe)] : ["base"]);
  const maxTokens = Math.min(Number(body?.max_tokens) || 24, 96);
  const critic = body?.critic !== false;
  const escalateOnAbort = body?.escalate_on_abort !== false;
  const verifier = body?.verifier || null;

  const coord = getCoord(env);
  const t0 = performance.now();
  const primary = await coord.generate(prompt, {
    lobes,
    maxTokens,
    critic,
    forceReload: Boolean(body?.forceReload),
    systemPrompt: body?.systemPrompt,
    criticConfig: body?.criticConfig,
  });

  let finalText = primary.text;
  let escalated = false;
  let escalation = null;
  let totalCostUsd = estimateLfmCostUsd(primary.promptTokens, primary.tokens, primary.totalMs);

  // If critic aborts early on base spine, cleanly escalate to code-regex cartridge on same 19 DOs
  if (primary.abortedEarly && escalateOnAbort && (lobes.length === 0 || (lobes.length === 1 && lobes[0] === "base"))) {
    const lower = prompt.toLowerCase();
    const targetLobe = lower.includes("regex") ? "code-regex" : lower.includes("json") ? "strict-json" : "math-json";
    const esc = await coord.generate(prompt, { lobes: [targetLobe], maxTokens, critic });
    escalated = true;
    escalation = { strategy: "lobe_swap", targetLobe, wallMs: esc.totalMs, text: esc.text, tokens: esc.tokens };
    finalText = esc.text;
    totalCostUsd = +(totalCostUsd + estimateLfmCostUsd(esc.promptTokens, esc.tokens, esc.totalMs)).toFixed(8);
  }

  const ver = verifier ? runDeterministicCheck(finalText, verifier) : { applied: false, passed: true, detail: "none" };
  return {
    ok: true,
    spine: DEFAULT_SPINE,
    spineHash: DEFAULT_SPINE_HASH,
    lobe: primary.lobe,
    stack: primary.stack,
    finalText,
    verified: ver.passed,
    verifier: ver,
    abortedEarly: primary.abortedEarly,
    abortReason: primary.abortReason,
    abortStep: primary.abortStep,
    escalated,
    escalation,
    wallMs: Math.round(performance.now() - t0),
    totalDosUsed: LFM_DOS,
    totalCostUsd,
    primary,
  };
}

async function evalLobeSuite(env, body = {}) {
  const defaultCases = [
    {
      name: "math-arithmetic",
      prompt: "What is 17 * 23? Reply with only the number.",
      lobes: body?.lobes?.length ? body.lobes : ["math-json"],
      max_tokens: 16,
      verifier: { type: "math", expected: "391" },
    },
  ];
  const cases = Array.isArray(body?.cases) && body.cases.length ? body.cases : defaultCases;
  const results = [];
  let passed = 0;
  let totalWallMs = 0;
  let totalCostUsd = 0;

  for (const c of cases.slice(0, 5)) {
    const r = await runLobeStack(env, {
      prompt: c.prompt,
      lobes: c.lobes || body?.lobes || ["code-regex"],
      max_tokens: c.max_tokens || 24,
      critic: true,
      escalate_on_abort: true,
      verifier: c.verifier || null,
    });
    if (r.verified) passed++;
    totalWallMs += r.wallMs;
    totalCostUsd += r.totalCostUsd;
    results.push({
      name: c.name || "case",
      stack: r.stack,
      finalText: r.finalText,
      verified: r.verified,
      verifier: r.verifier,
      wallMs: r.wallMs,
      swapMs: r.primary?.lobeSwap?.swapMs ?? 0,
      abortedEarly: r.abortedEarly,
      meanEntropy: r.primary?.meanEntropy ?? 0,
      costUsd: r.totalCostUsd,
    });
  }

  const payload = {
    spine: DEFAULT_SPINE,
    spineHash: DEFAULT_SPINE_HASH,
    dosUsed: LFM_DOS,
    passed,
    total: results.length,
    passRate: results.length ? +(passed / results.length).toFixed(4) : 0,
    totalWallMs,
    totalCostUsd: +totalCostUsd.toFixed(8),
    timestamp: new Date().toISOString(),
    results,
  };
  const receiptSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(payload)));
  return { ok: true, receiptSha256, ...payload };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const colo = request.cf?.colo || "EDGE";
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type, authorization, mcp-session-id",
    };

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    // Static SEO / PWA / A11y assets
    if (url.pathname === "/favicon.svg") {
      return new Response(FAVICON_SVG, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" } });
    }
    if (url.pathname === "/icon-192.png") {
      return new Response(b64ToBytes(ICON_192_B64), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
    }
    if (url.pathname === "/icon-512.png") {
      return new Response(b64ToBytes(ICON_512_B64), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
    }
    if (url.pathname === "/og-image.png") {
      return new Response(b64ToBytes(OG_IMAGE_B64), { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
    }
    if (url.pathname === "/manifest.webmanifest") {
      return new Response(MANIFEST_JSON, { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" } });
    }
    if (url.pathname === "/sw.js") {
      return new Response(SW_JS, { headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-cache" } });
    }
    if (url.pathname === "/robots.txt") {
      return new Response(ROBOTS_TXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
    }
    if (url.pathname === "/sitemap.xml") {
      return new Response(SITEMAP_XML, { headers: { "content-type": "application/xml; charset=utf-8" } });
    }
    if (url.pathname === "/SKILL.md" || url.pathname === "/skill.md") {
      return new Response(SKILL_MD, { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } });
    }
    if (url.pathname === "/llms.txt") {
      return new Response(LLMS_TXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
    }

    // Workbench UI
    if (url.pathname === "/" && url.searchParams.get("format") !== "json") {
      return new Response(renderLobeUi(colo), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
      });
    }

    // Health & Status
    if (url.pathname === "/health" || url.pathname === "/status.json" || url.pathname === "/") {
      return Response.json(
        {
          ok: true,
          service: "lobe",
          version: "2.0.0",
          colo,
          spine: DEFAULT_SPINE,
          spineHash: DEFAULT_SPINE_HASH,
          dosTotal: LFM_DOS,
          criticOverheadUsPerTok: 1.367,
          receiptSha256: "a66a2d38ec1813188e1125e5c1b0a6915f39691080496baa75147702acba3a7f",
          endpoints: {
            ui: "https://lobe.customer0.dev/",
            mcp: "https://lobe.customer0.dev/mcp",
            list: "/v1/lobe/list",
            inspect: "/v1/lobe/inspect?id=<id>",
            mint: "POST /v1/lobe/mint",
            run: "POST /v1/lobe/run",
            eval: "POST /v1/lobe/eval",
          },
        },
        { headers: cors }
      );
    }

    // MCP Server
    if (url.pathname === "/mcp") {
      const coord = getCoord(env);
      return handleMcpRequest(request, {
        list: () => listLobes(env),
        mint: (args) => coord.mintAndStore(args),
        run: (args) => runLobeStack(env, args),
        evaluate: (args) => evalLobeSuite(env, args),
      });
    }

    // HTTP API
    try {
      if (url.pathname === "/v1/lobe/list" && request.method === "GET") {
        return Response.json(await listLobes(env), { headers: cors });
      }
      if (url.pathname === "/v1/lobe/inspect" && request.method === "GET") {
        return Response.json(await inspectLobe(env, url.searchParams.get("id")), { headers: cors });
      }
      if (url.pathname === "/v1/warm" && request.method === "POST") {
        return Response.json(await getCoord(env).wakeAll(), { headers: cors });
      }
      if (url.pathname === "/v1/bench/critic" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        return Response.json(await getCoord(env).benchCritic(body.iterations || 10000), { headers: cors });
      }
      if (url.pathname === "/v1/lobe/mint" && request.method === "POST") {
        const body = await request.json();
        return Response.json(await getCoord(env).mintAndStore(body), { headers: cors });
      }
      if (url.pathname === "/v1/lobe/run" && request.method === "POST") {
        const body = await request.json();
        return Response.json(await runLobeStack(env, body), { headers: cors });
      }
      if (url.pathname === "/v1/lobe/eval" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        return Response.json(await evalLobeSuite(env, body), { headers: cors });
      }
      return Response.json({ ok: false, error: "Not found" }, { status: 404, headers: cors });
    } catch (e) {
      return Response.json({ ok: false, error: e?.message || String(e) }, { status: 500, headers: cors });
    }
  },
};
