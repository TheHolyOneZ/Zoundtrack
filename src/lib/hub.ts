import { invoke } from "@tauri-apps/api/core";
import { type Extension, settle, useExtensions } from "@/ext/host";
import { dress, isLink, openLink } from "./bring";
import { decode, encode, hasCode, type Kind } from "./code";
import { count } from "./format";
import { readHistory, useHistory } from "./history";
import { fromRaw, type Raw } from "./match";
import { go } from "./nav";
import {
  type All,
  addFiles,
  change,
  isFile,
  type OwnList,
  readOwn,
  type Scanned,
  scan,
  songsOf,
  useOwn,
} from "./own";
import { readThemes, takeTheme, useThemes } from "./own-themes";
import {
  idea,
  idsIn,
  type Named,
  readCsv,
  readLibrary,
  readM3u,
  readSpotify,
  readText,
  toCsv,
  toM3u,
  toText,
} from "./parse";
import { linkOf } from "./sources";
import type { OwnTheme } from "./theme";
import type { Song } from "./types";
import { toast, useUi } from "./ui";
import { wear } from "./wear";

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Packed {
  zoundtrack: 1;
  kind: "playlist";
  title: string;
  about?: string;
  cover?: string;
  songs: {
    id: string;
    t: string;
    a: string[];
    al?: string;
    y?: number;
    s: number;
    c?: string;
    i?: string;
  }[];
}
const onWeb = (cover: string | null | undefined) =>
  cover?.startsWith("https://") ? cover : undefined;

function pack(
  list: { title: string; about?: string; cover?: string | null },
  songs: Song[],
): Packed {
  return {
    zoundtrack: 1,
    kind: "playlist",
    title: list.title,
    about: list.about || undefined,
    cover: onWeb(list.cover),
    songs: songs.map((s) => ({
      id: isFile(s) ? "" : s.id,
      t: s.title,
      a: s.artists.map((a) => a.name),
      al: s.album.title || undefined,
      y: s.album.year || undefined,
      s: Math.round(s.seconds * 10) / 10,
      c: onWeb(s.album.cover),
      i: s.isrc,
    })),
  };
}
const text = (v: unknown, most = 300) => (typeof v === "string" ? v.slice(0, most) : "");
const ADDRESS = /^(spotify:track:\w{10,30}|yt:[\w-]{6,20}|sc:\d{1,15}|idea:[\w:-]{1,60})$/;
export function unpack(
  raw: unknown,
): { list: Pick<OwnList, "title" | "about" | "cover">; songs: Song[] } | null {
  const r = raw as Partial<Packed> | null;
  if (r?.kind !== "playlist" || !Array.isArray(r.songs)) return null;
  const songs = r.songs.slice(0, 20_000).flatMap((s): Song[] => {
    if (!s || !text(s.t)) return [];
    const artists = Array.isArray(s.a) ? s.a.map((a) => text(a)).filter(Boolean) : [];
    const song = idea(text(s.t), artists, {
      album: text(s.al),
      year: Number(s.y) || 0,
      seconds: Math.min(1e5, Math.max(0, Number(s.s) || 0)),
      isrc: text(s.i, 12) || undefined,
      id: ADDRESS.test(text(s.id)) ? text(s.id) : undefined,
    });
    const cover = onWeb(text(s.c, 600));
    return [{ ...song, album: { ...song.album, cover: cover ?? null } }];
  });
  const list = { title: text(r.title, 100) || "Playlist", about: text(r.about) || undefined };
  return { list: { ...list, cover: onWeb(text(r.cover, 600)) }, songs };
}

const show = (from: string, named: Named, more: { about?: string; cover?: string | null } = {}) =>
  useUi.setState({
    hub: null,
    opened: {
      kind: "list",
      from,
      title: named.title,
      about: more.about ?? "",
      cover: more.cover ?? null,
      songs: named.songs,
      cut: false,
    },
  });
function showAll(from: string, lists: Named[]) {
  if (!lists.length) return toast("There are no songs in this file");
  if (lists.length === 1) return show(from, lists[0]);
  useUi.setState({ hub: null, several: { from, lists } });
}

async function openM3u(file: string, content: string) {
  const named = readM3u(content, file);
  if (named.paths?.length) {
    const { found } = await scan(named.paths, () => {}).catch(
      (): Pick<Scanned, "found"> => ({
        found: [],
      }),
    );
    if (found.length) {
      const { songs } = addFiles(found);
      const title = (s: Song) => `${s.title}`.toLowerCase();
      const have = new Set(songs.map(title));
      named.songs = [...songs, ...named.songs.filter((s) => !have.has(title(s)))];
    }
  }
  showAll("a playlist file", [named]);
}

async function bringVideos(files: Record<string, string>) {
  const lists = Object.entries(files).map(([name, text]) => ({
    title: name.replace(/-videos?$/i, ""),
    ids: idsIn(text),
  }));
  const ids = [...new Set(lists.flatMap((l) => l.ids))];
  const away = toast(`Asking YouTube for the names of ${count(ids.length, "song")}`);
  try {
    const found = new Map(
      (await invoke<Raw[]>("find_videos", { ids })).map((r) => [r.id, fromRaw(r)]),
    );
    showAll(
      "YouTube",
      lists
        .map(({ title, ids }) => ({
          title,
          songs: ids.flatMap((id) => found.get(`yt:${id}`) ?? []),
        }))
        .filter((l) => l.songs.length),
    );
  } catch {
    throw new Error("YouTube does not answer. Check your connection and drop the file again.");
  } finally {
    away();
  }
}

async function bringTheme(raw: unknown) {
  const theme = await takeTheme(raw);
  if (!theme) return;
  useUi.setState({ hub: null });
  wear({ theme: theme.base, own: theme }, document.documentElement);
  toast(`You are wearing ${theme.name} now`);
}

async function bringValue(raw: unknown): Promise<boolean> {
  const what = raw as { kind?: string; zoundtrack?: number } | null;
  if (what?.zoundtrack !== 1) return false;
  if (what.kind === "theme") await bringTheme(raw);
  else if (what.kind === "playlist") {
    const got = unpack(raw);
    if (!got) return false;
    show("somebody else", { title: got.list.title, songs: got.songs }, got.list);
  } else if (what.kind === "backup") askBackup(raw as Backup);
  else return false;
  return true;
}

export async function bringText(raw: string, search = false): Promise<boolean> {
  const words = raw.trim();
  if (!words) return false;
  if (isLink(words)) {
    useUi.setState({ hub: null });
    await openLink(words);
    return true;
  }
  if (hasCode(words.replace(/\s+/g, ""))) {
    const got = await decode(words);
    if (!got) {
      toast("This code is not complete. Copy all of it, from zt1 to the end.");
      return true;
    }
    if (got.kind === "extension") {
      useUi.setState({ hub: null });
      await invoke<string>("extension_unpack", { data: String(got.what) }).then(settle, (e) =>
        toast(why(e)),
      );
      return true;
    }
    return bringValue(got.what);
  }
  if (words.startsWith("{")) {
    try {
      if (await bringValue(JSON.parse(words))) return true;
    } catch {}
  }
  const lists = words.includes("\n") ? readCsv(words, "Pasted songs") : [];
  if (lists.some((l) => l.songs.length)) {
    showAll("a pasted table", lists);
    return true;
  }
  const list = readText(words);
  if (list) {
    show("a pasted text", list);
    return true;
  }
  if (!search || words.length > 120 || words.includes("\n")) return false;
  useUi.setState({ hub: null, search: true, into: null, asked: words });
  return true;
}

export const ADDONS = /\.(ztheme|zext|zlist|zbackup|json|m3u8?|csv|tsv|txt|xml|zip)$/i;
export async function bringFile(path?: string) {
  try {
    const got = await invoke<{ path: string; kind: string; text: string } | null>("share_open", {
      path,
    });
    if (!got) return;
    const name =
      got.path
        .split(/[\\/]/)
        .pop()
        ?.replace(/\.\w+$/, "") ?? "Playlist";
    if (got.kind === "zext") {
      useUi.setState({ hub: null });
      return void (await invoke<string>("extension_add", { path: got.path }).then(settle));
    }
    if (got.kind === "spotify") return showAll("Spotify", readSpotify(JSON.parse(got.text)));
    if (got.kind === "google") return await bringVideos(JSON.parse(got.text));
    if (got.kind === "m3u" || got.kind === "m3u8") return await openM3u(got.path, got.text);
    if (got.kind === "csv" && idsIn(got.text).length)
      return await bringVideos({ [name]: got.text });
    if (got.kind === "csv" || got.kind === "tsv")
      return showAll("a table", readCsv(got.text, name));
    if (got.kind === "xml") {
      const xml = new DOMParser().parseFromString(got.text, "application/xml");
      return showAll("the Music app", readLibrary(xml));
    }
    if (got.kind === "txt") {
      if (await bringText(got.text)) return;
      throw new Error("There are no songs in this text. Each line should be “Artist - Title”.");
    }
    if (!(await bringValue(JSON.parse(got.text))))
      throw new Error("This file is not from Zoundtrack.");
  } catch (e) {
    toast(e instanceof SyntaxError ? "This file has a mistake in it and cannot be read." : why(e));
  }
}

const copy = (what: string, said: string) =>
  navigator.clipboard.writeText(what).then(
    () => toast(said),
    () => toast("Copying did not work"),
  );
const save = (name: string, label: string, what: string) =>
  invoke<boolean>("share_save", { name, label, text: what }).then(
    (saved) => saved && toast(`${name} is saved`),
    (e) => toast(why(e)),
  );
const FITS = 60_000;
async function copyCode(kind: Kind, what: unknown, name: string) {
  const code = await encode(kind, what);
  if (code.length > FITS)
    toast(
      `The code of ${name} is ${count(Math.round(code.length / 1000), "thousand letter", "thousand letters")} long. A file is better for this one.`,
    );
  await copy(
    code,
    `The code of ${name} is copied. Whoever gets it pastes it anywhere in Zoundtrack.`,
  );
}

export type ListWay = "zlist" | "code" | "m3u8" | "csv" | "txt" | "copy";
export async function giveList(
  list: { title: string; about?: string; cover?: string | null },
  songs: Song[],
  way: ListWay,
) {
  const paths = new Map(useOwn.getState().files.map((f) => [f.id, f.path]));
  if (way === "code") return copyCode("playlist", pack(list, songs), list.title);
  if (way === "copy") return copy(toText(songs), `${count(songs.length, "song")} copied as text`);
  const made = {
    zlist: () => JSON.stringify(pack(list, songs), null, 1),
    m3u8: () => toM3u(list.title, songs, (s) => paths.get(s.id) ?? linkOf(s)),
    csv: () => toCsv(songs, linkOf),
    txt: () => toText(songs),
  }[way]();
  const label = { zlist: "Zoundtrack playlist", m3u8: "Playlist", csv: "Table", txt: "Text" }[way];
  await save(`${list.title}.${way}`, label, made);
}
export const giveOwn = (id: string, way: ListWay) => {
  const { lists, songs } = useOwn.getState();
  const list = lists.find((l) => l.id === id);
  if (list) void giveList(list, songsOf(list, songs), way);
};

export function giveTheme(theme: OwnTheme, way: "file" | "code") {
  const whole = theme;
  if (way === "file")
    return save(`${theme.name}.ztheme`, "Zoundtrack theme", JSON.stringify(whole, null, 2));
  const { picture, ...small } = whole;
  if (picture)
    toast("The picture of a theme is too large for a code. Give away the file if it matters.");
  return copyCode("theme", small, theme.name);
}
export async function giveExtension(e: Extension, way: "file" | "code") {
  try {
    if (way === "file")
      return void ((await invoke("extension_share", { id: e.id })) && toast(`${e.name} is saved`));
    await copyCode("extension", await invoke<string>("extension_pack", { id: e.id }), e.name);
  } catch (error) {
    toast(why(error));
  }
}

interface Backup {
  zoundtrack: 1;
  kind: "backup";
  made: number;
  own: All;
  themes: OwnTheme[];
  extensions: { id: string; data: string }[];
  settings: Record<string, unknown>;
  plays: { at: number; song: Song }[];
}
export async function giveBackup() {
  const { read: _, songs: __, ...own } = useOwn.getState();
  const extensions = [];
  for (const { id } of useExtensions.getState().all)
    extensions.push({ id, data: await invoke<string>("extension_pack", { id }) });
  const backup: Backup = {
    zoundtrack: 1,
    kind: "backup",
    made: Date.now(),
    own,
    themes: useThemes.getState().all,
    extensions,
    settings: JSON.parse(localStorage.getItem("zoundtrack") ?? "{}").state ?? {},
    plays: useHistory.getState().plays,
  };
  const day = new Date().toISOString().slice(0, 10);
  await save(`Zoundtrack ${day}.zbackup`, "Zoundtrack backup", JSON.stringify(backup));
}

function askBackup(b: Backup) {
  const parts = [
    b.own?.lists?.length && count(b.own.lists.length, "playlist"),
    b.own?.files?.length && count(b.own.files.length, "file"),
    b.themes?.length && count(b.themes.length, "theme"),
    b.extensions?.length && count(b.extensions.length, "extension"),
    b.plays?.length && `${count(b.plays.length, "song")} you listened to`,
  ].filter(Boolean);
  const from = new Date(b.made || Date.now()).toLocaleDateString("en", { dateStyle: "long" });
  useUi.setState({
    hub: null,
    prompt: {
      title: `Backup from ${from}`,
      about: `It has ${parts.join(", ") || "only your settings"}. Adding keeps everything that is here now. Replacing takes your playlists, tags and settings away first.`,
      yes: "Add to what is here",
      run: () => void restore(b, false),
      other: { text: "Replace", run: () => void restore(b, true) },
    },
  });
}

async function restore(b: Backup, replace: boolean) {
  try {
    const own = { ...b.own };
    if (replace) change(() => own);
    else
      change((now) => {
        const lists = new Set(now.lists.map((l) => l.id));
        const files = new Set(now.files.map((f) => f.id));
        const rules = new Set(now.rules.map((r) => r.id));
        const paths = new Set(now.watched.map((w) => w.path));
        return {
          lists: [...now.lists, ...(own.lists ?? []).filter((l) => !lists.has(l.id))],
          files: [...now.files, ...(own.files ?? []).filter((f) => !files.has(f.id))],
          rules: [...now.rules, ...(own.rules ?? []).filter((r) => !rules.has(r.id))],
          watched: [...now.watched, ...(own.watched ?? []).filter((w) => !paths.has(w.path))],
          people: [
            ...now.people,
            ...(own.people ?? []).filter((p) => !now.people.some((x) => x.place === p.place)),
          ],
          pins: [...new Set([...now.pins, ...(own.pins ?? [])])],
          tags: { ...own.tags, ...now.tags },
          liked: { ...own.liked, ...now.liked },
          folders: { ...own.folders, ...now.folders },
          matches: { ...own.matches, ...now.matches },
          known: { ...own.known, ...now.known },
        };
      });
    for (const theme of b.themes ?? []) await takeTheme(theme, true);
    for (const e of b.extensions ?? [])
      if (!useExtensions.getState().all.some((x) => x.id === e.id))
        await invoke("extension_unpack", { data: e.data }).catch(() => {});
    if (replace) {
      const { accepted: _, welcome: __, ...settings } = b.settings ?? {};
      useUi.setState(settings);
    }
    if (b.plays?.length) await invoke("history_merge", { plays: b.plays });
    await readThemes();
    readHistory();
    await settle(null);
    await new Promise((r) => setTimeout(r, 700));
    await readOwn();
    toast("Your backup is back. New extensions still have to be allowed.");
  } catch (e) {
    toast(why(e));
  }
}

export function keepSeveral(lists: Named[], make: (title: string, songs: Song[]) => string) {
  for (const l of [...lists].reverse()) make(l.title, l.songs);
  void dress();
  go({ at: "library", id: "playlists" });
  toast(
    `${count(lists.length, "playlist")} with ${count(
      lists.reduce((n, l) => n + l.songs.length, 0),
      "song",
    )} are here now`,
  );
}

export function watchPaste() {
  const paste = (e: ClipboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (el?.matches?.("input, textarea, [contenteditable]")) return;
    const what = e.clipboardData?.getData("text/plain") ?? "";
    if (!what.trim()) return;
    e.preventDefault();
    bringText(what, true).then((done) => {
      if (!done) toast("Zoundtrack does not know what to do with this text");
    });
  };
  window.addEventListener("paste", paste);
  return () => window.removeEventListener("paste", paste);
}
