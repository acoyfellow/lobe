import { getTokenizer, validatePromptLength } from "./tokenizer.mjs";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/health" && request.method === "GET") {
        return Response.json({ ok: true, service: "lobe-bitnet-tokenizer" });
      }
      if (url.pathname === "/warm" && request.method === "POST") {
        const tok = await getTokenizer(env);
        return Response.json({ ok: true, vocab: tok.vocabSize, bos_id: tok.bosId, eos_id: tok.eosId });
      }
      if (url.pathname === "/encode" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const prompt = body.prompt;
        const rawPrompt = Boolean(body.rawPrompt);
        validatePromptLength(prompt);
        const tok = await getTokenizer(env);
        const formatted = rawPrompt ? prompt : `User: ${prompt}`;
        const encodedBody = rawPrompt ? tok.encodeWithSpecials(formatted) : tok.encode(formatted);
        const ids = [tok.bosId, ...encodedBody, tok.eosId, ...tok.encode("Assistant: ")];
        return Response.json({ ok: true, ids, bos_id: tok.bosId, eos_id: tok.eosId });
      }
      if (url.pathname === "/decode" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const ids = Array.isArray(body.ids) ? body.ids : [];
        const tok = await getTokenizer(env);
        return Response.json({ ok: true, text: tok.decodeIds(ids) });
      }
      return Response.json({ ok: false, error: "Not found" }, { status: 404 });
    } catch (e) {
      const status = e instanceof RangeError ? 400 : 500;
      return Response.json({ ok: false, error: String(e?.message || e) }, { status });
    }
  },
};
