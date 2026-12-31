import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { showPart } from "@/components/Guided";
import { catalog, remember, remembered } from "./catalog";
import { FLOAT_SIZE, type FloatLook, highOf } from "./float";
import { useOffsets } from "./lyrics";
import { go } from "./nav";
import { current, position, usePlayer } from "./player";
import type { Lyrics, Song } from "./types";
import { toast, useUi } from "./ui";
import { inApp } from "./window";

export interface Told {
  song: Song | null;
  lyrics: Lyrics | null;
  offset: number;
  playing: boolean;
  at: number;
  sent: number;
  accent: string;
  size: number;
  look: FloatLook;
  high: number;
  through: boolean;
}
export type Said =
  | { say: "ready" | "closed" | "close" | "toggle" | "next" | "previous" | "look" }
  | { say: "through"; on: boolean }
  | { say: "size"; by: number }
  | { say: "moved"; at: [number, number] };

export const accent = () =>
  getComputedStyle(document.documentElement).getPropertyValue("--cover-accent") || "#fff";

export async function lyricsOf(song: Song) {
  const key = `lyrics ${song.id}`;
  if (remembered(key) !== undefined) return remembered(key) as Lyrics | null;
  const lyrics = await catalog.lyrics(song).catch(() => null);
  if (lyrics) remember(key, lyrics);
  return lyrics;
}

export function openFloatLook() {
  showPart("Lyrics");
  go({ at: "settings" });
}

let open = false;
let timer = 0;

function tell() {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    const song = current() ?? null;
    const lyrics = song && (await lyricsOf(song));
    if (!open || current()?.id !== song?.id) return;
    const { wordsSize: size, wordsThrough: through, float: look } = useUi.getState();
    const message: Told = {
      song,
      lyrics,
      offset: song ? (useOffsets.getState()[song.id] ?? 0) : 0,
      playing: usePlayer.getState().playing,
      at: position(),
      sent: Date.now(),
      accent: accent(),
      size,
      look,
      high: highOf(look, size),
      through,
    };
    invoke("words_tell", { message }).catch(() => {});
  }, 40);
}

function hear(said: Said) {
  const { set, wordsSize } = useUi.getState();
  const { toggle, skip, previous } = usePlayer.getState();
  switch (said.say) {
    case "ready":
      return tell();
    case "closed":
    case "close":
      return set({ words: false });
    case "toggle":
      return toggle();
    case "next":
      return skip();
    case "previous":
      return previous();
    case "look":
      set({ mini: false, stage: false });
      return openFloatLook();
    case "through":
      return set({ wordsThrough: said.on });
    case "size":
      return set({
        wordsSize: Math.min(FLOAT_SIZE.max, Math.max(FLOAT_SIZE.min, wordsSize + said.by)),
      });
    case "moved":
      return set({ wordsSpot: said.at });
  }
}

function start() {
  open = true;
  const { wordsSpot: at, wordsSize, float } = useUi.getState();
  invoke("words_open", { at, high: highOf(float, wordsSize) }).catch(() => {
    open = false;
    useUi.getState().set({ words: false });
    toast("This desktop does not let windows float above others.");
  });
}

function stop() {
  open = false;
  invoke("words_close").catch(() => {});
}

export function watchWords() {
  if (!inApp) return;
  if (useUi.getState().words) start();
  const stops = [
    useUi.subscribe((now, before) => {
      if (now.words !== before.words) (now.words ? start : stop)();
      else if (
        open &&
        (now.wordsSize !== before.wordsSize ||
          now.wordsThrough !== before.wordsThrough ||
          now.float !== before.float)
      )
        tell();
    }),
    usePlayer.subscribe((now, before) => {
      if (!open) return;
      const same = now.queue.songs[now.queue.at]?.id === before.queue.songs[before.queue.at]?.id;
      if (!same || now.playing !== before.playing || now.base !== before.base) tell();
    }),
    useOffsets.subscribe(() => open && tell()),
  ];
  const heard = listen<Said>("words", (e) => hear(e.payload));
  return () => {
    for (const off of stops) off();
    heard.then((off) => off());
    if (open) stop();
  };
}
