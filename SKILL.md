# lobe — Agent Skill

Hot-swap ~33 KiB `.lobe` behavior cartridges onto one warm Cloudflare Durable Object model (`LFM2-1.2B`) in ~13 ms.

Base URL: `https://lobe.customer0.dev`
MCP Endpoint (Streamable HTTP): `https://lobe.customer0.dev/mcp`

## Hard Rules (Read First)

1. Always pass `Content-Type: application/json` on `POST` requests.
2. Always call `GET /v1/lobe/list` (or MCP `lobe_list`) before minting — reuse an existing cartridge if one fits.
3. Stack multiple behaviors by passing an array: `"lobes": ["strict-json", "code-regex"]`.
4. Never pass more than 4 cartridges in `lobes` (API returns HTTP 400).
5. Keep `max_tokens` between `8` and `64` for fast, low-cost runs (hard cap `96`).

## 1. List & Inspect Cartridges

```bash
curl -s https://lobe.customer0.dev/v1/lobe/list
curl -s "https://lobe.customer0.dev/v1/lobe/inspect?id=strict-json"
curl -sL "https://lobe.customer0.dev/v1/lobe/download?id=strict-json" -o strict-json.lobe
```

`list` returns `{ "ok": true, "lobes": [{ "id", "bytes", "rank", "sha256", "crc32", "task", "spineHash" }] }`.

## 2. Mint a Cartridge

```bash
curl -s https://lobe.customer0.dev/v1/lobe/mint \
  -H 'content-type: application/json' \
  -d '{"name":"sql-lite","task":"Reply with valid SQLite SQL only, no prose."}'
```

Schema:
- `name` (optional string, lowercase slug): cartridge ID
- `task` (required string): exact output contract
- `examples` (optional string[]): 1–8 example outputs
- `rank` (optional integer `1..8`, default `2`)
- `systemPrompt` (optional string): explicit concise directive

## 3. Stack & Run

```bash
curl -s https://lobe.customer0.dev/v1/lobe/run \
  -H 'content-type: application/json' \
  -d '{"lobes":["strict-json","code-regex"],"prompt":"Return JSON with key zip_regex for US 5-digit ZIP codes","max_tokens":28,"critic":true}'
```

Schema:
- `lobes` (required string[]): 1–4 cartridge IDs (or `["base"]`)
- `prompt` (required string): user prompt
- `max_tokens` (optional number, default `24`): `1..96` (prefer `8..64`)
- `critic` (optional boolean, default `true`): early-stop drift guard
- `escalate_on_abort` (optional boolean, default `true`): auto-swap if `base` aborts early

## 4. Eval a Cartridge

```bash
curl -s https://lobe.customer0.dev/v1/lobe/eval \
  -H 'content-type: application/json' \
  -d '{"lobes":["math-json"]}'
```

Returns `{ "ok": true, "passed": 1, "total": 1, "receiptSha256": "..." }`.

## 5. Call via MCP (`POST /mcp`)

Tools: `lobe_list`, `lobe_inspect`, `lobe_mint`, `lobe_run`, `lobe_eval`.
Resources: `lobe://skill`, `lobe://llms`.

```bash
curl -s https://lobe.customer0.dev/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"lobe_list","arguments":{}}}'
```

## Pre-Flight with `weight-xray`

Before minting a new `.lobe` cartridge against a base spine, run `weight-xray health <spine>` to inspect per-layer `effective_rank` and outlier channels. Target low-`effective_rank` layers for compact rank-2 adapters and avoid layers with severe outlier spikes.
