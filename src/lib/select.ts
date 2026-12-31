import type { ReactNode } from "react";
import { create } from "zustand";
import type { Song } from "./types";

interface Selected {
  list: string | null;
  keys: ReadonlySet<string>;
  songs: Song[];
  anchor: number;
  extra: Extra[];
}
export interface Extra {
  icon: ReactNode;
  text: string;
  run: (songs: Song[]) => void;
}
const NONE = { list: null, keys: new Set<string>(), songs: [], anchor: 0, extra: [] };
export const useSelected = create<Selected>(() => NONE);

export const keyOf = (song: Song) => `${song.id}@${song.addedAt ?? ""}`;
export const selectNone = () => {
  if (useSelected.getState().list !== null) useSelected.setState(NONE);
};

export interface Press {
  at: number;
  add: boolean;
  range: boolean;
}
export function pick(
  now: Pick<Selected, "keys" | "anchor">,
  songs: Song[],
  { at, add, range }: Press,
): Pick<Selected, "keys" | "anchor"> {
  if (range) {
    const [from, to] = [Math.min(now.anchor, at), Math.max(now.anchor, at)];
    const keys = new Set(add ? now.keys : []);
    for (const song of songs.slice(from, to + 1)) keys.add(keyOf(song));
    return { keys, anchor: now.anchor };
  }
  const key = songs[at] ? keyOf(songs[at]) : "";
  if (!add) return { keys: new Set(key ? [key] : []), anchor: at };
  const keys = new Set(now.keys);
  if (!keys.delete(key) && key) keys.add(key);
  return { keys, anchor: at };
}

export function setSelected(
  list: string,
  songs: Song[],
  next: Pick<Selected, "keys" | "anchor">,
  extra: Extra[] = [],
) {
  if (!next.keys.size) return selectNone();
  const chosen = songs.filter((s) => next.keys.has(keyOf(s)));
  useSelected.setState({ list, songs: chosen, extra, ...next });
}

export const onPage: { all?: () => void; find?: (id: string) => boolean } = {};
