// Pluggable multi-spine registry for lobe, driven by catalog.customer0.dev/api/dissect plans.
// Supports both K-DO pipelines (multi-token dense generation) and 1-DO sqlite_layer_stream
// (single-DO SQLite layer streaming for 1-token classifiers & small specialized models).

export const SPINE_REGISTRY = [
  {
    id: "lfm2-700m-1do-pager",
    hfRepo: "LiquidAI/LFM2-700M-GGUF",
    paramsM: 700,
    arch: "hybrid_shortconv_gqa",
    strategy: "sqlite_layer_stream",
    durableObjects: 1,
    scratchpadMib: 16,
    status: "live",
    notes: "Loop #3: 1-DO ctx.storage.sql 444.6 MiB Q4_K_M/Q6_K (36% smaller than 1.2B, reuses lfm2.wasm 1:1).",
  },
  {
    id: "lfm2-1.2b-1do-pager",
    hfRepo: "LiquidAI/LFM2-1.2B",
    paramsM: 1170,
    arch: "hybrid_shortconv_gqa",
    strategy: "sqlite_layer_stream",
    durableObjects: 1,
    scratchpadMib: 16,
    status: "live",
    notes: "Loop #2B: 1-DO ctx.storage.sql 64 KiB FNV-1a streaming + 16 MiB Wasm pad + 2-row enum head (19x fewer DOs, bit-for-bit parity).",
  },
  {
    id: "lfm2-1.2b",
    hfRepo: "LiquidAI/LFM2-1.2B",
    paramsM: 1170,
    arch: "hybrid_shortconv_gqa",
    strategy: "k_do_pipeline",
    durableObjects: 19,
    scratchpadMib: null,
    status: "live",
    notes: "Wavefront-pipelined prefill (C=4 across 16 trunk DOs) + token-level enum logit masking.",
  },
  {
    id: "qwen3-0.6b",
    hfRepo: "Qwen/Qwen3-0.6B",
    paramsM: 596,
    arch: "gqa_transformer",
    strategy: "sqlite_layer_stream",
    durableObjects: 1,
    scratchpadMib: 8.4,
    estSqliteReadMs: 1937.6,
    status: "nominated_loop2b",
    notes: "Catalog #1 accuracy pick — cross-arch GQA partner for LFM2-1.2B (breaks 87.5% blind ceiling).",
  },
  {
    id: "gemma-3-270m-it",
    hfRepo: "unsloth/gemma-3-270m-it",
    paramsM: 268,
    arch: "gemma3_gqa",
    strategy: "sqlite_layer_stream",
    durableObjects: 1,
    scratchpadMib: 3.0,
    estSqliteReadMs: 871.5,
    rmsnormFp32Required: true,
    status: "nominated_loop2b",
    notes: "Catalog #1 speed pick (65 ms/tok in workerd). Keep RMSNorm FP32 for L15 1+w gamma spike (1193x).",
  },
  {
    id: "lfm2-350m",
    hfRepo: "LiquidAI/LFM2-350M",
    paramsM: 354,
    arch: "hybrid_shortconv_gqa",
    strategy: "sqlite_layer_stream",
    durableObjects: 1,
    scratchpadMib: 9.8,
    estSqliteReadMs: 1152.7,
    status: "nominated_loop2b",
    notes: "Drop-in kernel reuse of spine_lfm2.mjs in a single DO via lobe-pager.",
  },
];

export function getSpineSpec(id) {
  return SPINE_REGISTRY.find((s) => s.id === String(id || "").trim()) || null;
}

export function selectSpineForTask({ maxTokens = 24, preferredSpine = null } = {}) {
  if (preferredSpine) {
    const found = getSpineSpec(preferredSpine);
    if (found && found.status === "live") return found;
  }
  const live = SPINE_REGISTRY.filter((s) => s.status === "live");
  if (maxTokens <= 1) {
    const oneDo = live.find((s) => s.durableObjects === 1);
    if (oneDo) return oneDo;
  }
  return live[0] || SPINE_REGISTRY[0];
}
