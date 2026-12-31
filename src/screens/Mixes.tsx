import { PlaylistIcon, PlusIcon, SlidersHorizontalIcon } from "@phosphor-icons/react";
import { useEffect, useMemo } from "react";
import { CoverFour } from "@/components/CoverFour";
import { cardMenu, carry } from "@/components/cardMenu";
import { askNew } from "@/components/songMenu";
import { Button, type MenuEntry } from "@/components/ui";
import { count } from "@/lib/format";
import { useHistory } from "@/lib/history";
import { useLiked } from "@/lib/liked";
import {
  allMixes,
  decades,
  explain,
  fill,
  isOwn,
  type Mix,
  mixOf,
  ORDERS,
  useMixes,
} from "@/lib/mixes";
import { go, useNav } from "@/lib/nav";
import { usePlayer } from "@/lib/player";
import type { Song } from "@/lib/types";
import { useUi } from "@/lib/ui";
import { ListPage, type Shown, total } from "./Lists";
import { Card } from "./parts";

const makeMix = (liked: Song[]) =>
  useUi.getState().set({
    mixing: {
      id: "new-mix",
      title: "",
      rules: decades(liked)[0]?.rules ?? [],
      order: "mixed",
      most: 50,
    },
  });

export function useFilled(liked: Song[] | null) {
  const plays = useHistory((s) => s.plays);
  const own = useMixes((s) => s.own);
  return useMemo(() => {
    if (!liked) return [];
    const now = Date.now();
    const all = allMixes(own, liked).map((mix) => ({ mix, songs: fill(mix, liked, plays, now) }));
    return all.filter(({ mix, songs }) => isOwn(mix.id) || songs.length > 0);
  }, [liked, plays, own]);
}

export function MixCard({ mix, songs }: { mix: Mix; songs: Song[] }) {
  return (
    <Card
      to={{ at: "mix", id: mix.id }}
      title={mix.title}
      sub={count(songs.length, "song")}
      cover={null}
      face={<CoverFour songs={songs} />}
      onPlay={songs.length ? () => usePlayer.getState().play(songs, 0, false) : undefined}
      menu={() => mixMenu(mix, songs)}
      load={() => carry(mix.title, songs[0]?.album.cover ?? null, async () => songs)}
    />
  );
}

export const mixMenu = (mix: Mix, songs: Song[]): MenuEntry[] => [
  ...cardMenu(songs, () => go({ at: "mix", id: mix.id })),
  {
    icon: <SlidersHorizontalIcon size={17} weight="light" />,
    text: "Change the rules",
    run: () => useUi.getState().set({ mixing: mix }),
  },
  {
    icon: <PlaylistIcon size={17} weight="light" />,
    text: "Keep as a playlist",
    off: !songs.length,
    run: () => askNew(songs, mix.title),
  },
];

export function NewMix({ liked }: { liked: Song[] }) {
  return (
    <button type="button" className="card-new" onClick={() => makeMix(liked)}>
      <span>
        <PlusIcon size={26} weight="light" />
      </span>
      <b>New mix</b>
      <small>Set the rules yourself</small>
    </button>
  );
}

const none = (mix: Mix) =>
  mix.rules.some((r) => r.by === "heard")
    ? "This one fills itself while you listen."
    : "None of your liked songs fits these rules.";

export function MixPage({ id }: { id: string }) {
  const loaded = useLiked();
  const plays = useHistory((s) => s.plays);
  const own = useMixes((s) => s.own);
  const mix = mixOf(id, own);
  const liked = loaded.is === "ready" ? loaded.data : null;
  const songs = useMemo(
    () => (mix && liked ? fill(mix, liked, plays, Date.now()) : []),
    [mix, liked, plays],
  );
  useEffect(() => {
    if (!mix) useNav.getState().replace({ at: "library", id: "mixes" });
  }, [mix]);
  if (!mix) return null;
  const show = (): Shown => ({
    title: mix.title,
    cover: songs.find((s) => s.album.cover)?.album.cover ?? null,
    icon: <CoverFour songs={songs} />,
    wall: songs,
    sub: (
      <>
        {explain(mix)}
        <span className="sub-dim">{total(songs)}</span>
      </>
    ),
    about: `${ORDERS[mix.order]}. Fills itself from your liked songs.`,
    songs,
    none: none(mix),
    menu: [
      "gap",
      {
        icon: <PlaylistIcon size={17} weight="light" />,
        text: "Keep as a playlist",
        off: !songs.length,
        run: () => askNew(songs, mix.title),
      },
    ],
    more: (
      <Button onClick={() => useUi.getState().set({ mixing: mix })}>
        <SlidersHorizontalIcon size={16} />
        Rules
      </Button>
    ),
  });
  return <ListPage label="Mix" loaded={loaded} show={show} columns="list" keep={id} />;
}
