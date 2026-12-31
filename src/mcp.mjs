export const MCP_PROTOCOL_VERSION = "2025-03-26";

export const MCP_TOOLS = [
  {
    name: "lobe_list",
    description: "List all available .lobe cartridges in R2 with size, SHA-256, CRC32, rank, task, and spine hash.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "lobe_inspect",
    description: "Inspect a .lobe v2 binary cartridge header, spine_hash, rank, biases, critic thresholds, CRC32, SHA-256, and hex preview.",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: {
          type: "string",
          description: "Cartridge ID to inspect (e.g. 'strict-json', 'code-regex').",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "lobe_mint",
    description: "Create a ~33 KiB .lobe v2 cartridge from a task description and optional examples, save it to R2, and return { lobeId, sha256, bytes, crc32, spine }.",
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: {
        name: { type: "string", description: "Optional lowercase slug for the cartridge (e.g. 'sql-lite')." },
        task: { type: "string", description: "Exact behavior or output contract to compile into the cartridge." },
        examples: {
          type: "array",
          description: "Optional 1–8 example outputs used to derive sparse token biases.",
          items: { type: "string" },
        },
        systemPrompt: { type: "string", description: "Optional explicit concise system directive." },
        rank: { type: "number", minimum: 1, maximum: 8, description: "Low-rank delta rank (1..8, default 2)." },
      },
    },
  },
  {
    name: "lobe_run",
    description: "Mount and stack 1–4 .lobe cartridges onto the warm LFM2-1.2B Durable Object model and run inference with the sub-ms drift guard.",
    inputSchema: {
      type: "object",
      required: ["prompt"],
      properties: {
        prompt: { type: "string", description: "User prompt to run." },
        lobes: {
          type: "array",
          maxItems: 4,
          items: { type: "string" },
          description: "Ordered list of 1–4 cartridge IDs to stack (e.g. ['strict-json', 'code-regex']) or ['base'].",
        },
        lobe: { type: "string", description: "Single cartridge ID shorthand (alternative to lobes[])." },
        max_tokens: { type: "number", minimum: 1, maximum: 96, description: "Max decode tokens (default 24, max 96)." },
        critic: { type: "boolean", description: "Enable early-stop drift guard (default true)." },
        escalate_on_abort: { type: "boolean", description: "Auto-swap to a matching cartridge if base aborts early (default true)." },
        verify: { description: "Enable Worker deterministic verification + Best-of-4 self-healing: true (auto-detect), 'json', 'regex', 'code', or { type, ... }." },
        best_of: { type: "number", minimum: 1, maximum: 4, description: "Max candidate attempts (1..4; defaults to 4 when verify is set)." },
        repair: { type: "boolean", description: "Run 1 targeted error-feedback repair hop if all best_of candidates fail (default true when verify is set)." },
        temperature: { type: "number", minimum: 0, maximum: 1.5, description: "Sampling temperature (0 = greedy, >0 = exact multi-shard Gumbel-max)." },
      },
    },
  },
  {
    name: "lobe_eval",
    description: "Evaluate one or more .lobe cartridges (defaults to the math-arithmetic check or custom cases) and return a SHA-256 receipt.",
    inputSchema: {
      type: "object",
      properties: {
        lobes: {
          type: "array",
          maxItems: 4,
          items: { type: "string" },
          description: "Cartridge stack to evaluate (defaults to ['math-json']).",
        },
        cases: {
          type: "array",
          description: "Optional custom eval cases (up to 5): [{ name, prompt, lobes, max_tokens, verifier }].",
          items: { type: "object" },
        },
      },
    },
  },
  {
    name: "lobe_distill",
    description: "Compile a prompt/task + optional examples and JSON Schema into a verified ~33 KiB .lobe cartridge with bundled Blood-Wasm guard and SHA-256 parity receipt.",
    inputSchema: {
      type: "object",
      required: ["task"],
      properties: {
        name: { type: "string", description: "Optional lowercase slug for the cartridge." },
        task: { type: "string", description: "Behavior or prompt contract to distill." },
        systemPrompt: { type: "string", description: "Optional explicit system directive." },
        jsonSchema: { type: "object", description: "Optional JSON Schema verifier bundled into the cartridge." },
        examples: { type: "array", description: "Optional [{ prompt, expected? }] traces to verify parity." },
      },
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: "lobe://skill",
    name: "SKILL.md",
    description: "Agent-first guide and hard rules for using lobe.",
    mimeType: "text/markdown",
  },
  {
    uri: "lobe://llms",
    name: "llms.txt",
    description: "Concise service, endpoint, and MCP overview for lobe.customer0.dev.",
    mimeType: "text/plain",
  },
];

function jsonRpcOk(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcErr(id, code, message) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

async function handleSingleRpc(msg, handlers) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return jsonRpcErr(msg?.id ?? null, -32600, "Invalid Request");
  }

  const { id, method, params = {} } = msg;

  // Notifications have no id and expect no response body
  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "ping") {
    return jsonRpcOk(id, {});
  }

  if (method === "initialize") {
    return jsonRpcOk(id, {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {
        tools: { listChanged: false },
        resources: { listChanged: false },
      },
      serverInfo: { name: "lobe", version: "2.0.0" },
    });
  }

  if (method === "tools/list") {
    return jsonRpcOk(id, { tools: MCP_TOOLS });
  }

  if (method === "resources/list") {
    return jsonRpcOk(id, { resources: MCP_RESOURCES });
  }

  if (method === "resources/read") {
    const uri = String(params?.uri || "");
    if (uri === "lobe://skill" && typeof handlers.readSkill === "function") {
      return jsonRpcOk(id, {
        contents: [{ uri, mimeType: "text/markdown", text: handlers.readSkill() }],
      });
    }
    if (uri === "lobe://llms" && typeof handlers.readLlms === "function") {
      return jsonRpcOk(id, {
        contents: [{ uri, mimeType: "text/plain", text: handlers.readLlms() }],
      });
    }
    return jsonRpcErr(id, -32602, `Unknown resource: ${uri}`);
  }

  if (method === "tools/call") {
    const toolName = String(params?.name || "");
    const args = params?.arguments || {};
    try {
      let result;
      if (toolName === "lobe_list") result = await handlers.list(args);
      else if (toolName === "lobe_inspect") result = await handlers.inspect(args);
      else if (toolName === "lobe_mint") result = await handlers.mint(args);
      else if (toolName === "lobe_run") result = await handlers.run(args);
      else if (toolName === "lobe_eval") result = await handlers.evaluate(args);
      else {
        return jsonRpcErr(id, -32601, `Unknown tool: ${toolName}`);
      }
      return jsonRpcOk(id, {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      });
    } catch (e) {
      return jsonRpcOk(id, {
        isError: true,
        content: [{ type: "text", text: `Error: ${e?.message || String(e)}` }],
      });
    }
  }

  return jsonRpcErr(id, -32601, `Method not found: ${method}`);
}

const MCP_ALLOWED_ORIGINS = new Set([
  "https://lobe.customer0.dev",
  "https://catalog.customer0.dev",
  "http://localhost:8787",
  "http://127.0.0.1:8787",
]);

export async function handleMcpRequest(request, handlers) {
  const origin = request.headers.get("origin");
  const headers = {
    ...(origin && MCP_ALLOWED_ORIGINS.has(origin) ? { "access-control-allow-origin": origin } : {}),
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization, mcp-session-id, mcp-protocol-version",
    "mcp-protocol-version": MCP_PROTOCOL_VERSION,
    "vary": "Origin",
  };

  if (request.method === "GET") {
    return Response.json(
      {
        server: "lobe-mcp",
        version: "2.0.0",
        protocolVersion: MCP_PROTOCOL_VERSION,
        endpoint: "https://lobe.customer0.dev/mcp",
        tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
        resources: MCP_RESOURCES.map((r) => ({ uri: r.uri, name: r.name, mimeType: r.mimeType })),
      },
      { headers }
    );
  }

  if (request.method !== "POST") {
    return Response.json(jsonRpcErr(null, -32600, "Method not allowed"), {
      status: 405,
      headers: { ...headers, allow: "GET, POST, OPTIONS" },
    });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json(jsonRpcErr(null, -32700, "Parse error"), { status: 400, headers });
  }

  if (Array.isArray(body)) {
    if (!body.length) {
      return Response.json(jsonRpcErr(null, -32600, "Invalid Request"), { status: 400, headers });
    }
    const out = [];
    for (const item of body) {
      const res = await handleSingleRpc(item, handlers);
      if (res !== null) out.push(res);
    }
    if (!out.length) return new Response(null, { status: 204, headers });
    return Response.json(out, { headers });
  }

  const res = await handleSingleRpc(body, handlers);
  if (res === null) return new Response(null, { status: 204, headers });
  return Response.json(res, { headers });
}
