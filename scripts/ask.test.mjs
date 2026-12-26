// Creatures drawn by AIs: the links on /ai/ must work, and nothing odd in a link may get through.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COLOURS, GUESTS, HOUSE, fromWords, toWords } from "../public/game/ask.js";
import { INKS } from "../public/game/draw.js";
import { sort } from "../public/game/rig.js";
import { RIVALS } from "../public/game/rivals.js";
import { mcp } from "../src/mcp.js";

assert.deepEqual([...HOUSE].sort(), Object.values(RIVALS).map((r) => r.name).sort(), "HOUSE lists the house creatures");
assert.equal(COLOURS.length, INKS.length);

const page = readFileSync(new URL("../public/ai/index.html", import.meta.url), "utf8");
const links = [...page.matchAll(/href="\/meet\/([a-z-]+)#draw=([^"]+)"/g)];
assert.equal(links.length, 3);
for (const [, who, words] of links) {
  const got = fromWords(words);
  assert.equal(got.name.toLowerCase().replaceAll(" ", "-"), who);
  assert.ok(sort(got.drawing).limbs.length >= 3, `${who} has legs`);
  assert.deepEqual(fromWords(toWords(got.name, got.drawing.lines)), got, "written out and read back the same");
}
// Every name the message offers is one of ours.
for (const n of /NAME is one of: (.+)\./.exec(page)[1].split(", ")) assert.ok(GUESTS.includes(n.replaceAll("-", " ")), n);

const body = "green,300,400,380,320,520,300,650,330,710,420,670,520,540,560,390,545,310,480,300,400";
assert.equal(fromWords(`Hello-stranger_${body}`).name, undefined, "names that aren't ours are dropped");
assert.equal(fromWords(`Bumble_${body}`).name, undefined, "house creatures keep their names");
assert.equal(fromWords(`Pickle_${body}_red,1,2,x,4_black,5`).drawing.lines.length, 1, "broken lines are left out");
for (const bad of ["", "Pickle", "%E0%A4%A", "Pickle_green,1,2,3", "Pickle_green,NaN,Infinity,1,1", "Pickle_green,5,5,5,5", "_".repeat(30000)]) assert.equal(fromWords(bad), null, bad.slice(0, 30));

// What an AI's connector gets.
const call = async (args) => {
  const answer = await mcp.fetch(new Request("https://agentgaming.app/mcp", {
    method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "draw_creature", arguments: args } }),
  }));
  return JSON.parse(/^data: (.+)$/m.exec(await answer.text())[1]).result;
};
const points = body.split(",").slice(1).map(Number);
const good = await call({ name: "Sir Flop", lines: [{ colour: "green", points }, { colour: "black", points: [390, 545, 350, 640, 390, 740] }] });
assert.equal(good.structuredContent.moving_parts, 1);
assert.match(good.structuredContent.link, /^https:\/\/agentgaming\.app\/meet\/sir-flop#draw=Sir-Flop_green,/);
assert.ok((await call({ name: "Visit my site", lines: [{ colour: "green", points }] })).isError);
assert.ok((await call({ name: "Pickle", lines: [{ colour: "green", points: [5, 5, 5, 5] }] })).isError);
console.log("ok: creatures drawn by AIs");
