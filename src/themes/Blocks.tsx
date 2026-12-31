import { Cover } from "@/components/Cover";
import { HubButton } from "@/components/Hub";
import { Timeline } from "@/components/PlayerBar";
import { SidePane } from "@/components/SidePane";
import { Edges, SearchButton, Ways, WindowKeys } from "@/components/TopBar";
import { useCurrent } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { Main, Nav, SongText, Step } from "./kit";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

export function BlocksFrame({ children }: FrameProps) {
  const song = useCurrent();
  const side = useUi((s) => s.side);
  return (
    <div className="frame blocks">
      <header className="blocks-top" data-tauri-drag-region>
        <span>
          <Ways />
          <SearchButton text="Search" />
          <HubButton />
        </span>
        <Nav icons />
        <WindowKeys />
      </header>
      <div className="body">
        <Sheet>{children}</Sheet>
        <SidePane />
      </div>
      <section className="blocks-bar" aria-label="Player">
        <button
          type="button"
          aria-label="Now playing"
          onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
        >
          <Cover src={song?.album.cover ?? null} size={64} round />
        </button>
        <SongText />
        <Like />
        <div className="blocks-keys">
          <Step way="previous" />
          <Main size={24} />
          <Step way="next" />
        </div>
        <Timeline />
        <div className="blocks-tools">
          <Tools />
        </div>
      </section>
      <Edges />
    </div>
  );
}
