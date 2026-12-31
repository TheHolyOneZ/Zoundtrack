import { useLayout } from "@/components/arranged";
import { Cover } from "@/components/Cover";
import { Dots } from "@/components/Dots";
import { HubButton } from "@/components/Hub";
import { HomeMark } from "@/components/Mark";
import { Timeline } from "@/components/PlayerBar";
import { Rail } from "@/components/Rail";
import { SidePane } from "@/components/SidePane";
import { Edges, SearchButton, Ways, WindowKeys } from "@/components/TopBar";
import { useCurrent } from "@/lib/player";
import { useUi } from "@/lib/ui";
import { Main, SongText, Step } from "./kit";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

export function NotchArt({ cover }: { cover: string | null }) {
  return <Dots cover={cover} across={38} live round />;
}

function Bar() {
  const song = useCurrent();
  const side = useUi((s) => s.side);
  return (
    <section className="notch-bar" aria-label="Player">
      <div className="notch-song">
        <button
          type="button"
          aria-label="Now playing"
          onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
        >
          <Cover src={song?.album.cover ?? null} size={60} />
        </button>
        <SongText />
        <Like />
      </div>
      <div className="notch-mid">
        <div className="notch-keys">
          <Step way="previous" />
          <Main size={20} />
          <Step way="next" />
        </div>
        <Timeline />
      </div>
      <div className="notch-tools">
        <Tools />
      </div>
    </section>
  );
}

export function NotchFrame({ children }: FrameProps) {
  const left = useLayout().side === "left";
  const side = useUi((s) => s.side);
  return (
    <div className="frame notch-frame" data-side={left ? undefined : (side ?? undefined)}>
      <div className="notch-left" data-tauri-drag-region>
        <HomeMark />
        <Rail />
      </div>
      <div className="notch-right">
        <div className="body">
          <div className="notch-pane">
            <Ways />
            <div className="hang">
              <SearchButton text="Search" />
              <HubButton />
            </div>
            <Sheet>{children}</Sheet>
          </div>
          <SidePane />
          <div className="notch-corner" data-tauri-drag-region>
            <WindowKeys />
          </div>
        </div>
        <Bar />
      </div>
      <Edges />
    </div>
  );
}
