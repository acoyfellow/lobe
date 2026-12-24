// Zero-dependency COSM/2 telemetry for lobe. Every value is a whitelisted id, an enum, or a
// bounded number, so caller text can never reach the wire (or escape the OSC frame) unchecked.
export const MAX_COSM_BYTES = 220;

const SPINE_STATES = ["ready", "busy", "idle", "error"];
const MAX_STACK = 4;
const MAX_STACK_CHARS = 110;

const cartridge = (id) => (typeof id === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(id) ? id : "invalid");
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}~` : s);
const num = (v, digits = 1) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? String(+Math.min(v, 999999).toFixed(digits)) : null;

/**
 * @param {{ stack?: string[], spine?: "ready"|"busy"|"idle"|"error", dosTotal?: number,
 *   tokPerSec?: number, latencyMs?: number, adapterBytes?: number }} [state]
 * @returns {string} ASCII COSM/2 wire, at most MAX_COSM_BYTES bytes
 */
export function emitLobeCosm(state) {
  const s = state || {};
  const stack = (Array.isArray(s.stack) ? s.stack : []).filter((x) => x !== "base").slice(0, MAX_STACK).map(cartridge);
  const spine = SPINE_STATES.includes(s.spine) ? s.spine : "unknown";
  const speed = s.tokPerSec > 0 ? num(s.tokPerSec) : null;
  const latency = num(s.latencyMs, 0);
  const perf = speed === null && latency !== null ? `m Latency ${latency}ms` : `m Tok/s ${speed ?? "-"}`;
  const kib = typeof s.adapterBytes === "number" ? num(s.adapterBytes / 1024) : null;
  return `c[h "Lobe ${stack.length}/${MAX_STACK}";r[m Spine "${num(s.dosTotal ?? 19, 0) ?? "-"} DO ${spine}";${perf};` +
    `m Adapter ${kib === null ? "-" : `"${kib} KiB"`}];t ${clip(stack.join("+") || "base", MAX_STACK_CHARS)}]`;
}

/** The same card framed for cloudterm: ESC ] 9999 ; wire BEL. */
export const emitLobeOsc9999 = (state) => `\x1b]9999;${emitLobeCosm(state)}\x07`;
