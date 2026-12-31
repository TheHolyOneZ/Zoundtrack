import { Channel, invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { demoOwn } from "@/demo/own";
import { demoMode } from "./flags";
import type { Rule } from "./rules";
import type { Song } from "./types";
import { toast } from "./ui";

export interface OwnFile {
  id: string;
  path: string;
  title: string;
  artists: string[];
  album: string;
  year: number;
  number: number;
  seconds: number;
  cover: string | null;
  addedAt: number;
  genre?: string;
  kind?: string;
  kbps?: number;
  hz?: number;
  size?: number;
  changed?: number;
  gain?: number;
  missing?: boolean;
}
export interface Watched {
  path: string;
  lists: boolean;
  skip?: string[];
}
export interface Follows {
  link: string;
  seen: string[];
  title: string;
  mark: string;
  at: number;
  gone?: boolean;
}
export interface Linked {
  place: "soundcloud" | "youtube";
  id: string;
  name: string;
  handle: string;
  cover: string | null;
  parts: { likes: boolean; lists: boolean; saved: boolean };
  loved: string[];
  lists: string[];
  at: number;
}
export interface OwnList {
  id: string;
  title: string;
  songs: Song[];
  made: number;
  about?: string;
  from?: string;
  cover?: string | null;
  follows?: Follows;
}
export interface All {
  files: OwnFile[];
  lists: OwnList[];
  tags: Record<string, string[]>;
  liked: Record<string, number>;
  pins: string[];
  matches: Record<string, Match>;
  known: Record<string, Song>;
  watched: Watched[];
  rules: Rule[];
  folders: Record<string, string>;
  people: Linked[];
}

export interface Match {
  id: string;
  title: string;
  artists: string[];
  seconds: number;
  score: number;
  others: string[];
  chosen?: boolean;
}

export const isFile = (song: { id: string } | undefined | null) => !!song?.id.startsWith("file:");
const ARTIST = "own-artist:";
const ALBUM = "own-album:";
export const ownWord = (id: string) =>
  id.startsWith(ARTIST)
    ? id.slice(ARTIST.length)
    : id.startsWith(ALBUM)
      ? id.slice(ALBUM.length)
      : null;

export const songOf = (f: OwnFile): Song => ({
  id: f.id,
  title: f.title,
  artists: (f.artists.length ? f.artists : ["Unknown artist"]).map((name) => ({
    id: ARTIST + (f.artists.length ? name : ""),
    name,
  })),
  album: { id: ALBUM + f.album, title: f.album, cover: f.cover, year: f.year },
  seconds: f.seconds,
  number: f.number,
  explicit: false,
  addedAt: f.addedAt,
});

interface Own extends All {
  read: boolean;
  songs: Song[];
}
const EMPTY: All = {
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
const withSongs = (all: All) => ({
  ...all,
  songs: all.files
    .filter((f) => !f.missing)
    .sort((a, b) => b.addedAt - a.addedAt)
    .map(songOf),
});
export const useOwn = create<Own>(() => ({ ...withSongs(EMPTY), read: false }));

export async function readOwn() {
  const all = demoMode ? demoOwn() : await invoke<All | null>("own_read").catch(() => null);
  useOwn.setState({ ...withSongs({ ...EMPTY, ...all }), read: true });
}

let timer = 0;
function save() {
  timer = 0;
  const now = useOwn.getState();
  const slim = now.lists.map((l) => ({
    ...l,
    songs: l.songs.map((s) => (isFile(s) ? { id: s.id, addedAt: s.addedAt } : s)),
  }));
  const { read: _, songs: __, ...all } = now;
  invoke("own_save", { all: { version: 2, ...all, lists: slim } }).catch(() =>
    toast("Your music could not be saved. Is the disk full?"),
  );
}
if (typeof window !== "undefined")
  window.addEventListener("pagehide", () => {
    if (!timer) return;
    clearTimeout(timer);
    save();
  });

export function change(make: (all: All) => Partial<All>) {
  const { read: _, songs: __, ...before } = useOwn.getState();
  const { files } = before;
  const all = { ...before, ...make(before) };
  useOwn.setState(all.files === files ? all : withSongs(all));
  if (demoMode) return;
  clearTimeout(timer);
  timer = window.setTimeout(save, 250);
}

export function songsOf(list: OwnList, songs: Song[]): Song[] {
  const files = new Map(songs.map((s) => [s.id, s]));
  return list.songs.flatMap((s) => {
    if (!isFile(s)) return s;
    const file = files.get(s.id);
    return file ? { ...file, addedAt: s.addedAt ?? file.addedAt } : [];
  });
}

export interface Scanned {
  found: Omit<OwnFile, "addedAt">[];
  left_out: { path: string; why: "kind" | "broken" }[];
}
export function scan(paths: string[], tell: (done: number, all: number) => void) {
  const progress = new Channel<{ done: number; all: number }>();
  progress.onmessage = ({ done, all }) => tell(done, all);
  return invoke<Scanned>("own_scan", { paths, progress });
}
export const pick = (folders: boolean) => invoke<string[]>("own_pick", { folders });

export function addFiles(found: Scanned["found"]): { songs: Song[]; fresh: number } {
  const known = new Map(useOwn.getState().files.map((f) => [f.id, f]));
  const wanted = found.filter((f) => !known.has(f.id));
  const last = useOwn.getState().files.reduce((most, f) => Math.max(most, f.addedAt), 0);
  const now = Math.max(Date.now(), last + wanted.length);
  const fresh = wanted.map((f, i) => ({ ...f, addedAt: now - i }));
  if (fresh.length) change(({ files }) => ({ files: [...files, ...fresh] }));
  const all = new Map(useOwn.getState().songs.map((s) => [s.id, s]));
  return { songs: found.flatMap((f) => all.get(f.id) ?? []), fresh: fresh.length };
}

export const editFile = (id: string, values: Partial<Omit<OwnFile, "id" | "path">>) =>
  change(({ files }) => ({ files: files.map((f) => (f.id === id ? { ...f, ...values } : f)) }));

export function removeFiles(ids: string[]): () => void {
  const { files, lists, tags, liked } = useOwn.getState();
  const before = { files, lists, tags, liked };
  const gone = new Set(ids);
  const without = <T>(all: Record<string, T>) =>
    Object.fromEntries(Object.entries(all).filter(([id]) => !gone.has(id)));
  change(({ files, lists, tags, liked }) => ({
    files: files.filter((f) => !gone.has(f.id)),
    lists: lists.map((l) => ({ ...l, songs: l.songs.filter((s) => !gone.has(s.id)) })),
    tags: without(tags),
    liked: without(liked),
  }));
  return () =>
    change((now) => {
      const back = before.files.filter(
        (f) => gone.has(f.id) && !now.files.some((x) => x.id === f.id),
      );
      const only = <T>(all: Record<string, T>) =>
        Object.fromEntries(Object.entries(all).filter(([id]) => gone.has(id)));
      return {
        files: [...now.files, ...back],
        lists: now.lists.map((l) => {
          const old = before.lists.find((o) => o.id === l.id);
          const same = old?.songs.filter((s) => !gone.has(s.id)).length === l.songs.length;
          return old && same ? { ...l, songs: old.songs } : l;
        }),
        tags: { ...only(before.tags), ...now.tags },
        liked: { ...only(before.liked), ...now.liked },
      };
    });
}

export const likeOwn = (id: string, on: boolean, song?: Song) =>
  change(({ liked, known }) => {
    const { [id]: _, ...rest } = liked;
    return {
      liked: on ? { ...rest, [id]: Date.now() } : rest,
      known: song && !isFile(song) ? { ...known, [id]: song } : known,
    };
  });

export const setMatch = (id: string, match: Match | null) =>
  change(({ matches }) => {
    const { [id]: _, ...rest } = matches;
    return { matches: match ? { ...rest, [id]: match } : rest };
  });
export const dressSongs = (found: Map<string, Partial<Song>>) =>
  change(({ lists, known }) => {
    const put = (s: Song) => (found.has(s.id) ? { ...s, ...found.get(s.id) } : s);
    return {
      lists: lists.map((l) =>
        l.songs.some((s) => found.has(s.id)) ? { ...l, songs: l.songs.map(put) } : l,
      ),
      known: Object.fromEntries(Object.entries(known).map(([id, s]) => [id, put(s)])),
    };
  });

export const cleanTag = (text: string) =>
  text
    .trim()
    .replace(/^#+/, "")
    .replace(/[,;]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .slice(0, 30);

export function setTag(ids: string[], text: string, on: boolean) {
  const tag = cleanTag(text);
  if (!tag) return;
  change(({ tags }) => {
    const all = { ...tags };
    for (const id of ids) {
      const rest = (all[id] ?? []).filter((t) => t !== tag);
      if (on) rest.push(tag);
      if (rest.length) all[id] = rest.sort();
      else delete all[id];
    }
    return { tags: all };
  });
}

export function tagsIn(
  tags: Record<string, string[]>,
  ids?: Set<string>,
): [tag: string, count: number][] {
  const many = new Map<string, number>();
  for (const [id, own] of Object.entries(tags))
    if (!ids || ids.has(id)) for (const t of own) many.set(t, (many.get(t) ?? 0) + 1);
  return [...many].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

let count = 0;
export function makeList(title: string, songs: Song[] = []): string {
  const id = `list-${Date.now().toString(36)}${count++}`;
  const now = Date.now();
  const list = {
    id,
    title: title.trim() || "New playlist",
    songs: songs.map((s) => ({ ...s, addedAt: now })),
    made: now,
  };
  change(({ lists }) => ({ lists: [list, ...lists] }));
  return id;
}
export const changeList = (id: string, make: (list: OwnList) => Partial<OwnList>) =>
  change(({ lists }) => ({ lists: lists.map((l) => (l.id === id ? { ...l, ...make(l) } : l)) }));

export const nameList = (id: string, title: string) =>
  title.trim() && changeList(id, () => ({ title: title.trim() }));
export function dropList(id: string): () => void {
  const { lists, pins } = useOwn.getState();
  const at = lists.findIndex((l) => l.id === id);
  if (at < 0) return () => {};
  const list = lists[at];
  const { from } = list;
  change((all) => ({
    watched: from
      ? all.watched.map((w) =>
          from.startsWith(w.path) ? { ...w, skip: [...(w.skip ?? []), from] } : w,
        )
      : all.watched,
    lists: all.lists.filter((l) => l.id !== id),
    pins: all.pins.filter((p) => p !== id),
  }));
  return () => change((all) => ({ lists: all.lists.toSpliced(at, 0, list), pins }));
}
export const pin = (id: string, on: boolean) =>
  change(({ pins }) => ({
    pins: on ? [...pins.filter((p) => p !== id), id] : pins.filter((p) => p !== id),
  }));
export const putInFolder = (ids: string[], name: string) =>
  change(({ folders }) => {
    const rest = Object.fromEntries(Object.entries(folders).filter(([id]) => !ids.includes(id)));
    const folder = name.trim();
    return {
      folders: folder ? { ...rest, ...Object.fromEntries(ids.map((id) => [id, folder])) } : rest,
    };
  });
export const nameFolder = (old: string, name: string) =>
  change(({ folders }) => ({
    folders: Object.fromEntries(
      Object.entries(folders).flatMap(([id, f]) =>
        f !== old ? [[id, f]] : name.trim() ? [[id, name.trim()]] : [],
      ),
    ),
  }));
export const orderList = (id: string, songs: Song[]) => changeList(id, () => ({ songs }));
export function addToList(id: string, songs: Song[], at?: number): number {
  const list = useOwn.getState().lists.find((l) => l.id === id);
  if (!list) return 0;
  const there = new Set(list.songs.map((s) => s.id));
  const fresh = songs.filter((s) => !there.has(s.id) && there.add(s.id));
  const now = Date.now();
  const stamped = fresh.map((s) => ({ ...s, addedAt: now }));
  if (fresh.length)
    changeList(id, (l) => ({ songs: l.songs.toSpliced(at ?? l.songs.length, 0, ...stamped) }));
  return fresh.length;
}
export function takeFromList(id: string, songs: string[]): () => void {
  const gone = new Set(songs);
  const before = useOwn.getState().lists.find((l) => l.id === id)?.songs ?? [];
  changeList(id, (l) => ({ songs: l.songs.filter((s) => !gone.has(s.id)) }));
  return () =>
    changeList(id, (l) => {
      const there = new Set(l.songs.map((s) => s.id));
      const left = [...l.songs];
      before.forEach((s, i) => {
        if (!there.has(s.id)) left.splice(Math.min(i, left.length), 0, s);
      });
      return { songs: left };
    });
}
