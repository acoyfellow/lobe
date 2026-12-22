# `.lobe` Binary Cartridge Specification (v2)

A `.lobe` file is a compact (~33 KiB), self-describing, CRC32-verified binary adapter cartridge designed to mount and stack onto a frozen Cloudflare Durable Object inference spine (such as 19-DO `LFM2-1.2B`) without waking separate model pools.

## Design Goals

- **Zero-copy friendly & tiny (~33 KiB):** Streams from R2 in milliseconds (`~13 ms` warm in-DO stack mount; `~197 ms` cold R2 fetch).
- **Spine-bound (`spine_hash`):** Carries an 8-byte truncated SHA-256 of the frozen base spine manifest (`LFM2-1.2B` = `4c464d3231326230`) so incompatible cartridges fail fast.
- **Composable / Stackable:** Multiple `.lobe` cartridges (`["strict-json", "code-regex"]`) compose cleanly on the same frozen spine:
  - Hidden-state low-rank residual deltas add: `x' = x + Σ_i (α_i / r_i) · B_i(A_i x)`
  - Sparse head logit biases merge additively per token ID (clamped to `[-6.0, +6.0]`)
  - 64-dim JEPA latent centroids average and L2-normalize
  - Critic drift thresholds take the strictest envelope (`min(maxEntropy)`, `min(emaEntropy)`, `max(minMargin)`)
  - System directives concatenate without duplicates

## Wire Format (Little-Endian)

| Offset | Size (B) | Field | Description |
|---|---|---|---|
| `0x00` | 4 | `magic` | ASCII `"LOBE"` (`0x4C 0x4F 0x42 0x45`) |
| `0x04` | 2 | `version` | `uint16`: `1` (legacy Soma) or `2` (formal `lobe` with `spine_hash`) |
| `0x06` | 2 | `flags` | `uint16`: bit 0 = has low-rank delta, bit 1 = has sparse biases, bit 2 = has JEPA centroid, bit 3 = stackable |
| `0x08` | 8 | `spine_hash` | (v2 only) 8-byte spine identifier hash |
| `+0` | 4 | `header_json_len` | `uint32` UTF-8 byte length of JSON metadata header |
| `+4` | `header_json_len` | `header_json` | UTF-8 JSON `{ name, spine, spineHash, task, hiddenDim, rank, alpha, nBiases, jepaDim, systemPrompt, critic, createdAt }` |
| `align4` | `rank * hiddenDim * 4` | `lora_A` | `Float32Array` projection matrix `A` (`rank × H`) |
| — | `hiddenDim * rank * 4` | `lora_B` | `Float32Array` projection matrix `B` (`H × rank`) |
| — | `nBiases * 4` | `bias_ids` | `Uint32Array` vocabulary token IDs |
| — | `nBiases * 4` | `bias_vals` | `Float32Array` additive logit biases |
| — | `jepaDim * 4` | `jepa_centroid` | `Float32Array` L2-normalized latent anchor (`64`-dim) |
| `EOF-4` | 4 | `crc32` | `uint32` IEEE 802.3 CRC32 over `[0 .. EOF-4)` |

## Verification & Integrity

1. Decoders MUST verify `magic === "LOBE"`, `version ∈ {1, 2}`, and `crc32` before applying any weights.
2. When `version === 2`, decoders verify `spine_hash` matches the target frozen spine (`LFM2-1.2B`).
3. Minted cartridges return both `crc32` (wire trailer) and full `sha256` (content-addressed receipt).
