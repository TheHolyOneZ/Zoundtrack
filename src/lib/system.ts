import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { demoMode } from "./flags";
import { names } from "./names";
import { current, pace, position, usePlayer } from "./player";
import { linkOf } from "./sources";
import { toast, useUi } from "./ui";
import { inApp } from "./window";

type Wish =
  | { what: "play" | "pause" | "toggle" | "next" | "previous" }
  | { what: "seekBy" | "seekTo"; seconds: number }
  | { what: "volume"; volume: number };

function fulfil(wish: Wish) {
  const { playing, toggle, skip, previous, seek, setVolume } = usePlayer.getState();
  const song = current();
  switch (wish.what) {
    case "play":
      return playing ? undefined : toggle();
    case "pause":
      return playing ? toggle() : undefined;
    case "toggle":
      return toggle();
    case "next":
      return skip();
    case "previous":
      return previous();
    case "volume":
      return setVolume(wish.volume);
    default: {
      if (!song) return;
      const to = wish.what === "seekTo" ? wish.seconds : position() + wish.seconds;
      seek(Math.min(song.seconds - 1, Math.max(0, to)));
    }
  }
}

function tell() {
  const song = current();
  const { playing } = usePlayer.getState();
  const cover = song?.album.cover ?? null;
  invoke("system_now", {
    now: song && {
      title: song.title,
      artist: names(song.artists),
      album: song.album.title,
      cover: cover?.startsWith("https://") ? cover : null,
      link: linkOf(song),
      seconds: song.seconds,
      playing,
      at: position(),
      speed: pace(),
    },
    discord: useUi.getState().discord,
  }).catch(() => {});
}

let said = "";
function sayNew() {
  const song = current();
  const { playing } = usePlayer.getState();
  if (!song || !playing || song.id === said) return;
  const first = !said;
  said = song.id;
  if (first || !useUi.getState().notify || document.hasFocus()) return;
  invoke("system_say", { title: song.title, text: names(song.artists) }).catch(() => {});
}

export const useSystem = create<{ tray: boolean | null }>(() => ({ tray: null }));

export async function stay(on: boolean, patient = false) {
  if (!inApp) return false;
  const kept = await invoke<boolean>("system_stay", { on, patient }).catch(() => false);
  if (on) useSystem.setState({ tray: kept });
  return kept;
}

export interface Light {
  on: boolean;
  now: boolean;
}
export async function light(on?: boolean): Promise<Light | null> {
  if (!inApp) return null;
  try {
    return await invoke<Light>("system_light", { on });
  } catch {
    if (on !== undefined) toast("This could not be saved.");
    return null;
  }
}

export function startAgain() {
  window.dispatchEvent(new Event("pagehide"));
  setTimeout(() => invoke("system_again").catch(() => {}), 60);
}

export function quit() {
  window.dispatchEvent(new Event("pagehide"));
  if (inApp) setTimeout(() => invoke("system_quit").catch(() => {}), 60);
}

function sayWhere() {
  const { trayTold, set } = useUi.getState();
  if (trayTold) return;
  set({ trayTold: true });
  invoke("system_say", {
    title: "Zoundtrack is still here",
    text: "It waits in the tray. Quit it there, or change this in the settings under Window and start.",
  }).catch(() => {});
}

export async function autostart(on?: boolean) {
  if (!inApp) return !!on;
  try {
    return await invoke<boolean>("system_autostart", { on });
  } catch (why) {
    toast(typeof why === "string" && why ? why : "The system did not allow this.");
    return false;
  }
}

async function begin() {
  const { stay: wanted, beginHidden, accepted, welcome } = useUi.getState();
  if (!accepted || welcome) {
    invoke<boolean>("system_tray").then(
      (tray) => useSystem.setState({ tray }),
      () => {},
    );
    invoke("system_show").catch(() => {});
    const over = useUi.subscribe((now) => {
      if (!now.accepted || now.welcome) return;
      over();
      if (now.stay) void stay(true);
    });
    return;
  }
  const hidden = await invoke<boolean>("start_hidden").catch(() => false);
  const kept = wanted && (await stay(true, hidden));
  if (hidden && !(kept && beginHidden)) invoke("system_show").catch(() => {});
}

export function joinSystem() {
  if (!inApp) return;
  let timer = 0;
  let last = "";
  const stop = usePlayer.subscribe(({ queue, playing, base }) => {
    sayNew();
    const now = `${queue.songs[queue.at]?.id} ${playing} ${playing ? "" : Math.round(base)}`;
    const jumped = playing && Math.abs(position() - expected()) > 1.5;
    if (now === last && !jumped) return;
    last = now;
    told = { at: position(), when: performance.now() };
    clearTimeout(timer);
    timer = window.setTimeout(tell, 60);
  });
  const friends = useUi.subscribe((ui, old) => {
    if (ui.discord !== old.discord) tell();
  });
  const wishes = listen<Wish>("wish", (e) => fulfil(e.payload));
  const hides = listen("window-hidden", sayWhere);
  void begin();
  if (!demoMode || current()) tell();
  return () => {
    clearTimeout(timer);
    stop();
    friends();
    wishes.then((off) => off());
    hides.then((off) => off());
  };
}

let told = { at: 0, when: 0 };
const expected = () => told.at + (performance.now() - told.when) / 1000;
