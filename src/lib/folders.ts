import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { demoMode } from "./flags";
import { count } from "./format";
import { go } from "./nav";
import {
  addFiles,
  addToList,
  change,
  likeOwn,
  makeList,
  type OwnFile,
  pick,
  type Scanned,
  setTag,
  useOwn,
  type Watched,
} from "./own";
import { lastOf, listFolder, moved, sortOut } from "./rules";
import type { Song } from "./types";
import { toast, useUi } from "./ui";
import { inApp } from "./window";

interface Looked {
  found: Scanned["found"];
  gone: string[];
  all: number;
}
export const useFolders = create<
  Record<string, { busy?: boolean; missing?: boolean; all?: number; still?: boolean }>
>(() => ({}));
const note = (path: string, more: object) =>
  useFolders.setState((s) => ({ [path]: { ...s[path], ...more } }));

const inside = (file: { path: string }, folder: string) =>
  file.path.startsWith(folder) && /[\\/]/.test(file.path[folder.length] ?? "");

export function applyRules(files: OwnFile[]): number {
  const { rules, songs } = useOwn.getState();
  const done = sortOut(rules, files);
  const byId = new Map(songs.map((s) => [s.id, s]));
  const them = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? ([] as Song[]));
  const touched = new Set<string>();
  for (const [list, ids] of done.lists)
    if (addToList(list, them(ids))) for (const id of ids) touched.add(id);
  for (const [tag, ids] of done.tags) {
    setTag(ids, tag, true);
    for (const id of ids) touched.add(id);
  }
  for (const id of done.likes)
    if (!useOwn.getState().liked[id]) {
      likeOwn(id, true);
      touched.add(id);
    }
  return touched.size;
}

function intoLists(folder: Watched, songs: Song[]) {
  const { files } = useOwn.getState();
  const paths = new Map(files.map((f) => [f.id, f.path]));
  const parts = new Map<string, Song[]>();
  for (const song of songs) {
    const from = listFolder(folder.path, paths.get(song.id) ?? "");
    if (from && !folder.skip?.includes(from)) parts.set(from, [...(parts.get(from) ?? []), song]);
  }
  for (const [from, all] of parts) {
    const there = useOwn.getState().lists.find((l) => l.from === from);
    if (there) addToList(there.id, all);
    else {
      const id = makeList(lastOf(from), all);
      change(({ lists }) => ({ lists: lists.map((l) => (l.id === id ? { ...l, from } : l)) }));
    }
  }
}

const again = new Set<string>();
export async function lookInto(path: string, quiet = false) {
  const now = useFolders.getState()[path];
  if (now?.busy) return void again.add(path);
  note(path, { busy: true });
  try {
    const { files } = useOwn.getState();
    const known = files
      .filter((f) => inside(f, path))
      .map(({ id, path, size, changed }) => ({ id, path, size: size ?? 0, changed: changed ?? 0 }));
    const { found, gone, all } = await invoke<Looked>("folder_look", { folder: path, known });
    note(path, { missing: false, all });
    take(path, found, new Set(gone), quiet);
  } catch (e) {
    note(path, { missing: e === "missing" });
  } finally {
    note(path, { busy: false });
    if (again.delete(path)) void lookInto(path, quiet);
  }
}

function take(path: string, found: Looked["found"], gone: Set<string>, quiet: boolean) {
  const { files, watched } = useOwn.getState();
  const known = new Map(files.map((f) => [f.path, f]));
  const lost = files.filter((f) => gone.has(f.id) && !f.missing);
  const fresh = found.filter((f) => !known.has(f.path));
  const went = moved(lost, fresh);
  const newPath = new Map(went.map((m) => [m.from.id, m.to]));
  const arrived = new Set(went.map((m) => m.to.id));
  const back = files.filter((f) => f.missing && !gone.has(f.id) && inside(f, path));
  const news = found.filter((f) => known.has(f.path));
  if (lost.length || back.length || news.length)
    change(({ files }) => ({
      files: files.map((f) => {
        const to = newPath.get(f.id);
        if (to) return { ...f, path: to.path, size: to.size, changed: to.changed };
        if (gone.has(f.id)) return { ...f, missing: true };
        const renewed = news.find((n) => n.path === f.path);
        if (renewed) return { ...f, ...renewed, id: f.id, missing: false };
        return f.missing && inside(f, path) ? { ...f, missing: false } : f;
      }),
    }));
  const really = fresh.filter((f) => !arrived.has(f.id));
  if (!really.length) return;
  const { songs } = addFiles(really);
  const folder = watched.find((w) => w.path === path);
  if (folder?.lists) intoLists(folder, songs);
  const ids = new Set(songs.map((s) => s.id));
  applyRules(useOwn.getState().files.filter((f) => ids.has(f.id)));
  if (!quiet)
    toast(`${count(songs.length, "new song")} from ${lastOf(path)}`, {
      text: "Show",
      run: () => go({ at: "files", id: "" }),
    });
}

const paths = () => useOwn.getState().watched.map((w) => w.path);
async function rewatch() {
  const all = paths();
  const still = await invoke<string[]>("folders_watch", { paths: all }).catch(() => all);
  for (const path of all) note(path, { still: still.includes(path) });
}

export async function addFolder() {
  for (const path of await pick(true)) {
    const { watched } = useOwn.getState();
    if (watched.some((w) => w.path === path)) {
      toast(`${lastOf(path)} is watched already`);
      continue;
    }
    change((all) => ({ watched: [...all.watched, { path, lists: false }] }));
    void lookInto(path);
  }
  await rewatch();
}
export function changeFolder(path: string, more: Partial<Watched>) {
  change(({ watched }) => ({
    watched: watched.map((w) => (w.path === path ? { ...w, ...more } : w)),
  }));
  const folder = useOwn.getState().watched.find((w) => w.path === path);
  if (!more.lists || !folder) return;
  const own = useOwn.getState();
  const here = new Set(own.files.filter((f) => inside(f, path)).map((f) => f.id));
  intoLists({ ...folder, skip: [] }, own.songs.filter((s) => here.has(s.id)).reverse());
}
export function dropFolder(path: string): () => void {
  const before = useOwn.getState().watched;
  change(({ watched }) => ({ watched: watched.filter((w) => w.path !== path) }));
  void rewatch();
  return () => {
    change(() => ({ watched: before }));
    void rewatch();
  };
}

export function watchFolders() {
  if (demoMode || !inApp) return () => {};
  const stop = listen<string>("folder", (e) => void lookInto(e.payload));
  const begin = () => {
    void rewatch();
    for (const path of paths()) void lookInto(path);
  };
  let begun = useOwn.getState().read;
  if (begun) begin();
  const wait = useOwn.subscribe((s) => {
    if (begun || !s.read) return;
    begun = true;
    begin();
  });
  const timer = setInterval(() => {
    const all = useFolders.getState();
    for (const path of paths()) if (all[path]?.still || all[path]?.missing) void lookInto(path);
  }, 600_000);
  return () => {
    clearInterval(timer);
    wait();
    stop.then((off) => off());
  };
}

let measuring = false;
export async function measure() {
  if (measuring || demoMode) return;
  measuring = true;
  try {
    for (;;) {
      const file = useOwn.getState().files.find((f) => f.gain === undefined && !f.missing);
      if (!file || !useUi.getState().level) return;
      const gain = await invoke<number | null>("own_loudness", { path: file.path }).catch(
        () => null,
      );
      change(({ files }) => ({
        files: files.map((f) => (f.id === file.id ? { ...f, gain: gain ?? 0 } : f)),
      }));
      await new Promise((r) => setTimeout(r, 400));
    }
  } finally {
    measuring = false;
  }
}
