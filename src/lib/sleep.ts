import { create } from "zustand";
import { current, position, usePlayer } from "./player";

export type Sleep = number | "song";

export const useSleep = create<{ choice: Sleep | null; until: number }>(() => ({
  choice: null,
  until: 0,
}));

const FADE = 9000;
let timer = 0;

function fade() {
  const { volume, playing, setVolume } = usePlayer.getState();
  if (!playing) return setSleep(null);
  const began = performance.now();
  const step = () => {
    if (useSleep.getState().choice === null) return setVolume(volume);
    const left = 1 - (performance.now() - began) / FADE;
    if (left > 0) {
      setVolume(volume * left);
      timer = window.setTimeout(step, 300);
      return;
    }
    const player = usePlayer.getState();
    if (player.playing) player.toggle();
    setSleep(null);
    timer = window.setTimeout(() => setVolume(volume), 600);
  };
  step();
}

function endOfSong(id: string): void {
  const song = current();
  const { playing } = usePlayer.getState();
  if (song?.id !== id) {
    setSleep(null);
    return;
  }
  const left = song.seconds - position();
  if (left > 0.6) {
    timer = window.setTimeout(
      () => endOfSong(id),
      playing ? Math.max(100, (left - 0.5) * 500) : 1000,
    );
    return;
  }
  if (playing) usePlayer.getState().toggle();
  setSleep(null);
}

export function setSleep(choice: Sleep | null): void {
  clearTimeout(timer);
  const song = current();
  if (choice === "song" && song) {
    useSleep.setState({ choice, until: 0 });
    endOfSong(song.id);
  } else if (typeof choice === "number") {
    const wait = choice * 60_000;
    useSleep.setState({ choice, until: Date.now() + wait });
    timer = window.setTimeout(fade, Math.max(0, wait - FADE));
  } else {
    useSleep.setState({ choice: null, until: 0 });
  }
}
