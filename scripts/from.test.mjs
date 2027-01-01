// Runs count.js the way a browser would and checks the one word it sends about where somebody came from.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code = readFileSync(new URL("../public/count.js", import.meta.url), "utf8");
const allowed = readFileSync(new URL("../src/numbers.js", import.meta.url), "utf8").match(/FROM = \[(.*?)\]/)[1].match(/[a-z]+/g);
const box = (start = {}) => ({ all: { ...start }, getItem(k) { return this.all[k] ?? null; }, setItem(k, v) { this.all[k] = v; } });

function visit(referrer, { local = box(), session = box(), home } = {}) {
  const sent = [], heard = {};
  vm.runInNewContext(code, {
    localStorage: local, sessionStorage: session, navigator: {}, URL, URLSearchParams,
    location: { search: "", origin: "https://agentgaming.app" },
    document: { referrer, documentElement: { dataset: home ? { home } : {} } },
    addEventListener: (type, f) => { heard[type] = f; },
    fetch: (url, { body }) => { sent.push(body); return Promise.resolve(); },
  });
  return { tap: () => { heard.pointerdown({ isTrusted: true }); return sent; } };
}
const word = (referrer, options) => visit(referrer, options).tap()[0].split(",").find((w) => w.startsWith("from-"));

for (const [referrer, place] of [
  ["https://www.google.com/", "search"], ["https://www.google.co.uk/", "search"], ["https://gemini.google.com/", "ai"], ["https://claude.ai/", "ai"],
  ["https://agentgamingapp.itch.io/", "itch"], ["https://t.co/abc", "social"], ["https://aigamehub.app/", "aigamehub"], ["https://www.indielisted.com/", "indielisted"],
  ["https://joystumble.com/", "joystumble"], ["https://playgroundarcade.com/", "playground"], ["https://theuselessweb.com/", "uselessweb"], ["https://aibuiltgames.com/", "aibuiltgames"], ["https://glama.ai/", "glama"],
  ["app-info://platform/microsoft-store", "store"], ["https://notgoogle.com/", "other"], ["https://school.example/secret?x=1", "other"], ["", "unknown"],
]) {
  assert.equal(word(referrer), `from-${place}`, referrer);
  assert.ok(allowed.includes(place), `${place} is missing from FROM in src/numbers.js`);
}
for (const [, place] of code.matchAll(/^ {4}\["([a-z]+)",/gm)) assert.ok(allowed.includes(place), `${place} is missing from FROM`);

const session = box(); // lands on /ai/ from a search, taps for the first time on the game
visit("https://www.bing.com/", { session });
assert.equal(word("https://agentgaming.app/ai/", { session }), "from-search");

const local = box();
visit("https://t.co/a", { local }).tap();
assert.deepEqual(visit("https://t.co/a", { local }).tap(), [], "the same day counts once");
const old = box({ "ag-visits": JSON.stringify({ last: "2026-01-01", week: "2025-12-29" }) });
assert.equal(word("https://www.google.com/", { local: old }), undefined, "only new people");
assert.equal(word("https://x.itch.zone/", { home: "https://agentgaming.app" }), undefined, "the itch.io copy is counted apart");
console.log("ok: where new people come from");
