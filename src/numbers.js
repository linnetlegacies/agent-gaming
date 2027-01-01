import { DurableObject } from "cloudflare:workers";
import { isoWeek } from "./week.js";

// How many people play, without knowing who anyone is.
// Browsers send only words from this list. No ids, cookies, addresses or names are sent or kept.
export const EVENTS = ["person", "new", "week", "back"];
// What people did, once per press: drew a creature, ran a race, raced someone on the same phone, sent a race, opened a sent race, made a video,
// raced a house creature that had practised (rematch), beat one at its very best (champ),
// ran the four creatures on the page for classrooms and families (learn), woke up a creature an AI drew (met), copied the message for their AI (ask),
// opened a race from a creature that learned to walk inside a chat (chat),
// used a drawing from paper (photo).
export const PRESSES = ["drew", "raced", "two", "sent", "link", "film", "rematch", "champ", "learn", "met", "ask", "chat", "photo"];
// What sort of place sent somebody who is new, kept as "from-search" and so on. The list with addresses is in public/count.js.
export const FROM = ["ai", "search", "itch", "social", "aigamehub", "indielisted", "joystumble", "playground", "uselessweb", "aibuiltgames", "glama", "store", "other", "unknown"].map((place) => `from-${place}`);
// Where the copy on itch.io runs. What happens there is kept apart, as "itch-drew" and so on. "itch" alone is people who played there.
export const ITCH = /^https:\/\/[a-z0-9-]+\.itch\.zone$/;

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
    this.sql.exec("CREATE TABLE IF NOT EXISTS presses (day TEXT, press TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, press)) WITHOUT ROWID");
  }

  press(name) {
    this.sql.exec(
      "INSERT INTO presses VALUES (?, ?, 1) ON CONFLICT (day, press) DO UPDATE SET n = n + 1",
      new Date().toISOString().slice(0, 10),
      name,
    );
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
    const presses = {};
    for (const row of this.sql.exec("SELECT * FROM presses ORDER BY day")) (presses[row.day] ??= {})[row.press] = row.n;
    return { this_week: isoWeek(), weeks: Object.values(weeks), days, presses };
  }
}
