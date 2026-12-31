import { Artists } from "@/components/Artists";
import { Ascii } from "@/components/Dots";
import { HubButton } from "@/components/Hub";
import { Timeline } from "@/components/PlayerBar";
import { SidePane } from "@/components/SidePane";
import { Edges, SearchButton, WindowKeys } from "@/components/TopBar";
import { useRoute } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { Nav, useBlink } from "./kit";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

export function TerminalArt({ cover }: { cover: string | null }) {
  return <Ascii cover={cover} across={48} down={24} />;
}

function Keys() {
  const playing = usePlayer((s) => s.playing);
  const none = usePlayer((s) => s.queue.songs.length === 0);
  const { toggle, previous, skip } = usePlayer.getState();
  return (
    <span className="term-keys">
      <button type="button" aria-label="Previous" disabled={none} onClick={previous}>
        prev
      </button>
      <button
        type="button"
        aria-label={playing ? "Pause" : "Play"}
        disabled={none}
        onClick={toggle}
      >
        {playing ? "pause" : "play"}
      </button>
      <button type="button" aria-label="Next" disabled={none} onClick={() => skip()}>
        next
      </button>
    </span>
  );
}

function Status() {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const side = useUi((s) => s.side);
  return (
    <section className="term-status" aria-label="Player">
      <div className="term-line">
        <Keys />
        <span className="term-song">
          <i>{song ? (playing ? "playing" : "paused") : "idle"}</i>
          <button
            type="button"
            title={song?.title}
            onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
          >
            {song?.title ?? "pick something to play"}
          </button>
          <span>{song && <Artists of={song.artists} />}</span>
        </span>
        <Like />
        <Tools />
      </div>
      <Timeline />
    </section>
  );
}

export function TerminalFrame({ children }: FrameProps) {
  const route = useRoute();
  const side = useUi((s) => s.side);
  const cursor = useBlink<HTMLElement>();
  const path = route.at === "library" ? `library/${route.id}` : route.at;
  return (
    <div className="frame term">
      <header className="term-top" data-tauri-drag-region>
        <b ref={cursor}>zoundtrack</b>
        <Nav mark={(i) => <i>{i + 1}</i>} />
        <SearchButton text="search" />
        <HubButton />
        <WindowKeys />
      </header>
      <div className="body">
        <div className="term-box" data-title={`~/${path}`}>
          <Sheet>{children}</Sheet>
        </div>
        {side && (
          <div
            className="term-box term-side"
            data-title={side.startsWith("panel ") ? "extension" : side === "now" ? "song" : side}
          >
            <SidePane />
          </div>
        )}
      </div>
      <Status />
      <Edges />
    </div>
  );
}
