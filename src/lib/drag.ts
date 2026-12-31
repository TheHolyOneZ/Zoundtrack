import { useEffect, useRef } from "react";
import { create } from "zustand";
import type { Song } from "./types";
import { toast } from "./ui";

export interface Load {
  songs: Song[] | (() => Promise<Song[]>);
  title: string;
  covers: (string | null)[];
  count?: number;
  from?: string;
  places?: number[];
}
export interface Take {
  say(load: Load): string | null;
  drop(songs: Song[], load: Load, at: number | null): void;
  over?(y: number | null): number | null;
}

const takes = new Map<string, Take>();
export function useTake(key: string, take: Take | null) {
  const now = useRef(take);
  now.current = take;
  const has = !!take;
  useEffect(() => {
    if (!has) return;
    const live: Take = {
      say: (load) => now.current?.say(load) ?? null,
      drop: (...all) => now.current?.drop(...all),
      over: (y) => now.current?.over?.(y) ?? null,
    };
    takes.set(key, live);
    return () => {
      if (takes.get(key) === live) takes.delete(key);
    };
  }, [key, has]);
  return has ? { "data-take": key } : {};
}

export const useDrag = create<{ load: Load | null; key: string | null; word: string | null }>(
  () => ({ load: null, key: null, word: null }),
);
export const point = { x: 0, y: 0, tell: () => {} };

const FAR = 6;
const EDGE = 70;

export function grab(
  start: { clientX: number; clientY: number; button: number; pointerType: string },
  make: () => Load | null,
) {
  if (start.button !== 0 || start.pointerType === "touch") return;
  let load: Load | null = null;
  let key: string | null = null;
  let place: number | null = null;
  let frame = 0;
  let scroller: HTMLElement | null = null;

  const look = () => {
    const el = document.elementFromPoint(point.x, point.y) as HTMLElement | null;
    scroller = el?.closest<HTMLElement>(".page, .side-body, .rail-lists") ?? null;
    let at = el?.closest<HTMLElement>("[data-take]") ?? null;
    let word: string | null = null;
    while (at) {
      word = takes.get(at.dataset.take ?? "")?.say(load as Load) ?? null;
      if (word) break;
      at = at.parentElement?.closest<HTMLElement>("[data-take]") ?? null;
    }
    const next = at?.dataset.take ?? null;
    if (key !== next) {
      if (key) takes.get(key)?.over?.(null);
      document.querySelector("[data-over]")?.removeAttribute("data-over");
      at?.setAttribute("data-over", "");
    }
    key = next;
    place = key ? (takes.get(key)?.over?.(point.y) ?? null) : null;
    const now = useDrag.getState();
    if (now.key !== key || now.word !== word) useDrag.setState({ key, word });
  };
  const tick = () => {
    if (scroller) {
      const r = scroller.getBoundingClientRect();
      const up = Math.max(0, EDGE - (point.y - r.top)) / EDGE;
      const down = Math.max(0, EDGE - (r.bottom - point.y)) / EDGE;
      const by = (Math.min(1, down) ** 2 - Math.min(1, up) ** 2) * 18;
      if (Math.abs(by) > 0.4) {
        scroller.scrollTop += by;
        look();
      }
    }
    frame = requestAnimationFrame(tick);
  };
  const move = (e: PointerEvent) => {
    point.x = e.clientX;
    point.y = e.clientY;
    if (!load) {
      if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < FAR) return;
      load = make();
      if (!load) return stop();
      document.documentElement.dataset.dragging = "";
      useDrag.setState({ load, key: null, word: null });
      frame = requestAnimationFrame(tick);
    }
    e.preventDefault();
    point.tell();
    look();
  };
  const stop = () => {
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", cancel, true);
    window.removeEventListener("keydown", keys, true);
    cancelAnimationFrame(frame);
    if (!load) return;
    if (key) takes.get(key)?.over?.(null);
    document.querySelector("[data-over]")?.removeAttribute("data-over");
    delete document.documentElement.dataset.dragging;
    useDrag.setState({ load: null, key: null, word: null });
  };
  const cancel = () => {
    if (load) swallow();
    stop();
  };
  const up = () => {
    const taken = load && key ? takes.get(key) : undefined;
    const [carried, at] = [load, place];
    if (load) swallow();
    stop();
    if (!taken || !carried) return;
    if (Array.isArray(carried.songs)) return taken.drop(carried.songs, carried, at);
    carried.songs().then(
      (songs) => taken.drop(songs, carried, at),
      () => toast("This could not be loaded. Check your connection."),
    );
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !load) return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  };
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("keydown", keys, true);
}

function swallow() {
  const eat = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
  };
  window.addEventListener("click", eat, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", eat, true), 60);
}
