import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isoWeek } from "../src/week.js";

assert.equal(isoWeek("2026-12-24"), "2026-W52");
assert.equal(isoWeek("2026-12-27"), "2026-W52");
assert.equal(isoWeek("2026-12-28"), "2026-W53");
assert.equal(isoWeek("2027-01-03"), "2026-W53");
assert.equal(isoWeek("2027-01-04"), "2027-W01");

const log = JSON.parse(readFileSync(new URL("../public/studio/log.json", import.meta.url), "utf8"));
assert.ok(log.now.text && !Number.isNaN(Date.parse(log.now.at)), "log.json needs now.text and now.at");
for (const entry of log.entries) {
  assert.ok(entry.title && entry.did && !Number.isNaN(Date.parse(entry.at)), "each log entry needs at, title and did");
}
console.log("ok: weeks and studio log");
