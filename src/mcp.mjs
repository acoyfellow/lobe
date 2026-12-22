export const MCP_TOOLS = [
  {
    name: "lobe_list",
    description: "List all available .lobe binary cartridges stored in R2 (both built-in and minted) with size, SHA-256/CRC32, rank, and spine hash.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "lobe_mint",
    description: "Synthesize a fresh .lobe v2 binary adapter cartridge from a task description and optional examples, persist to R2, and return { lobeId, sha256, bytes, spine }.",
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: {
        name: { type: "string", description: "Optional slug name for the cartridge (e.g. 'strict-json', 'sql-lite')." },
        task: { type: "string", description: "Domain rule or task description to compile into the .lobe cartridge." },
        examples: {
          type: "array",
          description: "Optional output examples used to derive sparse head logit biases.",
          items: { type: "string" },
        },
        systemPrompt: { type: "string", description: "Optional explicit concise system directive." },
        rank: { type: "number", description: "Low-rank hidden-state delta rank (1..8, default 2)." },
      },
    },
  },
  {
    name: "lobe_run",
    description: "Mount and stack 1..N .lobe cartridges onto the frozen 19-DO LFM2-1.2B spine and run real Wasm-SIMD inference with the 1.3 us/tok Logit-Surprise / JEPA critic trace and early-abort guard.",
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: { type: "string", description: "User prompt to run on the frozen 19-DO spine." },
        lobes: {
          type: "array",
          items: { type: "string" },
          description: "Ordered list of .lobe cartridge IDs to stack (e.g. ['strict-json', 'code-regex']).",
        },
        lobe: { type: "string", description: "Single .lobe ID shorthand (alternative to lobes[])." },
        max_tokens: { type: "number", description: "Max decode tokens (default 24, max 96)." },
        critic: { type: "boolean", description: "Enable <1 ms Logit-Surprise / JEPA critic (default true)." },
        escalate_on_abort: { type: "boolean", description: "Auto-escalate if critic aborts early (default true)." },
      },
    },
  },
  {
    name: "lobe_eval",
    description: "Run deterministic parity + critic drift evaluation across one or more .lobe cartridges on the frozen 19-DO spine and return a SHA-256 verifiable receipt.",
    inputSchema: {
      type: "object",
      properties: {
        lobes: {
          type: "array",
          items: { type: "string" },
          description: "Cartridge stack to evaluate (defaults to verified 3-case suite).",
        },
        cases: {
          type: "array",
          description: "Optional custom eval cases: [{ name, prompt, lobes, verifier }].",
          items: { type: "object" },
        },
      },
    },
  },
];

function jsonRpcOk(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcErr(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

export async function handleMcpRequest(request, handlers) {
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, mcp-session-id",
  };

  if (request.method === "GET") {
    return Response.json(
      {
        server: "lobe-mcp",
        version: "2.0.0",
        protocolVersion: "2025-03-26",
        endpoint: "https://lobe.customer0.dev/mcp",
        tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      },
      { headers: cors }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json(jsonRpcErr(null, -32700, "Parse error"), { status: 400, headers: cors });
  }

  const { id, method, params = {} } = body || {};

  if (method === "notifications/initialized") {
    return new Response(null, { status: 204, headers: cors });
  }

  if (method === "ping") {
    return Response.json(jsonRpcOk(id, {}), { headers: cors });
  }

  if (method === "initialize") {
    return Response.json(
      jsonRpcOk(id, {
        protocolVersion: "2025-03-26",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "lobe", version: "2.0.0" },
      }),
      { headers: cors }
    );
  }

  if (method === "tools/list") {
    return Response.json(jsonRpcOk(id, { tools: MCP_TOOLS }), { headers: cors });
  }

  if (method === "tools/call") {
    const toolName = String(params.name || "");
    const args = params.arguments || {};
    try {
      let result;
      if (toolName === "lobe_list") result = await handlers.list(args);
      else if (toolName === "lobe_mint") result = await handlers.mint(args);
      else if (toolName === "lobe_run") result = await handlers.run(args);
      else if (toolName === "lobe_eval") result = await handlers.evaluate(args);
      else {
        return Response.json(jsonRpcErr(id, -32601, `Unknown tool: ${toolName}`), { headers: cors });
      }
      return Response.json(
        jsonRpcOk(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
        }),
        { headers: cors }
      );
    } catch (e) {
      return Response.json(
        jsonRpcOk(id, {
          isError: true,
          content: [{ type: "text", text: `Error: ${e?.message || String(e)}` }],
        }),
        { headers: cors }
      );
    }
  }

  return Response.json(jsonRpcErr(id, -32601, `Method not found: ${method}`), { headers: cors });
}
