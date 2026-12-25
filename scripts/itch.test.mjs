import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { itchPage } from "./itch.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
itchPage(read("public/index.html")); // throws if a path would break inside itch.io's frame
assert.ok(!/url\(["']?\//.test(read("public/game/style.css")), "style.css must use relative paths");
const ITCH = new RegExp(/ITCH = \/(.+)\/;/.exec(read("src/numbers.js"))[1]);
assert.ok(ITCH.test("https://html-classic.itch.zone") && ITCH.test("https://html.itch.zone"));
for (const bad of ["https://itch.zone.evil.com", "http://html.itch.zone", "https://evil.com/.itch.zone", "null"]) assert.ok(!ITCH.test(bad), bad);
console.log("ok: itch.io copy");
