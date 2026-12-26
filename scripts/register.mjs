// Puts server.json in the public MCP registry: node scripts/register.mjs <key.pem>   See "Playing with your own AI" in AGENTS.md.
// Behind a proxy, set NODE_USE_ENV_PROXY=1.
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";

const REGISTRY = "https://registry.modelcontextprotocol.io/v0";
const send = async (path, body, token) => {
  const answer = await fetch(REGISTRY + path, {
    method: "POST", body: JSON.stringify(body),
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
  });
  const text = await answer.text();
  if (!answer.ok) throw new Error(`${path} ${answer.status} ${text}`);
  return JSON.parse(text);
};
const timestamp = new Date().toISOString().replace(/\.\d+Z$/, "Z");
const signed_timestamp = sign(null, Buffer.from(timestamp), createPrivateKey(readFileSync(process.argv[2]))).toString("hex");
const { registry_token } = await send("/auth/http", { domain: "agentgaming.app", timestamp, signed_timestamp });
const done = await send("/publish", JSON.parse(readFileSync(new URL("../server.json", import.meta.url))), registry_token);
console.log(JSON.stringify(done, null, 2));
