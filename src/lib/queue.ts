import type { Song } from "./types";

export type Repeat = "off" | "all" | "one";

export interface Queue {
  songs: Song[];
  at: number;
  original: Song[] | null;
}

export const emptyQueue: Queue = { songs: [], at: 0, original: null };

export function spread(songs: Song[], random: () => number = Math.random): Song[] {
  const left = [...songs];
  for (let i = left.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [left[i], left[j]] = [left[j], left[i]];
  }
  const waiting = new Map<string, Song[]>();
  for (const song of left) {
    const key = song.artists[0]?.id ?? song.id;
    waiting.set(key, [...(waiting.get(key) ?? []), song]);
  }
  const out: Song[] = [];
  let last = "";
  while (out.length < songs.length) {
    const open = [...waiting].filter(([, list]) => list.length > 0);
    const rest = songs.length - out.length;
    const must = open.find(([key, list]) => key !== last && list.length * 2 > rest);
    const others = open.filter(([key]) => key !== last);
    const from = others.length ? others : open;
    let pick = must;
    if (!pick) {
      let at = random() * from.reduce((n, [, list]) => n + list.length, 0);
      pick = from.find(([, list]) => {
        at -= list.length;
        return at < 0;
      });
    }
    const [key, list] = pick ?? from[0];
    out.push(list.shift()!);
    last = key;
  }
  return out;
}

export function start(songs: Song[], at: number, shuffle: boolean): Queue {
  if (!shuffle) return { songs, at, original: null };
  const first = songs[at];
  const rest = spread(songs.filter((_, i) => i !== at));
  return { songs: [first, ...rest], at: 0, original: songs };
}

export function setShuffle(queue: Queue, on: boolean): Queue {
  const now = queue.songs[queue.at];
  if (!now) return queue;
  if (on) {
    const coming = spread(queue.songs.slice(queue.at + 1));
    return {
      songs: [...queue.songs.slice(0, queue.at + 1), ...coming],
      at: queue.at,
      original: queue.songs,
    };
  }
  if (!queue.original) return queue;
  const at = Math.max(0, queue.original.indexOf(now));
  return { songs: queue.original, at, original: null };
}

export function next(queue: Queue, repeat: Repeat, bySelf: boolean): Queue | null {
  if (repeat === "one" && bySelf) return queue;
  if (queue.at + 1 < queue.songs.length) return { ...queue, at: queue.at + 1 };
  return repeat === "all" && queue.songs.length ? { ...queue, at: 0 } : null;
}

export function playNext(queue: Queue, song: Song): Queue {
  const songs = [...queue.songs];
  songs.splice(queue.at + 1, 0, song);
  return { ...queue, songs };
}

export const playLater = (queue: Queue, song: Song): Queue => ({
  ...queue,
  songs: [...queue.songs, song],
});
