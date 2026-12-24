// Add <script src="/count.js" defer></script> to every page people play on.
// The visit dates stay in this browser. The server only hears "one more person" and "someone came back".
// A person counts after a real tap, click or key press. Automated browsers don't count.
// To leave your own browser out, open any page with ?dont-count=1 once.
(() => {
  const KEY = "ag-visits";
  let seen;
  try {
    seen = JSON.parse(localStorage.getItem(KEY)) || {};
    if (new URLSearchParams(location.search).has("dont-count")) seen.skip = true;
    localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    return;
  }
  if (seen.skip || navigator.webdriver) return;

  const weekOf = (day) => {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };

  const count = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (seen.last === today) return;
    const week = weekOf(today);
    const events = ["person"];
    if (!seen.last) events.push("new");
    if (seen.week !== week) events.push("week");
    if (seen.last && seen.back !== week) {
      events.push("back");
      seen.back = week;
    }
    seen.last = today;
    seen.week = week;
    localStorage.setItem(KEY, JSON.stringify(seen));
    fetch("/api/count", { method: "POST", body: events.join(","), keepalive: true }).catch(() => {});
  };

  for (const type of ["pointerdown", "keydown"]) {
    addEventListener(type, (event) => event.isTrusted && count(), { capture: true, passive: true });
  }
})();
