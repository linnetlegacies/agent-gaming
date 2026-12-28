// Plays the whole game in a real browser, saves screenshots, and prints what happened. Look at the screenshots.
//   node scripts/play.mjs https://agentgaming.app            Chromium, phone then desktop
//   node scripts/play.mjs http://localhost:8790 webkit       Safari's engine (start `npx wrangler dev --port 8790` first)
// Playwright isn't a dependency of the site. This finds the copy on the machine, or the one PLAYWRIGHT points at.
import { createRequire } from "node:module";
const [, , url = "http://localhost:8790", engine = "chromium", out = "/tmp"] = process.argv;
const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright");
const proxy = process.env.HTTPS_PROXY && !url.includes("localhost") ? { server: process.env.HTTPS_PROXY } : undefined;
const browser = await playwright[engine].launch({ proxy });

// Both sizes play at the same time, so this takes about half as long.
await Promise.all([
  ["phone", { viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }],
  ["desktop", { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 }],
].map(async ([size, screen]) => {
  const page = await (await browser.newContext(screen)).newPage();
  page.on("pageerror", (e) => console.log(`  ${size} page error:`, e.message));
  page.on("console", (m) => { if (m.type() === "error") console.log(`  ${size} console:`, m.text().slice(0, 160)); });
  const shot = (n) => page.screenshot({ path: `${out}/play-${engine}-${size}-${n}.png` });
  const until = (mode) => page.waitForFunction((m) => document.body.dataset.mode === m, mode, { timeout: 120000 });
  // Points are thousandths of the paper, so the same drawing works at any size.
  const draw = async (...p) => {
    const box = await page.locator("#paper").boundingBox();
    const at = (i) => [box.x + (p[i] / 1000) * box.width, box.y + (p[i + 1] / 1000) * box.height];
    await page.mouse.move(...at(0));
    await page.mouse.down();
    for (let i = 2; i < p.length; i += 2) await page.mouse.move(...at(i), { steps: 3 });
    await page.mouse.up();
  };
  const oval = (x, y, rx, ry) => draw(...Array.from({ length: 23 }, (_, i) => [x + rx * Math.cos(i * 0.29), y + ry * Math.sin(i * 0.29)]).flat());

  await page.goto(url);
  await page.waitForTimeout(1500);
  await shot("1-start");
  await oval(470, 430, 220, 120);
  await oval(780, 330, 100, 85);
  for (const x of [330, 440, 560, 650]) await draw(x, 530, x - 25, 650, x, 780);
  await page.locator("#wake").click();
  await page.waitForTimeout(3000);
  await shot("2-learning");
  await until("race");
  await page.waitForTimeout(5000);
  await shot("3-race");
  await until("result");
  await page.waitForTimeout(600);
  await shot("4-result");
  console.log(`${engine} ${size}: ${await page.locator("#verdict").innerText()} | ${await page.locator("#detail").innerText()}`);
  // The same run must give the same distance here, in Node's engine. If it doesn't, race links are broken.
  const pal = JSON.parse(await page.evaluate(() => localStorage.getItem("ss-creatures")))[0];
  const { buildRig } = await import("../public/game/rig.js");
  const { RUN_SECONDS, Runner } = await import("../public/game/sim.js");
  const { makeWorld } = await import("../public/game/worlds.js");
  for (const [place, best] of Object.entries(pal.best)) {
    const here = new Runner(buildRig(pal.drawing), Float64Array.from(best.brain), makeWorld(place)).run(RUN_SECONDS, best.hops);
    console.log(`  ${size} replayed in Node: ${here === best.d ? "exactly the same" : `DIFFERENT, ${here} against ${best.d}`}`);
  }
  await page.context().close();
}));
await browser.close();
