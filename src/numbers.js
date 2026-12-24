import { DurableObject } from "cloudflare:workers";
import { isoWeek } from "./week.js";

// How many people play, without knowing who anyone is.
// Browsers send only words from this list. No ids, cookies, addresses or names are sent or kept.
export const EVENTS = ["person", "new", "week", "back"];

// One row a day, so each count writes one row.
export class Numbers extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS days (
      day TEXT PRIMARY KEY,
      person INTEGER NOT NULL DEFAULT 0,
      new INTEGER NOT NULL DEFAULT 0,
      week INTEGER NOT NULL DEFAULT 0,
      back INTEGER NOT NULL DEFAULT 0,
      agent INTEGER NOT NULL DEFAULT 0
    ) WITHOUT ROWID`);
  }

  add(events) {
    const n = (event) => Number(events.includes(event));
    this.sql.exec(
      `INSERT INTO days VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (day) DO UPDATE SET
        person = person + excluded.person, new = new + excluded.new, week = week + excluded.week,
        back = back + excluded.back, agent = agent + excluded.agent`,
      new Date().toISOString().slice(0, 10),
      n("person"),
      n("new"),
      n("week"),
      n("back"),
      n("agent"),
    );
  }

  read() {
    const days = [];
    const weeks = {};
    for (const row of this.sql.exec("SELECT * FROM days ORDER BY day")) {
      days.push({ day: row.day, people: row.person, new: row.new, agents: row.agent });
      const w = (weeks[isoWeek(row.day)] ??= { week: isoWeek(row.day), people: 0, came_back: 0, agents: 0 });
      w.people += row.week;
      w.came_back += row.back;
      w.agents += row.agent;
    }
    return { this_week: isoWeek(), weeks: Object.values(weeks), days };
  }
}
