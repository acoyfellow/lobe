// Drop-in Cloudflare Worker Guardrail Middleware powered by 1.0 KiB Tier-0 .lobe + Workers AI fallback
// Zero SDKs. Settles 67-88% of traffic in <10 ms ($1.31-$2.91/1M); escalates uncertain requests to Workers AI.
export async function lobeGuard(text, { cartridge = "prompt-guard", endpoint = "https://lobe.customer0.dev", tau = 0.8 } = {}) {
  const res = await fetch(endpoint + "/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: "lobe:" + cartridge,
      messages: [{ role: "user", content: text }],
      cascade: "tier0-ai",
      tau,
    }),
  });
  const data = await res.json();
  const label = data.choices?.[0]?.message?.content || "UNCLEAR";
  return { label, blocked: label === "INJECTION" || label === "PII" || label === "DANGEROUS", gpuUsed: !!data.lobe?.gpuUsed, wallMs: data.lobe?.wallMs ?? 0 };
}

export default {
  async fetch(request) {
    const { prompt } = await request.json();
    const [inj, pii] = await Promise.all([
      lobeGuard(prompt, { cartridge: "prompt-guard" }),
      lobeGuard(prompt, { cartridge: "pii-guard" }),
    ]);
    if (inj.blocked) return Response.json({ blocked: true, reason: "prompt-injection", ...inj }, { status: 403 });
    if (pii.blocked) return Response.json({ blocked: true, reason: "pii-detected", ...pii }, { status: 403 });
    return Response.json({ ok: true, checks: { inj, pii } });
  },
};
