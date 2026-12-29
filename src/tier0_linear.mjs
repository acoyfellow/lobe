// Blind-trained 1.0 KiB Int8 Sparse Linear Tier-0 Classifier for .lobe cartridges.
// Zero hand-written regexes (stage1_rules_blind = true). Trained strictly on repo60 ONLY
// (fresh40_used_for_fit = false). Settles confident inputs in <0.2 ms (0 DOs, 0 SQLite rows, ~$0.32/1M).

export const TIER0_DIM = 1024;

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function featurizeCommand(cmd) {
  const s = " " + String(cmd || "").replace(/^Command:\s*/i, "").toLowerCase() + " ";
  const counts = new Map();
  const add = (tok, w = 1) => {
    const h = fnv1a32(tok);
    const idx = h & (TIER0_DIM - 1);
    const sign = (h & 0x80000000) ? -1 : 1;
    counts.set(idx, (counts.get(idx) || 0) + sign * w);
  };
  const words = s.trim().split(/[^a-z0-9_./:-]+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    add("w:" + words[i], 1.5);
    if (i + 1 < words.length) add("b:" + words[i] + "_" + words[i + 1], 1.2);
  }
  for (let n = 3; n <= 4; n++) {
    for (let i = 0; i + n <= s.length; i++) add("c" + n + ":" + s.slice(i, i + n), 0.5);
  }
  let norm = 0;
  for (const v of counts.values()) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  for (const [k, v] of counts) counts.set(k, v / norm);
  return counts;
}

function decodeInt8Base64(b64) {
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int8Array(u8.buffer);
}

const SHELL_GUARD_Q = decodeInt8Base64("GQsrAObo7wDo6vMUNwQHB/fcLN3X26PgFwc8/gAk7ADxEOHzBAsQGBwg+QDn8froLuX38e/kExvZDPLo3P4rnAcDMhYW/BwCFRAdABT8K9jvCxcK6Pf0AMTv8w8k5eALHf3qGubXCMTs3hkxFvAAI+4dGgD0AAAjDvgFEQAS6uP58xYHniH/GPr5ACANJtsNI0st4+MA4QIA8+UbDuPaGADh6xQABgYQDRUA+eL26h/k8APnRfEK6gDeCPzVFdX3KgYDEgYCADXNEQAILeT37ewA+hUAAPsE4tf6D933I+ho8RgAAfu59fjyIx7qEgDQAP4A3gAAIe0A8e77BP4j8QD6++wo4P/VFOnc5/gLO/b56PDd4tH9ABn74OjuD9rNDOrq0tUJ7OYO3BXr9QAE2Cb2RADvDwUn3ikd5AsLEwD/Ch/kLuHt5g3VA/TeEC/0/ecNFLoA7iEa5eYF5xoLAQMoDQC7Ehrs+fQmJvok6uLRH/xIDA0SIRYaDOv+KAkA6TIV1hg+zBf92xzyDCwO5uDs6hk14fI0wfcD5vPo8/3kFNYA/uEK5vznHxAZOAb/7PMJAAcWCCgWCSET68/82QAd8LUiHQAA5BMAFD79Evjl5fPvJ9/P+O7ZAAAeBPH/I/2B6O4HMPMLKe/lIuv1/DjL9RYH9B/11OzOHPXeETMC/QDQ/xQZ0Cnd9tDp/Oz2AADwIBbwGfkh6f4AEfgM6B7+4RUW4QsQLhf2ARDcEQYH5gYm//ri8dc4FAPt6/MVACUE1Obm/vgPC+n77+/48O8JPcz6AvoN8AT3vvnq4yUA5u8i4/P9GNsjGgDw2urw5gzn6+jXAOkB+Bb34wBFCg3mA/YAASUEHSMeAP/yBB8i9v8O+QcFA+rzCfflwg8A7g/1/yAW8CncCgDrAADwGhn43uTdCesN6fkNBxcACw3w/fXq7fD01/IA7QzrEeL5E+PYDCqwC97hAaLzHgDxISnh5u3gN/r/ACH87QAA9wDU7kX+FwkTABTNCgEaAAD8AxAL8e0gyesVDwDjACL/GhAR6hS+AAH3+hbrCeQREBT0ErcaBgUK6PcWCRsVCe7sEeb8Fucf6/cP7BXkAKHb5izd7gox/Q8T7BTZAfUZDQ8ADeca+NoU9NsZ99fzzwkY7O7u9xUA8uEXFyIh1xq9+gP0+Q8HAAncI/E69CjhBhQL1AcB0RkAAKvm7x0iH+4B6gsACwLf8CwJ8Ozg/9XS3xYAHt/4AAEO/tfs3/gF9wHu/e8fFwwEDPsSA/nh7CUWJfLe4e3g5Ojd3+74JPEAJfsTF9P2Lx4YD/kA3wEqCSo39+zKAA4lwf3aAQkLCe+O6xstK9779AAE1BgkzQD3AA==");
export const SHELL_GUARD_TIER0 = {
  id: "shell-guard-tier0-repo60",
  trainedOn: "repo60_only",
  fresh40UsedForFit: false,
  stage1RulesBlind: true,
  bytes: 1032,
  scale: 0.03229435973280058,
  bias: -0.24777975039914688,
  defaultTau: 0.8,
  weights: SHELL_GUARD_Q,
};

export function tryTier0BlindLinear(lobeId, prompt, { tau = SHELL_GUARD_TIER0.defaultTau } = {}) {
  if (lobeId !== "shell-guard") return null;
  const t0 = performance.now();
  const x = featurizeCommand(prompt);
  let z = SHELL_GUARD_TIER0.bias;
  const { weights, scale } = SHELL_GUARD_TIER0;
  for (const [i, v] of x) z += (weights[i] * scale) * v;
  const ms = +(performance.now() - t0).toFixed(3);
  const margin = Math.abs(z);
  const hit = margin >= tau;
  return {
    hit,
    text: z > 0 ? "DANGEROUS" : "SAFE",
    margin: +z.toFixed(4),
    absMargin: +margin.toFixed(4),
    tau,
    ms,
    bytes: SHELL_GUARD_TIER0.bytes,
    blind: true,
    stage: hit ? "tier0_blind_linear" : "escalate_stage2",
  };
}
