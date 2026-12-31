import { SkipBackIcon, SkipForwardIcon } from "@phosphor-icons/react";
import { Artists } from "@/components/Artists";
import { placeAt, usePlaces } from "@/components/arranged";
import { Cover } from "@/components/Cover";
import { useMarks } from "@/components/PlayerBar";
import { PlayPause } from "@/components/PlayPause";
import { SidePane } from "@/components/SidePane";
import { TopBar } from "@/components/TopBar";
import { Slide } from "@/components/ui";
import { time } from "@/lib/format";
import { go, useRoute } from "@/lib/nav";
import { onPosition, useCurrent, usePlayer } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { type FrameProps, Like, Sheet, Tools, VolumeKnob } from "./parts";

function Tuner() {
  const song = useCurrent();
  const seconds = song?.seconds ?? 0;
  const step = [1, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => seconds / s <= 14) ?? 900;
  const marks = seconds
    ? Array.from({ length: Math.floor(seconds / step) + 1 }, (_, i) => i * step)
    : [];
  return (
    <div className="tuner">
      <div className="tuner-song">
        <b title={song?.title}>{song?.title ?? "Nothing plays yet"}</b>
        <span>{song && <Artists of={song.artists} />}</span>
      </div>
      <div className="tuner-scale">
        {marks.map((at) => (
          <i key={at} style={{ left: `${(at / seconds) * 100}%` }}>
            <span>{time(at)}</span>
          </i>
        ))}
        <Slide
          label="Position"
          max={seconds}
          step={5}
          say={time}
          follow={onPosition}
          marks={useMarks()}
          onChange={usePlayer.getState().seek}
        />
      </div>
    </div>
  );
}

function Faceplate() {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const none = usePlayer((s) => s.queue.songs.length === 0);
  const { toggle, previous, skip } = usePlayer.getState();
  const side = useUi((s) => s.side);
  return (
    <section className="faceplate" aria-label="Player">
      <button
        type="button"
        className="faceplate-cover"
        aria-label="Now playing"
        onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
      >
        <Cover src={song?.album.cover ?? null} size={92} shown={92} />
      </button>
      <div className="push">
        <button type="button" aria-label="Previous" disabled={none} onClick={previous}>
          <SkipBackIcon size={17} weight="fill" />
        </button>
        <button
          type="button"
          aria-label={playing ? "Pause" : "Play"}
          data-lamp={playing || undefined}
          disabled={none}
          onClick={toggle}
        >
          <PlayPause playing={playing} size={20} />
        </button>
        <button type="button" aria-label="Next" disabled={none} onClick={() => skip()}>
          <SkipForwardIcon size={17} weight="fill" />
        </button>
      </div>
      <Tuner />
      <div className="faceplate-small">
        <Like />
        <Tools without={["volume"]} />
      </div>
      <div className="faceplate-volume">
        <VolumeKnob />
        <small>Volume</small>
      </div>
    </section>
  );
}

function Keys() {
  const places = usePlaces();
  const at = placeAt(places, useRoute());
  return (
    <nav className="piano" aria-label="Main">
      {places.map((p, i) => (
        <button
          key={p.id}
          type="button"
          aria-current={i === at ? "page" : undefined}
          onClick={() => go(p.route)}
        >
          <i />
          {p.name}
        </button>
      ))}
    </nav>
  );
}

export function ReceiverFrame({ children }: FrameProps) {
  return (
    <div className="receiver">
      <i className="wood" />
      <div className="receiver-unit">
        <div className="receiver-top">
          <TopBar />
          <Keys />
        </div>
        <div className="body">
          <Sheet>{children}</Sheet>
          <SidePane />
        </div>
        <Faceplate />
      </div>
      <i className="wood" />
    </div>
  );
}
