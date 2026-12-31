let token = await zt.store.get("token", "");
let said = "";

const settings = zt.settings(() => [
  {
    field: "Your token",
    hint: "From listenbrainz.org/settings",
    secret: true,
    value: token,
    onChange: async (text) => {
      token = text.trim();
      await zt.store.set("token", token);
      await check();
    },
  },
  said && { text: said, dim: true },
]);

async function check() {
  if (!token) {
    said = "";
  } else {
    const answer = await zt
      .fetch("https://api.listenbrainz.org/1/validate-token", { headers: { Authorization: `Token ${token}` } })
      .then((a) => a.json(), () => null);
    said = !answer
      ? "ListenBrainz does not answer."
      : answer.valid
        ? `Connected as ${answer.user_name}.`
        : "This token is not valid.";
  }
  settings.update();
}

async function send(kind, song, at) {
  if (!token || !song) return;
  const listen = {
    track_metadata: {
      artist_name: song.artists.map((a) => a.name).join(", "),
      track_name: song.title,
      release_name: song.album.title || undefined,
      additional_info: {
        media_player: "Zoundtrack",
        submission_client: "Zoundtrack",
        duration_ms: Math.round(song.seconds * 1000),
      },
    },
  };
  if (at) listen.listened_at = Math.floor(at / 1000);
  await zt.fetch("https://api.listenbrainz.org/1/submit-listens", {
    method: "POST",
    headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
    body: { listen_type: kind, payload: [listen] },
  });
}

zt.on("song", (song) => send("playing_now", song));
zt.on("heard", ({ song, at }) => send("single", song, at));
check();
