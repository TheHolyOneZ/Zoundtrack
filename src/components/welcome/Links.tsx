import { CheckIcon, FileArrowUpIcon, LinkSimpleIcon } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useState } from "react";
import { behind, dress, isLink, type Opened, sayTrouble } from "@/lib/bring";
import { keepOpened } from "@/lib/follow";
import { count } from "@/lib/format";
import { bringFile } from "@/lib/hub";
import { makeList, useOwn } from "@/lib/own";
import { useUi } from "@/lib/ui";
import { Cover } from "../Cover";

type From = "spotify" | "links";
const came: Record<From, string[]> = { spotify: [], links: [] };
export const cameIn = (from: From) => came[from].length;

export function Links({ from, example, file }: { from: From; example: string; file: ReactNode }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [ids, setIds] = useState(came[from]);
  const lists = useOwn((s) => s.lists);
  const keep = (id: string) => {
    came[from] = [id, ...came[from]];
    setIds(came[from]);
  };
  const take = async (link: string) => {
    if (!isLink(link)) return setWrong("This is no link to a playlist, an album or a song.");
    setBusy(true);
    setWrong(null);
    try {
      const opened = await behind(link);
      if (!opened.songs.length) return setWrong("There are no songs behind this link.");
      keep(keepOpened(opened));
      setText("");
    } catch (why) {
      setWrong(sayTrouble(why));
    } finally {
      setBusy(false);
    }
  };
  const several = useUi((s) => s.several);
  const opened = useUi((s) => s.opened);
  useEffect(() => {
    const more: (Opened | { title: string; songs: Opened["songs"] })[] = several
      ? several.lists
      : opened
        ? [opened]
        : [];
    if (!more.length) return;
    useUi.setState({ several: null, opened: null });
    for (const l of [...more].reverse()) keep(makeList(l.title, l.songs));
    void dress();
  }, [several, opened]);
  const here = ids.flatMap((id) => lists.find((l) => l.id === id) ?? []);
  return (
    <div className="welcome-links">
      <form
        className="welcome-field"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !busy) void take(text.trim());
        }}
      >
        <LinkSimpleIcon size={19} />
        <input
          aria-label="Link"
          placeholder={example}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setWrong(null);
          }}
          onPaste={(e) => {
            const link = e.clipboardData.getData("text").trim();
            if (!isLink(link) || busy) return;
            e.preventDefault();
            setText(link);
            void take(link);
          }}
        />
        <button type="submit" disabled={!text.trim() || busy}>
          {busy ? "Looking" : "Take it"}
        </button>
      </form>
      {wrong && (
        <p className="welcome-wrong" role="alert">
          {wrong}
        </p>
      )}
      {here.length > 0 ? (
        <ul className="welcome-came" aria-label="Came in">
          {here.slice(0, 5).map((l) => (
            <li key={l.id}>
              <Cover src={l.cover ?? l.songs[0]?.album.cover ?? null} size={40} />
              <b title={l.title}>{l.title}</b>
              <small>{count(l.songs.length, "song")}</small>
              <CheckIcon size={16} weight="bold" />
            </li>
          ))}
          {here.length > 5 && <li className="welcome-rest">and {here.length - 5} more</li>}
        </ul>
      ) : (
        <div className="welcome-file">
          <p>{file}</p>
          <button type="button" className="welcome-quiet" onClick={() => void bringFile()}>
            <FileArrowUpIcon size={17} />
            Open the file
          </button>
        </div>
      )}
    </div>
  );
}
