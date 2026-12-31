let notes = await zt.store.get("notes", {});

const panel = zt.panel(
  "Notes",
  () => {
    const { song } = zt.now();
    const all = Object.values(notes);
    return [
      song
        ? {
            field: song.title,
            hint: "What do you think of when you hear this?",
            lines: 6,
            value: notes[song.id]?.text ?? "",
            onChange: (text) => write(song, text),
          }
        : { text: "Play a song and write something about it.", dim: true },
      all.length > 0 && { title: "All notes" },
      all.length > 0 && {
        list: all
          .sort((a, b) => b.at - a.at)
          .map((note) => ({ title: note.title, sub: note.text, cover: note.cover })),
      },
    ];
  },
  { icon: "note" },
);

async function write(song, text) {
  const others = { ...notes };
  delete others[song.id];
  notes = text.trim()
    ? { ...others, [song.id]: { text, title: song.title, cover: song.album.cover, at: Date.now() } }
    : others;
  await zt.store.set("notes", notes);
  panel.update();
}

zt.on("song", (song) => {
  panel.update();
  if (song && notes[song.id]) zt.toast(notes[song.id].text);
});
