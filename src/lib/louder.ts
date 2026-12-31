import { create } from "zustand";
import { usePlayer } from "./player";

export const useLouder = create<{ turned: number }>(() => ({ turned: 0 }));
const turn = () => useLouder.setState((s) => ({ turned: s.turned + 1 }));

export function louder(by: number) {
  const { volume, muted, setVolume } = usePlayer.getState();
  setVolume(Math.min(1, Math.max(0, (muted ? 0 : volume) + by)));
  turn();
}
export function mute() {
  usePlayer.getState().mute();
  turn();
}
