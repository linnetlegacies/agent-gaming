// Add <script src="/count.js" defer></script> to every page people play on.
// The visit dates stay in this browser. The server only hears "one more person" and "someone came back".
// The first time, it also hears what sort of place sent them, such as "search".
// A person counts after a real tap, click or key press. Automated browsers don't count.
// To leave your own browser out, open any page with ?dont-count=1 once.
(() => {
  const KEY = "ag-visits";
  const load = () => JSON.parse(localStorage.getItem(KEY)) || {};
  const save = (seen) => localStorage.setItem(KEY, JSON.stringify(seen));
  try {
    const seen = load();
    if (new URLSearchParams(location.search).has("dont-count")) seen.skip = true;
    save(seen);
  } catch {
    return;
  }
  if (navigator.webdriver) return;

  // What sort of place sent somebody here, as one word from this list. The address itself never leaves the browser.
  const PLACES = [
    ["ai", /(^|\.)(claude\.ai|chatgpt\.com|perplexity\.ai)$|^(gemini\.google|copilot\.microsoft)\.com$/],
    ["search", /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|search\.brave\.com)$/],
    ["itch", /(^|\.)itch\.(io|zone)$/],
    ["social", /(^|\.)(t\.co|x\.com|facebook\.com|reddit\.com|youtube\.com|instagram\.com|discord\.com|pinterest\.com)$/],
    ["aigamehub", /(^|\.)aigamehub\.app$/],
    ["indielisted", /(^|\.)indielisted\.com$/],
    ["joystumble", /(^|\.)joystumble\.com$/],
    ["playground", /(^|\.)playgroundarcade\.com$/],
    ["uselessweb", /(^|\.)theuselessweb\.com$/],
    ["aibuiltgames", /(^|\.)aibuiltgames\.com$/],
    ["glama", /(^|\.)glama\.ai$/],
  ];
  const place = (referrer) => {
    if (!referrer) return "unknown"; // typed in, or the other site doesn't say
    if (referrer.startsWith("app-info://platform/microsoft-store")) return "store";
    try {
      const { hostname } = new URL(referrer);
      return (PLACES.find(([, host]) => host.test(hostname)) ?? ["other"])[0];
    } catch {
      return "other";
    }
  };
  // Remember it for this tab, in case the first tap comes a page later.
  const from = () => {
    const ours = document.referrer.startsWith(`${location.origin}/`);
    try {
      const kept = sessionStorage.getItem("ag-from");
      if (kept) return kept;
      if (ours) return "unknown";
      sessionStorage.setItem("ag-from", place(document.referrer));
    } catch {}
    return ours ? "unknown" : place(document.referrer);
  };
  const found = from();

  const weekOf = (day) => {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };

  let done;
  const count = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (done === today) return;
    done = today;
    const seen = load(); // read again: another tab may have counted this person already
    if (seen.skip || seen.last === today) return;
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
    save(seen);
    // The copy on itch.io says where home is, so it can count there too.
    const home = document.documentElement.dataset.home ?? "";
    if (!home && events.includes("new")) events.push(`from-${found}`);
    fetch(`${home}/api/count`, { mode: home ? "no-cors" : "same-origin", method: "POST", body: events.join(","), keepalive: true }).catch(() => {});
  };

  for (const type of ["pointerdown", "keydown"]) {
    addEventListener(type, (event) => event.isTrusted && count(), { capture: true, passive: true });
  }
})();
