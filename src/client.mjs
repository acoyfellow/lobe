// Zero-dependency HTTP client for lobe (works in Workers, Node 18+, Bun, and browsers).

export const DEFAULT_LOBE_URL = "https://lobe.customer0.dev";

export function createLobe(options = {}) {
  const baseUrl = String(
    typeof options === "string" ? options : (options.baseUrl || DEFAULT_LOBE_URL)
  ).replace(/\/+$/, "");
  const fetchImpl = (typeof options === "object" && options.fetch) || globalThis.fetch;

  async function requestJson(path, init = {}) {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(init.headers || {}),
      },
    });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
    }
    if (!res.ok) {
      const err = new Error(data?.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.body = data;
      throw err;
    }
    return data;
  }

  return {
    baseUrl,
    health: () => requestJson("/health"),
    list: () => requestJson("/v1/lobe/list"),
    inspect: (id) => requestJson(`/v1/lobe/inspect?id=${encodeURIComponent(String(id || ""))}`),
    async download(id) {
      const res = await fetchImpl(`${baseUrl}/v1/lobe/download?id=${encodeURIComponent(String(id || ""))}`);
      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${msg || "download failed"}`);
      }
      return new Uint8Array(await res.arrayBuffer());
    },
    mint: (body) => requestJson("/v1/lobe/mint", { method: "POST", body: JSON.stringify(body || {}) }),
    run: (body) => requestJson("/v1/lobe/run", { method: "POST", body: JSON.stringify(body || {}) }),
    eval: (body = {}) => requestJson("/v1/lobe/eval", { method: "POST", body: JSON.stringify(body) }),
    distill: (body) => requestJson("/v1/lobe/distill", { method: "POST", body: JSON.stringify(body || {}) }),
    catalog: () => requestJson("/v1/lobe/catalog"),
    models: () => requestJson("/v1/models"),
    chatCompletions: (body) => requestJson("/v1/chat/completions", { method: "POST", body: JSON.stringify(body || {}) }),
    warm: () => requestJson("/v1/warm", { method: "POST" }),
    benchCritic: (iterations = 10000) =>
      requestJson("/v1/bench/critic", { method: "POST", body: JSON.stringify({ iterations }) }),
  };
}

export const lobe = createLobe();
