import { NAMES } from "../public/game/link.js";
import { EVENTS, ITCH, Numbers, PRESSES } from "./numbers.js";

export { Numbers };

const numbers = (env) => env.NUMBERS.get(env.NUMBERS.idFromName("site"));

// Call this from any route that agents use, so they are never counted as people.
export const countAgent = (env) => numbers(env).add(["agent"]);

async function api(request, env, pathname) {
  // Keeps one visitor from running up the bill. The address is used for this check only and never stored.
  const { success } = await env.LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "local" });
  if (!success) return new Response("Too many requests. Try again in a minute.", { status: 429 });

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
    } else if (PRESSES.includes(sent[0])) await numbers(env).press(itch ? `itch-${sent[0]}` : sent[0]);
    return new Response(null, { status: 204 });
  }

  return new Response("Not found", { status: 404 });
}

// A sent race: /race/pickle/26.0#r=... The part after # holds the drawing and never reaches us.
// The name has to be one of ours and the rest a number, so nobody can put their own words in the preview.
async function race(request, env, pathname) {
  const [, , who, far] = pathname.split("/");
  const name = NAMES.find((n) => n.toLowerCase().replaceAll(" ", "-") === who);
  if (!name || !/^\d{1,3}\.\d$/.test(far ?? "")) return null;
  const page = await env.ASSETS.fetch(new Request(new URL("/", request.url), { headers: request.headers }));
  if (page.status !== 200) return page;
  const title = `${name} ran ${far} m. Can your creature beat it?`;
  const here = `${new URL(request.url).origin}/race/${who}/${far}`;
  const set = { element: (e) => { e.setAttribute("content", title); } };
  return new HTMLRewriter()
    .on('meta[property="og:title"]', set)
    .on('meta[property="og:description"]', { element: (e) => { e.setAttribute("content", "Draw a creature. It learns to walk, then races. Free, nothing to install."); } })
    .on('meta[property="og:url"]', { element: (e) => { e.setAttribute("content", here); } })
    .on('link[rel="canonical"]', { element: (e) => { e.setAttribute("href", here); } })
    .on("title", { element: (e) => { e.setInnerContent(title); } })
    .transform(page);
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (pathname.startsWith("/api/")) return api(request, env, pathname);
    if (pathname.startsWith("/race/")) {
      const page = await race(request, env, pathname);
      if (page) return page;
    }
    const page = await env.ASSETS.fetch(request);
    // Old addresses go to the game instead of a blank page. Missing files still say they are missing.
    return page.status === 404 && (!pathname.includes(".") || pathname.startsWith("/race/")) ? Response.redirect(`${origin}/`, 302) : page;
  },
};
