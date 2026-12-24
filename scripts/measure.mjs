// How well do ordinary drawings do? Run it before and after touching the physics, the learning or a place:
//   node scripts/measure.mjs roofs snow
// Watch the worst quarter most: a creature that goes nowhere is a child who doesn't come back.
import { simplify } from "../public/game/link.js";
import { teach } from "../public/game/learn.js";
import { buildRig } from "../public/game/rig.js";
import { Runner } from "../public/game/sim.js";
import { PLACES, makeWorld } from "../public/game/worlds.js";

const oval = (x, y, rx, ry) => ({ c: 0, p: simplify(Array.from({ length: 27 }, (_, i) => [x + rx * Math.cos((i / 26) * 6.28), y + ry * Math.sin((i / 26) * 6.28)]).flat()) });
const line = (...p) => ({ c: 1, p });
const DRAWINGS = {
  dog: [oval(470, 430, 220, 120), oval(780, 330, 100, 85), line(330, 520, 300, 640, 330, 780), line(430, 545, 420, 660, 440, 780), line(570, 540, 590, 660, 560, 780), line(640, 510, 670, 640, 650, 780), line(255, 400, 170, 330, 130, 220)],
  horse: [oval(450, 470, 240, 110), line(640, 400, 700, 300, 720, 230), oval(760, 170, 95, 75), ...[270, 400, 520, 640].map((x) => line(x, 560, x - 20, 660, x + 10, 790)), line(215, 440, 130, 380, 90, 280)],
  person: [oval(500, 350, 110, 150), line(460, 490, 440, 620, 470, 780), line(540, 490, 560, 620, 540, 780), line(400, 330, 300, 420, 260, 400), line(600, 330, 700, 420, 740, 400)],
  stick: [oval(500, 220, 80, 80), line(500, 300, 505, 450, 500, 580), line(330, 400, 500, 420, 680, 390), line(400, 830, 440, 700, 500, 580, 560, 700, 610, 830)],
  hopper: [oval(500, 350, 120, 110), line(500, 450, 520, 600, 480, 760)],
  snake: [line(200, 600, 300, 540, 400, 600, 500, 540, 600, 600, 700, 540, 800, 600)],
  blob: [oval(500, 500, 180, 160)],
};
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
for (const place of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PLACES)) {
  const world = makeWorld(place), all = [], words = [], lean = [];
  for (const [name, lines] of Object.entries(DRAWINGS)) {
    const rig = buildRig({ lines, eyes: [] }), far = [];
    for (let seed = 1; seed <= 3; seed++) {
      const run = new Runner(rig, teach(rig, world, { seed: seed * 91 }), world);
      far.push(run.run(20));
      if (!rig.squish) lean.push(run.lean);
    }
    all.push(...far);
    words.push(`${name} ${far.map((d) => d.toFixed(0)).join("/")}`);
  }
  all.sort((a, b) => a - b);
  console.log(`${place.padEnd(7)} average ${mean(all).toFixed(1)} m, worst quarter ${mean(all.slice(0, Math.ceil(all.length / 4))).toFixed(1)} m, lean ${mean(lean).toFixed(2)} | ${words.join(", ")}`);
}
