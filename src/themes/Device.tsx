import { SkipBackIcon, SkipForwardIcon } from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import { Artists } from "@/components/Artists";
import { placeAt, usePlaces } from "@/components/arranged";
import { Cover } from "@/components/Cover";
import { HomeMark } from "@/components/Mark";
import { Timeline } from "@/components/PlayerBar";
import { PlayPause } from "@/components/PlayPause";
import { SidePane } from "@/components/SidePane";
import { TopBar } from "@/components/TopBar";
import { go, useRoute } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { type FrameProps, Like, Sheet, Tools, VolumeKnob } from "./parts";

const TURNS = [-125, -48, 48, 125];

function Dial() {
  const all = usePlaces();
  const places =
    all.length > 4
      ? [
          ...all.filter((p) => p.id !== "settings").slice(0, 3),
          ...all.filter((p) => p.id === "settings"),
        ]
      : all;
  const at = placeAt(places, useRoute());
  return (
    <nav
      className="dial"
      aria-label="Main"
      style={{ "--turn": `${TURNS[at] ?? 0}deg` } as CSSProperties}
    >
      <span className="dial-knob" data-away={at < 0 || undefined}>
        <i />
      </span>
      {places.map((p, i) => (
        <button
          key={p.id}
          type="button"
          data-i={i}
          aria-current={i === at ? "page" : undefined}
          onClick={() => go(p.route)}
        >
          {p.name}
        </button>
      ))}
    </nav>
  );
}

function Radio() {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const none = usePlayer((s) => s.queue.songs.length === 0);
  const { toggle, previous, skip } = usePlayer.getState();
  return (
    <section className="radio" aria-label="Player">
      <header data-tauri-drag-region>
        <HomeMark size={20} />
        <b>Zoundtrack</b>
        <i className="lamp" data-on={playing || undefined} />
      </header>
      <button
        type="button"
        className="radio-cover"
        aria-label="Open the album"
        disabled={!song}
        onClick={() => song && go({ at: "album", id: song.album.id })}
      >
        <Cover src={song?.album.cover ?? null} shown={250} />
      </button>
      <div className="radio-song">
        <div>
          <b title={song?.title}>{song?.title ?? "Nothing plays"}</b>
          <span>{song && <Artists of={song.artists} />}</span>
        </div>
        <Like />
      </div>
      <Timeline />
      <div className="radio-keys">
        <button type="button" aria-label="Previous" disabled={none} onClick={previous}>
          <SkipBackIcon size={16} weight="fill" />
        </button>
        <button
          type="button"
          data-main
          aria-label={playing ? "Pause" : "Play"}
          disabled={none}
          onClick={toggle}
        >
          <PlayPause playing={playing} size={19} />
        </button>
        <button type="button" aria-label="Next" disabled={none} onClick={() => skip()}>
          <SkipForwardIcon size={16} weight="fill" />
        </button>
      </div>
      <div className="grille">
        <VolumeKnob />
      </div>
      <Dial />
      <footer>
        <Tools without={["volume"]} />
      </footer>
    </section>
  );
}

export function DeviceFrame({ children }: FrameProps) {
  return (
    <div className="device">
      <Radio />
      <div className="device-paper">
        <TopBar />
        <div className="body">
          <Sheet>{children}</Sheet>
          <SidePane />
        </div>
      </div>
    </div>
  );
}
