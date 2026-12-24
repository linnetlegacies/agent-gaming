import { DurableObject } from "cloudflare:workers";
import { isoWeek } from "./week.js";

// How many people play, without knowing who anyone is.
// Browsers send only words from this list. No ids, cookies, addresses or names are sent or kept.
export const EVENTS = ["person", "new", "week", "back"];

export class Numbers extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS counts (day TEXT, event TEXT, n INTEGER, PRIMARY KEY (day, event))");
  }

  add(events) {
    const day = new Date().toISOString().slice(0, 10);
    for (const event of events) {
      this.sql.exec(
        "INSERT INTO counts VALUES (?, ?, 1) ON CONFLICT (day, event) DO UPDATE SET n = n + 1",
        day,
        event,
      );
    }
  }

  read() {
    const days = {};
    const weeks = {};
    for (const { day, event, n } of this.sql.exec("SELECT day, event, n FROM counts ORDER BY day")) {
      const d = (days[day] ??= { day, people: 0, new: 0, agents: 0 });
      const w = (weeks[isoWeek(day)] ??= { week: isoWeek(day), people: 0, came_back: 0, agents: 0 });
      if (event === "person") d.people = n;
      if (event === "new") d.new = n;
      if (event === "week") w.people += n;
      if (event === "back") w.came_back += n;
      if (event === "agent") {
        d.agents = n;
        w.agents += n;
      }
    }
    return { this_week: isoWeek(), weeks: Object.values(weeks), days: Object.values(days) };
  }
}
