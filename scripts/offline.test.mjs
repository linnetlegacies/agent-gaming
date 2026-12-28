import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("../public/", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const files = [...read("sw.js").match(/const FILES = \[([^]+?)\];/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

// A file missing from the list would break the game only for people without internet, where nobody would see it.
for (const f of readdirSync(new URL("game/", root), { recursive: true })) {
  if (/\.\w+$/.test(f) && !f.endsWith(".txt")) assert.ok(files.includes(`/game/${f}`), `add /game/${f} to FILES in sw.js`);
}
// A file on the list that doesn't exist would stop the copy from ever being made.
for (const f of files) assert.ok(f === "/" || existsSync(new URL(f.slice(1), root)), `${f} is in sw.js but not in public/`);

const manifest = JSON.parse(read("site.webmanifest"));
for (const { src } of [...manifest.icons, ...manifest.screenshots]) assert.ok(existsSync(new URL(src.slice(1), root)), `${src} is in site.webmanifest but not in public/`);
console.log("ok: offline copy and app manifest");
