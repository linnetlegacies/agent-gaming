import { EVENTS, Numbers, PRESSES } from "./numbers.js";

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
    if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
    if (!(Number(request.headers.get("content-length") ?? NaN) <= 100)) return new Response(null, { status: 413 });
    const sent = (await request.text()).split(",");
    const events = EVENTS.filter((event) => sent.includes(event));
    if (events.length) await numbers(env).add(events);
    else if (PRESSES.includes(sent[0])) await numbers(env).press(sent[0]);
    return new Response(null, { status: 204 });
  }

  return new Response("Not found", { status: 404 });
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (pathname.startsWith("/api/")) return api(request, env, pathname);
    const page = await env.ASSETS.fetch(request);
    // Old addresses go to the game instead of a blank page. Missing files still say they are missing.
    return page.status === 404 && !pathname.includes(".") ? Response.redirect(`${origin}/`, 302) : page;
  },
};
