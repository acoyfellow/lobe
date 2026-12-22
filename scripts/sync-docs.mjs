#!/usr/bin/env node
// Keeps src/skill.mjs synced with SKILL.md and index.html synced with src/ui.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderLobeUi } from "../src/ui.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const skillMd = fs.readFileSync(path.join(root, "SKILL.md"), "utf8");
fs.writeFileSync(
  path.join(root, "src", "skill.mjs"),
  `export const SKILL_MD = ${JSON.stringify(skillMd)};\n`
);

const html = renderLobeUi("EDGE");
fs.writeFileSync(path.join(root, "index.html"), html);

console.log(`Synced src/skill.mjs (${skillMd.length} B) and index.html (${html.length} B)`);
