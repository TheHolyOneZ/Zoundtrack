import { invoke } from "@tauri-apps/api/core";
import { type Match, setMatch, useOwn } from "./own";
import type { Song } from "./types";
import { type Place, useUi } from "./ui";

export interface Raw {
  id: string;
  title: string;
  artists: string[];
  album: string;
  seconds: number;
  cover: string | null;
  year: number;
  explicit: boolean;
  isrc?: string;
}
export type Trouble = "offline" | "missing" | "changed" | "unknown";

export const WEB = "find:";
export const fromRaw = (r: Raw): Song => ({
  id: r.id,
  title: r.title,
  artists: (r.artists.length ? r.artists : ["Unknown artist"]).map((name) => ({
    id: WEB + name,
    name,
  })),
  album: {
    id: r.album ? `${WEB}${r.artists[0] ?? ""} ${r.album}` : "",
    title: r.album,
    cover: r.cover,
    year: r.year,
  },
  seconds: Math.round(r.seconds * 1000) / 1000,
  number: 1,
  explicit: r.explicit,
  ...(r.isrc ? { isrc: r.isrc } : {}),
});
export const toRaw = (s: Song): Raw => ({
  id: s.id,
  title: s.title,
  artists: s.artists.map((a) => a.name),
  album: s.album.title,
  seconds: s.seconds,
  cover: s.album.cover,
  year: s.album.year,
  explicit: s.explicit,
  isrc: s.isrc,
});

export type WebPlace = Exclude<Place, "spotify">;
export const webPlaces = () =>
  useUi.getState().places.filter((p): p is WebPlace => p !== "spotify");

export const findSongs = (place: WebPlace, text: string) =>
  invoke<Raw[]>("find_songs", { place, text }).then((all) => all.map(fromRaw));
export const findAll = (song: Song, order = webPlaces()) =>
  invoke<{ score: number; song: Raw }[]>("find_match", { song: toRaw(song), order });

const asked = new Map<string, Promise<Match | null>>();
const refused = new Set<string>();

export function matchOf(song: Song): Promise<Match | null> {
  const kept = useOwn.getState().matches[song.id];
  if (kept && !refused.has(kept.id)) return Promise.resolve(kept);
  const running = asked.get(song.id);
  if (running) return running;
  const ask = findAll(song).then((all) => {
    const [best, ...rest] = all.filter((m) => !refused.has(m.song.id));
    if (!best) return null;
    const match: Match = {
      id: best.song.id,
      title: best.song.title,
      artists: best.song.artists,
      seconds: best.song.seconds,
      score: best.score,
      others: rest.map((m) => m.song.id),
    };
    setMatch(song.id, match);
    return match;
  });
  asked.set(song.id, ask);
  const over = () => asked.delete(song.id);
  ask.then(over, over);
  return ask;
}

export function refuse(song: Song, id: string): string | null {
  refused.add(id);
  const kept = useOwn.getState().matches[song.id];
  if (!kept || kept.id !== id) return null;
  const [next, ...others] = kept.others.filter((o) => !refused.has(o));
  setMatch(song.id, next ? { ...kept, id: next, others, chosen: false } : null);
  return next ?? null;
}

export function choose(song: Song, raw: Raw) {
  refused.delete(raw.id);
  setMatch(song.id, {
    id: raw.id,
    title: raw.title,
    artists: raw.artists,
    seconds: raw.seconds,
    score: 1,
    others: [],
    chosen: true,
  });
}
