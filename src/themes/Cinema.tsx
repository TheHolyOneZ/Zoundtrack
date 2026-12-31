import { type CSSProperties, useEffect, useState } from "react";
import { lightOf, pixelsOf } from "@/components/Dots";
import { HubButton } from "@/components/Hub";
import { Timeline } from "@/components/PlayerBar";
import { SidePane } from "@/components/SidePane";
import { Edges, SearchButton, Ways, WindowKeys } from "@/components/TopBar";
import { coverAt } from "@/lib/cover";
import { useCurrent } from "@/lib/player";
import { Main, Nav, SongText, Step } from "./kit";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

export function Photo() {
  const cover = useCurrent()?.album.cover ?? null;
  const [shown, setShown] = useState<{ cover: string; expose: number; warm: number }[]>([]);
  useEffect(() => {
    if (!cover) return;
    let on = true;
    pixelsOf(cover, 10)
      .then((data) => {
        if (!on || !data) return;
        const lights = Array.from({ length: 100 }, (_, i) => lightOf(data, i * 4));
        const bright = lights.sort((a, b) => a - b)[92];
        const expose = Math.min(1.25, Math.max(0.36, 0.44 / Math.max(0.05, bright)));
        const mean = [0, 1, 2].map((k) => lights.reduce((n, _, i) => n + data[i * 4 + k], 0));
        const yellow = mean[1] > mean[2] * 1.5 && Math.abs(mean[0] - mean[1]) < mean[0] * 0.32;
        const film = { cover, expose, warm: yellow ? -17 : 0 };
        setShown((old) => [...old.filter((c) => c.cover !== cover).slice(-1), film]);
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [cover]);
  return (
    <div className="cinema-photo" aria-hidden="true">
      {shown.map(({ cover: c, expose, warm }) => (
        <img
          key={c}
          src={coverAt(c, 300)}
          alt=""
          draggable={false}
          style={{ "--expose": expose.toFixed(2), "--warm": `${warm}deg` } as CSSProperties}
        />
      ))}
    </div>
  );
}

export function CinemaFrame({ children }: FrameProps) {
  return (
    <div className="frame cinema">
      <Photo />
      <header className="cinema-top" data-tauri-drag-region>
        <Ways />
        <Nav />
        <span className="cinema-end">
          <SearchButton text="Search" />
          <HubButton />
          <WindowKeys />
        </span>
      </header>
      <div className="body">
        <Sheet>{children}</Sheet>
        <SidePane />
      </div>
      <section className="cinema-bottom" aria-label="Player">
        <Timeline />
        <div className="cinema-song">
          <SongText />
          <Like />
        </div>
        <div className="cinema-keys">
          <Step way="previous" size={22} />
          <Main size={26} />
          <Step way="next" size={22} />
        </div>
        <div className="cinema-tools">
          <Tools />
        </div>
      </section>
      <Edges />
    </div>
  );
}
