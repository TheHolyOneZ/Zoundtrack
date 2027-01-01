import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { firstQueue } from "@/demo/catalog";
import { hasLibrary, useAccount } from "./account";
import { catalog } from "./catalog";
import { wantWeb } from "./consent";
import { demoMode, flag } from "./flags";
import { addPlay } from "./history";
import { fromRaw, matchOf, type Raw, refuse } from "./match";
import { isFile, likeOwn } from "./own";
import {
  emptyQueue,
  next,
  playLater,
  playNext,
  type Queue,
  type Repeat,
  setShuffle,
  start,
} from "./queue";
import type { LiveSong, SoundState } from "./sound";
import { readEqualizer, send } from "./sound";
import { sourceOf, spotifyTakes } from "./sources";
import type { Song } from "./types";
import { toast, useUi } from "./ui";
import { onWeb, useWeb, type WebSaid, web } from "./web";
import { inApp } from "./window";

interface Player {
  live: boolean;
  ours: boolean;
  queue: Queue;
  playing: boolean;
  stalled: boolean;
  base: number;
  since: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: Repeat;
  liked: ReadonlySet<string>;
  play(songs: Song[], at?: number, shuffle?: boolean): void;
  radio(song: Song): void;
  toggle(): void;
  seek(seconds: number): void;
  skip(bySelf?: boolean): void;
  previous(): void;
  jump(at: number): void;
  reorder(coming: Song[]): void;
  remove(at: number): void;
  addNext(song: Song): void;
  addLater(song: Song): void;
  setVolume(volume: number): void;
  mute(): void;
  setShuffle(on: boolean): void;
  setRepeat(repeat: Repeat): void;
  like(id: string, song?: Song): void;
}

const now = () => performance.now() / 1000;

const tellSong = (how: "play" | "skip" | "want", song: string | null, at = 0) =>
  invoke("sound_song", { how, song, at }).catch((e) => {
    if (song?.startsWith("file:") && how !== "want") lost((e as { system?: string })?.system);
  });

export type Voice = "spotify" | "file" | "web";
export function voiceOf(song: Song | undefined): Voice | null {
  if (!song) return null;
  const source = sourceOf(song.id);
  if (source === "file") return demoMode ? null : "file";
  if (source === "youtube" || source === "soundcloud") return inApp ? "web" : null;
  if (demoMode) return null;
  const { web: allowed, places } = useUi.getState();
  const live = usePlayer.getState().live && source === "spotify";
  if (live && (!allowed || places[0] === "spotify")) return "spotify";
  if (allowed && places.some((p) => p !== "spotify")) return "web";
  return live ? "spotify" : null;
}
let voice: Voice | null = null;
const speaks = () => voice ?? voiceOf(current());
const sounds = (song: Song | undefined) => voiceOf(song) !== null;

let search = 0;
async function playWeb(song: Song, at = 0) {
  const mine = ++search;
  usePlayer.setState({ stalled: true });
  const here = () => mine === search && current()?.id === song.id;
  const own = ["youtube", "soundcloud"].includes(sourceOf(song.id));
  let id: string | null = null;
  try {
    id = own ? song.id : ((await matchOf(song))?.id ?? null);
  } catch {
    if (here()) noWeb(song, "offline");
    return;
  }
  if (!here()) return;
  if (!id) return noWeb(song, "missing");
  const { volume, muted, playing } = usePlayer.getState();
  web.volume(muted ? 0 : volume);
  web.play(id, at, playing);
  const { speed } = useUi.getState();
  if (speed !== 1) web.speed(speed);
}
function noWeb(song: Song, why: "offline" | "missing" | "blocked") {
  usePlayer.setState({ stalled: false });
  if (why === "offline") {
    usePlayer.setState({ playing: false, base: position(), since: now() });
    return toast("No answer from YouTube and SoundCloud. Check your connection.");
  }
  toast(
    why === "missing"
      ? `“${song.title}” was not found on YouTube or SoundCloud.`
      : `“${song.title}” may only be played on the website itself.`,
    { text: "Look for it", run: () => useUi.getState().set({ choosing: song }) },
  );
  giveUp();
}
function giveUp() {
  if (++losses < 5 && usePlayer.getState().queue.songs.length > 1) usePlayer.getState().skip(true);
  else usePlayer.setState({ playing: false, base: 0, since: now() });
}

let quietUntil = 0;
const quiet = () => {
  quietUntil = performance.now() + 4000;
};

const alike = (
  a: Song | undefined,
  b: { id: string; title: string; artists: { name: string }[] },
) => !!a && (a.id === b.id || (a.title === b.title && a.artists[0]?.name === b.artists[0]?.name));

let volumeTimer = 0;
let volumeTouched = 0;
function sendVolume() {
  volumeTouched = performance.now();
  if (volumeTimer) return;
  volumeTimer = window.setTimeout(() => {
    volumeTimer = 0;
    const { volume, muted } = usePlayer.getState();
    if (useWeb.getState().id) web.volume(muted ? 0 : volume);
    if (!demoMode) send({ command: "set_volume", volume: muted ? 0 : Math.round(volume * 100) });
  }, 60);
}

const kept = demoMode ? null : readKept();

export const usePlayer = create<Player>((set, get) => {
  const fresh = (queue: Queue | null, how: "play" | "skip" = "play") => {
    const before = current();
    known = queue?.songs[queue.at]?.id ?? null;
    set(
      queue
        ? { queue, base: 0, since: now(), playing: true, ours: true }
        : { playing: false, base: 0, since: now() },
    );
    const song = queue?.songs[queue.at];
    const was = voice ?? voiceOf(before);
    const next = song ? voiceOf(song) : was;
    search++;
    set({ stalled: false });
    if (!next) {
      if (was === "web") web.stop();
      return;
    }
    if (!song) {
      if (was === "web") web.stop();
      else send({ command: "pause" });
      return;
    }
    if (was === "web" && next !== "web") web.stop();
    if (next === "web" && was !== "web" && !demoMode) invoke("sound_hush").catch(() => {});
    voice = next;
    quiet();
    if (next === "web") void playWeb(song);
    else tellSong(how, song.id);
  };
  const ready = (song?: Song) => {
    if (voiceOf(song) === "web" && useUi.getState().web === null) return askWeb();
    if (demoMode || sounds(song) || (!song && get().live)) return true;
    if (useUi.getState().web === null) return askWeb();
    toast("There is no sound for this song yet. Choose where music comes from in the settings.");
    return false;
  };
  return {
    live: false,
    ours: true,
    queue: demoMode
      ? flag("player") === "empty"
        ? emptyQueue
        : { songs: firstQueue(), at: flag("cover") ? 0 : 1, original: null }
      : (kept?.queue ?? emptyQueue),
    playing: flag("player") === "playing",
    stalled: false,
    base: demoMode ? 84 : (kept?.at ?? 0),
    since: now(),
    volume: 0.7,
    muted: false,
    shuffle: false,
    repeat: "off",
    liked: new Set(demoMode ? ["night-ferry-1-1", "undertow-5-1", "glasshouse-0-4"] : []),
    play: (songs, at = 0, shuffle = get().shuffle) => {
      again = () => get().play(songs, at, shuffle);
      if (!songs.length || !ready(songs[at])) return;
      set({ shuffle });
      fresh(start(songs, at, shuffle));
    },
    radio: (song) => {
      again = () => get().radio(song);
      if (!ready(song)) return;
      const goes = current()?.id === song.id && get().playing;
      const { queue } = get();
      const alone = { songs: [song], at: 0, original: null };
      if (goes) set({ queue: { ...alone, songs: [queue.songs[queue.at]] }, ours: true });
      else fresh(alone);
      follow(song);
    },
    toggle: () => {
      const song = current();
      again = () => get().toggle();
      if (!song || !ready(song)) return;
      const { playing } = get();
      const at = position();
      set({ playing: !playing, base: at, since: now() });
      voice ??= voiceOf(song);
      if (voice === "web") {
        if (playing) return web.pause();
        const { id, state } = useWeb.getState();
        if (id && state !== "ended" && known === song.id) return web.resume();
        known = song.id;
        if (!demoMode) invoke("sound_hush").catch(() => {});
        return void playWeb(song, at > 3 ? at : 0);
      }
      if (!sounds(song)) return;
      if (playing) return send({ command: "pause" });
      if (isFile(song)) {
        if (known === song.id) return send({ command: "play" });
        known = song.id;
        return void tellSong("play", song.id, at);
      }
      if (alike(song, heard ?? song) && heard) return send({ command: "play" });
      quiet();
      tellSong("play", song.id).then(() => {
        if (at > 3) setTimeout(() => get().seek(at), 900);
      });
    },
    seek: (seconds) => {
      if (speaks() === "web") web.seek(seconds);
      else if (sounds(current()))
        send({ command: "seek", position_ms: Math.round(seconds * 1000) });
      set({ base: seconds, since: now() });
    },
    skip: (bySelf = false) => {
      const { live, ours, queue, repeat } = get();
      if (live && !ours) return send({ command: "skip_next" });
      if (!bySelf) losses = 0;
      fresh(next(queue, repeat, bySelf), "skip");
    },
    previous: () => {
      const { queue, live, ours, seek } = get();
      if (position() > 3 || (ours && queue.at === 0)) seek(0);
      else if (live && !ours) send({ command: "skip_prev" });
      else fresh({ ...queue, at: queue.at - 1 });
    },
    jump: (at) => {
      const { live, ours, queue } = get();
      if (!live || ours) return fresh({ ...queue, at });
      for (let i = queue.at; i < at; i++) send({ command: "skip_next" });
    },
    reorder: (coming) =>
      set(({ queue }) => ({
        queue: { ...queue, songs: [...queue.songs.slice(0, queue.at + 1), ...coming] },
      })),
    remove: (at) =>
      set(({ queue }) => ({ queue: { ...queue, songs: queue.songs.filter((_, i) => i !== at) } })),
    addNext: (song) => {
      if (get().live && !get().ours) send({ command: "add_to_queue", uri: song.id });
      else set((s) => ({ queue: playNext(s.queue, song) }));
    },
    addLater: (song) => {
      if (get().live && !get().ours) send({ command: "add_to_queue", uri: song.id });
      else set((s) => ({ queue: playLater(s.queue, song) }));
    },
    setVolume: (volume) => {
      set({ volume, muted: false });
      if (speaks()) sendVolume();
    },
    mute: () => {
      set((s) => ({ muted: !s.muted }));
      if (speaks()) sendVolume();
    },
    setShuffle: (shuffle) => {
      const { live, ours } = get();
      if (live && !ours) {
        set({ shuffle });
        return send({ command: "set_shuffle", enabled: shuffle });
      }
      set((s) => ({ shuffle, queue: setShuffle(s.queue, shuffle) }));
    },
    setRepeat: (repeat) => {
      set({ repeat });
      const { live, ours } = get();
      if (!live) return;
      const one = { command: "set_repeat_track", enabled: repeat === "one" } as const;
      const all = { command: "set_repeat_context", enabled: !ours && repeat === "all" } as const;
      for (const c of repeat === "one" ? [all, one] : [one, all]) send(c);
    },
    like: (id, song) => {
      const on = !get().liked.has(id);
      const there = demoMode
        ? sourceOf(id) === "spotify"
        : spotifyTakes({ id }) && hasLibrary(useAccount.getState().is);
      if (!there) {
        likeOwn(id, on, song ?? get().queue.songs.find((s) => s.id === id));
        set((s) => {
          const liked = new Set(s.liked);
          if (on) liked.add(id);
          else liked.delete(id);
          return { liked };
        });
        return;
      }
      const mark = (on: boolean) =>
        set((s) => {
          const liked = new Set(s.liked);
          if (on) liked.add(id);
          else liked.delete(id);
          return { liked };
        });
      mark(on);
      catalog
        .like(id, on)
        .then(() => catalog.liked())
        .catch(() => {
          mark(!on);
          toast("Spotify did not save this. Check your connection.");
        });
    },
  };
});

async function related(song: Song): Promise<Song[]> {
  if (["youtube", "soundcloud"].includes(sourceOf(song.id)))
    return (await invoke<Raw[]>("find_radio", { id: song.id })).map(fromRaw);
  if (spotifyTakes(song) && hasLibrary(useAccount.getState().is)) return catalog.radio(song.id);
  const match = await matchOf(song);
  return match ? (await invoke<Raw[]>("find_radio", { id: match.id })).map(fromRaw) : [];
}

async function follow(song: Song) {
  const more = await related(song).catch(() => []);
  const { queue, ours } = usePlayer.getState();
  if (!ours || queue.songs.at(-1)?.id !== song.id) return;
  const heard = new Set(queue.songs.map((s) => s.id));
  const songs = more.filter((s) => !heard.has(s.id)).slice(0, 40);
  if (songs.length) usePlayer.setState({ queue: { ...queue, songs: [...queue.songs, ...songs] } });
}

let asked: string | null = null;
usePlayer.subscribe(({ ours, queue, repeat, playing }) => {
  const last = queue.songs[queue.at];
  if (!playing || !ours || repeat !== "off" || queue.at < queue.songs.length - 1) return;
  if (!last || last.id === asked || !useUi.getState().goOn) return;
  asked = last.id;
  follow(last);
});

let wanted: string | null = null;
usePlayer.subscribe(({ ours, queue, repeat }) => {
  if (!sounds(queue.songs[queue.at])) {
    wanted = null;
    return;
  }
  const after = ours && repeat !== "one" ? next(queue, repeat, true) : null;
  const coming = after?.songs[after.at];
  const id = coming?.id ?? null;
  if (id === wanted) return;
  wanted = id;
  if (coming && voiceOf(coming) === "web" && !demoMode)
    setTimeout(() => wanted === id && matchOf(coming).catch(() => {}), 1200);
  if (speaks() !== "web") tellSong("want", voiceOf(coming) === "web" ? null : id);
});

const seen = new Map<string, Song>();
function fromLive(song: LiveSong): Song {
  const known = seen.get(song.id);
  if (known?.album.cover === song.cover && known.title === song.title) return known;
  const made: Song = {
    id: song.id,
    title: song.title,
    artists: song.artists,
    album: { id: song.album.id, title: song.album.name, cover: song.cover, year: 0 },
    seconds: song.seconds,
    number: 1,
    explicit: song.explicit,
  };
  seen.set(song.id, made);
  return made;
}

let heard: LiveSong | null = null;

export function applyLive(state: SoundState) {
  const live = state.phase.is === "ready";
  if (["file", "web"].includes(speaks() ?? "") && usePlayer.getState().ours) {
    heard = state.song;
    if (usePlayer.getState().live !== live) usePlayer.setState({ live });
    if (!live || !state.playing || !state.song || performance.now() < quietUntil) return;
    if (voice === "web") web.stop();
    else invoke("sound_yield").catch(() => {});
    voice = "spotify";
  }
  if (!live) {
    heard = null;
    if (usePlayer.getState().live)
      usePlayer.setState({ live, playing: false, base: position(), since: now() });
    return;
  }
  if (!usePlayer.getState().live) usePlayer.setState({ live });
  heard = state.song;
  const { queue, repeat, ours } = usePlayer.getState();
  const waiting = performance.now() < quietUntil;
  const shown = queue.songs[queue.at];
  let mine = ours;
  let list = queue;
  if (state.song && ours && !alike(shown, state.song)) {
    const after = next(queue, repeat, true);
    if (after && alike(after.songs[after.at], state.song)) list = after;
    else if (waiting) return;
    else mine = false;
  } else if (state.song && ours) {
    quietUntil = 0;
  }
  if (!state.song) return;
  if (!mine) {
    const songs = [...state.previous, state.song, ...state.upcoming];
    list = { songs: songs.map(fromLive), at: state.previous.length, original: null };
  }
  const age = state.playing && !state.buffering ? (Date.now() - state.since) / 1000 : 0;
  const settled = performance.now() - volumeTouched > 700;
  usePlayer.setState((s) => ({
    ours: mine,
    queue: list,
    playing: state.playing,
    base: state.position + Math.max(0, age),
    since: now(),
    ...(mine ? {} : { shuffle: state.shuffle, repeat: state.repeat }),
    ...(settled && !s.muted ? { volume: state.volume } : {}),
  }));
}

let known: string | null = null;
let losses = 0;

function lost(why: string | undefined) {
  const song = current();
  const what = song ? `“${song.title}”` : "This file";
  toast(
    why === "missing"
      ? `${what} is not where it was. Was it moved or deleted?`
      : why === "noOutput"
        ? "There is no output for the sound."
        : `${what} could not be played.`,
  );
  known = null;
  if (why !== "noOutput") giveUp();
  else usePlayer.setState({ playing: false, base: 0, since: now() });
}

interface Said {
  id: string;
  playing: boolean;
  position: number;
  since: number;
  ended: boolean;
  trouble: string | null;
}
export function applyOwn(said: Said) {
  const { queue, ours, repeat } = usePlayer.getState();
  const song = queue.songs[queue.at];
  if (!ours || !isFile(song)) return;
  if (said.trouble) {
    if (said.id === song.id) lost(said.trouble);
    return;
  }
  if (said.ended) {
    if (said.id === song.id) usePlayer.getState().skip(true);
    return;
  }
  losses = 0;
  let list = queue;
  if (said.id !== song.id) {
    const after = next(queue, repeat, true);
    if (after?.songs[after.at]?.id !== said.id) return;
    list = after;
  }
  known = said.id;
  const age = said.playing ? Math.max(0, Date.now() - said.since) / 1000 : 0;
  usePlayer.setState({
    queue: list,
    playing: said.playing,
    base: said.position + age,
    since: now(),
  });
}
if (!demoMode && inApp) listen<Said>("own", (e) => applyOwn(e.payload));

let tuned = "";
onWeb((said: WebSaid) => {
  const { queue, ours } = usePlayer.getState();
  const song = queue.songs[queue.at];
  if (!song || !ours || voice !== "web") return;
  if (said.state === "trouble") {
    if (said.why === "offline") return noWeb(song, "offline");
    const next = refuse(song, said.id);
    if (next) return web.play(next, 0, usePlayer.getState().playing);
    return noWeb(song, "blocked");
  }
  if (said.state === "ended") return usePlayer.getState().skip(true);
  known = song.id;
  if (said.state === "playing") {
    losses = 0;
    if (tuned !== said.id) {
      tuned = said.id;
      if (!demoMode)
        invoke<boolean>("sound_web").then(
          (on) => void (on && readEqualizer()),
          () => {},
        );
    }
  }
  const length = said.length ?? 0;
  if (length > 1 && Math.abs(length - song.seconds) > 1.5) {
    const songs = queue.songs.with(queue.at, { ...song, seconds: length });
    usePlayer.setState({ queue: { ...queue, songs } });
  }
  usePlayer.setState({
    playing: said.state !== "paused",
    stalled: said.state === "waiting",
    base: said.at ?? 0,
    since: now(),
  });
});

function askWeb() {
  wantWeb(() => again?.());
  return false;
}
let again: (() => void) | null = null;

if (!demoMode)
  setInterval(() => {
    const { playing, ours, live, queue, repeat, skip } = usePlayer.getState();
    const song = queue.songs[queue.at];
    if (!playing || !ours || !live || !song || speaks() !== "spotify" || repeat === "one") return;
    const after = next(queue, repeat, true);
    const then = after && voiceOf(after.songs[after.at]);
    if (then && then !== "spotify" && position() >= song.seconds - 0.35) skip(true);
  }, 200);

interface Kept {
  queue: Queue;
  at: number;
}

function readKept(): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem("queue") ?? "null") as Kept | null;
    return kept?.queue?.songs?.length ? kept : null;
  } catch {
    return null;
  }
}

function keep() {
  const { queue } = usePlayer.getState();
  if (!queue.songs.length) return;
  const from = Math.max(0, queue.at - 10);
  const songs = queue.songs.slice(from, queue.at + 190);
  const kept: Kept = { queue: { songs, at: queue.at - from, original: null }, at: position() };
  localStorage.setItem("queue", JSON.stringify(kept));
}

export function watchPlaying() {
  let song = current();
  let listened = 0;
  let began = Date.now();
  let noted = false;
  const timer = setInterval(() => {
    const now = current();
    const { playing } = usePlayer.getState();
    if (now?.id !== song?.id) {
      song = now;
      listened = 0;
      noted = false;
      began = Date.now();
      if (!demoMode) keep();
    }
    if (!song || !playing) return;
    listened += 2;
    if (!noted && listened >= Math.min(30, song.seconds / 2)) {
      noted = true;
      addPlay(song, began);
    }
    if (!demoMode && listened % 6 === 0) keep();
  }, 2000);
  return () => clearInterval(timer);
}

export const current = (): Song | undefined => {
  const { queue } = usePlayer.getState();
  return queue.songs[queue.at];
};
export const useCurrent = () => usePlayer((s): Song | undefined => s.queue.songs[s.queue.at]);

export const pace = () => {
  const { speed } = useUi.getState();
  return speed !== 1 && speaks() !== "spotify" && !demoMode ? speed : 1;
};

export function position() {
  const { base, since, playing, stalled } = usePlayer.getState();
  const song = current();
  return song
    ? Math.min(song.seconds, base + (playing && !stalled ? (now() - since) * pace() : 0))
    : 0;
}

export function onPosition(
  tell: (seconds: number) => void,
  next: (seconds: number) => number = (at) => Math.floor(at) + 1,
) {
  let timer = 0;
  const say = () => {
    clearTimeout(timer);
    if (document.hidden) return;
    const at = position();
    tell(at);
    const wait = ((next(at) - at) * 1000) / pace();
    if (usePlayer.getState().playing && Number.isFinite(wait))
      timer = window.setTimeout(say, Math.max(30, wait + 10));
  };
  say();
  const stop = usePlayer.subscribe(say);
  document.addEventListener("visibilitychange", say);
  return () => {
    clearTimeout(timer);
    stop();
    document.removeEventListener("visibilitychange", say);
  };
}

export function runDemoClock() {
  const timer = setInterval(() => {
    const song = current();
    const { playing, live } = usePlayer.getState();
    if (song && playing && !live && !voiceOf(song) && position() >= song.seconds)
      usePlayer.getState().skip(true);
  }, 500);
  return () => clearInterval(timer);
}
