type Tell = (seconds: number) => void;
const all = new Set<Tell>();
const RATE = 14;
let timer = 0;
let last = 0;

export function onSlow(tell: Tell) {
  all.add(tell);
  if (!timer) {
    last = performance.now();
    timer = window.setInterval(() => {
      const now = performance.now();
      const step = Math.min(0.15, (now - last) / 1000);
      last = now;
      if (!document.hidden) for (const t of all) t(step);
    }, 1000 / RATE);
  }
  return () => {
    all.delete(tell);
    if (all.size) return;
    clearInterval(timer);
    timer = 0;
  };
}
