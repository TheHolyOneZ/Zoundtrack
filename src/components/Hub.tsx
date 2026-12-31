import {
  ArchiveIcon,
  ClipboardTextIcon,
  ExportIcon,
  FileArrowUpIcon,
  FileIcon,
  type Icon,
  LinkSimpleIcon,
  MusicNotesPlusIcon,
  PaintBrushIcon,
  PlaylistIcon,
  PuzzlePieceIcon,
  TextAlignLeftIcon,
  TrayArrowDownIcon,
  UserCirclePlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { useExtensions } from "@/ext/host";
import { count } from "@/lib/format";
import {
  bringFile,
  bringText,
  giveBackup,
  giveExtension,
  giveOwn,
  giveTheme,
  keepSeveral,
  type ListWay,
} from "@/lib/hub";
import { makeList, pick, useOwn } from "@/lib/own";
import { useThemes } from "@/lib/own-themes";
import type { Named } from "@/lib/parse";
import { useUi } from "@/lib/ui";
import { keys } from "@/lib/window";
import { bring } from "./Drop";
import { Button, IconButton, MenuButton, type MenuEntry, Tabs, Tip } from "./ui";

export function HubButton() {
  return (
    <Tip text="Bring in, give away" side="bottom">
      <button
        type="button"
        className="hub-button"
        aria-label="Bring in, give away"
        onClick={() => useUi.setState({ hub: "in" })}
      >
        <TrayArrowDownIcon size={17} />
      </button>
    </Tip>
  );
}

const WAYS: [ListWay, Icon, string, string][] = [
  ["code", ClipboardTextIcon, "Copy as a code", "for a chat"],
  ["zlist", FileIcon, "File for Zoundtrack", ".zlist"],
  ["m3u8", FileIcon, "File for other players", ".m3u8"],
  ["csv", FileIcon, "Table", ".csv"],
  ["copy", TextAlignLeftIcon, "Copy as text", ""],
];
export const giveMenu = (give: (way: ListWay) => void): MenuEntry[] =>
  WAYS.map(([way, Shape, text, side]) => ({
    icon: <Shape size={17} weight="light" />,
    text,
    side,
    run: () => give(way),
  }));

function In() {
  const [text, setText] = useState("");
  const [lost, setLost] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  const take = async (what: string) => setLost(!!what.trim() && !(await bringText(what, true)));
  return (
    <div className="hub-in">
      <div className="hub-paste">
        <textarea
          ref={field}
          aria-label="Paste anything"
          placeholder={"Paste a link, a code, or a list of songs"}
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setLost(false);
          }}
          onPaste={(e) => {
            const what = e.clipboardData.getData("text/plain");
            if (what.trim().length < 6) return;
            e.preventDefault();
            setText(what);
            void take(what);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey) return;
            e.preventDefault();
            void take(text);
          }}
        />
        <Button kind="main" disabled={!text.trim()} onClick={() => void take(text)}>
          Open
        </Button>
      </div>
      {lost && (
        <p className="hub-lost" role="alert">
          Zoundtrack does not know what this is. Links of playlists work, codes that begin with zt1,
          tables, and lists with “Artist - Title” in each line.
        </p>
      )}
      <div className="hub-ways">
        <button type="button" onClick={() => void bringFile()}>
          <FileArrowUpIcon size={26} weight="light" />
          <b>Open a file</b>
          <small>Playlists, themes, extensions, backups</small>
        </button>
        <button
          type="button"
          onClick={async () => {
            const paths = await pick(false);
            if (!paths.length) return;
            useUi.setState({ hub: null });
            void bring(paths, "new");
          }}
        >
          <MusicNotesPlusIcon size={26} weight="light" />
          <b>Add music</b>
          <small>Songs and videos become a playlist</small>
        </button>
        <button
          type="button"
          onClick={() => useUi.setState({ hub: null, linking: { place: "soundcloud", text: "" } })}
        >
          <UserCirclePlusIcon size={26} weight="light" />
          <b>Your profile</b>
          <small>Likes and playlists from SoundCloud or YouTube</small>
        </button>
      </div>
      <dl className="hub-knows">
        <dt>
          <LinkSimpleIcon size={16} /> Links
        </dt>
        <dd>Playlists, albums and songs from Spotify, YouTube, SoundCloud, Apple Music, Deezer</dd>
        <dt>
          <FileIcon size={16} /> Files
        </dt>
        <dd>
          m3u, tables from Exportify, TuneMyMusic and Soundiiz, Library.xml from Apple's Music app,
          and the zips from “Download your data” at Spotify and from Google Takeout
        </dd>
        <dt>
          <ClipboardTextIcon size={16} /> Anywhere
        </dt>
        <dd>
          Press {keys("Ctrl V")} or drop a file on the window, on every page. You do not have to
          open this first.
        </dd>
      </dl>
    </div>
  );
}

function Line({
  icon: Shape,
  title,
  sub,
  ways,
}: {
  icon: Icon;
  title: string;
  sub: string;
  ways: () => MenuEntry[];
}) {
  return (
    <div className="hub-line">
      <Shape size={20} weight="light" />
      <span>
        <b title={title}>{title}</b>
        <small>{sub}</small>
      </span>
      <MenuButton items={ways}>
        <Button>
          <ExportIcon size={16} />
          Give
        </Button>
      </MenuButton>
    </div>
  );
}

const both = (give: (way: "file" | "code") => unknown): MenuEntry[] => [
  {
    icon: <ClipboardTextIcon size={17} weight="light" />,
    text: "Copy as a code",
    side: "for a chat",
    run: () => void give("code"),
  },
  {
    icon: <FileIcon size={17} weight="light" />,
    text: "Save as a file",
    run: () => void give("file"),
  },
];

function Out() {
  const lists = useOwn((s) => s.lists);
  const themes = useThemes((s) => s.all);
  const extensions = useExtensions((s) => s.all);
  return (
    <div className="hub-out">
      <div className="hub-line hub-all">
        <ArchiveIcon size={24} weight="light" />
        <span>
          <b>Everything in one file</b>
          <small>
            Playlists, tags, themes, extensions, settings and your listening. For a new computer, or
            just to be safe. Without logins and music files.
          </small>
        </span>
        <Button kind="main" onClick={() => void giveBackup()}>
          Save a backup
        </Button>
      </div>
      {themes.length > 0 && <h3>Themes</h3>}
      {themes.map((t) => (
        <Line
          key={t.id}
          icon={PaintBrushIcon}
          title={t.name}
          sub={t.by ? `By ${t.by}` : "Your theme"}
          ways={() => both((way) => giveTheme(t, way))}
        />
      ))}
      {extensions.length > 0 && <h3>Extensions</h3>}
      {extensions.map((e) => (
        <Line
          key={e.id}
          icon={PuzzlePieceIcon}
          title={e.name}
          sub={`Version ${e.version}`}
          ways={() => both((way) => giveExtension(e, way))}
        />
      ))}
      {lists.length > 0 && <h3>Playlists</h3>}
      {lists.map((l) => (
        <Line
          key={l.id}
          icon={PlaylistIcon}
          title={l.title}
          sub={count(l.songs.length, "song")}
          ways={() => giveMenu((way) => giveOwn(l.id, way))}
        />
      ))}
    </div>
  );
}

export function Hub() {
  const hub = useUi((s) => s.hub);
  const close = () => useUi.setState({ hub: null });
  if (!hub) return null;
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content
            className="search hub glass-live"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <Dialog.Title className="sr-only">Bring in, give away</Dialog.Title>
            <header>
              <Tabs
                label="Direction"
                value={hub}
                options={[
                  ["in", "Bring in"],
                  ["out", "Give away"],
                ]}
                onChange={(hub) => useUi.setState({ hub })}
              />
              <IconButton size="sm" label="Close" tip="bottom" onClick={close}>
                <XIcon size={16} />
              </IconButton>
            </header>
            {hub === "in" ? <In /> : <Out />}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Several({ from, lists }: { from: string; lists: Named[] }) {
  const [on, setOn] = useState(() => new Set(lists.map((_, i) => i)));
  const close = () => useUi.setState({ several: null });
  const chosen = lists.filter((_, i) => on.has(i));
  const flip = (i: number) =>
    setOn((now) => {
      const next = new Set(now);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content className="search several glass-live" aria-describedby={undefined}>
            <header>
              <Dialog.Title>
                {count(lists.length, "playlist")} from {from}
              </Dialog.Title>
              <button
                type="button"
                className="link"
                onClick={() => setOn(new Set(on.size ? [] : lists.map((_, i) => i)))}
              >
                {on.size ? "None" : "All"}
              </button>
            </header>
            <div className="search-list">
              {lists.map((l, i) => (
                <label key={i} className="several-row">
                  <input type="checkbox" checked={on.has(i)} onChange={() => flip(i)} />
                  <b title={l.title}>{l.title}</b>
                  <small>{count(l.songs.length, "song")}</small>
                </label>
              ))}
            </div>
            <footer>
              <Button onClick={close}>Cancel</Button>
              <Button
                kind="main"
                disabled={!chosen.length}
                onClick={() => {
                  close();
                  keepSeveral(chosen, makeList);
                }}
              >
                Keep {count(chosen.length, "playlist")}
              </Button>
            </footer>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
