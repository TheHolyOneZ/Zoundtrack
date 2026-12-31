import { flushSync } from "react-dom";
import { calm } from "./stick";
import { useUi } from "./ui";

type Clothes = Partial<Pick<ReturnType<typeof useUi.getState>, "theme" | "own" | "mood">>;

export function wear(clothes: Clothes, from: Element) {
  const root = document.documentElement;
  const scrolled = document.querySelector(".page")?.scrollTop ?? 0;
  const change = () => {
    flushSync(() => useUi.getState().set(clothes));
    document.querySelector(".page")?.scrollTo(0, scrolled);
  };
  if (calm() || !document.startViewTransition) return change();
  const { left, top, width, height } = from.getBoundingClientRect();
  const [x, y] = [left + width / 2, top + height / 2];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty("--wear-at", `${x}px ${y}px`);
  root.style.setProperty("--wear-far", `${Math.ceil(far)}px`);
  root.toggleAttribute("data-wearing", true);
  document
    .startViewTransition(change)
    .finished.catch(() => {})
    .finally(() => root.removeAttribute("data-wearing"));
}
