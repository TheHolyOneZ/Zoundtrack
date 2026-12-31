import { create } from "zustand";
import { demoMode } from "./flags";
import { ownWord } from "./own";
import { useUi } from "./ui";

export type Tab = "playlists" | "albums" | "artists" | "mixes" | "files";
export type Route =
  | { at: "connect" }
  | { at: "setup" }
  | { at: "home" }
  | { at: "library"; id: Tab }
  | { at: "liked" }
  | { at: "album"; id: string }
  | { at: "playlist"; id: string }
  | { at: "artist"; id: string }
  | { at: "mix"; id: string }
  | { at: "files"; id: string }
  | { at: "own"; id: string }
  | { at: "folders" }
  | { at: "listening" }
  | { at: "extensions" }
  | { at: "page"; id: string }
  | { at: "help" }
  | { at: "settings" };

const PLACES = [
  "connect",
  "setup",
  "home",
  "library",
  "liked",
  "album",
  "playlist",
  "artist",
  "mix",
  "files",
  "own",
  "folders",
  "listening",
  "extensions",
  "page",
  "help",
  "settings",
];

const NAMED = ["library", "album", "playlist", "artist", "mix", "files", "own", "page"];

export function readRoute(hash: string): Route {
  const [, at, id] = hash.replace(/^#/, "").split("?")[0].split("/");
  if (!PLACES.includes(at)) return { at: "home" };
  if (!NAMED.includes(at)) return { at } as Route;
  return { at, id: id ? decodeURIComponent(id) : at === "library" ? "playlists" : "" } as Route;
}

export const same = (a: Route, b: Route) =>
  a.at === b.at && ("id" in a ? a.id : "") === ("id" in b ? b.id : "");

function firstRoute(): Route {
  if (typeof location === "undefined") return { at: "home" };
  const { accepted, welcome } = useUi.getState();
  if (!location.hash && !demoMode && (!accepted || welcome)) return { at: "connect" };
  return readRoute(location.hash);
}

interface Nav {
  trail: Route[];
  here: number;
  again: boolean;
  go(route: Route): void;
  replace(route: Route): void;
  back(): void;
  forward(): void;
}

export const useNav = create<Nav>((set) => ({
  trail: [firstRoute()],
  here: 0,
  again: false,
  go: (to) => {
    if (to.at === "artist" || to.at === "album") {
      if (!to.id) return;
      if (to.id.startsWith("find:"))
        return useUi.setState({ search: true, into: null, asked: to.id.slice(5) });
    }
    set((s) => {
      const word = to.at === "artist" || to.at === "album" ? ownWord(to.id) : null;
      const route: Route = word === null ? to : { at: "files", id: word };
      if (same(s.trail[s.here], route)) return s;
      return {
        trail: [...s.trail.slice(0, s.here + 1), route].slice(-60),
        here: Math.min(s.here + 1, 59),
        again: false,
      };
    });
  },
  replace: (route) => set((s) => ({ trail: s.trail.with(s.here, route) })),
  back: () => set((s) => ({ here: Math.max(0, s.here - 1), again: true })),
  forward: () => set((s) => ({ here: Math.min(s.trail.length - 1, s.here + 1), again: true })),
}));

export const useRoute = () => useNav((s) => s.trail[s.here]);
export const go = (route: Route) => useNav.getState().go(route);
