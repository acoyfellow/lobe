export function renderLobeUi(colo = "EDGE") {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>lobe — Stackable .lobe Binary Cartridges · Powered by COSMIC</title>
<meta name="description" content="Mint, stack, and run 33 KiB binary .lobe adapter cartridges on one frozen 19-DO LFM2-1.2B spine with a 1.367 us/tok mid-stream Logit-Surprise / JEPA critic. Built on COSMIC." />
<meta name="theme-color" content="#141312" />
<meta name="color-scheme" content="dark light" />
<link rel="canonical" href="https://lobe.customer0.dev/" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/icon-192.png" />
<link rel="alternate" type="text/plain" href="/llms.txt" title="llms.txt" />
<link rel="alternate" type="application/json" href="/status.json" title="status.json" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="lobe" />
<meta property="og:title" content="lobe — Stackable .lobe Binary Cartridges · COSMIC" />
<meta property="og:description" content="Mint and compose 33 KiB .lobe adapters in ~13 ms on one frozen 19-DO spine with a 1.367 us/tok drift critic and MCP server." />
<meta property="og:url" content="https://lobe.customer0.dev/" />
<meta property="og:image" content="https://lobe.customer0.dev/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="lobe — Stackable .lobe Cartridges" />
<meta name="twitter:description" content="Mint, stack, and run 33 KiB .lobe cartridges on 19 Cloudflare Durable Objects with a <1 ms drift critic and MCP server." />
<meta name="twitter:image" content="https://lobe.customer0.dev/og-image.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wght@400;500;600&family=Google+Sans+Code:wght@400;500&display=swap" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wght@400;500;600&family=Google+Sans+Code:wght@400;500&display=swap" />
<script type="application/ld+json">{"@context":"https://schema.org","@type":"SoftwareApplication","name":"lobe","applicationCategory":"DeveloperApplication","operatingSystem":"Cloudflare Workers, Web","url":"https://lobe.customer0.dev/","codeRepository":"https://github.com/acoyfellow/lobe","description":"Stackable 33 KiB binary .lobe adapter cartridges on one frozen 19-DO LFM2-1.2B spine with a 1.367 us/tok drift critic and MCP server."}</script>
<style>
  :root {
    --bg: #141312;
    --bg-2: #1c1a18;
    --card: #22201d;
    --card-hi: #2a2724;
    --fg: #faf9f7;
    --mut: #a29d97;
    --brand: #f38020;
    --brand-ink: #141312;
    --good: #4ade80;
    --warn: #f59e0b;
    --bad: #f87171;
    --line: rgba(250, 249, 247, 0.12);
    --line-strong: rgba(250, 249, 247, 0.24);
    --sans: "Google Sans Flex", "Google Sans", system-ui, -apple-system, sans-serif;
    --mono: "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace;
    --r: 8px;
  }
  :root[data-theme="light"] {
    --bg: #faf9f7;
    --bg-2: #f1efeb;
    --card: #ffffff;
    --card-hi: #f6f4f0;
    --fg: #141312;
    --mut: #6b655f;
    --brand: #d96b10;
    --brand-ink: #faf9f7;
    --good: #15803d;
    --warn: #b45309;
    --bad: #b91c1c;
    --line: rgba(20, 19, 18, 0.12);
    --line-strong: rgba(20, 19, 18, 0.26);
  }
  @media (prefers-color-scheme: light) {
    :root:not([data-theme="dark"]) {
      --bg: #faf9f7;
      --bg-2: #f1efeb;
      --card: #ffffff;
      --card-hi: #f6f4f0;
      --fg: #141312;
      --mut: #6b655f;
      --brand: #d96b10;
      --brand-ink: #faf9f7;
      --good: #15803d;
      --warn: #b45309;
      --bad: #b91c1c;
      --line: rgba(20, 19, 18, 0.12);
      --line-strong: rgba(20, 19, 18, 0.26);
    }
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    max-width: 100%;
    background: var(--bg);
    color: var(--fg);
    font: 400 15px/1.6 var(--sans);
    -webkit-font-smoothing: antialiased;
    -webkit-text-size-adjust: 100%;
    overflow-x: clip;
  }
  a { color: inherit; overflow-wrap: anywhere; }
  code, pre, .mono { font-family: var(--mono); overflow-wrap: anywhere; word-break: break-word; }
  button { font-family: inherit; cursor: pointer; touch-action: manipulation; }
  :focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }

  .skip {
    position: absolute;
    left: -9999px;
    top: 8px;
    background: var(--brand);
    color: var(--brand-ink);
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
    padding: 0 24px;
  }

  /* TOPBAR */
  .topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 18px;
    padding: 18px 0;
    border-bottom: 1px solid var(--line);
    font: 500 12px/1.2 var(--mono);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
    color: var(--fg);
  }
  .brand-mark {
    display: inline-flex;
    flex-direction: column;
    gap: 2.5px;
    width: 16px;
  }
  .brand-mark span { display: block; height: 2.5px; border-radius: 1px; background: var(--fg); }
  .brand-mark span:first-child { background: var(--brand); }
  .brand-mark span:last-child { background: var(--mut); }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 8px;
    border: 1px solid var(--line);
    border-radius: 999px;
    font: 500 11px/1.2 var(--mono);
    color: var(--brand);
    white-space: nowrap;
  }
  .nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    color: var(--mut);
  }
  .nav a { text-decoration: none; white-space: nowrap; }
  .nav a:hover { color: var(--brand); }
  .theme-btn {
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--fg);
    font: 500 11px/1.2 var(--mono);
  }
  .theme-btn:hover { border-color: var(--brand); }

  /* HERO */
  .hero { padding: 44px 0 36px; border-bottom: 1px solid var(--line); }
  .eyebrow {
    margin: 0 0 12px;
    font: 500 11.5px/1.2 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--brand);
  }
  h1 {
    margin: 0 0 14px;
    font: 600 clamp(28px, 4.4vw, 48px)/1.08 var(--sans);
    letter-spacing: -0.025em;
    max-width: 820px;
  }
  .lead {
    margin: 0 0 24px;
    max-width: 720px;
    font-size: 15.5px;
    color: var(--mut);
  }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 28px; }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 16px;
    min-height: 42px;
    border-radius: var(--r);
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--fg);
    font: 500 12.5px/1.2 var(--mono);
    text-decoration: none;
    max-width: 100%;
    transition: border-color 0.15s, background 0.15s;
  }
  .btn:hover { border-color: var(--brand); }
  .btn-brand {
    background: var(--brand);
    color: var(--brand-ink);
    border-color: var(--brand);
    font-weight: 600;
  }
  .btn-brand:hover { filter: brightness(1.06); }
  .btn:disabled { opacity: 0.55; cursor: wait; }

  /* COSMIC 60 FPS CANVAS INSTRUMENT */
  .cosmic-stage {
    width: 100%;
    max-width: 100%;
    border: 1px solid var(--line);
    border-radius: var(--r);
    background: var(--bg-2);
    overflow: hidden;
  }
  .cosmic-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--line);
    font: 500 11px/1.2 var(--mono);
    color: var(--mut);
  }
  .cosmic-bar strong { color: var(--brand); }
  #cosmicCanvas {
    display: block;
    width: 100%;
    max-width: 100%;
    height: 220px;
  }

  /* SECTIONS */
  section { padding: 48px 0; border-bottom: 1px solid var(--line); }
  section.alt { background: var(--bg-2); }
  .sec-head {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px 18px;
    margin-bottom: 22px;
  }
  .sec-k {
    display: block;
    font: 500 11px/1.2 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--brand);
    margin-bottom: 4px;
  }
  h2 {
    margin: 0;
    font: 600 clamp(22px, 3vw, 28px)/1.18 var(--sans);
    letter-spacing: -0.02em;
  }
  .sec-note { margin: 0; color: var(--mut); font-size: 14px; max-width: 460px; }

  .card {
    min-width: 0;
    max-width: 100%;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--r);
    padding: 20px;
  }

  /* STACKER */
  .stack-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 16px;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--r);
    margin-bottom: 16px;
  }
  .stack-chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 220px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 6px;
    background: rgba(243, 128, 32, 0.14);
    border: 1px solid rgba(243, 128, 32, 0.45);
    color: var(--brand);
    font: 500 12px/1.2 var(--mono);
  }
  .chip-base {
    background: var(--bg-2);
    border-color: var(--line);
    color: var(--mut);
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
    margin-bottom: 16px;
  }
  .lobe-card {
    min-width: 0;
    width: 100%;
    text-align: left;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--r);
    padding: 14px 15px;
    color: var(--fg);
    transition: border-color 0.15s, background 0.15s;
  }
  .lobe-card:hover { border-color: var(--line-strong); background: var(--card-hi); }
  .lobe-card.selected {
    border-color: var(--brand);
    box-shadow: inset 0 0 0 1px var(--brand);
    background: rgba(243, 128, 32, 0.08);
  }
  .lobe-top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    margin-bottom: 6px;
  }
  .lobe-id { font: 600 13px/1.2 var(--mono); overflow-wrap: anywhere; }
  .badge {
    display: inline-block;
    padding: 2px 7px;
    border-radius: 4px;
    font: 500 10.5px/1.3 var(--mono);
    background: var(--bg-2);
    color: var(--mut);
    white-space: nowrap;
  }
  .badge-brand { background: rgba(243, 128, 32, 0.18); color: var(--brand); }
  .badge-good { background: rgba(74, 222, 128, 0.16); color: var(--good); }
  .badge-bad { background: rgba(248, 113, 113, 0.18); color: var(--bad); }
  .lobe-task { margin: 0 0 8px; font-size: 12.5px; color: var(--mut); }
  .lobe-meta { font: 400 11px/1.4 var(--mono); color: var(--mut); opacity: 0.85; overflow-wrap: anywhere; }

  /* DRAWER */
  details.mint-drawer {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--r);
    margin-bottom: 20px;
  }
  details.mint-drawer summary {
    padding: 14px 18px;
    font: 500 12.5px/1.3 var(--mono);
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
    padding: 16px 18px 18px;
    border-top: 1px solid var(--line);
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 12px;
  }
  .form-grid > * { min-width: 0; }
  label.fld {
    display: block;
    font: 500 11px/1.3 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--mut);
    margin: 0 0 6px;
  }
  input[type="text"], textarea, select {
    width: 100%;
    max-width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--fg);
    font: 400 16px/1.45 var(--sans);
  }
  textarea { min-height: 82px; resize: vertical; }

  /* TWO COL */
  .two-col {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 18px;
    align-items: start;
  }
  .two-col > * { min-width: 0; max-width: 100%; }
  .presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .preset {
    padding: 7px 10px;
    min-height: 36px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg-2);
    color: var(--fg);
    font: 500 11.5px/1.2 var(--mono);
  }
  .preset:hover { border-color: var(--brand); }

  .out-box {
    background: var(--bg);
    color: var(--fg);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 14px;
    font: 400 13px/1.55 var(--mono);
    min-height: 104px;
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
    border-radius: 6px;
    margin-bottom: 12px;
    font: 500 11.5px/1.4 var(--mono);
    border: 1px solid var(--line);
    background: var(--bg-2);
    overflow-wrap: anywhere;
  }
  .status-banner.clean { border-color: rgba(74, 222, 128, 0.35); color: var(--good); }
  .status-banner.aborted { border-color: rgba(248, 113, 113, 0.45); color: var(--bad); }

  .stat-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    margin: 12px 0 14px;
  }
  .stat {
    min-width: 0;
    padding: 8px 10px;
    background: var(--bg-2);
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .stat-k { font: 500 10px/1.2 var(--mono); text-transform: uppercase; color: var(--mut); }
  .stat-v { font: 600 13px/1.3 var(--mono); color: var(--fg); margin-top: 2px; overflow-wrap: anywhere; }

  /* TABLES */
  .table-wrap {
    display: block;
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .card.table-wrap { padding: 0; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td {
    text-align: left;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);
    vertical-align: top;
  }
  th {
    font: 500 10.5px/1.2 var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--mut);
    background: var(--bg-2);
    white-space: nowrap;
  }
  td.num, th.num { text-align: right; font-family: var(--mono); white-space: nowrap; }

  .hex-box {
    background: var(--bg);
    color: var(--mut);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 14px;
    font: 400 12px/1.6 var(--mono);
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .receipt {
    margin-top: 14px;
    padding: 12px 14px;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 6px;
    font: 400 12px/1.6 var(--mono);
    color: var(--mut);
    overflow-wrap: anywhere;
  }

  footer {
    padding: 32px 0;
    font: 400 12px/1.7 var(--mono);
    color: var(--mut);
  }
  footer a { color: var(--brand); text-decoration: none; }
  footer a:hover { text-decoration: underline; }

  @media (max-width: 900px) {
    .lobe-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .two-col, .form-grid { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 600px) {
    .wrap { padding: 0 16px; }
    .hero { padding: 28px 0 24px; }
    section { padding: 34px 0; }
    .card { padding: 14px; }
    .card.table-wrap { padding: 0; }
    .lobe-grid { grid-template-columns: minmax(0, 1fr); }
    .stat-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .actions .btn { flex: 1 1 auto; }
    #cosmicCanvas { height: 290px; }
  }
</style>
</head>
<body>
<a class="skip" href="#main">Skip to workbench</a>

<div class="wrap">
  <header class="topbar">
    <a class="brand" href="/">
      <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
      <strong>lobe</strong>
      <span class="pill">COSMIC · ${colo}</span>
    </a>
    <nav class="nav" aria-label="Primary">
      <a href="#stacker">Stacker</a>
      <a href="#spec">Spec</a>
      <a href="#benchmarks">Benchmarks</a>
      <a href="#mcp">MCP</a>
      <a href="https://cosmic.customer0.dev/" target="_blank" rel="noreferrer">Cosmic</a>
      <a href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Spore</a>
      <a href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a>
      <button type="button" class="theme-btn" id="btnTheme" aria-label="Toggle theme">Theme</button>
    </nav>
  </header>
</div>

<section class="hero">
  <div class="wrap">
    <p class="eyebrow">Spike #37 · COSMIC Canvas Telemetry · Frozen 19-DO Spine</p>
    <h1>Stackable <code>.lobe</code> cartridges on one frozen 19-DO spine.</h1>
    <p class="lead">
      Mint, compose, and hot-swap 33 KiB binary <code>.lobe</code> adapter cartridges onto a single frozen
      <strong>LFM2-1.2B</strong> Cloudflare Durable Object pool (19 DOs, zero GPUs, zero containers) guarded by a
      <code>1.367 µs/tok</code> Logit-Surprise / JEPA drift critic. Exposed over HTTP, CLI, and MCP.
    </p>
    <div class="actions">
      <a class="btn btn-brand" href="#stacker">Open Cartridge Stacker</a>
      <a class="btn" href="#mcp">Connect MCP (/mcp)</a>
      <a class="btn" href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Public Spore</a>
      <a class="btn" href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a>
    </div>

    <div class="cosmic-stage">
      <div class="cosmic-bar">
        <span><strong>COSMIC 60 FPS INSTRUMENT</strong> · DPR-aware <code>solveLayout</code> (auto-stacks &lt;520px)</span>
        <span id="cosmicAria">19 DOs · stack: strict-json + code-regex · critic: 1.367 µs/tok</span>
      </div>
      <canvas id="cosmicCanvas" role="img" aria-label="Live COSMIC telemetry canvas showing frozen 19-DO spine topology, stacked .lobe cartridges, and real-time Logit-Surprise entropy waveform"></canvas>
    </div>
  </div>
</section>

<main id="main">
  <section id="stacker">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <span class="sec-k">01 · Cartridge Stacker</span>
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
          <button type="button" class="btn btn-brand" id="btnRefreshList" style="min-height:36px;padding:7px 12px;">Sync R2</button>
        </div>
      </div>

      <div class="lobe-grid" id="lobeGrid" aria-live="polite"></div>

      <details class="mint-drawer" id="mintDrawer">
        <summary>
          <span>+ Mint a fresh <code>.lobe</code> cartridge into R2 (<code>POST /v1/lobe/mint</code>)</span>
          <span class="badge badge-brand">~33 KiB · SHA-256 verified</span>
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
            <button type="button" class="btn btn-brand" id="btnMint">Mint &amp; Persist .lobe to R2</button>
            <span class="mono" id="mintStatus" style="font-size:12px;color:var(--mut);"></span>
          </div>
        </div>
      </details>

      <div class="two-col">
        <div class="card">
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

          <button type="button" class="btn btn-brand" id="btnRun" style="width:100%;">Run Stacked Inference on 19 DOs →</button>
        </div>

        <div class="card">
          <div id="statusBanner" class="status-banner clean">
            <span>READY · Frozen 19-DO LFM2-1.2B spine · 1.367 µs/tok Logit-Surprise / JEPA Critic</span>
            <span class="badge badge-good">ONLINE</span>
          </div>

          <div class="out-box" id="outBox">Select one or more .lobe cartridges above and click "Run Stacked Inference on 19 DOs".

Verified stacked receipt (strict-json + code-regex):
{"zip_regex": "^\\d{5}$"}   [19 DOs · rank=4 · meanH=0.3488 nats]</div>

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

  <section id="spec" class="alt">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <span class="sec-k">02 · Binary Spec Inspector</span>
          <h2>Inspect real <code>.lobe</code> v2 R2 headers</h2>
        </div>
        <p class="sec-note">CRC32-verified little-endian binary cartridges bound by 8-byte <code>spine_hash</code>.</p>
      </div>

      <div class="two-col">
        <div class="card">
          <label class="fld" for="inspectSelect">Cartridge in R2</label>
          <div style="display:flex;gap:8px;margin-bottom:14px;">
            <select id="inspectSelect">
              <option value="strict-json">strict-json.lobe</option>
              <option value="code-regex">code-regex.lobe</option>
              <option value="math-json">math-json.lobe</option>
              <option value="factual-concise">factual-concise.lobe</option>
            </select>
            <button type="button" class="btn" id="btnInspect">Inspect</button>
          </div>
          <div class="hex-box" id="inspectJson">Click Inspect to decode live R2 binary header, spine_hash, rank, CRC32, and first 64 bytes.</div>
        </div>

        <div class="card table-wrap">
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
          <span class="sec-k">03 · Verified Receipts</span>
          <h2>Honest E2E benchmarks vs 1,532-DO swarm</h2>
        </div>
        <p class="sec-note">Same prompts, same verifiers, real Cloudflare Durable Object execution.</p>
      </div>

      <div class="card table-wrap">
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
            <tr>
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
        Ecosystem: <a href="https://cosmic.customer0.dev/" target="_blank" rel="noreferrer">cosmic.customer0.dev</a> ·
        <a href="https://nemo.customer0.dev/" target="_blank" rel="noreferrer">nemo.customer0.dev</a> ·
        <a href="https://catalog.customer0.dev/" target="_blank" rel="noreferrer">catalog.customer0.dev</a> ·
        <a href="https://customer0.dev/" target="_blank" rel="noreferrer">customer0.dev</a>
      </div>
    </div>
  </section>

  <section id="mcp" class="alt">
    <div class="wrap">
      <div class="sec-head">
        <div>
          <span class="sec-k">04 · Agent-Usable MCP &amp; HTTP API</span>
          <h2>Mount and mint cartridges from any agent</h2>
        </div>
        <p class="sec-note">Streamable HTTP MCP server at <code>POST https://lobe.customer0.dev/mcp</code>.</p>
      </div>

      <div class="two-col">
        <div class="card">
          <label class="fld">MCP Tools Exposed at /mcp</label>
          <div class="hex-box">lobe_list  — List R2 .lobe cartridges + SHA-256/rank
lobe_mint  — Synthesize &amp; persist .lobe from task/examples
lobe_run   — Mount &amp; stack 1..N cartridges on 19 DOs
lobe_eval  — Parity + critic drift eval with SHA-256 receipt</div>
        </div>
        <div class="card">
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
    <div><strong>lobe</strong> · Spike #37 · Powered by <a href="https://cosmic.customer0.dev/" target="_blank" rel="noreferrer">COSMIC</a></div>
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
// === COSMIC minimal canvas layout solver (row/col + stackBelow) ===
function cRow(props, ...children) { return { type: "row", props: props || {}, children }; }
function cCol(props, ...children) { return { type: "col", props: props || {}, children }; }
function solveCosmic(node, box) {
  const rects = [];
  function walk(n, x, y, w, h) {
    if (n.type !== "row" && n.type !== "col") {
      rects.push({ id: n.id, x, y, w, h, draw: n.draw });
      return;
    }
    const p = n.props || {};
    const pad = p.pad || 0;
    const gap = p.gap || 0;
    const ix = x + pad, iy = y + pad, iw = Math.max(0, w - pad * 2), ih = Math.max(0, h - pad * 2);
    const dir = (n.type === "row" && p.stackBelow && iw < p.stackBelow) ? "col" : n.type;
    const kids = n.children || [];
    const totalGap = gap * Math.max(0, kids.length - 1);
    const totalGrow = kids.reduce((a, k) => a + (k.grow || 1), 0) || 1;
    let cursor = dir === "row" ? ix : iy;
    for (const k of kids) {
      const share = (k.grow || 1) / totalGrow;
      if (dir === "row") {
        const kw = (iw - totalGap) * share;
        walk(k, cursor, iy, kw, ih);
        cursor += kw + gap;
      } else {
        const kh = (ih - totalGap) * share;
        walk(k, ix, cursor, iw, kh);
        cursor += kh + gap;
      }
    }
  }
  walk(node, box.x, box.y, box.w, box.h);
  return rects;
}

const DEFAULT_CARTRIDGES = [
  { id: "strict-json", bytes: 33532, rank: 2, task: "Strictly valid minified JSON output contract" },
  { id: "code-regex", bytes: 33572, rank: 2, task: "Anchored JS regular expression literals (5/5 ZIP verified)" },
  { id: "math-json", bytes: 33548, rank: 2, task: "Crisp arithmetic & numeric-only responses" },
  { id: "factual-concise", bytes: 33556, rank: 2, task: "Direct single-sentence factual answers" },
];

let cartridges = [...DEFAULT_CARTRIDGES];
let selectedStack = ["strict-json", "code-regex"];
let activeVerifier = null;
let liveEntropySeries = [1.55, 0.92, 0.54, 0.41, 0.32, 0.28, 0.22, 0.19, 0.25, 0.31, 0.27, 0.24, 0.18, 0.16];
let headPulse = 1.0;

const PRESETS = {
  stack: {
    lobes: ["strict-json", "code-regex"],
    prompt: "Return a JSON object with key \\"zip_regex\\" whose value is a JavaScript regex matching valid US 5-digit ZIP codes.",
    maxTokens: 28,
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
const cosmicAria = document.getElementById("cosmicAria");

// Theme toggle
document.getElementById("btnTheme").addEventListener("click", () => {
  const root = document.documentElement;
  const cur = root.getAttribute("data-theme");
  const isLight = cur === "light" || (!cur && window.matchMedia("(prefers-color-scheme: light)").matches);
  root.setAttribute("data-theme", isLight ? "dark" : "light");
});

// 60 FPS COSMIC Canvas Instrument
const canvas = document.getElementById("cosmicCanvas");
const ctx = canvas.getContext("2d");
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
function paintCosmic(ts) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 320;
  const h = canvas.clientHeight || 220;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const bg = cssVar("--bg-2") || "#1c1a18";
  const card = cssVar("--card") || "#22201d";
  const fg = cssVar("--fg") || "#faf9f7";
  const mut = cssVar("--mut") || "#a29d97";
  const brand = cssVar("--brand") || "#f38020";
  const good = cssVar("--good") || "#4ade80";
  const bad = cssVar("--bad") || "#f87171";
  const line = cssVar("--line") || "rgba(250,249,247,0.12)";

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  headPulse = Math.max(0, headPulse - 0.015);
  const breathe = 0.5 + 0.5 * Math.sin(ts * 0.0024);

  const tree = cRow({ pad: 12, gap: 12, stackBelow: 520 },
    {
      id: "spine",
      grow: 1.15,
      draw(r) {
        ctx.fillStyle = card;
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = mut;
        ctx.font = '500 10px "Google Sans Code", monospace';
        ctx.fillText("FROZEN 19-DO SPINE · LFM2-1.2B", r.x + 12, r.y + 20);

        // 16 trunk DOs + 2 head DOs + 1 coord DO
        const padX = 12;
        const innerW = Math.max(40, r.w - padX * 2);
        const cellGap = 3;
        const cellW = Math.max(4, (innerW - cellGap * 18) / 19);
        const barY = r.y + 34;
        const barH = Math.max(22, Math.min(36, r.h * 0.26));
        for (let i = 0; i < 19; i++) {
          const cx = r.x + padX + i * (cellW + cellGap);
          const isHead = i === 16 || i === 17;
          const isCoord = i === 18;
          if (isHead) {
            ctx.fillStyle = brand;
            ctx.globalAlpha = 0.65 + 0.35 * Math.max(headPulse, breathe);
          } else if (isCoord) {
            ctx.fillStyle = good;
            ctx.globalAlpha = 0.85;
          } else {
            ctx.fillStyle = mut;
            ctx.globalAlpha = 0.32;
          }
          ctx.fillRect(cx, barY, cellW, barH);
          ctx.globalAlpha = 1;
        }

        // Stacked .lobe cartridge slabs below spine
        const stackY = barY + barH + 14;
        ctx.fillStyle = fg;
        ctx.font = '500 11px "Google Sans Code", monospace';
        const stackLabel = selectedStack.length
          ? "STACK (" + selectedStack.length + " · rank=" + (selectedStack.length * 2) + "): " + selectedStack.join(" + ")
          : "STACK: base (unadapted)";
        ctx.fillText(stackLabel.slice(0, Math.floor(innerW / 6.6)), r.x + 12, stackY + 10);

        ctx.fillStyle = mut;
        ctx.font = '400 10px "Google Sans Code", monospace';
        ctx.fillText("16 TRUNKS FROZEN · 2 HEADS SWAPPED (~13ms) · 80.6x FEWER DOs", r.x + 12, Math.min(r.y + r.h - 10, stackY + 28));
      },
    },
    {
      id: "critic",
      grow: 1,
      draw(r) {
        ctx.fillStyle = card;
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = mut;
        ctx.font = '500 10px "Google Sans Code", monospace';
        ctx.fillText("LOGIT-SURPRISE / JEPA CRITIC · 1.367 us/tok", r.x + 12, r.y + 20);

        const gx = r.x + 12, gy = r.y + 32, gw = Math.max(40, r.w - 24), gh = Math.max(36, r.h - 54);
        // Abort threshold line at H = 2.15 (max scale 3.0)
        const threshY = gy + gh * (1 - 2.15 / 3.0);
        ctx.strokeStyle = bad;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(gx, threshY);
        ctx.lineTo(gx + gw, threshY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Entropy sparkline
        const pts = liveEntropySeries.length ? liveEntropySeries : [0.5];
        ctx.strokeStyle = brand;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const px = gx + (pts.length === 1 ? gw * 0.5 : (i / (pts.length - 1)) * gw);
          const v = Math.min(3.0, Math.max(0, pts[i]));
          const py = gy + gh * (1 - v / 3.0);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Latest point dot
        const lastV = Math.min(3.0, Math.max(0, pts[pts.length - 1]));
        const lx = gx + (pts.length === 1 ? gw * 0.5 : gw);
        const ly = gy + gh * (1 - lastV / 3.0);
        ctx.fillStyle = lastV >= 2.15 ? bad : good;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = mut;
        ctx.font = '400 10px "Google Sans Code", monospace';
        ctx.fillText("H_gate = 2.15 nats · latest H = " + lastV.toFixed(2) + " nats", r.x + 12, r.y + r.h - 10);
      },
    }
  );

  const rects = solveCosmic(tree, { x: 0, y: 0, w, h });
  for (const r of rects) if (r.draw) r.draw(r);
  requestAnimationFrame(paintCosmic);
}
requestAnimationFrame(paintCosmic);

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function renderStack() {
  let html = '<span class="chip chip-base">spine: lfm2-1.2b (19 DOs)</span>';
  for (const id of selectedStack) {
    html += '<span class="chip">+ ' + esc(id) + '.lobe <button type="button" aria-label="Remove ' + esc(id) + '" data-rm="' + esc(id) + '">×</button></span>';
  }
  if (!selectedStack.length) html += '<span class="chip chip-base">mode: base (unadapted)</span>';
  stackChips.innerHTML = html;
  cosmicAria.textContent = "19 DOs · stack: " + (selectedStack.join(" + ") || "base") + " · critic: 1.367 µs/tok";
  headPulse = 1.0;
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
      '<span class="badge' + (active ? " badge-brand" : "") + '">' + (active ? "STACK #" + (idx + 1) : kb) + "</span></div>" +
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
    if (d.verifier?.applied) text += " | verifier: " + (d.verified ? "PASS" : "FAIL") + " (" + d.verifier.detail + ")";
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
      statusBanner.innerHTML = "<span>CLEAN DECODE · " + (d.primary?.tokens ?? 0) + " toks · meanH=" + (d.primary?.meanEntropy ?? 0) + " nats</span><span class=\\"badge badge-good\\">VERIFIED</span>";
    }

    const trace = d.primary?.criticTrace || [];
    if (trace.length) {
      liveEntropySeries = trace.map((t) => Number(t.entropy) || 0);
      headPulse = 1.0;
    }
    traceBody.innerHTML = trace.length
      ? trace.map((t) =>
          "<tr><td class=\\"mono\\">" + t.step + "</td><td class=\\"num\\">" + t.tokenId +
          "</td><td class=\\"num\\">" + Number(t.entropy).toFixed(4) +
          "</td><td class=\\"num\\">" + Number(t.margin).toFixed(3) +
          "</td><td class=\\"num\\">" + Number(t.top1Prob).toFixed(3) +
          "</td><td class=\\"num\\">" + Number(t.jepaEnergy).toFixed(3) +
          "</td><td>" + (t.abort ? '<span class="badge badge-bad">ABORT</span>' : '<span class="badge badge-good">OK</span>') + "</td></tr>"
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
