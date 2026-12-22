#!/usr/bin/env node
// Agent-usable CLI for https://lobe.customer0.dev
import fs from "node:fs";
import { inspectLobeBinary } from "../src/lobe.mjs";

const BASE = process.env.LOBE_URL || "https://lobe.customer0.dev";
const [cmd, ...rest] = process.argv.slice(2);

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function main() {
  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(`lobe CLI (endpoint: ${BASE})
Usage:
  lobe list
  lobe mint --name <slug> --task "<description>" [--examples "a,b"]
  lobe run --lobes strict-json,code-regex "<prompt>"
  lobe eval [--lobes math-json]
  lobe inspect <id-or-file.lobe>`);
    return;
  }
  if (cmd === "list") {
    console.log(JSON.stringify(await req("/v1/lobe/list"), null, 2));
    return;
  }
  if (cmd === "inspect") {
    const target = rest[0];
    if (!target) throw new Error("usage: lobe inspect <id-or-file.lobe>");
    if (fs.existsSync(target)) {
      console.log(JSON.stringify(inspectLobeBinary(fs.readFileSync(target)), null, 2));
    } else {
      console.log(JSON.stringify(await req(`/v1/lobe/inspect?id=${encodeURIComponent(target)}`), null, 2));
    }
    return;
  }
  if (cmd === "mint") {
    let name, task, examples = [];
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--name") name = rest[++i];
      else if (rest[i] === "--task") task = rest[++i];
      else if (rest[i] === "--examples") examples = rest[++i].split(",").map(s => s.trim()).filter(Boolean);
    }
    const out = await req("/v1/lobe/mint", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, task, examples }),
    });
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  if (cmd === "run") {
    let lobes = ["base"];
    const promptParts = [];
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--lobes") lobes = rest[++i].split(",").map(s => s.trim()).filter(Boolean);
      else promptParts.push(rest[i]);
    }
    const out = await req("/v1/lobe/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt: promptParts.join(" "), lobes }),
    });
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  if (cmd === "eval") {
    let lobes = [];
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--lobes") lobes = rest[++i].split(",").map(s => s.trim()).filter(Boolean);
    }
    const out = await req("/v1/lobe/eval", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lobes }),
    });
    console.log(JSON.stringify(out, null, 2));
    return;
  }
  throw new Error(`unknown command: ${cmd}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
