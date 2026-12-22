export function renderLobeUi(colo = "EDGE") {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>lobe — Hot-swappable cartridges for models on Cloudflare</title>
<meta name="description" content="Keep one base model warm on Cloudflare Durable Objects and snap behaviors on in 13 ms. Stack .lobe cartridges, mint new ones, or call them over MCP." />
<meta name="theme-color" content="#141312" />
<meta name="color-scheme" content="dark light" />
<link rel="canonical" href="https://lobe.customer0.dev/" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/icon-192.png" />
<meta property="og:type" content="website" />
<meta property="og:title" content="lobe — Hot-swappable cartridges for models on Cloudflare" />
<meta property="og:description" content="Keep one base model warm and snap behaviors on in 13 ms. HTTP API, CLI, and MCP." />
<meta property="og:url" content="https://lobe.customer0.dev/" />
<meta property="og:image" content="https://lobe.customer0.dev/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:wght@400;500;600&family=Google+Sans+Code:wght@400;500&display=swap" />
<style>
  :root {
    --bg: #141312;
    --bg-2: #1b1917;
    --card: #211f1c;
    --fg: #faf9f7;
    --mut: #a29d97;
    --brand: #f38020;
    --brand-ink: #141312;
    --good: #4ade80;
    --bad: #f87171;
    --line: rgba(250, 249, 247, 0.11);
    --line-hi: rgba(250, 249, 247, 0.24);
    --sans: "Google Sans Flex", system-ui, -apple-system, sans-serif;
    --mono: "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace;
    --r: 8px;
  }
  :root[data-theme="light"] {
    --bg: #faf9f7;
    --bg-2: #f2f0ec;
    --card: #ffffff;
    --fg: #141312;
    --mut: #6b655f;
    --brand: #d96b10;
    --brand-ink: #faf9f7;
    --good: #15803d;
    --bad: #b91c1c;
    --line: rgba(20, 19, 18, 0.11);
    --line-hi: rgba(20, 19, 18, 0.25);
  }
  @media (prefers-color-scheme: light) {
    :root:not([data-theme="dark"]) {
      --bg: #faf9f7;
      --bg-2: #f2f0ec;
      --card: #ffffff;
      --fg: #141312;
      --mut: #6b655f;
      --brand: #d96b10;
      --brand-ink: #faf9f7;
      --good: #15803d;
      --bad: #b91c1c;
      --line: rgba(20, 19, 18, 0.11);
      --line-hi: rgba(20, 19, 18, 0.25);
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
    font: 400 15.5px/1.6 var(--sans);
    -webkit-font-smoothing: antialiased;
    overflow-x: clip;
  }
  a { color: inherit; }
  .brand, .nav a, footer a, .theme-btn, .copy-btn, details.mint summary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    min-height: 28px;
  }
  .nav a, footer a { padding: 4px 6px; border-radius: 5px; }
  .copy-btn { padding: 4px 10px; }
  .theme-btn { padding: 4px 12px; }
  code, pre, .mono { font-family: var(--mono); overflow-wrap: anywhere; word-break: break-word; }
  button { font-family: inherit; cursor: pointer; touch-action: manipulation; }
  :focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }

  .wrap {
    width: 100%;
    max-width: 860px;
    margin: 0 auto;
    padding: 0 24px;
  }

  .topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 16px;
    padding: 20px 0;
    border-bottom: 1px solid var(--line);
    font: 500 13px/1.2 var(--sans);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    text-decoration: none;
    font: 600 15px/1 var(--mono);
  }
  .mark { display: inline-flex; flex-direction: column; gap: 2.5px; width: 15px; }
  .mark span { display: block; height: 2.5px; border-radius: 1px; background: var(--fg); }
  .mark span:first-child { background: var(--brand); }
  .mark span:last-child { background: var(--mut); }
  .nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 18px;
    color: var(--mut);
  }
  .nav a { text-decoration: none; }
  .nav a:hover { color: var(--fg); }
  .theme-btn {
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--mut);
    font: 500 11.5px/1 var(--mono);
  }
  .theme-btn:hover { color: var(--fg); border-color: var(--line-hi); }

  .hero { padding: 56px 0 44px; border-bottom: 1px solid var(--line); }
  h1 {
    margin: 0 0 14px;
    font: 600 clamp(30px, 5vw, 48px)/1.08 var(--sans);
    letter-spacing: -0.03em;
    max-width: 680px;
  }
  .lead {
    margin: 0 0 28px;
    max-width: 620px;
    font-size: 17px;
    color: var(--mut);
    line-height: 1.55;
  }
  .code-card {
    background: var(--bg-2);
    border: 1px solid var(--line);
    border-radius: var(--r);
    overflow: hidden;
    margin-bottom: 14px;
  }
  .code-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 14px;
    border-bottom: 1px solid var(--line);
    font: 500 11.5px/1 var(--mono);
    color: var(--mut);
  }
  .copy-btn {
    padding: 4px 9px;
    border-radius: 5px;
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--fg);
    font: 500 11px/1.2 var(--mono);
  }
  .copy-btn:hover { border-color: var(--brand); color: var(--brand); }
  pre.code {
    margin: 0;
    padding: 16px;
    font: 400 13px/1.65 var(--mono);
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    white-space: pre;
    word-break: normal;
    overflow-wrap: normal;
  }
  .kw { color: var(--brand); }
  .str { color: var(--good); }

  .mcp-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    padding: 10px 14px;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--r);
    font: 400 12.5px/1.4 var(--mono);
    margin-bottom: 24px;
  }
  .mcp-bar span { color: var(--mut); }
  .mcp-bar strong { color: var(--fg); font-weight: 500; }

  .actions { display: flex; flex-wrap: wrap; gap: 10px; }
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 18px;
    min-height: 42px;
    border-radius: var(--r);
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--fg);
    font: 500 13.5px/1.2 var(--sans);
    text-decoration: none;
    transition: border-color 0.15s;
  }
  .btn:hover { border-color: var(--line-hi); }
  .btn-primary {
    background: var(--brand);
    color: var(--brand-ink);
    border-color: var(--brand);
    font-weight: 600;
  }
  .btn-primary:hover { filter: brightness(1.06); }
  .btn:disabled { opacity: 0.55; cursor: wait; }

  section { padding: 48px 0; border-bottom: 1px solid var(--line); }
  h2 {
    margin: 0 0 6px;
    font: 600 22px/1.2 var(--sans);
    letter-spacing: -0.02em;
  }
  .sub { margin: 0 0 22px; color: var(--mut); font-size: 14.5px; }

  .play-card {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--r);
    padding: 20px;
  }
  .pill-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 14px;
  }
  .lobe-pill {
    padding: 8px 12px;
    min-height: 36px;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: var(--bg-2);
    color: var(--fg);
    font: 500 12.5px/1.2 var(--mono);
    transition: border-color 0.15s, background 0.15s;
  }
  .lobe-pill:hover { border-color: var(--line-hi); }
  .lobe-pill.active {
    border-color: var(--brand);
    background: rgba(243, 128, 32, 0.14);
    color: var(--brand);
  }
  label.fld {
    display: block;
    font: 500 12px/1.3 var(--mono);
    color: var(--mut);
    margin: 0 0 6px;
  }
  textarea, input[type="text"] {
    width: 100%;
    max-width: 100%;
    padding: 11px 13px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--bg);
    color: var(--fg);
    font: 400 16px/1.45 var(--sans);
  }
  textarea { min-height: 76px; resize: vertical; }
  .run-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-top: 12px;
  }
  .meta-line {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 18px;
    margin: 16px 0 10px;
    font: 500 12px/1.3 var(--mono);
    color: var(--mut);
  }
  .meta-line strong { color: var(--fg); font-weight: 500; }
  .meta-line .ok { color: var(--good); }
  .meta-line .bad { color: var(--bad); }

  .out-box {
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 14px;
    font: 400 13.5px/1.55 var(--mono);
    min-height: 72px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    word-break: break-word;
  }

  details.mint {
    margin-top: 14px;
    border-top: 1px solid var(--line);
    padding-top: 12px;
  }
  details.mint summary {
    font: 500 12.5px/1.3 var(--mono);
    color: var(--mut);
    cursor: pointer;
    list-style: none;
  }
  details.mint summary::-webkit-details-marker { display: none; }
  details.mint summary:hover { color: var(--fg); }
  .mint-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    gap: 10px;
    margin: 12px 0 10px;
  }
  .mint-grid > * { min-width: 0; }

  .api-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .api-item {
    min-width: 0;
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: var(--r);
    padding: 16px;
  }
  .api-route {
    font: 600 13px/1.3 var(--mono);
    color: var(--brand);
    margin: 0 0 6px;
  }
  .api-desc { margin: 0 0 10px; font-size: 13.5px; color: var(--mut); }
  .api-ex {
    margin: 0;
    padding: 10px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 5px;
    font: 400 11.5px/1.5 var(--mono);
    color: var(--fg);
    overflow-x: auto;
    white-space: pre;
    word-break: normal;
    overflow-wrap: normal;
  }

  footer {
    padding: 28px 0 40px;
    font: 400 12.5px/1.6 var(--mono);
    color: var(--mut);
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 10px 16px;
  }
  footer a { text-decoration: none; }
  footer a:hover { color: var(--brand); }

  @media (max-width: 720px) {
    .api-list, .mint-grid { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 600px) {
    .wrap { padding: 0 16px; }
    .hero { padding: 34px 0 32px; }
    section { padding: 34px 0; }
    .play-card { padding: 14px; }
    .actions .btn { flex: 1 1 auto; }
  }
</style>
</head>
<body>

<div class="wrap">
  <header class="topbar">
    <a class="brand" href="/">
      <span class="mark" aria-hidden="true"><span></span><span></span><span></span></span>
      <span>lobe</span>
    </a>
    <nav class="nav" aria-label="Primary">
      <a href="#try">Try it</a>
      <a href="#api">API</a>
      <a href="#api">MCP</a>
      <a href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a>
      <a href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Spore</a>
      <button type="button" class="theme-btn" id="btnTheme" aria-label="Toggle theme">Theme</button>
    </nav>
  </header>

  <main>
    <div class="hero">
      <h1>Tiny hot-swappable cartridges for models on Cloudflare.</h1>
      <p class="lead">
        Keep one base model warm on Durable Objects and snap behaviors on in 13 ms.
        Stack multiple <code>.lobe</code> cartridges, mint new ones from a prompt, or let any agent call them over MCP.
      </p>

      <div class="code-card">
        <div class="code-head">
          <span>quick start</span>
          <button type="button" class="copy-btn" data-copy="quickstart">Copy</button>
        </div>
        <pre class="code" id="quickstart"><span class="kw">const</span> { lobeId } = <span class="kw">await</span> lobe.mint({ name: <span class="str">"strict-json"</span>, task: <span class="str">"Valid minified JSON only"</span> });
<span class="kw">const</span> res = <span class="kw">await</span> lobe.run({
  lobes: [<span class="str">"strict-json"</span>, <span class="str">"code-regex"</span>],
  prompt: <span class="str">"Return JSON with key zip_regex for US 5-digit ZIP codes"</span>,
});
<span class="kw">const</span> check = <span class="kw">await</span> lobe.eval({ lobes: [<span class="str">"math-json"</span>] });</pre>
      </div>

      <div class="mcp-bar">
        <div><span>MCP endpoint:</span> <strong id="mcpUrl">https://lobe.customer0.dev/mcp</strong></div>
        <button type="button" class="copy-btn" data-copy="mcpUrl">Copy URL</button>
      </div>

      <div class="actions">
        <a class="btn btn-primary" href="#try">Try it live</a>
        <a class="btn" href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a>
        <a class="btn" href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Spore</a>
      </div>
    </div>

    <section id="try">
      <h2>Try it</h2>
      <p class="sub">Pick 1 or 2 cartridges to stack on the warm model, enter a prompt, and run it live on ${colo}.</p>

      <div class="play-card">
        <label class="fld">Cartridges (click to toggle stack)</label>
        <div class="pill-row" id="pillRow"></div>

        <label class="fld" for="promptInput">Prompt</label>
        <textarea id="promptInput">Return a JSON object with key "zip_regex" whose value is a JavaScript regex matching valid US 5-digit ZIP codes.</textarea>

        <div class="run-row" style="flex-wrap:wrap;gap:10px;">
          <span class="mono" id="stackNote" style="font-size:12px;color:var(--mut);">stack: strict-json + code-regex</span>
          <div style="display:flex;align-items:center;gap:12px;margin-left:auto;">
            <label for="chkVerify" style="display:inline-flex;align-items:center;gap:6px;min-height:32px;font-size:12px;color:var(--mut);cursor:pointer;">
              <input type="checkbox" id="chkVerify" checked style="width:16px;height:16px;accent-color:var(--brand);" />
              <span>Verify (Best-of-4)</span>
            </label>
            <button type="button" class="btn btn-primary" id="btnRun">Run</button>
          </div>
        </div>

        <div class="meta-line">
          <span>swap: <strong id="mSwap">13 ms</strong></span>
          <span>wall: <strong id="mWall">—</strong></span>
          <span>guard: <strong id="mGuard" class="ok">ok</strong></span>
          <span>verify: <strong id="mVerify" class="ok">—</strong></span>
        </div>

        <div class="out-box" id="outBox">{"zip_regex": "^\\d{5}$"}</div>

        <details class="mint">
          <summary>+ Mint a new .lobe cartridge</summary>
          <div class="mint-grid">
            <div>
              <label class="fld" for="mintName">Name</label>
              <input type="text" id="mintName" placeholder="sql-lite" />
            </div>
            <div>
              <label class="fld" for="mintTask">Behavior</label>
              <input type="text" id="mintTask" placeholder="Reply with valid SQLite SQL only" />
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
            <button type="button" class="btn" id="btnMint" style="min-height:36px;padding:7px 14px;">Mint .lobe</button>
            <span class="mono" id="mintMsg" style="font-size:12px;color:var(--mut);"></span>
          </div>
        </details>
      </div>
    </section>

    <section id="api">
      <h2>API &amp; MCP</h2>
      <p class="sub">Zero SDK lock-in. Works from curl, Workers, Node, CLI, or any MCP client. Also exposes <code>GET /v1/lobe/list</code>, <code>inspect</code>, and <code>download</code>.</p>

      <div class="api-list">
        <div class="api-item">
          <p class="api-route">POST /v1/lobe/mint</p>
          <p class="api-desc">Create a ~33 KiB <code>.lobe</code> cartridge from a task description and save it to R2.</p>
          <pre class="api-ex">{"name":"strict-json","task":"Valid JSON only"}</pre>
        </div>

        <div class="api-item">
          <p class="api-route">POST /v1/lobe/run</p>
          <p class="api-desc">Mount and stack 1..N cartridges on the warm model and run with early-stop drift guard.</p>
          <pre class="api-ex">{"lobes":["strict-json"],"prompt":"...","verify":true,"best_of":4}</pre>
        </div>

        <div class="api-item">
          <p class="api-route">POST /v1/lobe/eval</p>
          <p class="api-desc">Check cartridge accuracy and get a signed receipt back.</p>
          <pre class="api-ex">{"lobes":["math-json"]}</pre>
        </div>

        <div class="api-item">
          <p class="api-route">POST /mcp</p>
          <p class="api-desc">Streamable HTTP MCP server exposing <code>lobe_list</code>, <code>lobe_inspect</code>, <code>lobe_mint</code>, <code>lobe_run</code>, and <code>lobe_eval</code>.</p>
          <pre class="api-ex">{"jsonrpc":"2.0","id":1,"method":"tools/list"}</pre>
        </div>
      </div>
    </section>
  </main>

  <footer>
    <div>lobe · MIT · ${colo}</div>
    <div style="display:flex;flex-wrap:wrap;gap:14px;">
      <a href="https://github.com/acoyfellow/lobe" target="_blank" rel="noreferrer">GitHub</a>
      <a href="https://spore.customer0.dev/acoyfellow/lobe" target="_blank" rel="noreferrer">Spore</a>
      <a href="https://cosmic.customer0.dev/" target="_blank" rel="noreferrer">COSMIC</a>
      <a href="/SKILL.md">/SKILL.md</a>
      <a href="/llms.txt">/llms.txt</a>
    </div>
  </footer>
</div>

<script>
let cartridges = ["strict-json", "code-regex", "math-json", "factual-concise"];
let stack = ["strict-json", "code-regex"];

const pillRow = document.getElementById("pillRow");
const stackNote = document.getElementById("stackNote");
const promptInput = document.getElementById("promptInput");
const outBox = document.getElementById("outBox");
const mSwap = document.getElementById("mSwap");
const mWall = document.getElementById("mWall");
const mGuard = document.getElementById("mGuard");

document.getElementById("btnTheme").addEventListener("click", () => {
  const root = document.documentElement;
  const cur = root.getAttribute("data-theme");
  const isLight = cur === "light" || (!cur && window.matchMedia("(prefers-color-scheme: light)").matches);
  root.setAttribute("data-theme", isLight ? "dark" : "light");
});

document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const el = document.getElementById(btn.dataset.copy);
    if (!el) return;
    try {
      await navigator.clipboard.writeText(el.textContent.trim());
      const old = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(() => { btn.textContent = old; }, 1200);
    } catch {}
  });
});

function renderPills() {
  pillRow.innerHTML = "";
  for (const id of cartridges) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lobe-pill" + (stack.includes(id) ? " active" : "");
    b.textContent = (stack.includes(id) ? "✓ " : "+ ") + id;
    b.addEventListener("click", () => {
      stack = stack.includes(id) ? stack.filter((x) => x !== id) : [...stack, id];
      renderPills();
    });
    pillRow.appendChild(b);
  }
  stackNote.textContent = "stack: " + (stack.length ? stack.join(" + ") : "base");
}

async function loadList() {
  try {
    const res = await fetch("/v1/lobe/list");
    if (!res.ok) return;
    const d = await res.json();
    if (Array.isArray(d.lobes) && d.lobes.length) {
      cartridges = d.lobes.map((x) => x.id);
      renderPills();
    }
  } catch {}
}

document.getElementById("btnRun").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = "Running...";
  outBox.textContent = "Running...";
  try {
    const res = await fetch("/v1/lobe/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        lobes: stack.length ? stack : ["base"],
        prompt: promptInput.value.trim(),
        max_tokens: 28,
        critic: true,
        verify: document.getElementById("chkVerify").checked ? true : undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Run failed");
    outBox.textContent = d.finalText || "(empty)";
    mSwap.textContent = (d.primary?.lobeSwap?.swapMs ?? 0) + " ms";
    mWall.textContent = (d.wallMs || 0).toLocaleString() + " ms";
    if (d.abortedEarly) {
      mGuard.textContent = d.escalated ? "stepped in → swapped" : "stopped early";
      mGuard.className = "bad";
    } else {
      mGuard.textContent = "ok";
      mGuard.className = "ok";
    }
    const mVerify = document.getElementById("mVerify");
    if (d.bestOf) {
      if (d.bestOf.repaired) {
        mVerify.textContent = "repaired (" + d.bestOf.attempts + " tries)";
        mVerify.className = "ok";
      } else if (d.verified) {
        mVerify.textContent = (d.bestOf.attempts > 1 ? "self-healed " : "pass ") + d.bestOf.attempts + "/" + d.bestOf.requested;
        mVerify.className = "ok";
      } else {
        mVerify.textContent = "failed (" + d.bestOf.attempts + " tries)";
        mVerify.className = "bad";
      }
    } else {
      mVerify.textContent = "off";
      mVerify.className = "";
    }
  } catch (err) {
    outBox.textContent = "Error: " + err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Run";
  }
});

document.getElementById("btnMint").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  const msg = document.getElementById("mintMsg");
  const name = document.getElementById("mintName").value.trim();
  const task = document.getElementById("mintTask").value.trim();
  if (!task) { msg.textContent = "Add a short behavior first."; return; }
  btn.disabled = true;
  msg.textContent = "Minting...";
  try {
    const res = await fetch("/v1/lobe/mint", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name || undefined, task }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Mint failed");
    msg.textContent = "Saved " + d.lobeId + ".lobe (" + Math.round(d.bytes / 1024) + " KB)";
    if (!cartridges.includes(d.lobeId)) cartridges.push(d.lobeId);
    if (!stack.includes(d.lobeId)) stack.push(d.lobeId);
    renderPills();
  } catch (err) {
    msg.textContent = "Error: " + err.message;
  } finally {
    btn.disabled = false;
  }
});

renderPills();
loadList();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
</script>
</body>
</html>`;
}
