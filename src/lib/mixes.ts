import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Play } from "./history";
import { cleanTag, useOwn } from "./own";
import type { Song } from "./types";

export type Rule =
  | { by: "artist"; has: string }
  | { by: "year"; from: number; to: number }
  | { by: "length"; from: number; to: number }
  | { by: "liked" | "likedBefore"; days: number }
  | { by: "heard"; times: number; days: number }
  | { by: "unheard"; days: number }
  | { by: "tag"; has: string };
export type Order = "mixed" | "newest" | "oldest" | "most";

export interface Mix {
  id: string;
  title: string;
  rules: Rule[];
  order: Order;
  most: number;
}

const DAY = 86_400_000;
const NO_END = 9999;

export const ORDERS: Record<Order, string> = {
  mixed: "New order every day",
  newest: "Newest likes first",
  oldest: "Oldest likes first",
  most: "Most played first",
};

function lot(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function counts(plays: Play[], since: number) {
  const out = new Map<string, number>();
  for (let i = plays.length - 1; i >= 0 && plays[i].at >= since; i--)
    out.set(plays[i].song.id, (out.get(plays[i].song.id) ?? 0) + 1);
  return out;
}

type Since = (days: number) => Map<string, number>;

function test(rule: Rule, since: Since, now: number): (s: Song) => boolean {
  switch (rule.by) {
    case "artist": {
      const word = rule.has.trim().toLowerCase();
      return (s) => !word || s.artists.some((a) => a.name.toLowerCase().includes(word));
    }
    case "year":
      return (s) => s.album.year >= rule.from && s.album.year <= rule.to;
    case "length":
      return (s) => s.seconds >= rule.from * 60 && s.seconds <= rule.to * 60;
    case "liked":
      return (s) => (s.addedAt ?? 0) >= now - rule.days * DAY;
    case "likedBefore":
      return (s) => (s.addedAt ?? now) < now - rule.days * DAY;
    case "heard":
      return (s) => (since(rule.days).get(s.id) ?? 0) >= rule.times;
    case "unheard":
      return (s) => !since(rule.days).has(s.id);
    case "tag": {
      const { tags } = useOwn.getState();
      const word = cleanTag(rule.has);
      return (s) => !word || !!tags[s.id]?.includes(word);
    }
  }
}

export function fill(mix: Mix, liked: Song[], plays: Play[], now: number): Song[] {
  const known = new Map<number, Map<string, number>>();
  const since: Since = (days) => {
    const at = now - days * DAY;
    const all = known.get(days) ?? counts(plays, at);
    known.set(days, all);
    return all;
  };
  const tests = mix.rules.map((rule) => test(rule, since, now));
  const { songs } = useOwn.getState();
  const there = new Set(liked.map((s) => s.id));
  const all = mix.rules.some((r) => r.by === "tag")
    ? [...liked, ...songs.filter((s) => !there.has(s.id))]
    : liked;
  const fits = all.filter((s) => tests.every((fits) => fits(s)));
  if (mix.order === "mixed") {
    const d = new Date(now);
    const day = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()} ${mix.id}`;
    const place = new Map(fits.map((s) => [s.id, lot(`${day} ${s.id}`)]));
    fits.sort((a, b) => place.get(a.id)! - place.get(b.id)!);
  } else if (mix.order === "most") {
    const many = since(mix.rules.find((r) => r.by === "heard")?.days ?? NO_END);
    fits.sort((a, b) => (many.get(b.id) ?? 0) - (many.get(a.id) ?? 0));
  } else {
    const way = mix.order === "newest" ? -1 : 1;
    fits.sort((a, b) => way * ((a.addedAt ?? 0) - (b.addedAt ?? 0)));
  }
  return fits.slice(0, mix.most);
}

export function span(days: number) {
  const say = (n: number, one: string) => (n === 1 ? `a ${one}` : `${n} ${one}s`);
  if (days % 365 === 0) return say(days / 365, "year");
  if (days % 30 === 0) return say(days / 30, "month");
  if (days % 7 === 0) return say(days / 7, "week");
  return say(days, "day");
}

function say(rule: Rule): string {
  switch (rule.by) {
    case "artist":
      return rule.has.trim() ? `by ${rule.has.trim()}` : "";
    case "year":
      if (rule.from === rule.to) return `from ${rule.from}`;
      if (rule.to >= NO_END) return `from ${rule.from} on`;
      return rule.from <= 0 ? `until ${rule.to}` : `from ${rule.from} to ${rule.to}`;
    case "length":
      if (rule.to >= NO_END) return `longer than ${rule.from} min`;
      return rule.from <= 0
        ? `shorter than ${rule.to} min`
        : `between ${rule.from} and ${rule.to} min`;
    case "liked":
      return `liked in the last ${span(rule.days).replace(/^a /, "")}`;
    case "likedBefore":
      return `liked more than ${span(rule.days)} ago`;
    case "heard":
      return `played ${rule.times} times or more in the last ${span(rule.days).replace(/^a /, "")}`;
    case "unheard":
      return `not played for ${span(rule.days)}`;
    case "tag":
      return cleanTag(rule.has) ? `tagged ${cleanTag(rule.has)}` : "";
  }
}

export function explain({ rules }: Mix): string {
  const parts = rules.map(say);
  const text = parts.filter(Boolean).join(", ");
  return text ? `Songs ${text}` : "All your liked songs";
}

const READY: Mix[] = [
  {
    id: "forgotten",
    title: "Not heard in a while",
    rules: [
      { by: "likedBefore", days: 365 },
      { by: "unheard", days: 90 },
    ],
    order: "mixed",
    most: 50,
  },
  {
    id: "new",
    title: "Just liked",
    rules: [{ by: "liked", days: 30 }],
    order: "newest",
    most: 100,
  },
  {
    id: "repeat",
    title: "On repeat",
    rules: [{ by: "heard", times: 3, days: 30 }],
    order: "most",
    most: 50,
  },
  {
    id: "short",
    title: "Quick ones",
    rules: [{ by: "length", from: 0, to: 2.5 }],
    order: "mixed",
    most: 50,
  },
  {
    id: "long",
    title: "Take your time",
    rules: [{ by: "length", from: 6, to: NO_END }],
    order: "mixed",
    most: 50,
  },
];

const decade = (from: number): Mix => ({
  id: `from-${from}`,
  title: from < 2000 ? `The ${from % 100}s` : `The ${from}s`,
  rules: [{ by: "year", from, to: from + 9 }],
  order: "mixed",
  most: 50,
});

export function decades(liked: Song[]): Mix[] {
  const many = new Map<number, number>();
  for (const { album } of liked) {
    const from = Math.floor(album.year / 10) * 10;
    if (from >= 1900) many.set(from, (many.get(from) ?? 0) + 1);
  }
  return [...many]
    .filter(([, n]) => n >= 12)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([from]) => decade(from));
}

export const useMixes = create<{ own: Mix[] }>()(
  persist(() => ({ own: [] as Mix[] }), { name: "mixes" }),
);

export const isOwn = (id: string) => id.startsWith("own-");
export const allMixes = (own: Mix[], liked: Song[]) => [...own, ...READY, ...decades(liked)];
export function mixOf(id: string, own: Mix[]): Mix | undefined {
  const from = /^from-(\d{4})$/.exec(id);
  return from ? decade(Number(from[1])) : [...own, ...READY].find((m) => m.id === id);
}

export function saveMix(mix: Mix): Mix {
  const kept = isOwn(mix.id) ? mix : { ...mix, id: `own-${Date.now().toString(36)}` };
  useMixes.setState(({ own }) => ({
    own: own.some((m) => m.id === kept.id)
      ? own.map((m) => (m.id === kept.id ? kept : m))
      : [kept, ...own],
  }));
  return kept;
}
export const deleteMix = (id: string) =>
  useMixes.setState(({ own }) => ({ own: own.filter((m) => m.id !== id) }));
export { NO_END };
