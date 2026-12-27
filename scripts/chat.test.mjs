// The creature that learns to walk inside a chat: packed from the current game, sealed, and offered with the tool.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mcp } from "../src/mcp.js";
import { packed } from "./chat.mjs";

assert.equal(readFileSync(new URL("../src/chat/packed.js", import.meta.url), "utf8"), await packed(), "run node scripts/chat.mjs");

const ask = async (method, params) => {
  const answer = await mcp.fetch(new Request("https://agentgaming.app/mcp", {
    method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }));
  return JSON.parse(/^data: (.+)$/m.exec(await answer.text())[1]).result;
};
const { tools: [tool] } = await ask("tools/list", {});
assert.ok(tool.annotations.title && tool.annotations.readOnlyHint, "Claude's directory wants both inside annotations");
const { contents: [page] } = await ask("resources/read", { uri: tool._meta.ui.resourceUri });
assert.equal(page.mimeType, "text/html;profile=mcp-app");
assert.deepEqual(page._meta.ui.csp, {}, "it asks for no outside addresses");
assert.match(page.text, /^<!doctype html>/);
for (const no of [/\bfetch\(/, /XMLHttpRequest/, /new Worker/, /<(script|link|img)[^>]+(src|href)=/, /@import/, /url\(/]) assert.doesNotMatch(page.text, no);
console.log("ok: the creature in a chat");
