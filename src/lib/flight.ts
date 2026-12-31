import { coverAt } from "./cover";

let last: { src: string; from: DOMRect; at: number } | null = null;

export function takeOff(from: Element | null | undefined, src: string | null) {
  last =
    from && src
      ? { src: coverAt(src, 1), from: from.getBoundingClientRect(), at: performance.now() }
      : null;
}

export function land(el: HTMLElement | null, src: string | null) {
  const start = last;
  last = null;
  if (!el || !src || !start || start.src !== coverAt(src, 1)) return;
  if (performance.now() - start.at > 400) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const to = el.getBoundingClientRect();
  const x = start.from.left - to.left;
  const y = start.from.top - to.top;
  el.animate(
    [
      { transform: `translate(${x}px, ${y}px) scale(${start.from.width / to.width})` },
      { transform: "none" },
    ],
    { duration: 420, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
  );
}
