import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { hasLibrary, useAccount } from "./account";
import { catalog } from "./catalog";
import { count, time } from "./format";
import { findSongs, webPlaces } from "./match";
import { names } from "./names";
import { sift } from "./order";
import type { OverLook } from "./over-look";
import { useOwn } from "./own";
import { usePlayer } from "./player";
import { playShelf, type Shelf, songsIn } from "./shelf";
import { SOURCES, sourceOf } from "./sources";
import type { Found, Song } from "./types";
import { toast, useUi } from "./ui";
import { inApp, system } from "./window";

export const canOverlay = inApp && system !== "macOS";

export interface Disc {
  id: string;
  kind: "song" | "list" | "album" | "artist";
  title: string;
  sub: string;
  note?: string;
  cover: string | null;
  four?: string[];
  heart?: boolean;
}
export type LaneId = string;
export interface Extra {
  id: LaneId;
  name: string;
  discs: Disc[];
}

export interface Now {
  song: Song | null;
  playing: boolean;
  stalled: boolean;
  liked: boolean;
  at: number;
  sent: number;
  volume: number;
  muted: boolean;
}
export interface Look {
  font: string;
  corner: string;
  accent: string | null;
  goes: boolean;
  calm: boolean;
  pace: number;
  over: OverLook;
  ground: string | null;
  css: string;
  theme: string;
}
export interface Told {
  open?: boolean;
  now?: Now;
  queue?: { discs: Disc[]; from: number; at: number; total: number };
  lists?: Disc[];
  liked?: Disc[];
  extra?: Extra[];
  found?: { text: string; songs: Disc[]; more: Disc[]; busy: boolean };
  look?: Look;
  word?: string;
}
export type Pick = { lane: LaneId; id: string; at: number };
export type Said =
  | { say: "ready" | "shown" | "hidden" | "closed" | "impossible" }
  | { say: "toggle" | "next" | "previous" | "mute" | "like" }
  | { say: "seek" | "volume"; to: number }
  | ({ say: "play" | "after" | "later" | "drop" } & Pick)
  | { say: "search"; text: string; far: boolean };

const discOf = (s: Song, note?: string): Disc => ({
  id: s.id,
  kind: "song",
  title: s.title,
  sub: names(s.artists),
  note,
  cover: s.album.cover,
});
const BEHIND = 24;
const AHEAD = 160;
export function queueOf(songs: Song[], at: number): NonNullable<Told["queue"]> {
  const from = Math.max(0, at - BEHIND);
  const near = songs.slice(from, at + AHEAD);
  return { discs: near.map((s) => discOf(s, time(s.seconds))), from, at, total: songs.length };
}
const fourOf = (songs: Song[]) => {
  const covers = new Set<string>();
  for (const { album } of songs) {
    if (album.cover) covers.add(album.cover);
    if (covers.size === 4) break;
  }
  return [...covers];
};
interface Listed {
  id: string;
  title: string;
  count: number;
  cover: string | null;
  songs?: Song[];
}
export const listsOf = (all: Listed[]): Disc[] =>
  all.slice(0, 300).map((l) => {
    const four = l.cover ? [] : fourOf(l.songs ?? []);
    return {
      id: l.id,
      kind: "list",
      title: l.title,
      sub: count(l.count, "song"),
      cover: l.cover ?? four[0] ?? null,
      four: four.length === 4 ? four : undefined,
      heart: l.id === "liked" || undefined,
    };
  });
export function everyList(
  shelves: Shelf[],
  liked: Song[],
  files: Song[],
  mixes: { mix: { id: string; title: string }; songs: Song[] }[],
): Listed[] {
  const of = (id: string, title: string, songs: Song[]) =>
    songs.length ? [{ id, title, songs, count: songs.length, cover: null }] : [];
  return [
    ...of("liked", "Liked songs", liked),
    ...shelves,
    ...of("files", "My files", files),
    ...mixes.flatMap(({ mix, songs }) => of(`mix ${mix.id}`, mix.title, songs)),
  ];
}
export const songsOf = (songs: Song[]) =>
  songs.slice(0, 200).map((s) => discOf(s, time(s.seconds)));

let last: { text: string; songs: Song[]; more: Disc[]; busy: boolean } = {
  text: "",
  songs: [],
  more: [],
  busy: false,
};
const twin = (s: Song) =>
  `${s.title} ${s.artists[0]?.name ?? ""}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export function joined(old: Song[], more: Song[]) {
  const seen = new Set(old.map(twin));
  return [
    ...old,
    ...more.filter((s) => {
      const key = twin(s);
      return !seen.has(key) && !!seen.add(key);
    }),
  ];
}
function moreOf(found: Found): Disc[] {
  const near = 6;
  return [
    ...found.playlists.slice(0, near).map(
      (p): Disc => ({
        id: p.id,
        kind: "list",
        title: p.title,
        sub: count(p.count, "song"),
        note: "Playlist",
        cover: p.cover,
      }),
    ),
    ...found.albums.slice(0, near).map(
      (a): Disc => ({
        id: a.id,
        kind: "album",
        title: a.title,
        sub: names(a.artists),
        note: a.year ? `Album, ${a.year}` : "Album",
        cover: a.cover,
      }),
    ),
    ...found.artists.slice(0, near).map(
      (a): Disc => ({
        id: a.id,
        kind: "artist",
        title: a.name,
        sub: a.count ? count(a.count, "liked song") : "Artist",
        cover: a.picture,
      }),
    ),
  ];
}
const tellFound = () => {
  const { text, songs, more, busy } = last;
  tell({
    found: { text, songs: songs.map((s) => discOf(s, SOURCES[sourceOf(s.id)])), more, busy },
  });
};

function searchHere(text: string, all: Listed[], liked: Song[]) {
  const word = text.toLowerCase();
  const mine = joined(sift(useOwn.getState().songs, word), sift(liked, word)).slice(0, 24);
  const lists = listsOf(all.filter((l) => l.title.toLowerCase().includes(word))).slice(0, 12);
  last = { text, songs: mine, more: lists, busy: true };
  tellFound();
}
async function searchFar(text: string) {
  const here = () => last.text === text;
  const put = (songs: Song[], more: Disc[] = []) => {
    if (!here()) return;
    const known = new Set(last.more.map((d) => d.id));
    last.songs = joined(last.songs, songs);
    last.more = [...last.more, ...more.filter((d) => !known.has(d.id))];
    tellFound();
  };
  const asked: Promise<unknown>[] = [];
  if (hasLibrary(useAccount.getState().is))
    asked.push(catalog.search(text).then((f) => put(f.songs.slice(0, 20), moreOf(f))));
  if (inApp && useUi.getState().web)
    for (const place of webPlaces())
      asked.push(findSongs(place, text).then((songs) => put(songs.slice(0, 12))));
  await Promise.allSettled(asked);
  if (!here()) return;
  last.busy = false;
  tellFound();
}

export const feed: { lists: Listed[]; liked: Song[]; extra: Map<LaneId, Song[]> } = {
  lists: [],
  liked: [],
  extra: new Map(),
};
const ready = (id: string) => feed.lists.find((l) => l.id === id)?.songs;

async function songsOfDisc({ lane, id, at }: Pick): Promise<Song[]> {
  const { queue } = usePlayer.getState();
  if (lane === "queue") return queue.songs[at] ? [queue.songs[at]] : [];
  if (lane === "liked") return feed.liked.filter((s) => s.id === id).slice(0, 1);
  if (lane === "songs") return last.songs.filter((s) => s.id === id).slice(0, 1);
  if (feed.extra.has(lane))
    return (
      feed.extra
        .get(lane)
        ?.filter((s) => s.id === id)
        .slice(0, 1) ?? []
    );
  const kind = lane === "lists" ? "list" : last.more.find((d) => d.id === id)?.kind;
  if (kind === "album") return (await catalog.album(id)).songs;
  if (kind === "artist") return (await catalog.artist(id)).popular;
  return ready(id) ?? songsIn(id);
}
async function play(pick: Pick) {
  const player = usePlayer.getState();
  if (pick.lane === "queue") {
    if (pick.at === player.queue.at) return player.toggle();
    return player.jump(pick.at);
  }
  const from =
    pick.lane === "liked"
      ? feed.liked
      : pick.lane === "songs"
        ? last.songs
        : feed.extra.get(pick.lane);
  if (from) {
    const at = from.findIndex((s) => s.id === pick.id);
    if (at >= 0) player.play(from, at, false);
    return;
  }
  if (pick.lane === "lists" && !ready(pick.id)) return playShelf(pick.id);
  const songs = await songsOfDisc(pick);
  if (songs.length) player.play(songs, 0, false);
  else toast("There is nothing in it");
}
async function put(pick: Pick, next: boolean) {
  const songs = await songsOfDisc(pick);
  const { addNext, addLater } = usePlayer.getState();
  for (const s of next ? [...songs].reverse() : songs) (next ? addNext : addLater)(s);
  const what = songs.length === 1 ? songs[0].title : count(songs.length, "song");
  tell({ word: next ? `Next: ${what}` : `${what} waits at the end of the queue` });
}

function hear(said: Said) {
  const player = usePlayer.getState();
  const lost = () => tell({ word: "This could not be loaded. Check your connection." });
  switch (said.say) {
    case "ready":
      return useOverlay.setState({ runs: true });
    case "shown":
      return useOverlay.setState({ shown: true });
    case "hidden":
      return useOverlay.setState({ shown: false });
    case "closed":
      return useOverlay.setState({ runs: false, shown: false });
    case "impossible":
      return void toast("The overlay could not be opened.");
    case "toggle":
      return player.toggle();
    case "next":
      return player.skip();
    case "previous":
      return player.previous();
    case "mute":
      return player.mute();
    case "like": {
      const song = player.queue.songs[player.queue.at];
      return song && player.like(song.id, song);
    }
    case "seek":
      return player.seek(said.to);
    case "volume":
      return player.setVolume(said.to);
    case "play":
      return void play(said).catch(lost);
    case "after":
    case "later":
      return void put(said, said.say === "after").catch(lost);
    case "drop":
      return player.remove(said.at);
    case "search":
      if (said.far) return void searchFar(said.text);
      return searchHere(said.text, feed.lists, feed.liked);
  }
}

export function tell(message: Told) {
  if (useOverlay.getState().runs) invoke("overlay_tell", { message }).catch(() => {});
}

export type KeyState =
  | { is: "off" | "asking" | "refused" | "impossible" }
  | { is: "taken"; by: string | null }
  | { is: "ready"; keys: string | null };

export const useOverlay = create<{
  runs: boolean;
  shown: boolean;
  key: KeyState;
  byDesktop: boolean;
}>(() => ({ runs: false, shown: false, key: { is: "off" }, byDesktop: false }));

let round = 0;
const askFor = (keys: string | null, chosen: boolean) =>
  invoke<KeyState>("hotkey_set", { keys, chosen }).catch((): KeyState => ({ is: "impossible" }));

export async function chooseKeys(keys: string): Promise<string | null> {
  const mine = ++round;
  const before = useOverlay.getState().key;
  useOverlay.setState({ key: { is: "asking" } });
  const key = await askFor(keys, true);
  if (mine !== round) return null;
  if (key.is === "ready" || before.is !== "ready") {
    useOverlay.setState({ key });
    useUi.setState({ overlayKeys: keys });
    return null;
  }
  useOverlay.setState({ key: before });
  if (key.is === "taken")
    return key.by ? `These belong to ${key.by}.` : "Another program has these keys.";
  return "Your desktop did not allow these.";
}

async function bindKey() {
  const { overlay, overlayKeys } = useUi.getState();
  const mine = ++round;
  if (overlay) useOverlay.setState({ key: { is: "asking" } });
  const key = await askFor(overlay ? overlayKeys : null, false);
  if (mine !== round) return;
  useOverlay.setState({ key: overlay ? key : { is: "off" } });
  if (key.is === "refused") useUi.setState({ overlay: false });
}

export function watchOverlay() {
  if (!canOverlay) return;
  invoke<boolean>("hotkey_by_desktop").then((byDesktop) => useOverlay.setState({ byDesktop }));
  const heard = listen<Said>("overlay", (e) => hear(e.payload));
  const timers = [
    window.setTimeout(() => {
      if (useUi.getState().overlay && useOverlay.getState().key.is === "off") void bindKey();
    }, 1200),
    window.setTimeout(
      () => useUi.getState().overlay && invoke("overlay_warm").catch(() => {}),
      5000,
    ),
  ];
  const stop = useUi.subscribe((now, before) => {
    if (now.overlay === before.overlay) return;
    void bindKey();
    invoke(now.overlay ? "overlay_warm" : "overlay_end").catch(() => {});
  });
  return () => {
    for (const t of timers) clearTimeout(t);
    stop();
    heard.then((off) => off());
    invoke("overlay_end").catch(() => {});
  };
}
export const showOverlay = () => void invoke("overlay_press").catch(() => {});
