import { listen } from "@tauri-apps/api/event";
import { inApp } from "./window";

const leavers = new Set<() => void>();
const left = () => {
  for (const leave of leavers) leave();
};
let at = { x: 0, y: 0 };
const leftUnheard = () => {
  const under = document.elementFromPoint(at.x, at.y);
  const how = { bubbles: true, clientX: at.x, clientY: at.y, relatedTarget: null };
  under?.dispatchEvent(new PointerEvent("pointerout", { ...how, pointerType: "mouse" }));
  under?.dispatchEvent(new MouseEvent("mouseout", how));
  left();
};
let installed = false;

export function onLeave(leave: () => void) {
  if (!installed) {
    installed = true;
    const root = document.documentElement;
    root.addEventListener("pointerleave", left);
    window.addEventListener("blur", left);
    if (!inApp) return add(leave);
    const move = (e: PointerEvent) => {
      at = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("pointermove", move, { passive: true });
    listen("hand-left", leftUnheard);
  }
  return add(leave);
}

function add(leave: () => void) {
  leavers.add(leave);
  return () => {
    leavers.delete(leave);
  };
}
