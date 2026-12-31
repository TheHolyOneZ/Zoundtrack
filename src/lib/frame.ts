import type { Layout } from "./layout";

export interface Box {
  parts: string[];
  way: "row" | "column";
  look: Look;
  align: "start" | "center" | "end" | "between";
  gap: number;
  pad: number;
}
export type Look = "pane" | "solid" | "color" | "bare";
export interface Frame {
  columns: string;
  rows: string;
  areas: string[];
  boxes: Record<string, Box>;
  gap: number;
  pad: number;
  small: Omit<Frame, "small"> | null;
}

export const PARTS: Record<string, string> = {
  page: "The page",
  side: "Side pane",
  mark: "Zoundtrack sign",
  name: "Name",
  ways: "Back and forward",
  search: "Search",
  hub: "Bring in, give away",
  window: "Window buttons",
  places: "Places as words",
  icons: "Places as icons",
  playlists: "Playlists as covers",
  names: "Playlists as names",
  cover: "Cover",
  art: "Record",
  song: "Title and artists",
  title: "Title, large",
  like: "Heart",
  keys: "Play, back, next",
  timeline: "Timeline",
  tools: "Buttons of the player",
  volume: "Volume",
  queue: "Queue",
  lyrics: "Lyrics",
  line: "Line that is sung",
  spectrum: "Spectrum",
  dots: "Cover in dots",
  clock: "Clock",
  date: "Date",
  gap: "Space",
};
const EXTRA = new Set(
  "side queue lyrics art dots spectrum clock date names playlists gap title line".split(" "),
);
const TEXT = /^text:.{1,80}$/s;
const PANEL = /^panel:[a-z0-9-]{1,40}\/[\w .-]{1,40}$/i;
const TRACK =
  /^(\d{1,4}(\.\d+)?(px|fr|%)|auto|min-content|max-content|minmax\((\d{1,4}(\.\d+)?(px|%)|0|auto|min-content),(\d{1,4}(\.\d+)?(px|fr|%)|auto|max-content)\))$/;
const NAME = /^[a-z][a-z0-9-]{0,20}$/;

export const tracks = (v: string) =>
  v
    .replace(/\s*,\s*/g, ",")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

const number = (v: unknown, most: number, usual: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(most, Math.max(0, v)) : usual;
const one = <T extends string>(v: unknown, all: readonly T[], usual: T): T =>
  all.includes(v as T) ? (v as T) : usual;

export const namesIn = (areas: string[]) => [
  ...new Set(areas.flatMap((l) => l.split(/\s+/)).filter((n) => n && n !== ".")),
];

export function crooked(areas: string[]): string | null {
  const grid = areas.map((l) => l.trim().split(/\s+/));
  for (const name of namesIn(areas)) {
    const at = grid.flatMap((row, y) => row.flatMap((n, x) => (n === name ? [[x, y]] : [])));
    const [xs, ys] = [at.map((p) => p[0]), at.map((p) => p[1])];
    const [w, h] = [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...ys) - Math.min(...ys) + 1];
    if (w * h !== at.length) return name;
  }
  return null;
}

function readOne(raw: Record<string, unknown>): Omit<Frame, "small"> {
  const columns = tracks(typeof raw.columns === "string" ? raw.columns : "");
  const rows = tracks(typeof raw.rows === "string" ? raw.rows : "");
  const odd = [...columns, ...rows].find((t) => !TRACK.test(t));
  if (odd) throw new Error(`“${odd.slice(0, 40)}” is not a size. Try 240px, 1fr, 30% or auto.`);
  if (!columns.length || !rows.length || columns.length > 8 || rows.length > 10)
    throw new Error("A frame needs 1 to 8 columns and 1 to 10 rows.");
  const areas = Array.isArray(raw.areas)
    ? raw.areas.filter((l): l is string => typeof l === "string").map((l) => l.trim().split(/\s+/))
    : [];
  if (areas.length !== rows.length)
    throw new Error(`There are ${rows.length} rows, but ${areas.length} lines in “areas”.`);
  areas.forEach((line, i) => {
    if (line.length !== columns.length)
      throw new Error(
        `Line ${i + 1} of “areas” has ${line.length} names, but there are ${columns.length} columns.`,
      );
  });
  const lines = areas.map((l) => l.join(" "));
  const bad = namesIn(lines).find((n) => !NAME.test(n));
  if (bad) throw new Error(`“${bad.slice(0, 40)}” cannot be the name of a box. Use small letters.`);
  const bent = crooked(lines);
  if (bent) throw new Error(`The box “${bent}” has to be one rectangle.`);
  const given = (raw.boxes ?? {}) as Record<string, unknown>;
  const boxes: Record<string, Box> = {};
  for (const name of namesIn(lines)) {
    const v = given[name];
    const b = (Array.isArray(v) ? { parts: v } : (v ?? {})) as Record<string, unknown>;
    const parts = (Array.isArray(b.parts) ? b.parts : [])
      .filter((p): p is string => typeof p === "string")
      .slice(0, 24);
    const strange = parts.find((p) => !(p in PARTS) && !TEXT.test(p) && !PANEL.test(p));
    if (strange) throw new Error(`Zoundtrack does not know the part “${strange.slice(0, 40)}”.`);
    boxes[name] = {
      parts,
      way: one(b.way, ["row", "column"], parts.includes("page") ? "column" : "row"),
      look: one(b.look, ["pane", "solid", "color", "bare"], "bare"),
      align: one(b.align, ["start", "center", "end", "between"], "start"),
      gap: number(b.gap, 60, 12),
      pad: number(b.pad, 60, 12),
    };
  }
  const all = Object.values(boxes).flatMap((b) => b.parts);
  if (!all.includes("page")) throw new Error("A frame needs the part “page” in one of its boxes.");
  const twice = ["page", "side"].find((p) => all.filter((x) => x === p).length > 1);
  if (twice) throw new Error(`The part “${twice}” can only be there once.`);
  return {
    columns: columns.join(" "),
    rows: rows.join(" "),
    areas: lines,
    boxes,
    gap: number(raw.gap, 40, 8),
    pad: number(raw.pad, 40, 8),
  };
}

export function readFrame(raw: unknown): Frame {
  if (!raw || typeof raw !== "object") throw new Error("The frame has to be a table.");
  const r = raw as Record<string, unknown>;
  const small =
    r.small && typeof r.small === "object" ? (r.small as Record<string, unknown>) : null;
  return {
    ...readOne(r),
    small: small
      ? readOne({ ...small, boxes: { ...(r.boxes as object), ...(small.boxes as object) } })
      : null,
  };
}

const nice = (p: string) => EXTRA.has(p) || TEXT.test(p) || PANEL.test(p);

export function shrink(frame: Omit<Frame, "small">, canGo = nice): Omit<Frame, "small"> {
  const grid = frame.areas.map((l) => l.split(" "));
  const columns = tracks(frame.columns);
  const spans = (name: string) =>
    new Set(grid.flatMap((r) => r.flatMap((n, x) => (n === name ? [x] : [])))).size;
  const free = columns.map((_, x) =>
    grid.every((row) => {
      const name = row[x];
      if (name === "." || spans(name) > 1) return true;
      return frame.boxes[name].parts.every(canGo);
    }),
  );
  const holdsPage = (x: number) => grid.some((row) => frame.boxes[row[x]]?.parts.includes("page"));
  const stay = columns.map((_, x) => !free[x] || holdsPage(x));
  if (stay.every(Boolean) || !stay.some(Boolean)) return frame;
  const areas = grid.map((row) => row.filter((_, x) => stay[x]).join(" "));
  const left = new Set(namesIn(areas));
  return {
    ...frame,
    columns: columns.filter((_, x) => stay[x]).join(" "),
    areas,
    boxes: Object.fromEntries(Object.entries(frame.boxes).filter(([n]) => left.has(n))),
  };
}

export const missing = (frame: Omit<Frame, "small">) => {
  const all = Object.values(frame.boxes).flatMap((b) => b.parts);
  return ["hub", "window"].filter((p) => !all.includes(p));
};

const bar = (parts: string[], more: Partial<Box> = {}): Partial<Box> => ({ parts, ...more });
const make = (raw: object) => readFrame(raw);

export const FRAMES: { id: string; name: string; frame: Frame; layout?: Partial<Layout> }[] = [
  {
    id: "columns",
    name: "Three columns",
    frame: make({
      columns: "232px 1fr 316px",
      rows: "52px 1fr 92px",
      areas: ["nav top top", "nav page side", "player player player"],
      boxes: {
        nav: bar(["mark", "places", "names"], { way: "column", look: "pane", gap: 14, pad: 14 }),
        top: bar(["ways", "search", "hub", "gap", "window"], { pad: 4 }),
        page: bar(["page"], { look: "pane", pad: 0 }),
        side: bar(["side"], { pad: 0 }),
        player: bar(["cover", "song", "like", "keys", "timeline", "tools"], {
          look: "pane",
          pad: 14,
        }),
      },
    }),
  },
  {
    id: "ontop",
    name: "Player on top",
    frame: make({
      columns: "1fr 320px",
      rows: "56px 116px 1fr",
      areas: ["top top", "player player", "page side"],
      boxes: {
        top: bar(["mark", "places", "gap", "search", "hub", "window"], { pad: 6 }),
        player: bar(["cover", "title", "keys", "timeline", "like", "tools"], {
          look: "color",
          gap: 18,
          pad: 16,
        }),
        page: bar(["page"], { look: "pane", pad: 0 }),
        side: bar(["side"], { pad: 0 }),
      },
    }),
  },
  {
    id: "record",
    name: "Large record",
    layout: { home: [{ id: "stage", off: true }] },
    frame: make({
      columns: "minmax(300px,34%) 1fr",
      rows: "52px 1fr",
      areas: ["now top", "now page"],
      boxes: {
        now: bar(["art", "title", "line", "timeline", "keys", "tools"], {
          way: "column",
          look: "pane",
          align: "center",
          gap: 18,
          pad: 28,
        }),
        top: bar(["ways", "places", "gap", "search", "hub", "window"], { pad: 4 }),
        page: bar(["page"], { look: "pane", pad: 0 }),
      },
    }),
  },
  {
    id: "desk",
    name: "Desk with everything",
    frame: make({
      columns: "64px 1fr 300px 300px",
      rows: "52px 1fr 84px",
      areas: ["rail top top top", "rail page queue words", "player player player player"],
      boxes: {
        rail: bar(["mark", "icons", "playlists"], { way: "column", look: "pane", pad: 8, gap: 10 }),
        top: bar(["ways", "search", "hub", "gap", "clock", "window"], { pad: 4 }),
        page: bar(["page"], { look: "pane", pad: 0 }),
        queue: bar(["queue"], { way: "column", look: "pane", pad: 0 }),
        words: bar(["lyrics"], { way: "column", look: "pane", pad: 0 }),
        player: bar(["cover", "song", "like", "keys", "timeline", "tools"], {
          look: "pane",
          pad: 14,
        }),
      },
    }),
  },
  {
    id: "bottom",
    name: "Everything below",
    frame: make({
      columns: "1fr 1fr 1fr",
      rows: "46px 1fr 74px 64px",
      areas: ["top top top", "page page page", "line line line", "song keys tools"],
      boxes: {
        top: bar(["text:Zoundtrack", "gap", "search", "hub", "window"], { pad: 6 }),
        page: bar(["page"], { pad: 0 }),
        line: bar(["spectrum", "timeline"], { way: "column", gap: 0, pad: 6 }),
        song: bar(["icons", "cover", "song", "like"], { gap: 14, pad: 10 }),
        keys: bar(["keys"], { align: "center" }),
        tools: bar(["tools"], { align: "end" }),
      },
    }),
  },
];
