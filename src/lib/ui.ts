import type { ReactNode } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Opened } from "./bring";
import { flag } from "./flags";
import { type FloatLook, PLAIN } from "./float";
import { type Layout, USUAL } from "./layout";
import type { Look } from "./looks";
import type { Mix } from "./mixes";
import type { MoodId } from "./moods";
import type { OverWish } from "./over-look";
import type { Named } from "./parse";
import type { OwnTheme } from "./theme";
import type { Song } from "./types";
import type { Welcome } from "./welcome";

export type SideTab = "now" | "queue" | "lyrics" | `panel ${string}`;
export type ThemeId =
  | "room"
  | "notch"
  | "cinema"
  | "neon"
  | "blocks"
  | "receiver"
  | "amp"
  | "terminal"
  | "arcade"
  | "print"
  | "gazette"
  | "device";
export type ListSort = "own" | "name" | "many" | "new";
export type Place = "spotify" | "youtube" | "soundcloud";
export type LyricStyle = "flow" | "line" | "drift" | "along";
export type MenuEntry =
  | {
      icon: ReactNode;
      text: string;
      side?: string;
      run?: () => void;
      off?: boolean;
      more?: () => MenuEntry[];
    }
  | "gap";
export interface Prompt {
  title: string;
  about?: string;
  value?: string;
  placeholder?: string;
  hint?: string;
  known?: string[];
  yes: string;
  run: (text: string) => void;
  other?: { text: string; run: () => void };
}
interface Toast {
  id: number;
  text: string;
  action?: { text: string; run: () => void };
}
interface Ui {
  accepted: boolean;
  welcome: Welcome | null;
  passing: boolean;
  side: SideTab | null;
  search: boolean;
  into: string | null;
  stage: boolean;
  look: Look | null;
  mini: boolean;
  stay: boolean;
  trayTold: boolean;
  beginHidden: boolean;
  words: boolean;
  wordsThrough: boolean;
  wordsSize: number;
  wordsSpot: [number, number] | null;
  float: FloatLook;
  overlay: boolean;
  overlayKeys: string;
  overlayGoes: boolean;
  over: OverWish;
  goOn: boolean;
  equalizer: boolean;
  mixing: Mix | null;
  keeping: { songs: Song[]; fresh?: boolean } | null;
  toasts: Toast[];
  menu: { x: number; y: number; items: MenuEntry[] } | null;
  prompt: Prompt | null;
  theme: ThemeId;
  level: boolean;
  fade: number;
  speed: number;
  web: boolean | null;
  places: Place[];
  hub: "in" | "out" | null;
  several: { from: string; lists: Named[] } | null;
  opened: Opened | null;
  asked: string;
  details: Song | null;
  keys: Record<string, string>;
  sounds: { name: string; gains: number[] }[];
  notify: boolean;
  discord: boolean;
  beginSmall: boolean;
  choosing: Song | null;
  linking: { place: "soundcloud" | "youtube"; text: string } | null;
  webAt: [number, number] | null;
  layout: Layout;
  arranging: boolean;
  own: OwnTheme | null;
  mood: MoodId;
  glass: "glass" | "solid";
  listSort: ListSort;
  closed: string[];
  rows: "roomy" | "dense";
  motion: "lively" | "calm";
  pace: number;
  restless: boolean;
  light: number;
  set(values: Partial<Omit<Ui, "set">>): void;
}

const wide = () => typeof innerWidth === "undefined" || innerWidth >= 1240;

export const useUi = create<Ui>()(
  persist(
    (set) => ({
      accepted: false,
      welcome: null,
      passing: false,
      side:
        (flag("side") as SideTab | "none" | null) === "none"
          ? null
          : ((flag("side") as SideTab) ?? (wide() ? "now" : null)),
      search: flag("search") !== null,
      into: null,
      stage: flag("stage") !== null,
      look: null,
      equalizer: flag("eq") !== null,
      mixing: null,
      keeping: null,
      mini: flag("mini") !== null,
      stay: true,
      trayTold: false,
      beginHidden: true,
      words: false,
      wordsThrough: true,
      wordsSize: 44,
      wordsSpot: null,
      float: PLAIN,
      overlay: false,
      overlayKeys: "Ctrl+Alt+KeyJ",
      overlayGoes: false,
      over: {},
      goOn: true,
      toasts: [],
      menu: null,
      prompt: null,
      level: false,
      fade: 0,
      speed: 1,
      web: null,
      places: ["spotify", "youtube", "soundcloud"],
      choosing: null,
      linking: null,
      details: null,
      keys: {},
      sounds: [],
      notify: false,
      discord: false,
      beginSmall: false,
      opened: null,
      hub: null,
      several: null,
      asked: "",
      webAt: null,
      layout: USUAL,
      arranging: false,
      theme: (flag("theme") ?? "room") as ThemeId,
      own: null,
      mood: (flag("mood") ?? "cover") as MoodId,
      glass: flag("glass") === "solid" ? "solid" : "glass",
      light: Number(flag("light") ?? 70),
      listSort: "own",
      closed: [],
      rows: flag("rows") === "dense" ? "dense" : "roomy",
      motion: flag("motion") === "calm" ? "calm" : "lively",
      pace: 1,
      restless: false,
      set,
    }),
    {
      name: "zoundtrack",
      version: 1,
      migrate: (old, version) => ({ ...(old as Ui), ...(version < 1 ? { stay: true } : {}) }),
      partialize: ({
        side: _,
        search: _s,
        into: _i,
        stage: _t,
        equalizer: _e,
        toasts: _u,
        menu: _n,
        prompt: _p,
        choosing: _c,
        linking: _l,
        details: _d,
        opened: _o,
        hub: _h,
        several: _w,
        asked: _a,
        speed: _v,
        arranging: _g,
        mini: _m,
        passing: _q,
        mixing: _x,
        keeping: _k,
        ...kept
      }) => kept,
    },
  ),
);

let count = 0;
export function toast(text: string, action?: Toast["action"]) {
  const id = ++count;
  const away = () => useUi.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  const press = action && {
    text: action.text,
    run: () => {
      away();
      action.run();
    },
  };
  useUi.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, action: press }] }));
  setTimeout(away, action ? 8000 : Math.max(3200, text.length * 62));
  return away;
}
