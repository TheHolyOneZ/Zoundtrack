import { useEffect, useRef } from "react";
import { Cover } from "@/components/Cover";
import { HubButton } from "@/components/Hub";
import { useMarks } from "@/components/PlayerBar";
import { SidePane } from "@/components/SidePane";
import { Edges, SearchButton, WindowKeys } from "@/components/TopBar";
import { Slide } from "@/components/ui";
import { time } from "@/lib/format";
import { onPosition, useCurrent, usePlayer } from "@/lib/player";
import { Main, Nav, SongText, Step, useBlink } from "./kit";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

export function ArcadeArt({ cover }: { cover: string | null }) {
  return <Cover src={cover} shown={262} />;
}

function Hud() {
  const song = useCurrent();
  const queue = usePlayer((s) => s.queue);
  const left = useRef<HTMLElement>(null);
  const seconds = song?.seconds ?? 0;
  useEffect(
    () =>
      onPosition((at) => {
        if (left.current) left.current.textContent = time(Math.max(0, seconds - at));
      }),
    [seconds],
  );
  const two = (n: number) => `${n}`.padStart(2, "0");
  return (
    <header className="hud" data-tauri-drag-region>
      <span className="hud-n">
        <small>Song</small>
        <b>{song ? `${two(queue.at + 1)}/${two(queue.songs.length)}` : "--/--"}</b>
      </span>
      <Slide
        label="Position"
        max={seconds}
        step={5}
        say={time}
        follow={onPosition}
        marks={useMarks()}
        onChange={usePlayer.getState().seek}
      />
      <span className="hud-n">
        <small>Time</small>
        <b ref={left} />
      </span>
      <SearchButton text="Search" />
      <HubButton />
      <WindowKeys />
    </header>
  );
}

export function ArcadeFrame({ children }: FrameProps) {
  const song = useCurrent();
  const playing = usePlayer((s) => s.playing);
  const frame = useBlink<HTMLDivElement>();
  return (
    <div className="frame arcade" ref={frame}>
      <Hud />
      <div className="body">
        <section className="arcade-left" aria-label="Player">
          <Nav mark={() => <i />} />
          <div className="arcade-now">
            <Cover src={song?.album.cover ?? null} shown={180} />
            <SongText />
          </div>
          <div className="arcade-keys">
            <Step way="previous" size={18} />
            <Main size={22} />
            <Step way="next" size={18} />
          </div>
          <div className="arcade-tools">
            <Like size={19} />
            <Tools />
          </div>
          {!playing && <p className="arcade-insert">Press space to play</p>}
        </section>
        <div className="arcade-screen">
          <Sheet>{children}</Sheet>
        </div>
        <SidePane />
      </div>
      <Edges />
    </div>
  );
}
