import { useMemo } from "react";
import { hasLibrary, useAccount } from "./account";
import { serviceOf } from "./bring";
import { catalog, remembered } from "./catalog";
import { count } from "./format";
import { useLoad } from "./hooks";
import {
  addToPlaylist,
  dropPlaylist,
  namePlaylist,
  newPlaylist,
  orderPlaylist,
  takeFromPlaylist,
} from "./lists";
import { doubles, moveMany } from "./moving";
import { go, type Route, useNav } from "./nav";
import {
  addToList,
  changeList,
  dropList,
  makeList,
  nameList,
  orderList,
  pin,
  songsOf,
  takeFromList,
  useOwn,
} from "./own";
import { usePlayer } from "./player";
import { spotifyTakes } from "./sources";
import type { Library, ListCard, Playlist, Song } from "./types";
import { toast } from "./ui";
import { done } from "./undo";

export interface Shelf {
  id: string;
  title: string;
  count: number;
  cover: string | null;
  songs?: Song[];
  here: boolean;
  edit: boolean;
  mine: boolean;
  pinned: boolean;
  folder?: string;
  made?: number;
  from?: string;
}

const own = (id: string) => useOwn.getState().lists.find((l) => l.id === id);
export const isHere = (id: string) => !!own(id);
export const routeOf = (list: { id: string; here: boolean }): Route =>
  list.here ? { at: "own", id: list.id } : { at: "playlist", id: list.id };

const NONE: ListCard[] = [];
export function useShelf(): Shelf[] {
  const inside = useAccount((s) => hasLibrary(s.is));
  const loaded = useLoad("library", catalog.library);
  const cards = inside && loaded.is === "ready" ? loaded.data.playlists : NONE;
  const lists = useOwn((s) => s.lists);
  const files = useOwn((s) => s.songs);
  const pins = useOwn((s) => s.pins);
  const folders = useOwn((s) => s.folders);
  return useMemo(() => {
    const all: Shelf[] = [
      ...lists.map((l) => {
        const songs = songsOf(l, files);
        return {
          id: l.id,
          title: l.title,
          count: songs.length,
          cover: l.cover ?? null,
          songs,
          here: true,
          edit: true,
          mine: true,
          pinned: pins.includes(l.id),
          folder: folders[l.id],
          made: l.made,
          from: l.follows && serviceOf(l.follows.link),
        };
      }),
      ...cards.map((c) => ({
        id: c.id,
        title: c.title,
        count: c.count,
        cover: c.cover,
        here: false,
        edit: !!c.edit,
        mine: c.owner === "You",
        pinned: pins.includes(c.id),
        folder: folders[c.id],
        from: "Spotify",
      })),
    ];
    const place = (l: Shelf) => (l.pinned ? pins.indexOf(l.id) : pins.length);
    return all.sort((a, b) => place(a) - place(b));
  }, [lists, files, cards, pins, folders]);
}

const cardOf = (id: string) =>
  (remembered("library") as Library | undefined)?.playlists.find((p) => p.id === id);
const titleOf = (id: string) => own(id)?.title ?? cardOf(id)?.title ?? "this playlist";

export async function songsIn(id: string): Promise<Song[]> {
  const list = own(id);
  if (list) return songsOf(list, useOwn.getState().songs);
  if (id === "liked") return catalog.liked();
  return (await catalog.playlist(id)).songs;
}

export const say = (songs: Song[]) =>
  songs.length === 1 ? songs[0].title : count(songs.length, "song");

export async function putInto(id: string, songs: Song[], at?: number) {
  if (!songs.length) return;
  const title = titleOf(id);
  if (isHere(id)) {
    const before = own(id)?.songs ?? [];
    const added = addToList(id, songs, at);
    if (!added)
      return toast(
        songs.length === 1 ? `It is in ${title} already` : `All of them are in ${title} already`,
      );
    const what = added === 1 && songs.length === 1 ? songs[0].title : count(added, "song");
    return done(`Added ${what} to ${title}`, `${what} in ${title}`, () => orderList(id, before));
  }
  const card = cardOf(id);
  if (!card) return;
  const fit = songs.filter(spotifyTakes);
  if (fit.length < songs.length) {
    toast(
      `${title} lives at Spotify and cannot hold ${fit.length ? count(songs.length - fit.length, "of these songs", "of these songs") : songs.length === 1 ? "this song" : "these songs"}.`,
      { text: "Make a copy here that can", run: () => void copyHere(id, songs) },
    );
    if (!fit.length) return;
  }
  await addToPlaylist(card, fit);
  done(`Added ${say(fit)} to ${title}`, `${say(fit)} in ${title}`, () => {
    void takeFromPlaylist(id, fit);
  });
}

export async function copyHere(id: string, more: Song[] = []) {
  const title = titleOf(id);
  try {
    const songs = await songsIn(id);
    const made = makeList(isHere(id) ? `${title}, copy` : title, [...songs, ...more]);
    go({ at: "own", id: made });
    done(
      `${title} is on this computer now, with ${count(songs.length + more.length, "song")}`,
      `the copy of ${title}`,
      () => {
        dropList(made);
        useNav.getState().back();
      },
    );
    return made;
  } catch {
    toast("This playlist could not be loaded. Check your connection.");
    return null;
  }
}

export async function takeOut(id: string, songs: Song[]) {
  const title = titleOf(id);
  const text = `Took ${say(songs)} out of ${title}`;
  if (isHere(id)) {
    const back = takeFromList(
      id,
      songs.map((s) => s.id),
    );
    return done(text, say(songs), back);
  }
  const before = (remembered(`playlist ${id}`) as Playlist | undefined)?.songs;
  const saved = takeFromPlaylist(id, songs);
  const forget = done(text, say(songs), async () => {
    const card = cardOf(id);
    if (!(await saved) || !card) return;
    await addToPlaylist(card, songs);
    const now = (remembered(`playlist ${id}`) as Playlist | undefined)?.songs ?? [];
    for (const run of runsOf(before ?? [], songs)) {
      const after = before?.slice(run.end).find((s) => now.some((x) => x.id === s.id));
      if (after) await orderPlaylist(id, run.songs, (list) => back(list, run.songs, after), after);
    }
  });
  if (!(await saved)) forget();
}

function runsOf(list: Song[], songs: Song[]) {
  const ids = new Set(songs.map((s) => s.id));
  const runs: { songs: Song[]; end: number }[] = [];
  list.forEach((s, i) => {
    if (!ids.has(s.id)) return;
    const last = runs.at(-1);
    if (last?.end === i) runs[runs.length - 1] = { songs: [...last.songs, s], end: i + 1 };
    else runs.push({ songs: [s], end: i + 1 });
  });
  return runs;
}
const back = (list: Song[], songs: Song[], before: Song) => {
  const at = (id: string) => list.findIndex((s) => s.id === id);
  return moveMany(
    list,
    songs.map((s) => at(s.id)).filter((i) => i >= 0),
    at(before.id),
  );
};

export function rename(id: string, title: string, quiet = false) {
  const before = titleOf(id);
  if (!title.trim() || title.trim() === before) return;
  const put = (text: string) => (isHere(id) ? nameList(id, text) : void namePlaylist(id, text));
  put(title);
  if (quiet) return;
  done(`Renamed to ${title.trim()}`, before, () => put(before));
}

export function dropHere(id: string) {
  const title = titleOf(id);
  const back = dropList(id);
  const { trail, here, replace } = useNav.getState();
  const open = trail[here];
  if (open.at === "own" && open.id === id) replace({ at: "library", id: "playlists" });
  done(`Deleted ${title}. Its songs are still there.`, title, back);
}

export async function dropThere(id: string, mine: boolean) {
  const title = titleOf(id);
  if (!(await dropPlaylist(id))) return false;
  toast(mine ? `Deleted ${title}` : `${title} is out of your library`);
  return true;
}

export function setPin(id: string, on: boolean) {
  pin(id, on);
  toast(on ? `${titleOf(id)} stands first now` : `${titleOf(id)} is not pinned any more`);
}

export async function mergeLists(ids: string[], title: string) {
  try {
    const all = (await Promise.all(ids.map(songsIn))).flat();
    const twice = new Set(doubles(all));
    const songs = all.filter((_, i) => !twice.has(i));
    const id = makeList(title, songs);
    go({ at: "own", id });
    done(`Made ${title} with ${count(songs.length, "song")}`, title, () => dropHere(id));
  } catch {
    toast("One of them could not be loaded. Check your connection.");
  }
}

export async function withoutDoubles(id: string, songs: Song[]) {
  const twice = doubles(songs).map((i) => songs[i]);
  if (!twice.length) return toast("Every song is in here only once");
  if (!isHere(id)) return takeOut(id, twice);
  const before = own(id)?.songs ?? [];
  const gone = new Set(twice.map((s) => s.id));
  changeList(id, (l) => ({ songs: l.songs.filter((s) => !gone.has(s.id)) }));
  done(`Took out ${count(twice.length, "song")} you had twice`, "songs you had twice", () =>
    orderList(id, before),
  );
}

export function move(id: string, songs: Song[], from: number[], to: number) {
  const next = moveMany(songs, from, to);
  if (next.every((s, i) => s === songs[i])) return;
  if (isHere(id)) {
    const before = own(id)?.songs ?? [];
    orderList(id, next);
    return done(
      `Moved ${from.length === 1 ? songs[from[0]].title : count(from.length, "song")}`,
      "the order",
      () => orderList(id, before),
    );
  }
  const moved = from.map((i) => songs[i]);
  void orderPlaylist(id, moved, () => next, songs[to]);
  done(`Moved ${say(moved)}`, "the order", () => {
    const [first] = moved;
    const after = songs.slice(songs.indexOf(first)).find((s) => !moved.includes(s));
    void orderPlaylist(id, moved, () => songs, after);
  });
}

export function keepOrder(id: string, songs: Song[]) {
  const before = own(id)?.songs ?? [];
  orderList(id, songs);
  done(`${titleOf(id)} stays in this order`, "the order", () => orderList(id, before));
}

export async function make(title: string, songs: Song[] = [], where: "here" | "spotify" = "here") {
  if (where === "here") return makeList(title, songs);
  return newPlaylist(title, songs.filter(spotifyTakes));
}

export async function playShelf(id: string, shuffle?: boolean) {
  try {
    const songs = await songsIn(id);
    if (!songs.length) return toast(`${titleOf(id)} is empty`);
    const at = shuffle ? Math.floor(Math.random() * songs.length) : 0;
    usePlayer.getState().play(songs, at, shuffle);
  } catch {
    toast("This could not be loaded. Check your connection.");
  }
}
