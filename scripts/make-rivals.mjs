// Draws and trains the house creatures in public/game/rivals.js. Run it after changing a place, a creature or the physics:
//   node scripts/make-rivals.mjs            all of them
//   node scripts/make-rivals.mjs roofs ice  only these places
// Each place trains on its own core.
import { existsSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { addEyes } from "../public/game/draw.js";
import { simplify } from "../public/game/link.js";
import { teach } from "../public/game/learn.js";
import { buildRig } from "../public/game/rig.js";
import { Runner } from "../public/game/sim.js";
import { FLAT, makeWorld } from "../public/game/worlds.js";

const [ORANGE, YELLOW, GREEN, BLUE, PURPLE, PINK, BLACK] = [0, 1, 2, 3, 4, 5, 6];
const oval = (c, x, y, rx, ry, turn = 0) => {
  const p = [];
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 2, dx = rx * Math.cos(a), dy = ry * Math.sin(a);
    p.push(x + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn));
  }
  return { c, p };
};
const line = (c, ...p) => ({ c, p });

// goal is roughly how far it should run once it has practised: far enough to be a race, near enough that a good drawing wins.
// You meet it before that, when it is just starting (EASY of the goal), and last at its best (up to HARD of the goal, or top).
const EASY = 0.5, HARD = 1.6;
const CREATURES = {
  roofs: { name: "Sprocket", goal: 19, eyes: [[752, 262, 30], [806, 256, 27]], lines: [
    oval(ORANGE, 470, 480, 210, 105), oval(ORANGE, 770, 285, 92, 70, 0.25), line(ORANGE, 640, 420, 690, 350, 715, 320),
    line(BLACK, 740, 225, 715, 150, 660, 95), line(BLACK, 790, 215, 830, 140, 890, 105),
    line(BLUE, 330, 550, 300, 660, 330, 800), line(BLUE, 420, 580, 430, 690, 405, 800), line(BLUE, 540, 578, 560, 690, 535, 800), line(BLUE, 620, 550, 655, 660, 630, 800)] },
  snow: { name: "Dumpling", goal: 16, eyes: [[520, 260, 38], [610, 255, 35]], lines: [
    oval(BLACK, 500, 420, 170, 250), line(BLACK, 420, 420, 500, 380, 590, 420, 590, 540, 500, 610, 415, 540, 420, 420), line(YELLOW, 640, 310, 710, 335, 645, 355),
    line(YELLOW, 440, 650, 430, 760, 500, 775), line(YELLOW, 570, 645, 590, 760, 660, 770), line(BLACK, 340, 380, 250, 480, 235, 590), line(BLACK, 665, 420, 750, 500, 780, 600)] },
  bouncy: { name: "Queen Hop", goal: 23, top: 32, eyes: [[430, 330, 46], [590, 325, 46]], lines: [
    oval(GREEN, 510, 450, 190, 125), oval(PINK, 510, 500, 80, 30), line(GREEN, 350, 510, 210, 420, 180, 600, 280, 760, 180, 775), line(GREEN, 670, 510, 800, 430, 830, 600, 730, 760, 850, 775),
    line(GREEN, 430, 565, 400, 680, 440, 760), line(GREEN, 590, 565, 625, 680, 590, 760)] },
  moon: { name: "Moonpie", goal: 24, eyes: [[500, 300, 62]], lines: [
    oval(PURPLE, 500, 350, 190, 170), line(PINK, 430, 185, 380, 90, 330, 70), line(PINK, 570, 185, 620, 90, 675, 70),
    line(PURPLE, 370, 480, 270, 620, 300, 790), line(PURPLE, 500, 525, 520, 660, 490, 790), line(PURPLE, 630, 480, 740, 620, 700, 790)] },
  logs: { name: "Twiglet", goal: 20, eyes: [[790, 420, 32], [848, 425, 29]], lines: [
    oval(PINK, 440, 520, 300, 80), oval(PINK, 800, 450, 88, 80), line(BLACK, 780, 365, 770, 290), line(BLACK, 830, 370, 860, 300),
    ...[0, 1, 2, 3, 4, 5].map((i) => line(PURPLE, 200 + i * 95, 590, 185 + i * 98 + (i % 2) * 20, 660, 200 + i * 98, 740))] },
  ice: { name: "Clompers", goal: 18, eyes: [[430, 330, 34], [560, 330, 34]], lines: [
    oval(ORANGE, 500, 480, 230, 120), line(ORANGE, 430, 370, 430, 345), line(ORANGE, 560, 370, 560, 345),
    line(ORANGE, 300, 440, 180, 350, 200, 230, 280, 210), line(ORANGE, 700, 440, 820, 350, 800, 230, 720, 210),
    line(ORANGE, 330, 560, 200, 600, 170, 740), line(ORANGE, 420, 590, 350, 660, 340, 760), line(ORANGE, 580, 590, 650, 660, 660, 760), line(ORANGE, 670, 560, 800, 600, 830, 740)] },
  hill: { name: "Radish", goal: 17, eyes: [[770, 330, 28], [822, 326, 26]], lines: [
    oval(BLUE, 470, 470, 220, 130), oval(BLUE, 780, 350, 90, 75), line(BLUE, 660, 420, 700, 390), line(YELLOW, 750, 280, 700, 200, 620, 190), line(YELLOW, 800, 275, 790, 190, 720, 150),
    line(BLUE, 330, 575, 310, 680, 330, 790), line(BLUE, 420, 597, 430, 700, 415, 790), line(BLUE, 560, 595, 570, 700, 560, 790), line(BLUE, 640, 560, 670, 680, 650, 790), line(BLUE, 255, 440, 180, 400, 150, 330)] },
  slide: { name: "Bumble", goal: 27, eyes: [[455, 440, 48], [575, 435, 46]], lines: [
    oval(YELLOW, 510, 480, 185, 180), line(BLACK, 440, 560, 510, 600, 590, 555),
    ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.047 + 0.5, x = Math.cos(a), y = Math.sin(a); return line(GREEN, 510 + x * 182, 480 + y * 178, 510 + x * 260, 480 + y * 255, 510 + x * 330 - y * 30, 480 + y * 325 + x * 30); })] },
  stairs: { name: "Professor Knees", goal: 18, top: 24, eyes: [[690, 150, 28], [742, 146, 26]], lines: [
    oval(PURPLE, 440, 440, 180, 115), line(PURPLE, 580, 380, 640, 290, 660, 215), oval(PURPLE, 700, 165, 78, 60), line(YELLOW, 770, 170, 840, 195, 768, 205),
    line(PINK, 270, 400, 190, 340, 150, 370), line(PINK, 265, 430, 170, 420, 130, 470),
    line(YELLOW, 400, 550, 350, 660, 400, 800, 460, 805), line(YELLOW, 490, 550, 530, 660, 500, 800, 565, 805)] },
  beach: { name: "Pebble", goal: 15, eyes: [[800, 440, 28], [850, 436, 26]], lines: [
    oval(GREEN, 470, 470, 260, 170), line(YELLOW, 330, 440, 400, 370, 480, 440, 400, 510, 330, 440), line(YELLOW, 500, 440, 570, 370, 640, 440, 570, 510, 500, 440),
    oval(YELLOW, 815, 465, 88, 66), line(YELLOW, 300, 610, 270, 690, 290, 760), line(YELLOW, 420, 638, 420, 710, 400, 770), line(YELLOW, 530, 638, 550, 710, 530, 770), line(YELLOW, 640, 610, 680, 690, 660, 760)] },
};

// One house creature, trained for its place: { name, drawing, start, brain, champ, stroll }.
function train(place) {
  const c = CREATURES[place];
  const lines = c.lines.map((l) => ({ c: l.c, p: simplify(l.p) }));
  const drawing = addEyes({ lines, eyes: c.eyes }, null);
  const rig = buildRig(drawing), world = makeWorld(place);
  // Look at every stage of learning, and keep the ones that run about as far as they should while staying on their feet.
  const pick = (goal) => ({ goal, off: Infinity });
  const start = pick(c.goal * EASY), champ = pick(c.top ?? c.goal * HARD);
  let best = pick(c.goal);
  for (let seed = 1; seed <= 6; seed++) {
    const mid = pick(c.goal);
    teach(rig, world, { seed: seed * 101 }, ({ best: brain }) => {
      const run = new Runner(rig, brain, world);
      const d = run.run(20);
      for (const p of [start, mid, champ]) {
        const off = Math.abs(d - p.goal) / p.goal + run.lean;
        if (off < p.off) Object.assign(p, { off, d, lean: run.lean, brain: Array.from(brain) });
      }
    });
    if (best.off >= 0.12 && mid.off < best.off) best = mid;
  }
  // A calm walk on flat ground, for the front page. It has to stay upright.
  let calm = null;
  for (let seed = 1; seed <= 4; seed++) teach(rig, FLAT, { seed: seed * 37 }, ({ best: brain }) => {
    const run = new Runner(rig, brain, FLAT);
    let lean = 0;
    for (let i = 0; i < 24 * 240; i++) { run.step(); lean += Math.abs(run.s) + (run.c < 0.5 ? 1 : 0); }
    const off = Math.abs(run.distance - 26) / 26 + (lean / (24 * 240)) * 4;
    if (!calm || off < calm.off) calm = { off, d: run.distance, brain: Array.from(brain) };
  });
  const say = [start, best, champ].map((p) => `${p.d.toFixed(1)} (goal ${p.goal.toFixed(0)}, lean ${p.lean.toFixed(2)})`).join(", ");
  return {
    rival: { name: c.name, drawing, start: start.brain, brain: best.brain, champ: champ.brain, ...(calm.off < 1.6 && { stroll: calm.brain }) }, // the clumsy ones only race
    said: `${place} ${c.name}, limbs ${rig.limbs}, runs ${say} | stroll ${calm.d.toFixed(1)} ${calm.off.toFixed(2)}`,
  };
}

if (!isMainThread) parentPort.postMessage(train(workerData));
else {
  const file = new URL("../public/game/rivals.js", import.meta.url);
  const old = existsSync(file) ? (await import(file)).RIVALS : {};
  const only = process.argv.slice(2), queue = Object.keys(CREATURES).filter((p) => !only.length || only.includes(p));
  const next = async () => {
    for (let place; (place = queue.shift()); ) {
      const { rival, said } = await new Promise((done, fail) => new Worker(fileURLToPath(import.meta.url), { workerData: place }).once("message", done).once("error", fail));
      old[place] = rival;
      console.log(said);
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, next));
  const RIVALS = Object.fromEntries(Object.keys(CREATURES).filter((p) => old[p]).map((p) => [p, old[p]]));
  writeFileSync(file, `// Made by scripts/make-rivals.mjs. Don't edit by hand.\nexport const RIVALS = ${JSON.stringify(RIVALS)};\n`);
}
