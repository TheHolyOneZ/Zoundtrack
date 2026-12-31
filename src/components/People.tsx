import {
  ArrowLeftIcon,
  CheckIcon,
  FileArrowUpIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Dialog } from "radix-ui";
import { type ReactNode, useEffect, useState } from "react";
import {
  connect,
  findPeople,
  type Going,
  listsOf,
  type Person,
  type Theirs,
  useFollow,
} from "@/lib/follow";
import { count } from "@/lib/format";
import { bringFile } from "@/lib/hub";
import type { WebPlace } from "@/lib/match";
import { go } from "@/lib/nav";
import { type Linked, useOwn } from "@/lib/own";
import { toast, useUi } from "@/lib/ui";
import { Cover } from "./Cover";
import { Button, IconButton, Tabs, Toggle } from "./ui";

export const PLACE: Record<WebPlace, string> = { soundcloud: "SoundCloud", youtube: "YouTube" };
const close = () => useUi.setState({ linking: null });

const gives = ({ likes, lists }: Pick<Person, "likes" | "lists">) =>
  [likes !== null && count(likes, "like"), lists !== null && count(lists, "playlist")]
    .filter(Boolean)
    .join(", ");

function Face({ of, size }: { of: Pick<Person, "cover">; size: number }) {
  return <Cover src={of.cover} size={size} round person />;
}

export function Find({
  place,
  start,
  onPick,
}: {
  place: WebPlace;
  start: string;
  onPick: (p: Person) => void;
}) {
  const [text, setText] = useState(start);
  const [found, setFound] = useState<Person[] | "wait" | "offline" | null>(null);
  useEffect(() => {
    const wanted = text.trim();
    if (wanted.length < 2) return setFound(null);
    let live = true;
    setFound((now) => (Array.isArray(now) ? now : "wait"));
    const timer = setTimeout(
      () =>
        findPeople(place, wanted).then(
          (all) => live && setFound(all),
          (why) => live && setFound(why === "offline" ? "offline" : []),
        ),
      350,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, place]);
  return (
    <>
      <label className="search-field people-field">
        <MagnifyingGlassIcon size={20} weight="light" />
        <input
          aria-label={`Your profile on ${PLACE[place]}`}
          placeholder={
            place === "soundcloud"
              ? "Your name on SoundCloud, or its link"
              : "Your @name on YouTube, or its link"
          }
          value={text}
          spellCheck={false}
          autoFocus
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="people-found">
        {found === null && (
          <div className="people-say">
            {place === "soundcloud" ? (
              <p>
                No password and no key. Zoundtrack reads what your profile shows to everybody: your
                likes and your public playlists. They stay up to date by themselves.
              </p>
            ) : (
              <p>
                No password and no key. Zoundtrack reads the playlists your channel shows to
                everybody, and they stay up to date by themselves. Likes and private playlists are
                hidden at YouTube, below is the way for those.
              </p>
            )}
          </div>
        )}
        {found === "wait" &&
          [54, 42, 60].map((w) => (
            <div key={w} className="person">
              <span className="bone size-11 rounded-full" />
              <span className="bone h-3" style={{ width: `${w}%` }} />
            </div>
          ))}
        {found === "offline" && <p className="search-none">No answer. Check your connection.</p>}
        {Array.isArray(found) && !found.length && (
          <p className="search-none">Nobody found. The link of your profile always works.</p>
        )}
        {Array.isArray(found) &&
          found.map((p) => (
            <button key={p.id} type="button" className="person" onClick={() => onPick(p)}>
              <Face of={p} size={44} />
              <span>
                <b>{p.name}</b>
                <small>{p.handle}</small>
              </span>
              <em>{gives(p)}</em>
            </button>
          ))}
      </div>
      {place === "youtube" && <Takeout />}
    </>
  );
}

function Takeout() {
  return (
    <details className="people-more">
      <summary>Liked songs and private playlists</summary>
      <ol>
        <li>
          Open <b>takeout.google.com</b>, choose only “YouTube and YouTube Music”, and in it only
          the playlists and the music library.
        </li>
        <li>Google sends you a link to a zip file, mostly within minutes.</li>
        <li>Drop the zip on this window, just as it is.</li>
      </ol>
      <p>
        For a single playlist it is quicker to set it to “Unlisted” and paste its link into
        Zoundtrack. That one also stays up to date.
      </p>
      <Button
        onClick={() => {
          close();
          void bringFile();
        }}
      >
        <FileArrowUpIcon size={17} />
        Open the zip
      </Button>
    </details>
  );
}

function Part({
  title,
  sub,
  on,
  onChange,
}: {
  title: string;
  sub: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="set">
      <span>
        <b>{title}</b>
        <small>{sub}</small>
      </span>
      <Toggle label={title} on={on} onChange={onChange} />
    </div>
  );
}

const names = (lists: Theirs[]) =>
  lists
    .slice(0, 3)
    .map((l) => l.title)
    .join(", ") + (lists.length > 3 ? " and more" : "");

export function Pick({ person, onBack }: { person: Person; onBack: () => void }) {
  const { place } = person;
  const old = useOwn((s) => s.people.find((p) => p.place === place && p.id === person.id));
  const allowed = useUi((s) => !!s.web && s.places.includes(place));
  const [lists, setLists] = useState<Theirs[] | null>(null);
  const [error, setError] = useState(false);
  const [parts, setParts] = useState<Linked["parts"]>(
    old?.parts ?? { likes: true, lists: true, saved: true },
  );
  useEffect(() => {
    listsOf(person).then(setLists, () => setError(true));
  }, []);
  const mine = lists?.filter((l) => !l.saved) ?? [];
  const saved = lists?.filter((l) => l.saved) ?? [];
  const cloud = place === "soundcloud";
  const nothing = lists && !lists.length && !(cloud && person.likes);
  const set = (more: Partial<Linked["parts"]>) => setParts({ ...parts, ...more });
  const start = () => {
    const { places } = useUi.getState();
    useUi.setState({ web: true, places: places.includes(place) ? places : [...places, place] });
    connect(person, parts).catch(() =>
      toast(`${PLACE[place]} does not answer. Try it again later.`),
    );
  };
  return (
    <div className="people-pick">
      <div className="people-me">
        <Face of={person} size={96} />
        <div>
          <h2 title={person.name}>{person.name}</h2>
          <p>{person.handle}</p>
          <button type="button" className="link" onClick={onBack}>
            <ArrowLeftIcon size={14} />
            Somebody else
          </button>
        </div>
      </div>
      {error && <p className="people-say">{PLACE[place]} does not answer. Try it again later.</p>}
      {!lists && !error && (
        <div className="people-parts">
          <span className="bone h-11 rounded-xl" />
          <span className="bone h-11 rounded-xl" />
        </div>
      )}
      {nothing && (
        <div className="people-say">
          <p>
            This profile shows no playlists.{" "}
            {cloud
              ? "On soundcloud.com, open a playlist, press the pencil and make it public."
              : "On youtube.com, open a playlist, press the pencil and set it to “Public”."}{" "}
            Then come back here.
          </p>
        </div>
      )}
      {lists && !nothing && (
        <div className="people-parts">
          {cloud && (
            <Part
              title="Likes"
              sub={`${count(person.likes ?? 0, "like")}. The songs come into your liked songs`}
              on={parts.likes}
              onChange={(likes) => set({ likes })}
            />
          )}
          {mine.length > 0 && (
            <Part
              title={count(mine.length, "playlist")}
              sub={names(mine)}
              on={parts.lists}
              onChange={(own) => set({ lists: own })}
            />
          )}
          {saved.length > 0 && (
            <Part
              title={`${count(saved.length, "playlist")} of others`}
              sub={`The ones you liked: ${names(saved)}`}
              on={parts.saved}
              onChange={(on) => set({ saved: on })}
            />
          )}
        </div>
      )}
      {!cloud && <Takeout />}
      {lists && !nothing && (
        <footer>
          {!allowed && (
            <p>
              Songs play in the official player of {PLACE[place]}, visible and with its ads.{" "}
              {PLACE[place]} does not want that inside of an app like this one, so it is your own
              risk.
            </p>
          )}
          <Button
            kind="main"
            disabled={!Object.values(parts).some(Boolean) || !!useFollow.getState()[place]}
            onClick={start}
          >
            {old ? "Save and look again" : allowed ? "Bring them in" : "Yes, bring them in"}
          </Button>
        </footer>
      )}
    </div>
  );
}

export function Coming({
  person,
  going,
  onGo,
}: {
  person: Person;
  going: Going | undefined;
  onGo?: () => void;
}) {
  const [last, setLast] = useState<Going | undefined>(going);
  useEffect(() => {
    if (going) setLast(going);
  }, [going]);
  const now = going ?? last;
  const loved = useOwn((s) => s.people.find((p) => p.place === person.place)?.loved.length ?? 0);
  const over = !going && !!last;
  const lists = last?.covers.length ?? 0;
  const part = over ? 1 : now?.all ? now.done / now.all : 0.04;
  return (
    <div className="people-coming" role="status">
      <div className="people-rain">
        <Face of={person} size={76} />
        {now?.covers.slice(-14).map((c) => (
          <Cover key={`${c.title} ${c.cover}`} src={c.cover} size={62} className="people-drop" />
        ))}
      </div>
      <h2>{over ? "All of it is here" : `Looking through ${person.name}`}</h2>
      <p>
        {over
          ? [loved > 0 && count(loved, "like"), lists > 0 && count(last?.done ?? 0, "playlist")]
              .filter(Boolean)
              .join(" and ") || "Nothing new since last time"
          : now?.all
            ? `${now.done} of ${count(now.all, "playlist")}`
            : "One moment"}
      </p>
      <i className="people-bar" data-over={over || undefined}>
        <b style={{ transform: `scaleX(${part})` }} />
      </i>
      <footer>
        {onGo ? (
          <Button kind={over ? "main" : "plain"} onClick={onGo}>
            {over ? "Go on" : "Go on, it finishes by itself"}
          </Button>
        ) : over ? (
          <>
            {loved > 0 && (
              <Button
                onClick={() => {
                  close();
                  go({ at: "liked" });
                }}
              >
                Liked songs
              </Button>
            )}
            <Button
              kind="main"
              onClick={() => {
                close();
                go({ at: "library", id: "playlists" });
              }}
            >
              <CheckIcon size={16} />
              Show my playlists
            </Button>
          </>
        ) : (
          <Button kind="quiet" onClick={close}>
            Go on in the background
          </Button>
        )}
      </footer>
    </div>
  );
}

export function People({ place, text }: { place: WebPlace; text: string }) {
  const linked = useOwn((s) => s.people.find((p) => p.place === place));
  const going = useFollow((s) => s[place]);
  const [person, setPerson] = useState<Person | null>(
    linked && !text
      ? { ...linked, likes: linked.loved.length || null, lists: linked.lists.length }
      : null,
  );
  const [started, setStarted] = useState(!!going);
  useEffect(() => {
    if (going) setStarted(true);
  }, [going]);
  return (
    <Dialog.Root open onOpenChange={(on) => !on && close()}>
      <Dialog.Portal container={document.querySelector<HTMLElement>(".window")}>
        <Dialog.Overlay className="search-room">
          <Dialog.Content
            className="search people glass-live"
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            <Dialog.Title className="sr-only">Connect {PLACE[place]}</Dialog.Title>
            <header>
              <Tabs
                label="Service"
                value={place}
                options={[
                  ["soundcloud", "SoundCloud"],
                  ["youtube", "YouTube"],
                ]}
                onChange={(next) => useUi.setState({ linking: { place: next, text: "" } })}
              />
              <IconButton size="sm" label="Close" tip="bottom" onClick={close}>
                <XIcon size={16} />
              </IconButton>
            </header>
            {started && person ? (
              <Coming person={person} going={going} />
            ) : person ? (
              <Pick key={person.id} person={person} onBack={() => setPerson(null)} />
            ) : (
              <Find place={place} start={text} onPick={setPerson} />
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
