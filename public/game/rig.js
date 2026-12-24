// Turns a drawing into a creature. Nobody marks what is a leg: it is worked out from the lines.
//   The biggest closed shape is the body. A line that leaves the body is a limb, and bends where it was drawn bent.
//   Lines inside the body, and shapes touching it, are part of the body. Marks on a limb move with the limb.
// A drawing is { lines: [{ c: colour, p: [x, y, x, y, ...] }], eyes: [[x, y, r], ...] } on a square board of 1000 by 1000.
import { DT } from "./sim.js";

export const BOARD = 1000;
export const PEN = 26; // line thickness on the board
export const MAX_LIMBS = 12;
const M = 3.1 / BOARD; // the board is 3.1 metres wide

const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

function toPoints(p) {
  const out = [];
  for (let i = 0; i < p.length; i += 2) out.push([p[i], p[i + 1]]);
  return out;
}
function lengthOf(pts) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += dist(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  return l;
}
function resample(pts, count) {
  const total = lengthOf(pts);
  if (total < 1e-6) return Array.from({ length: count }, () => pts[0].slice());
  const out = [pts[0].slice()];
  let want = total / (count - 1), gone = 0, k = 1;
  let [x, y] = pts[0];
  while (out.length < count - 1 && k < pts.length) {
    const d = dist(x, y, pts[k][0], pts[k][1]);
    if (gone + d >= want) {
      const f = (want - gone) / d;
      x += (pts[k][0] - x) * f;
      y += (pts[k][1] - y) * f;
      out.push([x, y]);
      gone = 0;
    } else {
      gone += d;
      [x, y] = pts[k++];
    }
  }
  while (out.length < count) out.push(pts[pts.length - 1].slice());
  return out;
}
function areaOf(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return Math.abs(a) / 2;
}
function inside(pts, x, y) {
  let on = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on;
  }
  return on;
}
function nearest(pts, x, y, closed) {
  let best = Infinity, at = pts[0];
  for (let i = closed ? 0 : 1, j = closed ? pts.length - 1 : 0; i < pts.length; j = i++) {
    const [ax, ay] = pts[j], [bx, by] = pts[i];
    const dx = bx - ax, dy = by - ay;
    const l = dx * dx + dy * dy;
    let f = l ? ((x - ax) * dx + (y - ay) * dy) / l : 0;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    const d = dist(x, y, ax + dx * f, ay + dy * f);
    if (d < best) { best = d; at = [ax + dx * f, ay + dy * f]; }
  }
  return { d: best, at };
}

function touchesAny(l, touches, near) {
  return resample(l.pts, 24).some(([x, y]) => touches(x, y).d < near);
}
// A closed shape seen as a leg: from where it touches the body to its furthest point.
function legShape(pts, away, near) {
  let x = 0, y = 0, n = 0;
  pts.forEach(([a, b], i) => { if (away[i] < near) { x += a; y += b; n++; } });
  if (!n) return null;
  const root = [x / n, y / n];
  let tip = root, len = 0;
  for (const p of pts) { const d = dist(p[0], p[1], root[0], root[1]); if (d > len) { len = d; tip = p; } }
  return { len, axis: [root, [(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2], tip.slice()] };
}

// Which lines are the body, which are limbs, and which are marks. Board units.
export function sort(drawing) {
  const lines = drawing.lines.map((line, i) => {
    const pts = toPoints(line.p);
    const len = lengthOf(pts);
    const first = pts[0], last = pts[pts.length - 1];
    const gap = dist(first[0], first[1], last[0], last[1]);
    const area = areaOf(pts);
    const closed = len > 90 && gap < Math.max(50, len * 0.22) && area > len * len * 0.012;
    return { i, pts, len, area, closed };
  }).filter((l) => l.pts.length > 0);
  if (!lines.length) return null;

  let body = null;
  for (const l of lines) if (l.closed && l.area > 2500 && (!body || l.area > body.area)) body = l;
  // Nothing closed: a scribble is still a creature. The longest line is its body.
  if (!body) for (const l of lines) if (!body || l.len > body.len) body = l;
  if (body.len < 60) return null;

  const parts = { body, welds: [], limbs: [], marks: [] };
  const near = PEN * 1.6;
  const solids = [body];
  const touchesBody = (x, y) => {
    let d = Infinity, at = null;
    for (const s of solids) {
      if (s.closed && inside(s.pts, x, y)) return { d: 0, at: [x, y] };
      const n = nearest(s.pts, x, y, s.closed);
      if (n.d < d) { d = n.d; at = n.at; }
    }
    return { d, at };
  };
  const rest = lines.filter((l) => l !== body);

  // Heads, shells, wheels: closed shapes that touch the body become part of it.
  const joinShapes = () => {
    for (let again = true; again; ) {
      again = false;
      for (const l of rest) {
        if (l.done || !l.closed || l.area < 5000) continue;
        const pts = resample(l.pts, 24);
        const away = pts.map(([x, y]) => touchesBody(x, y).d);
        if (away.filter((d) => d > PEN * 0.5).length < 6) continue;
        const long = legShape(pts, away, near);
        if (long && long.len * long.len > l.area * 1.7) { l.long = long.axis; continue; }
        if (away.some((d) => d < near)) {
          l.done = true;
          solids.push(l);
          parts.welds.push(l);
          again = true;
        }
      }
    }
  };
  joinShapes();

  // A neck with a head on it, or a stick figure's back with arms and legs on it, is part of the body too.
  const middle = body.pts.reduce((a, p) => a + p[1], 0) / body.pts.length;
  for (const l of rest) {
    if (l.done || l.closed || !touchesAny(l, touchesBody, near)) continue;
    const pts = resample(l.pts, 16);
    if (pts.reduce((a, [x, y]) => Math.max(a, touchesBody(x, y).d), 0) < PEN * 2) continue;
    const kids = rest.filter((o) => o !== l && !o.done && o.len > Math.max(80, l.len * 0.35)
      && resample(o.pts, 24).some(([x, y]) => nearest(l.pts, x, y, false).d < near)
      && !touchesAny(o, touchesBody, near));
    const head = kids.some((o) => o.closed && o.area > 5000 && o.pts.reduce((a, p) => a + p[1], 0) / o.pts.length < middle);
    if (kids.length < 2 && !head) continue;
    l.done = true;
    solids.push(l);
    parts.welds.push(l);
  }
  joinShapes();

  // One wiggly line and nothing else is a snake: its middle is the body and both ends are limbs.
  if (!body.closed && !rest.some((l) => l.len > 90 && touchesAny(l, touchesBody, near))) {
    const pts = resample(body.pts, 31);
    parts.spine = pts.slice(11, 20);
    parts.limbs.push({ line: body, axis: pts.slice(0, 12).reverse() }, { line: body, axis: pts.slice(19) });
    parts.marks.push({ line: body, limb: -2 });
    for (const l of rest) parts.marks.push({ line: l, limb: -2 });
    return parts;
  }

  const later = [];
  const addLimb = (l, axis) => {
    if (lengthOf(axis) < 70 || parts.limbs.length >= MAX_LIMBS) return false;
    parts.limbs.push({ line: l, axis });
    return true;
  };
  for (const l of rest) {
    if (l.done) continue;
    if (l.long && addLimb(l, l.long)) { parts.marks.push({ line: l, limb: -2 }); continue; }
    const n = Math.max(8, Math.min(60, Math.round(l.len / 12)));
    const pts = resample(l.pts, n);
    const ds = pts.map(([x, y]) => touchesBody(x, y).d);
    const far = ds.reduce((a, b) => Math.max(a, b), 0);
    if (far < PEN * 1.7) { parts.marks.push({ line: l, limb: -1 }); continue; } // drawn on the body
    const close = ds.map((d) => d < near);
    if (!close.some(Boolean)) { later.push(l); continue; }
    // Cut the line into the stretches that stick out of the body.
    const runs = [];
    for (let i = 0; i < n; i++) {
      if (close[i]) continue;
      const from = i;
      while (i + 1 < n && !close[i + 1]) i++;
      runs.push([from, i]);
    }
    let made = false;
    for (const [from, to] of runs) {
      const startsOn = from > 0, endsOn = to < n - 1;
      let axis;
      if (startsOn && endsOn) {
        // A loop out of the body and back: a fat leg, an ear, a wing. It hinges between its two ends.
        const a = pts[from - 1], b = pts[to + 1];
        const root = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        let tip = pts[from], best = 0;
        for (let i = from; i <= to; i++) {
          const d = dist(pts[i][0], pts[i][1], root[0], root[1]);
          if (d > best) { best = d; tip = pts[i]; }
        }
        axis = [root, [(root[0] + tip[0]) / 2, (root[1] + tip[1]) / 2], tip.slice()];
      } else if (startsOn) axis = pts.slice(from - 1, to + 1);
      else axis = pts.slice(from, to + 2).reverse();
      made = addLimb({ ...l, from: from / (n - 1), to: to / (n - 1), whole: runs.length === 1 }, axis) || made;
    }
    parts.marks.push({ line: l, limb: made ? -2 : -1 }); // -2: its points move with whichever limb is nearest
  }

  // Anything that does not touch the body: a foot on a leg, a hand and its fingers, or a hat floating above.
  const held = parts.limbs.map((lm, k) => ({ pts: lm.axis, limb: k }));
  let loose = later;
  for (let again = true; again && loose.length; ) {
    again = false;
    loose = loose.filter((l) => {
      let limb = -1, best = near * 1.6;
      for (const [x, y] of resample(l.pts, 12)) for (const h of held) {
        const d = nearest(h.pts, x, y, false).d;
        if (d < best) { best = d; limb = h.limb; }
      }
      if (limb < 0) return true;
      parts.marks.push({ line: l, limb });
      held.push({ pts: l.pts, limb });
      return !(again = true);
    });
  }
  for (const l of loose) parts.marks.push({ line: l, limb: -1 });
  return parts;
}

export function buildRig(drawing) {
  const parts = sort(drawing);
  if (!parts) return null;
  const { body, welds, limbs, marks } = parts;

  // Points of the body: its outline, any head or shell, and where each limb hangs.
  const shell = [];
  const outline = parts.spine || (body.closed ? [...body.pts, body.pts[0]] : body.pts);
  for (const [x, y] of resample(outline, 13).slice(0, body.closed ? 12 : 13)) shell.push([x, y, PEN / 2]);
  for (const l of welds.slice(0, 5)) for (const [x, y] of resample(l.closed ? [...l.pts, l.pts[0]] : l.pts, 9).slice(0, 8)) shell.push([x, y, PEN / 2]);
  const roots = limbs.map((l) => { shell.push([l.axis[0][0], l.axis[0][1], 6]); return shell.length - 1; });
  const nb = shell.length;

  const lineArea = (l) => (l.closed ? l.area : l.len * PEN * 1.5);
  const area = lineArea(body) + welds.reduce((a, l) => a + lineArea(l), 0);
  const all = shell.map((p) => p.slice());
  const joints = []; // { a, b, p, q, limb, order }
  const pieces = []; // for each limb, its bones: [from, to]
  limbs.forEach((limb, k) => {
    const len = lengthOf(limb.axis);
    const n = 25;
    const pts = resample(limb.axis, n);
    const bones = len < 130 ? 1 : len < 520 ? 2 : 3;
    const cuts = [0];
    if (bones === 2) {
      // Bend it at the knee that was drawn, or in the middle if it was drawn straight.
      let at = 12, best = len * 0.07;
      for (let i = 7; i <= 17; i++) {
        const d = nearest([pts[0], pts[n - 1]], pts[i][0], pts[i][1], false).d;
        if (d > best) { best = d; at = i; }
      }
      cuts.push(at);
    } else if (bones === 3) cuts.push(8, 16);
    cuts.push(n - 1);
    let from = roots[k], up = null;
    const mine = [];
    for (let c = 1; c < cuts.length; c++) {
      const [x, y] = pts[cuts[c]];
      all.push([x, y, PEN / 2]);
      const to = all.length - 1;
      joints.push({ a: from, b: to, up, limb: k, last: c === cuts.length - 1 });
      mine.push([from, to]);
      up = [from, to];
      from = to;
    }
    pieces.push(mine);
  });

  // A foot or a hand makes the end of its limb bigger, so it stands on what was drawn.
  for (const mark of marks) {
    if (mark.limb < 0) continue;
    const tip = pieces[mark.limb][pieces[mark.limb].length - 1][1];
    let reach = 0;
    for (const [x, y] of resample(mark.line.pts, 12)) reach = Math.max(reach, dist(x, y, all[tip][0], all[tip][1]));
    if (reach < 170) all[tip][2] = Math.max(all[tip][2], Math.min(80, reach * 0.55));
  }

  // Tiny drawings grow to a size you can see.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of all) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const size = Math.max(maxX - minX, maxY - minY, 1);
  const k = M * (size < 420 ? 420 / size : 1);
  const ox = (minX + maxX) / 2, oy = maxY;

  const n = all.length;
  const rig = {
    n, nb, joints: joints.length, limbs: limbs.length,
    x: new Float64Array(n), y: new Float64Array(n), r: new Float64Array(n), m: new Float64Array(n), w: new Float64Array(n),
    ja: [], jb: [], jp: [], jq: [], jc: [], js: [], jl: [], strength: [],
    pieces, parts, k, ox, oy,
  };
  all.forEach(([x, y, r], i) => { rig.x[i] = (x - ox) * k; rig.y[i] = (y - oy) * k; rig.r[i] = r * k; });

  const bodyMass = Math.min(6, Math.max(0.8, area * k * k * 2.2));
  for (let i = 0; i < nb; i++) rig.m[i] = bodyMass / nb;
  for (const j of joints) {
    const l = Math.max(0.05, dist(rig.x[j.a], rig.y[j.a], rig.x[j.b], rig.y[j.b]));
    rig.m[j.b] += 0.16 + 0.3 * l;
    j.l = l;
  }
  let mass = 0;
  for (let i = 0; i < n; i++) { rig.w[i] = 1 / rig.m[i]; mass += rig.m[i]; }
  rig.bodyMass = 0;
  let cx = 0, cy = 0;
  for (let i = 0; i < nb; i++) { rig.bodyMass += rig.m[i]; cx += rig.m[i] * rig.x[i]; cy += rig.m[i] * rig.y[i]; }
  rig.cx = cx / rig.bodyMass;
  rig.cy = cy / rig.bodyMass;
  rig.qx = new Float64Array(nb);
  rig.qy = new Float64Array(nb);
  for (let i = 0; i < nb; i++) { rig.qx[i] = rig.x[i] - rig.cx; rig.qy[i] = rig.y[i] - rig.cy; }

  // The two body points furthest apart stand for "the way the body faces" when a limb pushes on it.
  let pa = 0, pb = 1, far = 0;
  for (let i = 0; i < nb; i++) for (let j = i + 1; j < nb; j++) {
    const d = dist(rig.x[i], rig.y[i], rig.x[j], rig.y[j]);
    if (d > far) { far = d; pa = i; pb = j; }
  }
  const useful = Math.max(1, limbs.length);
  for (const j of joints) {
    const [p, q] = j.up || [pa, pb];
    const ux = rig.x[q] - rig.x[p], uy = rig.y[q] - rig.y[p];
    const ex = rig.x[j.b] - rig.x[j.a], ey = rig.y[j.b] - rig.y[j.a];
    const l = Math.sqrt((ux * ux + uy * uy) * (ex * ex + ey * ey)) + 1e-12;
    rig.ja.push(j.a); rig.jb.push(j.b); rig.jp.push(p); rig.jq.push(q);
    rig.jc.push((ux * ex + uy * ey) / l);
    rig.js.push((ux * ey - uy * ex) / l);
    rig.jl.push(j.l);
    let reach = 0;
    for (const [a, b] of pieces[j.limb]) reach += dist(rig.x[a], rig.y[a], rig.x[b], rig.y[b]);
    // Muscles are as strong as the creature is heavy, shared between its limbs.
    const torque = (mass * 10 * Math.max(0.35, reach) * (j.up ? 0.55 : 0.85)) / Math.sqrt(useful);
    rig.strength.push(torque * DT * DT);
  }
  rig.squish = joints.length === 0; // nothing to push with, so it moves like jelly
  rig.soft = 0.02;
  rig.mass = mass;
  return rig;
}
