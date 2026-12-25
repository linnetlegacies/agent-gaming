// One creature, four amounts of practice, side by side. The brains in lesson.json came from one real lesson in the game (seed 102, Fresh snow).
import { buildSkin, drawCreature } from "../game/draw.js";
import { buildRig } from "../game/rig.js";
import { drawScene } from "../game/scene.js";
import { DT, RUN_SECONDS, Runner } from "../game/sim.js";
import { makeWorld } from "../game/worlds.js";

const { drawing, runs } = await (await fetch("/learn/lesson.json")).json();
const world = makeWorld("snow"), rig = buildRig(drawing), LAST = Math.round(RUN_SECONDS / DT);
const go = document.getElementById("go"), say = document.getElementById("say");
const metres = (d) => (d < -0.05 ? `${(-d).toFixed(1)} m backwards` : `${Math.max(0, d).toFixed(1)} m`);
const lanes = runs.map(({ tries, brain }) => {
  const el = document.getElementById("lanes").appendChild(document.createElement("figure"));
  const canvas = el.appendChild(document.createElement("canvas"));
  canvas.setAttribute("aria-hidden", "true");
  const cap = el.appendChild(document.createElement("figcaption"));
  const name = cap.appendChild(document.createElement("b")), far = cap.appendChild(document.createElement("span"));
  name.textContent = tries === 1 ? "1 try" : `${tries.toLocaleString("en-US")} tries`;
  return { canvas, ctx: canvas.getContext("2d"), brain: Float64Array.from(brain), skin: buildSkin(drawing, rig), far, name: name.textContent };
});
let n = LAST, last = 0;
const reset = () => { for (const l of lanes) l.run = new Runner(rig, l.brain, world); };

function paint(l, dt, time) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = l.canvas.clientWidth, h = l.canvas.clientHeight;
  if (l.canvas.width !== Math.round(w * dpr) || l.canvas.height !== Math.round(h * dpr)) { l.canvas.width = Math.round(w * dpr); l.canvas.height = Math.round(h * dpr); }
  const x = l.run.cx + 0.6, cam = { x, y: world.groundAt(x), z: h / 3.1, w, h, line: h * 0.72, words: true }, { ctx } = l;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScene(ctx, world, cam, time);
  ctx.save();
  ctx.translate(w / 2, cam.line);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  drawCreature(ctx, l.skin, l.run, { dt });
  ctx.restore();
}
const paintAll = (dt, time) => lanes.forEach((l) => paint(l, dt, time));

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  for (let i = Math.round(dt / DT); i > 0 && n < LAST; i--, n++) for (const l of lanes) l.run.step();
  paintAll(dt, now / 1000);
  for (const l of lanes) l.far.textContent = metres(l.run.distance);
  if (n < LAST) {
    say.textContent = `${Math.ceil((LAST - n) * DT)} seconds left`;
    return requestAnimationFrame(frame);
  }
  say.textContent = `Same body every time. After ${lanes[0].name} it went ${lanes[0].far.textContent}. After ${lanes[3].name} it went ${lanes[3].far.textContent}.`;
  go.textContent = "Run them again";
  go.disabled = false;
}
go.addEventListener("click", () => {
  reset();
  n = 0;
  go.disabled = true;
  if (innerWidth <= 560) document.getElementById("lanes").scrollIntoView(); // a phone only just fits all four
  last = performance.now();
  requestAnimationFrame(frame);
  try {
    if (!navigator.webdriver && !JSON.parse(localStorage.getItem("ag-visits"))?.skip) fetch("/api/count", { method: "POST", body: "learn", keepalive: true }).catch(() => {});
  } catch {}
});
document.getElementById("print").addEventListener("click", () => print());
reset();
for (const l of lanes) for (let i = 0; i < 60; i++) l.run.step(); // settle on the ground for the first picture
const still = () => { if (n >= LAST) paintAll(0, 0); };
still();
addEventListener("resize", still);
go.disabled = false;
