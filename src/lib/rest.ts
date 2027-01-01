import { useUi } from "./ui";
import { inApp, onFocus } from "./window";

const PATIENCE = 1500;
const all = new Set<(resting: boolean) => void>();
let resting = false;
let focused = true;
let timer = 0;

export const isResting = () => resting;
export function onRest(tell: (resting: boolean) => void) {
  all.add(tell);
  return () => void all.delete(tell);
}

function change(to: boolean) {
  if (to === resting) return;
  resting = to;
  document.documentElement.toggleAttribute("data-rest", to);
  for (const tell of all) tell(to);
}

const seen = () => {
  const { mini, stage, restless } = useUi.getState();
  return !document.hidden && (focused || mini || stage || restless);
};

function look() {
  clearTimeout(timer);
  if (seen()) return change(false);
  if (document.hidden) return change(true);
  timer = window.setTimeout(() => change(!seen()), PATIENCE);
}

export function watchRest() {
  const stops = [
    useUi.subscribe((now, old) => {
      if (now.mini !== old.mini || now.stage !== old.stage || now.restless !== old.restless) look();
    }),
  ];
  if (inApp)
    stops.push(
      onFocus((now) => {
        focused = now;
        look();
      }),
    );
  document.addEventListener("visibilitychange", look);
  look();
  return () => {
    clearTimeout(timer);
    for (const stop of stops) stop();
    document.removeEventListener("visibilitychange", look);
  };
}
