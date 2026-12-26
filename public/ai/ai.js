// The page for playing with your own AI: copies the message, and paints the three examples from their links.
import { fromWords } from "/game/ask.js";
import { addEyes, paintDrawing } from "/game/draw.js";
import { buildRig, sort } from "/game/rig.js";

const ask = document.getElementById("ask");
for (const button of [document.getElementById("copy"), document.getElementById("copy2")]) {
  const label = button.textContent;
  button.addEventListener("click", async () => {
    let copied = true;
    try { await navigator.clipboard.writeText(ask.value); } catch { ask.focus(); ask.select(); copied = document.execCommand("copy"); }
    button.textContent = copied ? "Copied. Now paste it to your AI" : "Select the text below and copy it";
    setTimeout(() => { button.textContent = label; }, 4000);
    try {
      if (copied && !navigator.webdriver && !JSON.parse(localStorage.getItem("ag-visits"))?.skip) fetch("/api/count", { method: "POST", body: "ask", keepalive: true }).catch(() => {});
    } catch {}
  });
}
for (const card of document.querySelectorAll(".card")) {
  const drawing = fromWords(card.hash.slice(6))?.drawing;
  if (!drawing) continue;
  const ctx = card.querySelector("canvas").getContext("2d");
  ctx.scale(0.6, 0.6);
  paintDrawing(ctx, addEyes(drawing, buildRig(drawing)), sort(drawing));
}
