let lines = [];
let on = await zt.store.get("on", true);

async function load() {
  lines = [];
  const found = await zt.lyrics();
  if (found && found.timing !== "none") lines = found.lines.filter((l) => l.text.trim());
  strip.update();
}

const strip = zt.strip(
  "bottom",
  () => {
    if (!on) return { text: "Sing along is off. Press the microphone in the player.", dim: true };
    if (!lines.length) return { text: "No words for this song.", dim: true };
    return { canvas: draw, height: 44 };
  },
  { size: 46 },
);

function draw(g, { width, height, position, colors }) {
  const [accent, text] = colors;
  const at = lines.findLastIndex((l) => l.at <= position + 0.15);
  const now = lines[at];
  const next = lines[at + 1];
  g.clearRect(0, 0, width, height);
  g.textBaseline = "middle";
  g.font = "600 18px sans-serif";
  if (now) {
    const end = now.end ?? next?.at ?? now.at + 4;
    const part = Math.min(1, Math.max(0, (position - now.at) / Math.max(0.4, end - now.at)));
    const wide = g.measureText(now.text).width;
    const x = Math.max(20, width / 2 - wide / 2);
    g.globalAlpha = 0.45;
    g.fillStyle = text;
    g.fillText(now.text, x, height / 2);
    g.globalAlpha = 1;
    g.save();
    g.beginPath();
    g.rect(x, 0, wide * part, height);
    g.clip();
    g.fillStyle = accent;
    g.fillText(now.text, x, height / 2);
    g.restore();
  } else if (next) {
    g.globalAlpha = 0.5;
    g.fillStyle = text;
    g.fillText("...", width / 2, height / 2);
    g.globalAlpha = 1;
  }
}

zt.button(
  "Sing along",
  () => {
    on = !on;
    zt.store.set("on", on);
    strip.update();
  },
  { icon: "chat" },
);
zt.on("song", load);
load();
