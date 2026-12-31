import { SkipBackIcon, SkipForwardIcon } from "@phosphor-icons/react";
import { Artists } from "@/components/Artists";
import { placeAt, usePlaces } from "@/components/arranged";
import { Timeline } from "@/components/PlayerBar";
import { PlayPause } from "@/components/PlayPause";
import { SidePane } from "@/components/SidePane";
import { TopBar } from "@/components/TopBar";
import { go, useRoute } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { Halftone } from "./Halftone";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

function Poster() {
  const song = useCurrent();
  const places = usePlaces();
  const at = placeAt(places, useRoute());
  const cover = song?.album.cover;
  return (
    <header className="poster">
      <div className="poster-print" aria-hidden="true">
        <Halftone cover={cover ?? null} />
      </div>
      <TopBar />
      <nav aria-label="Main">
        {places.map((p, i) => (
          <button
            key={p.id}
            type="button"
            aria-current={i === at ? "page" : undefined}
            onClick={() => go(p.route)}
          >
            {p.name}
          </button>
        ))}
      </nav>
    </header>
  );
}

function InkBar() {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const none = usePlayer((s) => s.queue.songs.length === 0);
  const { toggle, previous, skip } = usePlayer.getState();
  const side = useUi((s) => s.side);
  return (
    <section className="inkbar" aria-label="Player">
      <button
        type="button"
        className="inkbar-play"
        aria-label={playing ? "Pause" : "Play"}
        disabled={none}
        onClick={toggle}
      >
        <PlayPause playing={playing} size={32} />
      </button>
      <button
        type="button"
        className="inkbar-skip"
        aria-label="Previous"
        disabled={none}
        onClick={previous}
      >
        <SkipBackIcon size={20} weight="fill" />
      </button>
      <button
        type="button"
        className="inkbar-skip"
        aria-label="Next"
        disabled={none}
        onClick={() => skip()}
      >
        <SkipForwardIcon size={20} weight="fill" />
      </button>
      <div className="inkbar-song">
        <button
          type="button"
          title={song?.title}
          onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
        >
          {song?.title ?? "Pick something to play"}
        </button>
        <span>{song && <Artists of={song.artists} />}</span>
      </div>
      <Like size={21} />
      <Timeline />
      <span className="inkbar-more">
        <Tools />
      </span>
    </section>
  );
}

export function PrintFrame({ children }: FrameProps) {
  return (
    <div className="print">
      <Poster />
      <div className="body">
        <Sheet>{children}</Sheet>
        <SidePane />
      </div>
      <InkBar />
    </div>
  );
}
