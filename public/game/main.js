// The game: draw, watch it learn, race, share. Physics is in sim.js, drawing-to-creature in rig.js, learning in learn.js.
import { DT, RULES, RUN_SECONDS, Runner, brainSize } from "./sim.js";
import { ROUNDS } from "./learn.js";
import { canFilm, makeFilm } from "./film.js";
import { MAX_LIMBS, PEN, buildRig, sort } from "./rig.js";
import { INKS, addEyes, buildSkin, drawCreature, paintDrawing } from "./draw.js";
import { PLACES, dayNumber, makeWorld, placeFor } from "./worlds.js";
import { HOPS, MAX_EYES, MAX_LINES, NAMES, pack, simplify, unpack } from "./link.js";
import { fromWords } from "./ask.js";
import { cutOut, load, pictureOf, read } from "./photo.js";
import { drawScene, drawWeather } from "./scene.js";
import * as sfx from "./sound.js";
import { RIVALS } from "./rivals.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage"), ctx = stage.getContext("2d");
const paper = $("paper"), pen = paper.getContext("2d");
const LAST = Math.round(RUN_SECONDS / DT);
// The copy on itch.io says where home is. Race links and counts go there. See scripts/itch.mjs.
const AWAY = document.documentElement.dataset.home;
const HOME = AWAY ?? location.origin;
const metres = (d) => `${Math.max(0, d).toFixed(1)} m`;

// ------------------------------------------------------------- what this browser remembers
const SAVE = "ss-creatures";
// Only creatures that still work: anything damaged or out of date is left out. Null if nothing is saved.
function saved() {
  try {
    const list = JSON.parse(localStorage.getItem(SAVE));
    if (Array.isArray(list)) for (const c of list) if (c && c.rules !== RULES) c.best = {}; // it still knows how to walk
    return Array.isArray(list) ? list.filter((c) => { try { return c.id && c.name && c.brains && buildRig(c.drawing); } catch { return false; } }) : null;
  } catch { return null; }
}
let pals = saved() || [];
function remember(c) {
  c.rules = RULES;
  // Read again first: another tab may have saved one since.
  pals = [c, ...(saved() || pals).filter((p) => p.id !== c.id)].slice(0, 12);
  // Pictures of paper drawings are big. If they don't all fit, the oldest go back to being lines.
  for (let list = pals; ; ) {
    try { return localStorage.setItem(SAVE, JSON.stringify(list)); } catch {}
    const old = list.findLastIndex((p) => p.drawing.photo);
    if (old < 0) return;
    list = list.map((p, i) => (i === old ? { ...p, drawing: { lines: p.drawing.lines, eyes: p.drawing.eyes } } : p));
  }
}

// How often each place's house creature has been beaten: 0 to 3 stars. It practises after each defeat and comes back faster.
const STARS = "ss-stars", STAGES = ["start", "brain", "champ"];
let stars = {};
try { stars = JSON.parse(localStorage.getItem(STARS)) || {}; } catch {}
const starsAt = (id) => Math.max(0, Math.min(3, Math.floor(Number(stars[id])) || 0));
const starRow = (n) => "★".repeat(n) + "☆".repeat(3 - n);
function house(id) {
  const stage = Math.min(2, starsAt(id));
  return ready({ ...RIVALS[id], house: true, stage }, RIVALS[id][STAGES[stage]]);
}
// Counts a few button presses, with nothing about who pressed them.
function count(event) {
  try {
    if (navigator.webdriver || JSON.parse(localStorage.getItem("ag-visits"))?.skip) return;
    fetch(`${HOME}/api/count`, { mode: AWAY ? "no-cors" : "same-origin", method: "POST", body: event, keepalive: true }).catch(() => {});
  } catch {}
}

// ------------------------------------------------------------- state
let mode = "draw";
let place = placeFor(dayNumber());
let world = makeWorld(place);
let rival = null; // the creature to beat
let challenge = null; // a race someone sent
let first = null; // player one, while player two draws
let me = null;
let editing = null;
let show = null, race = null, film = null, stroll = null;
const cam = { x: 2, y: 0, z: 80, w: 0, h: 0, line: 0 };

function setMode(m) {
  mode = m;
  document.body.dataset.mode = m;
  $("hud").hidden = !(m === "learn" || m === "race");
  $("track").hidden = m !== "race";
  $("hops").hidden = m !== "race";
  $("hops2").hidden = !(m === "race" && race?.two);
  document.body.classList.toggle("versus", m === "race" && Boolean(race?.two));
  $("result").hidden = m !== "result";
  $("skip").hidden = true;
  if (m === "draw") { refreshDraw(); $("draw").scrollTop = 0; scrollTo(0, 0); }
}
function setPlace(id) {
  place = id;
  world = makeWorld(id);
  document.documentElement.style.setProperty("--text", world.look.text);
  document.querySelector("meta[name=theme-color]").content = world.look.sky;
  rival = challenge && challenge.place === id ? challenge : house(id);
  stroll = null;
}
// A creature with its bones and skin worked out, ready to run.
function ready(c, brain) {
  const rig = buildRig(c.drawing);
  if (!rig || (brain && brain.length !== brainSize(rig))) return null;
  const skin = buildSkin(c.drawing, rig);
  if (c.drawing.photo) { skin.cut = () => cutOut(c.drawing, rig); skin.paper = c.drawing.photo.n; }
  return { ...c, rig, brain, skin };
}

// The house creatures that can walk nicely take turns to cross the front page. The rooftops one runs on its nose.
const WALKERS = Object.values(RIVALS).filter((r) => r.stroll && r !== RIVALS.roofs).map((r) => ready(r, r.stroll));
let walkers = Math.floor(Math.random() * WALKERS.length), walker = null;

// ------------------------------------------------------------- drawing
let photo = null; // the picture of a drawing from paper, if that is what this is
let lines = [], eyes = [], undo = [], ink = 0, eyeTool = false, stroke = null, seen = null, idle = 0;

const HINTS = {
  none: "Start with a body.",
  body: "Now give it legs. Or a tail. Or nine arms.",
  paper: (n) => `${n === 1 ? "1 part" : `${n} parts`} it can move. Draw on any it missed.`,
  legs: (n) => `${n === 1 ? "1 part" : `${n} parts`} it can move. Any more?`,
};
function look() {
  seen = lines.length ? sort({ lines, eyes }) : null;
  $("wake").disabled = !seen;
  $("hint").textContent = !seen ? HINTS.none : seen.limbs.length ? (photo ? HINTS.paper : HINTS.legs)(seen.limbs.length) : HINTS.body;
  $("snap").hidden = Boolean(lines.length || eyes.length || stroke);
  for (const b of $("tools").querySelectorAll("[data-needs]")) b.disabled = !lines.length && !eyes.length;
  paintPaper();
}
function paintPaper() {
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, 1000, 1000);
  if (!lines.length && !eyes.length && !stroke) return sample();
  paintDrawing(pen, { lines: stroke ? [...lines, stroke] : lines, eyes, photo }, seen, pictureOf(photo));
  if (seen) for (const limb of seen.limbs) {
    // A dot where each limb will turn, so you can see that it understood.
    const [x, y] = limb.axis[0];
    pen.beginPath(); pen.arc(x, y, 13, 0, 7); pen.fillStyle = "#fff"; pen.fill();
    pen.lineWidth = 6; pen.strokeStyle = "#23263a"; pen.stroke();
  }
}
// An example that draws itself in grey until you touch the paper.
const SAMPLE = [
  [300, 400, 380, 320, 520, 300, 650, 330, 710, 420, 670, 520, 540, 560, 390, 545, 310, 480, 300, 400],
  [390, 545, 350, 640, 390, 740], [470, 560, 470, 660, 440, 745], [580, 555, 600, 650, 570, 745], [650, 525, 690, 630, 670, 740],
  [300, 410, 220, 350, 200, 260],
];
function sample() {
  const total = 3.2, t = (idle % 5.2) / total;
  pen.strokeStyle = "#d3d8e4";
  pen.lineWidth = PEN;
  pen.lineCap = pen.lineJoin = "round";
  SAMPLE.forEach((p, i) => {
    const part = Math.max(0, Math.min(1, t * SAMPLE.length - i));
    if (!part) return;
    const n = Math.max(2, Math.ceil((p.length / 2) * part));
    pen.beginPath();
    pen.moveTo(p[0], p[1]);
    for (let k = 1; k < n - 1; k++) pen.quadraticCurveTo(p[k * 2], p[k * 2 + 1], (p[k * 2] + p[k * 2 + 2]) / 2, (p[k * 2 + 1] + p[k * 2 + 3]) / 2);
    pen.lineTo(p[n * 2 - 2], p[n * 2 - 1]);
    pen.stroke();
  });
}
const spot = (e) => {
  const r = paper.getBoundingClientRect();
  const on = (v) => Math.max(14, Math.min(986, v));
  return [on(((e.clientX - r.left) / r.width) * 1000), on(((e.clientY - r.top) / r.height) * 1000)];
};
let finger = null;
paper.addEventListener("pointerdown", (e) => {
  if (finger !== null) return;
  e.preventDefault();
  sfx.wakeSound();
  const [x, y] = spot(e);
  if (eyeTool) {
    if (eyes.length >= MAX_EYES) return toast("Six eyes is plenty.");
    keepUndo();
    eyes = [...eyes, [Math.round(x), Math.round(y), 38]];
    sfx.popSound();
    return look();
  }
  if (lines.length >= MAX_LINES) return toast("The paper is full. Wake it up!");
  finger = e.pointerId;
  paper.setPointerCapture(finger);
  stroke = { c: ink, p: [x, y] };
  $("snap").hidden = true;
  paintPaper();
});
paper.addEventListener("pointermove", (e) => {
  if (e.pointerId !== finger || !stroke) return;
  for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const [x, y] = spot(m), p = stroke.p;
    if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) > 4) p.push(x, y);
  }
  if (stroke.p.length % 12 === 0) sfx.scratch();
  paintPaper();
});
const lift = (e) => {
  if (e.pointerId !== finger || !stroke) return;
  finger = null;
  keepUndo();
  lines = [...lines, { c: stroke.c, p: simplify(stroke.p) }];
  stroke = null;
  look();
};
paper.addEventListener("pointerup", lift);
paper.addEventListener("pointercancel", lift);
const keepUndo = () => { undo.push([lines, eyes, photo]); if (undo.length > 60) undo.shift(); };

const ICONS = {
  eye: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#fff" stroke="#23263a" stroke-width="2"/><circle cx="14" cy="14" r="4.600" fill="#23263a"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3" transform="translate(0 -2)"/></svg>',
  bin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  on: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/></svg>',
  off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9zM17 10l4 4M21 10l-4 4"/></svg>',
};
function button(parent, cls, label, html, click) {
  const b = parent.appendChild(document.createElement("button"));
  b.type = "button";
  b.className = cls;
  b.setAttribute("aria-label", label);
  b.innerHTML = html; // only ever our own icons
  b.addEventListener("click", click);
  return b;
}
const INK_NAMES = ["Orange", "Yellow", "Green", "Blue", "Purple", "Pink", "Black"];
const inkButtons = INKS.map((c, i) => {
  const b = button($("tools"), "ink", INK_NAMES[i], "<i></i>", () => { ink = i; eyeTool = false; tools(); });
  b.style.setProperty("--c", c);
  return b;
});
const eyeButton = button($("tools"), "tool", "Add an eye", ICONS.eye, () => { eyeTool = !eyeTool; tools(); if (eyeTool) toast("Tap the paper to add an eye."); });
button($("tools"), "tool", "Undo", ICONS.undo, () => { if (undo.length) { [lines, eyes, photo] = undo.pop(); look(); } }).dataset.needs = 1;
button($("tools"), "tool", "Clear the paper", ICONS.bin, () => { if (lines.length || eyes.length) { keepUndo(); lines = []; eyes = []; photo = null; editing = null; refreshDraw(); } }).dataset.needs = 1;
function tools() {
  inkButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(!eyeTool && i === ink)));
  eyeButton.setAttribute("aria-pressed", String(eyeTool));
}

function refreshDraw() {
  const today = dayNumber();
  $("lead").textContent = first ? `Your turn. Draw something to race ${first.name}.`
    : challenge && place === challenge.place ? `${challenge.name} ran ${metres(challenge.d)}. Can you beat it?`
    : editing?.ai && !Object.keys(editing.brains).length ? `An AI drew ${editing.name}. It can't walk yet.`
    : "Draw a creature. It learns to walk.";
  const open = first ? [place] : [...new Set([...(challenge ? [challenge.place] : []), placeFor(today), placeFor(today - 1), placeFor(today - 2)])];
  $("places").replaceChildren(...open.map((id) => {
    const b = document.createElement("button");
    b.textContent = (id === placeFor(today) ? `Today: ${PLACES[id].name}` : PLACES[id].name) + (starsAt(id) ? ` ${"★".repeat(starsAt(id))}` : "");
    if (starsAt(id)) b.setAttribute("aria-label", `${PLACES[id].name}, ${starsAt(id)} of 3 stars`);
    b.setAttribute("aria-pressed", String(id === place));
    b.addEventListener("click", () => { setPlace(id); refreshDraw(); });
    return b;
  }));
  $("pals").replaceChildren(...(first ? pals.filter((p) => p.id !== first.id) : pals).map((c) => {
    const b = document.createElement("button");
    b.append(thumb(c.drawing), c.name);
    b.addEventListener("click", () => { sfx.wakeSound(); me = c; if (c.brains[place] && ready(c, c.brains[place])) startRace(); else practise(c); });
    return b;
  }));
  look();
}
function thumb(drawing) {
  const c = document.createElement("canvas");
  c.width = 186; c.height = 162;
  const x = c.getContext("2d");
  let x0 = 1000, x1 = 0, y0 = 1000, y1 = 0;
  for (const { p } of drawing.lines) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
  const s = Math.min(160 / (x1 - x0 + 40), 140 / (y1 - y0 + 40));
  x.translate(93, 81);
  x.scale(s, s);
  x.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  paintDrawing(x, drawing, sort(drawing), pictureOf(drawing.photo));
  return c;
}

$("wake").addEventListener("click", () => {
  if (!seen) return;
  sfx.wakeSound();
  sfx.popSound();
  let drawing = { lines, eyes };
  // A drawing from paper keeps the eyes it was drawn with.
  drawing = photo ? { ...drawing, photo } : addEyes(drawing, buildRig(drawing));
  const same = editing && brainSize(buildRig(editing.drawing)) === brainSize(buildRig(drawing));
  let seed = 7;
  for (const l of lines) for (const v of l.p) seed = (Math.imul(seed, 31) + v) >>> 0;
  me = editing ? { ...editing, drawing, brains: same ? editing.brains : {}, best: {} }
    : { id: `${Date.now()}-${seed}`, drawing, name: newName(seed), brains: {}, best: {} };
  editing = null;
  count(me.ai ? "met" : "drew");
  if (photo) count("photo");
  if (location.hash.startsWith("#draw=")) history.replaceState(null, "", "/"); // it's saved here now
  practise(me);
});

// A name nobody else in sight is using.
function newName(seed) {
  const taken = new Set([...pals, ...Object.values(RIVALS), challenge, first].map((c) => c?.name));
  const free = NAMES.filter((n) => !taken.has(n));
  return free[seed % free.length];
}

// ------------------------------------------------------------- learning
let worker = null;
const START = [(name) => `This is the first time ${name} has tried to walk.`, (name) => `${name} keeps trying, and remembers what worked.`, () => "Every try is a little different.", () => "Getting the hang of it.", () => "Nearly ready to race."];
function practise(c, more = false) {
  me = c;
  const old = [c.brains[place], ...Object.values(c.brains)].find((b) => b && ready(c, b)) || null;
  const rounds = more ? 18 : old ? 26 : undefined;
  show = { news: [], at: -1, t: 0, main: null, shown: 0, tries: 0, more: Boolean(old), plan: old ? [0, 0.4, 1] : [0, 0.1, 0.3, 0.6, 1], rounds: rounds ?? ROUNDS, base: ready(c, null) };
  worker?.terminate();
  worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => { show?.news.push(data); };
  worker.onerror = () => { toast("Something went wrong. Try drawing it again."); setMode("draw"); };
  worker.postMessage({ drawing: c.drawing, world: place, seed: (Math.random() * 1e9) | 0, brain: old, rounds });
  setMode("learn");
  $("count").textContent = "";
  $("say").textContent = "";
  cam.x = show.base.rig.cx + 1;
}
// Which round each scene shows, so you see the real progress however fast the phone is.
// The last scene waits for the end, which comes later if the creature needed a second chance.
const due = (at) => {
  const { news, plan, rounds } = show, last = news[news.length - 1];
  return at === plan.length - 1 ? last?.done && last : news[Math.round(plan[at] * (rounds - 1))];
};
function nextShow() {
  show.at++;
  show.t = 0;
  show.data = due(show.at);
  const crowd = show.data.crowd;
  // The first round shows an ordinary try, because that is what a first try is like. After that, the best so far.
  const star = show.at === 0 && !show.more ? crowd[Math.floor(crowd.length * 0.7)] : show.data.best;
  show.main = new Runner(show.base.rig, star, world);
  $("say").textContent = show.more ? [`${me.name} has a go at ${PLACES[place].name}.`, `${me.name} remembers what worked.`, "Nearly ready to race."][show.at] : START[show.at](me.name);
  sfx.popSound();
}
function endLearning() {
  const { news, more } = show, end = news[news.length - 1];
  me.brains = { ...me.brains, [place]: end.best };
  if (!more) {
    // Kept for the video: how it started and how it was going a third of the way in.
    const mid = news[Math.round(news.length * 0.1)];
    me.story = { place, first: news[0].crowd[7], mid: mid.best, midTries: mid.tries, tries: end.tries };
  }
  remember(me);
  show = null;
  startRace();
}
function learnFrame(dt) {
  if (!show.news.length) return;
  if (!show.main) nextShow();
  show.t += dt;
  const finished = show.news[show.news.length - 1].done;
  const lastShow = show.at >= show.plan.length - 1;
  if (show.t > (lastShow ? 3.8 : 3) && (lastShow || due(show.at + 1))) return lastShow ? endLearning() : nextShow();
  if (show.t > 3 && show.news.length > show.rounds) $("say").textContent = "That wasn't working, so it's trying something completely different.";
  $("skip").hidden = !(finished && show.at >= 1);
  const goal = show.at === 0 && !show.more ? 1 : show.data.tries;
  show.tries += (goal - show.tries) * Math.min(1, dt * 5);
  $("count").textContent = `Try ${Math.max(1, Math.round(show.tries)).toLocaleString()}`;
  steps(dt, (n) => { for (let i = 0; i < n; i++) show.main.step(); });
  feet(show.main, show.base.rig, 1);
  follow(show.main.cx + 0.8, dt, 1.08);
}
$("skip").addEventListener("click", () => { if (mode === "learn" && show?.news.at(-1)?.done) endLearning(); });

// ------------------------------------------------------------- the race
function startRace() {
  count(first ? "two" : "raced");
  const mine = ready(me, me.brains[place]);
  const them = first ? ready(first, first.brains[place]) : rival;
  if (them.house && them.stage) count("rematch");
  race = {
    me: mine, them, two: Boolean(first), n: 0, wait: 1.5, over: 0,
    a: new Runner(mine.rig, mine.brain, world), b: new Runner(them.rig, them.brain, world),
    hopsA: [], hopsB: first ? [] : them.hops || [], beat: 0,
  };
  setMode("race");
  $("track-me").style.backgroundImage = `url(${thumb(me.drawing).toDataURL()})`;
  $("track-them").style.backgroundImage = `url(${thumb(them.drawing).toDataURL()})`;
  race.title = !them.house ? `${me.name} against ${them.name}`
    : [`${them.name} is just learning too.`, `${them.name} has been practising.`, `${them.name} is at its very best.`][them.stage];
  $("say").textContent = race.title;
  pips();
  cam.x = 1.2;
}
function pips() {
  const row = (el, used, label) => {
    const name = document.createElement("span");
    name.textContent = label;
    el.replaceChildren(name, ...Array.from({ length: HOPS }, (_, i) => { const b = document.createElement("b"); if (i >= HOPS - used) b.className = "used"; return b; }));
  };
  row($("hops"), race.hopsA.length, race.two ? race.me.name : "Tap to hop");
  if (race.two) row($("hops2"), race.hopsB.length, race.them.name);
}
function hop(second) {
  if (mode !== "race" || race.wait > 0 || race.over) return;
  const list = second ? race.hopsB : race.hopsA;
  if (list.length >= HOPS || race.n - (list.at(-1) ?? -999) < 60) return;
  list.push(race.n);
  (second ? race.b : race.a).hop();
  sfx.hopSound();
  pips();
}
stage.addEventListener("pointerdown", (e) => hop(race?.two && e.clientX > innerWidth / 2));
addEventListener("keydown", (e) => {
  if (mode !== "race" || e.repeat) return;
  if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); hop(race.two && e.code === "ArrowUp"); }
});
function raceFrame(dt) {
  const r = race;
  if (r.wait > 0) {
    const was = Math.ceil(r.wait * 2);
    r.wait -= dt;
    if (Math.ceil(r.wait * 2) !== was) sfx.tick(r.wait <= 0);
    $("count").textContent = r.wait > 0.5 ? "Ready" : "Go!";
    follow(r.a.cx + 0.8, dt, 1);
    return;
  }
  if (!r.over) {
    steps(dt, (n) => {
      for (let i = 0; i < n && r.n < LAST; i++, r.n++) {
        if (!r.two && r.hopsB.includes(r.n)) r.b.hop();
        r.a.step();
        r.b.step();
      }
    });
    feet(r.a, r.me.rig, 1);
    feet(r.b, r.them.rig, r.two ? 1 : 0.3);
    const left = Math.ceil((LAST - r.n) * DT);
    $("count").textContent = r.two ? left : metres(r.a.distance);
    $("say").textContent = r.two ? `${r.me.name} ${metres(r.a.distance)}, ${r.them.name} ${metres(r.b.distance)}` : left > 17 ? r.title : `${left} seconds left`;
    const top = Math.max(12, r.a.distance, r.b.distance) * 1.04;
    $("track-me").style.left = `${(Math.max(0, r.a.distance) / top) * 100}%`;
    $("track-them").style.left = `${(Math.max(0, r.b.distance) / top) * 100}%`;
    if (r.n >= LAST) { r.over = 0.001; r.a.distance >= r.b.distance ? sfx.cheer() : sfx.aww(); }
  } else {
    r.over += dt;
    if (r.over > 1) return finish();
  }
  const gap = r.b.cx - r.a.cx;
  if (r.two) {
    // Zoom out until both fit. If they are too far apart even for that, stay with the leader.
    const across = cam.w / (cam.z / (cam.zoom ?? 1)), zoom = Math.min(1, across / (Math.abs(gap) + 4));
    if (zoom < 0.42) follow(Math.max(r.a.cx, r.b.cx) - 0.6, dt, 0.7);
    else follow(r.a.cx + gap / 2, dt, zoom);
  }
  else follow(r.a.cx + 0.7 + Math.max(-1.3, Math.min(1.3, gap / 2)), dt, 1);
}
function finish() {
  const { a, b, me: mine, them, two, hopsA } = race;
  const d = a.distance, gap = Math.abs(d - b.distance);
  const won = d >= b.distance;
  const before = me.best?.[place]?.d;
  const record = before === undefined || d > before;
  if (record) {
    me.best = { ...me.best, [place]: { d, hops: [...hopsA], brain: Array.from(mine.brain) } };
    remember(me);
  }
  const by = gap < 0.05 ? "by a whisker" : `by ${metres(gap)}`;
  $("verdict").textContent = won ? `${mine.name} wins ${by}!` : `${them.name} wins ${by}.`;
  $("detail").textContent = two ? `${mine.name} ran ${metres(d)}. ${them.name} ran ${metres(b.distance)}.`
    : `${mine.name} ran ${metres(d)}.${record && before > 0 ? ` That beats its old best of ${metres(before)}.` : before > 0 && !record ? ` Its best here is ${metres(before)}.` : ""}${won ? "" : mine.rig.limbs ? " Different legs might help, or more practice." : " Legs might help."}`;
  // Beating the house creature earns a star, and it comes back faster.
  const star = Boolean(won && them.house && them.stage === starsAt(place));
  if (star) {
    stars = { ...stars, [place]: them.stage + 1 };
    try { localStorage.setItem(STARS, JSON.stringify(stars)); } catch {}
    rival = house(place);
    if (them.stage === 2) count("champ");
  }
  $("stars").hidden = !them.house;
  $("stars-row").textContent = starRow(starsAt(place));
  $("stars-row").setAttribute("aria-label", `${starsAt(place)} of 3 stars`);
  $("stars-say").textContent = star ? [`${them.name} has gone off to practise. Race it again?`, `${them.name} is practising even harder. One star to go.`, `That was ${them.name} at its very best. You have every star here!`][them.stage]
    : starsAt(place) === 3 ? "You have every star here." : `Beat ${them.name} for the next star.`;
  $("again").textContent = star && them.stage < 2 ? `Race ${them.name} again` : "Race again";
  $("again").classList.toggle("next", star && them.stage < 2);
  $("send").textContent = "Send this race";
  // One an AI drew is waiting for someone to draw it a rival.
  const guest = Boolean(me.ai && !two);
  $("two").textContent = guest ? `Draw one to race ${me.name}` : "Race someone here";
  $("two").classList.toggle("next", guest);
  if (guest) $("again").classList.remove("next");
  const next = PLACES[placeFor(dayNumber() + 1)];
  $("tomorrow").textContent = `Tomorrow: ${next.name}. ${next.say}`;
  if (them === challenge) history.replaceState(null, "", "/"); // raced it, so a reload goes back to today's place
  setMode("result");
}

// ------------------------------------------------------------- after the race
$("again").addEventListener("click", () => startRace());
$("more").addEventListener("click", () => practise(me, true));
$("fix").addEventListener("click", () => {
  editing = me;
  ({ lines, eyes, photo = null } = me.drawing);
  undo = [];
  setMode("draw");
});
function blank() { lines = []; eyes = []; photo = null; undo = []; editing = null; eyeTool = false; tools(); }
$("fresh").addEventListener("click", () => { first = null; blank(); setMode("draw"); });
$("two").addEventListener("click", () => { first = me; blank(); setMode("draw"); toast(first.ai ? `Draw something to race ${first.name}.` : `Pass the phone. Who will race ${first.name}?`); });

let clip = null;
$("film").addEventListener("click", async () => {
  const mine = ready(me, me.brains[place]);
  const story = me.story?.place === place ? me.story : null;
  setMode("film");
  const audio = sfx.listen();
  let mineFilm = null;
  try {
    mineFilm = film = makeFilm({ creature: mine, world, story: story && ready(me, story.first) ? story : null, audio, feet });
    count("film");
    clip = await film.done;
  } catch { audio?.stop(); clip = null; }
  if (film !== mineFilm) return; // a race link was opened meanwhile
  film = null;
  setMode("result");
  if (!clip) return toast("This browser couldn't make the video.");
  $("clip").src = URL.createObjectURL(clip);
  $("clip-box").showModal();
  $("clip").play().catch(() => {});
});
$("clip-close").addEventListener("click", () => $("clip-box").close());
$("clip-box").addEventListener("close", () => { $("clip").pause(); URL.revokeObjectURL($("clip").src); });
$("clip-send").addEventListener("click", async () => {
  const file = new File([clip], `${me.name.toLowerCase().replaceAll(" ", "-")}.${clip.type.includes("mp4") ? "mp4" : "webm"}`, { type: clip.type.split(";")[0] });
  if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
    try { return await navigator.share({ files: [file], text: `${me.name} learned to walk. agentgaming.app` }); } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = $("clip").src;
  a.download = file.name;
  a.click();
});

$("send").addEventListener("click", async () => {
  const best = me.best[place];
  if (!best) return;
  const link = `${HOME}/race/${me.name.toLowerCase().replaceAll(" ", "-")}/${Math.max(0, best.d).toFixed(1)}#r=${pack({ drawing: addEyes(me.drawing, buildRig(me.drawing)), brain: best.brain, hops: best.hops, place, name: me.name })}`;
  const text = `${me.name} ran ${metres(best.d)} in Scribble Stampede. Draw a creature and beat it:`;
  count("sent");
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ text, url: link });
  } catch (e) { if (e.name === "AbortError") return; }
  const words = `${text} ${link}`, copied = () => toast("Link copied. Paste it to anyone you like.");
  try { await navigator.clipboard.writeText(words); return copied(); } catch {}
  // Inside a frame, like on itch.io, sharing and copying can both be blocked. The old way of copying still works there.
  $("link-text").value = words;
  $("link-box").showModal();
  $("link-text").select();
  $("link-text").scrollTop = 0;
  if (document.execCommand("copy")) { $("link-box").close(); copied(); }
});
$("link-close").addEventListener("click", () => $("link-box").close());

function readLink() {
  const m = /^#r=([\w-]+)/.exec(location.hash);
  const got = m && unpack(m[1]);
  if (!got) { if (m) toast("That race link is broken. Ask for a new one."); return false; }
  const c = ready(got, got.brain);
  if (!c) { toast("That race link is broken. Ask for a new one."); return false; }
  c.d = new Runner(c.rig, c.brain, makeWorld(c.place)).run(RUN_SECONDS, c.hops);
  challenge = c;
  // The link stays in the address until the race is run, so it survives a reload or "open in browser".
  try {
    if (sessionStorage.getItem("ss-link") !== m[1]) { sessionStorage.setItem("ss-link", m[1]); count(location.search === "?chat" ? "chat" : "link"); }
  } catch {}
  return true;
}
// A creature an AI drew goes on the paper, ready to wake up or change.
function readDrawing() {
  if (!location.hash.startsWith("#draw=")) return false;
  const got = fromWords(location.hash.slice(6));
  if (!got) { toast("That drawing didn't work. Ask the AI to try again."); return false; }
  let seed = 7;
  for (const l of got.drawing.lines) for (const v of l.p) seed = (Math.imul(seed, 31) + v) >>> 0;
  // The same link opened twice is the same creature, with everything it has learned.
  const c = pals.find((p) => p.id === `ai-${seed}`) ?? { id: `ai-${seed}`, ai: true, drawing: got.drawing, name: got.name ?? newName(seed), brains: {}, best: {} };
  blank();
  editing = c;
  ({ lines, eyes } = c.drawing);
  return true;
}
addEventListener("hashchange", () => {
  if (!location.hash.startsWith("#draw=")) return;
  film?.cancel(); film = null; show = null; worker?.terminate(); $("clip-box").close(); first = null; challenge = null;
  setPlace(placeFor(dayNumber()));
  readDrawing();
  setMode("draw");
});
addEventListener("hashchange", () => { if (readLink()) { film?.cancel(); film = null; show = null; worker?.terminate(); $("clip-box").close(); first = null; blank(); setPlace(challenge.place); setMode("draw"); } });

// ------------------------------------------------------------- one frame
let spare = 0;
function steps(dt, fn) {
  spare = Math.min(spare + dt, 0.1);
  const n = Math.floor(spare / DT);
  spare -= n * DT;
  fn(n);
}
function feet(run, rig, volume) {
  run.was ??= new Uint8Array(rig.n);
  run.rest ??= new Float64Array(rig.n);
  rig.pieces.forEach((bones, limb) => {
    const tip = bones[bones.length - 1][1];
    if (run.hit[tip] && !run.was[tip] && run.t - run.rest[tip] > 0.14) { run.rest[tip] = run.t; sfx.footstep(limb, rig.mass / 4, volume * 0.7); }
    run.was[tip] = run.hit[tip];
  });
  if (rig.squish) { if (run.hit[3] && !run.was[3] && run.t - run.rest[3] > 0.2) { run.rest[3] = run.t; sfx.thud(); } run.was[3] = run.hit[3]; }
}
function follow(x, dt, zoom) {
  const ease = 1 - Math.exp(-dt * 5);
  cam.x += (x - cam.x) * ease;
  cam.y += (world.groundAt(cam.x) - cam.y) * ease;
  cam.zoom = (cam.zoom ?? 1) + (zoom - (cam.zoom ?? 1)) * (1 - Math.exp(-dt * 3));
}
function resize() {
  const d = Math.min(2, devicePixelRatio || 1);
  stage.width = Math.round(innerWidth * d);
  stage.height = Math.round(innerHeight * d);
  cam.w = innerWidth;
  cam.h = innerHeight;
  cam.dpr = d;
}
addEventListener("resize", resize);
const put = (c, run, options) => {
  ctx.save();
  ctx.translate(cam.w / 2, cam.line);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  drawCreature(ctx, c.skin, run, options);
  ctx.restore();
};
const blinkAt = (t, k) => { const p = (t + k * 1.7) % 3.7; return p < 0.14 ? Math.sin((p / 0.14) * Math.PI) : 0; };

let then = 0, clock = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - then) / 1000 || 0.016);
  then = now;
  clock += dt;
  if (mode === "learn") learnFrame(dt);
  else if (mode === "race") raceFrame(dt);
  if (mode === "film") { film?.frame(dt, stage); requestAnimationFrame(frame); return; }

  const drawing = mode === "draw";
  const base = Math.min(cam.w / 5.6, cam.h / 6.4);
  const line = cam.h * (drawing ? 0.9 : mode === "result" ? Math.max(0.2, Math.min(0.36, 1 - ($("result").offsetHeight + 16) / cam.h)) : 0.76);
  cam.line += (line - cam.line) * Math.min(1, dt * 7);
  if (!cam.started) { cam.line = line; cam.started = true; }
  cam.z = base * (drawing ? 0.8 : cam.zoom ?? 1);
  if (drawing) {
    // Someone who has already learned walks past while you draw.
    if (!stroll || stroll.t > 24 || stroll.cx > cam.x + cam.w / 2 / cam.z + 2) {
      walker = challenge && walker !== challenge ? challenge : WALKERS[walkers++ % WALKERS.length];
      stroll = new Runner(walker.rig, walker.brain, world, -3 - cam.w / 2 / cam.z - 1.6);
    }
    cam.x = -3;
    cam.y = 0;
    if (!document.hidden) steps(dt, (n) => { for (let i = 0; i < n; i++) stroll.step(); });
    if (!lines.length && !stroke) { idle += dt; paintPaper(); }
  }
  ctx.setTransform(cam.dpr, 0, 0, cam.dpr, 0, 0);
  drawScene(ctx, world, cam, clock);
  if (drawing) put(walker, stroll, { dt, blink: blinkAt(clock, 1) });
  // One creature, never the crowd of other tries: drawn on top of each other they looked like a monster.
  if (mode === "learn" && show?.main) put(show.base, show.main, { dt, blink: blinkAt(clock, 0) });
  if ((mode === "race" || mode === "result") && race) {
    put(race.them, race.b, { dt, blink: blinkAt(clock, 1) });
    put(race.me, race.a, { dt, blink: blinkAt(clock, 0) });
    if (mode === "race") tags();
  }
  drawWeather(ctx, world, cam, clock);
  requestAnimationFrame(frame);
}
// If one of them is off the screen, say how far away it is.
function tags() {
  const { a, b, me: mine, them } = race;
  tag(b, them.name, Math.abs(a.cx - b.cx));
  tag(a, mine.name, Math.abs(a.cx - b.cx));
}
function tag(run, name, gap) {
  const x = (run.cx - cam.x) * cam.z + cam.w / 2;
  if (x > -30 && x < cam.w + 30) return;
  const right = x > 0;
  const text = `${name} ${metres(gap)}`;
  ctx.font = '18px "Bagel Fat One", system-ui, sans-serif';
  const w = ctx.measureText(text).width + 40, y = cam.line - cam.z * 2.7, left = right ? cam.w - w - 10 : 10;
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.roundRect(left, y - 19, w, 38, 19); ctx.fill();
  ctx.fillStyle = "#23263a";
  ctx.textAlign = "left";
  ctx.fillText(text, left + (right ? 14 : 28), y + 6);
  ctx.beginPath();
  const tx = right ? left + w - 9 : left + 9, s = right ? -1 : 1;
  ctx.moveTo(tx, y); ctx.lineTo(tx + 9 * s, y - 7); ctx.lineTo(tx + 9 * s, y + 7); ctx.fill();
}

let toastTimer = 0;
function toast(text) {
  $("toast").textContent = text;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 2800);
}
function soundButton() {
  $("sound").innerHTML = sfx.soundOn() ? ICONS.on : ICONS.off;
  $("sound").setAttribute("aria-pressed", String(sfx.soundOn()));
}
$("sound").addEventListener("click", () => { sfx.setSound(!sfx.soundOn()); soundButton(); });
$("about-open").addEventListener("click", () => $("about").showModal());
$("about-close").addEventListener("click", () => $("about").close());
$("film").hidden = !canFilm();
// A drawing on paper. The picture is read here, on this device, and never sent.
$("snap-file").addEventListener("change", async () => {
  const [file] = $("snap-file").files;
  $("snap-file").value = "";
  if (!file) return;
  $("hint").textContent = "Cutting it out.";
  const was = lines;
  const got = await read(file).catch(() => null);
  if (mode !== "draw" || lines !== was || stroke) return; // somebody has started something else
  look();
  if (!got) return toast("I couldn't find a creature in that. Try dark lines on plain paper.");
  if (!editing) newPaper(got);
  else { blank(); newPaper(got); refreshDraw(); }
});
function newPaper(got) {
  keepUndo();
  ({ lines, eyes, photo } = got);
  sfx.popSound();
  look();
}

resize();
soundButton();
tools();
const linked = readLink();
setPlace(linked ? challenge.place : place);
readDrawing();
setMode("draw");
requestAnimationFrame(frame);
// Pictures take a moment to load. Until then those creatures are shown as lines.
Promise.all(pals.map((p) => load(p.drawing.photo))).then((all) => { if (all.some(Boolean) && mode === "draw") refreshDraw(); });

// Keeps a copy of the game on this device, so it also runs with no internet. See /sw.js.
if (!AWAY) navigator.serviceWorker?.register("/sw.js").catch(() => {});
