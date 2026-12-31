import { CopyIcon, FolderOpenIcon, XIcon } from "@phosphor-icons/react";
import { invoke } from "@tauri-apps/api/core";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { count, date, time } from "@/lib/format";
import { useHistory } from "@/lib/history";
import { names } from "@/lib/names";
import { isFile, useOwn } from "@/lib/own";
import { SOURCES, sourceOf } from "@/lib/sources";
import type { Song } from "@/lib/types";
import { toast, useUi } from "@/lib/ui";
import { inApp } from "@/lib/window";
import { Cover } from "./Cover";
import { Button, IconButton } from "./ui";

const size = (bytes: number) =>
  bytes > 1_000_000_000
    ? `${(bytes / 1_000_000_000).toFixed(1)} GB`
    : `${(bytes / 1_000_000).toFixed(1)} MB`;

export function Details({ song }: { song: Song }) {
  const plays = useHistory((s) => s.plays);
  const file = useOwn((s) => s.files.find((f) => f.id === song.id));
  const tags = useOwn((s) => s.tags[song.id]);
  const match = useOwn((s) => s.matches[song.id]);
  const lists = useOwn((s) => s.lists).filter((l) => l.songs.some((x) => x.id === song.id));
  const heard = plays.filter((p) => p.song.id === song.id);
  const close = () => useUi.getState().set({ details: null });
  const facts: [string, ReactNode][] = [
    [
      "Album",
      song.album.title && `${song.album.title}${song.album.year ? `, ${song.album.year}` : ""}`,
    ],
    ["Length", time(song.seconds)],
    ["Comes from", SOURCES[sourceOf(song.id)]],
    ["Plays from", match && SOURCES[sourceOf(match.id)]],
    ["Added", song.addedAt && date(song.addedAt)],
    ["Heard", heard.length ? count(heard.length, "time") : "Not yet, or before Zoundtrack"],
    ["First time", heard.length > 0 && date(heard[0].at)],
    ["Last time", heard.length > 1 && date(heard[heard.length - 1].at)],
    ["Tags", tags?.join(", ")],
    ["In your playlists", lists.map((l) => l.title).join(", ")],
    ["Genre", file?.genre],
    [
      "File",
      file &&
        [
          file.kind?.toUpperCase(),
          file.kbps && `${file.kbps} kbit/s`,
          file.hz && `${file.hz / 1000} kHz`,
          file.size && size(file.size),
        ]
          .filter(Boolean)
          .join(", "),
    ],
    [
      "Loudness",
      file?.gain !== undefined &&
        `${file.gain > 0 ? "+" : ""}${file.gain.toFixed(1)} dB to match others`,
    ],
    ["Lies in", file?.path],
  ];
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content
            className="search details glass-live"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <header>
              <Cover src={song.album.cover} size={104} />
              <div>
                <Dialog.Title title={song.title}>{song.title}</Dialog.Title>
                <p>{names(song.artists)}</p>
              </div>
              <IconButton size="sm" label="Close" onClick={close}>
                <XIcon size={16} />
              </IconButton>
            </header>
            <dl>
              {facts.map(
                ([name, value]) =>
                  value && (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ),
              )}
            </dl>
            <footer>
              <Button
                onClick={() =>
                  navigator.clipboard
                    .writeText(`${names(song.artists)} - ${song.title}`)
                    .then(() => toast("Copied"))
                }
              >
                <CopyIcon size={16} />
                Copy artist and title
              </Button>
              {isFile(song) && (
                <Button
                  onClick={() =>
                    inApp &&
                    void invoke("own_show", { id: song.id }).catch(() =>
                      toast("This file is not where it was"),
                    )
                  }
                >
                  <FolderOpenIcon size={17} />
                  Show in folder
                </Button>
              )}
            </footer>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
