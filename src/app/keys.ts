import { useEffect } from "react";
import { placesNow } from "@/components/arranged";
import { songMenu } from "@/components/songMenu";
import { menuAt } from "@/components/ui";
import { useExtensions } from "@/ext/host";
import { ACTIONS, keyFor } from "@/lib/actions";
import { comboOf } from "@/lib/combo";
import { louder } from "@/lib/louder";
import { useNav } from "@/lib/nav";
import { current, usePlayer } from "@/lib/player";
import { resetLook } from "@/lib/reset";
import { selectNone, useSelected } from "@/lib/select";
import { useUi } from "@/lib/ui";

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && el.matches("input, textarea, select, [contenteditable]");

const busy = () => {
  const s = useUi.getState();
  return !!(
    s.mixing ||
    s.keeping ||
    s.prompt ||
    s.choosing ||
    s.opened ||
    s.hub ||
    s.several ||
    s.details ||
    s.linking ||
    useExtensions.getState().asking
  );
};

function closeLast() {
  const { stage, mini, equalizer, set } = useUi.getState();
  if (mini) set({ mini: false });
  else if (stage) set({ stage: false });
  else if (equalizer) set({ equalizer: false });
  else if (useSelected.getState().list) selectNone();
  else return false;
  return true;
}

export function useKeys() {
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const { trail, here, go } = useNav.getState();
      if (["connect", "setup"].includes(trail[here].at) || useUi.getState().passing) return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === "Digit0") {
        e.preventDefault();
        return resetLook();
      }
      const combo = comboOf(e);
      if (!combo) return;
      const { keys: own, search, stage, mini } = useUi.getState();
      const action = ACTIONS.find((a) => keyFor(a, own) === combo);
      if (action?.id === "search" && !busy()) {
        e.preventDefault();
        return action.run();
      }
      if (search || busy() || typing(e.target)) return;
      if (combo === "Escape") return closeLast() && e.preventDefault();
      if (!action) {
        const place = /^[1-9]$/.test(combo) && !stage && !mini && placesNow()[Number(combo) - 1];
        if (place) {
          e.preventDefault();
          go(place.route);
        }
        return;
      }
      const on = e.target as HTMLElement;
      if (combo === "Space" && on.closest("button, [role=switch], summary")) return;
      if (combo.includes("Arrow") && on.closest("[role=slider]")) return;
      e.preventDefault();
      action.run();
    };
    const side = (e: MouseEvent) => {
      if (e.button === 3) useNav.getState().back();
      if (e.button === 4) useNav.getState().forward();
    };
    const noBrowserMenu = (e: MouseEvent) => {
      if (typing(e.target)) return;
      e.preventDefault();
      const song = current();
      const name = (e.target as HTMLElement).closest?.(
        '[class$="-song"], .amp-ticker, .free-title',
      );
      if (song && name) menuAt(() => songMenu([song], usePlayer.getState().toggle))(e);
    };
    const wheel = (e: WheelEvent) => {
      const on = e.target as HTMLElement;
      const row = on.closest(".places, .piano, .poster nav, .guided-list");
      if (row && row.scrollWidth > row.clientWidth + 1) {
        if (!e.deltaX) row.scrollLeft += e.deltaY;
        return;
      }
      if (!on.closest('[aria-label="Player"], .free-box:not([data-holds])')) return;
      if (on.closest(".volume, .knob, .side-body, .free-names, .rail-lists, .free-panel")) return;
      if (e.deltaY) louder(-Math.sign(e.deltaY) * 0.04);
    };
    window.addEventListener("keydown", press);
    window.addEventListener("mouseup", side);
    window.addEventListener("contextmenu", noBrowserMenu);
    window.addEventListener("wheel", wheel, { passive: true });
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("mouseup", side);
      window.removeEventListener("contextmenu", noBrowserMenu);
      window.removeEventListener("wheel", wheel);
    };
  }, []);
}
