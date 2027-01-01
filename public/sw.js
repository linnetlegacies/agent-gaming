// Lets the game run with no internet after one visit: in a car, on a plane, at a cabin.
// The network always comes first, so a new version is never hidden behind an old copy.
// The copy is replaced as a whole or not at all, because files from two versions may not work together.
const COPY = "stampede";
const FILES = [
  "/", "/count.js", "/icon.svg", "/site.webmanifest",
  "/game/ask.js", "/game/draw.js", "/game/film.js", "/game/fonts/bagel.woff2", "/game/learn.js", "/game/link.js", "/game/main.js", "/game/photo.js",
  "/game/rig.js", "/game/rivals.js", "/game/scene.js", "/game/sim.js", "/game/sound.js", "/game/style.css", "/game/worker.js", "/game/worlds.js",
];

async function keep() {
  const got = await Promise.all(FILES.map((f) => fetch(f, { cache: "no-cache" })));
  // Just after publishing, some files can be missing for a minute. Then the old copy stays.
  if (got.some((r) => !r.ok)) throw new Error("not every file is there yet");
  const copy = await caches.open(COPY);
  await Promise.all(FILES.map((f, i) => copy.put(f, got[i])));
}

addEventListener("install", (e) => { skipWaiting(); e.waitUntil(keep()); });
addEventListener("activate", (e) => e.waitUntil(clients.claim()));
addEventListener("fetch", (e) => {
  const { origin, pathname } = new URL(e.request.url);
  if (e.request.method !== "GET" || origin !== location.origin) return;
  // A sent race or an AI's drawing is the same page. What's after # never comes through here.
  const file = e.request.mode === "navigate" && /^\/(race|meet)\//.test(pathname) ? "/" : pathname;
  if (!FILES.includes(file)) return;
  e.respondWith(fetch(e.request).catch(async (error) => {
    const kept = await (await caches.open(COPY)).match(file);
    if (kept) return kept;
    throw error;
  }));
  if (e.request.mode === "navigate") e.waitUntil(keep().catch(() => {}));
});
