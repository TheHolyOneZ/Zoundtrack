let bars = [];
zt.on("spectrum", (now) => {
  bars = now;
});

const smooth = new Float32Array(24);

function draw(g, { width, height, time, playing, colors }) {
  const [accent, , , one, two, three] = colors;
  g.clearRect(0, 0, width, height);
  const middle = { x: width / 2, y: height / 2 };
  const most = Math.min(width, height) / 2 - 4;
  for (let ring = smooth.length - 1; ring >= 0; ring--) {
    const calm = playing ? 0.24 + 0.16 * Math.sin(time * 1.7 - ring * 0.5) : 0.04;
    const loud = bars.length ? bars[Math.floor((ring / smooth.length) * bars.length)] : calm;
    smooth[ring] += (loud - smooth[ring]) * (loud > smooth[ring] ? 0.5 : 0.12);
    const radius = most * ((ring + 1) / smooth.length);
    g.beginPath();
    for (let step = 0; step <= 72; step++) {
      const angle = (step / 72) * Math.PI * 2;
      const wave = Math.sin(angle * 3 + time * 0.8 + ring * 0.35) * smooth[ring] * most * 0.09;
      const r = Math.max(0, radius + wave);
      g.lineTo(middle.x + Math.cos(angle) * r, middle.y + Math.sin(angle) * r);
    }
    g.closePath();
    g.lineWidth = 0.8 + smooth[ring] * 5;
    g.globalAlpha = 0.16 + smooth[ring] * 0.84;
    g.strokeStyle = [accent, one, two, three][ring % 4];
    g.stroke();
  }
  g.globalAlpha = 1;
}

zt.panel("Rings", () => [{ canvas: draw, height: 286 }], { icon: "wave" });
