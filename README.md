# lobe

**Tiny hot-swappable `.lobe` cartridges for models on Cloudflare Durable Objects.**

Keep one base model (`LFM2-1.2B`) warm on 19 Durable Objects and snap ~33 KiB behavior cartridges on in ~13 ms. Stack up to 4 cartridges, mint new ones from a task description, or call them over HTTP, CLI, JS, or MCP.

- **Live:** https://lobe.customer0.dev
- **MCP Endpoint:** `https://lobe.customer0.dev/mcp`
- **Agent Skill:** https://lobe.customer0.dev/SKILL.md
- **Binary Spec:** [`SPEC.md`](./SPEC.md)
- **Spore:** https://spore.customer0.dev/acoyfellow/lobe (`git clone https://spore.customer0.dev/acoyfellow/lobe.git`)
- **GitHub:** https://github.com/acoyfellow/lobe

## Quick Start (JS / Workers / Node / Bun)

```js
import { lobe } from "@acoyfellow/lobe";

const { lobeId } = await lobe.mint({
  name: "strict-json",
  task: "Valid minified JSON only",
});

const res = await lobe.run({
  lobes: ["strict-json", "code-regex"],
  prompt: "Return JSON with key zip_regex for US 5-digit ZIP codes",
});

const check = await lobe.eval({ lobes: ["math-json"] });
```

Point at a custom deployment with `createLobe("https://your-worker.example")`.

## HTTP API

| Method & Route | Description |
|---|---|
| `GET /health` · `/status.json` | Runtime health, colo, spine hash, and endpoint map |
| `GET /api/cosm` | Live COSM/2 status card (≤ 220 B); `?format=osc` wraps it in OSC 9999 for cloudterm |
| `GET /v1/lobe/list` | List all `.lobe` cartridges in R2 with size, SHA-256, CRC32, rank, and task |
| `GET /v1/lobe/inspect?id=<id>` | Decode `.lobe` v2 binary header, `spineHash`, biases, critic config, CRC32, and hex |
| `GET /v1/lobe/download?id=<id>` | Download raw `.lobe` binary (`application/octet-stream`) with SHA-256/CRC32 headers |
| `POST /v1/lobe/mint` | Create a ~33 KiB `.lobe` v2 cartridge from `{ name?, task, examples?, rank?, systemPrompt? }` |
| `POST /v1/lobe/run` | Mount & stack 1–4 cartridges (`{ prompt, lobes, max_tokens?, critic?, escalate_on_abort? }`) |
| `POST /v1/lobe/eval` | Run deterministic eval cases and return a SHA-256 receipt |
| `POST /v1/warm` | Pre-warm all 19 Durable Objects |
| `POST /v1/bench/critic` | Microbenchmark the sub-ms decode-step drift guard |
| `POST /mcp` | Streamable HTTP MCP server |

## MCP Server

Connect any MCP client to `https://lobe.customer0.dev/mcp` (`protocolVersion: 2025-03-26`).

- **Tools:** `lobe_list`, `lobe_inspect`, `lobe_mint`, `lobe_run`, `lobe_eval`
- **Resources:** `lobe://skill` (`SKILL.md`), `lobe://llms` (`llms.txt`)

```bash
curl -s https://lobe.customer0.dev/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## CLI

```bash
node bin/lobe.mjs list
node bin/lobe.mjs inspect strict-json
node bin/lobe.mjs download strict-json -o strict-json.lobe
node bin/lobe.mjs mint --name sql-lite --task "Reply with valid SQLite SQL only"
node bin/lobe.mjs run --lobes strict-json,code-regex --max-tokens 28 "Return JSON with key zip_regex for US 5-digit ZIP codes"
node bin/lobe.mjs eval --lobes math-json
node bin/lobe.mjs health
node bin/lobe.mjs warm
```

Pass `--url <base>` or set `LOBE_URL` to target another deployment; pass `--compact` for single-line JSON.

## Pre-Flight with `weight-xray`

Before minting a cartridge against a base spine, run `weight-xray health <spine>` to check per-layer `effective_rank` and outlier channels. Target low-`effective_rank` layers for compact rank-2 adapters and avoid layers with severe outlier spikes.

## Development

```bash
npm test            # run unit + router + MCP + CLI tests
npm run sync:docs   # sync SKILL.md -> src/skill.mjs and ui -> index.html
npx wrangler deploy # deploy Worker + 19 Durable Objects
```
