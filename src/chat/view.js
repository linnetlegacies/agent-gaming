// The creature, live inside a chat. Apps that show MCP Apps put this page in a sealed frame next to the conversation:
// it can't load or send anything, has no workers, and only talks to the app around it. node scripts/chat.mjs packs it into packed.js.
import { COLOURS, fromWords, toWords } from "../../public/game/ask.js";
import { addEyes, buildSkin, drawCreature, paintDrawing } from "../../public/game/draw.js";
import { ROUNDS, lesson } from "../../public/game/learn.js";
import { pack } from "../../public/game/link.js";
import { buildRig, sort } from "../../public/game/rig.js";
import { drawScene, drawWeather } from "../../public/game/scene.js";
import { DT, RUN_SECONDS, Runner } from "../../public/game/sim.js";
import { PLACES, dayNumber, makeWorld, placeFor } from "../../public/game/worlds.js";

const $ = (id) => document.getElementById(id);
const canvas = $("stage"), ctx = canvas.getContext("2d");
const LAST = Math.round(RUN_SECONDS / DT);
const place = placeFor(dayNumber()), world = makeWorld(place);
document.documentElement.style.setProperty("--text", world.look.text);
const say = (big, small = "") => { $("big").textContent = big; $("say").textContent = small; };
const only = (...ids) => { for (const id of ["wake", "rival", "again", "link"]) $(id).hidden = !ids.includes(id); };

// ------------------------------------------------------------- talking to the app around us
const waiting = new Map();
let asked = 0;
const send = (message) => parent.postMessage({ jsonrpc: "2.0", ...message }, "*");
const ask = (method, params) => new Promise((yes, no) => {
  waiting.set(++asked, { yes, no });
  send({ id: asked, method, params });
});
const hear = {
  "ui/notifications/tool-input-partial": ({ arguments: a }) => { if (mode === "draw") sketch(a); },
  "ui/notifications/tool-input": ({ arguments: a }) => arrive(a),
  "ui/notifications/tool-result": (r) => { if (r?.isError) broken(); },
  "ui/notifications/tool-cancelled": () => { if (mode === "draw") say("The drawing stopped.", "Ask for another creature to try again."); },
  "ui/notifications/host-context-changed": fit,
};
addEventListener("message", ({ source, data }) => {
  if (source !== parent || data?.jsonrpc !== "2.0") return;
  if (data.method) {
    hear[data.method]?.(data.params ?? {});
    if (data.id !== undefined) send(data.method === "ping" || data.method === "ui/resource-teardown" ? { id: data.id, result: {} } : { id: data.id, error: { code: -32601, message: "Not found" } });
  } else if (waiting.has(data.id)) {
    const { yes, no } = waiting.get(data.id);
    waiting.delete(data.id);
    data.error ? no(new Error(data.error.message)) : yes(data.result);
  }
});
const TALL = 420;
let tall = 0;
function fit(context) {
  const box = context?.containerDimensions;
  if (box?.height) document.body.style.setProperty("--tall", "100vh");
  else if (box) document.body.style.setProperty("--tall", `${Math.max(260, Math.min(TALL, box.maxHeight ?? TALL))}px`);
  tellSize();
}
function tellSize() {
  const height = document.body.offsetHeight;
  if (height === tall) return;
  tall = height;
  send({ method: "ui/notifications/size-changed", params: { width: innerWidth, height } });
}

// ------------------------------------------------------------- the creature
let mode = "draw"; // draw, ready, learn, run, end
let name = "", drawing = { lines: [], eyes: [] }, seen = null;
let rig, skin, brain, run, link, steps = 0, spare = 0;
let school = null; // the lesson going on

// Lines appear while the AI is still writing them. Half-written ones are left out until they make sense.
function sketch(a) {
  const lines = [];
  for (const l of Array.isArray(a?.lines) ? a.lines : []) {
    const p = (Array.isArray(l?.points) ? l.points : []).filter(Number.isFinite).map((v) => Math.max(0, Math.min(1000, v)));
    if (p.length % 2) p.pop();
    if (p.length >= 4) lines.push({ c: Math.max(0, COLOURS.indexOf(l.colour)), p });
  }
  drawing = { lines, eyes: [] };
}
function broken() {
  mode = "broken";
  drawing = { lines: [], eyes: [] };
  only();
  say("That drawing didn’t make a creature.", "Ask for another one.");
}
function arrive(a) {
  if (mode !== "draw") return;
  let got = null;
  try { got = fromWords(toWords(a.name, a.lines.map((l) => ({ c: COLOURS.indexOf(l.colour), p: l.points })))); } catch {}
  if (!got?.name) return broken();
  name = got.name;
  rig = buildRig(got.drawing);
  drawing = addEyes(got.drawing, rig);
  seen = sort(drawing);
  skin = buildSkin(drawing, rig);
  mode = "ready";
  say(`${name} can’t walk yet.`, "It has to teach itself, by trying more than a thousand times.");
  only("wake");
}

const SAY = ["This is its very first try.", "It keeps trying, and remembers what worked.", "Every try is a little different.", "Getting the hang of it.", "Nearly there."];
$("wake").addEventListener("click", () => {
  if (mode !== "ready") return;
  // The same drawing learns the same way every time it's opened.
  let seed = 7;
  for (const l of drawing.lines) for (const v of l.p) seed = (Math.imul(seed, 31) + v) >>> 0;
  school = { steps: lesson(rig, world, { seed: seed % 1e6 }), news: [], scene: -1, t: 0 };
  mode = "learn";
  only();
  say("1 try", SAY[0]);
});
// Which round each scene shows, so you see the real progress however fast the device is. The last one waits for the end.
const PLAN = [0, 0.1, 0.3, 0.6, 1];
function learnFrame(dt) {
  const { news } = school, until = performance.now() + 9; // leaves room to paint a smooth picture
  while (!news.at(-1)?.done && performance.now() < until) {
    const { value } = school.steps.next();
    if (value) news.push(value);
  }
  school.t += dt;
  if (school.scene < 0 || school.t > 2.8) {
    const next = school.scene + 1, last = news.at(-1);
    if (next === PLAN.length) return perform();
    const now = next === PLAN.length - 1 ? last?.done && last : news[Math.round(PLAN[next] * (ROUNDS - 1))];
    if (now) {
      school.scene = next;
      school.t = steps = 0;
      // An ordinary first try, not the best one, because that is what a first try is like.
      run = new Runner(rig, next ? now.best : now.all[Math.floor(now.all.length * 0.7)].brain, world);
      say(next ? `${now.tries.toLocaleString("en-US")} tries` : "1 try", SAY[next]);
    }
  }
  if (run) move(dt);
}
function perform() {
  brain = Array.from(school.news.at(-1).best);
  mode = "run";
  $("words").setAttribute("aria-live", "off"); // or a screen reader would read out every metre
  steps = 0;
  run = new Runner(rig, brain, world);
  only();
}
const metres = (d) => `${Math.max(0, d).toFixed(1)} m`;
function move(dt) {
  spare = Math.min(spare + dt, 0.1);
  for (; spare >= DT && steps < LAST; spare -= DT, steps++) run.step();
}
function runFrame(dt) {
  move(dt);
  say(metres(run.distance), `${name} on ${PLACES[place].name}. ${Math.ceil((LAST - steps) * DT)} seconds left.`);
  if (steps < LAST) return;
  const far = metres(run.distance), tries = school.news.at(-1).tries.toLocaleString("en-US");
  link = `https://agentgaming.app/race/${name.toLowerCase().replaceAll(" ", "-")}/${Math.max(0, run.distance).toFixed(1)}?chat#r=${pack({ drawing, brain, hops: [], place, name })}`;
  mode = "end";
  $("words").removeAttribute("aria-live");
  say(`${name} ran ${far}!`, `It took ${tries} tries to learn. Can a creature you draw go further?`);
  only("rival", "again");
  // So the AI knows how its creature did. Nothing here was typed by anyone.
  ask("ui/update-model-context", { content: [{ type: "text", text: `${name} taught itself to walk in ${tries} tries and ran ${far} on ${PLACES[place].name} in 20 seconds. The person can now draw a creature to beat it.` }] }).catch(() => {});
}
$("again").addEventListener("click", perform);
$("rival").addEventListener("click", async () => {
  try {
    const answer = await ask("ui/open-link", { url: link });
    if (answer?.isError) throw new Error("not opened");
  } catch {
    // Some apps don't open links. Then the address can be copied by hand.
    $("link").value = link;
    only("link", "rival", "again");
    say("Open this address to draw your own.");
    $("link").select();
  }
});

// ------------------------------------------------------------- one frame
const cam = { x: 0, y: 0, z: 60, w: 0, h: 0, line: 0, low: true };
let then = 0, clock = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - then) / 1000));
  then = now;
  clock += dt;
  if (mode === "learn") learnFrame(dt);
  else if (mode === "run") runFrame(dt);

  const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  cam.w = w; cam.h = h; cam.line += (h * (mode === "end" ? 0.72 : 0.8) - cam.line) * (cam.line ? Math.min(1, dt * 7) : 1); { const z = Math.min(w / 5.2, h / (mode === "end" ? 6.2 : 5.4)); cam.z += (z - cam.z) * (run ? Math.min(1, dt * 7) : 1); } // stands back at the end, so a tall one stays under the words
  const x = run ? run.cx + 0.4 : 0;
  cam.x += (x - cam.x) * (run && steps > 1 ? 1 - Math.exp(-dt * 6) : 1);
  cam.y = world.groundAt(cam.x);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScene(ctx, world, cam, clock);
  if (run) {
    ctx.save();
    ctx.translate(w / 2, cam.line);
    ctx.scale(cam.z, cam.z);
    ctx.translate(-cam.x, -cam.y);
    drawCreature(ctx, skin, run, { dt });
    ctx.restore();
  }
  drawWeather(ctx, world, cam, clock);
  if (!run) paper(w, h);
  requestAnimationFrame(frame);
}
function paper(w, h) {
  const top = $("words").offsetHeight + 24, side = Math.min(w - 40, h - top - (mode === "ready" ? 76 : 20)), left = (w - side) / 2;
  if (side < 40) return;
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.roundRect(left, top, side, side, 18); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.rect(left, top, side, side); ctx.clip();
  ctx.translate(left, top);
  ctx.scale(side / 1000, side / 1000);
  paintDrawing(ctx, drawing, seen);
  ctx.restore();
}

requestAnimationFrame(frame);
ask("ui/initialize", { protocolVersion: "2026-01-26", appInfo: { name: "scribble-stampede", version: "1.1.0" }, appCapabilities: { availableDisplayModes: ["inline"] } })
  .then((answer) => { send({ method: "ui/notifications/initialized" }); fit(answer?.hostContext); tellSize(); })
  .catch(() => say("This app couldn’t show the creature.", "Use the link instead."));
