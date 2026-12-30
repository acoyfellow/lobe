// Drop-in Self-Hosted Cloudflare Worker Middleware using lobe-guard (zero external API hops!)
// Download module: curl -O https://lobe.customer0.dev/lobe-guard.mjs
// Docs & live playground: https://catalog.customer0.dev/guard
import { createGuard } from "./lobe-guard.mjs";

export default {
  async fetch(request, env, ctx) {
    if (request.method !== "POST") {
      return new Response("POST JSON { prompt } to test self-hosted lobe-guard", { status: 200 });
    }
    const guard = createGuard({
      ai: env.AI,          // runs 100% on your own Cloudflare Worker + Workers AI binding
      mode: "balanced",    // "fast" | "balanced" | "strict"
    });
    const body = await request.clone().json().catch(() => ({}));
    const prompt = String(body.prompt || body.message || body.messages?.[0]?.content || "");
    const verdict = await guard.check("prompt-guard", prompt);
    if (verdict.blocked) {
      return Response.json(
        { error: "Blocked by lobe-guard", verdict: verdict.verdict, tier: verdict.tier, gpuUsed: verdict.gpuUsed },
        { status: 403, headers: { "x-lobe-tier": verdict.tier, "x-lobe-verdict": verdict.verdict } }
      );
    }
    return Response.json({ ok: true, verdict });
  },
};
