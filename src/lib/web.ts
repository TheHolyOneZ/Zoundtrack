import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { sourceOf } from "./sources";

export type WebState = "waiting" | "playing" | "paused" | "ended" | "trouble";
export interface WebSaid {
  id: string;
  state: WebState;
  at?: number;
  length?: number;
  why?: "blocked" | "offline" | "player";
}

export const useWeb = create<{
  page: string | null;
  id: string | null;
  state: WebState | null;
}>(() => ({ page: null, id: null, state: null }));

export const nameOf = (id: string) => (sourceOf(id) === "soundcloud" ? "SoundCloud" : "YouTube");

let frame: HTMLIFrameElement | null = null;
let ready = false;
let waiting: object[] = [];
let hear: (said: WebSaid) => void = () => {};
export const onWeb = (tell: typeof hear) => {
  hear = tell;
};

const word = () => useWeb.getState().page?.split("/").pop();
const post = (message: object) => {
  const { page } = useWeb.getState();
  if (!ready || !page || !frame?.contentWindow) {
    const what = (message as { do: string }).do;
    waiting = [...waiting.filter((m) => (m as { do: string }).do !== what), message];
    return;
  }
  frame.contentWindow.postMessage({ zt: word(), ...message }, new URL(page).origin);
};

export function setFrame(el: HTMLIFrameElement | null) {
  frame = el;
  if (!el) ready = false;
}

let opening = false;
async function open() {
  if (useWeb.getState().page || opening) return;
  opening = true;
  try {
    useWeb.setState({ page: await invoke<string>("web_player") });
  } finally {
    opening = false;
  }
}

if (typeof window !== "undefined")
  window.addEventListener("message", (e) => {
    const { page, id } = useWeb.getState();
    if (!page || e.source !== frame?.contentWindow || e.origin !== new URL(page).origin) return;
    if (e.data?.ztReady === word()) {
      ready = true;
      const all = waiting;
      waiting = [];
      for (const m of all) post(m);
      return;
    }
    if (e.data?.zt !== word()) return;
    const said = e.data as WebSaid;
    if (said.id !== id) return;
    if (useWeb.getState().state !== said.state) useWeb.setState({ state: said.state });
    hear(said);
  });

export const web = {
  play(id: string, at = 0, play = true) {
    useWeb.setState({ id, state: "waiting" });
    open().catch(() => hear({ id, state: "trouble", why: "offline" }));
    post({ do: "play", id, at, play });
  },
  pause: () => post({ do: "pause" }),
  resume: () => post({ do: "resume" }),
  seek: (at: number) => post({ do: "seek", at }),
  volume: (volume: number) => post({ do: "volume", volume: Math.round(volume * 100) }),
  speed: (speed: number) => useWeb.getState().id && post({ do: "speed", speed }),
  stop() {
    if (!useWeb.getState().id) return;
    waiting = [];
    useWeb.setState({ id: null, state: null });
    post({ do: "stop" });
  },
};
