import { onLeave } from "./hand";
import { calm } from "./stick";

export function installTilt() {
  let now: HTMLElement | null = null;
  let frame = 0;
  let at = { x: 0, y: 0 };
  const draw = () => {
    frame = 0;
    if (!now) return;
    const r = now.parentElement!.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (at.x - r.left) / r.width)) - 0.5;
    const y = Math.min(1, Math.max(0, (at.y - r.top) / r.height)) - 0.5;
    const far = Number(now.dataset.tilt || 9);
    now.style.transform = `perspective(700px) rotateX(${(-y * far * 2).toFixed(2)}deg) rotateY(${(x * far * 2).toFixed(2)}deg) scale(1.025)`;
    const glare = now.querySelector<HTMLElement>(".glare");
    if (glare)
      glare.style.transform = `translate(${(x * 90).toFixed(1)}%, ${(y * 90).toFixed(1)}%)`;
  };
  const leave = () => {
    if (!now) return;
    now.style.transform = "";
    delete now.dataset.tilted;
    now = null;
  };
  const move = (e: PointerEvent) => {
    const over = (e.target as Element).closest?.<HTMLElement>("[data-tilts]");
    const el = over?.querySelector<HTMLElement>("[data-tilt]") ?? null;
    if (el !== now) {
      leave();
      if (!el || e.pointerType === "touch" || calm()) return;
      now = el;
      el.dataset.tilted = "";
    }
    if (!now) return;
    at = { x: e.clientX, y: e.clientY };
    if (!frame) frame = requestAnimationFrame(draw);
  };
  window.addEventListener("pointermove", move, { passive: true });
  const stay = onLeave(leave);
  return () => {
    window.removeEventListener("pointermove", move);
    stay();
    cancelAnimationFrame(frame);
    leave();
  };
}
