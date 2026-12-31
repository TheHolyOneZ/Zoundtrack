import { useEffect, useRef } from "react";
import { Cover } from "@/components/Cover";
import { HubButton } from "@/components/Hub";
import { Timeline } from "@/components/PlayerBar";
import { SidePane } from "@/components/SidePane";
import { Edges, SearchButton, Ways, WindowKeys } from "@/components/TopBar";
import { onSlow } from "@/lib/clock";
import { useWorn } from "@/lib/own-themes";
import { onPosition, useCurrent, usePlayer } from "@/lib/player";
import { calm } from "@/lib/stick";
import { useUi } from "@/lib/ui";
import { Main, Nav, SongText, Step } from "./kit";
import { type FrameProps, Like, Sheet, Tools } from "./parts";

function draw(canvas: HTMLCanvasElement, far: number) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const scale = devicePixelRatio || 1;
  const { width: w, height: h } = canvas;
  g.clearRect(0, 0, w, h);
  g.strokeStyle = getComputedStyle(canvas).color;
  g.beginPath();
  const step = 150 * scale;
  for (let i = -Math.ceil((w * 3) / step); i <= (w * 3) / step; i++) {
    g.moveTo(w / 2 + i * step * 0.2, 0);
    g.lineTo(w / 2 + i * step, h);
  }
  for (let i = 0; i < 11; i++) {
    const y = h / (1 + (i + 1 - far) * 0.8);
    g.moveTo(0, y);
    g.lineTo(w, y);
  }
  g.lineWidth = 1.5 * scale;
  g.stroke();
}

export function Road() {
  const road = useRef<HTMLCanvasElement>(null);
  const sun = useRef<HTMLElement>(null);
  const at = useRef(0);
  const playing = usePlayer((s) => s.playing);
  const mood = `${useUi((s) => s.mood)}${useWorn()?.colors ?? ""}`;
  const seconds = useCurrent()?.seconds ?? 0;
  useEffect(() => {
    const canvas = road.current;
    if (!canvas) return;
    const watch = new ResizeObserver(() => {
      const scale = devicePixelRatio || 1;
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      draw(canvas, at.current);
    });
    watch.observe(canvas);
    const stop =
      playing && !calm()
        ? onSlow((step) => {
            at.current = (at.current + step * 0.62) % 1;
            draw(canvas, at.current);
          })
        : () => {};
    return () => {
      watch.disconnect();
      stop();
    };
  }, [playing, mood]);
  useEffect(() => {
    let shown = -1;
    return onPosition((now) => {
      const place = Math.round((seconds ? now / seconds : 0) * 400) / 4;
      if (!sun.current || place === shown) return;
      shown = place;
      sun.current.style.left = `calc(${place}% - 46px)`;
    });
  }, [seconds]);
  return (
    <div className="neon-world" aria-hidden="true">
      <div className="neon-sky">
        <i ref={sun} className="neon-sun" />
      </div>
      <div className="neon-road">
        <canvas ref={road} />
      </div>
    </div>
  );
}

export function NeonFrame({ children }: FrameProps) {
  const song = useCurrent();
  return (
    <div className="frame neon">
      <Road />
      <header className="neon-top" data-tauri-drag-region>
        <span>
          <Ways />
          <SearchButton text="Search" />
          <HubButton />
        </span>
        <Nav />
        <WindowKeys />
      </header>
      <div className="body">
        <Sheet>{children}</Sheet>
        <SidePane />
      </div>
      <section className="neon-bar" aria-label="Player">
        <Timeline />
        <div className="neon-song">
          <Cover src={song?.album.cover ?? null} size={56} />
          <SongText />
          <Like />
        </div>
        <div className="neon-keys">
          <Step way="previous" size={22} />
          <Main size={26} />
          <Step way="next" size={22} />
        </div>
        <div className="neon-tools">
          <Tools />
        </div>
      </section>
      <Edges />
    </div>
  );
}
