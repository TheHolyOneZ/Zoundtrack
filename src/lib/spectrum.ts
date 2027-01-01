import { Channel, invoke } from "@tauri-apps/api/core";
import { demoMode } from "./flags";
import { position, usePlayer } from "./player";
import { isResting, onRest } from "./rest";
import { inApp } from "./window";

export const BARS = 56;
const LOWEST = 30;
const HIGHEST = 18_000;
export const pitch = (bar: number) => LOWEST * (HIGHEST / LOWEST) ** ((bar + 0.5) / BARS);

function invented(at: number): number[] {
  const beat = Math.exp(-((at * 2.1) % 1) * 5);
  return Array.from({ length: BARS }, (_, i) => {
    const part = i / BARS;
    const bass = Math.exp(-((part - 0.1) ** 2) * 90) * (0.55 + 0.45 * beat);
    const chord = Math.max(0, Math.sin(i * 1.9 + Math.floor(at * 1.05) * 2.3)) ** 3 * 0.5;
    const middle = Math.exp(-((part - 0.42) ** 2) * 14) * (0.42 + chord);
    const air = Math.exp(-((part - 0.8) ** 2) * 30) * (0.2 + 0.16 * Math.sin(at * 13 + i));
    return 255 * Math.min(1, bass + middle + air + 0.03);
  });
}

const feeds = new Set<(bars: ArrayLike<number>) => void>();
let end = () => {};

const silent = new Uint8Array(BARS);
let settle = 0;

function begin() {
  end();
  clearInterval(settle);
  if (!feeds.size || isResting()) return;
  const tell = (bars: ArrayLike<number>) => {
    for (const feed of feeds) feed(bars);
  };
  if (demoMode || !inApp) {
    const timer = setInterval(
      () => tell(usePlayer.getState().playing ? invented(position()) : silent),
      1000 / 30,
    );
    end = () => {
      end = () => {};
      clearInterval(timer);
    };
    return;
  }
  const pictures = new Channel<number[]>();
  pictures.onmessage = tell;
  invoke("spectrum_start", { pictures }).catch(() => {});
  end = () => {
    end = () => {};
    pictures.onmessage = () => {};
    if (!feeds.size || isResting()) invoke("spectrum_stop").catch(() => {});
  };
}

onRest((resting) => {
  begin();
  if (!resting || document.hidden) return;
  let left = 32;
  settle = window.setInterval(() => {
    for (const feed of feeds) feed(silent);
    if (--left === 0) clearInterval(settle);
  }, 1000 / 30);
});

type Show = (heights: Float32Array) => void;

export function watchSpectrum(show: Show) {
  const now = new Float32Array(BARS);
  let resting = false;
  const take = (bars: ArrayLike<number>) => {
    let most = 0;
    for (let i = 0; i < BARS; i++) {
      const wanted = bars[i] / 255;
      now[i] =
        wanted > now[i] ? now[i] + (wanted - now[i]) * 0.72 : Math.max(wanted, now[i] - 0.034);
      most = Math.max(most, now[i]);
    }
    if (most > 0.004 || !resting) show(now);
    resting = most <= 0.004;
  };
  feeds.add(take);
  begin();
  return () => {
    feeds.delete(take);
    if (!feeds.size) end();
  };
}
