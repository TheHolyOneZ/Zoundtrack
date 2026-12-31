import { Artists } from "@/components/Artists";
import { HubButton } from "@/components/Hub";
import { Timeline } from "@/components/PlayerBar";
import { SidePane } from "@/components/SidePane";
import { Edges, SearchButton, Ways, WindowKeys } from "@/components/TopBar";
import { go } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { Main, Nav, Step } from "./kit";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

const DAY = 86_400_000;

function Masthead() {
  const now = new Date();
  const first = new Date(now.getFullYear(), 0, 1);
  const issue = Math.round((now.setHours(0, 0, 0, 0) - first.getTime()) / DAY) + 1;
  return (
    <header className="masthead" data-tauri-drag-region>
      <div className="masthead-top" data-tauri-drag-region>
        <Ways />
        <SearchButton text="Search the archive" />
        <HubButton />
        <WindowKeys />
      </div>
      <div className="masthead-name" data-tauri-drag-region>
        <span>
          {now.toLocaleDateString("en", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
        <button type="button" onClick={() => go({ at: "home" })}>
          The Zoundtrack
        </button>
        <span>Issue {issue}</span>
      </div>
      <Nav />
    </header>
  );
}

function Ticker() {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const side = useUi((s) => s.side);
  return (
    <section className="gazette-bar" aria-label="Player">
      <Timeline />
      <div className="gazette-keys">
        <Step way="previous" size={17} />
        <Main size={20} />
        <Step way="next" size={17} />
      </div>
      <p className="gazette-song">
        {song ? (
          <>
            <i>{playing ? "Now playing" : "On hold"}</i>
            <button
              type="button"
              title={song.title}
              onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
            >
              {song.title}
            </button>
            <span>
              by <Artists of={song.artists} />
            </span>
          </>
        ) : (
          <i>Pick something to play</i>
        )}
      </p>
      <div className="gazette-tools">
        <Like />
        <Tools />
      </div>
    </section>
  );
}

export function GazetteFrame({ children }: FrameProps) {
  return (
    <div className="frame gazette">
      <Masthead />
      <div className="body">
        <Sheet>{children}</Sheet>
        <SidePane />
      </div>
      <Ticker />
      <Edges />
    </div>
  );
}
