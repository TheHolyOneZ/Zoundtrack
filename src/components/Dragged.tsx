import { useLayoutEffect, useRef } from "react";
import { point, useDrag } from "@/lib/drag";
import { count } from "@/lib/format";
import { Cover } from "./Cover";

export function Dragged() {
  const { load, word } = useDrag();
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!load) return;
    point.tell = () => {
      const el = box.current;
      if (!el) return;
      const left = point.x > innerWidth - 270;
      el.toggleAttribute("data-left", left);
      el.style.transform = `translate(${point.x}px, ${point.y}px)`;
    };
    point.tell();
    return () => {
      point.tell = () => {};
    };
  }, [load]);
  if (!load) return null;
  const many = Array.isArray(load.songs) ? load.songs.length : load.count;
  const covers = load.covers.slice(0, 3);
  return (
    <div ref={box} className="dragged" aria-hidden="true">
      <span className="dragged-pile">
        {covers.map((cover, i) => (
          <Cover key={i} src={cover} size={46} />
        ))}
        {!!many && many > 1 && <em>{many > 999 ? "999+" : many}</em>}
      </span>
      <span className="dragged-word glass-live" data-on={word ? "" : undefined}>
        <b>{load.title}</b>
        <small>
          {word ??
            (many && many > 1 && load.title !== count(many, "song")
              ? count(many, "song")
              : "Drop on a playlist or the queue")}
        </small>
      </span>
    </div>
  );
}
