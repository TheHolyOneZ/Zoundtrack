import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";

export const inApp = "__TAURI_INTERNALS__" in globalThis;
export const system = /Windows/.test(globalThis.navigator?.userAgent ?? "")
  ? "Windows"
  : /Mac OS/.test(globalThis.navigator?.userAgent ?? "")
    ? "macOS"
    : "Linux";
export const keys = (text: string) =>
  system === "macOS" ? text.replace("Ctrl", "⌘").replace("Alt", "⌥") : text;

const win = () => (inApp ? getCurrentWindow() : null);

export const windowKeys = {
  minimize: () => win()?.minimize(),
  maximize: () => win()?.toggleMaximize(),
  close: () => win()?.close(),
};

export function onFocus(tell: (focused: boolean) => void) {
  const stop = win()?.onFocusChanged(({ payload }) => tell(payload));
  return () => void stop?.then((f) => f());
}

const MINI = new LogicalSize(320, 396);
let before: { size: LogicalSize; maximized: boolean } | null = null;

let busy: Promise<void> = Promise.resolve();

export function miniWindow(on: boolean) {
  busy = busy.then(() => change(on)).catch(() => {});
}

async function change(on: boolean) {
  const w = win();
  if (!w || on === (before !== null)) return;
  if (on) {
    before = { size: new LogicalSize(innerWidth, innerHeight), maximized: await w.isMaximized() };
    if (before.maximized) await w.unmaximize();
    await w.setMinSize(MINI);
    await w.setSize(MINI);
    await w.setMaxSize(MINI);
    await w.setAlwaysOnTop(true);
    return;
  }
  const { size, maximized } = before ?? { size: new LogicalSize(1380, 880), maximized: false };
  before = null;
  await w.setAlwaysOnTop(false);
  await w.setMaxSize(null);
  await w.setMinSize(new LogicalSize(960, 620));
  await w.setSize(size);
  if (maximized) await w.maximize();
}

export type Edge =
  "North" | "South" | "East" | "West" | "NorthEast" | "NorthWest" | "SouthEast" | "SouthWest";
export const resize = (edge: Edge) => win()?.startResizeDragging(edge);

export function useMaximized() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const w = win();
    if (!w) return;
    const read = () => w.isMaximized().then(setOn);
    read();
    const stop = w.onResized(read);
    return () => {
      stop.then((f) => f());
    };
  }, []);
  return on;
}
