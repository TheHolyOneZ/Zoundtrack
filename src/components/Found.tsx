import { PlayIcon, PlaylistIcon, PlusIcon, UserIcon, XIcon } from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { type Opened, sayCount, serviceOf } from "@/lib/bring";
import { canFollow, keepOpened } from "@/lib/follow";
import { time } from "@/lib/format";
import { names } from "@/lib/names";
import { go } from "@/lib/nav";
import { usePlayer } from "@/lib/player";
import { dropHere } from "@/lib/shelf";
import { useUi } from "@/lib/ui";
import { done } from "@/lib/undo";
import { Cover } from "./Cover";
import { targets } from "./songMenu";
import { Button, IconButton, MenuButton, Toggle } from "./ui";

export function Found({ opened }: { opened: Opened }) {
  const { songs, title, cover, link, profile } = opened;
  const can = canFollow(opened);
  const [stay, setStay] = useState(true);
  const close = () => useUi.getState().set({ opened: null });
  const keep = () => {
    close();
    const id = keepOpened(opened, stay);
    go({ at: "own", id });
    done(`${title} is one of your playlists now`, title, () => dropHere(id));
  };
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content
            className="search found glass-live"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <header>
              <Cover src={cover ?? songs[0]?.album.cover ?? null} size={112} />
              <div>
                <Dialog.Title title={title}>{title}</Dialog.Title>
                <p>
                  {opened.kind === "song" && songs[0]
                    ? `${names(songs[0].artists)}, from ${opened.from}`
                    : sayCount(opened)}
                </p>
                <div className="found-keys">
                  {opened.kind === "list" && (
                    <Button kind="main" onClick={keep}>
                      <PlusIcon size={16} />
                      Keep as a playlist
                    </Button>
                  )}
                  {profile && (
                    <Button
                      onClick={() => {
                        close();
                        useUi.setState({ linking: { place: "soundcloud", text: link ?? "" } });
                      }}
                    >
                      <UserIcon size={16} />
                      This is my profile
                    </Button>
                  )}
                  <Button
                    kind={opened.kind === "song" ? "main" : "plain"}
                    onClick={() => {
                      close();
                      usePlayer.getState().play(songs, 0, false);
                    }}
                  >
                    <PlayIcon size={14} weight="fill" />
                    Play
                  </Button>
                  <MenuButton items={() => targets(songs)}>
                    <Button>
                      <PlaylistIcon size={17} weight="light" />
                      Add to playlist
                    </Button>
                  </MenuButton>
                </div>
              </div>
              <IconButton size="sm" label="Close" tip="bottom" onClick={close}>
                <XIcon size={16} />
              </IconButton>
            </header>
            {can && (
              <div className="found-stay">
                <span>
                  Keep it up to date
                  <small>When it changes on {serviceOf(link ?? "")}, it changes here too</small>
                </span>
                <Toggle label="Keep it up to date" on={stay} onChange={setStay} />
              </div>
            )}
            <ul className="search-list">
              {songs.slice(0, 300).map((song, i) => (
                <li key={`${song.id}${i}`} className="hit">
                  <Cover src={song.album.cover} size={32} />
                  <b>{song.title}</b>
                  <small>{names(song.artists)}</small>
                  <em>{song.seconds ? time(song.seconds) : ""}</em>
                </li>
              ))}
            </ul>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
