let drawn = [];

async function draw() {
  const [liked, history] = await Promise.all([zt.library.liked(), zt.library.history(3000)]);
  const heard = new Set(history.map((play) => play.song.id));
  const rested = liked.filter((song) => !heard.has(song.id));
  const from = rested.length >= 10 ? rested : liked;
  drawn = [];
  while (drawn.length < Math.min(10, from.length)) {
    const song = from[Math.floor(Math.random() * from.length)];
    if (!drawn.includes(song)) drawn.push(song);
  }
  panel.update();
  shelf.update();
  return drawn;
}

const panel = zt.panel(
  "Lucky dip",
  () => [
    {
      row: [
        { button: drawn.length ? "Again" : "Draw ten songs", icon: "dice", main: !drawn.length, onPress: draw },
        drawn.length > 0 && { button: "Play", icon: "play", main: true, onPress: () => zt.player.playSongs(drawn) },
      ].filter(Boolean),
    },
    drawn.length
      ? {
          list: drawn.map((song, i) => ({
            title: song.title,
            sub: song.artists.map((artist) => artist.name).join(", "),
            cover: song.album.cover,
            onPress: () => zt.player.playSongs(drawn, i),
          })),
        }
      : { text: "Songs you like, but did not hear for a while.", dim: true },
  ],
  { icon: "dice" },
);

const shelf = zt.shelf("Lucky dip", () => drawn);
draw();

zt.command("Lucky dip: play ten forgotten songs", async () => zt.player.playSongs(await draw()), { icon: "dice" });
