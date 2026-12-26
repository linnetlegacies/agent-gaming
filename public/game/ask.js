// A creature written out so any AI can draw one: #draw=Pickle_orange,300,400,380,320_black,390,545,350,640
// First a name from our list, then each line as a colour and x,y pairs on a board of 1000 by 1000. y goes down.
// It has learned nothing yet: the device that opens the link teaches it.
import { MAX_LINES, NAMES, simplify } from "./link.js";
import { buildRig } from "./rig.js";

export const COLOURS = ["orange", "yellow", "green", "blue", "purple", "pink", "black"];
// The creatures that live in each place. Two with one name in a race would be confusing.
export const HOUSE = ["Sprocket", "Dumpling", "Queen Hop", "Moonpie", "Twiglet", "Clompers", "Radish", "Bumble", "Professor Knees", "Pebble"];
export const GUESTS = NAMES.filter((n) => !HOUSE.includes(n));

const plain = (s) => s.toLowerCase().replace(/[^a-z]/g, "");

// Links come from anywhere and AIs make small mistakes, so odd lines are left out and odd names ignored.
// Returns null if what is left isn't a creature. name is undefined if it isn't one of ours.
export function fromWords(text) {
  try {
    if (text.length > 20000) return null;
    const lines = [];
    let name;
    for (const part of decodeURIComponent(text).split("_")) {
      const [word, ...rest] = part.split(",");
      const p = rest.map(Number);
      if (!rest.length) { name ??= GUESTS.find((n) => plain(n) === plain(word)); continue; }
      if (p.length % 2) p.pop();
      if (p.length < 4 || p.length > 400 || lines.length >= MAX_LINES || !p.every(Number.isFinite)) continue;
      const c = COLOURS.indexOf(plain(word));
      lines.push({ c: c < 0 ? 0 : c, p: simplify(p.map((v) => Math.max(14, Math.min(986, v)))) });
    }
    const drawing = { lines, eyes: [] };
    return lines.length && buildRig(drawing) ? { name, drawing } : null;
  } catch {
    return null;
  }
}

export const toWords = (name, lines) =>
  [name.replaceAll(" ", "-"), ...lines.map((l) => [COLOURS[l.c], ...l.p].join(","))].join("_");
