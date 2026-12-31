import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { dress, type Opened } from "./bring";
import { demoMode } from "./flags";
import { fromRaw, type Raw, type WebPlace } from "./match";
import {
  change,
  changeList,
  type Follows,
  type Linked,
  makeList,
  type OwnList,
  useOwn,
} from "./own";
import type { Song } from "./types";

export interface Person {
  place: WebPlace;
  id: string;
  name: string;
  handle: string;
  cover: string | null;
  likes: number | null;
  lists: number | null;
}
export interface Theirs {
  link: string;
  title: string;
  cover: string | null;
  count: number;
  mark: string;
  saved: boolean;
}
export interface Loved {
  at: string;
  song: Raw;
}

export const findPeople = (place: WebPlace, text: string) =>
  invoke<Person[]>("people_find", { place, text });
export const listsOf = ({ place, id }: Pick<Person, "place" | "id">) =>
  invoke<Theirs[]>("people_lists", { place, id });

function put(into: Song[], song: Song, order: Song[]) {
  const at = new Map(into.map((s, i) => [s.id, i]));
  for (let i = order.findIndex((s) => s.id === song.id) - 1; i >= 0; i--) {
    const found = at.get(order[i].id);
    if (found !== undefined) return into.splice(found + 1, 0, song);
  }
  return into.splice(0, 0, song);
}

export function merge(now: Song[], seen: string[], fresh: Song[]): Song[] {
  const theirs = [...new Map(fresh.map((s) => [s.id, s])).values()];
  const there = new Set(theirs.map((s) => s.id));
  const before = new Set(seen);
  const here = new Map(now.map((s) => [s.id, s]));
  const stay = now.filter((s) => there.has(s.id) || !before.has(s.id));
  const wanted = theirs.filter((s) => here.has(s.id) || !before.has(s.id));
  const order = now.flatMap((s) => (before.has(s.id) ? s.id : []));
  const untouched = order.join() === seen.filter((id) => here.has(id)).join();
  if (untouched) {
    const all = wanted.map((s) => here.get(s.id) ?? s);
    for (const s of stay) if (!there.has(s.id)) put(all, s, now);
    return all;
  }
  const all = [...stay];
  for (const s of wanted) if (!here.has(s.id)) put(all, s, theirs);
  return all;
}

const stamp = (songs: Song[]) => {
  const now = Date.now();
  return songs.map((s) => (s.addedAt ? s : { ...s, addedAt: now }));
};

async function lookAt(id: string, mark: string): Promise<number> {
  const list = useOwn.getState().lists.find((l) => l.id === id);
  if (!list?.follows) return 0;
  const { link } = list.follows;
  let raw: Omit<Opened, "songs"> & { songs: Raw[] };
  try {
    raw = await invoke("find_link", { link });
  } catch (why) {
    if (why === "missing")
      changeList(id, ({ follows }) => ({
        follows: follows && { ...follows, gone: true, at: Date.now() },
      }));
    if (why === "missing") return 0;
    throw why;
  }
  const theirs = raw.songs.map(fromRaw);
  let many = 0;
  changeList(id, (l) => {
    if (!l.follows) return {};
    const { seen, title } = l.follows;
    const ids = theirs.map((s) => s.id);
    const still = raw.cut ? [...new Set([...seen, ...ids])] : ids;
    const all = raw.cut
      ? [...theirs, ...l.songs.filter((s) => seen.includes(s.id) && !ids.includes(s.id))]
      : theirs;
    const songs = stamp(merge(l.songs, seen, all));
    const had = new Set(l.songs.map((s) => s.id));
    many = songs.filter((s) => !had.has(s.id)).length;
    return {
      songs,
      title: l.title === title && raw.title ? raw.title : l.title,
      follows: { link, seen: still, title: raw.title || title, mark, at: Date.now() },
    };
  });
  return many;
}

export const follows = (link: string, title: string, songs: Song[], mark = ""): Follows => ({
  link,
  title,
  mark,
  seen: songs.map((s) => s.id),
  at: Date.now(),
});
export const canFollow = (o: Opened) => !!o.link && !o.cut && o.kind === "list";
export function keepOpened(opened: Opened, stay = true): string {
  const { title, songs, link, cover, about } = opened;
  const id = makeList(title, songs);
  changeList(id, (l) => ({
    cover,
    about: about.slice(0, 400) || undefined,
    follows: link && canFollow(opened) && stay ? follows(link, title, l.songs) : undefined,
  }));
  void dress();
  return id;
}
export const unfollow = (id: string) => changeList(id, () => ({ follows: undefined }));

export function mergeLoved(
  { liked, known }: { liked: Record<string, number>; known: Record<string, Song> },
  seen: string[],
  loved: { at: number; song: Song }[],
) {
  const before = new Set(seen);
  const there = new Set(loved.map((l) => l.song.id));
  const all = { ...liked };
  const names = { ...known };
  for (const id of seen) if (!there.has(id)) delete all[id];
  for (const { at, song } of loved) {
    if (before.has(song.id)) continue;
    all[song.id] ??= at;
    names[song.id] ??= song;
  }
  return { liked: all, known: names };
}

export interface Going {
  done: number;
  all: number;
  covers: { title: string; cover: string | null }[];
}
export const useFollow = create<Partial<Record<WebPlace, Going>>>(() => ({}));

const changePerson = (place: WebPlace, make: (p: Linked) => Partial<Linked>) =>
  change(({ people }) => ({
    people: people.map((p) => (p.place === place ? { ...p, ...make(p) } : p)),
  }));
const personAt = (place: WebPlace) => useOwn.getState().people.find((p) => p.place === place);

let count = 0;
const HOUR = 3_600_000;
export async function sync(place: WebPlace) {
  const person = personAt(place);
  if (!person || useFollow.getState()[place]) return;
  const tell = (make: (now: Going) => Partial<Going>) =>
    useFollow.setState((s) => {
      const now = s[place];
      return now ? { [place]: { ...now, ...make(now) } } : s;
    });
  useFollow.setState({ [place]: { done: 0, all: 0, covers: [] } });
  try {
    const { id, parts } = person;
    const [theirs, loved] = await Promise.all([
      parts.lists || parts.saved ? listsOf(person) : [],
      parts.likes && place === "soundcloud"
        ? invoke<Loved[]>("people_loved", { place, id })
        : ([] as Loved[]),
    ]);
    if (parts.likes && place === "soundcloud") {
      const songs = loved.map((l) => ({
        at: Date.parse(l.at) || Date.now(),
        song: fromRaw(l.song),
      }));
      change((all) => mergeLoved(all, personAt(place)?.loved ?? [], songs));
      changePerson(place, () => ({ loved: songs.map((s) => s.song.id) }));
    }
    const wanted = theirs.filter((t) => (t.saved ? parts.saved : parts.lists));
    const { lists } = useOwn.getState();
    const at = new Map(lists.flatMap((l) => (l.follows ? [[l.follows.link, l] as const] : [])));
    const work = wanted.filter((t) => {
      const list = at.get(t.link);
      if (!list) return !person.lists.includes(t.link);
      const { mark, seen, at: last } = list.follows as Follows;
      if (!t.mark) return t.count !== seen.length || Date.now() - last > 24 * HOUR;
      return t.mark !== mark;
    });
    tell(() => ({ all: work.length }));
    const waiting = [...work];
    const one = async () => {
      for (let t = waiting.shift(); t; t = waiting.shift()) {
        const { link, title, mark } = t;
        let { cover } = t;
        const list = at.get(link);
        if (list) await lookAt(list.id, mark).catch(() => 0);
        else cover = (await bringList(place, t).catch(() => null)) ?? cover;
        tell((now) => ({
          done: now.done + 1,
          covers: list ? now.covers : [...now.covers, { title, cover }].slice(-24),
        }));
      }
    };
    await Promise.all([one(), one(), one()]);
    const order = new Map(work.filter((t) => !at.has(t.link)).map((t, i) => [t.link, i]));
    const placeOf = (l: OwnList) => order.get(l.follows?.link ?? "") ?? -1;
    if (order.size)
      change(({ lists }) => ({ lists: lists.toSorted((a, b) => placeOf(a) - placeOf(b)) }));
    changePerson(place, () => ({ at: Date.now() }));
  } finally {
    useFollow.setState({ [place]: undefined });
  }
}

async function bringList(place: WebPlace, t: Theirs): Promise<string | null> {
  const raw = await invoke<Omit<Opened, "songs"> & { songs: Raw[] }>("find_link", { link: t.link });
  const songs = [...new Map(raw.songs.map(fromRaw).map((s) => [s.id, s])).values()];
  const now = Date.now();
  const list: OwnList = {
    id: `list-${now.toString(36)}f${count++}`,
    title: t.title || raw.title,
    songs: stamp(songs),
    made: now,
    about: raw.about.slice(0, 400) || undefined,
    cover: t.cover,
    follows: follows(t.link, t.title || raw.title, songs, t.mark),
  };
  change(({ lists }) => ({ lists: [...lists, list] }));
  changePerson(place, (p) => ({ lists: [...p.lists, t.link] }));
  return t.cover ?? songs.find((s) => s.album.cover)?.album.cover ?? null;
}

export function connect(person: Person, parts: Linked["parts"]) {
  const { place, id, name, handle, cover } = person;
  const old = personAt(place);
  const same = old?.id === id;
  const next: Linked = {
    ...{ place, id, name, handle, cover, parts },
    loved: same ? old.loved : [],
    lists: same ? old.lists : [],
    at: same ? old.at : 0,
  };
  change(({ people }) => ({ people: [...people.filter((p) => p.place !== place), next] }));
  return sync(place);
}
export function disconnect(place: WebPlace): () => void {
  const { people, lists } = useOwn.getState();
  const theirs = new Set(people.find((p) => p.place === place)?.lists);
  const kept = new Map(
    lists.flatMap((l) => (l.follows && theirs.has(l.follows.link) ? [[l.id, l.follows]] : [])),
  );
  change((all) => ({
    people: all.people.filter((p) => p.place !== place),
    lists: all.lists.map((l) => (kept.has(l.id) ? { ...l, follows: undefined } : l)),
  }));
  return () =>
    change((all) => ({
      people: [...all.people, ...people.filter((p) => p.place === place)],
      lists: all.lists.map((l) => (kept.has(l.id) ? { ...l, follows: kept.get(l.id) } : l)),
    }));
}

export const lookNow = (id: string) => lookAt(id, "");

export function followAll() {
  if (demoMode) return;
  const look = async () => {
    const { read, people, lists } = useOwn.getState();
    if (!read) return;
    for (const p of people) if (Date.now() - p.at > HOUR) await sync(p.place).catch(() => {});
    const theirs = new Set(people.flatMap((p) => p.lists));
    for (const { id, follows: f } of lists)
      if (f && !theirs.has(f.link) && Date.now() - f.at > 6 * HOUR)
        await lookAt(id, "").catch(() => 0);
  };
  const first = setTimeout(look, 12_000);
  const again = setInterval(look, HOUR);
  return () => {
    clearTimeout(first);
    clearInterval(again);
  };
}
