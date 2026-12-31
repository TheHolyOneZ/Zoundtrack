import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { demo } from "@/demo/catalog";
import { demoMode } from "./flags";
import { names } from "./names";
import type { Catalog, Song } from "./types";

const ask = <T>(what: string, more: object = {}) =>
  invoke<T>("library_ask", { ask: { what, ...more } });

const spotify: Catalog = {
  home: () => ask("home"),
  library: () => ask("library"),
  liked: () => ask("liked"),
  album: (id) => ask("album", { id }),
  playlist: (id) => ask("playlist", { id }),
  artist: (id) => ask("artist", { id }),
  search: (text) => ask("search", { text }),
  radio: (id) => ask("radio", { id }),
  like: (id, on) => ask("like", { id, on }),
  listNew: (title, songs) => ask("listNew", { title, songs }),
  listAdd: (id, songs) => ask("listAdd", { id, songs }),
  listRemove: (id, songs) => ask("listRemove", { id, songs }),
  listName: (id, title) => ask("listName", { id, title }),
  listMove: (id, songs, before) => ask("listMove", { id, songs, before }),
  listForget: (id) => ask("listForget", { id }),
  lyrics: (song: Song) =>
    invoke("lyrics_get", {
      song: {
        id: song.id,
        title: song.title,
        artist: song.artists[0]?.name ?? names(song.artists),
        album: song.album.title,
        seconds: song.seconds,
      },
    }),
};

export const catalog = demoMode ? demo : spotify;

type Tell = (data: unknown) => void;
const pages = new Map<string, unknown>();
const times = new Map<string, number>();
const coming = new Map<string, Promise<unknown>>();
const readers = new Map<string, Set<Tell>>();

export const remembered = (key: string) => pages.get(key);

export function remember(key: string, data: unknown) {
  pages.delete(key);
  pages.set(key, data);
  times.set(key, performance.now());
  if (pages.size > 60) pages.delete(pages.keys().next().value as string);
  for (const tell of readers.get(key) ?? []) tell(data);
}

export function askOnce<T>(key: string, load: () => Promise<T>): Promise<T> {
  const running = coming.get(key) as Promise<T> | undefined;
  if (running) return running;
  const asked = load().finally(() => coming.delete(key));
  coming.set(key, asked);
  return asked;
}

export const justIn = (key: string) =>
  pages.has(key) && performance.now() - (times.get(key) ?? 0) < 20_000;

export function onFresh(key: string, tell: Tell) {
  const all = readers.get(key) ?? new Set();
  readers.set(key, all.add(tell));
  return () => {
    all.delete(tell);
  };
}

export const held = new Set<string>();

if (!demoMode)
  listen<{ key: string; data: unknown }>("fresh", ({ payload: { key, data } }) => {
    if (!held.has(key)) remember(key, data);
  });

export function forgetPages() {
  pages.clear();
  times.clear();
}
