import { PlayIcon } from "@phosphor-icons/react";
import { type KeyboardEvent, useMemo, useState } from "react";
import { Artists, Link } from "@/components/Artists";
import { Cover } from "@/components/Cover";
import { Head } from "@/components/Head";
import { songMenu } from "@/components/songMenu";
import { Button, RightClick, Tabs } from "@/components/ui";
import { count, date, length } from "@/lib/format";
import { forgetHistory, useHistory } from "@/lib/history";
import { type Column, favouriteTime, type Listening, listening, type Span } from "@/lib/listening";
import { names } from "@/lib/names";
import { playCard } from "@/lib/play";
import { usePlayer } from "@/lib/player";
import { Card, Empty, Page } from "./parts";

const SPANS: [Span, string][] = [
  ["month", "4 weeks"],
  ["half", "6 months"],
  ["year", "A year"],
  ["all", "Everything"],
];
const WHEN: Record<Span, string> = {
  month: "in the last four weeks",
  half: "in the last six months",
  year: "in the last year",
  all: "since you started",
};

const short = new Intl.DateTimeFormat("en", { day: "numeric", month: "short" });
const weekday = new Intl.DateTimeFormat("en", { weekday: "long", day: "numeric", month: "short" });
const month = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" });
const monthShort = new Intl.DateTimeFormat("en", { month: "short" });

const spoken = (c: Column, step: Listening["step"]) =>
  step === 1
    ? weekday.format(c.from)
    : step === 7
      ? `${short.format(c.from)} to ${short.format(c.to)}`
      : month.format(c.from);

function ceiling(seconds: number) {
  const hours = seconds / 3600;
  const steps = [
    0.5, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 30, 40, 60, 80, 100, 150, 200, 300, 400, 600,
  ];
  return (steps.find((s) => s >= hours) ?? Math.ceil(hours / 100) * 100) * 3600;
}
const hoursText = (seconds: number) =>
  seconds < 3600 ? `${Math.round(seconds / 60)} min` : `${seconds / 3600} h`;

function Columns({ all, step }: { all: Column[]; step: Listening["step"] }) {
  const [over, setOver] = useState<number | null>(null);
  const top = ceiling(Math.max(...all.map((c) => c.seconds)));
  const at = over === null ? null : all[over];
  const move = (e: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    setOver((o) => Math.min(all.length - 1, Math.max(0, (o ?? all.length) + by)));
  };
  const marks = [0, 1, 2, 3].map((n) => Math.round((n * (all.length - 1)) / 3));
  return (
    <figure className="columns">
      <div
        className="columns-plot"
        role="img"
        tabIndex={0}
        aria-label="Listening over time, arrow keys for single columns"
        onKeyDown={move}
        onPointerLeave={() => setOver(null)}
        onBlur={() => setOver(null)}
      >
        {[1, 0.5].map((part) => (
          <span key={part} className="columns-line" style={{ bottom: `${part * 100}%` }}>
            {hoursText(top * part)}
          </span>
        ))}
        {all.map((c, i) => (
          <i
            key={c.from}
            data-over={i === over || undefined}
            onPointerEnter={() => setOver(i)}
            style={{ "--h": c.seconds / top } as React.CSSProperties}
          >
            <b />
          </i>
        ))}
        {at && over !== null && (
          <output
            className="read"
            style={{ left: `${Math.min(88, Math.max(12, ((over + 0.5) / all.length) * 100))}%` }}
          >
            <b>{at.seconds ? length(at.seconds) : "Nothing"}</b>
            {spoken(at, step)}
          </output>
        )}
      </div>
      <figcaption>
        {(all.length > 3 ? marks : [0]).map((i) => (
          <span key={i}>
            {step === 30 ? monthShort.format(all[i].from) : short.format(all[i].from)}
          </span>
        ))}
      </figcaption>
      <table className="sr-only">
        <caption>Listening over time</caption>
        <tbody>
          {all.map((c) => (
            <tr key={c.from}>
              <th>{spoken(c, step)}</th>
              <td>{length(c.seconds)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

const point = (hour: number, r: number) => {
  const a = (hour / 24) * 2 * Math.PI;
  return `${(150 + Math.sin(a) * r).toFixed(2)} ${(150 - Math.cos(a) * r).toFixed(2)}`;
};
const HOLE = 48;
const RIM = 122;
function wedge(hour: number, part: number) {
  const r = HOLE + Math.max(2.5, part * (RIM - HOLE));
  const gap = 0.07;
  const [a, b] = [hour + gap, hour + 1 - gap];
  const [c, d] = [hour + gap * (r / HOLE), hour + 1 - gap * (r / HOLE)];
  return part <= 0
    ? ""
    : `M${point(c, HOLE)}L${point(a, r)}A${r} ${r} 0 0 1 ${point(b, r)}L${point(d, HOLE)}A${HOLE} ${HOLE} 0 0 0 ${point(c, HOLE)}Z`;
}

const clock = (h: number) => `${String(h % 24 || (h ? 24 : 0)).padStart(2, "0")}:00`;
const PARTS: [number, string][] = [
  [5, "at night"],
  [11, "in the morning"],
  [14, "around noon"],
  [17, "in the afternoon"],
  [22, "in the evening"],
  [24, "at night"],
];

function DayRecord({ hours }: { hours: number[] }) {
  const [over, setOver] = useState<number | null>(null);
  const most = Math.max(...hours);
  const first = favouriteTime(hours);
  const middle = (first + 1) % 24;
  const part = PARTS.find(([until]) => middle < until)?.[1];
  const often = (h: number) => (h - first + 24) % 24 < 3;
  return (
    <figure className="day">
      <figcaption className="head">Mostly {part}</figcaption>
      <svg viewBox="0 0 300 300" role="img" aria-label="Listening by hour of the day">
        {[62, 77, 92, 107, 122].map((r) => (
          <circle key={r} className="day-groove" cx="150" cy="150" r={r} />
        ))}
        {hours.map((seconds, h) => (
          <g key={h} onPointerEnter={() => setOver(h)} onPointerLeave={() => setOver(null)}>
            <path className="day-hit" d={wedge(h, 1)} />
            <path
              className="day-hour"
              data-often={often(h) || undefined}
              data-over={over === h || undefined}
              d={wedge(h, seconds / most)}
            />
          </g>
        ))}
        {[0, 6, 12, 18].map((h) => (
          <text key={h} x={point(h, 138).split(" ")[0]} y={point(h, 138).split(" ")[1]}>
            {h}
          </text>
        ))}
        <text className="day-big" x="150" y="147">
          {over === null ? clock(first) : hours[over] ? length(hours[over]) : "Nothing"}
        </text>
        <text x="150" y="166">
          {over === null ? `to ${clock(first + 3)}` : `from ${clock(over)}`}
        </text>
      </svg>
      <table className="sr-only">
        <caption>Listening by hour of the day</caption>
        <tbody>
          {hours.map((seconds, h) => (
            <tr key={h}>
              <th>{clock(h)}</th>
              <td>{seconds ? length(seconds) : "Nothing"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function TopSongs({ top }: { top: Listening["topSongs"] }) {
  const songs = top.map((t) => t.song);
  const play = (i: number) => usePlayer.getState().play(songs, i, false);
  return (
    <section>
      <Head>Songs</Head>
      <ol className="top-songs">
        {top.map(({ song, times }, i) => (
          <RightClick key={song.id} items={() => songMenu([song], () => play(i))}>
            <li>
              <button
                type="button"
                aria-label={`Play ${song.title}`}
                onClick={() => play(i)}
                className="top-play"
              >
                <Cover src={song.album.cover} size={42} />
                <PlayIcon size={15} weight="fill" />
              </button>
              <span>
                <b title={song.title}>{song.title}</b>
                <small>
                  <Artists of={song.artists} />
                </small>
              </span>
              <em>{times}×</em>
            </li>
          </RightClick>
        ))}
      </ol>
    </section>
  );
}

function TopArtists({ top }: { top: Listening["topArtists"] }) {
  const most = top[0]?.seconds ?? 1;
  return (
    <section>
      <Head>Artists</Head>
      <ol className="top-artists">
        {top.map(({ artist, cover, seconds }) => (
          <li key={artist.id}>
            <Cover src={cover} size={42} round person />
            <span>
              <b>
                <Link to={{ at: "artist", id: artist.id }}>{artist.name}</Link>
              </b>
              <i style={{ width: `${(seconds / most) * 100}%` }} />
            </span>
            <em>{length(seconds)}</em>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Forget({ since }: { since: number }) {
  const [sure, setSure] = useState(false);
  return (
    <p className="listening-end">
      <span>Counted since {date(since)}, on this computer and nowhere else.</span>
      {sure ? (
        <>
          <Button onClick={forgetHistory}>Yes, delete it</Button>
          <Button kind="quiet" onClick={() => setSure(false)}>
            Keep it
          </Button>
        </>
      ) : (
        <Button kind="quiet" onClick={() => setSure(true)}>
          Delete the history
        </Button>
      )}
    </p>
  );
}

export function ListeningPage() {
  const plays = useHistory((s) => s.plays);
  const [span, setSpan] = useState<Span>("month");
  const l = useMemo(() => listening(plays, span, Date.now()), [plays, span]);
  const header = (
    <header>
      <h1 className="hero">Your listening</h1>
      {plays.length > 0 && <Tabs label="Time" value={span} options={SPANS} onChange={setSpan} />}
    </header>
  );
  return (
    <Page label="Your listening">
      {() => (
        <div className="listening">
          {l.plays === 0 ? (
            <>
              {header}
              <Empty title={plays.length ? "Quiet weeks" : "Nothing counted yet"}>
                <p>
                  {plays.length
                    ? "You heard nothing in this time. Choose a longer one."
                    : "Play something for half a minute and it counts. Zoundtrack writes it down on this computer and nowhere else."}
                </p>
              </Empty>
            </>
          ) : (
            <>
              <div className="listening-top">
                <div className="listening-sum">
                  {header}
                  <p className="listening-big">{length(l.seconds)}</p>
                  <p>
                    {count(l.songs, "song")} by {count(l.artists, "artist")} {WHEN[span]}
                  </p>
                  <Columns all={l.columns} step={l.step} />
                </div>
                <DayRecord hours={l.hours} />
              </div>
              <div className="listening-lists">
                <TopSongs top={l.topSongs} />
                <TopArtists top={l.topArtists} />
              </div>
              <Head>Records</Head>
              <div className="shelf">
                {l.topAlbums.map(({ album, artists, seconds }) => (
                  <Card
                    key={album.id}
                    to={{ at: "album", id: album.id }}
                    title={album.title}
                    sub={`${names(artists)}, ${length(seconds)}`}
                    cover={album.cover}
                    onPlay={() => playCard.album(album.id)}
                  />
                ))}
              </div>
              <Forget since={plays[0].at} />
            </>
          )}
        </div>
      )}
    </Page>
  );
}
