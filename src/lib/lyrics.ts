import { create } from "zustand";
import { catalog } from "./catalog";
import { useLoad } from "./hooks";
import { onPosition, position } from "./player";
import type { Lyrics, Song, Word } from "./types";

export interface Verse {
  at: number;
  end: number;
  text: string;
  words: Word[];
  exact: boolean;
  gap?: boolean;
}

const PAUSE = 5;

function guess(text: string, at: number, end: number): Word[] {
  const parts = text.split(/\s+/).filter(Boolean);
  const total = parts.reduce((n, w) => n + w.length + 2, 0);
  let past = 0;
  return parts.map((word, i) => {
    const start = at + ((end - at) * past) / total;
    past += word.length + 2;
    return { at: start, text: i < parts.length - 1 ? `${word} ` : word };
  });
}

function spaced(words: Word[], text: string): Word[] {
  let from = 0;
  return words.map((word) => {
    const bare = word.text.trim();
    const at = text.indexOf(bare, from);
    if (at < 0) return word;
    from = at + bare.length;
    return { at: word.at, text: /\s/.test(text[from] ?? "") ? `${bare} ` : bare };
  });
}

export function verses(lyrics: Lyrics, seconds: number): Verse[] {
  const sung = lyrics.lines.filter((l) => l.text.trim());
  const out: Verse[] = [];
  let last = 0;
  sung.forEach((line, i) => {
    const next = sung[i + 1]?.at ?? Math.max(seconds, line.at + 4);
    const likely = line.at + 0.9 + line.text.length * 0.12;
    const lastWord = line.words?.at(-1);
    const end = Math.max(
      line.at + 0.3,
      Math.min(next, line.end ?? (lastWord ? lastWord.at + 1.2 : likely)),
    );
    if (line.at - last >= PAUSE)
      out.push({ at: last, end: line.at, text: "", words: [], exact: true, gap: true });
    const exact = (line.words?.length ?? 0) > 1;
    out.push({
      at: line.at,
      end,
      text: line.text,
      words: exact ? spaced(line.words!, line.text) : guess(line.text, line.at, end),
      exact,
    });
    last = end;
  });
  if (seconds - last >= PAUSE && out.length)
    out.push({ at: last, end: seconds, text: "", words: [], exact: true, gap: true });
  return out;
}

export const verseAt = (all: Verse[], seconds: number) =>
  all.findLastIndex((v) => v.at <= seconds + 0.02);

const EMPTY: Verse[] = [];

export function useLyrics(song: Song | undefined) {
  return useLoad(
    `lyrics ${song?.id}`,
    () => (song ? catalog.lyrics(song) : Promise.resolve(null)),
    false,
  );
}

const made = new WeakMap<Lyrics, Verse[]>();
export function versesOf(lyrics: Lyrics | null, song: Song | undefined): Verse[] {
  if (!lyrics || lyrics.timing === "none" || !song) return EMPTY;
  const known = made.get(lyrics);
  if (known) return known;
  const all = verses(lyrics, song.seconds);
  made.set(lyrics, all);
  return all;
}

export const useOffsets = create<Record<string, number>>(() => {
  try {
    return JSON.parse(localStorage.getItem("offsets") ?? "{}");
  } catch {
    return {};
  }
});
export function setOffset(song: string, seconds: number) {
  const { [song]: _, ...rest } = useOffsets.getState();
  const value = Math.round(seconds * 10) / 10;
  useOffsets.setState(value ? { ...rest, [song]: value } : rest, true);
  localStorage.setItem("offsets", JSON.stringify(useOffsets.getState()));
}

export const sungAt = (song: string | undefined) =>
  position() + (song ? (useOffsets.getState()[song] ?? 0) : 0);

export function onVerse(all: Verse[], song: string | undefined, tell: (at: number) => void) {
  const offset = () => (song ? (useOffsets.getState()[song] ?? 0) : 0);
  const say = (seconds: number) => tell(verseAt(all, seconds + offset()));
  const next = (seconds: number) =>
    (all.find((v) => v.at > seconds + offset() + 0.02)?.at ?? Number.POSITIVE_INFINITY) - offset();
  const stop = onPosition(say, next);
  const other = useOffsets.subscribe(() => say(position()));
  return () => {
    stop();
    other();
  };
}
