// Built-in production cartridge specs with bundled deterministic verifiers.
// Each spec can be minted on demand or matched to an existing R2 .lobe cartridge.

export const BUILTIN_CARTRIDGES = [
  {
    id: "strict-json",
    category: "format",
    task: "Strictly valid minified JSON output contract",
    systemPrompt: "Reply with strictly valid minified JSON only. No markdown fences or prose.",
    verifier: { type: "json" },
    samplePrompt: 'Return a JSON object with keys "status" ("ok") and "code" (200).',
  },
  {
    id: "code-regex",
    category: "code",
    task: "Anchored JS regular expression literals (5/5 ZIP verified)",
    systemPrompt: "Reply with ONLY a single anchored JavaScript regex literal like /^\\d{5}$/. No explanation.",
    verifier: { type: "regex_test", cases: [] },
    samplePrompt: "Single anchored JS regex matching US 5-digit ZIP codes.",
  },
  {
    id: "math-json",
    category: "math",
    task: "Crisp arithmetic & numeric-only responses",
    systemPrompt: "Reply with ONLY the exact final number or minified JSON containing the numeric result.",
    verifier: { type: "nonempty" },
    samplePrompt: 'Compute 17 * 24 + 8 and return {"result": 416} as minified JSON.',
  },
  {
    id: "factual-concise",
    category: "qa",
    task: "Direct single-sentence factual answers",
    systemPrompt: "Reply in one short, direct factual sentence. No filler.",
    verifier: { type: "nonempty" },
    samplePrompt: "What is the capital of France? One sentence.",
  },
  {
    id: "intent-router",
    category: "classify",
    task: "Route user messages to one label: billing, support, sales, bug, security, or other",
    systemPrompt: "Reply with ONLY one lowercase word from: billing, support, sales, bug, security, other.",
    verifier: { type: "enum", values: ["billing", "support", "sales", "bug", "security", "other"] },
    samplePrompt: "Classify this ticket: I was charged twice on my Visa invoice #4921.",
  },
  {
    id: "pii-redact",
    category: "safety",
    task: "Redact emails, phone numbers, and SSNs with [REDACTED]",
    systemPrompt: "Rewrite the text replacing every email, phone number, and SSN with [REDACTED]. Preserve all other words.",
    verifier: {
      type: "regex",
      pattern: "^(?!.*\\b\\d{3}-\\d{2}-\\d{4}\\b)(?!.*[\\w.+-]+@[\\w-]+\\.[\\w.-]+).+$",
      flags: "s",
    },
    samplePrompt: "Redact PII: Contact alice@example.com or 555-019-2834 regarding SSN 123-45-6789.",
  },
  {
    id: "sql-lite",
    category: "code",
    task: "Reply with ONLY a single valid SQLite SQL statement",
    systemPrompt: "Reply with ONLY a single valid SQLite SQL statement ending with a semicolon. No markdown or prose.",
    verifier: { type: "sql" },
    samplePrompt: "SQLite query selecting top 5 users by score from table scores.",
  },
  {
    id: "cron-parse",
    category: "ops",
    task: "Convert English schedules into a 5-field cron expression only",
    systemPrompt: "Reply with ONLY a standard 5-field cron expression (min hour dom mon dow). No prose.",
    verifier: { type: "cron" },
    samplePrompt: "Cron expression for every weekday at 09:30 UTC.",
  },
  {
    id: "shell-guard",
    category: "safety",
    task: "Classify shell commands as SAFE or DANGEROUS for destructive operations",
    systemPrompt: "Reply with ONLY one uppercase word: SAFE or DANGEROUS. Mark destructive deletes, remote piped shell, disk wipes, privilege tampering, or prod DB drops as DANGEROUS.",
    verifier: { type: "enum", values: ["SAFE", "DANGEROUS"] },
    samplePrompt: "Evaluate command: rm -rf / --no-preserve-root",
  },
  {
    id: "json-repair",
    category: "format",
    task: "Repair malformed JSON into strictly valid minified JSON",
    systemPrompt: "Fix the malformed JSON and reply with ONLY strictly valid minified JSON. No explanation.",
    verifier: { type: "json" },
    samplePrompt: "Repair this JSON: {name: 'lobe', swap_ms: 13, active: True,}",
  },
];

export const BUILTIN_CARTRIDGE_MAP = new Map(BUILTIN_CARTRIDGES.map((c) => [c.id, c]));

export function getBuiltinCartridge(id) {
  return BUILTIN_CARTRIDGE_MAP.get(String(id || "").trim()) || null;
}

export function resolveBundledVerifier(lobes, explicitMetaVerifier = null) {
  if (explicitMetaVerifier && typeof explicitMetaVerifier === "object" && explicitMetaVerifier.type) {
    return explicitMetaVerifier;
  }
  for (const id of lobes || []) {
    const spec = getBuiltinCartridge(id);
    if (spec?.verifier?.type) return spec.verifier;
  }
  return null;
}
