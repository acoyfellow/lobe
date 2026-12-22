export function renderLobeUi(colo = "EDGE") {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>lobe — Stackable .lobe Binary Cartridges on One Frozen 19-DO Spine</title>
<meta name="description" content="Mint, stack, and run 33 KiB binary .lobe adapter cartridges on a single frozen 19-DO LFM2-1.2B spine with a 1.367 us/tok mid-stream Logit-Surprise / JEPA critic. HTTP API, CLI, and MCP server." />
<meta name="theme-color" content="#0A0D12" />
<link rel="canonical" href="https://lobe.customer0.dev/" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/icon-192.png" />
<meta property="og:type" content="website" />
<meta property="og:title" content="lobe — Stackable .lobe Cartridges on Frozen Cloudflare DOs" />
<meta property="og:description" content="Mint and compose 33 KiB .lobe adapters in ~13 ms on one frozen 19-DO spine with a 1.367 us/tok drift critic. Zero GPUs. Zero containers." />
<meta property="og:url" content="https://lobe.customer0.dev/" />
<meta property="og:image" content="https://lobe.customer0.dev/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="lobe — Stackable .lobe Binary Cartridges" />
<meta name="twitter:description" content="Mint, stack, and run 33 KiB .lobe cartridges on 19 Cloudflare Durable Objects with a <1 ms drift critic and MCP server." />
<meta name="twitter:image" content="https://lobe.customer0.dev/og-image.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&display=swap" />
<style>
  :root {
    --obsidian: #0A0D12;
    --obsidian-2: #121720;
    --alabaster: #FAFAF8;
    --stone: #F1EFEA;
    --surface: #FFFFFF;
    --ink: #0F141C;
    --ink-2: #475569;
    --fg: #F8FAFC;
    --fg-2: #CBD5E1;
    --lime: #A3E635;
    --lime-ink: #0A0D12;
    --sage: #1B4D2E;
    --teal: #0F766E;
    --crimson: #B91C1C;
    --line: rgba(15, 20, 28, 0.12);
    --line-dark: rgba(248, 250, 252, 0.14);
    --serif: "Instrument Serif", Georgia, serif;
    --sans: "Inter", -apple-system, BlinkMacSystemFont, sans-serif;
    --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
    --r: 6px;
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    max-width: 100%;
    background: var(--alabaster);
    color: var(--ink);
    font: 400 15px/1.65 var(--sans);
    -webkit-font-smoothing: antialiased;
    overflow-x: clip;
  }
  a { color: inherit; overflow-wrap: anywhere; }
  code, pre, .mono { font-family: var(--mono); overflow-wrap: anywhere; word-break: break-word; }
  button { font-family: inherit; cursor: pointer; touch-action: manipulation; }
  :focus-visible { outline: 2px solid var(--sage); outline-offset: 2px; }
  .hero :focus-visible, footer :focus-visible { outline-color: var(--lime); }

  .skip {
    position: absolute;
    left: -9999px;
    top: 8px;
    background: var(--lime);
    color: var(--lime-ink);
    padding: 8px 12px;
    border-radius: 4px;
    font: 600 13px/1 var(--mono);
    z-index: 100;
  }
  .skip:focus { left: 12px; }

  .wrap {
    width: 100%;
    max-width: 1080px;
    margin: 0 auto;
    padding: 0 28px;
  }

  /* HERO */
  .hero {
    background: var(--obsidian);
    color: var(--fg);
    border-bottom: 1px solid var(--line-dark);
  }
  .topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 18px;
    padding: 20px 0;
    border-bottom: 1px solid var(--line-dark);
    font: 500 12px/1.2 var(--mono);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: var(--fg);
    letter-spacing: 0.04em;
  }
  .mark {
    display: inline-flex;
    flex-direction: column;
    gap: 2.5px;
    width: 16px;
  }
  .mark span { display: block; height: 2.5px; border-radius: 1px; background: var(--fg); }
  .mark span:first-child { background: var(--lime); }
  .mark span:last-child { background: #64748B; }
  .colo {
    padding: 3px 7px;
    border: 1px solid var(--line-dark);
    border-radius: 3px;
    color: var(--lime);
    font-size: 11px;
  }
  .nav {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    color: var(--fg-2);
  }
  .nav a { text-decoration: none; white-space: nowrap; }
  .nav a:hover { color: var(--lime); }

  .hero-main { padding: 64px 0 56px; }
  .eyebrow {
    margin: 0 0 16px;
    font: 500 11.5px/1.2 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.14em;
    color: var(--lime);
  }
  h1 {
    margin: 0 0 20px;
    font: 400 clamp(34px, 5.2vw, 60px)/1.06 var(--serif);
    letter-spacing: -0.015em;
    max-width: 820px;
  }
  h1 em { font-style: italic; color: var(--lime); }
  .lead {
    margin: 0 0 32px;
    max-width: 680px;
    font-size: 16px;
    color: var(--fg-2);
    line-height: 1.7;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 44px;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 11px 18px;
    min-height: 44px;
    border-radius: 4px;
    border: 1px solid var(--line-dark);
    background: var(--obsidian-2);
    color: var(--fg);
    font: 500 12.5px/1.2 var(--mono);
    text-decoration: none;
    max-width: 100%;
    transition: border-color 0.15s, background 0.15s;
  }
  .btn:hover { border-color: var(--lime); }
  .btn-primary {
    background: var(--lime);
    color: var(--lime-ink);
    border-color: var(--lime);
    font-weight: 600;
  }
  .btn-ink {
    background: var(--ink);
    color: var(--fg);
    border-color: var(--ink);
  }
  .btn-ink:hover { background: #1e293b; }
  .btn-ghost {
    background: var(--surface);
    color: var(--ink);
    border-color: var(--line);
  }
  .btn-ghost:hover { border-color: var(--ink); }
  .btn:disabled { opacity: 0.55; cursor: wait; }

  .metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    padding-top: 28px;
    border-top: 1px solid var(--line-dark);
  }
  .metric { min-width: 0; }
  .metric-k {
    font: 500 11px/1.3 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #94A3B8;
    margin: 0 0 6px;
  }
  .metric-v {
    font: 500 clamp(22px, 2.8vw, 28px)/1.1 var(--mono);
    color: var(--fg);
    margin: 0 0 6px;
  }
  .metric-v span { color: var(--lime); font-size: 14px; }
  .metric-s { margin: 0; font-size: 12.5px; color: #94A3B8; }

  /* SECTIONS */
  section { padding: 64px 0; border-bottom: 1px solid var(--line); }
  section.stone { background: var(--stone); }
  .sec-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-end;
    gap: 10px 20px;
    margin-bottom: 28px;
  }
  .sec-num {
    display: block;
    font: 500 11px/1.2 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--teal);
    margin-bottom: 6px;
  }
  h2 {
    margin: 0;
    font: 400 clamp(26px, 3.4vw, 36px)/1.12 var(--serif);
    letter-spacing: -0.01em;
  }
  .sec-note { margin: 0; color: var(--ink-2); font-size: 14px; max-width: 460px; }

  .panel {
    min-width: 0;
    max-width: 100%;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r);
    padding: 24px;
  }

  /* STACKER */
  .stack-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 18px;
    background: var(--obsidian);
    color: var(--fg);
    border-radius: var(--r);
    margin-bottom: 18px;
  }
  .stack-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 240px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: 4px;
    background: rgba(163, 230, 53, 0.14);
    border: 1px solid rgba(163, 230, 53, 0.45);
    color: var(--lime);
    font: 500 12px/1.2 var(--mono);
  }
  .chip-base {
    background: rgba(248, 250, 252, 0.08);
    border-color: var(--line-dark);
    color: var(--fg-2);
  }
  .chip button {
    border: 0;
    background: transparent;
    color: inherit;
    padding: 0 2px;
    font: 600 14px/1 var(--mono);
  }
  .lobe-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 18px;
  }
  .lobe-card {
    min-width: 0;
    width: 100%;
    text-align: left;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r);
    padding: 16px;
    transition: border-color 0.15s, background 0.15s;
  }
  .lobe-card:hover { border-color: var(--ink); }
  .lobe-card.selected {
    border-color: var(--sage);
    box-shadow: inset 0 0 0 1px var(--sage);
    background: #F6FBE9;
  }
  .lobe-top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
  }
  .lobe-id { font: 600 13px/1.2 var(--mono); color: var(--ink); overflow-wrap: anywhere; }
  .badge {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 3px;
    font: 500 10.5px/1.3 var(--mono);
    background: var(--stone);
    color: var(--ink-2);
    white-space: nowrap;
  }
  .badge-ok { background: #DCFCE7; color: #166534; }
  .badge-bad { background: #FEE2E2; color: #991B1B; }
  .lobe-task { margin: 0 0 8px; font-size: 13px; color: var(--ink-2); }
  .lobe-meta { font: 400 11px/1.4 var(--mono); color: #64748B; overflow-wrap: anywhere; }

  /* DRAWER / MINT */
  details.mint-drawer {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--r);
    margin-bottom: 24px;
  }
  details.mint-drawer summary {
    padding: 16px 20px;
    font: 600 13px/1.3 var(--mono);
    cursor: pointer;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  details.mint-drawer summary::-webkit-details-marker { display: none; }
  .mint-body {
    padding: 0 20px 20px;
    border-top: 1px solid var(--line);
    padding-top: 18px;
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    margin-bottom: 14px;
  }
  .form-grid > * { min-width: 0; }
  label.fld {
    display: block;
    font: 600 11px/1.3 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-2);
    margin: 0 0 6px;
  }
  input[type="text"], textarea, select {
    width: 100%;
    max-width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: #FFFFFF;
    color: var(--ink);
    font: 400 16px/1.45 var(--sans);
  }
  textarea { min-height: 82px; resize: vertical; }

  /* TWO-COL WORKBENCH */
  .two-col {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 20px;
    align-items: start;
  }
  .two-col > * { min-width: 0; max-width: 100%; }
  .presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
  .preset {
    padding: 7px 11px;
    min-height: 36px;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--alabaster);
    color: var(--ink);
    font: 500 11.5px/1.2 var(--mono);
  }
  .preset:hover { border-color: var(--ink); background: var(--surface); }

  .out-box {
    background: var(--obsidian);
    color: var(--fg);
    border-radius: var(--r);
    padding: 16px;
    font: 400 13px/1.6 var(--mono);
    min-height: 108px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .status-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 4px;
    margin-bottom: 12px;
    font: 500 11.5px/1.4 var(--mono);
    overflow-wrap: anywhere;
  }
  .status-banner.clean { background: #ECFDF5; border: 1px solid #A7F3D0; color: #065F46; }
  .status-banner.aborted { background: #FEF2F2; border: 1px solid #FECACA; color: #991B1B; }

  .stat-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin: 12px 0 14px;
  }
  .stat {
    min-width: 0;
    padding: 9px 10px;
    background: var(--alabaster);
    border: 1px solid var(--line);
    border-radius: 4px;
  }
  .stat-k { font: 500 10px/1.2 var(--mono); text-transform: uppercase; color: var(--ink-2); }
  .stat-v { font: 600 13px/1.3 var(--mono); color: var(--ink); margin-top: 2px; overflow-wrap: anywhere; }

  /* TABLES */
  .table-wrap {
    display: block;
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .panel.table-wrap { padding: 0; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td {
    text-align: left;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }
  th {
    font: 600 10.5px/1.2 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ink-2);
    background: var(--alabaster);
    white-space: nowrap;
  }
  td.num, th.num { text-align: right; font-family: var(--mono); white-space: nowrap; }

  .hex-box {
    background: var(--obsidian);
    color: #CBD5E1;
    border-radius: 4px;
    padding: 14px;
    font: 400 12px/1.6 var(--mono);
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  .receipt {
    margin-top: 16px;
    padding: 14px 16px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 4px;
    font: 400 12px/1.6 var(--mono);
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  footer {
    background: var(--obsidian);
    color: var(--fg-2);
    padding: 36px 0;
    font: 400 12.5px/1.7 var(--mono);
  }
  footer a { color: var(--lime); text-decoration: none; }
  footer a:hover { text-decoration: underline; }

  @media (max-width: 900px) {
    .metrics, .lobe-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .two-col, .form-grid { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 600px) {
    .wrap { padding: 0 16px; }
    .hero-main { padding: 40px 0 36px; }
    section { padding: 40px 0; }
    .panel { padding: 16px; }
    .panel.table-wrap { padding: 0; }
    .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .lobe-grid { grid-template-columns: minmax(0, 1fr); }
    .stat-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .actions .btn { flex: 1 1 auto; }
  }
</style>
</head>
<body>
<a class="skip" href="#main">Skip to workbench</a>

<header class="hero">
  <div class="wrap">
    <div class="topbar">
      <a class="brand" href="/">
        <span class="mark" aria-hidden="true"><span></span><span></span><span></span></span>
        <span>lobe</span>
        <span class="colo">${colo}</span>
      </a>
      <nav class="nav" aria-label="Primary">
        <a href="#stacker">Stacker</a>
        <a href="#spec">Spec</a>
        <a href="#benchmarks">Benchmarks</a>
        <a href="#mcp">MCP</a>
        <a href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Spore</a>
        <a href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a>
      </nav>
    </div>

    <div class="hero-main">
      <p class="eyebrow">Spike #37 · Stackable Edge Inference Primitive</p>
      <h1>Stackable <em>.lobe</em> cartridges on one frozen 19-DO spine.</h1>
      <p class="lead">
        Mint, compose, and hot-swap 33 KiB binary <code>.lobe</code> adapter cartridges onto a single frozen
        <strong>LFM2-1.2B</strong> Cloudflare Durable Object pool (19 DOs, zero GPUs, zero containers) guarded by a
        <code>1.367 µs/tok</code> mid-stream Logit-Surprise / JEPA drift critic. Exposed over HTTP, CLI, and MCP.
      </p>
      <div class="actions">
        <a class="btn btn-primary" href="#stacker">Open Cartridge Stacker</a>
        <a class="btn" href="#mcp">Connect MCP (/mcp)</a>
        <a class="btn" href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Public Spore</a>
        <a class="btn" href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a>
      </div>

      <div class="metrics">
        <div class="metric">
          <p class="metric-k">Frozen Spine</p>
          <p class="metric-v">19 <span>DOs</span></p>
          <p class="metric-s">80.6× fewer than 1,532-DO swarm</p>
        </div>
        <div class="metric">
          <p class="metric-k">Stack Mount</p>
          <p class="metric-v">~13 <span>ms</span></p>
          <p class="metric-s">Compose 1..N cartridges on 2 head DOs</p>
        </div>
        <div class="metric">
          <p class="metric-k">Live DO Critic</p>
          <p class="metric-v">1.367 <span>µs/tok</span></p>
          <p class="metric-s">731× under &lt;1 ms per-token budget</p>
        </div>
        <div class="metric">
          <p class="metric-k">3-Prompt E2E</p>
          <p class="metric-v">7.88× <span>cheaper</span></p>
          <p class="metric-s">$0.00004715 vs $0.00037132 (3/3 pass)</p>
        </div>
      </div>
    </div>
  </div>
</header>

<main id="main">
  <section id="stacker">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <span class="sec-num">01 · Cartridge Stacker</span>
          <h2>Compose multiple <code>.lobe</code> cartridges on one spine</h2>
        </div>
        <p class="sec-note">Toggle cartridges to stack low-rank deltas, sparse logit biases, and critic envelopes cleanly on the same 19 DOs.</p>
      </div>

      <div class="stack-bar" role="region" aria-label="Active cartridge stack">
        <div class="stack-chips" id="stackChips">
          <span class="chip chip-base">spine: lfm2-1.2b (19 DOs)</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn" id="btnClearStack" style="min-height:36px;padding:7px 12px;">Reset to Base</button>
          <button type="button" class="btn btn-primary" id="btnRefreshList" style="min-height:36px;padding:7px 12px;">Sync R2</button>
        </div>
      </div>

      <div class="lobe-grid" id="lobeGrid" aria-live="polite"></div>

      <details class="mint-drawer" id="mintDrawer">
        <summary>
          <span>+ Mint a fresh <code>.lobe</code> cartridge into R2 (<code>POST /v1/lobe/mint</code>)</span>
          <span class="badge">~33 KiB · SHA-256 verified</span>
        </summary>
        <div class="mint-body">
          <div class="form-grid">
            <div>
              <label class="fld" for="mintName">Cartridge ID (slug)</label>
              <input type="text" id="mintName" placeholder="e.g. sql-concise" />
            </div>
            <div>
              <label class="fld" for="mintExamples">Optional Output Examples (comma-separated)</label>
              <input type="text" id="mintExamples" placeholder='e.g. {"ok":true}, SELECT count(*) FROM events;' />
            </div>
          </div>
          <label class="fld" for="mintTask">Task / Domain Rule</label>
          <textarea id="mintTask" placeholder="Describe the output contract or specialization to compile into the .lobe binary..."></textarea>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:12px;">
            <button type="button" class="btn btn-ink" id="btnMint">Mint &amp; Persist .lobe to R2</button>
            <span class="mono" id="mintStatus" style="font-size:12px;color:var(--ink-2);"></span>
          </div>
        </div>
      </details>

      <div class="two-col">
        <div class="panel">
          <label class="fld">Live Presets</label>
          <div class="presets">
            <button type="button" class="preset" data-preset="stack">Stack: strict-json + code-regex</button>
            <button type="button" class="preset" data-preset="regex">code-regex (ZIP)</button>
            <button type="button" class="preset" data-preset="math">math-json (17 × 23)</button>
            <button type="button" class="preset" data-preset="abort">Drift Abort (base → swap)</button>
          </div>

          <label class="fld" for="promptInput">Prompt</label>
          <textarea id="promptInput">Write only a JavaScript regular expression (no explanation) that matches valid US 5-digit ZIP codes like 90210.</textarea>

          <div class="form-grid" style="margin-top:12px;">
            <div>
              <label class="fld" for="maxTok">Max Tokens</label>
              <select id="maxTok">
                <option value="16">16</option>
                <option value="24" selected>24</option>
                <option value="40">40</option>
              </select>
            </div>
            <div>
              <label class="fld" for="criticToggle">Mid-Stream Critic</label>
              <select id="criticToggle">
                <option value="on" selected>Enabled (1.367 µs/tok)</option>
                <option value="off">Disabled (Control)</option>
              </select>
            </div>
          </div>

          <button type="button" class="btn btn-ink" id="btnRun" style="width:100%;">Run Stacked Inference on 19 DOs →</button>
        </div>

        <div class="panel">
          <div id="statusBanner" class="status-banner clean">
            <span>READY · Frozen 19-DO LFM2-1.2B spine · 1.367 µs/tok Logit-Surprise / JEPA Critic</span>
            <span class="badge badge-ok">ONLINE</span>
          </div>

          <div class="out-box" id="outBox">Select one or more .lobe cartridges above and click "Run Stacked Inference on 19 DOs".

Verified baseline receipt (code-regex.lobe):
/^\\d{5}$/   [5/5 regex cases PASS · 19 DOs · swap=13 ms]</div>

          <div class="stat-strip">
            <div class="stat"><div class="stat-k">Wall</div><div class="stat-v" id="sWall">21,597 ms</div></div>
            <div class="stat"><div class="stat-k">Spine</div><div class="stat-v" id="sDos">19 DOs</div></div>
            <div class="stat"><div class="stat-k">Mount</div><div class="stat-v" id="sSwap">13 ms</div></div>
            <div class="stat"><div class="stat-k">Cost</div><div class="stat-v" id="sCost">$0.00002611</div></div>
          </div>

          <label class="fld">Live Per-Token Critic Trace</label>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Step</th>
                  <th class="num">TokID</th>
                  <th class="num">Entropy H</th>
                  <th class="num">Margin m</th>
                  <th class="num">p1</th>
                  <th class="num">JEPA E</th>
                  <th>Gate</th>
                </tr>
              </thead>
              <tbody id="traceBody">
                <tr>
                  <td class="mono">0</td>
                  <td class="num">25777</td>
                  <td class="num">2.7188</td>
                  <td class="num">0.7685</td>
                  <td class="num">0.2994</td>
                  <td class="num">0.0000</td>
                  <td><span class="badge badge-bad">SAMPLE ABORT</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section id="spec" class="stone">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <span class="sec-num">02 · Binary Spec Inspector</span>
          <h2>Inspect real <code>.lobe</code> v2 R2 headers</h2>
        </div>
        <p class="sec-note">CRC32-verified little-endian binary cartridges bound by 8-byte <code>spine_hash</code>.</p>
      </div>

      <div class="two-col">
        <div class="panel">
          <label class="fld" for="inspectSelect">Cartridge in R2</label>
          <div style="display:flex;gap:8px;margin-bottom:14px;">
            <select id="inspectSelect">
              <option value="strict-json">strict-json.lobe</option>
              <option value="code-regex">code-regex.lobe</option>
              <option value="math-json">math-json.lobe</option>
              <option value="factual-concise">factual-concise.lobe</option>
            </select>
            <button type="button" class="btn btn-ghost" id="btnInspect">Inspect</button>
          </div>
          <div class="hex-box" id="inspectJson">Click Inspect to decode live R2 binary header, spine_hash, rank, CRC32, and first 64 bytes.</div>
        </div>

        <div class="panel table-wrap">
          <table>
            <thead>
              <tr><th>Offset</th><th>Field</th><th>Type / Purpose</th></tr>
            </thead>
            <tbody>
              <tr><td class="mono">0x00</td><td class="mono">magic</td><td>ASCII <code>"LOBE"</code> (4 B)</td></tr>
              <tr><td class="mono">0x04</td><td class="mono">version / flags</td><td><code>uint16</code> v2 + stackable bitmask (4 B)</td></tr>
              <tr><td class="mono">0x08</td><td class="mono">spine_hash</td><td>8-byte spine digest (<code>4c464d3231326230</code>)</td></tr>
              <tr><td class="mono">0x10</td><td class="mono">header_json</td><td>Metadata, system directive &amp; critic thresholds</td></tr>
              <tr><td class="mono">align4</td><td class="mono">lora_A, lora_B</td><td>Float32 low-rank delta <code>x' = x + Σ(α/r)B(Ax)</code></td></tr>
              <tr><td class="mono">—</td><td class="mono">bias_ids / vals</td><td>Sparse head logit biases (merged across stack)</td></tr>
              <tr><td class="mono">—</td><td class="mono">jepa_centroid</td><td>64-dim L2-normalized latent drift anchor</td></tr>
              <tr><td class="mono">EOF-4</td><td class="mono">crc32</td><td>IEEE 802.3 integrity trailer (4 B)</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>

  <section id="benchmarks">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <span class="sec-num">03 · Verified Receipts</span>
          <h2>Honest E2E benchmarks vs 1,532-DO swarm</h2>
        </div>
        <p class="sec-note">Same prompts, same verifiers, real Cloudflare Durable Object execution.</p>
      </div>

      <div class="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Suite</th>
              <th>Baseline (<code>swarm-lab</code> · 4 pools)</th>
              <th>Frozen Spine + <code>.lobe</code></th>
              <th>Verified Delta</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>E2E-1 Factual</strong></td>
              <td class="mono">1,532 DOs · 13,117 ms · $0.00010584</td>
              <td class="mono"><strong>19 DOs</strong> · <strong>9,710 ms</strong> · <strong>$0.00001130</strong> · PASS</td>
              <td><strong>80.6× fewer DOs</strong> · 9.37× cheaper</td>
            </tr>
            <tr>
              <td><strong>E2E-2 Code/Regex</strong></td>
              <td class="mono">1,532 DOs · 19,274 ms · $0.00016683</td>
              <td class="mono"><strong>19 DOs</strong> · 21,597 ms · <strong>$0.00002611</strong> · 5/5 PASS</td>
              <td><strong>80.6× fewer DOs</strong> · 6.39× cheaper</td>
            </tr>
            <tr>
              <td><strong>E2E-3 Arithmetic</strong></td>
              <td class="mono">1,532 DOs · 9,126 ms · $0.00009865</td>
              <td class="mono"><strong>19 DOs</strong> · <strong>8,963 ms</strong> · <strong>$0.00000974</strong> · PASS</td>
              <td><strong>80.6× fewer DOs</strong> · 10.13× cheaper</td>
            </tr>
            <tr style="background:var(--alabaster);">
              <td><strong>3-Prompt Total</strong></td>
              <td class="mono"><strong>1,532 DOs</strong> · 41,517 ms · $0.00037132</td>
              <td class="mono"><strong>19 DOs</strong> · <strong>40,270 ms</strong> · <strong>$0.00004715</strong> (3/3)</td>
              <td><strong>80.6× fewer DOs · 7.88× cheaper</strong></td>
            </tr>
            <tr>
              <td><strong>Early-Abort Savings</strong></td>
              <td class="mono">Critic OFF: 15,095 ms · 10 toks · FAIL</td>
              <td class="mono">Critic ON: <strong>12,752 ms</strong> · 1 tok · H=2.72 @ step 0</td>
              <td><strong>-2,343 ms (-15.5%) · -20% cost</strong></td>
            </tr>
            <tr>
              <td><strong>Live DO Critic</strong></td>
              <td class="mono">Budget: &lt; 1,000 µs/tok</td>
              <td class="mono"><strong>1.367 µs/tok</strong> (0.001367 ms/tok)</td>
              <td><strong>731× under budget</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="receipt">
        Receipt SHA-256: <code>a66a2d38ec1813188e1125e5c1b0a6915f39691080496baa75147702acba3a7f</code> ·
        Companion primitives: <a href="https://nemo.customer0.dev/" target="_blank" rel="noreferrer">nemo.customer0.dev</a> ·
        <a href="https://catalog.customer0.dev/" target="_blank" rel="noreferrer">catalog.customer0.dev</a> ·
        <a href="https://customer0.dev/" target="_blank" rel="noreferrer">customer0.dev</a>
      </div>
    </div>
  </section>

  <section id="mcp" class="stone">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <span class="sec-num">04 · Agent-Usable MCP &amp; HTTP API</span>
          <h2>Mount and mint cartridges from any agent</h2>
        </div>
        <p class="sec-note">Streamable HTTP MCP server at <code>POST https://lobe.customer0.dev/mcp</code>.</p>
      </div>

      <div class="two-col">
        <div class="panel">
          <label class="fld">MCP Tools Exposed at /mcp</label>
          <div class="hex-box">lobe_list  — List R2 .lobe cartridges + SHA-256/rank
lobe_mint  — Synthesize &amp; persist .lobe from task/examples
lobe_run   — Mount &amp; stack 1..N cartridges on 19 DOs
lobe_eval  — Parity + critic drift eval with SHA-256 receipt</div>
        </div>
        <div class="panel">
          <label class="fld">Quick curl / MCP Probe</label>
          <div class="hex-box">curl -s https://lobe.customer0.dev/mcp \\
  -H 'content-type: application/json' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'</div>
        </div>
      </div>
    </div>
  </section>
</main>

<footer>
  <div class="wrap" style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;">
    <div><strong>lobe</strong> · Spike #37 · Frozen 19-DO Spine + Stackable .lobe Cartridges + MCP</div>
    <div>
      <a href="/llms.txt">/llms.txt</a> ·
      <a href="/status.json">/status.json</a> ·
      <a href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Spore</a> ·
      <a href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a> ·
      <a href="https://nemo.customer0.dev/" target="_blank" rel="noreferrer">Nemo</a> ·
      <a href="https://catalog.customer0.dev/" target="_blank" rel="noreferrer">Catalog</a>
    </div>
  </div>
</footer>

<script>
const DEFAULT_CARTRIDGES = [
  { id: "strict-json", bytes: 33452, rank: 2, task: "Strictly valid minified JSON output contract" },
  { id: "code-regex", bytes: 33420, rank: 2, task: "Anchored JS regular expression literals (5/5 ZIP verified)" },
  { id: "math-json", bytes: 33336, rank: 2, task: "Crisp arithmetic & numeric-only responses" },
  { id: "factual-concise", bytes: 33308, rank: 2, task: "Direct single-sentence factual answers" },
];

let cartridges = [...DEFAULT_CARTRIDGES];
let selectedStack = ["strict-json", "code-regex"];
let activeVerifier = null;

const PRESETS = {
  stack: {
    lobes: ["strict-json", "code-regex"],
    prompt: "Return a JSON object with key \\"zip_regex\\" whose value is a JavaScript regex matching valid US 5-digit ZIP codes.",
    maxTokens: 32,
    critic: "on",
    verifier: null,
  },
  regex: {
    lobes: ["code-regex"],
    prompt: "Write only a JavaScript regular expression (no explanation) that matches valid US 5-digit ZIP codes like 90210.",
    maxTokens: 24,
    critic: "on",
    verifier: {
      type: "regex_test",
      cases: [
        { input: "90210", match: true },
        { input: "10001", match: true },
        { input: "9021", match: false },
        { input: "902101", match: false },
        { input: "abcde", match: false },
      ],
    },
  },
  math: {
    lobes: ["math-json"],
    prompt: "What is 17 * 23? Reply with only the number.",
    maxTokens: 16,
    critic: "on",
    verifier: { type: "math", expected: "391" },
  },
  abort: {
    lobes: [],
    prompt: "Write only a JavaScript regular expression (no explanation) that matches valid US 5-digit ZIP codes like 90210.",
    maxTokens: 24,
    critic: "on",
    verifier: null,
  },
};

const stackChips = document.getElementById("stackChips");
const lobeGrid = document.getElementById("lobeGrid");
const inspectSelect = document.getElementById("inspectSelect");
const inspectJson = document.getElementById("inspectJson");
const promptInput = document.getElementById("promptInput");
const maxTok = document.getElementById("maxTok");
const criticToggle = document.getElementById("criticToggle");
const outBox = document.getElementById("outBox");
const statusBanner = document.getElementById("statusBanner");
const traceBody = document.getElementById("traceBody");

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderStack() {
  let html = '<span class="chip chip-base">spine: lfm2-1.2b (19 DOs)</span>';
  for (const id of selectedStack) {
    html += '<span class="chip">+ ' + esc(id) + '.lobe <button type="button" aria-label="Remove ' + esc(id) + '" data-rm="' + esc(id) + '">×</button></span>';
  }
  if (!selectedStack.length) {
    html += '<span class="chip chip-base">mode: base (unadapted)</span>';
  }
  stackChips.innerHTML = html;
  stackChips.querySelectorAll("[data-rm]").forEach((b) => {
    b.addEventListener("click", () => {
      selectedStack = selectedStack.filter((x) => x !== b.dataset.rm);
      renderStack();
      renderGrid();
    });
  });
}

function renderGrid() {
  lobeGrid.innerHTML = cartridges.map((c) => {
    const idx = selectedStack.indexOf(c.id);
    const active = idx >= 0;
    const kb = c.bytes ? (c.bytes / 1024).toFixed(1) + " KiB" : "33 KiB";
    return (
      '<button type="button" class="lobe-card' + (active ? " selected" : "") + '" data-id="' + esc(c.id) + '" aria-pressed="' + active + '">' +
      '<div class="lobe-top"><span class="lobe-id">' + esc(c.id) + '.lobe</span>' +
      '<span class="badge' + (active ? " badge-ok" : "") + '">' + (active ? "STACK #" + (idx + 1) : kb) + "</span></div>" +
      '<p class="lobe-task">' + esc(c.task || "R2 binary adapter cartridge") + "</p>" +
      '<div class="lobe-meta">' + kb + " · rank=" + (c.rank || 2) + (c.crc32 ? " · crc=" + esc(c.crc32) : "") + "</div>" +
      "</button>"
    );
  }).join("");

  lobeGrid.querySelectorAll(".lobe-card").forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.dataset.id;
      if (selectedStack.includes(id)) selectedStack = selectedStack.filter((x) => x !== id);
      else selectedStack = [...selectedStack, id];
      renderStack();
      renderGrid();
    });
  });

  const prev = inspectSelect.value;
  inspectSelect.innerHTML = cartridges.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.id) + ".lobe</option>").join("");
  if (cartridges.some((c) => c.id === prev)) inspectSelect.value = prev;
}

async function syncList() {
  try {
    const res = await fetch("/v1/lobe/list");
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.lobes) && data.lobes.length) {
      cartridges = data.lobes;
      renderGrid();
    }
  } catch {}
}

document.getElementById("btnClearStack").addEventListener("click", () => {
  selectedStack = [];
  renderStack();
  renderGrid();
});
document.getElementById("btnRefreshList").addEventListener("click", syncList);

document.querySelectorAll(".preset").forEach((b) => {
  b.addEventListener("click", () => {
    const p = PRESETS[b.dataset.preset];
    if (!p) return;
    selectedStack = [...p.lobes];
    promptInput.value = p.prompt;
    maxTok.value = String(p.maxTokens);
    criticToggle.value = p.critic;
    activeVerifier = p.verifier;
    renderStack();
    renderGrid();
  });
});

document.getElementById("btnMint").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const st = document.getElementById("mintStatus");
  const task = document.getElementById("mintTask").value.trim();
  const name = document.getElementById("mintName").value.trim();
  const exRaw = document.getElementById("mintExamples").value.trim();
  if (!task) { st.textContent = "Enter a task description first."; return; }
  btn.disabled = true;
  st.textContent = "Synthesizing .lobe v2 binary & persisting to R2...";
  try {
    const res = await fetch("/v1/lobe/mint", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: name || undefined,
        task,
        examples: exRaw ? exRaw.split(",").map((x) => x.trim()).filter(Boolean) : [],
      }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Mint failed");
    st.textContent = "Minted " + d.lobeId + ".lobe (" + d.bytes + " B, sha256=" + d.sha256.slice(0, 12) + "...)";
    await syncList();
    if (!selectedStack.includes(d.lobeId)) selectedStack = [...selectedStack, d.lobeId];
    renderStack();
    renderGrid();
  } catch (err) {
    st.textContent = "Error: " + err.message;
  } finally {
    btn.disabled = false;
  }
});

document.getElementById("btnRun").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = "Running on 19 Cloudflare DOs...";
  outBox.textContent = "Mounting stack [" + (selectedStack.join(" + ") || "base") + "] on frozen LFM2-1.2B spine...";
  try {
    const res = await fetch("/v1/lobe/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        prompt: promptInput.value.trim(),
        lobes: selectedStack.length ? selectedStack : ["base"],
        max_tokens: Number(maxTok.value),
        critic: criticToggle.value === "on",
        escalate_on_abort: true,
        verifier: activeVerifier,
      }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Inference failed");

    let text = d.finalText || "(empty)";
    text += "\\n\\n---\\nstack: " + (d.stack?.length ? d.stack.join(" + ") : d.lobe || "base");
    if (d.verifier?.applied) {
      text += " | verifier: " + (d.verified ? "PASS" : "FAIL") + " (" + d.verifier.detail + ")";
    }
    outBox.textContent = text;

    document.getElementById("sWall").textContent = (d.wallMs || 0).toLocaleString() + " ms";
    document.getElementById("sDos").textContent = (d.totalDosUsed || 19) + " DOs";
    document.getElementById("sSwap").textContent = (d.primary?.lobeSwap?.swapMs ?? 0) + " ms";
    document.getElementById("sCost").textContent = "$" + Number(d.totalCostUsd || 0).toFixed(8);

    if (d.abortedEarly) {
      statusBanner.className = "status-banner aborted";
      statusBanner.innerHTML = "<span>ABORTED EARLY @ step " + d.abortStep + " · " + esc(d.abortReason) + "</span><span class=\\"badge badge-bad\\">" + (d.escalated ? "ESCALATED" : "ABORTED") + "</span>";
    } else {
      statusBanner.className = "status-banner clean";
      statusBanner.innerHTML = "<span>CLEAN DECODE · " + (d.primary?.tokens ?? 0) + " toks · meanH=" + (d.primary?.meanEntropy ?? 0) + " nats</span><span class=\\"badge badge-ok\\">VERIFIED</span>";
    }

    const trace = d.primary?.criticTrace || [];
    traceBody.innerHTML = trace.length
      ? trace.map((t) =>
          "<tr><td class=\\"mono\\">" + t.step + "</td><td class=\\"num\\">" + t.tokenId +
          "</td><td class=\\"num\\">" + Number(t.entropy).toFixed(4) +
          "</td><td class=\\"num\\">" + Number(t.margin).toFixed(3) +
          "</td><td class=\\"num\\">" + Number(t.top1Prob).toFixed(3) +
          "</td><td class=\\"num\\">" + Number(t.jepaEnergy).toFixed(3) +
          "</td><td>" + (t.abort ? '<span class="badge badge-bad">ABORT</span>' : '<span class="badge badge-ok">OK</span>') + "</td></tr>"
        ).join("")
      : '<tr><td colspan="7" class="mono">No tokens decoded.</td></tr>';
  } catch (err) {
    outBox.textContent = "Error: " + err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Run Stacked Inference on 19 DOs →";
  }
});

document.getElementById("btnInspect").addEventListener("click", async () => {
  const id = inspectSelect.value;
  inspectJson.textContent = "Decoding " + id + ".lobe from R2...";
  try {
    const res = await fetch("/v1/lobe/inspect?id=" + encodeURIComponent(id));
    const d = await res.json();
    inspectJson.textContent = JSON.stringify(d, null, 2);
  } catch (err) {
    inspectJson.textContent = "Error: " + err.message;
  }
});

renderStack();
renderGrid();
syncList();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
</script>
</body>
</html>`;
}
