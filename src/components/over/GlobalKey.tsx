import { PencilSimpleIcon } from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";
import { globalKeyOf, printed } from "@/lib/global-key";
import { chooseKeys, useOverlay } from "@/lib/overlay";
import { useUi } from "@/lib/ui";
import { inApp } from "@/lib/window";

export function useKeyWords(): { text: string; good: boolean } {
  const { key, byDesktop } = useOverlay();
  switch (key.is) {
    case "off":
      return { text: "Press it and then the keys you want", good: true };
    case "asking":
      return { text: byDesktop ? "Your desktop asks you for a yes" : "One moment", good: true };
    case "taken":
      return {
        text: `${key.by ?? "Another program"} has these keys. Press here and take others`,
        good: false,
      };
    case "refused":
      return {
        text: "Your desktop was told no. Switch it on again to be asked again",
        good: false,
      };
    case "impossible":
      return {
        text: "This desktop gives no keys to programs. Make a shortcut in its own settings that runs: zoundtrack --overlay",
        good: false,
      };
    case "ready":
      if (byDesktop && !key.keys)
        return {
          text: "Your desktop has no keys for it yet. Press here and take some",
          good: false,
        };
      return { text: "Works everywhere, also in games. Press the keys to change them", good: true };
  }
}

export function GlobalKey({ large }: { large?: boolean }) {
  const { key, byDesktop } = useOverlay();
  const wanted = useUi((s) => s.overlayKeys);
  const [asking, setAsking] = useState(false);
  const [held, setHeld] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);

  useEffect(() => {
    if (!asking) return;
    setWrong(null);
    const listens = (on: boolean) => inApp && invoke("hotkey_listen", { on }).catch(() => {});
    listens(true);
    let logo = false;
    const press = async (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (/^(Meta|OS)/.test(e.code) || ["Meta", "Super", "OS"].includes(e.key))
        logo = e.type === "keydown";
      if (e.key === "Escape") return setAsking(false);
      const { key, code, ctrlKey, altKey, shiftKey } = e;
      const pressed = { key, code, ctrlKey, altKey, shiftKey, metaKey: e.metaKey || logo };
      setHeld(
        [
          e.ctrlKey && "Ctrl",
          e.altKey && "Alt",
          e.shiftKey && "Shift",
          pressed.metaKey && "Super",
        ].filter((k) => k !== false),
      );
      if (e.type === "keyup") return;
      const heard = globalKeyOf(pressed);
      if (heard.is === "waiting") return;
      if (heard.is === "wrong") return setWrong(heard.why);
      setAsking(false);
      setWrong(await chooseKeys(heard.keys));
    };
    const away = () => setAsking(false);
    window.addEventListener("keydown", press, true);
    window.addEventListener("keyup", press, true);
    window.addEventListener("pointerdown", away);
    window.addEventListener("blur", away);
    const same = inApp ? listen("hotkey-same", away) : null;
    return () => {
      listens(false);
      setHeld([]);
      window.removeEventListener("keydown", press, true);
      window.removeEventListener("keyup", press, true);
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("blur", away);
      same?.then((off) => off());
    };
  }, [asking]);

  useEffect(() => {
    if (!wrong || asking) return;
    const timer = setTimeout(() => setWrong(null), 7000);
    return () => clearTimeout(timer);
  }, [wrong, asking]);

  const shown = byDesktop && key.is === "ready" ? (key.keys?.split("+") ?? []) : printed(wanted);
  const caps = (all: string[]) => all.map((k) => <kbd key={k}>{k}</kbd>);
  return (
    <span className="global-key" data-large={large || undefined}>
      {wrong && <small role="alert">{wrong}</small>}
      <button
        type="button"
        data-asking={asking || undefined}
        aria-label={`${shown.join(" ")}. Press to change.`}
        disabled={key.is === "asking"}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setAsking(!asking)}
      >
        {asking ? (
          held.length ? (
            <>
              {caps(held)}
              <i />
            </>
          ) : (
            "Press the new keys"
          )
        ) : shown.length ? (
          caps(shown)
        ) : (
          <span className="keys-none">None yet</span>
        )}
        {!asking && <PencilSimpleIcon size={large ? 20 : 14} />}
      </button>
    </span>
  );
}
