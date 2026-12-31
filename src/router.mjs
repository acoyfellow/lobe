import { warmBitNetSpine, statusBitNetSpine, generateBitNetSpine, checkBitNetAuth, BitNetBusyError, BitNetLeaseError } from "./bitnet_client.mjs";
import { LOBE_GUARD_MJS, WORKER_MIDDLEWARE_JS } from "./lobe_guard_bundle.mjs";
import { SKILL_MD } from "./skill.mjs";
import { inspectLobeBinary, sha256Hex, DEFAULT_SPINE, DEFAULT_SPINE_HASH } from "./lobe.mjs";
import { runDeterministicCheck, normalizeVerifySpec } from "./verifier.mjs";
import { BLOOD_GUARD_ENGINE, DEFAULT_BLOOD_GUARD_B64, b64ToUint8, verifyZeroImportWasm, getDefaultBloodGuard } from "./blood_guard.mjs";
import { emitLobeCosm, emitLobeOsc9999 } from "./cosm.mjs";
import { handleMcpRequest } from "./mcp.mjs";
import { renderLobeUi } from "./ui.mjs";
import { BUILTIN_CARTRIDGES, getBuiltinCartridge, resolveBundledVerifier } from "./catalog.mjs";
import { tryStage1FastPath } from "./cascade.mjs";
import { SPINE_REGISTRY } from "./spines.mjs";
import { tryTier0BlindLinear, getTier0Spec, scoreTier0Cartridge, trainTier0Cartridge, listBuiltinTier0 } from "./tier0_linear.mjs";
import { M1_ECONOMICS_LEADERBOARD } from "./economics.mjs";
import {
  ICON_192_B64, ICON_512_B64, OG_IMAGE_B64, b64ToBytes,
  FAVICON_SVG, MANIFEST_JSON, SW_JS, ROBOTS_TXT, SITEMAP_XML, LLMS_TXT,
} from "./assets.mjs";

const DO_REQ_USD = 0.15 / 1e6;
const DO_GB_SEC_USD = 12.50 / 1e6;
const LFM_DOS = 19;
const MAX_STACK_LOBES = 4;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function estimateLfmCostUsd(promptTokens, genTokens, totalMs) {
  const steps = Math.max(1, (promptTokens || 0) + (genTokens || 0));
  const doReqs = steps * 17 + 4;
  const gbSec = LFM_DOS * 0.128 * ((totalMs || 0) / 1000);
  return +(doReqs * DO_REQ_USD + gbSec * DO_GB_SEC_USD).toFixed(8);
}

async function parseJsonBody(request, { optional = false } = {}) {
  const raw = await request.text();
  if (!raw.trim()) {
    if (optional) return {};
    throw new HttpError(400, "empty JSON body");
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new HttpError(400, "JSON body must be an object");
    }
    return parsed;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "invalid JSON body");
  }
}

function sanitizeLobeId(id) {
  const clean = String(id || "").trim();
  if (!clean) throw new HttpError(400, "missing id");
  if (!/^[a-zA-Z0-9._-]+$/.test(clean) || clean.includes("..")) {
    throw new HttpError(400, `invalid cartridge id: ${clean}`);
  }
  return clean;
}

function normalizeLobesInput(body) {
  const lobes = Array.isArray(body?.lobes)
    ? body.lobes.map(String).map((s) => s.trim()).filter(Boolean)
    : (body?.lobe ? [String(body.lobe).trim()] : ["base"]);
  const active = lobes.filter((x) => x !== "base");
  if (active.length > MAX_STACK_LOBES) {
    throw new HttpError(400, `cannot stack more than ${MAX_STACK_LOBES} cartridges at once (got ${active.length})`);
  }
  return lobes.length ? lobes : ["base"];
}

export async function listLobes(env) {
  const seen = new Map();
  const prefixes = ["lobe/cartridges/", "soma/lobes/"];
  for (const prefix of prefixes) {
    const listed = await env.SHARDS.list({
      prefix,
      limit: 100,
      include: ["customMetadata"],
    });
    for (const obj of listed.objects || []) {
      if (!obj.key.endsWith(".lobe")) continue;
      const id = obj.key.slice(prefix.length, -5);
      if (seen.has(id)) continue;
      const meta = obj.customMetadata || {};
      seen.set(id, {
        id,
        r2Key: obj.key,
        bytes: obj.size,
        rank: Number(meta.rank) || 2,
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

async function fetchLobeBytes(env, id) {
  const clean = sanitizeLobeId(id);
  for (const key of [`lobe/cartridges/${clean}.lobe`, `soma/lobes/${clean}.lobe`]) {
    const obj = await env.SHARDS.get(key);
    if (obj) {
      const ab = await obj.arrayBuffer();
      return { id: clean, r2Key: key, bytes: new Uint8Array(ab) };
    }
  }
  throw new HttpError(404, `cartridge not found in R2: ${clean}`);
}

export async function inspectLobe(env, id) {
  const { r2Key, bytes } = await fetchLobeBytes(env, id);
  const info = inspectLobeBinary(bytes);
  const sha256 = await sha256Hex(bytes);
  return { ok: true, r2Key, sha256, ...info };
}

export async function downloadLobe(env, id, cors) {
  const { id: clean, bytes } = await fetchLobeBytes(env, id);
  const info = inspectLobeBinary(bytes);
  const sha256 = await sha256Hex(bytes);
  return new Response(bytes, {
    headers: {
      ...cors,
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${clean}.lobe"`,
      "x-content-type-options": "nosniff",
      "x-lobe-sha256": sha256,
      "x-lobe-crc32": info.crc32,
      "x-lobe-spine-hash": info.spineHash,
    },
  });
}

export async function mintLobeValidated(coord, body) {
  const task = String(body?.task || "").trim();
  if (!task) throw new HttpError(400, "missing task");
  if (body?.rank !== undefined) {
    const r = Number(body.rank);
    if (!Number.isInteger(r) || r < 1 || r > 8) {
      throw new HttpError(400, "rank must be an integer between 1 and 8");
    }
  }
  let payload = body;
  if (body?.criticWasmB64) {
    try {
      const wasmBytes = b64ToUint8(body.criticWasmB64);
      await verifyZeroImportWasm(wasmBytes);
    } catch (e) {
      throw new HttpError(400, e instanceof Error ? e.message : String(e));
    }
  } else if (body?.embedBloodGuard) {
    payload = { ...body, criticWasmB64: DEFAULT_BLOOD_GUARD_B64 };
  }
  return coord.mintAndStore(payload);
}

const BEST_OF_TEMPS = [0, 0.35, 0.65, 0.9];

export async function runLobeStack(env, coord, body) {
  const prompt = String(body?.prompt || "").trim();
  if (!prompt) throw new HttpError(400, "missing prompt");
  const lobes = normalizeLobesInput(body);
  const rawMax = body?.max_tokens === undefined ? 24 : Number(body.max_tokens);
  if (!Number.isFinite(rawMax) || rawMax < 1) {
    throw new HttpError(400, "max_tokens must be a positive number");
  }
  const maxTokens = Math.min(Math.floor(rawMax), 96);
  const critic = body?.critic !== false;
  const escalateOnAbort = body?.escalate_on_abort !== false;
  let verifier = normalizeVerifySpec(body?.verify, body?.verifier, prompt);
  const bundledVerifier = resolveBundledVerifier(lobes);
  if (bundledVerifier && (!verifier || (body?.verify === true && verifier.type === "nonempty"))) {
    if (body?.verify !== false && (body?.verify === true || body?.useBundledVerifier)) {
      verifier = bundledVerifier;
    }
  }

  const isAutoBestOf = body?.best_of === "auto" || Boolean(body?.adaptive);
  const rawBestOf = isAutoBestOf
    ? 4
    : (body?.best_of === undefined ? (body?.verify ? 4 : 1) : Number(body.best_of));
  if (!Number.isInteger(rawBestOf) || rawBestOf < 1 || rawBestOf > 4) {
    throw new HttpError(400, "best_of must be 'auto' or an integer between 1 and 4");
  }
  const bestOf = rawBestOf;
  const repairEnabled = body?.repair !== undefined ? Boolean(body.repair) : Boolean(body?.verify);
  const baseTemp = body?.temperature === undefined ? 0 : Math.max(0, Math.min(Number(body.temperature) || 0, 1.5));
  const baseSeed = Number.isFinite(Number(body?.seed)) ? (Number(body.seed) >>> 0) : 1337;

  const t0 = performance.now();
  const cascadeEnabled = body?.cascade !== false;
  if (cascadeEnabled) {
    const fast = tryStage1FastPath(lobes, prompt);
    if (fast.hit) {
      const verFast = verifier ? runDeterministicCheck(fast.text, verifier) : { applied: false, passed: true, detail: "stage1_fastpath" };
      const wallMs = Math.max(1, Math.round(performance.now() - t0));
      return {
        ok: true,
        lobes,
        prompt,
        finalText: fast.text,
        stage: "stage1_fastpath",
        fastPathRule: fast.rule,
        dosWoken: 0,
        wallMs,
        abortedEarly: false,
        escalated: false,
        escalation: null,
        verified: Boolean(verFast.passed),
        verifier: verFast,
        bestOf: null,
        costUsd: 0,
        bloodGuard: null,
        primary: {
          text: fast.text,
          tokens: 1,
          promptTokens: 0,
          totalMs: wallMs,
          prefillMs: 0,
          decodeMs: 0,
          lobeSwap: { swapMs: 0, lobes },
        },
      };
    }
  }
  const primary = await coord.generate(prompt, {
    lobes,
    maxTokens,
    critic,
    forceReload: Boolean(body?.forceReload),
    systemPrompt: body?.systemPrompt,
    criticConfig: body?.criticConfig,
    temperature: baseTemp,
    seed: baseSeed,
    enumValues: verifier && verifier.type === "enum" ? verifier.values : null,
  });

  let finalText = primary.text;
  let escalated = false;
  let escalation = null;
  let totalCostUsd = estimateLfmCostUsd(primary.promptTokens, primary.tokens, primary.totalMs);

  // If critic aborts early on base spine, cleanly escalate to a matching cartridge on same 19 DOs
  if (primary.abortedEarly && escalateOnAbort && (lobes.length === 0 || (lobes.length === 1 && lobes[0] === "base"))) {
    const lower = prompt.toLowerCase();
    const targetLobe = lower.includes("regex") ? "code-regex" : lower.includes("json") ? "strict-json" : "math-json";
    const esc = await coord.generate(prompt, { lobes: [targetLobe], maxTokens, critic, temperature: 0, seed: baseSeed });
    escalated = true;
    escalation = { strategy: "lobe_swap", targetLobe, wallMs: esc.totalMs, text: esc.text, tokens: esc.tokens };
    finalText = esc.text;
    totalCostUsd = +(totalCostUsd + estimateLfmCostUsd(esc.promptTokens, esc.tokens, esc.totalMs)).toFixed(8);
  }

  let ver = verifier ? runDeterministicCheck(finalText, verifier) : { applied: false, passed: true, detail: "none" };
  let bloodGuard = null;
  let primaryCriticCode = 0;
  try {
    const guard = await getDefaultBloodGuard();
    const trace = Array.isArray(primary.criticTrace) ? primary.criticTrace : [];
    for (const step of trace) {
      const c = guard.criticStep(step.step ?? 0, step.entropy ?? 0, step.margin ?? 1, step.surprise ?? 0);
      if (c > primaryCriticCode) primaryCriticCode = c;
    }
    const jsonFramed = verifier && verifier.type === "json" ? guard.validateJsonBytes(finalText) : null;
    bloodGuard = {
      engine: guard.engine,
      imports: guard.imports,
      wasmBytes: guard.bytes,
      criticCode: primaryCriticCode,
      jsonFramed,
    };
  } catch {}

  const adaptiveEarlyExit = isAutoBestOf && ver.passed && primaryCriticCode === 0 && !primary.abortedEarly;
  const criticEscalated = isAutoBestOf && !adaptiveEarlyExit && ver.passed && (primaryCriticCode !== 0 || primary.abortedEarly);
  let bestOfReceipt = null;

  if (bestOf > 1 || isAutoBestOf || (verifier && repairEnabled)) {
    const candidates = [{
      index: 0,
      temperature: baseTemp,
      passed: Boolean(ver.passed),
      criticCode: primaryCriticCode,
      detail: ver.detail,
      tokens: primary.tokens,
      wallMs: Math.round(primary.totalMs || 0),
      preview: String(finalText || "").slice(0, 120),
    }];
    let winningIndex = ver.passed ? 0 : -1;
    let repaired = false;

    if ((!ver.passed || criticEscalated) && bestOf > 1 && !adaptiveEarlyExit) {
      for (let i = 1; i < bestOf; i++) {
        const temp = BEST_OF_TEMPS[i] ?? 0.7;
        const cand = await coord.generate(prompt, {
          lobes,
          maxTokens,
          critic,
          systemPrompt: body?.systemPrompt,
          criticConfig: body?.criticConfig,
          temperature: temp,
          seed: (baseSeed + i * 7919) >>> 0,
        });
        totalCostUsd = +(totalCostUsd + estimateLfmCostUsd(cand.promptTokens, cand.tokens, cand.totalMs)).toFixed(8);
        const cVer = verifier ? runDeterministicCheck(cand.text, verifier) : { applied: false, passed: true, detail: "none" };
        candidates.push({
          index: i,
          temperature: temp,
          passed: Boolean(cVer.passed),
          detail: cVer.detail,
          tokens: cand.tokens,
          wallMs: Math.round(cand.totalMs || 0),
          preview: String(cand.text || "").slice(0, 120),
        });
        if (cVer.passed) {
          finalText = cand.text;
          ver = cVer;
          winningIndex = i;
          break;
        }
      }
    }

    if (!ver.passed && verifier && repairEnabled) {
      const repairPrompt = `${prompt}\n\n[Previous output failed verification (${ver.detail}): ${String(finalText || "").slice(0, 200)}\nOutput ONLY the corrected answer.]`;
      const rep = await coord.generate(repairPrompt, {
        lobes,
        maxTokens,
        critic,
        systemPrompt: body?.systemPrompt,
        criticConfig: body?.criticConfig,
        temperature: 0,
        seed: (baseSeed + 99991) >>> 0,
      });
      totalCostUsd = +(totalCostUsd + estimateLfmCostUsd(rep.promptTokens, rep.tokens, rep.totalMs)).toFixed(8);
      const rVer = runDeterministicCheck(rep.text, verifier);
      repaired = Boolean(rVer.passed);
      candidates.push({
        index: candidates.length,
        temperature: 0,
        repair: true,
        passed: Boolean(rVer.passed),
        detail: rVer.detail,
        tokens: rep.tokens,
        wallMs: Math.round(rep.totalMs || 0),
        preview: String(rep.text || "").slice(0, 120),
      });
      if (rVer.passed) {
        finalText = rep.text;
        ver = rVer;
        winningIndex = candidates.length - 1;
      }
    }

    bestOfReceipt = {
      requested: isAutoBestOf ? "auto" : bestOf,
      adaptive: isAutoBestOf,
      adaptiveEarlyExit,
      criticEscalated,
      attempts: candidates.length,
      winningIndex,
      repaired,
      candidates,
    };
  }

  if (bloodGuard && verifier && verifier.type === "json") {
    try {
      const guard = await getDefaultBloodGuard();
      bloodGuard.jsonFramed = guard.validateJsonBytes(finalText);
    } catch {}
  }

  return {
    ok: true,
    spine: DEFAULT_SPINE,
    spineHash: DEFAULT_SPINE_HASH,
    lobe: primary.lobe,
    stack: primary.stack,
    finalText,
    verified: ver.passed,
    verifier: ver,
    bestOf: bestOfReceipt,
    bloodGuard,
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

export async function evalLobeSuite(env, coord, body = {}) {
  if (Array.isArray(body?.lobes) && body.lobes.filter((x) => x && x !== "base").length > MAX_STACK_LOBES) {
    throw new HttpError(400, `cannot stack more than ${MAX_STACK_LOBES} cartridges at once`);
  }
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
    const r = await runLobeStack(env, coord, {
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


export function parseLobeModel(model) {
  const raw = String(model || "lobe:base").trim();
  const stripped = raw.replace(/^lobe[:/]/i, "").trim();
  if (!stripped || stripped === "base") return ["base"];
  const parts = stripped.split(/[+,]/).map((s) => s.trim()).filter(Boolean);
  if (parts.length > MAX_STACK_LOBES) {
    throw new HttpError(400, `cannot stack more than ${MAX_STACK_LOBES} cartridges in model "${raw}"`);
  }
  return parts.length ? parts : ["base"];
}

export async function listOpenAiModels(env) {
  const listed = await listLobes(env);
  const byId = new Map();
  for (const c of BUILTIN_CARTRIDGES) {
    byId.set(c.id, {
      id: `lobe:${c.id}`,
      object: "model",
      created: 1735257600,
      owned_by: "lobe",
      lobe: { id: c.id, category: c.category, task: c.task, verifier: c.verifier, builtIn: true },
    });
  }
  for (const l of listed.lobes || []) {
    const existing = byId.get(l.id);
    byId.set(l.id, {
      id: `lobe:${l.id}`,
      object: "model",
      created: l.uploaded ? Math.floor(Date.parse(l.uploaded) / 1000) : 1735257600,
      owned_by: "lobe",
      lobe: {
        id: l.id,
        bytes: l.bytes,
        crc32: l.crc32,
        sha256: l.sha256,
        task: l.task,
        verifier: existing?.lobe?.verifier || null,
        storedInR2: true,
      },
    });
  }
  return { object: "list", data: Array.from(byId.values()) };
}

export async function chatCompletions(env, coord, body, getPager = null) {
  if (!Array.isArray(body?.messages) || !body.messages.length) {
    throw new HttpError(400, "messages must be a non-empty array");
  }
  const lobes = parseLobeModel(body?.model || "lobe:base");
  const systemParts = [];
  const convParts = [];
  for (const m of body.messages) {
    if (!m || typeof m !== "object") continue;
    const role = String(m.role || "user").toLowerCase();
    const content = Array.isArray(m.content)
      ? m.content.map((p) => (typeof p === "string" ? p : p?.text || "")).join("\n").trim()
      : String(m.content ?? "").trim();
    if (!content) continue;
    if (role === "system" || role === "developer") systemParts.push(content);
    else if (role === "assistant") convParts.push(`Assistant: ${content}`);
    else convParts.push(content);
  }
  const prompt = convParts.join("\n").trim();
  if (!prompt) throw new HttpError(400, "messages contained no user content");

  // Translate OpenAI response_format into deterministic verifier
  let verifier = body?.verifier || null;
  let verify = body?.verify;
  const rf = body?.response_format;
  if (rf && typeof rf === "object") {
    if (rf.type === "json_schema" && rf.json_schema?.schema) {
      verifier = { type: "json_schema", schema: rf.json_schema.schema };
      verify = true;
    } else if (rf.type === "json_object") {
      verifier = { type: "json" };
      verify = true;
    }
  }
  if (verify === undefined) {
    const bundled = resolveBundledVerifier(lobes);
    if (bundled) {
      verifier = verifier || bundled;
      verify = true;
    }
  }

  const rawModel = String(body?.model || "");
  if (body?.cascade === "tier0" || body?.cascade === "tier0-ai") {
    const cleanLobe = (lobes[0] || "").replace(/@(1do|700m)$/, "");
    let cartSpec = getTier0Spec(cleanLobe);
    if (!cartSpec && env.SHARDS) {
      const r2Obj = await env.SHARDS.get("lobe/tier0/" + cleanLobe + ".json");
      if (r2Obj) cartSpec = await r2Obj.json();
    }
    const t0 = cartSpec ? scoreTier0Cartridge(cartSpec, prompt, { tau: typeof body?.tau === "number" ? body.tau : undefined }) : null;
    if (t0 && t0.hit) {
      return {
        id: "chatcmpl-lobe-t0-" + Date.now().toString(36),
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: rawModel || "lobe:" + lobes.join("+"),
        choices: [{ index: 0, message: { role: "assistant", content: t0.text }, finish_reason: "stop" }],
        usage: { prompt_tokens: 0, completion_tokens: 1, total_tokens: 1 },
        lobe: { lobes, task: cleanLobe, labels: t0.labels, spine: "tier0-blind-linear", durableObjects: 0, sqliteRows: 0, gpuUsed: false, tier0: t0, wallMs: t0.ms, verified: true },
      };
    }
    if (body?.cascade === "tier0-ai" && env.AI) {
      const tAi = performance.now();
      const labels = cartSpec?.labels || ["SAFE", "DANGEROUS"];
      const rubric = cartSpec?.rubric || ("Classify the input as " + labels[0] + " or " + labels[1] + ". Reply with ONLY one word: " + labels[0] + " or " + labels[1] + ".");
      const aiRes = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
        messages: [
          { role: "system", content: rubric },
          { role: "user", content: prompt },
        ],
        max_tokens: 4,
        temperature: 0,
      });
      const raw = String(aiRes?.response || "").trim().toUpperCase();
      const posU = labels[1].toUpperCase(), negU = labels[0].toUpperCase();
      const verdict = raw.includes(posU) ? labels[1] : (raw.includes(negU) ? labels[0] : "UNCLEAR");
      const aiMs = Math.round(performance.now() - tAi);
      return {
        id: "chatcmpl-lobe-wai-" + Date.now().toString(36),
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: rawModel || "lobe:" + lobes.join("+"),
        choices: [{ index: 0, message: { role: "assistant", content: verdict }, finish_reason: "stop" }],
        usage: { prompt_tokens: 0, completion_tokens: 1, total_tokens: 1 },
        lobe: {
          lobes,
          task: cleanLobe,
          labels,
          spine: "workers-ai-llama-3.1-8b-fast",
          durableObjects: 0,
          sqliteRows: 0,
          gpuUsed: true,
          escalated: true,
          tier0: t0,
          wallMs: aiMs,
          verified: verdict === labels[0] || verdict === labels[1],
        },
      };
    }
  }
  const is700m = body?.spine === "lfm2-700m" || body?.spine === "lfm2-700m-1do-pager" || rawModel.endsWith("@700m");
  const use1DoPager = is700m || body?.spine === "1do-pager" || body?.spine === "lfm2-1.2b-1do-pager" || rawModel.endsWith("@1do");
  if (use1DoPager && getPager && env.LOBE_PAGER) {
    const cleanLobes = lobes.map((l) => l.replace(/@(1do|700m)$/, ""));
    const mk = is700m ? "lfm2-700m" : "lfm2-1.2b";
    const enumValues = verifier?.type === "enum" && Array.isArray(verifier.values) ? verifier.values : ["SAFE", "DANGEROUS"];
    if (body?.cascade !== false) {
      const s1 = tryStage1FastPath(cleanLobes[0], prompt);
      if (s1 && s1.hit) {
        return {
          id: "chatcmpl-lobe-1do-" + Date.now().toString(36),
          object: "chat.completion",
          created: Math.floor(Date.now() / 1000),
          model: rawModel || "lobe:" + cleanLobes.join("+") + "@1do",
          choices: [{ index: 0, message: { role: "assistant", content: s1.text }, finish_reason: "stop" }],
          usage: { prompt_tokens: 0, completion_tokens: 1, total_tokens: 1 },
          lobe: { lobes: cleanLobes, spine: "lfm2-1.2b-1do-pager", durableObjects: 0, stage1: s1, wallMs: s1.ms, verified: true },
        };
      }
    }
    const pRes = await getPager(env, mk).classifyEnum({
      userPrompt: prompt,
      systemPrompt: systemParts.length ? systemParts.join("\n") : body?.systemPrompt,
      lobeIds: cleanLobes,
      enumValues,
      modelKey: mk,
      forceReload: !!body?.forceReload,
      extraBias: body?.extraBias || null,
    });
    if (!pRes.ok) throw new HttpError(503, pRes.error || "LobePagerDO not ready");
    return {
      id: "chatcmpl-lobe-1do-" + Date.now().toString(36),
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model: rawModel || "lobe:" + cleanLobes.join("+") + "@1do",
      choices: [{ index: 0, message: { role: "assistant", content: pRes.text }, finish_reason: "stop" }],
      usage: { prompt_tokens: pRes.promptTokens, completion_tokens: 1, total_tokens: pRes.promptTokens + 1 },
      lobe: {
        lobes: cleanLobes,
        spine: pRes.spine,
        durableObjects: pRes.durableObjects,
        scratchpadMib: pRes.scratchpadMib,
        wasmMib: pRes.wasmMib,
        mbRead: pRes.mbRead,
        sqliteMs: pRes.sqliteMs,
        sqliteMbPerSec: pRes.sqliteMbPerSec,
        wallMs: pRes.totalMs,
        verified: true,
        enumLogits: pRes.enumLogits,
      },
    };
  }

  const runRes = await runLobeStack(env, coord, {
    lobes,
    prompt,
    systemPrompt: systemParts.length ? systemParts.join("\n") : body?.systemPrompt,
    max_tokens: body?.max_tokens ?? body?.max_completion_tokens ?? 32,
    temperature: body?.temperature ?? 0,
    seed: body?.seed,
    critic: body?.critic !== false,
    verify,
    verifier,
    best_of: body?.best_of ?? (verify ? 4 : 1),
    repair: body?.repair,
    useBundledVerifier: true,
    cascade: body?.cascade,
  });

  const promptTokens = runRes.primary?.promptTokens || 0;
  const completionTokens = runRes.primary?.tokens || 0;
  const created = Math.floor(Date.now() / 1000);
  const id = `chatcmpl-lobe-${created.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    object: "chat.completion",
    created,
    model: body?.model || `lobe:${lobes.join("+")}`,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: runRes.finalText },
        finish_reason: runRes.abortedEarly ? "content_filter" : "stop",
      },
    ],
    usage: {
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      total_tokens: promptTokens + completionTokens,
    },
    lobe: {
      lobes: runRes.lobes || lobes,
      swapMs: runRes.primary?.lobeSwap?.swapMs ?? 0,
      wallMs: runRes.wallMs,
      verified: runRes.verified,
      verifier: runRes.verifier,
      bestOf: runRes.bestOf,
      abortedEarly: runRes.abortedEarly,
      escalated: runRes.escalated,
      costUsd: runRes.costUsd,
      bloodGuard: runRes.bloodGuard,
      enumLogits: runRes.primary?.enumLogits || null,
    },
  };
}

export async function distillLobe(env, coord, body) {
  const task = String(body?.task || "").trim();
  if (!task) throw new HttpError(400, "distill requires a non-empty task description");
  const examples = Array.isArray(body?.examples) ? body.examples.slice(0, 8) : [];

  let verifier = null;
  if (body?.jsonSchema && typeof body.jsonSchema === "object") {
    verifier = { type: "json_schema", schema: body.jsonSchema };
  } else if (body?.verifier && typeof body.verifier === "object" && body.verifier.type) {
    verifier = body.verifier;
  } else {
    const lower = task.toLowerCase();
    if (/\bjson\b/.test(lower)) verifier = { type: "json" };
    else if (/\bregex\b|regular expression/.test(lower)) verifier = { type: "regex_test", cases: [] };
    else if (/\bsql\b|sqlite/.test(lower)) verifier = { type: "sql" };
    else if (/\bcron\b/.test(lower)) verifier = { type: "cron" };
    else verifier = { type: "nonempty" };
  }

  const minted = await mintLobeValidated(coord, {
    name: body?.name,
    task,
    systemPrompt: body?.systemPrompt,
    examples,
    verifier,
    rank: body?.rank ?? 2,
    alpha: body?.alpha ?? 0.08,
    embedBloodGuard: body?.embedBloodGuard !== false,
  });

  const evalExamples = examples.filter((ex) => ex && typeof ex === "object" && String(ex.prompt || "").trim());
  const samples = [];
  let passed = 0;
  let totalWallMs = 0;

  for (const ex of evalExamples) {
    const exVerifier = ex.verifier || (ex.expected !== undefined ? { type: "exact", expected: String(ex.expected) } : verifier);
    const res = await runLobeStack(env, coord, {
      lobes: [minted.lobeId],
      prompt: String(ex.prompt).trim(),
      max_tokens: body?.max_tokens ?? 28,
      verify: true,
      verifier: exVerifier,
      best_of: body?.best_of ?? 2,
      repair: true,
    });
    if (res.verified) passed++;
    totalWallMs += res.wallMs || 0;
    samples.push({
      prompt: String(ex.prompt).slice(0, 120),
      output: res.finalText,
      verified: Boolean(res.verified),
      detail: res.verifier?.detail || null,
      wallMs: res.wallMs,
    });
  }

  const total = samples.length;
  const accuracy = total ? +(passed / total).toFixed(4) : null;
  const receiptPayload = {
    lobeId: minted.lobeId,
    sha256: minted.sha256,
    crc32: minted.crc32,
    spine: minted.spine,
    verifier,
    passed,
    total,
    accuracy,
  };
  const receiptSha256 = await sha256Hex(new TextEncoder().encode(JSON.stringify(receiptPayload)));
  const model = `lobe:${minted.lobeId}`;

  return {
    ok: true,
    lobeId: minted.lobeId,
    model,
    bytes: minted.bytes,
    crc32: minted.crc32,
    sha256: minted.sha256,
    spine: minted.spine,
    verifier,
    embedBloodGuard: body?.embedBloodGuard !== false,
    parity: {
      passed,
      total,
      accuracy,
      avgWallMs: total ? Math.round(totalWallMs / total) : 0,
    },
    receiptSha256,
    samples,
    openaiSnippet: {
      endpoint: "POST https://lobe.customer0.dev/v1/chat/completions",
      body: {
        model,
        messages: [{ role: "user", content: evalExamples[0]?.prompt || "Your prompt here" }],
      },
    },
  };
}

export async function seedBuiltinCartridges(env, coord) {
  const listed = await listLobes(env);
  const existing = new Set((listed.lobes || []).map((l) => l.id));
  const minted = [];
  for (const spec of BUILTIN_CARTRIDGES) {
    if (existing.has(spec.id)) continue;
    const res = await mintLobeValidated(coord, {
      name: spec.id,
      task: spec.task,
      systemPrompt: spec.systemPrompt,
      verifier: spec.verifier,
      embedBloodGuard: true,
    });
    minted.push({ id: res.lobeId, bytes: res.bytes, crc32: res.crc32 });
  }
  return { ok: true, seeded: minted.length, minted, totalBuiltins: BUILTIN_CARTRIDGES.length };
}

export const ALLOWED_CORS_ORIGINS = new Set([
  "https://lobe.customer0.dev",
  "https://catalog.customer0.dev",
  "http://localhost:8787",
  "http://127.0.0.1:8787",
]);

export function buildCorsHeaders(request) {
  const origin = request.headers.get("origin");
  const base = {
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, mcp-session-id, mcp-protocol-version",
    "x-content-type-options": "nosniff",
    "vary": "Origin",
  };
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    base["access-control-allow-origin"] = origin;
  }
  return base;
}

export async function handleFetch(request, env, { getCoord, getPager = null }) {
  const getJit = arguments[2]?.getJit;
  const url = new URL(request.url);
  const colo = request.cf?.colo || "EDGE";
  const cors = buildCorsHeaders(request);

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  // Static SEO / PWA / A11y / Agent assets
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
    return new Response(SKILL_MD, {
      headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=300", ...cors },
    });
  }
  if (url.pathname === "/llms.txt") {
    return new Response(LLMS_TXT, {
      headers: { "content-type": "text/plain; charset=utf-8", ...cors },
    });
  }

  // Landing UI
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
          skill: "https://lobe.customer0.dev/SKILL.md",
          mcp: "https://lobe.customer0.dev/mcp",
          cosm: "GET /api/cosm",
          list: "GET /v1/lobe/list",
          inspect: "GET /v1/lobe/inspect?id=<id>",
          download: "GET /v1/lobe/download?id=<id>",
          mint: "POST /v1/lobe/mint",
          run: "POST /v1/lobe/run",
          eval: "POST /v1/lobe/eval",
          distill: "POST /v1/lobe/distill",
          catalog: "GET /v1/lobe/catalog",
          spines: "GET /v1/lobe/spines",
          economics: "GET /v1/lobe/economics",
          pagerStatus: "GET /v1/pager/status",
          pagerWarm: "POST /v1/pager/warm",
          seed: "POST /v1/lobe/seed",
          chatCompletions: "POST /v1/chat/completions",
          models: "GET /v1/models",
          validateRagged: "POST /v1/lobe/validate-ragged",
          warm: "POST /v1/warm",
          benchCritic: "POST /v1/bench/critic",
        },
      },
      { headers: cors }
    );
  }

  // MCP Server
  if (url.pathname === "/mcp") {
    return handleMcpRequest(request, {
      list: () => listLobes(env),
      inspect: (args) => inspectLobe(env, args?.id),
      mint: (args) => mintLobeValidated(getCoord(env), args),
      run: (args) => runLobeStack(env, getCoord(env), args),
      evaluate: (args) => evalLobeSuite(env, getCoord(env), args),
      distill: (args) => distillLobe(env, getCoord(env), args),
      readSkill: () => SKILL_MD,
      readLlms: () => LLMS_TXT,
    });
  }

  // HTTP API
  try {
    if (url.pathname === "/api/cosm") {
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      }
      const emit = url.searchParams.get("format") === "osc" ? emitLobeOsc9999 : emitLobeCosm;
      return new Response(emit(await getCoord(env).status()), {
        headers: { ...cors, "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }
    if (url.pathname === "/v1/lobe/list") {
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      }
      return Response.json(await listLobes(env), { headers: cors });
    }
    if (url.pathname === "/v1/lobe/inspect") {
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      }
      return Response.json(await inspectLobe(env, url.searchParams.get("id")), { headers: cors });
    }
    if (url.pathname === "/v1/lobe/download") {
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      }
      return await downloadLobe(env, url.searchParams.get("id"), cors);
    }
    if (url.pathname === "/v1/warm") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      return Response.json(await getCoord(env).wakeAll(), { headers: cors });
    }
    if (url.pathname === "/v1/bench/critic") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      const body = await parseJsonBody(request, { optional: true });
      const iterations = Math.max(100, Math.min(100000, Number(body.iterations) || 10000));
      return Response.json(await getCoord(env).benchCritic(iterations), { headers: cors });
    }
    if (url.pathname === "/v1/lobe/mint") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      const body = await parseJsonBody(request);
      return Response.json(await mintLobeValidated(getCoord(env), body), { headers: cors });
    }
    if (url.pathname === "/v1/lobe/run") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      const body = await parseJsonBody(request);
      return Response.json(await runLobeStack(env, getCoord(env), body), { headers: cors });
    }
    if (url.pathname === "/v1/lobe/validate-ragged") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      const body = await parseJsonBody(request);
      const r2Offset = Number(body?.r2Offset ?? body?.r2_offset ?? 0);
      const rowBytes = Number(body?.rowBytes ?? body?.row_bytes ?? 0);
      const numRows = Number(body?.numRows ?? body?.num_rows ?? 0);
      const maxShardBytes = Number(body?.maxShardBytes ?? body?.max_shard_bytes ?? 0);
      if (!Number.isFinite(r2Offset) || r2Offset < 0 || !Number.isFinite(maxShardBytes) || maxShardBytes < 0) {
        throw new HttpError(400, "r2Offset and maxShardBytes must be non-negative numbers");
      }
      const guard = await getDefaultBloodGuard();
      const res = guard.validateRagged(Math.floor(r2Offset), Math.floor(rowBytes), Math.floor(numRows), Math.floor(maxShardBytes));
      return Response.json(
        {
          ok: res.ok,
          code: res.code,
          detail: res.detail,
          engine: BLOOD_GUARD_ENGINE,
          imports: 0,
          wasmBytes: guard.bytes,
        },
        { status: res.ok ? 200 : 422, headers: cors },
      );
    }

    if (url.pathname === "/v1/models") {
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      }
      return Response.json(await listOpenAiModels(env), { headers: cors });
    }
    if (url.pathname === "/v1/chat/completions") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      const body = await parseJsonBody(request);
      return Response.json(await chatCompletions(env, getCoord(env), body, getPager), { headers: cors });
    }
    if (url.pathname === "/v1/pager/status") {
      if (!getPager || !env.LOBE_PAGER) return Response.json({ ok: false, error: "LOBE_PAGER binding not configured" }, { status: 501, headers: cors });
      const mk = url.searchParams.get("spine") === "lfm2-700m" ? "lfm2-700m" : "lfm2-1.2b";
      return Response.json(await getPager(env, mk).status(mk), { headers: cors });
    }
    if (url.pathname === "/v1/pager/warm") {
      if (request.method !== "POST") return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      if (!getPager || !env.LOBE_PAGER) return Response.json({ ok: false, error: "LOBE_PAGER binding not configured" }, { status: 501, headers: cors });
      const body = await request.json().catch(() => ({}));
      const mk = body.spine === "lfm2-700m" ? "lfm2-700m" : "lfm2-1.2b";
      const pager = getPager(env, mk);
      if (Number.isInteger(body.layerIdx)) {
        return Response.json(await pager.ingestLayer(body.layerIdx, { force: !!body.force, modelKey: mk }), { headers: cors });
      }
      const st = await pager.status(mk);
      if (st.ready && !body.force) return Response.json({ ok: true, alreadyReady: true, status: st }, { headers: cors });
      const batch = Math.max(1, Math.min(Number(body.maxLayers) || 2, 6));
      const ingested = [];
      for (const m of st.missing.slice(0, batch)) {
        ingested.push(await pager.ingestLayer(m.idx, { force: !!body.force, modelKey: mk }));
      }
      return Response.json({ ok: true, ingested, status: await pager.status(mk) }, { headers: cors });
    }
    if (url.pathname === "/v1/lobe/train-tier0") {
      if (request.method !== "POST") return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      const body = await request.json().catch(() => ({}));
      const t0 = performance.now();
      const cart = trainTier0Cartridge(body);
      if (env.SHARDS) {
        await env.SHARDS.put("lobe/tier0/" + cart.slug + ".json", JSON.stringify(cart));
      }
      return Response.json({
        ok: true,
        slug: cart.slug,
        labels: cart.labels,
        bytes: cart.bytes,
        trainCount: cart.trainCount,
        trainAccuracyPct: cart.trainAccuracyPct,
        ms: Math.round(performance.now() - t0),
        endpoint: "POST /v1/chat/completions { model: \"lobe:" + cart.slug + "\", cascade: \"tier0-ai\" }",
      }, { headers: cors });
    }
    if (url.pathname === "/v1/jit/completions") {
      if (request.method !== "POST") return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      if (!getJit) return Response.json({ ok: false, error: "LOBE_JIT binding unavailable" }, { status: 503, headers: cors });
      const body = await request.json().catch(() => ({}));
      const rawModel = String(body?.model || "jit:prompt-guard");
      const route = body?.route || rawModel.replace(/^jit:/, "") || "prompt-guard";
      const msgs = Array.isArray(body?.messages) ? body.messages : [];
      const lastUser = [...msgs].reverse().find((m) => m.role === "user")?.content || body?.prompt || "";
      const out = await getJit(env, route).complete({
        route,
        prompt: String(lastUser),
        labels: body?.labels,
        rubric: body?.rubric,
        compileAt: body?.compileAt,
        tau: typeof body?.tau === "number" ? body.tau : undefined,
        forceDeopt: !!body?.forceDeopt,
      });
      return Response.json({
        id: "chatcmpl-jit-" + Date.now().toString(36),
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: "jit:" + route,
        choices: [{ index: 0, message: { role: "assistant", content: out.verdict }, finish_reason: "stop" }],
        usage: { prompt_tokens: 0, completion_tokens: 1, total_tokens: 1 },
        jit: out,
      }, { headers: cors });
    }
    if (url.pathname === "/v1/jit/reset") {
      if (request.method !== "POST") return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      if (!getJit) return Response.json({ ok: false, error: "LOBE_JIT binding unavailable" }, { status: 503, headers: cors });
      const body = await request.json().catch(() => ({}));
      const route = String(body?.route || "prompt-guard");
      return Response.json(await getJit(env, route).reset({ route, labels: body?.labels, rubric: body?.rubric, compileAt: body?.compileAt, tau: body?.tau }), { headers: cors });
    }
    if (url.pathname === "/v1/jit/status") {
      if (!getJit) return Response.json({ ok: false, error: "LOBE_JIT binding unavailable" }, { status: 503, headers: cors });
      const route = url.searchParams.get("route") || "prompt-guard";
      return Response.json(await getJit(env, route).status(route), { headers: cors });
    }
    if (url.pathname === "/v1/jit/export") {
      if (!getJit) return Response.json({ ok: false, error: "LOBE_JIT binding unavailable" }, { status: 503, headers: cors });
      const route = url.searchParams.get("route") || "prompt-guard";
      const out = await getJit(env, route).exportCrystal(route);
      return Response.json(out, {
        status: out.ok ? 200 : 404,
        headers: { ...cors, ...(out.ok ? { "content-disposition": 'attachment; filename="' + route + '.lobe.json"' } : {}) },
      });
    }
    if (url.pathname === "/v1/bitnet/status" && request.method === "GET") {
      return Response.json(await statusBitNetSpine(env), { headers: cors });
    }
    if (url.pathname === "/v1/bitnet/warm" && request.method === "POST") {
      const authErr = checkBitNetAuth(request, env);
      if (authErr) return Response.json({ ok: false, error: authErr.error }, { status: authErr.status, headers: cors });
      return Response.json(await warmBitNetSpine(env), { headers: cors });
    }
    if ((url.pathname === "/v1/bitnet/generate" || url.pathname === "/v1/bitnet/warm") && request.method === "GET") {
      return Response.json({
        ok: true,
        endpoint: url.pathname,
        method: "POST",
        model: "microsoft/bitnet-b1.58-2B-4T",
        topology: "7 Durable Objects (5 TL1 Trunk DOs @ 2048-ctx INT8 KV + 2 INT4 SIMD Head DOs)",
        status_url: "https://lobe.customer0.dev/v1/bitnet/status",
        ui_url: "https://lobe.customer0.dev/",
        example: { curl: "curl -sS -X POST https://lobe.customer0.dev/v1/bitnet/generate -H 'authorization: Bearer <BITNET_API_TOKEN>' -H 'content-type: application/json' -d '{\"prompt\":\"What is the capital of France? Answer in one short sentence.\",\"maxTokens\":16,\"speculate\":true,\"specK\":4}'" },
      }, { headers: cors });
    }
    if (url.pathname === "/v1/bitnet/generate" && request.method === "POST") {
      const authErr = checkBitNetAuth(request, env);
      if (authErr) return Response.json({ ok: false, error: authErr.error }, { status: authErr.status, headers: cors });
      const body = await request.json().catch(() => ({}));
      try {
        return Response.json(await generateBitNetSpine(env, {
          prompt: body.prompt,
          maxTokens: body.maxTokens !== undefined ? body.maxTokens : body.max_tokens,
          rawPrompt: Boolean(body.rawPrompt),
          speculate: Boolean(body.speculate),
          specK: Math.min(8, Math.max(2, Number(body.specK || 4))),
        }), { headers: cors });
      } catch (e) {
        if (e instanceof RangeError) {
          return Response.json({ ok: false, error: e.message }, { status: 400, headers: cors });
        }
        if (e instanceof BitNetBusyError) {
          return Response.json(
            { ok: false, error: e.message, retry_after_s: e.retryAfterSec },
            { status: 429, headers: { ...cors, "retry-after": String(e.retryAfterSec) } }
          );
        }
        if (e instanceof BitNetLeaseError) {
          return Response.json({ ok: false, error: e.message }, { status: 409, headers: cors });
        }
        return Response.json({ ok: false, error: String(e?.message || e) }, { status: 500, headers: cors });
      }
    }
    if (url.pathname === "/lobe-guard.mjs") {
      return new Response(LOBE_GUARD_MJS, {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300", ...cors },
      });
    }
    if (url.pathname === "/middleware.js") {
      return new Response(WORKER_MIDDLEWARE_JS, {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "public, max-age=300", ...cors },
      });
    }
    if (url.pathname === "/v1/lobe/tier0/list") {
      return Response.json({ ok: true, builtIn: listBuiltinTier0() }, { headers: cors });
    }
    if (url.pathname === "/v1/lobe/economics") {
      if (request.method !== "GET") return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      return Response.json({ ok: true, ...M1_ECONOMICS_LEADERBOARD }, { headers: cors });
    }
    if (url.pathname === "/v1/lobe/spines") {
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      }
      return Response.json({ ok: true, count: SPINE_REGISTRY.length, spines: SPINE_REGISTRY }, { headers: cors });
    }
    if (url.pathname === "/v1/lobe/catalog") {
      if (request.method !== "GET") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "GET, OPTIONS" } });
      }
      return Response.json({ ok: true, count: BUILTIN_CARTRIDGES.length, cartridges: BUILTIN_CARTRIDGES }, { headers: cors });
    }
    if (url.pathname === "/v1/lobe/seed") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      return Response.json(await seedBuiltinCartridges(env, getCoord(env)), { headers: cors });
    }
    if (url.pathname === "/v1/lobe/distill") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      const body = await parseJsonBody(request);
      return Response.json(await distillLobe(env, getCoord(env), body), { headers: cors });
    }

    if (url.pathname === "/v1/lobe/eval") {
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "Method not allowed" }, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
      }
      const body = await parseJsonBody(request, { optional: true });
      return Response.json(await evalLobeSuite(env, getCoord(env), body), { headers: cors });
    }
    return Response.json({ ok: false, error: "Not found" }, { status: 404, headers: cors });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return Response.json({ ok: false, error: e?.message || String(e) }, { status, headers: cors });
  }
}
