import { EVENTS, Numbers } from "./numbers.js";

export { Numbers };

const numbers = (env) => env.NUMBERS.get(env.NUMBERS.idFromName("site"));

// Call this from any route that agents use, so they are never counted as people.
export const countAgent = (env) => numbers(env).add(["agent"]);

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    if (pathname === "/api/numbers" && request.method === "GET") {
      return Response.json(await numbers(env).read(), { headers: { "cache-control": "public, max-age=30" } });
    }

    if (pathname === "/api/count" && request.method === "POST") {
      if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
      const sent = (await request.text()).slice(0, 100).split(",");
      const events = EVENTS.filter((event) => sent.includes(event));
      if (events.length) await numbers(env).add(events);
      return new Response(null, { status: 204 });
    }

    if (pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
