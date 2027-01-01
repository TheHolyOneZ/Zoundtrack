import { ArrowsClockwiseIcon, DotsSixVerticalIcon, XIcon } from "@phosphor-icons/react";
import { useLayoutEffect, useRef } from "react";
import { useRoute } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { sourceOf } from "@/lib/sources";
import { useUi } from "@/lib/ui";
import { nameOf, setFrame, useWeb } from "@/lib/web";

const W = 320;
const H = 236;

function slot(): DOMRect | null {
  for (const el of document.querySelectorAll<HTMLElement>("[data-web-slot]")) {
    const r = el.getBoundingClientRect();
    if (r.width < 200 || r.height < 199) continue;
    const box = el.closest<HTMLElement>(".side-body, .page")?.getBoundingClientRect();
    const [top, bottom] = [box?.top ?? 0, box?.bottom ?? innerHeight];
    if (r.top >= top - 4 && r.bottom <= bottom + 4) return r;
  }
  return null;
}

export function WebStage() {
  const { page, id } = useWeb();
  const song = useCurrent();
  const route = useRoute();
  const side = useUi((s) => s.side);
  const stage = useUi((s) => s.stage);
  const mini = useUi((s) => s.mini);
  const at = useUi((s) => s.webAt);
  const box = useRef<HTMLElement>(null);
  const on = !!id;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !on) return;
    let last = "";
    const place = () => {
      if (document.hidden) return;
      const r = slot();
      el.toggleAttribute("data-free", !r);
      const [w, h] = r ? [r.width, r.height] : [W, H];
      const free = at ?? [innerWidth - W - 26, innerHeight - H - 112];
      const x = r ? r.left : Math.min(innerWidth - W - 8, Math.max(8, free[0]));
      const y = r ? r.top : Math.min(innerHeight - H - 8, Math.max(44, free[1]));
      const now = `${x} ${y} ${w} ${h}`;
      if (now === last) return;
      last = now;
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    };
    place();
    let frame = 0;
    const until = performance.now() + 700;
    const follow = () => {
      place();
      if (performance.now() < until) frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    const timer = setInterval(place, 400);
    document.addEventListener("visibilitychange", place);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", place);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [on, page, side, stage, mini, at, route, song?.id]);
  if (!page) return null;
  const from = id ? nameOf(id) : "";
  return (
    <section ref={box} className="web" data-on={on || undefined} aria-label={`Player of ${from}`}>
      <header
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          const r = box.current!.getBoundingClientRect();
          const [dx, dy] = [e.clientX - r.left, e.clientY - r.top];
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.onpointermove = (m) =>
            useUi.setState({ webAt: [m.clientX - dx, m.clientY - dy] });
        }}
        onLostPointerCapture={(e) => {
          e.currentTarget.onpointermove = null;
        }}
      >
        <DotsSixVerticalIcon size={15} />
        <span>{from}</span>
        {song && song.id !== id && (
          <button type="button" onClick={() => useUi.getState().set({ choosing: song })}>
            Wrong song?
          </button>
        )}
        <button
          type="button"
          aria-label="Stop"
          onClick={() => usePlayer.getState().playing && usePlayer.getState().toggle()}
        >
          <XIcon size={13} />
        </button>
      </header>
      <iframe
        ref={setFrame}
        title={`Player of ${from}`}
        src={page}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      />
    </section>
  );
}

export function WebSlot() {
  const { id, state } = useWeb();
  const song = useCurrent();
  const stalled = usePlayer((s) => s.stalled);
  if (!id || !song) return null;
  return (
    <div className="web-place">
      <div className="web-slot" data-web-slot="" />
      <p>
        <span>
          {stalled || state === "waiting" ? "Loading from" : "Playing from"} {nameOf(id)}
        </span>
        {sourceOf(song.id) !== "youtube" && sourceOf(song.id) !== "soundcloud" && (
          <button
            type="button"
            className="link"
            onClick={() => useUi.getState().set({ choosing: song })}
          >
            <ArrowsClockwiseIcon size={14} />
            Wrong song?
          </button>
        )}
      </p>
    </div>
  );
}
