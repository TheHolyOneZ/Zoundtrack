import { useEffect, useMemo, useState } from "react";
import { hasLibrary, useAccount } from "./account";
import { askOnce, catalog, held, onFresh, remember, remembered } from "./catalog";
import { withoutSongs, withSongs } from "./entries";
import { useLoad } from "./hooks";
import type { Home, Library, ListCard, Playlist, Song } from "./types";
import { toast } from "./ui";

type Undo = () => void;

function patch<T>(key: string, make: (page: T) => T): Undo {
  const old = remembered(key) as T | undefined;
  if (old === undefined) return () => {};
  remember(key, make(old));
  return () => remember(key, old);
}

const patchList = (id: string, make: (list: Playlist) => Playlist) => patch(`playlist ${id}`, make);

function patchCards(make: (cards: ListCard[]) => ListCard[]): Undo {
  const change = <T extends { playlists: ListCard[] }>(page: T): T => ({
    ...page,
    playlists: make(page.playlists),
  });
  const undo = [patch<Library>("library", change), patch<Home>("home", change)];
  return () => {
    for (const back of undo) back();
  };
}
const patchCard = (id: string, make: (card: ListCard) => ListCard) =>
  patchCards((cards) => cards.map((c) => (c.id === id ? make(c) : c)));

const timers = new Map<string, number>();
const change = (keys: string[]) => {
  for (const key of keys) {
    clearTimeout(timers.get(key));
    held.add(key);
  }
};
function settle(pages: [key: string, ask: () => Promise<unknown>][]) {
  for (const [key, ask] of pages) {
    clearTimeout(timers.get(key));
    const again = () => {
      held.delete(key);
      ask().catch(() => {});
    };
    timers.set(key, window.setTimeout(again, 3000));
  }
}

async function save<T>(id: string | null, show: () => Undo[], send: () => Promise<T>) {
  const pages: [string, () => Promise<unknown>][] = [
    ["library", catalog.library],
    ["home", catalog.home],
  ];
  if (id) pages.push([`playlist ${id}`, () => catalog.playlist(id)]);
  change(pages.map(([key]) => key));
  const undo = show();
  try {
    return { ok: await send() };
  } catch {
    for (const back of undo) back();
    toast("Spotify did not save this. Check your connection.");
    return null;
  } finally {
    settle(pages);
  }
}

export async function addToPlaylist(list: ListCard, songs: Song[]) {
  const saved = await save(
    list.id,
    () => [
      patchList(list.id, (l) => withSongs(l, songs)),
      patchCard(list.id, (c) => ({
        ...c,
        count: c.count + songs.length,
        cover: c.cover ?? songs[0]?.album.cover ?? null,
      })),
    ],
    () =>
      catalog.listAdd(
        list.id,
        songs.map((s) => s.id),
      ),
  );
  const doubles = saved ? songs.length - saved.ok : 0;
  if (doubles) patchCard(list.id, (c) => ({ ...c, count: c.count - doubles }));
}

export async function takeFromPlaylist(id: string, songs: Song[]) {
  const saved = await save(
    id,
    () => [
      patchList(id, (l) => withoutSongs(l, songs)),
      patchCard(id, (c) => ({ ...c, count: Math.max(0, c.count - songs.length) })),
    ],
    () =>
      catalog.listRemove(
        id,
        songs.map((s) => ({ id: s.id, at: s.addedAt ?? null })),
      ),
  );
  return !!saved;
}

const entry = (s: Song) => ({ id: s.id, at: s.addedAt ?? null });
export async function orderPlaylist(
  id: string,
  songs: Song[],
  make: (list: Song[]) => Song[],
  before?: Song,
) {
  await save(
    id,
    () => [patchList(id, (l) => ({ ...l, songs: make(l.songs) }))],
    () => catalog.listMove(id, songs.map(entry), before ? entry(before) : null),
  );
}

export async function newPlaylist(title: string, songs: Song[] = []): Promise<string | null> {
  const name = title.trim() || "New playlist";
  const saved = await save(
    null,
    () => [],
    () =>
      catalog.listNew(
        name,
        songs.map((s) => s.id),
      ),
  );
  if (!saved) return null;
  const id = saved.ok;
  const empty = { id, title: name, owner: "You", cover: null, edit: true };
  const list = withSongs({ ...empty, about: "", songs: [] }, songs);
  remember(`playlist ${id}`, list);
  patchCards((cards) => [{ ...empty, cover: list.cover, count: list.songs.length }, ...cards]);
  return id;
}

export async function namePlaylist(id: string, title: string) {
  const name = title.trim();
  if (!name) return;
  await save(
    id,
    () => [
      patchList(id, (l) => ({ ...l, title: name })),
      patchCard(id, (c) => ({ ...c, title: name })),
    ],
    () => catalog.listName(id, name),
  );
}

export async function dropPlaylist(id: string) {
  const saved = await save(
    null,
    () => [patchCards((cards) => cards.filter((c) => c.id !== id))],
    () => catalog.listForget(id),
  );
  return !!saved;
}

const NONE: ListCard[] = [];
export function usePlaylists() {
  const inside = useAccount((s) => hasLibrary(s.is));
  const loaded = useLoad("library", catalog.library);
  const lists = loaded.is === "ready" ? loaded.data.playlists : NONE;
  const mine = useMemo(() => lists.filter((l) => l.edit), [lists]);
  const ids = mine
    .slice(0, 40)
    .map((l) => l.id)
    .join();
  const [songs, setSongs] = useState(new Map<string, Set<string>>());
  useEffect(() => {
    const put = (id: string, list: Playlist) =>
      setSongs((all) => new Map(all).set(id, new Set(list.songs.map((s) => s.id))));
    const stops = (ids ? ids.split(",") : []).map((id) => {
      const key = `playlist ${id}`;
      const known = remembered(key) as Playlist | undefined;
      if (known) put(id, known);
      else
        askOnce(key, () => catalog.playlist(id)).then(
          (list) => remember(key, list),
          () => {},
        );
      return onFresh(key, (list) => put(id, list as Playlist));
    });
    return () => {
      for (const stop of stops) stop();
    };
  }, [ids]);
  return { inside, mine, songs };
}
