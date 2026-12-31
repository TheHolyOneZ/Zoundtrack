import type { OwnFile } from "./own";

export interface Rule {
  id: string;
  on: boolean;
  by: By;
  how: How;
  what: string;
  list?: string;
  tag?: string;
  like?: boolean;
}
export type By = "folder" | "title" | "artist" | "album" | "genre" | "kind" | "year" | "minutes";
export type How = "has" | "is" | "not" | "over" | "under";

export const BYS: Record<By, string> = {
  folder: "Folder",
  title: "Title",
  artist: "Artist",
  album: "Album",
  genre: "Genre",
  kind: "Kind of file",
  year: "Year",
  minutes: "Length in minutes",
};
export const HOWS: Record<How, string> = {
  has: "contains",
  is: "is",
  not: "does not contain",
  over: "is more than",
  under: "is less than",
};
export const isNumber = (by: By) => by === "year" || by === "minutes";
export const howsFor = (by: By): How[] =>
  isNumber(by) ? ["is", "over", "under"] : ["has", "is", "not"];

const plain = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
export const folderOf = (path: string) => path.replace(/[\\/][^\\/]*$/, "");
export const lastOf = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

export function fits(rule: Rule, file: OwnFile): boolean {
  const what = plain(rule.what);
  if (!what) return false;
  if (isNumber(rule.by)) {
    const wanted = Number.parseFloat(what.replace(",", "."));
    const has = rule.by === "year" ? file.year : file.seconds / 60;
    if (!Number.isFinite(wanted) || !has) return false;
    if (rule.how === "over") return has > wanted;
    if (rule.how === "under") return has < wanted;
    return rule.by === "year" ? has === wanted : Math.round(has) === wanted;
  }
  const texts = {
    folder: [folderOf(file.path)],
    title: [file.title],
    artist: file.artists.length ? file.artists : [""],
    album: [file.album],
    genre: (file.genre ?? "").split(/[;,/]/),
    kind: [file.kind ?? lastOf(file.path).split(".").pop() ?? ""],
  }[rule.by as Exclude<By, "year" | "minutes">].map(plain);
  const words = what
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);
  const has = (w: string) => texts.some((t) => t.includes(w));
  if (rule.how === "not") return !words.some(has);
  if (rule.how === "has") return words.some(has);
  if (rule.by === "folder") return words.some((w) => texts.some((t) => t === w || lastOf(t) === w));
  return words.some((w) => texts.includes(w));
}

export interface Done {
  lists: Map<string, string[]>;
  tags: Map<string, string[]>;
  likes: string[];
}
export function sortOut(rules: Rule[], files: OwnFile[]): Done {
  const done: Done = { lists: new Map(), tags: new Map(), likes: [] };
  const put = (map: Map<string, string[]>, key: string, id: string) =>
    map.set(key, [...(map.get(key) ?? []), id]);
  for (const file of files)
    for (const rule of rules) {
      if (!rule.on || !fits(rule, file)) continue;
      if (rule.list) put(done.lists, rule.list, file.id);
      if (rule.tag) put(done.tags, rule.tag, file.id);
      if (rule.like && !done.likes.includes(file.id)) done.likes.push(file.id);
    }
  return done;
}

export function listFolder(root: string, path: string): string | null {
  let folder = folderOf(path);
  if (/^(cd|dis[ck]|vol(ume)?\.?)\s*\d+$/i.test(lastOf(folder)) && folder.length > root.length)
    folder = folderOf(folder);
  return folder.length > root.length && folder.startsWith(root) ? folder : null;
}

export function moved(
  gone: OwnFile[],
  found: Omit<OwnFile, "addedAt">[],
): { from: OwnFile; to: Omit<OwnFile, "addedAt"> }[] {
  const left = [...found];
  return gone.flatMap((from) => {
    const at = left.findIndex(
      (f) => !!f.size && f.size === from.size && Math.abs(f.seconds - from.seconds) < 0.05,
    );
    return at < 0 ? [] : [{ from, to: left.splice(at, 1)[0] }];
  });
}
