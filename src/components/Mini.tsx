import { ArrowsOutSimpleIcon, SkipBackIcon, SkipForwardIcon, XIcon } from "@phosphor-icons/react";
import { type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { coverAt } from "@/lib/cover";
import { useLyrics, versesOf } from "@/lib/lyrics";
import { names } from "@/lib/names";
import { onPosition, useCurrent, usePlayer } from "@/lib/player";
import type { Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { useWeb } from "@/lib/web";
import { miniWindow, windowKeys } from "@/lib/window";
import { Like } from "./Like";
import { useNow } from "./lyrics/Flow";
import { PlayPause } from "./PlayPause";

const R = 131;
const AROUND = 2 * Math.PI * R;

function Words({ song }: { song: Song }) {
  const loaded = useLyrics(song);
  const verses = versesOf(loaded.is === "ready" ? loaded.data : null, song);
  const now = useNow(verses, song.id);
  const verse = verses[now];
  const line = verse && !verse.gap ? verse.text : names(song.artists);
  return (
    <span key={line} className="disc-line" dir="auto">
      {line}
    </span>
  );
}

function Ring({ song }: { song: Song | undefined }) {
  const seconds = song?.seconds ?? 0;
  const done = useRef<SVGCircleElement>(null);
  const box = useRef<SVGSVGElement>(null);
  const held = useRef<number | null>(null);
  const show = (part: number) => {
    const el = done.current;
    if (el) el.style.strokeDashoffset = String(AROUND * (1 - Math.min(1, Math.max(0, part))));
  };
  useEffect(
    () => onPosition((at) => held.current === null && show(seconds ? at / seconds : 0)),
    [seconds],
  );
  const from = (e: PointerEvent) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return 0;
    const angle = Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY);
    return (angle / (2 * Math.PI) + 1) % 1;
  };
  return (
    <svg ref={box} className="disc-ring" viewBox="0 0 272 272" aria-hidden="true">
      <circle cx="136" cy="136" r={R} />
      <circle
        ref={done}
        cx="136"
        cy="136"
        r={R}
        strokeDasharray={AROUND}
        strokeDashoffset={AROUND}
      />
      <circle
        className="disc-seek"
        cx="136"
        cy="136"
        r={R}
        onPointerDown={(e) => {
          if (!seconds || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          held.current = from(e);
          show(held.current);
        }}
        onPointerMove={(e) => {
          if (held.current === null) return;
          held.current = from(e);
          show(held.current);
        }}
        onLostPointerCapture={() => {
          if (held.current === null) return;
          usePlayer.getState().seek(held.current * seconds);
          held.current = null;
        }}
      />
    </svg>
  );
}

export function Mini() {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const { toggle, previous, skip, setVolume } = usePlayer.getState();
  const [loud, setLoud] = useState<number | null>(null);
  const timer = useRef(0);
  useLayoutEffect(() => {
    miniWindow(true);
    return () => miniWindow(false);
  }, []);
  const cover = song?.album.cover;
  const onWeb = useWeb((s) => !!s.id);
  return (
    <main
      className="disc"
      data-web={onWeb || undefined}
      data-playing={playing || undefined}
      onWheel={(e) => {
        const { volume, muted } = usePlayer.getState();
        const to = Math.min(1, Math.max(0, (muted ? 0 : volume) - Math.sign(e.deltaY) * 0.05));
        setVolume(to);
        setLoud(to);
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setLoud(null), 900);
      }}
    >
      <div className="disc-body" data-tauri-drag-region>
        {onWeb && <div className="disc-web" data-web-slot="" />}
        <Ring song={song} />
        <div className="disc-cover" data-tauri-drag-region>
          {cover && <img key={cover} src={coverAt(cover, 250)} alt="" draggable={false} />}
          <i />
        </div>
        <div className="disc-keys" data-loud={loud !== null || undefined} data-tauri-drag-region>
          <button
            type="button"
            className="disc-small"
            aria-label="Back to the large window"
            onClick={() => useUi.getState().set({ mini: false })}
          >
            <ArrowsOutSimpleIcon size={17} />
          </button>
          <button
            type="button"
            className="disc-small"
            aria-label="Close"
            onClick={windowKeys.close}
          >
            <XIcon size={16} />
          </button>
          <button type="button" aria-label="Previous" disabled={!song} onClick={previous}>
            <SkipBackIcon size={20} weight="fill" />
          </button>
          <button
            type="button"
            className="disc-main"
            aria-label={playing ? "Pause" : "Play"}
            disabled={!song}
            onClick={toggle}
          >
            <PlayPause playing={playing} size={28} />
          </button>
          <button type="button" aria-label="Next" disabled={!song} onClick={() => skip()}>
            <SkipForwardIcon size={20} weight="fill" />
          </button>
          <span className="disc-like">{song && <Like song={song} size={19} />}</span>
        </div>
        {loud !== null && <output className="disc-loud">{Math.round(loud * 100)} %</output>}
      </div>
      <div className="disc-song" data-tauri-drag-region>
        <b title={song?.title}>{song?.title ?? "Nothing plays"}</b>
        {song && <Words song={song} />}
      </div>
    </main>
  );
}
