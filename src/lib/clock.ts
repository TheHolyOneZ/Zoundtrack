import { isResting, onRest } from "./rest";

type Tell = (seconds: number) => void;

function clock(rate: number, longest: number, settle: number) {
  const all = new Set<Tell>();
  let timer = 0;
  let last = 0;
  let flow = isResting() ? 0 : 1;
  const stop = () => {
    clearInterval(timer);
    timer = 0;
  };
  const tick = () => {
    const now = performance.now();
    const step = Math.min(longest, (now - last) / 1000);
    last = now;
    const rest = isResting();
    flow = Math.min(1, Math.max(0, flow + (rest ? -step : step) / settle));
    if (rest && (document.hidden || flow === 0)) {
      flow = 0;
      return stop();
    }
    if (document.hidden) return;
    const eased = flow * flow * (3 - 2 * flow);
    for (const tell of all) tell(step * eased);
  };
  const go = () => {
    if (timer || !all.size || isResting()) return;
    last = performance.now();
    timer = window.setInterval(tick, 1000 / rate);
  };
  onRest(go);
  return (tell: Tell) => {
    all.add(tell);
    go();
    return () => {
      all.delete(tell);
      if (!all.size) stop();
    };
  };
}

export const onSlow = clock(14, 0.15, 0.9);
export const onQuick = clock(30, 0.1, 0.9);
