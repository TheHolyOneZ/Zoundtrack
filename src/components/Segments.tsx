import { useEffect, useRef, useState } from "react";
import { onSlow } from "@/lib/clock";
import { time } from "@/lib/format";
import { onPosition } from "@/lib/player";
import { calm } from "@/lib/stick";

const BARS = [
  "M2.2 1h7.6L8 3H4z",
  "M10.6 1.8v7.4l-.9.7L8.6 9V4z",
  "M10.6 18.2v-7.4l-.9-.7-1.1.9v5z",
  "M2.2 19h7.6L8 17H4z",
  "M1.4 18.2v-7.4l.9-.7 1.1.9v5z",
  "M1.4 1.8v7.4l.9.7L3.4 9V4z",
  "M2.8 10 4 9h4l1.2 1L8 11H4z",
];
const LIT = [
  "012345",
  "12",
  "01346",
  "01236",
  "1256",
  "02356",
  "023456",
  "012",
  "0123456",
  "012356",
];

export function Segments() {
  const [text, setText] = useState("0:00");
  useEffect(() => onPosition((at) => setText(time(at))), []);
  return (
    <span className="segments" aria-hidden="true">
      {text
        .padStart(5, " ")
        .split("")
        .map((sign, i) =>
          sign === ":" ? (
            <svg key={i} viewBox="0 0 5 20" aria-hidden="true">
              <path d="M1.5 5.6h2v2.2h-2zM1.5 12.2h2v2.2h-2z" data-on="" />
            </svg>
          ) : (
            <svg key={i} viewBox="0 0 12 20" aria-hidden="true">
              {BARS.map((d, bar) => (
                <path
                  key={d}
                  d={d}
                  data-on={(sign !== " " && LIT[Number(sign)]?.includes(`${bar}`)) || undefined}
                />
              ))}
            </svg>
          ),
        )}
    </span>
  );
}

export function Ticker({ children }: { children: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const line = box.current;
    if (!line) return;
    const watch = new ResizeObserver(() => {
      const one = line.firstElementChild;
      if (one) setLong(one.getBoundingClientRect().width > line.clientWidth);
    });
    watch.observe(line);
    if (line.firstElementChild) watch.observe(line.firstElementChild);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const line = box.current;
    if (!line || !long || calm()) return;
    let at = -40;
    const stop = onSlow((seconds) => {
      const one = line.firstElementChild as HTMLElement | null;
      if (!one) return;
      at += seconds * 34;
      if (at > one.offsetWidth) at -= one.offsetWidth;
      const way = `translateX(${-Math.max(0, Math.round(at))}px)`;
      for (const part of line.children) (part as HTMLElement).style.transform = way;
    });
    return () => {
      stop();
      for (const part of line.children) (part as HTMLElement).style.transform = "";
    };
  }, [long]);
  return (
    <span ref={box} className="ticker" title={children} data-long={long || undefined}>
      <span>{children}</span>
      {long && <span aria-hidden="true">{children}</span>}
    </span>
  );
}
