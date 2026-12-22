# lobe

**Stackable `.lobe` binary adapter cartridges on one frozen 19-DO Cloudflare Durable Object spine — with a `1.367 µs/tok` Logit-Surprise / JEPA drift critic, CLI, HTTP API, and Streamable HTTP MCP server.**

- **Live Workbench & API:** https://lobe.customer0.dev
- **MCP Endpoint:** `POST https://lobe.customer0.dev/mcp` (`lobe_list`, `lobe_mint`, `lobe_run`, `lobe_eval`)
- **Canonical Spore:** https://spore.customer0.dev/acoyfellow/lobe (`git clone https://spore.customer0.dev/acoyfellow/lobe.git`)
- **GitHub Mirror:** https://github.com/acoyfellow/lobe
- **Binary Specification:** [`SPEC.md`](SPEC.md) · **Companion Labs:** [nemo.customer0.dev](https://nemo.customer0.dev) · [catalog.customer0.dev](https://catalog.customer0.dev) · [customer0.dev](https://customer0.dev)

## Why `lobe`?

Instead of waking 4 separate Durable Object model pools (`1,532 DOs` total in `swarm-prototype`), `lobe` keeps **ONE frozen `LFM2-1.2B` Wasm-SIMD spine warm (`19 DOs`)** and composes 1..N tiny (~33 KiB) `.lobe` v2 binary cartridges from R2 onto the same 2 head DOs (`~13 ms` warm mount).

- **80.6× fewer DOs:** `19 DOs` vs `1,532 DOs` (`-98.8%`)
- **7.88× cheaper 3-prompt E2E:** `$0.00004715` vs `$0.00037132` (3/3 verified)
- **731× under `<1 ms` critic budget:** `1.367 µs/tok` live DO critic overhead; `-2,343 ms` (`-15.5%`) / `-20%` cost early-abort savings
- **Multi-cartridge stacking:** `lobes: ["strict-json", "code-regex"]` composes low-rank hidden-state deltas (`x' = x + Σ (α/r)B(Ax)`), merged sparse head logit biases, normalized 64-dim JEPA centroids, and strictest critic thresholds on the same frozen spine.

## HTTP API & MCP Server

| Endpoint / Tool | Purpose |
|---|---|
| `GET /v1/lobe/list` · `lobe_list` | List all R2 `.lobe` cartridges with size, SHA-256/CRC32, rank, and `spine_hash` |
| `GET /v1/lobe/inspect?id=<id>` | Decode `.lobe` v2 binary header, `spine_hash`, CRC32, and hex preview |
| `POST /v1/lobe/mint` · `lobe_mint` | Synthesize a fresh `.lobe` v2 binary from `{ name?, task, examples? }`, persist to R2, return `{ lobeId, sha256, bytes, spine }` |
| `POST /v1/lobe/run` · `lobe_run` | Mount & stack `lobes: ["strict-json", "code-regex"]` on the 19-DO spine with `1.367 µs/tok` critic trace |
| `POST /v1/lobe/eval` · `lobe_eval` | Run parity + critic drift eval and return a SHA-256 verifiable receipt |

## CLI

```bash
node bin/lobe.mjs list
node bin/lobe.mjs mint --name sql-lite --task "Output only valid SQLite SQL"
node bin/lobe.mjs run --lobes strict-json,code-regex "Return JSON with key zip_regex for US 5-digit ZIP codes"
node bin/lobe.mjs eval --lobes math-json
node bin/lobe.mjs inspect strict-json
```

## Pre-Flight with `weight-xray`

Before minting a `.lobe` cartridge, run `weight-xray health <spine>` to pick low-`effective_rank` layers and spot outlier channels. See [`SKILL.md`](./SKILL.md) (also served at `https://lobe.customer0.dev/SKILL.md`) for agent-ready curl and MCP schemas.
