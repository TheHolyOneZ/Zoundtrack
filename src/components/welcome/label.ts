import { MARK } from "@/lib/mark";

const SIZE = 1024;
const FONT = '"Hanken Grotesk Variable", sans-serif';

export function drawLabel(canvas: HTMLCanvasElement, tracks: string[]) {
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d");
  if (!g) return;
  const ink = "#121016";
  g.fillStyle = "#f3f1f6";
  g.fillRect(0, 0, SIZE, SIZE);
  g.strokeStyle = ink;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(SIZE / 2, SIZE / 2, SIZE * 0.462, 0, 7);
  g.stroke();
  g.fillStyle = ink;
  g.save();
  g.translate(SIZE / 2 - 98, 118);
  g.scale(1.96, 1.96);
  g.fill(new Path2D(MARK));
  g.restore();
  g.font = `600 46px ${FONT}`;
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillText("Side A", 108, SIZE / 2);
  g.textAlign = "right";
  g.fillText("33⅓", SIZE - 108, SIZE / 2);
  g.textAlign = "center";
  const step = tracks.length > 3 ? 58 : 68;
  g.font = `640 ${step * 0.82}px ${FONT}`;
  const top = 700 - ((Math.min(tracks.length, 5) - 1) * step) / 2 + (tracks.length > 3 ? 24 : 0);
  if (tracks.length) tracks.forEach((t, i) => void g.fillText(t, SIZE / 2, top + i * step, 620));
  else {
    g.lineWidth = 3;
    for (const [i, half] of [250, 220, 165].entries()) {
      g.beginPath();
      g.moveTo(SIZE / 2 - half, 660 + i * 78);
      g.lineTo(SIZE / 2 + half, 660 + i * 78);
      g.globalAlpha = 0.28;
      g.stroke();
      g.globalAlpha = 1;
    }
  }
}
