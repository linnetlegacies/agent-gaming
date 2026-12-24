// The practice yard. Runs beside the page so the page stays smooth.
import { teach } from "./learn.js";
import { buildRig } from "./rig.js";
import { makeWorld } from "./worlds.js";

onmessage = ({ data: { drawing, world, seed, brain, rounds } }) => {
  teach(buildRig(drawing), makeWorld(world), { seed, brain, rounds }, ({ tries, all, best, done }) => {
    // A few of this round's tries, from best to worst, to show on screen.
    const step = Math.max(1, Math.floor(all.length / 11));
    const crowd = all.filter((_, i) => i % step === 0).slice(0, 11).map((t) => Array.from(t.brain));
    postMessage({ tries, best: Array.from(best), crowd, done });
  });
};
