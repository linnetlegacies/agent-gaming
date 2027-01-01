// Makes a short video on the phone: the first try, a middle one, then the real run. Nothing is uploaded.
import { DT, Runner } from "./sim.js";
import { drawCreature, paintDrawing } from "./draw.js";
import { pictureOf } from "./photo.js";
import { drawScene, drawWeather } from "./scene.js";

const W = 720, H = 1280;
const WITH_SOUND = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
const SILENT = ["video/mp4;codecs=avc1.42E01F", "video/webm;codecs=vp9", "video/webm;codecs=vp8"];
const pick = (list) => list.find((t) => MediaRecorder.isTypeSupported(t));
const type = () => pick(WITH_SOUND) || pick(SILENT);
export const canFilm = () => typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype && Boolean(type());

export function makeFilm({ creature, world, story, audio, feet }) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(30);
  if (audio?.track && pick(WITH_SOUND)) stream.addTrack(audio.track);
  const recorder = new MediaRecorder(stream, { mimeType: type(), videoBitsPerSecond: 5_000_000 });
  const parts = [];
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const done = new Promise((ok) => {
    recorder.onstop = () => { audio?.stop(); ok(parts.length ? new Blob(parts, { type: recorder.mimeType }) : null); };
    recorder.onerror = () => { audio?.stop(); ok(null); };
  });
  const scenes = [
    { paper: true, title: "", long: 2.4 },
    ...(story?.first ? [
      { brain: story.first, title: "Try 1", say: "Nobody showed it how.", long: 2.8 },
      { brain: story.mid, title: `Try ${story.midTries.toLocaleString()}`, say: "Getting somewhere.", long: 2.6 },
      { brain: creature.brain, title: `Try ${story.tries.toLocaleString()}`, say: `${creature.name} taught itself to walk.`, long: 6 },
    ] : [{ brain: creature.brain, title: creature.name, say: "It taught itself to walk.", long: 7 }]),
    { end: true, title: "", long: 1.7 },
  ];
  const cam = { x: 1, y: 0, z: W / 5.4, w: W, h: H, line: H * 0.7, words: true }; // no sun or moon behind the words
  let at = -1, t = 0, run = null, clock = 0, spare = 0;
  const words = (text, y, size) => {
    ctx.font = `${size}px "Bagel Fat One", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = world.look.text;
    ctx.fillText(text, W / 2, y);
  };
  // Shows the same thing on the screen while it records.
  const mirror = (stage) => {
    const out = stage.getContext("2d");
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.fillStyle = world.look.sky;
    out.fillRect(0, 0, stage.width, stage.height);
    const s = Math.min(stage.width / W, stage.height / H);
    out.drawImage(canvas, (stage.width - W * s) / 2, (stage.height - H * s) / 2, W * s, H * s);
  };
  // The drawing draws itself again, line by line.
  const total = creature.drawing.lines.reduce((n, l) => n + l.p.length / 2 + 4, 0);
  const onPaper = (done, stage) => {
    drawScene(ctx, world, cam, clock);
    drawWeather(ctx, world, cam, clock);
    let left = Math.min(1, done) * total;
    const lines = [];
    for (const l of creature.drawing.lines) {
      if (left <= 1) break;
      lines.push({ ...l, p: l.p.slice(0, Math.max(4, Math.ceil(left) * 2)) });
      left -= l.p.length / 2 + 4;
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.roundRect(50, 330, 620, 620, 36);
    ctx.fill();
    ctx.save();
    ctx.translate(50, 330);
    ctx.scale(0.62, 0.62);
    const all = done >= 1;
    const picture = pictureOf(creature.drawing.photo); // from paper: there from the start
    if (picture) paintDrawing(ctx, creature.drawing, creature.rig.parts, picture);
    else paintDrawing(ctx, { lines, eyes: all ? creature.drawing.eyes : [] }, all ? creature.rig.parts : null);
    ctx.restore();
    words("This is a drawing.", 210, 76);
    mirror(stage);
  };
  recorder.start(500);
  return {
    done,
    cancel() { at = scenes.length; if (recorder.state !== "inactive") recorder.stop(); },
    frame(dt, stage) {
      if (at >= scenes.length) return;
      t += dt;
      clock += dt;
      if (at < 0 || t > scenes[at].long) {
        at++;
        t = 0;
        if (at >= scenes.length) return recorder.stop();
        if (scenes[at].brain) { run = new Runner(creature.rig, scenes[at].brain, world); cam.x = run.cx + 0.6; }
      }
      if (scenes[at].paper) return onPaper(t / 1.9, stage);
      spare += dt;
      for (; spare >= DT; spare -= DT) run.step();
      feet(run, creature.rig, 1);
      cam.x += (run.cx + 0.6 - cam.x) * Math.min(1, dt * 5);
      cam.y += (world.groundAt(cam.x) - cam.y) * Math.min(1, dt * 5);
      drawScene(ctx, world, cam, clock);
      ctx.save();
      ctx.translate(W / 2, cam.line);
      ctx.scale(cam.z, cam.z);
      ctx.translate(-cam.x, -cam.y);
      drawCreature(ctx, creature.skin, run, { dt });
      ctx.restore();
      drawWeather(ctx, world, cam, clock);
      if (scenes[at].title) { words(scenes[at].title, 210, 116); words(scenes[at].say, 280, 44); }
      else { words("Draw your own", 200, 92); words("agentgaming.app", 280, 60); }
      mirror(stage);
    },
  };
}
