import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import * as z from "zod";
import { COLOURS, GUESTS, fromWords, toWords } from "../public/game/ask.js";
import { MAX_LINES } from "../public/game/link.js";
import { sort } from "../public/game/rig.js";

// Lets somebody's AI draw a creature for them. It answers with a link and keeps nothing.
// Nothing an AI writes comes back out as words: a name from our list, colours and numbers are all it can send.
const HOW = `Draw an original creature for Scribble Stampede, a free browser game for families, and get a link. Whoever opens the link watches the drawing teach itself to walk, then draws their own to race it.

Use it when someone wants a creature, a game to play with a child, or something to race.

How to draw one that walks:
- The board is 1000 by 1000. x goes right, y goes DOWN, so feet have the biggest y. The creature runs to the right.
- Body first: one closed shape of 8 to 14 points that ends where it began, about 300 to 500 wide, in the middle of the board.
- A head is a second closed shape that overlaps the body.
- Each leg, arm or tail is its own line that STARTS on the edge of the body and ends away from it. 3 to 5 points, bent at the knee. Legs should all reach about the same y.
- 2 to 6 legs work well. Eyes are added for you.
- Make something up. Don't draw characters from films, games or shows.`;

function creature({ name, lines }) {
  const words = toWords(name, lines.map((l) => ({ c: COLOURS.indexOf(l.colour), p: l.points })));
  const got = fromWords(words);
  if (!got) {
    return { isError: true, content: [{ type: "text", text: "That didn't make a creature. It needs a body: one closed shape at least 100 wide, or one long line. Points are x, y, x, y and so on, from 0 to 1000." }] };
  }
  const seen = sort(got.drawing), limbs = seen.limbs.length;
  const link = `https://agentgaming.app/meet/${name.toLowerCase().replaceAll(" ", "-")}#draw=${toWords(name, got.drawing.lines)}`;
  const about = limbs ? `The game found ${limbs} ${limbs === 1 ? "part" : "parts"} it can move.` : "The game found nothing it can move, so it can only roll. Start each leg on the edge of the body and end it well outside.";
  return {
    content: [{ type: "text", text: `${name} is ready. ${about}\n\nGive them this whole link, unchanged:\n${link}\n\nIt can't walk yet. They press "Wake it up" and watch it learn on their own device, which takes under a minute. Then they can draw a creature to race it. Free, no account.` }],
    structuredContent: { link, name, moving_parts: limbs },
  };
}

export const mcp = createMcpHandler(() => {
  const server = new McpServer({ name: "scribble-stampede", title: "Scribble Stampede", version: "1.0.0", websiteUrl: "https://agentgaming.app/ai/" });
  server.registerTool("draw_creature", {
    title: "Draw a creature",
    description: HOW,
    inputSchema: z.object({
      name: z.enum(GUESTS).describe("Its name. Only these are allowed."),
      lines: z.array(z.object({
        colour: z.enum(COLOURS),
        points: z.array(z.number().min(0).max(1000)).min(4).max(120).describe("x, y, x, y and so on"),
      })).min(1).max(MAX_LINES).describe("Each line of the drawing. The body comes first."),
    }),
    outputSchema: z.object({ link: z.string(), name: z.string(), moving_parts: z.number() }),
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, creature);
  return server;
}, { maxRequestBodySize: 65536, maxSubscriptions: 10 });
