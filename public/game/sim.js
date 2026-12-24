// The physics and the walking brain. No drawing on screen here, no randomness and no clock,
// so a creature runs exactly the same way on every phone, in the learning worker and in the tests.
// Only + - * / and sqrt are used, because those give the same answer in every browser. sin and atan do not.
// Units: metres, seconds. y points down, as on a canvas.

export const DT = 1 / 240;
export const RUN_SECONDS = 20;
export const RULES = 2; // add one when the physics or a place changes. Saved best runs are then forgotten, because they'd go differently now
const GRAVITY = 10;
const TAU = 6.283185307179586;
const BALANCE = 30; // how hard the body tries to stay the way up it was drawn, like an inner ear. Walking itself is still all learned

export function fsin(x) {
  x -= TAU * Math.floor(x / TAU + 0.5);
  if (x > 1.5707963267948966) x = 3.141592653589793 - x;
  else if (x < -1.5707963267948966) x = -3.141592653589793 - x;
  const s = x * x;
  return x * (1 + s * (-1 / 6 + s * (1 / 120 + s * (-1 / 5040 + s / 362880))));
}
export const fcos = (x) => fsin(x + 1.5707963267948966);
function fatan(z) {
  const s = z * z;
  return z * (0.99997726 + s * (-0.33262347 + s * (0.19354346 + s * (-0.11643287 + s * (0.05265332 - 0.01172120 * s)))));
}
export function fatan2(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y);
  if (ax + ay < 1e-12) return 0;
  let a = ax > ay ? fatan(ay / ax) : 1.5707963267948966 - fatan(ax / ay);
  if (x < 0) a = 3.141592653589793 - a;
  return y < 0 ? -a : a;
}

// Repeatable random numbers from a seed.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- brains
// Every joint swings on a shared beat. Four numbers a joint, plus one for the beat, are all it learns:
// swing (two parts, so it can start anywhere in the beat), where it rests, and how it reacts to tipping over.
export const PER_JOINT = 4;
export const brainSize = (rig) => 1 + (rig.squish ? 5 : rig.joints * PER_JOINT);
const SWING = 1.0, REST = 0.6, TIP = 1.2;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// ---------------------------------------------------------------- the run
export class Runner {
  constructor(rig, brain, world, startX = 0) {
    this.rig = rig;
    this.world = world;
    this.brain = brain;
    const n = rig.n;
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.px = new Float64Array(n);
    this.py = new Float64Array(n);
    this.vx = new Float64Array(n);
    this.vy = new Float64Array(n);
    this.hit = new Uint8Array(n); // which points touched the ground in the last step
    this.t = 0;
    this.phase = 0;
    this.tall = 1; // only jelly creatures change these two
    this.lean = 0;
    if (rig.squish) { this.jx = new Float64Array(n); this.jy = new Float64Array(n); }
    this.hurry = 1;
    // Drop it so its lowest point is just above the ground.
    let lift = Infinity;
    for (let i = 0; i < n; i++) lift = Math.min(lift, world.groundAt(rig.x[i] + startX) - (rig.y[i] + rig.r[i]));
    for (let i = 0; i < n; i++) {
      this.x[i] = this.px[i] = rig.x[i] + startX;
      this.y[i] = this.py[i] = rig.y[i] + lift - 0.02;
    }
    this.c = 1; // the body's rotation, as cos and sin
    this.s = 0;
    this.cx = rig.cx + startX;
    this.cy = rig.cy + lift - 0.02;
    this.startX = this.cx;
    this.freq = 0.7 + 1.1 * (clamp(brain[0], -1, 1) + 1); // 0.7 to 2.9 beats a second
    if (rig.squish) this.freq *= 0.6;
  }

  get distance() { return this.cx - this.startX; }

  step() {
    const { rig, world, x, y, px, py, vx, vy, brain, hit } = this;
    const n = rig.n, nb = rig.nb, w = rig.w, r = rig.r;
    const g = GRAVITY * world.gravity * DT;
    const wind = world.wind * DT;
    const drag = world.drag;
    if (!rig.squish) {
      const right = BALANCE * this.s * DT;
      for (let i = 0; i < nb; i++) {
        vx[i] += right * (y[i] - this.cy);
        vy[i] -= right * (x[i] - this.cx);
      }
    }
    for (let i = 0; i < n; i++) {
      vy[i] = (vy[i] + g) * drag;
      vx[i] = (vx[i] + wind) * drag;
      px[i] = x[i];
      py[i] = y[i];
      x[i] += vx[i] * DT;
      y[i] += vy[i] * DT;
    }

    // Muscles: turn each piece of a limb toward the angle the brain asks for, pushing back equally on what it hangs from.
    this.phase += this.freq * this.hurry * DT;
    if (this.phase >= 1) this.phase -= 1;
    const sw = fsin(TAU * this.phase), cw = fcos(TAU * this.phase);
    const tip = this.s;
    for (let j = 0, k = 1; j < rig.joints; j++, k += PER_JOINT) {
      const a = rig.ja[j], b = rig.jb[j], p = rig.jp[j], q = rig.jq[j];
      let want = SWING * (brain[k] * sw + brain[k + 1] * cw) + REST * brain[k + 2] + TIP * brain[k + 3] * tip;
      want = clamp(want, -1.35, 1.35);
      const cs = fcos(want), sn = fsin(want);
      const rc = rig.jc[j] * cs - rig.js[j] * sn, rs = rig.js[j] * cs + rig.jc[j] * sn;
      const ux = x[q] - x[p], uy = y[q] - y[p];
      const tx = rc * ux - rs * uy, ty = rs * ux + rc * uy;
      const ex = x[b] - x[a], ey = y[b] - y[a];
      const err = fatan2(tx * ey - ty * ex, tx * ex + ty * ey);
      const le = ex * ex + ey * ey + 1e-9, lu = ux * ux + uy * uy + 1e-9;
      const sum = (w[a] + w[b]) / le + (w[p] + w[q]) / lu;
      let lam = -err / (sum + rig.soft);
      const most = rig.strength[j];
      lam = clamp(lam, -most, most);
      const kx = (-ey / le) * lam, ky = (ex / le) * lam;
      x[b] += w[b] * kx; y[b] += w[b] * ky;
      x[a] -= w[a] * kx; y[a] -= w[a] * ky;
      const mx = (-uy / lu) * lam, my = (ux / lu) * lam;
      x[q] -= w[q] * mx; y[q] -= w[q] * my;
      x[p] += w[p] * mx; y[p] += w[p] * my;
    }

    // Bones keep their length.
    for (let j = 0; j < rig.joints; j++) {
      const a = rig.ja[j], b = rig.jb[j];
      const dx = x[b] - x[a], dy = y[b] - y[a];
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-9;
      const m = (d - rig.jl[j]) / (d * (w[a] + w[b]));
      x[a] += w[a] * m * dx; y[a] += w[a] * m * dy;
      x[b] -= w[b] * m * dx; y[b] -= w[b] * m * dy;
    }

    // The ground: push out along its slope, then rub.
    for (let i = 0; i < n; i++) {
      hit[i] = 0;
      const gy = world.groundAt(x[i]);
      const deep = y[i] + r[i] - gy;
      if (deep <= 0) continue;
      const slope = world.slopeAt(x[i]);
      const l = Math.sqrt(1 + slope * slope);
      const nx = slope / l, ny = -1 / l; // up and away from the hill
      const pen = deep / l;
      if (pen <= 0) continue;
      x[i] += nx * pen;
      y[i] += ny * pen;
      const tx = -ny, ty = nx;
      const slide = (x[i] - px[i]) * tx + (y[i] - py[i]) * ty;
      const grip = world.grip * pen;
      const back = slide > grip ? grip : slide < -grip ? -grip : slide;
      x[i] -= back * tx;
      y[i] -= back * ty;
      hit[i] = 1;
    }

    // The body holds the shape it was drawn in.
    let sx = 0, sy = 0;
    const m = rig.m, bm = rig.bodyMass;
    for (let i = 0; i < nb; i++) { sx += m[i] * x[i]; sy += m[i] * y[i]; }
    sx /= bm; sy /= bm;
    let aa = 0, bb = 0;
    let qx = rig.qx, qy = rig.qy;
    if (rig.squish) {
      // No limbs: it squashes, stretches and leans like jelly instead.
      const tall = this.tall = 1 + 0.1 * (brain[1] * sw + brain[2] * cw);
      const lean = this.lean = 0.16 * (brain[3] * sw + brain[4] * cw) + 0.1 * brain[5];
      qx = this.jx; qy = this.jy;
      for (let i = 0; i < nb; i++) {
        qx[i] = rig.qx[i] / tall - rig.qy[i] * lean;
        qy[i] = rig.qy[i] * tall;
      }
    }
    for (let i = 0; i < nb; i++) {
      const ex = x[i] - sx, ey = y[i] - sy;
      aa += m[i] * (qx[i] * ex + qy[i] * ey);
      bb += m[i] * (qx[i] * ey - qy[i] * ex);
    }
    const l = Math.sqrt(aa * aa + bb * bb) + 1e-12;
    const c = aa / l, s = bb / l;
    for (let i = 0; i < nb; i++) {
      x[i] = sx + c * qx[i] - s * qy[i];
      y[i] = sy + s * qx[i] + c * qy[i];
    }
    this.c = c; this.s = s; this.cx = sx; this.cy = sy;

    const inv = 1 / DT, bounce = world.bounce;
    for (let i = 0; i < n; i++) {
      const before = vy[i];
      vx[i] = clamp((x[i] - px[i]) * inv, -25, 25);
      vy[i] = clamp((y[i] - py[i]) * inv, -25, 25);
      if (hit[i] && bounce > 0 && before > 0.6) vy[i] = Math.min(vy[i], -before * bounce);
    }
    this.t += DT;
  }

  // One big hop, the player's own help. Every point gets the same push, so it cannot break anything.
  hop() {
    const { vx, vy } = this;
    const up = 3.6 * Math.sqrt(this.world.gravity);
    let ax = 0, ay = 0;
    for (let i = 0; i < vx.length; i++) { ax += vx[i]; ay += vy[i]; }
    ax /= vx.length; ay /= vy.length;
    for (let i = 0; i < vx.length; i++) {
      vx[i] = ax + (vx[i] - ax) * 0.5 + 2.4;
      vy[i] = Math.min(ay, 0) * 0.3 + (vy[i] - ay) * 0.5 - up;
    }
  }

  // Runs without a screen. hops is a list of step numbers. With giveUp, it stops once it has got no further for that many seconds.
  run(seconds, hops = [], giveUp = 0) {
    const steps = Math.round(seconds / DT);
    let lean = 0, scrape = 0, looks = 0, far = 0, since = 0, i = 0;
    for (; i < steps; i++) {
      if (hops.length && hops.includes(i)) this.hop();
      this.step();
      if (i % 8 === 0) {
        looks++;
        lean += 1 - this.c;
        for (let k = 0; k < this.rig.nb; k++) if (this.hit[k]) { scrape++; break; }
      }
      if (giveUp && i % 60 === 0) {
        if (this.distance > far + 0.25) { far = this.distance; since = i; }
        else if ((i - since) * DT > giveUp) break;
      }
    }
    this.lean = Math.min(1, lean / Math.max(1, looks)); // 0 is upright all the way, 1 is on its side or worse
    this.scrape = scrape / Math.max(1, looks); // how much of the time its body dragged on the ground
    return this.distance;
  }
}
