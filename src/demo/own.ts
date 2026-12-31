import { flag } from "@/lib/flags";
import type { All, OwnFile } from "@/lib/own";

export function demoOwn(): All {
  if (flag("own") === "none" || flag("state") === "empty")
    return {
      files: [],
      lists: [],
      tags: {},
      liked: {},
      pins: [],
      folders: {},
      matches: {},
      known: {},
      watched: [],
      rules: [],
      people: [],
    };
  const made: [string, string, string, number, number, number][] = [
    ["Basement Take 4", "The Loose Wires", "Rehearsal Tapes", 2025, 214, 10],
    ["Basement Take 7 (louder)", "The Loose Wires", "Rehearsal Tapes", 2025, 231, 10],
    ["Grandpa's Accordion", "", "", 0, 96, -1],
    ["Km 0 (Live in Bremen)", "Nachtbus 9", "Bootleg, Row 3", 2024, 402, 3],
    ["Sleep Tape, Side B", "Mirelle Okto", "Cassettes", 1998, 1812, 5],
    ["Warm-up 128 bpm", "DJ Halbschlaf", "Set Tools", 2026, 366, 20],
    ["Ringtone nobody asked for", "DJ Halbschlaf", "Set Tools", 2026, 31, 20],
    ["Field Recording: Harbour, 5 a.m.", "Odd Harbour", "Cassettes", 2021, 644, 1],
  ];
  const start = Date.UTC(2026, 11, 29);
  const files = made.map(
    ([title, artist, album, year, seconds, cover], i): OwnFile => ({
      id: `file:demo${i}`,
      path: `/home/you/Music/${title}.flac`,
      title,
      artists: artist ? [artist] : [],
      album,
      year,
      number: i + 1,
      seconds,
      cover: cover < 0 ? null : `/demo/c-${String(cover).padStart(2, "0")}.jpg`,
      addedAt: start - i * 86_400_000 * 9,
    }),
  );
  return {
    files,
    lists: [
      { id: "list-demo1", title: "Band practice", songs: [], made: start },
      { id: "list-demo2", title: "For the long drive", songs: [], made: start - 1 },
    ].map((l, k) => ({
      ...l,
      songs: files
        .filter((_, i) => (k ? i > 2 : i < 2))
        .map((f) => ({ id: f.id }) as All["lists"][number]["songs"][number]),
    })),
    tags: {
      "file:demo0": ["band", "raw"],
      "file:demo1": ["band", "loud"],
      "file:demo3": ["live", "loud"],
      "file:demo4": ["sleep"],
      "file:demo5": ["dj"],
      "file:demo6": ["dj"],
      "file:demo7": ["sleep", "live"],
    },
    liked: { "file:demo1": start },
    pins: [],
    folders: {},
    matches: {},
    known: {},
    watched: [
      { path: "/home/you/Music", lists: true },
      { path: "/run/media/you/Big disk/Recordings", lists: false },
    ],
    rules: [
      { id: "r1", on: true, by: "artist", how: "has", what: "Loose Wires", list: "list-demo1" },
      { id: "r2", on: true, by: "minutes", how: "over", what: "10", tag: "long", like: true },
    ],
    people: [],
  };
}
