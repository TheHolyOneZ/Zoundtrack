import { type RefObject, useLayoutEffect, useState } from "react";
import { sungAt, useOffsets, type Verse } from "@/lib/lyrics";
import { usePlayer } from "@/lib/player";

export interface Beat {
  element: Element;
  frames: Keyframe[];
  after: number;
  length: number;
  easing?: string;
}

export function useBeats(
  box: RefObject<HTMLElement | null>,
  verse: Verse | undefined,
  song: string | undefined,
  active: boolean,
  make: (box: HTMLElement, verse: Verse) => Beat[],
) {
  const [round, setRound] = useState(0);
  useLayoutEffect(() => {
    if (!active || !box.current) return;
    let first = true;
    const watch = new ResizeObserver(() => {
      if (!first) setRound((r) => r + 1);
      first = false;
    });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [active, box]);
  useLayoutEffect(() => {
    if (!active || !box.current || !verse) return;
    const all = make(box.current, verse).map(({ element, frames, after, length, easing }) => {
      const animation = element.animate(frames, {
        delay: after * 1000,
        duration: Math.max(1, length * 1000),
        fill: "both",
        easing: easing ?? "linear",
      });
      animation.pause();
      return { animation, end: (after + length) * 1000 };
    });
    const follow = () => {
      const { playing } = usePlayer.getState();
      const now = (sungAt(song) - verse.at) * 1000;
      for (const { animation, end } of all) {
        animation.currentTime = Math.min(now, end);
        if (playing && now < end) animation.play();
        else animation.pause();
      }
    };
    follow();
    const stops = [usePlayer.subscribe(follow), useOffsets.subscribe(follow)];
    return () => {
      for (const stop of stops) stop();
      for (const { animation } of all) animation.cancel();
    };
  }, [active, verse, song, round]);
}

const lengthOf = (verse: Verse, i: number) =>
  Math.max(0.12, (verse.words[i + 1]?.at ?? verse.end) - verse.words[i].at);

export const fill = (box: HTMLElement, verse: Verse): Beat[] => {
  const sing = box.closest<HTMLElement>("[data-sing]")?.dataset.sing;
  return [...box.querySelectorAll(".word")].flatMap((word, i) => {
    const after = verse.words[i].at - verse.at;
    const length = lengthOf(verse, i);
    const bright = word.querySelector(".bright")!;
    if (sing === "pop")
      return [
        {
          element: bright,
          frames: [
            { maskPosition: "0% 0", opacity: 0 },
            { maskPosition: "0% 0", opacity: 1 },
          ],
          after: after - 0.04,
          length: 0.1,
        },
        {
          element: word,
          frames: [
            { transform: "none" },
            { transform: "translateY(-0.1em) scale(1.09)", offset: 0.3 },
            { transform: "translateY(-0.03em) scale(1)" },
          ],
          after: after - 0.04,
          length: 0.42,
          easing: "cubic-bezier(0.3, 0, 0.3, 1)",
        },
      ];
    const beats: Beat[] = [
      {
        element: bright,
        frames: [{ maskPosition: "100% 0" }, { maskPosition: "0% 0" }],
        after,
        length,
      },
      {
        element: word,
        frames: [{ transform: "translateY(0)" }, { transform: "translateY(-0.05em)" }],
        after,
        length: Math.max(0.4, length),
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      },
    ];
    if (sing === "glow" || (length > 0.9 && verse.exact))
      beats.push({
        element: word,
        frames: [
          { textShadow: "0 0 0 transparent" },
          {
            textShadow:
              "0 0 0.42em color-mix(in srgb, var(--halo, var(--accent)) 75%, transparent)",
          },
          { textShadow: "0 0 0 transparent" },
        ],
        after: after + 0.15,
        length: length + 0.5,
      });
    return beats;
  });
};

export function Words({ verse }: { verse: Verse }) {
  return verse.words.map((word, i) => (
    <span key={i} className="word">
      {word.text}
      <span className="bright" aria-hidden="true">
        {word.text}
      </span>
    </span>
  ));
}
