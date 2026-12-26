// Packs the creature for chat apps into one page: node scripts/chat.mjs   writes src/chat/packed.js
// Run it after changing src/chat/ or anything in public/game/ that it uses. chat.test.mjs fails if you forget.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../src/chat/", import.meta.url));

export async function packed() {
  const { outputFiles } = await build({ entryPoints: [`${root}view.js`], bundle: true, minify: true, format: "iife", target: "es2022", charset: "utf8", write: false });
  const script = outputFiles[0].text.trim();
  if (/<\/script|<!--/i.test(script)) throw new Error("the script would end early");
  const page = readFileSync(`${root}view.html`, "utf8").replace("/*SCRIPT*/", () => script);
  return `// Made by scripts/chat.mjs. Don't edit.\nexport default ${JSON.stringify(page)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = await packed();
  writeFileSync(`${root}packed.js`, text);
  console.log(`src/chat/packed.js, ${Math.round(text.length / 1024)} KB`);
}
