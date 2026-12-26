// How a creature learns. It tries many ways of moving at once, keeps what got furthest, changes it a little and tries again.
// Nothing about walking is built in.
import { Runner, brainSize, clamp, rng } from "./sim.js";

// Brains are kept in hundredths, so one that travels in a link runs exactly as it did at home.
export const tidy = (v) => Math.round(v * 100) / 100;

// How long each try lasts, by round. Short at first, because most early tries fall over at once.
export const ROUNDS = 36;
const secondsFor = (round) => (round < 14 ? 8 : round < 25 ? 10 : 20);

// The whole lesson. Two crowds that never met start apart, and the better one carries on. That beat one bigger crowd
// in tests: 16 metres on average against 12 on the two hardest places, with far fewer creatures that got nowhere.
// If it still can't walk at the end, a new crowd starts from nothing and the better of the two is kept.
// tell() hears about every round.
const POOR = 9; // metres
// Far is good. Far on your feet is better. Creatures without legs can't help lying down.
export const grade = (run, d, rig) => (d > 0 && !rig.squish ? d * (1 - 0.5 * run.lean) * (1 - 0.5 * run.scrape) : d);
export function teach(rig, world, options, tell = () => {}) {
  let best;
  for (const news of lesson(rig, world, options)) if (news) { tell(news); best = news.best; }
  return best;
}

// The same lesson in small steps, for places with no worker (src/chat/). Gives nothing after each try and the news after each round.
export function* lesson(rig, world, { seed = 1, brain = null, rounds = ROUNDS }) {
  let crowds = [new Learner(rig, world, { seed, brain })];
  if (!brain) crowds.push(new Learner(rig, world, { seed: seed + 77 }));
  // Every lesson ends on full-length tries, however short it is, so the scores at the end can be compared.
  let practised = Boolean(brain), spare = null, tries = 0;
  for (let i = 0; i < rounds; i++) {
    // One that has practised before always runs the full time, next to its old self, so practice never makes it worse.
    const all = [];
    for (const c of crowds) all.push(...(yield* c.tryAll(practised ? 20 : secondsFor(ROUNDS - rounds + i))));
    all.sort((a, b) => b.score - a.score);
    tries += all.length;
    if (crowds.length > 1 && i === 12) crowds = [crowds[0].best.score > crowds[1].best.score ? crowds[0] : crowds[1]];
    const end = i === rounds - 1;
    if (end && !spare && all[0].score < POOR) {
      spare = all[0];
      practised = false;
      crowds = [new Learner(rig, world, { seed: seed + 154 })];
      i = rounds - 23;
      yield { tries, all, best: spare.brain, done: false };
      continue;
    }
    if (end && spare && spare.score > all[0].score) all.unshift(spare);
    yield { tries, all, best: all[0].brain, done: end };
    if (end) return;
  }
}

export class Learner {
  constructor(rig, world, { seed = 1, brain = null, crowd = 28 }) {
    this.rig = rig;
    this.world = world;
    this.random = rng(seed);
    this.n = brainSize(rig);
    this.crowd = crowd;
    this.keep = Math.floor(crowd / 4);
    this.round = 0;
    this.best = { brain: brain ? Float64Array.from(brain) : new Float64Array(this.n), score: -Infinity };
    this.mean = Float64Array.from(this.best.brain);
    this.sigma = new Float64Array(this.n).fill(brain ? 0.2 : 0.5);
    this.fresh = !brain;
  }
  gauss() {
    // Sum of uniforms: close enough to a bell curve, and the same in every browser.
    const r = this.random;
    return (r() + r() + r() + r() + r() + r() - 3) * 1.414;
  }
  score(brain, seconds) {
    const run = new Runner(this.rig, brain, this.world);
    // Short tries stop early when it's stuck. Full ones never do: a blob that stopped at 3 metres could still roll back to -5.
    const d = run.run(seconds, [], seconds < 20 ? 4 : 0);
    return grade(run, d, this.rig);
  }
  // One round: everyone tries once. Returns the crowd, furthest first.
  *tryAll(seconds) {
    const { n, crowd, keep } = this;
    const first = this.round === 0 && this.fresh;
    const size = first ? crowd * 3 : crowd;
    const all = [];
    for (let i = 0; i < size; i++) {
      const b = new Float64Array(n);
      for (let d = 0; d < n; d++) {
        b[d] = tidy(first ? (this.random() * 2 - 1) * 0.8 : clamp(this.mean[d] + this.sigma[d] * this.gauss(), -1, 1));
      }
      all.push({ brain: b, score: this.score(b, seconds) });
      yield;
    }
    if (!first) all.push({ brain: this.best.brain, score: this.score(this.best.brain, seconds) });
    all.sort((a, b) => b.score - a.score);
    this.best = { brain: Float64Array.from(all[0].brain), score: all[0].score };
    const k = first ? 3 : keep;
    let sum = 0;
    const weight = [];
    for (let i = 0; i < k; i++) { weight.push(k - i); sum += k - i; }
    for (let d = 0; d < n; d++) {
      let m = 0;
      for (let i = 0; i < k; i++) m += (weight[i] / sum) * all[i].brain[d];
      if (first) m = all[0].brain[d];
      let v = 0;
      for (let i = 0; i < k; i++) { const e = all[i].brain[d] - this.mean[d]; v += (weight[i] / sum) * e * e; }
      if (!first) this.sigma[d] = clamp(0.75 * this.sigma[d] + 0.25 * Math.sqrt(v) * 1.15, 0.06, 0.5);
      else this.sigma[d] = 0.3;
      this.mean[d] = m;
    }
    this.round++;
    return all;
  }
}
