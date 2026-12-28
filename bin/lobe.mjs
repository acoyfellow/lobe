#!/usr/bin/env node
// Zero-dependency CLI for lobe (https://lobe.customer0.dev)
import fs from "node:fs";
import path from "node:path";
import { createLobe, DEFAULT_LOBE_URL } from "../src/client.mjs";
import { inspectLobeBinary, sha256Hex } from "../src/lobe.mjs";

const VERSION = "2.0.0";

function usage(base) {
  return `lobe v${VERSION} (endpoint: ${base})

Usage:
  lobe list
  lobe inspect <id-or-file.lobe>
  lobe download <id> [-o <file.lobe>]
  lobe mint --task "<behavior>" [--name <slug>] [--examples "a,b"] [--rank <1..8>] [--system "<prompt>"]
  lobe run [--lobes a,b] [--max-tokens <1..96>] [--no-critic] [--no-escalate] "<prompt>"
  lobe eval [--lobes a,b] [--cases <file.json>]
  lobe health
  lobe warm
  lobe bench [--iterations <n>]

Global flags:
  --url <base>     Override API base URL (default: $LOBE_URL or ${DEFAULT_LOBE_URL})
  --compact        Single-line JSON output
  -v, --version    Print version
  -h, --help       Show this help`;
}

function parseGlobalFlags(argv) {
  let baseUrl = process.env.LOBE_URL || DEFAULT_LOBE_URL;
  let compact = false;
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--url") {
      baseUrl = argv[++i];
      if (!baseUrl) throw new Error("--url requires a value");
    } else if (a === "--compact") {
      compact = true;
    } else {
      rest.push(a);
    }
  }
  return { baseUrl, compact, rest };
}

function printJson(data, compact) {
  console.log(compact ? JSON.stringify(data) : JSON.stringify(data, null, 2));
}

async function main() {
  const { baseUrl, compact, rest } = parseGlobalFlags(process.argv.slice(2));
  const [cmd, ...args] = rest;

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(usage(baseUrl));
    return;
  }
  if (cmd === "--version" || cmd === "-v") {
    console.log(VERSION);
    return;
  }

  const client = createLobe(baseUrl);

  if (cmd === "health" || cmd === "status") {
    printJson(await client.health(), compact);
    return;
  }

  if (cmd === "list") {
    printJson(await client.list(), compact);
    return;
  }

  if (cmd === "warm") {
    printJson(await client.warm(), compact);
    return;
  }

  if (cmd === "bench") {
    let iterations = 10000;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--iterations" || args[i] === "-n") iterations = Number(args[++i]);
    }
    printJson(await client.benchCritic(iterations), compact);
    return;
  }

  if (cmd === "inspect") {
    const target = args[0];
    if (!target) throw new Error("usage: lobe inspect <id-or-file.lobe>");
    if (fs.existsSync(target)) {
      const bytes = new Uint8Array(fs.readFileSync(target));
      const info = inspectLobeBinary(bytes);
      const sha256 = await sha256Hex(bytes);
      printJson({ ok: true, file: path.resolve(target), sha256, ...info }, compact);
    } else {
      printJson(await client.inspect(target), compact);
    }
    return;
  }

  if (cmd === "download") {
    const id = args[0];
    if (!id || id.startsWith("-")) throw new Error("usage: lobe download <id> [-o <file.lobe>]");
    let outFile = `${id}.lobe`;
    for (let i = 1; i < args.length; i++) {
      if (args[i] === "-o" || args[i] === "--out") outFile = args[++i];
    }
    const bytes = await client.download(id);
    const info = inspectLobeBinary(bytes); // verifies magic + CRC32 locally
    const sha256 = await sha256Hex(bytes);
    fs.writeFileSync(outFile, bytes);
    printJson({ ok: true, id, file: path.resolve(outFile), bytes: bytes.byteLength, crc32: info.crc32, sha256 }, compact);
    return;
  }

  if (cmd === "mint") {
    let name;
    let task;
    let examples = [];
    let rank;
    let systemPrompt;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--name") name = args[++i];
      else if (args[i] === "--task") task = args[++i];
      else if (args[i] === "--examples") examples = args[++i].split(",").map((s) => s.trim()).filter(Boolean);
      else if (args[i] === "--rank") rank = Number(args[++i]);
      else if (args[i] === "--system") systemPrompt = args[++i];
    }
    if (!task) throw new Error('usage: lobe mint --task "<behavior>" [--name <slug>]');
    const body = { name, task, examples };
    if (rank !== undefined) body.rank = rank;
    if (systemPrompt !== undefined) body.systemPrompt = systemPrompt;
    printJson(await client.mint(body), compact);
    return;
  }

  if (cmd === "run") {
    let lobes = ["base"];
    let max_tokens;
    let critic = true;
    let escalate_on_abort = true;
    const promptParts = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--lobes" || args[i] === "-l") {
        lobes = args[++i].split(",").map((s) => s.trim()).filter(Boolean);
      } else if (args[i] === "--max-tokens" || args[i] === "-m") {
        max_tokens = Number(args[++i]);
      } else if (args[i] === "--no-critic") {
        critic = false;
      } else if (args[i] === "--no-escalate") {
        escalate_on_abort = false;
      } else {
        promptParts.push(args[i]);
      }
    }
    const prompt = promptParts.join(" ").trim();
    if (!prompt) throw new Error('usage: lobe run [--lobes strict-json,code-regex] "<prompt>"');
    const body = { prompt, lobes, critic, escalate_on_abort };
    if (max_tokens !== undefined) body.max_tokens = max_tokens;
    printJson(await client.run(body), compact);
    return;
  }

  if (cmd === "distill") {
    let name, task, schemaFile, tracesFile;
    const rest = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--name" || args[i] === "-n") name = args[++i];
      else if (args[i] === "--task" || args[i] === "-t") task = args[++i];
      else if (args[i] === "--schema") schemaFile = args[++i];
      else if (args[i] === "--traces") tracesFile = args[++i];
      else rest.push(args[i]);
    }
    task = (task || rest.join(" ")).trim();
    if (!task) throw new Error("usage: lobe distill --name <slug> --task \"<behavior>\" [--schema schema.json] [--traces traces.json]");
    const body = { name, task };
    if (schemaFile) body.jsonSchema = JSON.parse(fs.readFileSync(schemaFile, "utf8"));
    if (tracesFile) body.examples = JSON.parse(fs.readFileSync(tracesFile, "utf8"));
    printJson(await client.distill(body), compact);
    return;
  }

  if (cmd === "eval") {
    let lobes = [];
    let cases;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === "--lobes" || args[i] === "-l") {
        lobes = args[++i].split(",").map((s) => s.trim()).filter(Boolean);
      } else if (args[i] === "--cases") {
        const file = args[++i];
        cases = JSON.parse(fs.readFileSync(file, "utf8"));
      }
    }
    const body = {};
    if (lobes.length) body.lobes = lobes;
    if (cases) body.cases = cases;
    printJson(await client.eval(body), compact);
    return;
  }

  throw new Error(`unknown command: ${cmd}\nRun "lobe --help" for usage.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
