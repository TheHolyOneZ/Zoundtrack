import {
  CaretLeftIcon,
  CheckIcon,
  FolderOpenIcon,
  ImageSquareIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { Dialog } from "radix-ui";
import { type KeyboardEvent, useState } from "react";
import { count } from "@/lib/format";
import { useHistory } from "@/lib/history";
import { addToPlaylist, takeFromPlaylist, usePlaylists } from "@/lib/lists";
import { type Raw, toRaw } from "@/lib/match";
import { names } from "@/lib/names";
import {
  addToList,
  cleanTag,
  editFile,
  isFile,
  makeList,
  type OwnFile,
  removeFiles,
  setTag,
  songOf,
  tagsIn,
  takeFromList,
  useOwn,
} from "@/lib/own";
import { usePlayer } from "@/lib/player";
import { spotifyTakes } from "@/lib/sources";
import type { Song } from "@/lib/types";
import { toast, useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { inApp } from "@/lib/window";
import { Cover } from "./Cover";
import { usedLately } from "./songMenu";
import { Button, IconButton } from "./ui";

function Chip({
  text,
  state,
  onClick,
}: {
  text: string;
  state: "on" | "some" | "off";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="chip"
      data-slime=""
      data-state={state}
      aria-pressed={state === "on" ? true : state === "some" ? "mixed" : false}
      onClick={onClick}
    >
      <CheckIcon size={13} weight="bold" />
      <span>{text}</span>
    </button>
  );
}

function Adder({ label, onAdd }: { label: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    if (text.trim()) onAdd(text);
    setText("");
  };
  return (
    <span className="adder field-line">
      <PlusIcon size={14} />
      <input
        aria-label={label}
        placeholder={label}
        value={text}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        onBlur={add}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== "Enter" && e.key !== ",") return;
          e.preventDefault();
          add();
        }}
      />
    </span>
  );
}

const share = (have: number, all: number) => (have === 0 ? "off" : have === all ? "on" : "some");

function Tags({ songs }: { songs: Song[] }) {
  const tags = useOwn((s) => s.tags);
  const ids = songs.map((s) => s.id);
  const here = new Map(tagsIn(tags, new Set(ids)));
  const words = [...here.keys(), ...tagsIn(tags).map(([t]) => t)].filter(
    (t, i, all) => all.indexOf(t) === i,
  );
  return (
    <section>
      <h3>Tags</h3>
      <div className="chips">
        {words.slice(0, 24).map((tag) => {
          const state = share(here.get(tag) ?? 0, ids.length);
          return (
            <Chip
              key={tag}
              text={tag}
              state={state}
              onClick={() => setTag(ids, tag, state !== "on")}
            />
          );
        })}
        <Adder label="New tag" onAdd={(text) => cleanTag(text) && setTag(ids, text, true)} />
      </div>
    </section>
  );
}

function InLists({ songs }: { songs: Song[] }) {
  const lists = useOwn((s) => s.lists);
  const { inside, mine, songs: known } = usePlaylists();
  const ids = new Set(songs.map((s) => s.id));
  const fits = songs.every(spotifyTakes);
  return (
    <section>
      <h3>Playlists</h3>
      <div className="chips">
        <Adder label="New playlist" onAdd={(text) => makeList(text, songs)} />
        {lists.map((list) => {
          const have = list.songs.filter((s) => ids.has(s.id)).length;
          const state = share(have, ids.size);
          return (
            <Chip
              key={list.id}
              text={list.title}
              state={state}
              onClick={() => {
                if (state === "on") takeFromList(list.id, [...ids]);
                else {
                  usedLately(list.id);
                  addToList(list.id, songs);
                }
              }}
            />
          );
        })}
      </div>
      {inside && mine.length > 0 && (
        <>
          <h3>At Spotify</h3>
          {fits ? (
            <div className="chips">
              {mine.map((list) => {
                const there = known.get(list.id);
                const state = share(songs.filter((s) => there?.has(s.id)).length, songs.length);
                return (
                  <Chip
                    key={list.id}
                    text={list.title}
                    state={state}
                    onClick={() => {
                      if (state === "on") return void takeFromPlaylist(list.id, songs);
                      usedLately(list.id);
                      void addToPlaylist(list, songs);
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <p className="keep-hint">
              Playlists at Spotify only take songs from Spotify. The ones above take everything.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Details({ file, onBack }: { file: OwnFile; onBack?: () => void }) {
  const set = (values: Partial<OwnFile>) => editFile(file.id, values);
  const heard = useHistory((s) => s.plays.filter((p) => p.song.id === file.id).length);
  const [looking, setLooking] = useState(false);
  const look = async () => {
    setLooking(true);
    const raw = await invoke<Raw | null>("find_dress", { song: toRaw(songOf(file)) }).catch(
      () => null,
    );
    setLooking(false);
    if (!raw?.cover) return toast("No cover found for this title and artist");
    set({ cover: raw.cover, album: file.album || raw.album });
  };
  const field = (label: string, value: string, put: (text: string) => void, wide = true) => (
    <label className="field" data-wide={wide || undefined}>
      <span>{label}</span>
      <span className="field-line">
        <input
          defaultValue={value}
          key={value}
          spellCheck={false}
          onBlur={(e) => e.target.value !== value && put(e.target.value.trim())}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
      </span>
    </label>
  );
  return (
    <div className="keep-edit">
      {onBack && (
        <button type="button" className="link keep-back" onClick={onBack}>
          <CaretLeftIcon size={14} />
          All songs
        </button>
      )}
      <div className="keep-cover">
        <Cover src={file.cover} size={104} />
        <div>
          <Button
            onClick={() =>
              inApp &&
              invoke<string | null>("own_picture")
                .then((cover) => cover && set({ cover }))
                .catch(() => toast("This picture could not be read"))
            }
          >
            <ImageSquareIcon size={16} />
            Choose a cover
          </Button>
          <Button disabled={looking || !inApp} onClick={() => void look()}>
            <MagnifyingGlassIcon size={16} />
            {looking ? "Looking" : "Find one"}
          </Button>
          <p>Only Zoundtrack changes. Your file stays as it is.</p>
        </div>
      </div>
      {field("Title", file.title, (title) => title && set({ title }))}
      {field("Artists, with commas between them", file.artists.join(", "), (text) =>
        set({
          artists: text
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean),
        }),
      )}
      <div className="keep-pair">
        {field("Album", file.album, (album) => set({ album }))}
        {field(
          "Year",
          file.year ? String(file.year) : "",
          (y) => set({ year: Math.min(2100, Math.max(0, Number.parseInt(y, 10) || 0)) }),
          false,
        )}
      </div>
      {field("Genre", file.genre ?? "", (genre) => set({ genre }))}
      <dl className="file-facts">
        <dt>Kind</dt>
        <dd>
          {[
            file.kind?.toUpperCase(),
            file.kbps && `${file.kbps} kbit/s`,
            file.hz && `${file.hz / 1000} kHz`,
            file.size && `${(file.size / 1e6).toFixed(1)} MB`,
          ]
            .filter(Boolean)
            .join(", ") || "Not known"}
        </dd>
        <dt>Place</dt>
        <dd>{file.path}</dd>
        <dt>Heard</dt>
        <dd>{heard ? count(heard, "time") : "Not yet"}</dd>
      </dl>
    </div>
  );
}

export function Keep({ songs: given, fresh }: { songs: Song[]; fresh?: boolean }) {
  const files = useOwn((s) => s.files);
  const songsNow = useOwn((s) => s.songs);
  const songs = given.flatMap((s) => (isFile(s) ? (songsNow.find((x) => x.id === s.id) ?? []) : s));
  const [open, setOpen] = useState<string | null>(null);
  const single = given.length === 1 && isFile(given[0]) ? given[0].id : null;
  const file = files.find((f) => f.id === (single ?? open));
  const close = () => useUi.getState().set({ keeping: null });
  const title =
    given.length === 1 ? (songs[0]?.title ?? "") : count(songs.length, fresh ? "new song" : "song");
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content
            className="search mix keep glass-live"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <header className="search-field">
              <Dialog.Title className="keep-title">{title}</Dialog.Title>
              {given.length === 1 && songs[0] && (
                <span className="keep-by">{names(songs[0].artists)}</span>
              )}
              <span className="ml-auto" />
              <IconButton size="sm" label="Close" tip="bottom" onClick={close}>
                <XIcon size={16} />
              </IconButton>
            </header>
            <div className="search-main">
              <div className="mix-rules">
                <InLists songs={songs} />
                <Tags songs={songs} />
              </div>
              <aside className="keep-side">
                {file ? (
                  <Details
                    key={file.id}
                    file={file}
                    onBack={single ? undefined : () => setOpen(null)}
                  />
                ) : (
                  <ul>
                    {songs.slice(0, 200).map((song) => (
                      <li key={song.id}>
                        <button
                          type="button"
                          disabled={!isFile(song)}
                          onClick={() => setOpen(song.id)}
                        >
                          <Cover src={song.album.cover} size={36} />
                          <span>
                            <b>{song.title}</b>
                            <small>{names(song.artists)}</small>
                          </span>
                          {isFile(song) && <PencilSimpleIcon size={15} />}
                        </button>
                      </li>
                    ))}
                    {songs.length > 200 && <li>and {count(songs.length - 200, "more song")}</li>}
                  </ul>
                )}
              </aside>
            </div>
            <footer className="mix-foot">
              {single && (
                <>
                  <Button
                    kind="quiet"
                    onClick={() =>
                      inApp &&
                      invoke("own_show", { id: single }).catch(() =>
                        toast("This file is not where it was"),
                      )
                    }
                  >
                    <FolderOpenIcon size={17} />
                    Show in folder
                  </Button>
                  <Button
                    kind="quiet"
                    onClick={() => {
                      close();
                      done(
                        "Removed from here. The file itself is still there.",
                        file?.title ?? "the file",
                        removeFiles([single]),
                      );
                    }}
                  >
                    <TrashIcon size={16} />
                    Remove
                  </Button>
                </>
              )}
              <span className="ml-auto" />
              {fresh && (
                <Button
                  onClick={() => {
                    close();
                    usePlayer.getState().play(songs, 0, false);
                  }}
                >
                  Play them
                </Button>
              )}
              <Button kind="main" onClick={close}>
                Done
              </Button>
            </footer>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
