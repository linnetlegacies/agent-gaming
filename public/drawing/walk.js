// The drawing in the photo, running in the snow. The same code as the game, going round and round.
import { buildSkin, drawCreature } from "../game/draw.js";
import { cutOut, load } from "../game/photo.js";
import { buildRig } from "../game/rig.js";
import { drawScene } from "../game/scene.js";
import { DT, RUN_SECONDS, Runner } from "../game/sim.js";
import { makeWorld } from "../game/worlds.js";
import demo from "./demo.js";

const { drawing } = demo, brain = Float64Array.from(demo.brain);
const canvas = document.getElementById("walk"), ctx = canvas.getContext("2d");
const world = makeWorld("snow"), rig = buildRig(drawing), skin = buildSkin(drawing, rig);
await load(drawing.photo);
skin.cut = () => cutOut(drawing, rig);
skin.paper = drawing.photo.n;
let run = new Runner(rig, brain, world), last = 0, spare = 0, seen = true;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

function paint(dt, time) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const x = run.cx + 0.3, cam = { x, y: world.groundAt(x), z: w / 4.6, w, h, line: h * 0.76, words: true };
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScene(ctx, world, cam, time);
  ctx.save();
  ctx.translate(w / 2, cam.line);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  drawCreature(ctx, skin, run, { dt });
  ctx.restore();
}
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (seen && !calm.matches) {
    for (spare += dt; spare >= DT; spare -= DT) run.step();
    if (run.t > RUN_SECONDS) run = new Runner(rig, brain, world);
    paint(dt, now / 1000);
  }
  requestAnimationFrame(frame);
}
for (let i = 0; i < 200; i++) run.step();
paint(0, 0);
new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(canvas);
addEventListener("resize", () => paint(0, 0));
requestAnimationFrame(frame);
