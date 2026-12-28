// Makes the pictures for app directories: node scripts/directory.mjs   writes public/directory/screen-1.png to screen-4.png
// Plays the page that AI apps show in a chat, inside a stand-in for the app: a sealed frame that answers the page's messages.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { COLOURS, fromWords } from "../public/game/ask.js";
import view from "../src/chat/packed.js";

const out = new URL("../public/directory/", import.meta.url).pathname;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright");
// The three creatures on /ai/, which AIs drew from our message.
const drawn = [...readFileSync(new URL("../public/ai/index.html", import.meta.url), "utf8").matchAll(/#draw=([^"]+)/g)].map((m) => fromWords(m[1])).filter(Boolean);
const by = (name) => {
  const { name: n, drawing } = drawn.find((d) => d.name === name);
  return { name: n, lines: drawing.lines.map((l) => ({ colour: COLOURS[l.c], points: l.p })) };
};
const SHOTS = [
  { creature: "Lady Toast", day: "2027-01-02", wait: "ready" },
  { creature: "Big Dave", day: "2026-12-25", wait: "learn" },
  { creature: "Pickle", day: "2027-01-01", wait: "run" },
  { creature: "Big Dave", day: "2026-12-24", wait: "end" },
];

const browser = await chromium.launch();
await Promise.all(SHOTS.map(async ({ creature, day, wait }, i) => {
  const page = await (await browser.newContext({ viewport: { width: 720, height: 460 }, deviceScaleFactor: 2 })).newPage();
  page.on("pageerror", (e) => console.log(`screen ${i + 1} error:`, e.message));
  await page.clock.install({ time: new Date(`${day}T12:00:00`) });
  await page.setContent('<body style="margin:0"><iframe sandbox="allow-scripts" style="border:0;width:720px;height:420px"></iframe>');
  await page.evaluate(([html, args]) => {
    const frame = document.querySelector("iframe");
    addEventListener("message", ({ data }) => {
      const say = (m) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...m }, "*");
      if (data.id !== undefined && data.method) say({ id: data.id, result: {} });
      if (data.method === "ui/notifications/initialized") say({ method: "ui/notifications/tool-input", params: { arguments: args } });
    });
    frame.srcdoc = html;
  }, [view, by(creature)]);
  const app = page.frameLocator("iframe"), big = app.locator("#big");
  await app.locator("#wake").waitFor();
  if (wait !== "ready") await app.locator("#wake").click();
  const until = async (is) => { while (!is.test(await big.innerText())) await page.waitForTimeout(50); };
  if (wait === "learn") { await until(/^\d{3} tries/); await page.waitForTimeout(1500); }
  if (wait === "run") { await until(/^\d+\.\d m$/); await page.waitForTimeout(8000); }
  if (wait === "end") await app.locator("#rival").waitFor({ timeout: 120000 });
  await page.waitForTimeout(wait === "end" ? 1100 : 500); // at 500 a snowflake looks like a second full stop
  await page.locator("iframe").screenshot({ path: `${out}screen-${i + 1}.png` });
  console.log(`screen ${i + 1}: ${await big.innerText()} | ${await app.locator("#say").innerText()}`);
}));
await browser.close();
