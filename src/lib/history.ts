import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { demoPlays } from "@/demo/catalog";
import { demoMode } from "./flags";
import type { Song } from "./types";

export interface Play {
  at: number;
  song: Song;
}

export const useHistory = create<{ plays: Play[]; read: boolean }>(() => ({
  plays: [],
  read: false,
}));

export function readHistory() {
  if (demoMode) {
    if (/listening|mix|page/.test(location.hash))
      useHistory.setState({ plays: demoPlays(), read: true });
    return;
  }
  invoke<Play[]>("history_read").then((plays) => useHistory.setState({ plays, read: true }));
}

export function addPlay(song: Song, at: number) {
  const { addedAt: _, ...plain } = song;
  const play = { at, song: plain };
  useHistory.setState((s) => ({ plays: [...s.plays, play] }));
  if (!demoMode) invoke("history_add", { play }).catch(() => {});
}

export function forgetHistory() {
  useHistory.setState({ plays: [] });
  if (!demoMode) invoke("history_forget").catch(() => {});
}

export function lately(plays: Play[], count: number): Song[] {
  const seen = new Set<string>();
  const out: Song[] = [];
  for (let i = plays.length - 1; i >= 0 && out.length < count; i--) {
    const { song } = plays[i];
    if (!seen.has(song.id)) {
      seen.add(song.id);
      out.push(song);
    }
  }
  return out;
}
