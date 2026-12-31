import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { catalog, remember, remembered } from "@/lib/catalog";
import { demoMode } from "@/lib/flags";
import { type Play, useHistory } from "@/lib/history";
import { type Layout, readLayout, USUAL } from "@/lib/layout";
import { MOODS, type MoodId } from "@/lib/moods";
import { go } from "@/lib/nav";
import { current, position, usePlayer } from "@/lib/player";
import { watchSpectrum } from "@/lib/spectrum";
import { BASES, readTheme } from "@/lib/theme";
import type { Lyrics, Song } from "@/lib/types";
import { type ThemeId, toast, useUi } from "@/lib/ui";
import inside from "./worker.js?raw";

export interface Manifest {
  id: string;
  name: string;
  version: string;
  by: string;
  about: string;
  home: string;
  may: string[];
}
export interface Extension extends Manifest {
  on: boolean;
  allowed: boolean;
  code: string;
}

export type Block = Record<string, unknown>;
export interface Place {
  id: string;
  title: string;
  icon: string;
  blocks: Block[];
}
export const EDGES = ["top", "bottom", "left", "right"] as const;
export interface Strip extends Place {
  edge: (typeof EDGES)[number];
  size: number;
}
export interface Entry {
  call: string;
  title: string;
  icon: string;
}
export interface Running {
  panels: Place[];
  pages: Place[];
  sections: Place[];
  strips: Strip[];
  shelves: Place[];
  buttons: Entry[];
  style: string;
  settings: Place | null;
  commands: Entry[];
  menu: Entry[];
  wrong: string | null;
}

export const useExtensions = create<{
  all: Extension[];
  running: Record<string, Running>;
  asking: Extension | null;
}>(() => ({ all: [], running: {}, asking: null }));

const EMPTY: Running = {
  panels: [],
  pages: [],
  sections: [],
  strips: [],
  shelves: [],
  buttons: [],
  style: "",
  settings: null,
  commands: [],
  menu: [],
  wrong: null,
};

interface Live {
  worker: Worker;
  may: Set<string>;
  songs: Map<string, Song>;
  stops: (() => void)[];
  spectrum: (() => void) | null;
  loud: number;
  heard: number;
  toasted: number;
}
const live = new Map<string, Live>();
const stopped = new Map<string, string>();
const LOADS = /\bimport\s*(\/\*[\s\S]*?\*\/|\/\/[^\n]*\n|\s)*\(/;

function newLayout(now: Layout, wish: unknown): Layout {
  if (!wish || typeof wish !== "object") return now;
  const read = readLayout(wish);
  const parts = Object.keys(USUAL) as (keyof Layout)[];
  const given = parts.filter((k) => read?.[k] != null || (wish as Partial<Layout>)[k] === null);
  return { ...now, ...Object.fromEntries(given.map((k) => [k, read?.[k] ?? null])) };
}

const text = (v: unknown, most = 200) => (typeof v === "string" ? v.slice(0, most) : "");
const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function patch(id: string, change: (now: Running) => Partial<Running>) {
  useExtensions.setState((s) => {
    const now = s.running[id];
    return now ? { running: { ...s.running, [id]: { ...now, ...change(now) } } } : s;
  });
}

const nameOf = (id: string) => useExtensions.getState().all.find((e) => e.id === id)?.name ?? id;

function give(l: Live, songs: Song[]) {
  for (const s of songs) l.songs.set(s.id, s);
  return songs;
}
function take(l: Live, raw: unknown): Song[] {
  const all = Array.isArray(raw) ? raw.slice(0, 2000) : [raw];
  return all.flatMap((v) => {
    const id = typeof v === "string" ? v : (v as Song | null)?.id;
    const song = typeof id === "string" ? l.songs.get(id) : undefined;
    return song ? [song] : [];
  });
}

const NEEDS: Record<string, string> = { player: "control", library: "library", look: "look" };
const ROOM = { panels: 4, pages: 4, sections: 6, strips: 2, shelves: 4 };
const KINDS = {
  panel: "panels",
  page: "pages",
  section: "sections",
  strip: "strips",
  shelf: "shelves",
} as const;
export const shelfId = (extension: string, place: string) => `ext ${extension} ${place}`;

function historyRead() {
  if (demoMode || useHistory.getState().read) return;
  return new Promise<void>((done) => {
    const stop = useHistory.subscribe((s) => {
      if (!s.read) return;
      stop();
      done();
    });
  });
}

async function lyricsOf(song: Song) {
  const key = `lyrics ${song.id}`;
  const known = remembered(key) as Lyrics | null | undefined;
  if (known !== undefined) return known;
  const found = await catalog.lyrics(song);
  if (found) remember(key, found);
  return found;
}

async function answer(id: string, l: Live, what: string, args: unknown[]): Promise<unknown> {
  const [part, name] = what.split(".");
  const need = NEEDS[part] ?? { lyrics: "lyrics", spectrum: "spectrum" }[part];
  if (need && !l.may.has(need)) throw new Error(`This needs "${need}" in extension.json.`);
  const player = usePlayer.getState();
  if (part === "player") {
    const songs = take(l, args[0]);
    switch (name) {
      case "play":
        return player.playing ? undefined : player.toggle();
      case "pause":
        return player.playing ? player.toggle() : undefined;
      case "toggle":
        return player.toggle();
      case "next":
        return player.skip();
      case "previous":
        return player.previous();
      case "seek":
        return player.seek(Math.max(0, number(args[0])));
      case "volume":
        return player.setVolume(Math.min(1, Math.max(0, number(args[0]))));
      case "playSongs":
        if (!songs.length) throw new Error("No song that is known here.");
        return player.play(songs, Math.min(songs.length - 1, Math.max(0, number(args[1]))));
      case "addNext":
        return songs.toReversed().forEach((s) => {
          player.addNext(s);
        });
      case "addLater":
        return songs.forEach((s) => {
          player.addLater(s);
        });
    }
  }
  if (part === "library") {
    const word = text(args[0]);
    switch (name) {
      case "liked":
        return give(l, await catalog.liked());
      case "playlists":
        return (await catalog.library()).playlists;
      case "playlist": {
        const list = await catalog.playlist(word);
        return { ...list, songs: give(l, list.songs) };
      }
      case "search": {
        const found = await catalog.search(word);
        return { ...found, songs: give(l, found.songs) };
      }
      case "similar":
        return give(l, await catalog.radio(take(l, args[0])[0]?.id ?? word));
      case "history": {
        await historyRead();
        const plays = useHistory.getState().plays.slice(-Math.min(5000, number(args[0]) || 200));
        give(
          l,
          plays.map((p) => p.song),
        );
        return plays;
      }
    }
  }
  if (part === "look") {
    const { set, theme, mood, rows, layout } = useUi.getState();
    const wish = (args[0] ?? {}) as Record<string, unknown>;
    switch (name) {
      case "get":
        return { theme, mood, rows, layout };
      case "set": {
        if (wish.theme !== undefined) {
          if (!(text(wish.theme) in BASES)) throw new Error("There is no theme with this name.");
          set({ theme: wish.theme as ThemeId, own: null });
        }
        if (wish.mood !== undefined) {
          if (!MOODS.some(([id]) => id === wish.mood)) throw new Error("There is no such mood.");
          set({ mood: wish.mood as MoodId });
        }
        if (wish.rows === "roomy" || wish.rows === "dense") set({ rows: wish.rows });
        if (wish.layout) set({ layout: newLayout(layout, wish.layout) });
        return;
      }
      case "style":
        return patch(id, () => ({
          style: text(args[0], 60_000).replace(/@import[^;]*;?/gi, ""),
        }));
      case "wear": {
        const own = readTheme(typeof args[0] === "string" ? args[0] : (wish as object));
        return set({ theme: own.base, own });
      }
    }
  }
  switch (what) {
    case "go": {
      const at = `${text(args[0], 60)}`;
      const page = useExtensions.getState().running[id]?.pages.find((p) => p.title === at);
      if (page) return go({ at: "page", id: `${id} ${page.id}` });
      const known = ["home", "liked", "listening", "settings", "folders"] as const;
      const place = known.find((k) => k === at);
      if (!place) throw new Error(`There is no page "${at}".`);
      return go({ at: place });
    }
    case "lyrics": {
      const song = args[0] ? take(l, args[0])[0] : current();
      return song ? lyricsOf(song) : null;
    }
    case "spectrum":
      l.spectrum?.();
      l.spectrum = args[0]
        ? watchSpectrum((bars) =>
            l.worker.postMessage({ event: "spectrum", with: Array.from(bars) }),
          )
        : null;
      return;
    case "toast": {
      const now = performance.now();
      if (now - l.toasted < 1500) return;
      l.toasted = now;
      return toast(`${nameOf(id)}: ${text(args[0], 160)}`);
    }
    case "store":
      return data(id);
    case "keep": {
      const all = await data(id);
      return data(id, { ...all, [text(args[0], 100)]: args[1] ?? null });
    }
    case "fetch": {
      if (demoMode) throw new Error("offline");
      return invoke("extension_fetch", { id, letter: args[0] });
    }
  }
  throw new Error(`Zoundtrack does not know "${text(what, 60)}".`);
}

async function data(id: string, keep?: object): Promise<Record<string, unknown>> {
  if (!demoMode) return invoke("extension_data", { id, keep });
  if (keep) localStorage.setItem(`ext ${id}`, JSON.stringify(keep));
  return JSON.parse(localStorage.getItem(`ext ${id}`) ?? "{}");
}

const entry = (raw: Record<string, unknown>, call: unknown): Entry => ({
  call: text(call),
  title: text(raw.title, 60) || "Without a name",
  icon: text(raw.icon, 30),
});
const put = (all: Entry[], e: Entry) => [...all.filter((x) => x.call !== e.call), e].slice(0, 12);

function hear(id: string, l: Live, raw: Record<string, unknown>) {
  l.heard = performance.now();
  if (++l.loud > 600) return stop(id, "It sent too much at once and was stopped.");
  if (raw.pong) return;
  if (typeof raw.ask === "string") {
    const args = Array.isArray(raw.args) ? raw.args : [];
    answer(id, l, raw.ask, args).then(
      (ok) => l.worker.postMessage({ answer: raw.id, ok }),
      (e) =>
        l.worker.postMessage({ answer: raw.id, error: e instanceof Error ? e.message : String(e) }),
    );
  } else if (raw.command) {
    patch(id, (r) => ({ commands: put(r.commands, entry(raw, raw.command)) }));
  } else if (raw.button) {
    patch(id, (r) => ({ buttons: put(r.buttons, entry(raw, raw.button)).slice(0, 4) }));
  } else if (raw.menu) {
    patch(id, (r) => ({ menu: put(r.menu, entry(raw, raw.menu)) }));
  } else if (raw.place || raw.draw) {
    const at = text(raw.place ?? raw.draw, 48).replace(/[^\w-]/g, "");
    const blocks = Array.isArray(raw.blocks) ? (raw.blocks.slice(0, 400) as Block[]) : [];
    const place: Strip = {
      id: at,
      title: text(raw.title, 40),
      icon: text(raw.icon, 30),
      blocks,
      edge: EDGES.find((e) => e === raw.edge) ?? "top",
      size: Math.min(120, Math.max(20, number(raw.size) || 34)),
    };
    const kind = KINDS[raw.kind as keyof typeof KINDS];
    patch(id, (r) => {
      if (raw.kind === "settings") return { settings: place };
      if (!kind || !at) return {};
      const all: Place[] = r[kind];
      const known = all.some((p) => p.id === at);
      if (!known) return all.length < ROOM[kind] ? { [kind]: [...all, place] } : {};
      return raw.draw ? { [kind]: all.map((p) => (p.id === at ? place : p)) } : {};
    });
  } else if (raw.wrong) {
    patch(id, () => ({ wrong: text(raw.wrong, 1200) }));
  }
}

const stateNow = () => {
  const { playing, volume, muted } = usePlayer.getState();
  const song = current() ?? null;
  return { song, playing, position: position(), since: Date.now(), volume: muted ? 0 : volume };
};

function follow(l: Live) {
  const tell = () => {
    const state = stateNow();
    if (state.song) l.songs.set(state.song.id, state.song);
    l.worker.postMessage({ state });
    return state;
  };
  let last = tell();
  const say = (event: string, more?: unknown) => l.worker.postMessage({ event, with: more });
  l.stops.push(
    usePlayer.subscribe((now, before) => {
      const moved = now.base !== before.base || now.volume !== before.volume;
      const changed = current()?.id !== last.song?.id || now.playing !== last.playing;
      if (!moved && !changed) return;
      const old = last;
      last = tell();
      if (last.song?.id !== old.song?.id) say("song", last.song);
      if (last.playing !== old.playing) say(last.playing ? "play" : "pause", last.song);
    }),
    useHistory.subscribe((now, before) => {
      if (!before.read && !demoMode) return;
      for (const play of now.plays.slice(before.plays.length) as Play[]) say("heard", play);
    }),
  );
}

export function start(id: string, code: string, may: string[]) {
  stop(id);
  if (LOADS.test(code))
    throw new Error("import() does not work in extensions. Put everything into main.js.");
  const wrapped = `${inside}\n(async () => {\n${code}\n})();`;
  const address = URL.createObjectURL(new Blob([wrapped], { type: "text/javascript" }));
  const worker = new Worker(address, { name: `extension ${id}` });
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
  const l: Live = {
    worker,
    may: new Set(may),
    songs: new Map(),
    stops: [],
    spectrum: null,
    loud: 0,
    heard: performance.now(),
    toasted: 0,
  };
  live.set(id, l);
  const empty: Running = { ...EMPTY };
  useExtensions.setState((s) => ({ running: { ...s.running, [id]: empty } }));
  worker.onmessage = (e) => {
    if (live.get(id) === l && e.data && typeof e.data === "object") hear(id, l, e.data);
  };
  worker.onerror = (e) => {
    e.preventDefault();
    patch(id, () => ({ wrong: e.message || "The program has a mistake and does not start." }));
  };
  follow(l);
  const timer = setInterval(() => {
    l.loud = 0;
    worker.postMessage({ ping: 1 });
    if (!document.hidden && performance.now() - l.heard > 9000)
      stop(id, "It did not answer any more and was stopped.");
  }, 1000);
  l.stops.push(() => clearInterval(timer));
}

export function stop(id: string, why?: string) {
  const l = live.get(id);
  if (!l) return;
  live.delete(id);
  l.worker.terminate();
  l.spectrum?.();
  for (const off of l.stops) off();
  useExtensions.setState((s) => {
    const { [id]: old, ...running } = s.running;
    if (!why || !old) return { running };
    return {
      running: { ...running, [id]: { ...EMPTY, settings: old.settings, wrong: why } },
    };
  });
  const { side, set } = useUi.getState();
  if (side?.startsWith(`panel ${id} `)) set({ side: "now" });
  if (!why) return;
  const code = useExtensions.getState().all.find((e) => e.id === id)?.code;
  if (code) stopped.set(id, code);
  toast(`${nameOf(id)}: ${why}`);
}

export function call(id: string, name: unknown, ...args: unknown[]) {
  const l = live.get(id);
  if (l && typeof name === "string") l.worker.postMessage({ call: name, args });
}
export function songsIn(id: string, raw: unknown) {
  const l = live.get(id);
  return l ? take(l, raw) : [];
}
export function callWithSong(id: string, name: string, song: Song) {
  const l = live.get(id);
  if (l) call(id, name, give(l, [song])[0]);
}
export function lend(id: string, name: string, canvas: HTMLCanvasElement, colors: string[]) {
  const l = live.get(id);
  if (!l || !canvas.transferControlToOffscreen) return () => {};
  const scale = devicePixelRatio || 1;
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  const off = canvas.transferControlToOffscreen();
  off.width = Math.round(width * scale);
  off.height = Math.round(height * scale);
  l.worker.postMessage({ canvas: off, name, width, height, scale, colors }, [off]);
  return () => l.worker.postMessage({ gone: name });
}

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function readExtensions() {
  if (demoMode) return;
  const all = await invoke<Extension[]>("extensions_read").catch(() => []);
  const before = useExtensions.getState().all;
  useExtensions.setState({ all });
  for (const id of live.keys()) if (!all.some((e) => e.id === id && e.on)) stop(id);
  for (const e of all) {
    const same = before.find((b) => b.id === e.id)?.code === e.code;
    if (!e.on || (live.has(e.id) && same) || stopped.get(e.id) === e.code) continue;
    try {
      start(e.id, await invoke<string>("extension_code", { id: e.id }), e.may);
    } catch (error) {
      toast(`${e.name}: ${why(error)}`);
    }
  }
}

export async function decide(e: Extension, on: boolean) {
  useExtensions.setState({ asking: null });
  stopped.delete(e.id);
  try {
    await invoke("extension_decide", { id: e.id, on, code: e.code });
  } catch (error) {
    toast(why(error));
  }
  await readExtensions();
}

export async function settle(id: string | null) {
  if (!id) return readExtensions();
  stop(id);
  await readExtensions();
  const e = useExtensions.getState().all.find((x) => x.id === id);
  if (e && !e.allowed) useExtensions.setState({ asking: e });
}

export const addExtension = (path?: string) =>
  invoke<string | null>("extension_add", { path }).then(settle, (e) => toast(why(e)));

export const writeExtension = (manifest: Manifest, code: string) =>
  invoke<string>("extension_write", { manifest, code }).then(settle, (e) => toast(why(e)));

export async function removeExtension(id: string) {
  stop(id);
  await invoke("extension_remove", { id }).catch((e) => toast(why(e)));
  await readExtensions();
}

export function runExtensions() {
  if (demoMode) return () => {};
  readExtensions();
  window.addEventListener("focus", readExtensions);
  return () => {
    window.removeEventListener("focus", readExtensions);
    for (const id of [...live.keys()]) stop(id);
  };
}
