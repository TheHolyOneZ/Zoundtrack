import { names } from "./names";
import type { Song } from "./types";

export type By = "title" | "album" | "added" | "time";
export type Sorting = { by: By; down: boolean } | null;

const compare = new Intl.Collator("en", { sensitivity: "base", numeric: true }).compare;
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const WAYS: Record<By, (a: Song, b: Song) => number> = {
  title: (a, b) => compare(a.title, b.title),
  album: (a, b) =>
    compare(a.album.title, b.album.title) ||
    a.album.id.localeCompare(b.album.id) ||
    a.number - b.number,
  added: (a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0),
  time: (a, b) => a.seconds - b.seconds,
};

const KEPT = "sorting";
const all = (): Record<string, Sorting> => {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? "{}");
  } catch {
    return {};
  }
};
export const sortingOf = (list: string): Sorting => all()[list] ?? null;
export function keepSorting(list: string, sorting: Sorting) {
  const { [list]: _, ...rest } = all();
  localStorage.setItem(KEPT, JSON.stringify(sorting ? { ...rest, [list]: sorting } : rest));
}

export function sift(songs: Song[], text: string): Song[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) return songs;
  return songs.filter((s) => {
    const all = plain(`${s.title} ${names(s.artists)} ${s.album.title}`);
    return words.every((w) => all.includes(w));
  });
}

export function sorted(songs: Song[], sorting: Sorting): Song[] {
  if (!sorting) return songs;
  const way = WAYS[sorting.by];
  const sign = sorting.down ? -1 : 1;
  return [...songs].sort((a, b) => sign * way(a, b));
}

export function pressed(now: Sorting, by: By): Sorting {
  const first = by === "added" || by === "time";
  if (now?.by !== by) return { by, down: first };
  return now.down === first ? { by, down: !first } : null;
}
