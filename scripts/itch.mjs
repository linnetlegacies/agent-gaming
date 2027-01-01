// Packs the game for itch.io: node scripts/itch.mjs   writes itch/scribble-stampede.zip (needs the zip command)
// itch.io shows it in a frame on another address, so every path is relative and the page says where home is.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = "https://agentgaming.app";
const root = fileURLToPath(new URL("..", import.meta.url));

export function itchPage(html) {
  const page = html
    .replace('<html lang="en">', `<html lang="en" data-home="${HOME}">`)
    .replace(/^<link rel="(manifest|apple-touch-icon)".*\n/gm, "")
    .replace(/^ *<li>Works without internet.*\n/m, "") // only true at home, where /sw.js is
    .replace(/href="\/(studio|learn|ai|privacy|drawing)\/"/g, `href="${HOME}/$1/" target="_blank" rel="noopener"`)
    .replace(/(src|href)="\/(?!\/)/g, '$1="./')
    .replace('import("/', 'import("./');
  if (/["'(]\/[a-z]/i.test(page) || !page.includes("data-home")) throw new Error("a path in index.html still starts with /");
  return page;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = mkdtempSync(join(tmpdir(), "itch-"));
  writeFileSync(join(dir, "index.html"), itchPage(readFileSync(join(root, "public/index.html"), "utf8")));
  for (const f of ["game", "count.js", "icon.svg"]) cpSync(join(root, "public", f), join(dir, f), { recursive: true });
  mkdirSync(join(root, "itch"), { recursive: true });
  const zip = join(root, "itch/scribble-stampede.zip");
  rmSync(zip, { force: true });
  execFileSync("zip", ["-qrX", zip, "."], { cwd: dir });
  rmSync(dir, { recursive: true });
  console.log(zip);
}
