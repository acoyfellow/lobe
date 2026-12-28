// Deterministic verifier + cross-model consensus & entropy confidence judge.

const STOP = new Set([
  "the","a","an","is","are","was","were","be","been","to","of","in","on","at","for",
  "with","by","as","it","this","that","and","or","but","not","from","into","its",
]);

const TIER_PRIOR = {
  "gemma-3-270m": 2,
  "lfm2-1.2b": 5,
  "bitnet-2b4t": 7,
  "nemotron-30b-a3b": 10,
};

function tokenizeWords(text) {
  const words = (text || "").toLowerCase().match(/[a-z0-9]+/g) || [];
  return new Set(words.filter(w => w.length > 1 && !STOP.has(w)));
}

function jaccard(a, b) {
  if (!a.size && !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  const union = a.size + b.size - inter;
  return union ? inter / union : 0;
}

function hasRepetitionLoop(text) {
  if (!text || text.length < 40) return false;
  const toks = text.toLowerCase().split(/\s+/);
  if (toks.length < 12) return false;
  const counts = new Map();
  for (let i = 0; i <= toks.length - 3; i++) {
    const tri = `${toks[i]} ${toks[i + 1]} ${toks[i + 2]}`;
    const c = (counts.get(tri) || 0) + 1;
    if (c >= 4) return true;
    counts.set(tri, c);
  }
  return false;
}

function extractFinalNumber(text) {
  if (!text) return null;
  const boxed = text.match(/\\boxed\{([^}]+)\}/);
  if (boxed) {
    const m = boxed[1].replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    if (m) return m[0];
  }
  const nums = text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/g);
  return nums && nums.length ? nums[nums.length - 1] : null;
}

function extractJson(text) {
  if (!text) return null;
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fence ? fence[1].trim() : text.trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

function extractRegexLiteral(text) {
  if (!text) return null;
  // Look for fenced code block, inline backticks, or /pattern/
  const fence = text.match(/```(?:regex|js|javascript|re)?\s*([\s\S]*?)```/i);
  let cand = fence ? fence[1].trim() : null;
  if (!cand) {
    const tick = text.match(/`([^`\n]+)`/);
    if (tick) cand = tick[1].trim();
  }
  if (!cand) {
    const slash = text.match(/\/([^\n/]+)\/([gimsuy]*)/);
    if (slash) return { pattern: slash[1], flags: slash[2] };
    cand = text.trim().split("\n")[0].trim();
  }
  const slashWrap = cand.match(/^\/(.+)\/([gimsuy]*)$/);
  if (slashWrap) return { pattern: slashWrap[1], flags: slashWrap[2] };
  return { pattern: cand, flags: "" };
}


function validateJsonSchemaValue(val, schema, path = "$") {
  if (!schema || typeof schema !== "object") return null;
  if (schema.enum && Array.isArray(schema.enum)) {
    if (!schema.enum.some((e) => e === val)) {
      return `${path} must be one of ${JSON.stringify(schema.enum)}`;
    }
  }
  if (schema.type) {
    const t = schema.type;
    const ok =
      (t === "object" && val !== null && typeof val === "object" && !Array.isArray(val)) ||
      (t === "array" && Array.isArray(val)) ||
      (t === "string" && typeof val === "string") ||
      (t === "number" && typeof val === "number" && Number.isFinite(val)) ||
      (t === "integer" && typeof val === "number" && Number.isInteger(val)) ||
      (t === "boolean" && typeof val === "boolean") ||
      (t === "null" && val === null);
    if (!ok) return `${path} expected type ${t}`;
  }
  if (typeof val === "string" && schema.pattern) {
    try {
      if (!new RegExp(schema.pattern).test(val)) return `${path} failed pattern /${schema.pattern}/`;
    } catch {}
  }
  if (val && typeof val === "object" && !Array.isArray(val)) {
    if (Array.isArray(schema.required)) {
      for (const req of schema.required) {
        if (!(req in val)) return `${path} missing required key "${req}"`;
      }
    }
    if (schema.properties && typeof schema.properties === "object") {
      for (const [k, propSchema] of Object.entries(schema.properties)) {
        if (k in val) {
          const err = validateJsonSchemaValue(val[k], propSchema, `${path}.${k}`);
          if (err) return err;
        }
      }
      if (schema.additionalProperties === false) {
        for (const k of Object.keys(val)) {
          if (!(k in schema.properties)) return `${path} unexpected key "${k}"`;
        }
      }
    }
  }
  if (Array.isArray(val) && schema.items) {
    for (let i = 0; i < val.length; i++) {
      const err = validateJsonSchemaValue(val[i], schema.items, `${path}[${i}]`);
      if (err) return err;
    }
  }
  return null;
}

export function runDeterministicCheck(text, verifier) {
  if (!verifier || !verifier.type) {
    return { applied: false, passed: null, detail: "no deterministic verifier specified" };
  }
  const t = (text || "").trim();
  if (!t) return { applied: true, passed: false, detail: "empty output" };

  if (verifier.type === "regex") {
    const re = new RegExp(verifier.pattern, verifier.flags || "i");
    const ok = re.test(t);
    return { applied: true, passed: ok, detail: ok ? `matched /${verifier.pattern}/` : `missed /${verifier.pattern}/` };
  }

  if (verifier.type === "exact") {
    const exp = String(verifier.expected).trim().toLowerCase();
    const got = t.toLowerCase();
    const ok = got === exp || got.replace(/[.!?]+$/, "") === exp;
    return { applied: true, passed: ok, detail: ok ? `exact match "${verifier.expected}"` : `expected "${verifier.expected}", got "${t.slice(0, 60)}"` };
  }

  if (verifier.type === "math") {
    const num = extractFinalNumber(t);
    const exp = String(verifier.expected).trim();
    const ok = num !== null && Number(num) === Number(exp);
    return { applied: true, passed: ok, detail: ok ? `extracted ${num} == ${exp}` : `expected ${exp}, extracted ${num}` };
  }

  if (verifier.type === "json") {
    const obj = extractJson(t);
    if (!obj || typeof obj !== "object") return { applied: true, passed: false, detail: "invalid JSON" };
    for (const k of (verifier.requiredKeys || [])) {
      if (!(k in obj)) return { applied: true, passed: false, detail: `missing key "${k}"` };
    }
    if (verifier.expected) {
      for (const [k, v] of Object.entries(verifier.expected)) {
        if (String(obj[k]).toLowerCase() !== String(v).toLowerCase()) {
          return { applied: true, passed: false, detail: `key "${k}" expected "${v}", got "${obj[k]}"` };
        }
      }
    }
    return { applied: true, passed: true, detail: "valid JSON matching schema", parsed: obj };
  }

  if (verifier.type === "regex_test") {
    const lit = extractRegexLiteral(t);
    if (!lit || !lit.pattern) return { applied: true, passed: false, detail: "no regex extracted" };
    let re;
    try {
      re = new RegExp(lit.pattern, lit.flags);
    } catch (e) {
      return { applied: true, passed: false, detail: `invalid regex: ${e.message}` };
    }
    const cases = verifier.cases || [];
    let passedCases = 0;
    const failures = [];
    for (const c of cases) {
      const actual = re.test(c.input);
      if (actual === c.match) passedCases++;
      else failures.push(`${c.input} (exp=${c.match}, got=${actual})`);
    }
    const ok = passedCases === cases.length;
    return {
      applied: true,
      passed: ok,
      detail: ok ? `regex /${lit.pattern}/ passed ${passedCases}/${cases.length} cases` : `regex /${lit.pattern}/ passed ${passedCases}/${cases.length}: ${failures.slice(0, 2).join(", ")}`,
      extractedRegex: lit.pattern,
    };
  }

  if (verifier.type === "code") {
    const must = verifier.mustContain || [];
    const missing = must.filter(tok => !t.includes(tok));
    const ok = missing.length === 0 && !hasRepetitionLoop(t);
    return { applied: true, passed: ok, detail: ok ? `contains all ${must.length} required tokens` : (missing.length ? `missing: ${missing.join(", ")}` : "repetition loop detected") };
  }


  if (verifier.type === "json_schema") {
    const obj = extractJson(t);
    if (!obj || typeof obj !== "object") return { applied: true, passed: false, detail: "invalid JSON" };
    const err = validateJsonSchemaValue(obj, verifier.schema || verifier);
    return {
      applied: true,
      passed: !err,
      detail: err ? err : "valid JSON matching schema",
      parsed: obj,
    };
  }

  if (verifier.type === "enum") {
    const values = Array.isArray(verifier.values) ? verifier.values.map((v) => String(v).trim()) : [];
    const cleaned = t.replace(/^[\s"'`]+|[\s"'`.,!?]+$/g, "");
    const match = values.find((v) => v.toLowerCase() === cleaned.toLowerCase());
    return {
      applied: true,
      passed: Boolean(match),
      detail: match ? `matched enum "${match}"` : `expected one of [${values.join(", ")}], got "${cleaned.slice(0, 40)}"`,
      value: match || null,
    };
  }

  if (verifier.type === "sql") {
    const cleaned = t.replace(/^```(?:sql)?\s*/i, "").replace(/```\s*$/i, "").trim();
    const startsSql = /^(SELECT|INSERT|UPDATE|DELETE|CREATE|WITH|PRAGMA|ALTER|DROP)\b/i.test(cleaned);
    let depth = 0;
    let balanced = true;
    for (const ch of cleaned) {
      if (ch === "(") depth++;
      else if (ch === ")") { depth--; if (depth < 0) balanced = false; }
    }
    if (depth !== 0) balanced = false;
    const ok = startsSql && balanced && !hasRepetitionLoop(cleaned);
    return {
      applied: true,
      passed: ok,
      detail: ok ? "valid SQLite statement structure" : (!startsSql ? "must start with SQL keyword" : "unbalanced parentheses"),
    };
  }

  if (verifier.type === "cron") {
    const cleaned = t.replace(/^```[^\n]*\n?|^`|\s*```$|`$/g, "").trim().split("\n")[0].trim();
    const parts = cleaned.split(/\s+/);
    const fieldRe = /^[0-9*,\/-]+$/;
    const ok = parts.length === 5 && parts.every((p) => fieldRe.test(p));
    return {
      applied: true,
      passed: ok,
      detail: ok ? `valid 5-field cron "${cleaned}"` : `expected 5-field cron, got "${cleaned.slice(0, 40)}"`,
    };
  }

  if (verifier.type === "nonempty") {
    const loop = hasRepetitionLoop(t);
    const ok = t.length > 0 && !loop;
    return { applied: true, passed: ok, detail: ok ? "non-empty, hygiene ok" : "repetition loop detected" };
  }

  return { applied: false, passed: null, detail: `unknown verifier type ${verifier.type}` };
}

export function judgeCandidates(candidates, verifierSpec = null) {
  const valid = candidates.filter(c => c.status === "ok" && (c.text || "").trim().length > 0);
  if (!valid.length) {
    return {
      winner: null,
      deterministicUsed: Boolean(verifierSpec && verifierSpec.type),
      scores: [],
      summary: "no valid candidates returned",
    };
  }

  const wordSets = new Map(valid.map(c => [c.model, tokenizeWords(c.text)]));
  const scores = valid.map(c => {
    const det = runDeterministicCheck(c.text, verifierSpec);
    const loop = hasRepetitionLoop(c.text);
    const hygieneOk = !loop && c.text.trim().length > 0;

    // Cross-model consensus agreement (mean pairwise Jaccard with other valid models)
    let agreeSum = 0, agreeN = 0;
    for (const other of valid) {
      if (other.model === c.model) continue;
      agreeSum += jaccard(wordSets.get(c.model), wordSets.get(other.model));
      agreeN++;
    }
    const agreement = agreeN > 0 ? agreeSum / agreeN : 0;

    // Confidence from real entropy (0 nats -> 20 pts, >= 3 nats -> 0 pts)
    const ent = typeof c.meanEntropy === "number" ? c.meanEntropy : 1.5;
    const confidencePts = Math.max(0, Math.min(20, 20 * (1 - ent / 3.0)));

    const detPts = det.applied ? (det.passed ? 100 : -50) : 0;
    const hygienePts = hygieneOk ? 15 : -25;
    const consensusPts = agreement * 30;
    const tierPts = TIER_PRIOR[c.model] ?? 3;

    const totalScore = +(detPts + hygienePts + consensusPts + confidencePts + tierPts).toFixed(2);
    return {
      model: c.model,
      tier: c.tier,
      totalScore,
      deterministic: det,
      hygieneOk,
      agreement: +agreement.toFixed(3),
      meanEntropy: c.meanEntropy ?? null,
      confidencePts: +confidencePts.toFixed(2),
      tierPts,
    };
  });

  scores.sort((a, b) => b.totalScore - a.totalScore);
  const bestScore = scores[0];
  const bestCand = valid.find(c => c.model === bestScore.model);

  const reasons = [];
  if (bestScore.deterministic.applied) {
    reasons.push(bestScore.deterministic.passed ? `verified (${bestScore.deterministic.detail})` : `best fallback (${bestScore.deterministic.detail})`);
  }
  if (valid.length > 1) {
    reasons.push(`consensus=${(bestScore.agreement * 100).toFixed(0)}%`);
  }
  if (bestScore.meanEntropy !== null) {
    reasons.push(`entropy=${bestScore.meanEntropy} nats`);
  }

  return {
    winner: {
      model: bestCand.model,
      tier: bestCand.tier,
      text: bestCand.text,
      score: bestScore.totalScore,
      verified: bestScore.deterministic.applied ? bestScore.deterministic.passed : bestScore.hygieneOk,
      reason: reasons.join("; "),
    },
    deterministicUsed: Boolean(verifierSpec && verifierSpec.type),
    scores,
    summary: `selected ${bestCand.model} (score=${bestScore.totalScore}) out of ${valid.length} valid candidates`,
  };
}

export function normalizeVerifySpec(verify, verifier, prompt = "") {
  if (verifier && typeof verifier === "object" && verifier.type) return verifier;
  if (verify && typeof verify === "object" && verify.type) return verify;
  if (typeof verify === "string" && verify.trim()) {
    const kind = verify.trim().toLowerCase();
    if (kind === "json") return { type: "json" };
    if (kind === "regex") return { type: "regex_test", cases: [] };
    if (kind === "code") return { type: "code", mustContain: [] };
    if (kind === "sql") return { type: "sql" };
    if (kind === "cron") return { type: "cron" };
    if (kind === "nonempty" || kind === "auto") return normalizeVerifySpec(true, null, prompt);
    return { type: kind };
  }
  if (verify === true) {
    const lower = String(prompt || "").toLowerCase();
    if (/\bjson\b/.test(lower)) return { type: "json" };
    if (/\bregex\b|regular expression/.test(lower)) return { type: "regex_test", cases: [] };
    return { type: "nonempty" };
  }
  return null;
}
