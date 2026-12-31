import { useEffect } from "react";
import { shelfId, songsIn, useExtensions } from "@/ext/host";
import { usePalette } from "@/lib/hooks";
import { useLiked } from "@/lib/liked";
import { FONTS } from "@/lib/looks";
import { overOf } from "@/lib/over-look";
import { everyList, feed, listsOf, queueOf, songsOf, tell, useOverlay } from "@/lib/overlay";
import { useOwn } from "@/lib/own";
import { useTheme, useWorn } from "@/lib/own-themes";
import { position, useCurrent, usePlayer } from "@/lib/player";
import { useShelf } from "@/lib/shelf";
import { calm } from "@/lib/stick";
import { grounds } from "@/lib/theme";
import type { Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { useFilled } from "@/screens/Mixes";
import { themeOf } from "@/themes";

function sendNow() {
  const { queue, playing, stalled, liked, volume, muted } = usePlayer.getState();
  const song = queue.songs[queue.at] ?? null;
  tell({
    now: {
      song,
      playing,
      stalled,
      liked: !!song && liked.has(song.id),
      at: position(),
      sent: Date.now(),
      volume,
      muted,
    },
  });
}

const NONE: Song[] = [];
function Feeding() {
  const shelves = useShelf();
  const liked = useLiked();
  const queue = usePlayer((s) => s.queue);
  const shown = useOverlay((s) => s.shown);
  const hearts = liked.is === "ready" ? liked.data : NONE;
  const files = useOwn((s) => s.songs);
  const mixes = useFilled(hearts);
  useEffect(() => {
    feed.liked = hearts;
    tell({ liked: songsOf(hearts) });
  }, [hearts]);
  useEffect(() => {
    feed.lists = everyList(shelves, hearts, files, mixes);
    tell({ lists: listsOf(feed.lists) });
  }, [shelves, hearts, files, mixes]);
  useEffect(() => tell({ queue: queueOf(queue.songs, queue.at) }), [queue]);
  useEffect(() => {
    sendNow();
    return usePlayer.subscribe((now, before) => {
      const same = (
        ["queue", "playing", "stalled", "base", "liked", "volume", "muted"] as const
      ).every((k) => now[k] === before[k]);
      if (!same) sendNow();
    });
  }, []);

  const theme = useTheme();
  const own = useWorn();
  const mood = useUi((s) => s.mood);
  const motion = useUi((s) => s.motion);
  const pace = useUi((s) => s.pace);
  const goes = useUi((s) => s.overlayGoes);
  const over = useUi((s) => s.over);
  const running = useExtensions((s) => s.running);
  useEffect(() => {
    const shelves = Object.entries(running).flatMap(([id, r]) =>
      r.shelves.map((s) => ({
        id: shelfId(id, s.id),
        name: s.title,
        songs: s.blocks.flatMap((b) => songsIn(id, b.songs)).slice(0, 200),
      })),
    );
    feed.extra = new Map(shelves.map((s) => [s.id, s.songs]));
    tell({ extra: shelves.map((s) => ({ id: s.id, name: s.name, discs: songsOf(s.songs) })) });
  }, [running]);
  const palette = usePalette(useCurrent()?.album.cover);
  useEffect(() => {
    queueMicrotask(() => {
      const style = getComputedStyle(document.documentElement);
      const read = (name: string) => style.getPropertyValue(name).trim();
      const { light } = themeOf(theme);
      const mine = own?.overlay ?? null;
      const ground = mine?.ground ?? (light ? null : own?.ground);
      tell({
        look: {
          font: mine?.font ? FONTS[mine.font].family : read("--font"),
          corner:
            mine?.corners === undefined
              ? read("--r-cover") || "8px"
              : `${Math.round(mine.corners * 0.55)}px`,
          accent: mine?.accent ?? (read(light ? "--cover-accent" : "--accent") || null),
          over: overOf(over, mine),
          ground: ground
            ? grounds(ground)
                .ground.map((v) => Math.round(v * 255))
                .join(" ")
            : null,
          css: mine?.css ?? "",
          theme,
          goes,
          calm: calm(),
          pace,
        },
      });
    });
  }, [theme, own, mood, motion, pace, goes, over, palette]);

  useEffect(() => {
    if (!shown) return;
    return useUi.subscribe((now, before) => {
      const word = now.toasts.at(-1);
      if (word && word.id !== before.toasts.at(-1)?.id && now.toasts.length >= before.toasts.length)
        tell({ word: word.text });
      if (now.prompt && !before.prompt)
        tell({ word: "Zoundtrack has a question for you in its own window." });
    });
  }, [shown]);
  return null;
}

export function OverlayFeed() {
  return useOverlay((s) => s.runs) ? <Feeding /> : null;
}
