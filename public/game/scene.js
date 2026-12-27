// Draws the places, in flat cut-paper shapes. cam: x and y in metres, z pixels per metre, w and h the screen, line where the ground sits.
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = CanvasRenderingContext2D.prototype.rect; // older browsers get square corners

const hash = (i, s = 0) => {
  let t = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 11, 0xc2b2ae35);
  t = Math.imul(t ^ (t >>> 15), 0x27d4eb2f);
  return ((t ^ (t >>> 13)) >>> 0) / 4294967296;
};

export function drawScene(ctx, world, cam, time) {
  const { w, h, z } = cam;
  const look = world.look;
  ctx.fillStyle = look.sky;
  ctx.fillRect(0, 0, w, h);
  const u = Math.min(w, h * 1.1) / 7; // a size that suits the screen
  ctx.fillStyle = look.glow;
  ctx.beginPath();
  ctx.ellipse(w / 2, cam.line + u * 0.6, w * 0.95, cam.line * 0.62, 0, 0, 7);
  ctx.fill();
  if (look.stars) for (let i = 0; i < 70; i++) {
    ctx.fillStyle = "#fff";
    ctx.globalAlpha = 0.35 + 0.5 * hash(i, 3);
    const r = 0.8 + 1.6 * hash(i, 4);
    ctx.fillRect(hash(i, 1) * w, hash(i, 2) * cam.line, r, r);
  }
  ctx.globalAlpha = 1;
  if (look.sky2 && !cam.words) heaven(ctx, look, w, cam, u);
  layer(ctx, look.far, cam, 0.12, u * 1.25, cam.line + u * 0.35, time);
  layer(ctx, look.mid, cam, 0.35, u * 0.95, cam.line + u * 0.35, time);

  const left = cam.x - w / 2 / z - 1, right = cam.x + w / 2 / z + 1;
  const sx = (x) => (x - cam.x) * z + w / 2, sy = (y) => (y - cam.y) * z + cam.line;
  for (let i = Math.floor(left / 4.3) - 1; i <= right / 4.3 + 1; i++) {
    if (!look.props || hash(i, 21) < 0.3) continue;
    const x = i * 4.3 + hash(i, 22) * 2.6;
    if (x > -1.2 && x < 1.6) continue;
    prop(ctx, look.props[Math.floor(hash(i, 23) * look.props.length)], sx(x), sy(world.groundAt(x)), z, hash(i, 24), time, world);
  }
  const edge = (drop) => {
    ctx.beginPath();
    ctx.moveTo(sx(left), h + 10);
    for (let x = Math.floor(left * 10) / 10; x <= right + 0.1; x += 0.1) ctx.lineTo(sx(x), sy(world.groundAt(x) + drop));
    ctx.lineTo(sx(right), h + 10);
    ctx.closePath();
  };
  edge(0);
  ctx.fillStyle = look.top;
  ctx.fill();
  edge(look.thick);
  ctx.fillStyle = look.ground;
  ctx.fill();
  if (look.stripes || look.bricks) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ctx.strokeStyle = look.stripes || look.bricks;
    if (look.stripes) for (let x = Math.floor(left / 1.6) * 1.6; x < right; x += 1.6) ctx.fillRect(sx(x), 0, 0.8 * z, h + 10);
    else {
      ctx.lineWidth = Math.max(1, 0.035 * z);
      for (let row = 0; row < 9; row++) for (let x = Math.floor(left / 0.8) * 0.8; x < right; x += 0.8) {
        const at = x + (row % 2) * 0.4;
        const y = sy(world.groundAt(at) + look.thick + 0.05 + row * 0.34);
        ctx.beginPath();
        ctx.arc(sx(at), y, 0.38 * z, 0.1, Math.PI - 0.1);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // How far along you are, written on the ground.
  ctx.textAlign = "center";
  ctx.font = `${Math.round(Math.max(13, z * 0.36))}px "Bagel Fat One", system-ui, sans-serif`;
  for (let m = Math.max(0, Math.ceil(left / 5) * 5); m < right; m += 5) {
    const gy = sy(world.groundAt(m));
    ctx.fillStyle = "#fff";
    ctx.fillRect(sx(m) - 1.5, gy, 3, z * 0.3);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = look.numbers || (light(look.ground) ? "#23263a" : "#fff");
    ctx.fillText(m === 0 ? "Start" : m, sx(m), gy + z * 0.3 + Math.max(16, z * 0.42));
    ctx.globalAlpha = 1;
  }
}
const light = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 3 + ((n >> 8) & 255) * 6 + (n & 255)) / 10 > 150; };

export function drawWeather(ctx, world, cam, time) {
  const { w, h } = cam, look = world.look;
  if (look.fall) {
    ctx.fillStyle = look.fall;
    for (let i = 0; i < 60; i++) {
      const depth = 0.4 + hash(i, 31) * 0.8;
      const x = (((hash(i, 32) * w + Math.sin(time * 0.6 + i) * 18 - cam.x * cam.z * depth * 0.6) % w) + w) % w;
      const y = (hash(i, 33) * h + time * 38 * depth) % h;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + depth * 2, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (look.blow) {
    ctx.strokeStyle = look.blow;
    ctx.lineCap = "round";
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 9; i++) {
      const x = w + 120 - ((hash(i, 41) * (w + 240) + time * (300 + 160 * hash(i, 42))) % (w + 240));
      const y = cam.line * (0.35 + hash(i, 43) * 0.6);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 40, y - 8, x + 80 + 30 * hash(i, 44), y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function heaven(ctx, look, w, cam, u) {
  const x = w * 0.8, y = Math.max(u * 1.5, cam.line * (w < 700 || cam.low ? 0.47 : 0.3)); // lower on phones and in chats, clear of the words
  const disc = (r, c, dx = 0, dy = 0) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 7); ctx.fill(); };
  if (look.sky2 === "sun") { disc(u * 0.62, "#fff6d6"); disc(u * 0.46, "#ffc93c"); }
  if (look.sky2 === "moon") { disc(u * 0.52, "#fdf3cf"); disc(u * 0.1, "#ecdca6", -u * 0.16, -u * 0.12); disc(u * 0.07, "#ecdca6", u * 0.14, u * 0.12); disc(u * 0.05, "#ecdca6", u * 0.16, -u * 0.2); }
  if (look.sky2 === "earth") {
    disc(u * 0.7, "#2f86e0");
    ctx.save(); ctx.clip();
    disc(u * 0.34, "#4cc26c", -u * 0.35, -u * 0.18); disc(u * 0.26, "#4cc26c", u * 0.28, u * 0.24); disc(u * 0.2, "#ffffff", u * 0.1, -u * 0.62);
    ctx.restore();
  }
}

function layer(ctx, [kind, color], cam, speed, u, base, time) {
  const { w, h } = cam;
  const off = cam.x * cam.z * speed;
  ctx.fillStyle = color;
  const each = (gap, fn) => { for (let i = Math.floor((off - gap * 2) / gap); i * gap - off < w + gap * 2; i++) fn(i * gap - off, i); };
  const rect = (x, y, a, b, r = 0) => { ctx.beginPath(); ctx.roundRect(x, y, a, b, r); ctx.fill(); };
  if (kind === "hills" || kind === "sea") {
    const tall = kind === "sea" ? 0 : u * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base - u * 0.75 - Math.sin((x + off) / (u * 1.5)) * tall * 0.6 - Math.sin((x + off) / (u * 0.83) + 2) * tall * 0.3);
    ctx.lineTo(w + 8, h);
    ctx.fill();
    if (kind === "sea") {
      ctx.strokeStyle = "#ffffff66"; ctx.lineWidth = 3; ctx.lineCap = "round";
      each(u * 1.4, (x, i) => { const y = base - u * (0.2 + 0.45 * hash(i, 5)); const s = Math.sin(time + i) * 6; ctx.beginPath(); ctx.moveTo(x + s, y); ctx.lineTo(x + u * 0.5 + s, y); ctx.stroke(); });
    }
    return;
  }
  ctx.fillRect(0, base - u * 0.25, w, h);
  if (kind === "peaks") each(u * 1.7, (x, i) => { const t = u * (1.1 + 1.1 * hash(i, 1)); ctx.beginPath(); ctx.moveTo(x - u * 1.5, base); ctx.lineTo(x + u * 0.2 * hash(i, 2), base - t); ctx.lineTo(x + u * 1.5, base); ctx.fill(); });
  if (kind === "city") each(u * 0.9, (x, i) => {
    const t = u * (0.8 + 1.5 * hash(i, 1)), a = u * 0.78;
    ctx.fillStyle = color; rect(x, base - t, a, t + 9, 3);
    ctx.fillStyle = "#ffd978";
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (hash(i * 31 + r * 5 + c, 6) > 0.62 && r * u * 0.3 + u * 0.35 < t) ctx.fillRect(x + a * (0.17 + c * 0.26), base - t + u * 0.18 + r * u * 0.3, u * 0.1, u * 0.14);
  });
  if (kind === "roofs") each(u * 1.6, (x, i) => {
    const t = u * (0.45 + 0.4 * hash(i, 1)), a = u * 1.3;
    ctx.fillStyle = color; rect(x, base - t, a, t + 9);
    ctx.beginPath(); ctx.moveTo(x - u * 0.14, base - t); ctx.lineTo(x + a / 2, base - t - u * 0.6); ctx.lineTo(x + a + u * 0.14, base - t); ctx.fill();
    ctx.strokeStyle = "#e8eefc"; ctx.lineWidth = u * 0.07; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x - u * 0.12, base - t); ctx.lineTo(x + a / 2, base - t - u * 0.58); ctx.lineTo(x + a + u * 0.12, base - t); ctx.stroke();
    if (hash(i, 7) > 0.3) { ctx.fillStyle = "#ffcf5c"; rect(x + a * 0.38, base - t * 0.72, u * 0.26, u * 0.26, 2); }
  });
  if (kind === "pines") each(u * 0.85, (x, i) => {
    if (hash(i, 8) < 0.2) return;
    const t = u * (0.8 + 0.8 * hash(i, 1));
    for (let k = 0; k < 3; k++) { const y = base - t + k * t * 0.24, s = t * (0.2 + k * 0.09); ctx.beginPath(); ctx.moveTo(x - s, y + t * 0.42); ctx.lineTo(x, y); ctx.lineTo(x + s, y + t * 0.42); ctx.fill(); }
    ctx.fillRect(x - t * 0.05, base - t * 0.2, t * 0.1, t * 0.3);
  });
  if (kind === "castle") each(u * 2.2, (x, i) => {
    const t = u * (0.9 + 0.7 * hash(i, 1)), a = u * 0.75, top = base - t;
    ctx.fillStyle = color; rect(x, top, a, t + 9);
    rect(x + a, base - u * 0.55, u * 1.5, u);
    for (let k = 0; k < 4; k++) rect(x + a + u * (0.08 + k * 0.38), base - u * 0.72, u * 0.2, u * 0.2);
    ctx.fillStyle = "#ff5d9e"; ctx.beginPath(); ctx.moveTo(x - u * 0.14, top); ctx.lineTo(x + a / 2, top - u * 0.75); ctx.lineTo(x + a + u * 0.14, top); ctx.fill();
    ctx.fillStyle = "#0f6fa8"; rect(x + a * 0.36, top + u * 0.25, a * 0.28, u * 0.34, a * 0.14);
  });
  if (kind === "sofa") each(u * 4.6, (x, i) => {
    const y = base - u * 0.2;
    ctx.fillStyle = color; rect(x, y - u * 1.15, u * 2.7, u * 1.4, u * 0.28);
    ctx.fillStyle = "#b8745a"; rect(x + u * 0.2, y - u * 0.55, u * 2.3, u * 0.7, u * 0.14);
    ctx.fillStyle = color; rect(x - u * 0.25, y - u * 0.75, u * 0.55, u, u * 0.24); rect(x + u * 2.4, y - u * 0.75, u * 0.55, u, u * 0.24);
    ctx.fillStyle = ["#ffd76a", "#8fd0ea", "#ff8f7a"][((i % 3) + 3) % 3]; rect(x + u * 0.5, y - u * 1, u * 0.62, u * 0.55, u * 0.12);
  });
  if (kind === "trunks") each(u * 0.75, (x, i) => rect(x, -9, u * (0.12 + 0.2 * hash(i, 1)), base + 9));
  if (kind === "windows") each(u * 3, (x) => {
    ctx.fillStyle = "#fff4e2"; rect(x, base - u * 3.1, u * 1.5, u * 1.9, 8);
    ctx.fillStyle = "#9fd8f0"; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) rect(x + u * (0.12 + a * 0.67), base - u * (2.98 - b * 0.87), u * 0.59, u * 0.79, 4);
  });
}

function prop(ctx, kind, x, y, z, r, time, world) {
  const s = z * (0.8 + r * 0.5);
  const fill = (c) => { ctx.fillStyle = c; };
  const rect = (a, b, c, d, q = 0) => { ctx.beginPath(); ctx.roundRect(x + a * s, y + b * s, c * s, d * s, q * s); ctx.fill(); };
  const ball = (a, b, q) => { ctx.beginPath(); ctx.arc(x + a * s, y + b * s, q * s, 0, 7); ctx.fill(); };
  const tri = (a, b, c, d) => { ctx.beginPath(); ctx.moveTo(x + (a - c) * s, y + b * s); ctx.lineTo(x + a * s, y + (b - d) * s); ctx.lineTo(x + (a + c) * s, y + b * s); ctx.fill(); };
  const pole = (h, c) => { fill(c); rect(-0.04, -h, 0.08, h + 0.2, 0.03); };
  if (kind === "chimney") {
    fill("#7c2f33"); rect(-0.3, -0.9, 0.6, 1.3); fill("#fff"); rect(-0.37, -1.02, 0.74, 0.18, 0.08);
    fill("#ffffff30"); for (let i = 0; i < 3; i++) { const t = (time * 0.25 + i / 3 + r) % 1; ball(Math.sin(t * 5 + i) * 0.12, -1.1 - t * 1.5, 0.1 + t * 0.2); }
  }
  if (kind === "pine") { fill("#7a5136"); rect(-0.08, -0.4, 0.16, 0.6); fill("#2c7a63"); tri(0, -0.3, 0.6, 0.85); tri(0, -0.75, 0.46, 0.75); fill("#fff"); tri(0, -1.15, 0.2, 0.37); }
  if (kind === "snowball") { fill("#fff"); ball(0, -0.26, 0.34); ball(0, -0.74, 0.24); fill("#23263a"); ball(-0.07, -0.79, 0.035); ball(0.09, -0.79, 0.035); fill("#ff7a2e"); tri(0.03, -0.68, 0.04, 0.09); }
  if (kind === "reed") { for (let i = 0; i < 4; i++) { fill("#6d4b78"); rect(i * 0.13 - 0.2, -0.5 - (i % 2) * 0.25, 0.04, 0.8); fill("#8b5a2b"); rect(i * 0.13 - 0.22, -0.66 - (i % 2) * 0.25, 0.09, 0.24, 0.04); } }
  if (kind === "rock") { fill("#a7a1c2"); ball(0, 0, 0.36); ball(0.32, 0.05, 0.24); }
  if (kind === "flag") { pole(1.5, "#fff"); fill(r > 0.5 ? "#ff5a36" : "#1f8fff"); ctx.beginPath(); ctx.moveTo(x, y - 1.5 * s); ctx.quadraticCurveTo(x + 0.4 * s, y - (1.5 + Math.sin(time * 4) * 0.06) * s, x + 0.75 * s, y - 1.25 * s); ctx.lineTo(x, y - 1.02 * s); ctx.fill(); }
  if (kind === "flower") { for (let i = 0; i < 3; i++) { const a = i * 0.32 - 0.3, h = 0.45 + ((i * 7 + r * 9) % 3) * 0.13; fill("#2f7a3d"); rect(a - 0.02, -h, 0.04, h + 0.1); fill(["#ff5a7d", "#fff", "#b26bff"][i]); for (let k = 0; k < 5; k++) ball(a + Math.cos(k * 1.257) * 0.09, -h + Math.sin(k * 1.257) * 0.09, 0.07); fill("#ffc93c"); ball(a, -h, 0.06); } }
  if (kind === "bush") { fill("#4aa04f"); ball(-0.3, -0.12, 0.3); ball(0.05, -0.26, 0.38); ball(0.4, -0.1, 0.28); }
  if (kind === "windsock") { pole(1.7, "#fff"); for (let i = 0; i < 4; i++) { fill(i % 2 ? "#fff" : "#ff5a36"); rect(-0.26 * (i + 1), -1.66 + i * 0.035 + Math.sin(time * 7 + i) * 0.03, 0.27, 0.32 - i * 0.05); } }
  if (kind === "shell") { fill("#ff9d8a"); ctx.beginPath(); ctx.arc(x, y, 0.24 * s, Math.PI, 0); ctx.fill(); }
  if (kind === "lamp") { pole(1.4, "#5b3b2a"); fill("#ffd76a"); ctx.beginPath(); ctx.moveTo(x - 0.2 * s, y - 1.75 * s); ctx.lineTo(x + 0.2 * s, y - 1.75 * s); ctx.lineTo(x + 0.4 * s, y - 1.25 * s); ctx.lineTo(x - 0.4 * s, y - 1.25 * s); ctx.fill(); }
  if (kind === "ball") { fill("#ff5a36"); ball(0, -0.3, 0.32); fill("#fff"); rect(-0.31, -0.35, 0.62, 0.1); }
  if (kind === "mushroom") { fill("#fff3df"); rect(-0.09, -0.4, 0.18, 0.5, 0.05); fill("#e5484d"); ctx.beginPath(); ctx.arc(x, y - 0.36 * s, 0.32 * s, Math.PI, 0); ctx.fill(); fill("#fff"); ball(-0.13, -0.48, 0.05); ball(0.1, -0.53, 0.06); }
  if (kind === "crystal") { fill("#ff8bd0"); tri(0, 0.1, 0.18, 0.95); fill("#b98bff"); tri(0.24, 0.1, 0.14, 0.62); tri(-0.24, 0.1, 0.13, 0.5); }
}
