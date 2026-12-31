import {
  ArrowsClockwiseIcon,
  FileAudioIcon,
  FolderOpenIcon,
  ImageSquareIcon,
  LinkBreakIcon,
  PlaylistIcon,
  SquaresFourIcon,
  TagIcon,
  TextAlignLeftIcon,
} from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useMemo, useState } from "react";
import { CoverFour } from "@/components/CoverFour";
import { bring } from "@/components/Drop";
import { askNew } from "@/components/songMenu";
import { Button } from "@/components/ui";
import { serviceOf } from "@/lib/bring";
import { lookNow, unfollow } from "@/lib/follow";
import { ago, count } from "@/lib/format";
import type { Loaded } from "@/lib/hooks";
import { go, useNav } from "@/lib/nav";
import { changeList, makeList, pick, removeFiles, songsOf, tagsIn, useOwn } from "@/lib/own";
import { say } from "@/lib/shelf";
import type { Song } from "@/lib/types";
import { toast, useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { inApp } from "@/lib/window";
import { AddSongs, addSongs, ListPage, nameNext, type Shown, total, useList } from "./Lists";
import { Page } from "./parts";

const choose = () => pick(false).then((paths) => bring(paths, "add"));

function AddButtons() {
  return (
    <>
      <Button onClick={choose}>
        <FileAudioIcon size={17} />
        Add files
      </Button>
      <Button onClick={() => go({ at: "folders" })}>
        <FolderOpenIcon size={17} />
        Folders and rules
      </Button>
    </>
  );
}

function useTagged(songs: Song[]) {
  const tags = useOwn((s) => s.tags);
  const [on, setOn] = useState<string[]>([]);
  const left = useMemo(
    () => (on.length ? songs.filter((s) => on.every((t) => tags[s.id]?.includes(t))) : songs),
    [songs, on, tags],
  );
  const words = useMemo(() => tagsIn(tags, new Set(left.map((s) => s.id))), [tags, left]);
  const all = [
    ...on.map((t): [string, number] => [t, left.length]),
    ...words.filter(([t]) => !on.includes(t)),
  ];
  const row = all.length > 0 && (
    <div className="chips chips-row" role="group" aria-label="Tags">
      <TagIcon size={17} weight="light" />
      {all.slice(0, 18).map(([tag, many]) => (
        <button
          key={tag}
          type="button"
          className="chip"
          data-slime=""
          data-state={on.includes(tag) ? "on" : "off"}
          aria-pressed={on.includes(tag)}
          onClick={() =>
            setOn((now) => (now.includes(tag) ? now.filter((t) => t !== tag) : [...now, tag]))
          }
        >
          <span>{tag}</span>
          <em>{many}</em>
        </button>
      ))}
    </div>
  );
  return [left, row] as const;
}

function Welcome() {
  return (
    <Page label="My files">
      {() => (
        <div className="welcome">
          <div className="welcome-pile" aria-hidden="true">
            {["mp3", "flac", "mp4", "opus", "webm"].map((kind) => (
              <span key={kind}>{kind}</span>
            ))}
          </div>
          <h1 className="hero">Your own music goes here</h1>
          <p>
            Drop files, videos or whole folders anywhere on this window. They play with the same
            equalizer, lyrics and mixes as everything else, and your files are never changed.
          </p>
          <div className="flex gap-2">
            <AddButtons />
          </div>
        </div>
      )}
    </Page>
  );
}

const forget = (songs: Song[]) =>
  done(
    `Removed ${say(songs)} from here. The files themselves are still there.`,
    say(songs),
    removeFiles(songs.map((s) => s.id)),
  );

export function FilesPage({ find }: { find: string }) {
  const songs = useOwn((s) => s.songs);
  const read = useOwn((s) => s.read);
  const [tagged, row] = useTagged(songs);
  const loaded = useMemo((): Loaded<Song[]> => ({ is: "ready", data: tagged }), [tagged]);
  if (!read) return null;
  if (!songs.length) return <Welcome />;
  const show = (all: Song[]): Shown => ({
    title: "My files",
    cover: null,
    icon: <CoverFour songs={songs} />,
    wall: songs,
    sub: total(all),
    songs: all,
    none: "No file has all of these tags.",
    more: <AddButtons />,
    menu: [
      "gap",
      {
        icon: <PlaylistIcon size={17} weight="light" />,
        text: "New playlist with these",
        off: !all.length,
        run: () => askNew(all),
      },
    ],
    below: row,
  });
  return (
    <ListPage
      label="My files"
      loaded={loaded}
      show={(all) => ({ ...show(all), remove: forget })}
      columns="list"
      find={find}
      free
    />
  );
}

const chooseCover = (id: string) =>
  inApp &&
  invoke<string | null>("own_picture")
    .then((cover) => cover && changeList(id, () => ({ cover })))
    .catch(() => toast("This picture could not be read"));

const askAbout = (id: string, about = "") =>
  useUi.getState().set({
    prompt: {
      title: "What is this playlist about?",
      value: about,
      placeholder: "A line or two",
      yes: "Save",
      run: (text) => changeList(id, () => ({ about: text })),
    },
  });

export function OwnListPage({ id }: { id: string }) {
  const list = useOwn((s) => s.lists.find((l) => l.id === id));
  const files = useOwn((s) => s.songs);
  const read = useOwn((s) => s.read);
  const songs = useMemo(() => (list ? songsOf(list, files) : []), [list, files]);
  const [tagged, row] = useTagged(songs);
  const loaded = useMemo((): Loaded<Song[]> => ({ is: "ready", data: tagged }), [tagged]);
  const { name, rename, menu } = useList(id, list?.title ?? "", true, {
    about: list?.about,
    cover: list?.cover,
  });
  useEffect(() => {
    if (read && !list) useNav.getState().replace({ at: "library", id: "playlists" });
  }, [read, list]);
  if (!list) return null;
  const show = (all: Song[]): Shown => ({
    title: list.title,
    cover: list.cover ?? songs.find((s) => s.album.cover)?.album.cover ?? null,
    icon: list.cover ? undefined : <CoverFour songs={songs} />,
    wall: songs,
    sub: (
      <>
        {list.follows ? `From ${serviceOf(list.follows.link)}` : "Your playlist"}
        <span className="sub-dim">{total(all)}</span>
        {list.follows && (
          <span className="sub-dim">
            {list.follows.gone
              ? "not shown there any more, this is the last state"
              : `up to date, looked ${ago(list.follows.at)}`}
          </span>
        )}
      </>
    ),
    about: list.about,
    songs: all,
    none: "Drag songs or files in here, or look for some. It takes music from everywhere.",
    below: row,
    name,
    rename,
    renameAbout: () => askAbout(id, list.about),
    list: id,
    add: () => addSongs(id),
    more: <AddSongs id={id} />,
    menu: menu(songs, [
      ...(list.follows
        ? [
            {
              icon: <ArrowsClockwiseIcon size={17} weight="light" />,
              text: "Look for changes now",
              run: () =>
                void lookNow(id).then(
                  (n) => toast(n ? `${count(n, "new song")} came in` : "Nothing new"),
                  () => toast("No answer. Try it again later."),
                ),
            },
            {
              icon: <LinkBreakIcon size={17} weight="light" />,
              text: "Do not keep it up to date",
              run: () => unfollow(id),
            },
          ]
        : []),
      {
        icon: <TextAlignLeftIcon size={17} weight="light" />,
        text: list.about ? "Change the description" : "Add a description",
        run: () => askAbout(id, list.about),
      },
      {
        icon: <ImageSquareIcon size={17} weight="light" />,
        text: "Choose a cover",
        run: () => void chooseCover(id),
      },
      ...(list.cover
        ? [
            {
              icon: <SquaresFourIcon size={17} weight="light" />,
              text: "Covers of the songs again",
              run: () => changeList(id, () => ({ cover: null })),
            },
          ]
        : []),
    ]),
  });
  return <ListPage label="Playlist" loaded={loaded} show={show} columns="list" keep={id} free />;
}

export const newList = () => {
  const id = makeList("New playlist");
  nameNext(id);
  useNav.getState().go({ at: "own", id });
};
