import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { flag } from "./flags";
import { applyLive } from "./player";
import { inApp } from "./window";

export type Phase =
  | { is: "impossible" | "notInstalled" | "noKey" | "starting" | "pairing" | "ready" | "expired" }
  | { is: "failed"; why: string };

export interface LiveSong {
  id: string;
  title: string;
  artists: { id: string; name: string }[];
  album: { id: string; name: string };
  cover: string | null;
  seconds: number;
  explicit: boolean;
}

export interface SoundState {
  phase: Phase;
  device: string;
  daysLeft: number | null;
  song: LiveSong | null;
  playing: boolean;
  buffering: boolean;
  position: number;
  since: number;
  volume: number;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  previous: LiveSong[];
  upcoming: LiveSong[];
  quality: string | null;
  here: boolean;
}

export type Problem =
  "offline" | "wrongFile" | "noVersion" | "keyFormat" | "notInstalled" | { system: string };

export type Command =
  | { command: "play"; uri?: string }
  | { command: "pause" | "skip_next" | "skip_prev" | "activate" }
  | { command: "seek"; position_ms: number }
  | { command: "set_volume"; volume: number }
  | {
      command: "set_shuffle" | "set_repeat_context" | "set_repeat_track";
      enabled: boolean;
    }
  | { command: "add_to_queue"; uri: string };

const NOTHING: SoundState = {
  phase: { is: "notInstalled" },
  device: "Zoundtrack",
  daysLeft: null,
  song: null,
  playing: false,
  buffering: false,
  position: 0,
  since: 0,
  volume: 0.6,
  shuffle: false,
  repeat: "off",
  previous: [],
  upcoming: [],
  quality: null,
  here: false,
};

interface Sound {
  state: SoundState;
  opening: { open: string; close: string } | null;
  equalizer: { reach: "all" | "files" | "later"; on: boolean; gains: number[] };
}

export const useSound = create<Sound>(() => ({
  state: NOTHING,
  opening: null,
  equalizer: {
    reach: !inApp || flag("eq") !== null ? "all" : "later",
    on: true,
    gains: [4.5, 4, 2, 0, -1.5, -1, 0.5, 2, 3.5, 4],
  },
}));

export const readEqualizer = () =>
  flag("eq") === null &&
  invoke<Sound["equalizer"]>("equalizer_get").then((equalizer) => useSound.setState({ equalizer }));

export function startSound() {
  const forced = flag("phase");
  if (forced) {
    const phase = (forced === "failed" ? { is: forced, why: "" } : { is: forced }) as Phase;
    useSound.setState({
      state: { ...NOTHING, phase, daysLeft: 89 },
      opening: flag("firewall")
        ? {
            open: "sudo ufw allow from 192.168.178.0/24 to any port 32768:60999 proto tcp comment 'Zoundtrack pairing'",
            close: "sudo ufw delete allow from 192.168.178.0/24 to any port 32768:60999 proto tcp",
          }
        : null,
    });
    return () => {};
  }
  if (!inApp) return () => {};
  let last = NOTHING.phase.is;
  const take = (state: SoundState) => {
    useSound.setState({ state });
    applyLive(state);
    if (state.phase.is !== last) readEqualizer();
    last = state.phase.is;
  };
  const stop = listen<SoundState>("sound", (e) => take(e.payload));
  invoke<SoundState>("sound_state").then(take);
  readEqualizer();
  invoke<Sound["opening"]>("firewall_opening").then((opening) => useSound.setState({ opening }));
  return () => {
    stop.then((f) => f());
  };
}

export const send = (command: Command) => {
  if (inApp) invoke("sound_send", { command }).catch(() => {});
};

type WebPage =
  "key" | "download" | "terms" | "extensions" | "themes" | "home" | "code" | "tools" | "mods";

export const setup = {
  download(tell: (part: number | null) => void) {
    const progress = new Channel<{ bytes: number; total: number | null }>();
    progress.onmessage = ({ bytes, total }) => tell(total ? bytes / total : null);
    return invoke("sound_download", { progress });
  },
  pickFile: () => invoke<boolean>("sound_pick_file"),
  saveKey: (key: string) => invoke("sound_save_key", { key }),
  forget: () => invoke("sound_forget"),
  restart: () => invoke("sound_restart"),
  open: (page: WebPage) => {
    if (inApp) invoke("open_page", { page });
  },
};

let waiting = 0;
let next: { on: boolean; gains: number[] } | null = null;
export function setEqualizer(change: Partial<{ on: boolean; gains: number[] }>) {
  const equalizer = { ...useSound.getState().equalizer, ...change };
  useSound.setState({ equalizer });
  if (!inApp) return;
  next = { on: equalizer.on, gains: equalizer.gains };
  if (waiting) return;
  waiting = window.setTimeout(() => {
    waiting = 0;
    if (next) invoke("equalizer_set", { settings: next });
  }, 40);
}
