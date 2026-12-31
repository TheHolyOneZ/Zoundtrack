import { onLeave } from "./hand";
import { Drops, type Home, outline, Wanderer } from "./slime";

const SVG = "http://www.w3.org/2000/svg";
const OPEN = '[aria-current="page"], [data-state="active"]';

interface Live {
  box: HTMLElement;
  slime: Drops | Wanderer;
  parts: HTMLElement[];
  skin: SVGPathElement;
  core: SVGPathElement | null;
  art: SVGSVGElement | null;
  pushed: { x: number; y: number };
}
const live = new Map<HTMLElement, Live>();
let hand: { x: number; y: number } | null = null;
let frame = 0;
let last = 0;

const pace = () => Number(document.documentElement.dataset.pace ?? 1);

export const calm = () =>
  document.documentElement.dataset.motion === "calm" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

function homeOf(el: HTMLElement, box: HTMLElement): Home {
  let [x, y] = [el.offsetWidth / 2, el.offsetHeight / 2];
  for (let at: HTMLElement | null = el; at && at !== box; at = at.offsetParent as HTMLElement) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  const more = Number(el.dataset.grow ?? 0);
  return { x, y, w: el.offsetWidth / 2 + more, h: el.offsetHeight / 2 + more };
}

function measure(l: Live) {
  const { box, slime } = l;
  if (box.dataset.slime === "") {
    const [w, h] = [box.offsetWidth / 2, box.offsetHeight / 2];
    (slime as Drops).place([{ x: w, y: h, w, h }]);
    return;
  }
  const buttons = [...box.querySelectorAll<HTMLElement>("button")];
  l.parts = buttons.filter((b) => b.offsetWidth > 0 && !(b as HTMLButtonElement).disabled);
  const homes = l.parts.map((b) => homeOf(b, box));
  if (slime instanceof Drops) slime.place(homes);
  else {
    slime.place(
      homes,
      l.parts.findIndex((b) => b.matches(OPEN)),
    );
  }
}

function handIn({ box, pushed }: Live) {
  if (!hand) return null;
  const r = box.getBoundingClientRect();
  return {
    x: hand.x - (r.left + r.width / 2 - pushed.x) + box.offsetWidth / 2,
    y: hand.y - (r.top + r.height / 2 - pushed.y) + box.offsetHeight / 2,
  };
}

function start(box: HTMLElement) {
  const kind = box.dataset.slime;
  const slime = kind === "row" ? new Wanderer() : new Drops();
  let skin = kind === "drops" ? box.querySelector<SVGPathElement>("[data-skin]") : null;
  const core = kind === "drops" ? box.querySelector<SVGPathElement>("[data-core]") : null;
  let art: SVGSVGElement | null = null;
  if (!skin) {
    art = document.createElementNS(SVG, "svg");
    art.setAttribute("class", "slime");
    art.setAttribute("aria-hidden", "true");
    skin = document.createElementNS(SVG, "path");
    art.append(skin);
    box.append(art);
  }
  const l: Live = { box, slime, parts: [], skin, core, art, pushed: { x: 0, y: 0 } };
  measure(l);
  box.dataset.slimed = "";
  live.set(box, l);
  return l;
}

function stop(l: Live) {
  live.delete(l.box);
  delete l.box.dataset.slimed;
  l.box.style.translate = "";
  for (const part of l.parts) part.style.translate = "";
  l.art?.remove();
  if (!l.art) draw(l);
}

const push = (el: HTMLElement, x: number, y: number) => {
  el.style.translate =
    Math.abs(x) + Math.abs(y) < 0.05 ? "" : `${x.toFixed(2)}px ${y.toFixed(2)}px`;
};

function draw(l: Live) {
  const { slime, box } = l;
  if (box.dataset.slime === "") {
    const { x, y } = (slime as Drops).middle(0);
    l.pushed = { x: x - slime.homes[0].x, y: y - slime.homes[0].y };
    push(box, l.pushed.x, l.pushed.y);
    l.skin.setAttribute("d", outline(slime.shapes(), 14));
    l.art?.style.setProperty("translate", `${-l.pushed.x}px ${-l.pushed.y}px`);
    return;
  }
  const soft = Number(box.dataset.soft ?? 14);
  l.skin.setAttribute("d", outline(slime.shapes(), soft));
  if (slime instanceof Drops) {
    const main = l.parts.findIndex((p) => "main" in p.dataset);
    if (l.core && main >= 0) {
      const inset = Number(box.dataset.inset ?? 5);
      l.core.setAttribute("d", outline(slime.shapes(main, inset), 12));
    }
    l.parts.forEach((part, i) => {
      const at = slime.middle(i);
      push(part, at.x - slime.homes[i].x, at.y - slime.homes[i].y);
    });
  } else {
    l.parts.forEach((part, i) => {
      const { x, y } = slime.shift(i);
      push(part, x, y);
    });
  }
}

let count = 0;
function tick(now: number) {
  const seconds = Math.min(0.06, (now - last) / 1000);
  last = now;
  count++;
  for (const l of [...live.values()]) {
    if (!l.box.isConnected) {
      live.delete(l.box);
      continue;
    }
    if (count % 8 === 0) measure(l);
    l.slime.move(handIn(l));
    const busy = l.slime.step(seconds * pace());
    draw(l);
    if (!busy && l.slime.held < 0) stop(l);
  }
  frame = live.size ? requestAnimationFrame(tick) : 0;
}

function wake() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

export function pour(box: HTMLElement | null) {
  if (!box || live.has(box)) return;
  const l: Live = {
    box,
    slime: new Drops(),
    parts: [],
    skin: box.querySelector<SVGPathElement>("[data-skin]")!,
    core: box.querySelector<SVGPathElement>("[data-core]"),
    art: null,
    pushed: { x: 0, y: 0 },
  };
  l.parts = [...box.querySelectorAll<HTMLElement>("button")];
  l.slime.place(l.parts.map((b) => homeOf(b, box)));
  draw(l);
}

export function installSlime() {
  const over = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    hand = { x: e.clientX, y: e.clientY };
    const box = (e.target as Element).closest?.<HTMLElement>("[data-slime]");
    if (!box || live.has(box) || calm() || (box as HTMLButtonElement).disabled) return;
    const { theme } = document.documentElement.dataset;
    if (theme !== "room" && !box.closest(".stage")) return;
    start(box);
    wake();
  };
  const move = (e: PointerEvent) => {
    hand = { x: e.clientX, y: e.clientY };
  };
  const away = () => {
    hand = null;
  };
  const pressed = (e: PointerEvent) => {
    const box = (e.target as Element).closest?.<HTMLElement>("[data-slime]");
    const l = box && live.get(box);
    if (!l || !(l.slime instanceof Drops)) return;
    const at =
      box.dataset.slime === "" ? 0 : l.parts.findIndex((p) => p.contains(e.target as Node));
    if (at >= 0) l.slime.press(at);
  };
  const released = () => {
    for (const { slime } of live.values()) if (slime instanceof Drops) slime.release();
  };
  const root = document.documentElement;
  root.addEventListener("pointerover", over);
  window.addEventListener("pointermove", move, { passive: true });
  const stay = onLeave(away);
  window.addEventListener("pointerdown", pressed);
  window.addEventListener("pointerup", released);
  window.addEventListener("pointercancel", released);
  return () => {
    root.removeEventListener("pointerover", over);
    window.removeEventListener("pointermove", move);
    stay();
    window.removeEventListener("pointerdown", pressed);
    window.removeEventListener("pointerup", released);
    window.removeEventListener("pointercancel", released);
    cancelAnimationFrame(frame);
    frame = 0;
    for (const l of [...live.values()]) stop(l);
  };
}
