const DAY = 86_400_000;
const SPANS = { Week: 7, Month: 30, Year: 365 };
let span = "Month";
let plays = [];

async function read() {
  plays = await zt.library.history(5000);
  page.update();
  week.update();
}

const since = (days) => plays.filter((p) => p.at > Date.now() - days * DAY);

function most(all, keyOf, thingOf) {
  const found = new Map();
  for (const x of all) {
    const key = keyOf(x);
    const entry = found.get(key) ?? { thing: thingOf(x), times: 0 };
    entry.times++;
    found.set(key, entry);
  }
  return [...found.values()].sort((a, b) => b.times - a.times);
}

const page = zt.page(
  "Your year",
  () => {
    const now = since(SPANS[span]);
    const songs = most(
      now,
      (p) => p.song.id,
      (p) => p.song,
    );
    const artists = most(
      now,
      (p) => p.song.artists[0]?.name,
      (p) => p.song.artists[0]?.name,
    );
    const hours = now.reduce((n, p) => n + p.song.seconds, 0) / 3600;
    const top = artists[0]?.times ?? 1;
    if (!plays.length) return { text: "Listen to something first, then come back." };
    return [
      { tabs: Object.keys(SPANS), value: span, onChange: (v) => ((span = v), page.update()) },
      {
        columns: [
          { box: [{ number: String(now.length), label: "songs heard" }], color: "accent" },
          { box: [{ number: hours.toFixed(hours < 10 ? 1 : 0), label: "hours" }], color: "1" },
          { box: [{ number: String(artists.length), label: "artists" }], color: "2" },
        ],
      },
      {
        columns: [
          [
            { title: "Songs you came back to" },
            { songs: songs.slice(0, 12).map((s) => s.thing) },
          ],
          [
            { title: "Artists" },
            ...artists
              .slice(0, 12)
              .map((a) => ({ bar: a.times / top, label: a.thing, side: `${a.times} times` })),
          ],
        ],
        widths: [3, 2],
      },
      {
        button: "Play these songs",
        icon: "play",
        main: true,
        onPress: () => zt.player.playSongs(songs.slice(0, 50).map((s) => s.thing)),
      },
    ];
  },
  { icon: "trophy" },
);

const week = zt.homeSection("Your songs this week", () => {
  const songs = most(
    since(7),
    (p) => p.song.id,
    (p) => p.song,
  ).slice(0, 5);
  if (!songs.length) return { text: "Nothing yet this week.", dim: true };
  return { songs: songs.map((s) => s.thing) };
});

zt.on("heard", read);
read();
