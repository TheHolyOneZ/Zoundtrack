import {
  SkipBackIcon,
  SkipForwardIcon,
  SpeakerHighIcon,
  SpeakerLowIcon,
  SpeakerXIcon,
} from "@phosphor-icons/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { time } from "@/lib/format";
import { useLoop } from "@/lib/loop";
import { go } from "@/lib/nav";
import { onPosition, useCurrent, usePlayer } from "@/lib/player";
import { pour } from "@/lib/stick";
import { type SideTab, useUi } from "@/lib/ui";
import { Tools } from "@/themes/parts";
import { Artists } from "./Artists";
import { Cover } from "./Cover";
import { Like } from "./Like";
import { PlayPause } from "./PlayPause";
import { Slide } from "./ui";

export function Transport() {
  const playing = usePlayer((s) => s.playing);
  const none = usePlayer((s) => s.queue.songs.length === 0);
  const { toggle, previous, skip } = usePlayer.getState();
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => pour(box.current), []);
  return (
    <div ref={box} className="keys" data-slime="drops" data-soft="22">
      <svg aria-hidden="true">
        <defs>
          <linearGradient id="key-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".2" />
            <stop offset="1" stopColor="#fff" stopOpacity=".07" />
          </linearGradient>
          <linearGradient id="key-rim" x1="0" y1="0" x2=".25" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".55" />
            <stop offset=".45" stopColor="#fff" stopOpacity=".12" />
            <stop offset="1" stopColor="#fff" stopOpacity=".28" />
          </linearGradient>
        </defs>
        <path data-skin="" fill="url(#key-fill)" stroke="url(#key-rim)" />
        <path data-core="" />
      </svg>
      <button
        type="button"
        className="key"
        data-move="previous"
        aria-label="Previous"
        disabled={none}
        onClick={previous}
      >
        <SkipBackIcon size={16} weight="fill" />
      </button>
      <button
        type="button"
        className="key key-main"
        data-main=""
        data-grow="5"
        aria-label={playing ? "Pause" : "Play"}
        disabled={none}
        onClick={toggle}
      >
        <PlayPause playing={playing} size={19} />
      </button>
      <button
        type="button"
        className="key"
        data-move="next"
        aria-label="Next"
        disabled={none}
        onClick={() => skip()}
      >
        <SkipForwardIcon size={16} weight="fill" />
      </button>
    </div>
  );
}

function Part({ seconds }: { seconds: number }) {
  const { from, to } = useLoop();
  const at = (v: number) => `${Math.min(100, (v / seconds) * 100)}%`;
  return (
    <i
      className="slide-part"
      data-open={to === null || undefined}
      style={{ left: at(from), right: to === null ? undefined : `calc(100% - ${at(to)})` }}
    />
  );
}

export function useMarks() {
  const song = useCurrent();
  const loop = useLoop((s) => s.song);
  return song?.seconds && loop === song.id ? <Part seconds={song.seconds} /> : null;
}

export function Timeline() {
  const song = useCurrent();
  const marks = useMarks();
  const clock = useRef<HTMLSpanElement>(null);
  const held = useRef(false);
  useEffect(
    () =>
      onPosition((at) => {
        if (clock.current && !held.current) clock.current.textContent = time(at);
      }),
    [],
  );
  return (
    <div className="line">
      <span ref={clock} className="line-t" />
      <Slide
        label="Position"
        max={song?.seconds ?? 0}
        step={5}
        say={time}
        follow={onPosition}
        marks={marks}
        onChange={usePlayer.getState().seek}
        onPreview={(at) => {
          held.current = at !== null;
          if (at !== null && clock.current) clock.current.textContent = time(at);
        }}
      />
      <span className="line-t">{time(song?.seconds ?? 0)}</span>
    </div>
  );
}

export function Volume() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const { setVolume, mute } = usePlayer.getState();
  const [over, setOver] = useState(false);
  const now = muted ? 0 : volume;
  const Shape = now === 0 ? SpeakerXIcon : now < 0.5 ? SpeakerLowIcon : SpeakerHighIcon;
  return (
    <fieldset
      className="volume"
      data-tool="volume"
      aria-label="Volume"
      data-open={over || undefined}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
      onWheel={(e) => setVolume(Math.min(1, Math.max(0, now - Math.sign(e.deltaY) * 0.05)))}
    >
      <button
        type="button"
        className="ibtn"
        data-move="shake"
        aria-label={muted ? "Sound on" : "Mute"}
        onClick={mute}
      >
        <Shape size={19} weight="light" />
      </button>
      <span className="volume-line">
        <Slide
          label="Volume"
          value={now}
          say={(v) => `${Math.round(v * 100)} %`}
          live
          onChange={setVolume}
        />
      </span>
    </fieldset>
  );
}

export function PlayerBar() {
  const song = useCurrent();
  const side = useUi((s) => s.side);
  const open = (tab: SideTab) => useUi.getState().set({ side: side === tab ? null : tab });
  return (
    <section className="player glass-live" aria-label="Player">
      <button
        type="button"
        className="player-cover"
        aria-label="Now playing"
        aria-pressed={side === "now"}
        onClick={() => open("now")}
      >
        <Cover src={song?.album.cover ?? null} size={48} round />
      </button>
      <div className="player-song">
        {song ? (
          <>
            <button
              type="button"
              className="link player-title"
              title={song.title}
              onClick={() => go({ at: "album", id: song.album.id })}
            >
              {song.title}
            </button>
            <span className="player-by">
              <Artists of={song.artists} />
            </span>
          </>
        ) : (
          <span className="player-by">Pick something to play</span>
        )}
      </div>
      {song && (
        <span className="player-like">
          <Like song={song} />
        </span>
      )}
      <Transport />
      <Timeline />
      <div className="player-tools" data-slime="row">
        <Tools />
      </div>
    </section>
  );
}
