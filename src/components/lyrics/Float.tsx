import { type CSSProperties, type RefObject, useLayoutEffect, useRef } from "react";
import { type FloatLook, floatStyle } from "@/lib/float";
import { type Verse, versesOf } from "@/lib/lyrics";
import { names } from "@/lib/names";
import type { Lyrics, Song } from "@/lib/types";
import { useNow } from "./Flow";
import { fill, useBeats, Words } from "./Sung";

function useFit(box: RefObject<HTMLElement | null>, what: string) {
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let live = true;
    const shrink = () => {
      if (!live) return;
      el.style.fontSize = "";
      const { fontSize, lineHeight } = getComputedStyle(el);
      const row = Number.parseFloat(lineHeight) / Number.parseFloat(fontSize);
      let now = Number.parseFloat(fontSize);
      while (
        now > 14 &&
        (el.scrollWidth > el.clientWidth + 1 || el.clientHeight > now * row * 2.2)
      ) {
        now *= 0.94;
        el.style.fontSize = `${now}px`;
      }
    };
    shrink();
    document.fonts.ready.then(shrink);
    return () => {
      live = false;
    };
  }, [what]);
}

const said = (verse: Verse | undefined) => (verse && !verse.gap ? verse.text : "");

export function Float({
  song,
  lyrics,
  look,
  size,
  accent,
}: {
  song: Song;
  lyrics: Lyrics | null;
  look: FloatLook;
  size: number;
  accent: string;
}) {
  const verses = versesOf(lyrics, song);
  const now = useNow(verses, song.id);
  const verse = verses[now];
  const box = useRef<HTMLParagraphElement>(null);
  const name = !verse || verse.gap;
  useBeats(box, verse, song.id, !name, fill);
  useFit(box, `${name ? song.title : verse.text} ${size} ${look.font} ${look.back} ${look.edge}`);
  const next = said(verses[now + 1]);
  return (
    <div
      className="float-lines"
      data-back={look.back}
      data-edge={look.edge}
      data-align={look.align}
      data-sing={look.sing}
      style={floatStyle(look, size, accent) as CSSProperties}
    >
      {look.lines > 2 && !name && (
        <p key={`b${now}`} className="float-other float-before" dir="auto">
          {said(verses[now - 1])}
        </p>
      )}
      <p key={name ? "name" : now} ref={box} className="float-now" dir="auto">
        {name ? song.title : <Words verse={verse} />}
      </p>
      {(look.lines > 1 || name) && (
        <p key={name ? "by" : `n${now}`} className="float-other" dir="auto">
          {name ? names(song.artists) : next}
        </p>
      )}
    </div>
  );
}
