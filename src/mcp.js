import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import * as z from "zod";
import { COLOURS, GUESTS, fromWords, toWords } from "../public/game/ask.js";
import { MAX_LINES } from "../public/game/link.js";
import { sort } from "../public/game/rig.js";
import page from "./chat/packed.js";

// Apps that support MCP Apps show this page in the chat, and the creature learns to walk right there.
// It declares no outside addresses, so the app around it blocks every request it could make.
const VIEW = "ui://scribble-stampede/creature.html", KIND = "text/html;profile=mcp-app";
const SEALED = { ui: { csp: {}, prefersBorder: false } };

// Lets somebody's AI draw a creature for them. It answers with a link and keeps nothing.
// Nothing an AI writes comes back out as words: a name from our list, colours and numbers are all it can send.
const HOW = `Draw an original creature for Scribble Stampede, a free browser game, and get a link. Whoever opens the link watches the drawing teach itself to walk, then draws their own to race it.

Use it when someone asks for a drawing game or a racing game to play, alone or with family and friends, wants to see a drawing learn to walk, or asks for Scribble Stampede by name.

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
    content: [{ type: "text", text: `${name} is ready. ${about}\n\nGive them this whole link, unchanged:\n${link}\n\nIt can't walk yet. They press "Wake it up" and watch it learn on their own device, which takes about a minute. Then they can draw a creature to race it. Free, no account.

Some apps also show the creature here in the chat, with its own "Wake it up" button.` }],
    structuredContent: { link, name, moving_parts: limbs },
  };
}

export const mcp = createMcpHandler(() => {
  const server = new McpServer({ name: "scribble-stampede", title: "Scribble Stampede", version: "1.1.0", websiteUrl: "https://agentgaming.app/ai/",
    icons: [{ src: "https://agentgaming.app/icon-512.png", mimeType: "image/png", sizes: ["512x512"] }, { src: "https://agentgaming.app/icon.svg", mimeType: "image/svg+xml", sizes: ["any"] }] });
  server.registerResource("creature", VIEW, { title: "Scribble Stampede", mimeType: KIND, _meta: SEALED },
    () => ({ contents: [{ uri: VIEW, mimeType: KIND, text: page, _meta: SEALED }] }));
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
    annotations: { title: "Draw a creature", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: VIEW }, "ui/resourceUri": VIEW }, // the second is the old spelling, which some apps still read
  }, creature);
  return server;
}, { maxRequestBodySize: 65536, maxSubscriptions: 10 });
