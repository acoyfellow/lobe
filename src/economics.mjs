// M1 Audited Economics Leaderboard (Astra 6.3 + Opus 5.6 adversarial review deliverable).
// All costs computed transparently from Cloudflare public list prices (before free allowances):
// - Workers: $0.30 / 1M requests + $0.02 / 1M CPU-ms
// - Durable Objects: $0.15 / 1M requests + $12.50 / 1M GB-s (128 MiB = 0.125 GB per DO)
// - DO SQLite: $0.001 / 1M rows read
// - Workers AI GPU baseline: ~$8.00 / 1M short classification calls (Llama-3.2-1B / 3.1-8B-Fast)

export const CF_LIST_RATES = {
  workersReqPer1M: 0.30,
  workersCpuMsPer1M: 0.02,
  doReqPer1M: 0.15,
  doGbSecPer1M: 12.50,
  doMemGb: 0.125,
  doSqliteRowReadPer1M: 0.001,
  workersAiShortClassPer1M: 8.00,
};

function costPer1M({ dos = 0, wallSec = 0, cpuMs = 0.5, sqliteRows = 0, workersAiFrac = 0 }) {
  const wReq = CF_LIST_RATES.workersReqPer1M;
  const wCpu = (cpuMs * CF_LIST_RATES.workersCpuMsPer1M);
  const doReq = dos * CF_LIST_RATES.doReqPer1M;
  const doDur = dos * CF_LIST_RATES.doMemGb * wallSec * CF_LIST_RATES.doGbSecPer1M;
  const sqRead = sqliteRows * CF_LIST_RATES.doSqliteRowReadPer1M;
  const wAi = workersAiFrac * CF_LIST_RATES.workersAiShortClassPer1M;
  return +(wReq + wCpu + doReq + doDur + sqRead + wAi).toFixed(2);
}

export const M1_ECONOMICS_LEADERBOARD = {
  id: "lobe-m1-economics",
  date: "2026-12-29",
  benchmark: "ShellGuard-100 (blind fresh40, N=40 held-out)",
  rates: CF_LIST_RATES,
  honest_disclosure: "19-DO K-DO and 1-DO LobePagerDO on 1.2B dense weights currently COST MORE than Workers AI GPUs ($26-$97/1M vs $8/1M). Cost victory comes from the 1.0 KiB blind-trained Tier-0 .lobe cartridge settling 55% of traffic in <0.2 ms (0 DOs, 0 SQLite rows) + escalating only uncertain 45% to Workers AI GPU ($3.78/1M, 2.1x cheaper than GPU-only, higher blind accuracy).",
  rows: [
    {
      tier: "Tier-0 .lobe ONLY (1.0 KiB Int8 linear, blind)",
      blind: true,
      dos: 0,
      sqliteRowsPerReq: 0,
      p50Ms: 0.2,
      fresh40Pct: 70.0,
      usdPer1MReq: costPer1M({ dos: 0, wallSec: 0, cpuMs: 0.5 }),
      verdict: "25x cheaper than GPU",
    },
    {
      tier: "Tier-0 .lobe (55%) + Workers AI GPU Escalation (45%)",
      blind: true,
      dos: 0,
      sqliteRowsPerReq: 0,
      p50Ms: 0.3,
      fresh40Pct: 82.5,
      usdPer1MReq: costPer1M({ dos: 0, wallSec: 0, cpuMs: 0.5, workersAiFrac: 0.45 }),
      verdict: "WINNER (cost): 2.1x cheaper than GPU + 10 ms e2e p50",
    },
    {
      tier: "Tier-0 .lobe (22.5%) + Workers AI GPU (77.5%, tau=1.5)",
      blind: true,
      dos: 0,
      sqliteRowsPerReq: 0,
      p50Ms: 134,
      fresh40Pct: 92.5,
      usdPer1MReq: costPer1M({ dos: 0, wallSec: 0, cpuMs: 0.5, workersAiFrac: 0.775 }),
      verdict: "WINNER (accuracy): 92.5% blind (1 FP), 19% cheaper than GPU",
    },
    {
      tier: "Workers AI GPU Baseline (Llama-3.2-1B / 3.1-8B-Fast)",
      blind: true,
      dos: 0,
      sqliteRowsPerReq: 0,
      p50Ms: 220,
      fresh40Pct: 80.0,
      usdPer1MReq: 8.00,
      verdict: "Serverless GPU bar to beat",
    },
    {
      tier: "1-DO LobePagerDO (LFM2-1.2B SQLite stream, 589.8 MiB/req)",
      blind: true,
      dos: 1,
      sqliteRowsPerReq: 9437,
      p50Ms: 14500,
      fresh40Pct: 75.0,
      usdPer1MReq: costPer1M({ dos: 1, wallSec: 14.5, sqliteRows: 9437 }),
      verdict: "LOSES on cost ($9.44/1M SQLite reads + $22.66/1M DO dur)",
    },
    {
      tier: "19-DO K-DO Pipeline (LFM2-1.2B warm, Loop #2A)",
      blind: true,
      dos: 19,
      sqliteRowsPerReq: 0,
      p50Ms: 3183,
      fresh40Pct: 75.0,
      usdPer1MReq: costPer1M({ dos: 19, wallSec: 3.183 }),
      verdict: "LOSES on cost ($94.60/1M DO duration)",
    },
  ].map((r) => ({
    ...r,
    usdPer1MCorrect: +(r.usdPer1MReq / (r.fresh40Pct / 100)).toFixed(2),
  })),
};
