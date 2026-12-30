import { NAMES } from "../public/game/link.js";
import { mcp } from "./mcp.js";
import { EVENTS, FROM, ITCH, Numbers, PRESSES } from "./numbers.js";

export { Numbers };

const numbers = (env) => env.NUMBERS.get(env.NUMBERS.idFromName("site"));

// Call this from any route that agents use, so they are never counted as people.
export const countAgent = (env) => numbers(env).add(["agent"]);

// Keeps one visitor from running up the bill. The address is used for this check only and never stored.
async function tooMany(request, limit) {
  const { success } = await limit.limit({ key: request.headers.get("cf-connecting-ip") ?? "local" });
  return success ? null : new Response("Too many requests. Try again in a minute.", { status: 429 });
}

async function api(request, env, pathname) {
  const full = await tooMany(request, env.LIMIT);
  if (full) return full;

  if (pathname === "/api/numbers" && request.method === "GET") {
    return Response.json(await numbers(env).read(), { headers: { "cache-control": "public, max-age=30" } });
  }

  if (pathname === "/api/count" && request.method === "POST") {
    const itch = ITCH.test(request.headers.get("origin") ?? "");
    if (!itch && request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
    if (!(Number(request.headers.get("content-length") ?? NaN) <= 100)) return new Response(null, { status: 413 });
    const sent = (await request.text()).split(",");
    const events = EVENTS.filter((event) => sent.includes(event));
    if (events.length) {
      await numbers(env).add(events);
      if (itch && events.includes("person")) await numbers(env).press("itch");
      const from = events.includes("new") && !itch && FROM.find((place) => sent.includes(place));
      if (from) await numbers(env).press(from);
    } else if (PRESSES.includes(sent[0])) await numbers(env).press(itch ? `itch-${sent[0]}` : sent[0]);
    return new Response(null, { status: 204 });
  }

  return new Response("Not found", { status: 404 });
}

// A sent race: /race/pickle/26.0#r=... The part after # holds the drawing and never reaches us.
// The name has to be one of ours and the rest a number, so nobody can put their own words in the preview.
// A creature an AI drew: /meet/pickle#draw=... It hasn't learned anything, so there is only a name to show.
async function race(request, env, pathname) {
  const [, kind, who, far, more] = pathname.split("/");
  const name = NAMES.find((n) => n.toLowerCase().replaceAll(" ", "-") === who);
  const meet = kind === "meet";
  if (!name || more !== undefined || (meet ? far !== undefined : !/^\d{1,3}\.\d$/.test(far ?? ""))) return null;
  const page = await env.ASSETS.fetch(new Request(new URL("/", request.url), { headers: request.headers }));
  if (page.status !== 200) return page;
  const title = meet ? `${name} can't walk yet. Wake it up?` : `${name} ran ${far} m. Can your creature beat it?`;
  const text = meet ? "An AI drew it. Watch it teach itself to walk, then draw your own and race it. Free, nothing to install." : "Draw a creature. It learns to walk, then races. Free, nothing to install.";
  const here = `${new URL(request.url).origin}${pathname}`;
  const set = { element: (e) => { e.setAttribute("content", title); } };
  return new HTMLRewriter()
    .on('meta[property="og:title"]', set)
    .on('meta[property="og:description"]', { element: (e) => { e.setAttribute("content", text); } })
    .on('meta[property="og:url"]', { element: (e) => { e.setAttribute("content", here); } })
    .on('link[rel="canonical"]', { element: (e) => { e.setAttribute("href", here); } })
    .on("title", { element: (e) => { e.setInnerContent(title); } })
    .transform(page);
}

// Where people's AIs connect. Open to any page, because it has no accounts and keeps nothing.
const OPEN = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "*", "access-control-max-age": "86400" };
async function agents(request, env, ctx) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: OPEN });
  // Somebody who opens the address in a browser gets the page that explains it.
  if (request.method === "GET" && (request.headers.get("accept") ?? "").includes("text/html")) return Response.redirect(new URL("/ai/", request.url).href, 302);
  // AI apps connect from their own servers, so one address can be thousands of families. It gets far more room than one visitor does.
  let answer = await tooMany(request, env.APPS);
  if (!answer) {
    const asked = request.method === "POST" && Number(request.headers.get("content-length") ?? 0) <= 65536 ? await request.clone().json().catch(() => null) : null;
    if (asked?.method === "tools/call") ctx.waitUntil(countAgent(env));
    answer = await mcp.fetch(request);
  }
  const headers = new Headers(answer.headers);
  for (const [k, v] of Object.entries(OPEN)) headers.set(k, v);
  return new Response(answer.body, { status: answer.status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const { pathname, origin } = new URL(request.url);
    if (pathname.startsWith("/api/")) return api(request, env, pathname);
    if (pathname === "/mcp") return agents(request, env, ctx);
    if (/^\/(race|meet)\//.test(pathname)) {
      const page = await race(request, env, pathname);
      if (page) return page;
    }
    const page = await env.ASSETS.fetch(request);
    // Old addresses go to the game instead of a blank page. Missing files still say they are missing.
    return page.status === 404 && (!pathname.includes(".") || /^\/(race|meet)\//.test(pathname)) ? Response.redirect(`${origin}/`, 302) : page;
  },
};
