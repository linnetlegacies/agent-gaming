// Makes public/learn/lesson.json: one creature after four amounts of practice, all from one lesson. node scripts/lesson.mjs
import { writeFileSync } from "node:fs";
import { addEyes } from "../public/game/draw.js";
import { teach } from "../public/game/learn.js";
import { simplify } from "../public/game/link.js";
import { buildRig } from "../public/game/rig.js";
import { Runner } from "../public/game/sim.js";
import { makeWorld } from "../public/game/worlds.js";

const oval = (x, y, rx, ry) => ({ c: 3, p: simplify(Array.from({ length: 27 }, (_, i) => [x + rx * Math.cos((i / 26) * 6.28), y + ry * Math.sin((i / 26) * 6.28)]).flat()) });
const leg = (x) => ({ c: 3, p: [x, 530, x - 20, 650, x + 5, 780] });
let drawing = { lines: [oval(470, 430, 220, 120), oval(780, 330, 100, 85), ...[310, 420, 540, 640].map(leg)], eyes: [] };
const rig = buildRig(drawing), world = makeWorld("snow"), rounds = [];
drawing = addEyes(drawing, rig);
teach(rig, world, { seed: 102 }, (r) => rounds.push(r));
const first = rounds[0], end = rounds.at(-1);
// The first is an ordinary try from the opening round. The others are the best so far.
const runs = [[1, first.all[Math.floor(first.all.length / 2)].brain], ...[first, rounds[7], end].map((r) => [r.tries, r.best])]
  .map(([tries, brain]) => ({ tries, brain: Array.from(brain), d: new Runner(rig, brain, world).run(20) }));
writeFileSync(new URL("../public/learn/lesson.json", import.meta.url), JSON.stringify({ drawing, runs }));
console.log(runs.map((r) => `${r.tries} tries: ${r.d.toFixed(1)} m`).join("\n"));
