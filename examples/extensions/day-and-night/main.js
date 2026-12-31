const THEMES = [
  "room",
  "notch",
  "cinema",
  "neon",
  "blocks",
  "receiver",
  "amp",
  "terminal",
  "arcade",
  "print",
  "gazette",
  "device",
];
let kept = await zt.store.get("kept", { on: false, day: "gazette", night: "room", from: 19, to: 7 });
let worn = "";

async function look() {
  if (!kept.on) return;
  const hour = new Date().getHours();
  const dark = kept.from > kept.to ? hour >= kept.from || hour < kept.to : hour >= kept.from && hour < kept.to;
  const want = dark ? kept.night : kept.day;
  if (want !== worn) await zt.look.set({ theme: want });
  worn = want;
}

function keep(values) {
  kept = { ...kept, ...values };
  worn = "";
  zt.store.set("kept", kept);
  settings.update();
  look();
}

const settings = zt.settings(() => [
  { toggle: "Change the theme by itself", on: kept.on, onChange: (on) => keep({ on }) },
  { select: "During the day", options: THEMES, value: kept.day, onChange: (day) => keep({ day }) },
  { select: "In the evening", options: THEMES, value: kept.night, onChange: (night) => keep({ night }) },
  {
    slider: `The evening begins at ${kept.from}`,
    value: kept.from,
    max: 23,
    onChange: (v) => keep({ from: Math.round(v) }),
  },
  {
    slider: `and ends at ${kept.to}`,
    value: kept.to,
    max: 23,
    onChange: (v) => keep({ to: Math.round(v) }),
  },
]);

setInterval(look, 60_000);
look();
