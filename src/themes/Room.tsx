import { PlayerBar } from "@/components/PlayerBar";
import { Rail } from "@/components/Rail";
import { SidePane } from "@/components/SidePane";
import { TopBar } from "@/components/TopBar";
import { Above, type FrameProps } from "./parts";

export function RoomFrame({ children }: FrameProps) {
  return (
    <>
      <TopBar />
      <div className="body">
        <Rail />
        <div className="sheet glass glass-deep">
          {children}
          <Above />
          <PlayerBar />
        </div>
        <SidePane />
      </div>
    </>
  );
}
