// Puts a creature on a canvas: the lines you drew, bent by the bones underneath, cut out like a paper sticker.
import { PEN } from "./rig.js";

export const INKS = ["#ff5a36", "#ffb400", "#2fbf71", "#1f8fff", "#8b5cf6", "#ff6fb5", "#23263a"];
const FILLS = ["#ffc9ba", "#ffe7a6", "#bdeecf", "#bfe0ff", "#dccfff", "#ffd6ea", "#c9ccda"];

// Work out once which bone moves each point of the drawing.
export function buildSkin(drawing, rig) {
  const { k, ox, oy } = rig;
  const frames = [{ x: rig.cx, y: rig.cy, c: 1, s: 0 }];
  for (let j = 0; j < rig.joints; j++) frames.push(boneFrame(rig.x, rig.y, rig.ja[j], rig.jb[j]));
  const boneIndex = [];
  let b = 1;
  for (const mine of rig.pieces) boneIndex.push(mine.map(() => b++));
  const local = (f, x, y) => {
    const dx = x - frames[f].x, dy = y - frames[f].y;
    return [dx * frames[f].c + dy * frames[f].s, dy * frames[f].c - dx * frames[f].s];
  };
  // Closest limb bones to a point, blended around the joint so it bends instead of snapping.
  const toLimb = (limb, x, y) => {
    let best = Infinity, at = 0, u = 0;
    rig.pieces[limb].forEach(([a, c], i) => {
      const ax = rig.x[a], ay = rig.y[a], dx = rig.x[c] - ax, dy = rig.y[c] - ay;
      const l = dx * dx + dy * dy + 1e-9;
      const t = ((x - ax) * dx + (y - ay) * dy) / l;
      const f = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - ax - dx * f, y - ay - dy * f);
      if (d < best) { best = d; at = i; u = t; }
    });
    const idx = boneIndex[limb], here = idx[at];
    let other = here, w = 1;
    if (u > 0.7 && at + 1 < idx.length) { other = idx[at + 1]; w = 1 - Math.min(1, (u - 0.7) / 0.3) * 0.5; }
    else if (u < 0.3 && at > 0) { other = idx[at - 1]; w = 1 - Math.min(1, (0.3 - u) / 0.3) * 0.5; }
    else if (u < 0.25 && at === 0) { other = 0; w = 1 - Math.min(1, (0.25 - u) / 0.25) * 0.7; }
    return { d: best, a: here, b: other, w };
  };
  const place = (bx, by, limb) => {
    const x = (bx - ox) * k, y = (by - oy) * k;
    let pick = { a: 0, b: 0, w: 1 };
    if (limb >= 0) pick = toLimb(limb, x, y);
    else if (limb === -2) {
      let best = null;
      for (let i = 0; i < rig.pieces.length; i++) { const t = toLimb(i, x, y); if (!best || t.d < best.d) best = t; }
      if (best) pick = best;
      if (rig.parts.spine) {
        const near = Math.min(...rig.parts.spine.map(([sx, sy]) => Math.hypot(sx - bx, sy - by)));
        if (near < 20) pick = { a: 0, b: 0, w: 1 };
      }
    }
    const [ax, ay] = local(pick.a, x, y), [cx, cy] = local(pick.b, x, y);
    return [pick.a, ax, ay, pick.w, pick.b, cx, cy];
  };
  const role = new Map(rig.parts.marks.map((m) => [m.line.i, m.limb]));
  const solid = new Set([rig.parts.body, ...rig.parts.welds].filter((l) => l.closed).map((l) => l.i));
  const lines = drawing.lines.map((line, i) => {
    const pts = [];
    for (let j = 0; j < line.p.length; j += 2) pts.push(place(line.p[j], line.p[j + 1], role.get(i) ?? -1));
    const gap = Math.hypot(line.p[0] - line.p[line.p.length - 2], line.p[1] - line.p[line.p.length - 1]);
    let len = 0;
    for (let j = 2; j < line.p.length; j += 2) len += Math.hypot(line.p[j] - line.p[j - 2], line.p[j + 1] - line.p[j - 1]);
    const loop = solid.has(i) || (len > 60 && gap < Math.max(30, len * 0.2));
    return { c: line.c % INKS.length, pts, fill: loop || (role.get(i) === -2 && gap < len * 0.35 && len > 200), close: loop, big: solid.has(i) };
  });
  const eyes = drawing.eyes.map(([x, y, r]) => {
    // An eye rides on whatever it was put on.
    let limb = -1, best = Infinity;
    const wx = (x - ox) * k, wy = (y - oy) * k;
    const onBody = rig.parts.body.closed && [rig.parts.body, ...rig.parts.welds].some((l) => l.closed && inPoly(l.pts, x, y));
    if (!onBody) rig.pieces.forEach((_, i) => { const t = toLimb(i, wx, wy); if (t.d < best) { best = t.d; limb = i; } });
    return { at: place(x, y, limb), r: r * k, px: 0, py: 0, vx: 0, vy: 0, lx: null, ly: null };
  });
  return { rig, lines, eyes, pen: PEN * k };
}
function inPoly(pts, x, y) {
  let on = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}
export function boneFrame(x, y, a, b) {
  const dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1;
  return { x: x[a], y: y[a], c: dx / l, s: dy / l };
}

function pose(skin, run) {
  const { rig } = skin;
  const frames = [{ x: run.cx, y: run.cy, c: run.c, s: run.s }];
  for (let j = 0; j < rig.joints; j++) frames.push(boneFrame(run.x, run.y, rig.ja[j], rig.jb[j]));
  return frames;
}
function put(frames, p, run) {
  const f = frames[p[0]], g = frames[p[4]];
  let lx = p[1], ly = p[2];
  if (p[0] === 0 && run.rig.squish) { const a = lx / run.tall - ly * run.lean; ly *= run.tall; lx = a; }
  const x = f.x + f.c * lx - f.s * ly, y = f.y + f.s * lx + f.c * ly;
  if (p[3] === 1) return [x, y];
  const w = p[3], x2 = g.x + g.c * p[5] - g.s * p[6], y2 = g.y + g.s * p[5] + g.c * p[6];
  return [x * w + x2 * (1 - w), y * w + y2 * (1 - w)];
}

function trace(ctx, pts, close) {
  ctx.beginPath();
  if (pts.length < 3) {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts) ctx.lineTo(p[0] + 0.0001, p[1]);
    return;
  }
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  if (close) ctx.closePath();
}

// ctx must already be scaled to metres.
export function drawCreature(ctx, skin, run, { dt = 1 / 60, blink = 0 } = {}) {
  const frames = pose(skin, run);
  // A drawing from paper is its own picture, cut at the joints (see photo.js). Only lines added since are drawn as lines.
  const cut = skin.cut?.();
  const shapes = (cut ? skin.lines.slice(skin.paper) : skin.lines).map((l) => ({ l, pts: l.pts.map((p) => put(frames, p, run)) }));
  ctx.save();
  ctx.lineJoin = ctx.lineCap = "round";
  const eyes = skin.eyes.map((e) => ({ e, at: put(frames, e.at, run) }));
  // The white paper edge.
  cut?.(ctx, frames, run, "back");
  ctx.strokeStyle = ctx.fillStyle = "#fff";
  for (const { l, pts } of shapes) {
    trace(ctx, pts, l.close);
    ctx.lineWidth = skin.pen + 0.085;
    ctx.stroke();
    if (l.fill) ctx.fill();
  }
  for (const { e, at } of eyes) { ctx.beginPath(); ctx.arc(at[0], at[1], e.r + 0.045, 0, 7); ctx.fill(); }
  cut?.(ctx, frames, run, "c");
  const order = [...shapes.filter((s) => s.l.big), ...shapes.filter((s) => !s.l.big)];
  for (const { l, pts } of order) {
    trace(ctx, pts, l.close);
    if (l.fill) { ctx.fillStyle = FILLS[l.c]; ctx.fill(); }
    ctx.strokeStyle = INKS[l.c];
    ctx.lineWidth = skin.pen;
    ctx.stroke();
  }
  for (const { e, at } of eyes) drawEye(ctx, e, at, dt, blink);
  ctx.restore();
}

// Googly eyes: the pupil is a loose marble.
function drawEye(ctx, e, at, dt, blink) {
  if (e.lx !== null && dt > 0) {
    const ax = (at[0] - e.lx) / dt, ay = (at[1] - e.ly) / dt;
    const jx = ax - (e.wx ?? ax), jy = ay - (e.wy ?? ay);
    e.wx = ax; e.wy = ay;
    e.vx = (e.vx - jx * 0.5) * 0.92;
    e.vy = (e.vy - jy * 0.5 + 6 * dt) * 0.92;
    e.px += e.vx * dt; e.py += e.vy * dt;
    const room = e.r * 0.42, d = Math.hypot(e.px, e.py);
    if (d > room) { e.px *= room / d; e.py *= room / d; e.vx *= 0.4; e.vy *= 0.4; }
  }
  e.lx = at[0]; e.ly = at[1];
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#23263a";
  ctx.lineWidth = Math.max(0.018, e.r * 0.16);
  ctx.beginPath();
  ctx.ellipse(at[0], at[1], e.r, e.r * (1 - 0.9 * blink), 0, 0, 7);
  ctx.fill();
  ctx.stroke();
  if (blink > 0.6) return;
  ctx.fillStyle = "#23263a";
  ctx.beginPath();
  ctx.arc(at[0] + e.px, at[1] + e.py, e.r * 0.55, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(at[0] + e.px - e.r * 0.18, at[1] + e.py - e.r * 0.2, e.r * 0.16, 0, 7);
  ctx.fill();
}

// If nobody drew eyes, it still needs to see.
export function addEyes(drawing, rig) {
  if (drawing.eyes.length) return drawing;
  const { body, welds } = rig.parts;
  const closed = [body, ...welds].filter((l) => l.closed);
  const right = (l) => Math.max(...l.pts.map((p) => p[0]));
  const top = (l) => Math.min(...l.pts.map((p) => p[1]));
  // On the head if there is one, facing the way it will run.
  let on = body;
  for (const l of closed) if (l !== body && l.area > 5000 && (right(l) > right(body) - 40 || top(l) < top(body) - 30)) on = l;
  const xs = on.pts.map((p) => p[0]), ys = on.pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = x1 - x0, h = y1 - y0;
  const r = Math.max(20, Math.min(46, Math.min(w, on.closed ? h : w) * 0.17));
  const y = on.closed ? y0 + h * 0.36 : on.pts[on.pts.length - 1][1] - r * 0.6;
  const x = on.closed ? x0 + w * 0.66 : on.pts[on.pts.length - 1][0];
  const eyes = [[x - r * 0.95, y, r], [x + r * 1.05, y - r * 0.12, r * 0.92]]
    .map(([ex, ey, er]) => [ex, ey, er].map((v) => Math.max(0, Math.min(1000, Math.round(v))))); // on the paper, so a link can carry them
  return { ...drawing, eyes };
}

// The flat drawing, for the paper and the little pictures. seen is what sort() made of it, if anything.
// picture is the cut-out of a drawing from paper. It stands for the first lines.
export function paintDrawing(ctx, drawing, seen, picture) {
  const { photo } = drawing;
  if (picture) ctx.drawImage(picture, photo.x, photo.y, photo.w, photo.h);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = PEN;
  const solid = new Set(seen ? [seen.body, ...seen.welds].filter((l) => l.closed).map((l) => l.i) : []);
  const order = drawing.lines.map((l, i) => ({ ...l, i })).slice(picture ? photo.n : 0).sort((a, b) => solid.has(b.i) - solid.has(a.i) || a.i - b.i);
  for (const { c, p, i } of order) {
    const pts = [];
    for (let k = 0; k < p.length; k += 2) pts.push([p[k], p[k + 1]]);
    trace(ctx, pts, solid.has(i));
    if (solid.has(i)) { ctx.fillStyle = FILLS[c]; ctx.fill(); }
    ctx.strokeStyle = INKS[c];
    ctx.stroke();
  }
  for (const [x, y, r] of drawing.eyes) {
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#23263a";
    ctx.lineWidth = Math.max(5, r * 0.16);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#23263a";
    ctx.beginPath(); ctx.arc(x + r * 0.2, y + r * 0.2, r * 0.55, 0, 7); ctx.fill();
    ctx.lineWidth = PEN;
  }
}
