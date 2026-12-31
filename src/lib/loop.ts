import { create } from "zustand";
import { time } from "./format";
import { current, position, usePlayer } from "./player";
import { toast, useUi } from "./ui";

export const useLoop = create<{ song: string | null; from: number; to: number | null }>(() => ({
  song: null,
  from: 0,
  to: null,
}));
const NONE = { song: null, from: 0, to: null };

export function pressLoop() {
  const song = current();
  if (!song) return;
  const { song: of, from, to } = useLoop.getState();
  const at = position();
  if (of !== song.id) {
    useLoop.setState({ song: song.id, from: at, to: null });
    return toast(`From ${time(at)}. Press again where the part ends.`);
  }
  if (to !== null || at - from < 1) {
    useLoop.setState(NONE);
    return toast("The song plays through again");
  }
  useLoop.setState({ to: at });
  toast(`${time(from)} to ${time(at)}, again and again. One more press ends it.`);
}

export function followLoop() {
  let timer = 0;
  const look = () => {
    clearTimeout(timer);
    const { song, from, to } = useLoop.getState();
    if (!song) return;
    if (current()?.id !== song) return useLoop.setState(NONE);
    if (to === null || !usePlayer.getState().playing) return;
    const left = to - position();
    if (left <= 0.03) return usePlayer.getState().seek(from);
    timer = window.setTimeout(look, Math.min(1000, (left * 1000) / useUi.getState().speed));
  };
  const stops = [usePlayer.subscribe(look), useLoop.subscribe(look)];
  return () => {
    clearTimeout(timer);
    for (const stop of stops) stop();
  };
}
