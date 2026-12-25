// Checks the parts that would quietly ruin the game: drawings read wrong, creatures that never learn, links that lie or crash.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addEyes } from "../public/game/draw.js";
import { grade, teach } from "../public/game/learn.js";
import { NAMES, pack, simplify, unpack } from "../public/game/link.js";
import { buildRig, sort } from "../public/game/rig.js";
import { RIVALS } from "../public/game/rivals.js";
import { Runner, brainSize } from "../public/game/sim.js";
import { PLACES, dayNumber, makeWorld, placeFor } from "../public/game/worlds.js";

const oval = (x, y, rx, ry) => ({ c: 0, p: simplify(Array.from({ length: 27 }, (_, i) => [x + rx * Math.cos((i / 26) * 6.28), y + ry * Math.sin((i / 26) * 6.28)]).flat()) });
const line = (...p) => ({ c: 1, p });
const draw = (...lines) => ({ lines, eyes: [] });
const dog = draw(oval(470, 430, 220, 120), oval(780, 330, 100, 85), line(330, 520, 300, 640, 330, 780), line(430, 545, 420, 660, 440, 780), line(570, 540, 590, 660, 560, 780), line(640, 510, 670, 640, 650, 780));
const stick = draw(oval(500, 220, 80, 80), line(500, 300, 505, 450, 500, 580), line(330, 400, 500, 420, 680, 390), line(400, 830, 440, 700, 500, 580, 560, 700, 610, 830));

// Drawings are understood.
assert.equal(sort(dog).limbs.length, 4, "a dog has four legs, and its head is part of the body");
assert.equal(sort(dog).welds.length, 1);
assert.equal(sort(stick).limbs.length, 4, "a stick figure has two arms and two legs, even when each pair is one line");
assert.equal(sort(draw(line(200, 600, 300, 540, 400, 600, 500, 540, 600, 600, 700, 540, 800, 600))).limbs.length, 2, "a wiggly line is a snake");
assert.equal(buildRig(draw(oval(500, 500, 180, 160))).squish, true, "a blob moves like jelly");
assert.equal(buildRig(draw(line(500, 500, 505, 505))), null, "a dot is not a creature");

// Nothing a child can draw should break it: scribbles, straight lines, dots, everything on one spot.
let s = 1;
const random = () => ((s = (s * 48271) % 2147483647) / 2147483647);
for (let i = 0; i < 150; i++) {
  const lines = Array.from({ length: 1 + Math.floor(random() * 10) }, () => {
    let x = random() * 1000, y = random() * 1000;
    const spread = 5 + random() * 300;
    return { c: 0, p: simplify(Array.from({ length: 1 + Math.floor(random() * 25) }, () => [(x += (random() - 0.5) * spread), (y += (random() - 0.5) * spread)]).flat()) };
  });
  const rig = buildRig(draw(...lines));
  if (!rig) continue;
  const brain = Array.from({ length: brainSize(rig) }, () => random() * 2 - 1);
  const d = new Runner(rig, brain, makeWorld(placeFor(i))).run(4);
  assert.ok(Number.isFinite(d) && Math.abs(d) < 60, `scribble ${i} went ${d}`);
}

// They learn, and a creature in a link runs exactly the race it ran at home.
for (const [name, drawing] of Object.entries({ dog, stick })) {
  const rig = buildRig(drawing), world = makeWorld("snow");
  const brain = teach(rig, world, { seed: 3, rounds: 20 });
  const home = new Runner(rig, brain, world).run(20, [400, 1200]);
  assert.ok(home > 3, `${name} only learned to go ${home}`);
  const score = (b) => { const r = new Runner(rig, b, world); return grade(r, r.run(20, [], 4), rig); };
  assert.ok(score(teach(rig, world, { seed: 4, brain, rounds: 3 })) >= score(brain), `practice made ${name} worse`);
  const got = unpack(pack({ drawing, brain, hops: [400, 1200], place: "snow", name: NAMES[5] }));
  assert.equal(new Runner(buildRig(got.drawing), got.brain, makeWorld(got.place)).run(20, got.hops), home);
}

// A snake drawn to the very edge gets eyes that still fit in a link.
for (const p of [[60, 500, 300, 460, 600, 540, 986, 500], [500, 900, 520, 500, 480, 200, 500, 14], [300, 40, 200, 20, 100, 15, 14, 14]]) {
  const plain = draw(line(...p)), rig = buildRig(plain), drawing = addEyes(plain, rig);
  assert.ok(unpack(pack({ drawing, brain: Array(brainSize(rig)).fill(0), hops: [], place: "ice", name: "Pebble" })), "a snake at the edge can be sent");
}

// Links from strangers: anything odd is refused, and nothing throws.
const good = pack({ drawing: dog, brain: Array(33).fill(0.5), hops: [], place: "moon", name: "Noodle" });
assert.ok(unpack(good));
for (const bad of ["", "A", "<script>", good.slice(0, 40), "_".repeat(300), "A".repeat(9000)]) assert.equal(unpack(bad), null);
for (let i = 0; i < 400; i++) {
  const letters = [...good];
  letters[Math.floor(random() * letters.length)] = "ABCxyz019-_"[Math.floor(random() * 11)];
  const got = unpack(letters.join(""));
  if (got) buildRig(got.drawing);
}

// Every place has a house creature that can really run there.
for (const place of Object.keys(PLACES)) {
  const r = RIVALS[place], rig = buildRig(r.drawing);
  assert.ok(NAMES.includes(r.name), `${r.name} can travel in a link`);
  // It gets faster each time it is beaten.
  const [start, mid, champ] = [r.start, r.brain, r.champ].map((brain) => {
    assert.equal(brain.length, brainSize(rig));
    return new Runner(rig, brain, makeWorld(place)).run(20);
  });
  assert.ok(start > 5, `${r.name} gets somewhere on ${place}`);
  assert.ok(mid > start * 1.2 && champ > mid * 1.1, `${r.name} improves on ${place}: ${start}, ${mid}, ${champ}`);
}
assert.equal(placeFor(dayNumber(new Date(2026, 11, 24, 9))), "roofs");
assert.equal(placeFor(dayNumber(new Date(2026, 11, 25, 0, 1))), "snow");
assert.ok(PLACES[placeFor(-3)]);
// The learning page promises these four distances in its text.
{
  const { drawing, runs } = JSON.parse(readFileSync(new URL("../public/learn/lesson.json", import.meta.url), "utf8"));
  const rig = buildRig(drawing), far = runs.map((r) => new Runner(rig, Float64Array.from(r.brain), makeWorld("snow")).run(20));
  assert.deepEqual(far, runs.map((r) => r.d), "lesson.json is out of date: node scripts/lesson.mjs");
  assert.ok(far.every((d, i) => i === 0 || d > far[i - 1]), "more practice should go further");
}

console.log("game: ok");
