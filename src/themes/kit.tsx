import { SkipBackIcon, SkipForwardIcon } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef } from "react";
import { Artists } from "@/components/Artists";
import { placeAt, usePlaces } from "@/components/arranged";
import { PlayPause } from "@/components/PlayPause";
import { go, useRoute } from "@/lib/nav";
import { useCurrent, usePlayer } from "@/lib/player";
import { isResting } from "@/lib/rest";
import { calm } from "@/lib/stick";
import { useUi } from "@/lib/ui";

export function usePlace() {
  const places = usePlaces();
  return places[placeAt(places, useRoute())] ?? null;
}

export function Nav({
  mark,
  icons,
}: {
  mark?: (i: number, on: boolean) => ReactNode;
  icons?: boolean;
}) {
  const places = usePlaces();
  const at = placeAt(places, useRoute());
  return (
    <nav className="places" aria-label="Main">
      {places.map((p, i) => (
        <button
          key={p.id}
          type="button"
          title={p.name}
          aria-current={i === at ? "page" : undefined}
          onClick={() => go(p.route)}
        >
          {mark?.(i, i === at)}
          {icons && p.icon(19, i === at)}
          <span>{p.name}</span>
        </button>
      ))}
    </nav>
  );
}

export function Main({ size = 20 }: { size?: number }) {
  const playing = usePlayer((s) => s.playing);
  const none = usePlayer((s) => s.queue.songs.length === 0);
  return (
    <button
      type="button"
      className="k-main"
      aria-label={playing ? "Pause" : "Play"}
      disabled={none}
      onClick={usePlayer.getState().toggle}
    >
      <PlayPause playing={playing} size={size} />
    </button>
  );
}

export function Step({ way, size = 19 }: { way: "previous" | "next"; size?: number }) {
  const none = usePlayer((s) => s.queue.songs.length === 0);
  const { previous, skip } = usePlayer.getState();
  const Shape = way === "next" ? SkipForwardIcon : SkipBackIcon;
  return (
    <button
      type="button"
      className="k-step"
      data-move={way}
      aria-label={way === "next" ? "Next" : "Previous"}
      disabled={none}
      onClick={() => (way === "next" ? skip() : previous())}
    >
      <Shape size={size} weight="fill" />
    </button>
  );
}

export function useBlink<T extends HTMLElement>() {
  const box = useRef<T>(null);
  useEffect(() => {
    if (calm()) return;
    const timer = setInterval(() => {
      if (!isResting()) box.current?.toggleAttribute("data-off");
    }, 560);
    return () => clearInterval(timer);
  }, []);
  return box;
}

export function SongText() {
  const song = useCurrent();
  const side = useUi((s) => s.side);
  return (
    <div className="k-song">
      <button
        type="button"
        title={song?.title}
        onClick={() => useUi.getState().set({ side: side === "now" ? null : "now" })}
      >
        {song?.title ?? "Pick something to play"}
      </button>
      <span>{song && <Artists of={song.artists} />}</span>
    </div>
  );
}
