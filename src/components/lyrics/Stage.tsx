import {
  CaretDownIcon,
  MinusIcon,
  PlusIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SpeakerHighIcon,
  SpeakerLowIcon,
  SpeakerXIcon,
  TimerIcon,
} from "@phosphor-icons/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useLightCover } from "@/components/Room";
import { coverAt } from "@/lib/cover";
import { useLook } from "@/lib/look";
import { lookStyle } from "@/lib/looks";
import { setOffset, useLyrics, useOffsets, versesOf } from "@/lib/lyrics";
import { useCurrent, usePlayer } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { Artists } from "../Artists";
import { Cover } from "../Cover";
import { Like } from "../Like";
import { Timeline } from "../PlayerBar";
import { PlayPause } from "../PlayPause";
import { CoverSwap } from "../Sleeve";
import { Spectrum } from "../Spectrum";
import { WindowKeys } from "../TopBar";
import { Slide } from "../ui";
import { Flow } from "./Flow";
import { Liquid } from "./Liquid";
import { LookPanel } from "./LookPanel";
import { Others } from "./Others";
import { Drift, OneLine, SingAlong } from "./Styles";

function useQuiet(awake: boolean) {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setQuiet(false);
      clearTimeout(timer);
      if (!awake) timer = window.setTimeout(() => setQuiet(true), 3200);
    };
    wake();
    const what = ["pointermove", "pointerdown", "keydown"];
    for (const name of what) window.addEventListener(name, wake);
    return () => {
      clearTimeout(timer);
      for (const name of what) window.removeEventListener(name, wake);
    };
  }, [awake]);
  return quiet;
}

function Offset({ song }: { song: string }) {
  const offset = useOffsets((s) => s[song] ?? 0);
  const sign = offset > 0 ? "+" : offset < 0 ? "−" : "";
  return (
    <span className="notch-time">
      <button
        type="button"
        aria-label="Lyrics later"
        title="Lyrics later"
        onClick={() => setOffset(song, offset - 0.1)}
      >
        <MinusIcon size={14} />
      </button>
      <button type="button" title="Back to the original timing" onClick={() => setOffset(song, 0)}>
        <TimerIcon size={15} />
        {sign}
        {Math.abs(offset).toFixed(1)} s
      </button>
      <button
        type="button"
        aria-label="Lyrics earlier"
        title="Lyrics earlier"
        onClick={() => setOffset(song, offset + 0.1)}
      >
        <PlusIcon size={14} />
      </button>
    </span>
  );
}

function Keys() {
  const playing = usePlayer((s) => s.playing);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const none = usePlayer((s) => s.queue.songs.length === 0);
  const { toggle, previous, skip, setShuffle, setRepeat } = usePlayer.getState();
  const Again = repeat === "one" ? RepeatOnceIcon : RepeatIcon;
  return (
    <div className="stage-row" data-slime="row" data-soft="22">
      <button
        type="button"
        data-move="flip"
        data-on={shuffle || undefined}
        aria-label="Shuffle"
        aria-pressed={shuffle}
        onClick={() => setShuffle(!shuffle)}
      >
        <ShuffleIcon size={21} />
      </button>
      <button
        type="button"
        data-move="previous"
        aria-label="Previous"
        disabled={none}
        onClick={previous}
      >
        <SkipBackIcon size={25} weight="fill" />
      </button>
      <button
        type="button"
        className="stage-play"
        aria-label={playing ? "Pause" : "Play"}
        disabled={none}
        onClick={toggle}
      >
        <PlayPause playing={playing} size={38} />
      </button>
      <button
        type="button"
        data-move="next"
        aria-label="Next"
        disabled={none}
        onClick={() => skip()}
      >
        <SkipForwardIcon size={25} weight="fill" />
      </button>
      <button
        type="button"
        data-move="turn"
        data-on={repeat !== "off" || undefined}
        aria-label={{ off: "Repeat all", all: "Repeat this song", one: "Repeat off" }[repeat]}
        onClick={() => setRepeat(({ off: "all", all: "one", one: "off" } as const)[repeat])}
      >
        <Again size={21} />
      </button>
    </div>
  );
}

function Loud() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const { setVolume, mute } = usePlayer.getState();
  const now = muted ? 0 : volume;
  const Shape = now === 0 ? SpeakerXIcon : now < 0.5 ? SpeakerLowIcon : SpeakerHighIcon;
  return (
    <div className="stage-loud">
      <button
        type="button"
        data-move="shake"
        aria-label={muted ? "Sound on" : "Mute"}
        onClick={mute}
      >
        <Shape size={20} weight="fill" />
      </button>
      <Slide
        label="Volume"
        value={now}
        say={(v) => `${Math.round(v * 100)} %`}
        live
        onChange={setVolume}
      />
    </div>
  );
}

export function Stage() {
  const song = useCurrent();
  const loaded = useLyrics(song);
  const lyrics = loaded.is === "ready" ? loaded.data : null;
  const verses = versesOf(lyrics, song);
  const look = useLook();
  const [panel, setPanel] = useState<"look" | "others" | null>(null);
  const quiet = useQuiet(panel !== null);
  const box = useRef<HTMLDivElement>(null);
  const close = () => useUi.getState().set({ stage: false });
  useEffect(() => box.current?.focus(), []);

  const empty =
    loaded.is === "failed"
      ? "The lyrics could not be loaded. Check your connection."
      : loaded.is === "ready" && !lyrics
        ? "No lyrics for this song, neither at LRCLIB nor at Spotify."
        : lyrics?.instrumental
          ? "This one has no words. Enjoy."
          : null;
  const { style } = look;
  const wide = verses.length > 0 && style !== "flow";
  const props = { verses, song: song?.id };
  const cover = song?.album.cover ?? null;
  const light = useLightCover(cover);

  return (
    <div
      ref={box}
      className="stage"
      role="dialog"
      aria-label="Lyrics"
      tabIndex={-1}
      data-quiet={quiet || undefined}
      data-wide={wide || undefined}
      data-back={look.back}
      data-sing={look.sing}
      data-side={look.align}
      style={lookStyle(look) as CSSProperties}
      data-tauri-drag-region
    >
      {(look.back === "glow" || look.back === "melt") && (
        <Liquid cover={light} dark={look.back === "glow"} />
      )}
      {look.back === "cover" && cover && (
        <img
          key={cover}
          className="stage-photo"
          src={coverAt(cover, 640)}
          alt=""
          draggable={false}
        />
      )}
      <header className="notches" data-tauri-drag-region>
        <div className="notch" data-side="left">
          <button
            type="button"
            className="notch-key"
            aria-label="Close the lyrics (Esc)"
            title="Close (Esc)"
            onClick={close}
          >
            <CaretDownIcon size={18} />
          </button>
        </div>
        <div className="notch">
          {song && (
            <Others
              song={song}
              source={lyrics && !lyrics.instrumental ? lyrics.source : "Find lyrics"}
              open={panel === "others"}
              onOpen={(on) => setPanel(on ? "others" : null)}
            />
          )}
          <i />
          <LookPanel
            look={look}
            open={panel === "look"}
            onOpen={(on) => setPanel(on ? "look" : null)}
          />
          {song && lyrics && lyrics.timing !== "none" && (
            <>
              <i />
              <Offset song={song.id} />
            </>
          )}
        </div>
        <div className="notch" data-side="right">
          <WindowKeys />
        </div>
      </header>
      <section className="stage-song">
        <div className="stage-cover" data-tilts="">
          <CoverSwap src={cover} tilt={6} shown={560} />
        </div>
        <div className="stage-name">
          <div>
            <h2 key={song?.id} title={song?.title}>
              {song?.title ?? "Nothing plays"}
            </h2>
            <p>{song && <Artists of={song.artists} />}</p>
          </div>
          {song && <Like song={song} size={23} />}
        </div>
        <Timeline />
        <Keys />
        <Loud />
      </section>
      <section className="stage-words">
        {empty && (
          <div className="stage-empty">
            <Spectrum className="stage-spectrum" mirrored width={0.42} />
            <p>{empty}</p>
          </div>
        )}
        {lyrics?.timing === "none" && !lyrics.instrumental && (
          <div className="untimed">
            {lyrics.lines.map((line, i) => (
              <p key={i} dir="auto">
                {line.text || "\u00a0"}
              </p>
            ))}
          </div>
        )}
        {verses.length > 0 && style === "flow" && <Flow key={song?.id} {...props} place={0.34} />}
        {verses.length > 0 && style === "line" && <OneLine {...props} />}
        {verses.length > 0 && style === "drift" && <Drift {...props} />}
        {verses.length > 0 && style === "along" && (
          <>
            <div className="tray along-cover">
              <Cover src={cover} shown={330} />
            </div>
            <SingAlong {...props} />
          </>
        )}
      </section>
    </div>
  );
}
