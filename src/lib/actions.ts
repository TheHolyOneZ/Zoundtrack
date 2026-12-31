import { say } from "./combo";
import { pressLoop } from "./loop";
import { louder, mute } from "./louder";
import { go, useNav } from "./nav";
import { canOverlay, showOverlay } from "./overlay";
import { makeTheme } from "./own-themes";
import { current, position, usePlayer } from "./player";
import { onPage } from "./select";
import { quit } from "./system";
import { useUi } from "./ui";
import { undo } from "./undo";

export interface Action {
  id: string;
  name: string;
  group: "Music" | "Window" | "Lists" | "Go to";
  key: string;
  run: () => void;
}

const set = useUi.getState().set;
const jump = (by: number) => {
  const song = current();
  if (song) usePlayer.getState().seek(Math.min(song.seconds - 1, Math.max(0, position() + by)));
};
export function showPlaying() {
  const song = current();
  if (!song || onPage.find?.(song.id)) return;
  go({ at: "album", id: song.album.id });
}
function find() {
  const fields = document.querySelectorAll<HTMLInputElement>(".page .field-line input");
  const field = [...fields].find((f) => !f.closest("[inert]") && f.offsetParent);
  if (field) field.select();
  else set({ search: true });
}
const player = () => usePlayer.getState();

export const ACTIONS: Action[] = [
  { id: "play", name: "Play or pause", group: "Music", key: "Space", run: () => player().toggle() },
  {
    id: "next",
    name: "Next song",
    group: "Music",
    key: "Ctrl+ArrowRight",
    run: () => player().skip(),
  },
  {
    id: "previous",
    name: "Previous song, or back to the start",
    group: "Music",
    key: "Ctrl+ArrowLeft",
    run: () => player().previous(),
  },
  {
    id: "ahead",
    name: "10 seconds ahead",
    group: "Music",
    key: "Shift+ArrowRight",
    run: () => jump(10),
  },
  {
    id: "behind",
    name: "10 seconds back",
    group: "Music",
    key: "Shift+ArrowLeft",
    run: () => jump(-10),
  },
  { id: "louder", name: "Volume up", group: "Music", key: "Ctrl+ArrowUp", run: () => louder(0.05) },
  {
    id: "quieter",
    name: "Volume down",
    group: "Music",
    key: "Ctrl+ArrowDown",
    run: () => louder(-0.05),
  },
  {
    id: "mute",
    name: "Sound off or on",
    group: "Music",
    key: "Ctrl+M",
    run: mute,
  },
  {
    id: "like",
    name: "Like the song that plays",
    group: "Music",
    key: "H",
    run: () => {
      const song = current();
      if (song) player().like(song.id, song);
    },
  },
  {
    id: "shuffle",
    name: "Shuffle",
    group: "Music",
    key: "S",
    run: () => player().setShuffle(!player().shuffle),
  },
  {
    id: "repeat",
    name: "Repeat all, one, or nothing",
    group: "Music",
    key: "R",
    run: () =>
      player().setRepeat(({ off: "all", all: "one", one: "off" } as const)[player().repeat]),
  },
  { id: "loop", name: "Repeat a part: start, end, stop", group: "Music", key: "B", run: pressLoop },
  {
    id: "search",
    name: "Search songs, artists, playlists and commands",
    group: "Window",
    key: "Ctrl+K",
    run: () => useUi.setState((s) => ({ search: !s.search, mini: false })),
  },
  {
    id: "lyrics",
    name: "Lyrics over the whole window",
    group: "Window",
    key: "L",
    run: () => useUi.setState((s) => ({ stage: !s.stage })),
  },
  {
    id: "mini",
    name: "Small player",
    group: "Window",
    key: "M",
    run: () => useUi.setState((s) => ({ mini: !s.mini, stage: false })),
  },
  {
    id: "equalizer",
    name: "Equalizer",
    group: "Window",
    key: "E",
    run: () => useUi.setState((s) => ({ equalizer: !s.equalizer })),
  },
  {
    id: "queue",
    name: "Queue",
    group: "Window",
    key: "Q",
    run: () => useUi.setState((s) => ({ side: s.side === "queue" ? null : "queue" })),
  },
  {
    id: "side",
    name: "Pane next to the page",
    group: "Window",
    key: "P",
    run: () => useUi.setState((s) => ({ side: s.side ? null : "now" })),
  },
  {
    id: "words",
    name: "Lyrics on the desktop",
    group: "Window",
    key: "",
    run: () => useUi.setState((s) => ({ words: !s.words })),
  },
  ...(canOverlay
    ? [
        {
          id: "overlay",
          name: "Overlay for games",
          group: "Window",
          key: "",
          run: showOverlay,
        } as const,
      ]
    : []),
  {
    id: "hub",
    name: "Bring in and give away",
    group: "Window",
    key: "Ctrl+I",
    run: () => useUi.setState((s) => ({ hub: s.hub ? null : "in" })),
  },
  {
    id: "arrange",
    name: "Arrange the window",
    group: "Window",
    key: "",
    run: () => useUi.setState((s) => ({ arranging: !s.arranging })),
  },
  { id: "maker", name: "Make a theme", group: "Window", key: "", run: () => makeTheme() },
  { id: "quit", name: "Quit Zoundtrack", group: "Window", key: "Ctrl+Q", run: quit },
  {
    id: "find",
    name: "Find in the open list",
    group: "Lists",
    key: "Ctrl+F",
    run: find,
  },
  {
    id: "playing",
    name: "Show the song that plays",
    group: "Lists",
    key: "Ctrl+J",
    run: showPlaying,
  },
  { id: "all", name: "Select all songs", group: "Lists", key: "Ctrl+A", run: () => onPage.all?.() },
  {
    id: "new",
    name: "New playlist",
    group: "Lists",
    key: "Ctrl+N",
    run: () => void import("@/screens/Files").then((m) => m.newList()),
  },
  { id: "undo", name: "Undo", group: "Lists", key: "Ctrl+Z", run: undo },
  {
    id: "back",
    name: "Page before",
    group: "Go to",
    key: "Alt+ArrowLeft",
    run: () => useNav.getState().back(),
  },
  {
    id: "forward",
    name: "Page after",
    group: "Go to",
    key: "Alt+ArrowRight",
    run: () => useNav.getState().forward(),
  },
  {
    id: "listening",
    name: "Your listening",
    group: "Go to",
    key: "",
    run: () => go({ at: "listening" }),
  },
  {
    id: "extensions",
    name: "Extensions",
    group: "Go to",
    key: "",
    run: () => go({ at: "extensions" }),
  },
  {
    id: "settings",
    name: "Settings",
    group: "Go to",
    key: "Ctrl+,",
    run: () => go({ at: "settings" }),
  },
  {
    id: "help",
    name: "Help and shortcuts",
    group: "Go to",
    key: "?",
    run: () => go({ at: "help" }),
  },
];

export const keyFor = (a: Action, own: Record<string, string>) => own[a.id] ?? a.key;

export const useKeysFor = (id: string) => useUi((s) => keysNow(id, s.keys));
export const keysNow = (id: string, own = useUi.getState().keys) => {
  const action = ACTIONS.find((a) => a.id === id);
  return action ? say(keyFor(action, own)) : "";
};
export const useNamed = () => {
  const own = useUi((s) => s.keys);
  return (text: string, id: string) => {
    const keys = keysNow(id, own);
    return keys ? `${text} (${keys})` : text;
  };
};

export function setKey(id: string, combo: string): Action | null {
  const { keys: own } = useUi.getState();
  const before = combo ? ACTIONS.find((a) => a.id !== id && keyFor(a, own) === combo) : undefined;
  const next = { ...own, [id]: combo, ...(before ? { [before.id]: "" } : {}) };
  const usual = (a: string) => ACTIONS.find((x) => x.id === a)?.key;
  const kept = Object.entries(next).filter(([a, k]) => usual(a) !== k);
  set({ keys: Object.fromEntries(kept) });
  return before ?? null;
}
