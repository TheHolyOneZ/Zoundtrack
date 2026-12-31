import { keysOf } from "./combo";

const NAMED = /^(F([1-9]|1[0-2])|Insert|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|Space)$/;
const SYSTEM = new Set([
  "Alt+F4",
  "Alt+Space",
  "Ctrl+Alt+Home",
  "Ctrl+KeyC",
  "Ctrl+KeyV",
  "Ctrl+KeyX",
  "Ctrl+KeyZ",
  "Ctrl+KeyA",
  "Ctrl+KeyS",
]);

type Pressed = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">;
export type Heard = { is: "waiting" } | { is: "wrong"; why: string } | { is: "keys"; keys: string };

export function globalKeyOf(e: Pressed): Heard {
  if (
    ["Control", "Alt", "Shift", "Meta", "Super", "OS", "AltGraph", "Dead", "CapsLock"].includes(
      e.key,
    )
  )
    return { is: "waiting" };
  const name = /^[a-z]$/i.test(e.key)
    ? `Key${e.key.toUpperCase()}`
    : /^[0-9]$/.test(e.key)
      ? `Digit${e.key}`
      : /^Digit\d$/.test(e.code) || NAMED.test(e.code)
        ? e.code
        : null;
  if (!name) return { is: "wrong", why: "Take a letter, a number, an arrow or F1 to F12." };
  const held = [
    e.ctrlKey && "Ctrl",
    e.altKey && "Alt",
    e.shiftKey && "Shift",
    e.metaKey && "Super",
  ].filter(Boolean);
  const free = /^(F\d+|Insert)$/.test(name);
  if (!free && (held.length === 0 || (held.length === 1 && held[0] === "Shift")))
    return { is: "wrong", why: "Hold Ctrl or Alt as well, or the key is gone for your game." };
  const keys = [...held, name].join("+");
  if (SYSTEM.has(keys)) return { is: "wrong", why: "Every program needs this one." };
  return { is: "keys", keys };
}

export const printed = (keys: string) =>
  keysOf(
    keys
      .split("+")
      .map((k) => k.replace(/^(Key|Digit)/, ""))
      .join("+"),
  );
