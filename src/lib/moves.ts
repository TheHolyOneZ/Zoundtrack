import { calm } from "./stick";

const SPRING = "linear(0, .17 7%, .8 21%, 1.06 30%, 1.13 37%, 1.1 45%, .99 60%, .98 70%, 1)";
const OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

const MOVES: Record<string, [Keyframe[], KeyframeAnimationOptions]> = {
  next: [
    [
      { translate: "0 0", opacity: 1 },
      { translate: "11px 0", opacity: 0, offset: 0.42 },
      { translate: "-11px 0", opacity: 0, offset: 0.43 },
      { translate: "0 0", opacity: 1 },
    ],
    { duration: 300, easing: OUT },
  ],
  previous: [
    [
      { translate: "0 0", opacity: 1 },
      { translate: "-11px 0", opacity: 0, offset: 0.42 },
      { translate: "11px 0", opacity: 0, offset: 0.43 },
      { translate: "0 0", opacity: 1 },
    ],
    { duration: 300, easing: OUT },
  ],
  turn: [[{ rotate: "0deg" }, { rotate: "180deg" }], { duration: 560, easing: SPRING }],
  flip: [
    [
      { transform: "perspective(90px) rotateX(0)" },
      { transform: "perspective(90px) rotateX(360deg)" },
    ],
    { duration: 620, easing: SPRING },
  ],
  sing: [
    [
      { rotate: "0deg" },
      { rotate: "-17deg" },
      { rotate: "13deg" },
      { rotate: "-6deg" },
      { rotate: "0deg" },
    ],
    { duration: 460, easing: "ease-out" },
  ],
  fall: [
    [
      { translate: "0 -7px", opacity: 0 },
      { translate: "0 0", opacity: 1 },
    ],
    { duration: 380, easing: SPRING },
  ],
  hop: [
    [
      { scale: "1 1", translate: "0 0" },
      { scale: "1.14 0.78", translate: "0 2px" },
      { scale: "0.92 1.12", translate: "0 -3px" },
      { scale: "1 1", translate: "0 0" },
    ],
    { duration: 420, easing: "ease-out" },
  ],
  beat: [
    [{ scale: "1" }, { scale: "0.8" }, { scale: "1.2" }, { scale: "1" }],
    { duration: 400, easing: "ease-out" },
  ],
  gear: [[{ rotate: "0deg" }, { rotate: "120deg" }], { duration: 700, easing: SPRING }],
  shake: [
    [
      { translate: "0 0" },
      { translate: "-2.5px 0" },
      { translate: "2.5px 0" },
      { translate: "-1px 0" },
      { translate: "0 0" },
    ],
    { duration: 300, easing: "ease-out" },
  ],
};

export function installMoves() {
  const press = (e: MouseEvent) => {
    const button = (e.target as Element).closest?.<HTMLButtonElement>("[data-move]");
    const move = MOVES[button?.dataset.move ?? ""];
    const icon = button?.querySelector("svg:not(.slime)");
    if (!move || !icon || button?.disabled || calm()) return;
    for (const old of icon.getAnimations()) if (old.id === "move") old.cancel();
    icon.animate(move[0], { ...move[1], id: "move" });
  };
  window.addEventListener("click", press, true);
  return () => window.removeEventListener("click", press, true);
}
