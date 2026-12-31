import { system } from "./window";

export function comboOf(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): string | null {
  if (["Control", "Shift", "Alt", "Meta", "Dead", "AltGraph", "CapsLock"].includes(e.key))
    return null;
  const letter = e.key.length === 1;
  const plain = letter && e.key.toLowerCase() === e.key.toUpperCase() && e.key !== " ";
  const key = e.key === " " ? "Space" : letter ? e.key.toUpperCase() : e.key;
  return [
    e.ctrlKey || e.metaKey ? "Ctrl" : "",
    e.altKey ? "Alt" : "",
    e.shiftKey && !plain ? "Shift" : "",
    key,
  ]
    .filter(Boolean)
    .join("+");
}

const SIGNS: Record<string, string> = {
  ArrowRight: "→",
  ArrowLeft: "←",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  Delete: "Del",
  Backspace: "⌫",
  PageUp: "Page ↑",
  PageDown: "Page ↓",
};
const MAC: Record<string, string> = { Ctrl: "⌘", Alt: "⌥", Shift: "⇧" };

export const keysOf = (combo: string) =>
  combo.split(/\+(?!$)/).map((k) => (system === "macOS" ? MAC[k] : undefined) ?? SIGNS[k] ?? k);
export const say = (combo: string) => keysOf(combo).join(system === "macOS" ? "" : " ");
