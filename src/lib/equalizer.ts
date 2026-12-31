export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const Q = 1.41;
export const MOST = 12;

export function response(gains: number[], frequency: number) {
  const rate = 48_000;
  const w = (Math.PI * 2 * frequency) / rate;
  let sum = 0;
  BANDS.forEach((center, i) => {
    if (!gains[i]) return;
    const a = 10 ** (gains[i] / 40);
    const w0 = (Math.PI * 2 * center) / rate;
    const alpha = Math.sin(w0) / (2 * Q);
    const mid = -2 * Math.cos(w0);
    const power = (x: number, y: number, z: number) =>
      (x + y * Math.cos(w) + z * Math.cos(2 * w)) ** 2 +
      (y * Math.sin(w) + z * Math.sin(2 * w)) ** 2;
    sum +=
      10 *
      Math.log10(
        power(1 + alpha * a, mid, 1 - alpha * a) / power(1 + alpha / a, mid, 1 - alpha / a),
      );
  });
  return sum;
}

export const STEPS = Array.from({ length: 161 }, (_, i) => 20 * 1000 ** (i / 160));
export const place = (frequency: number) => Math.log(frequency / 20) / Math.log(1000);

export const preamp = (gains: number[]) => -Math.max(0, ...STEPS.map((f) => response(gains, f)));

export const PRESETS: [name: string, gains: number[]][] = [
  ["Flat", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ["More bass", [6, 5.5, 4, 1.5, 0, 0, 0, 0, 0, 0]],
  ["Less bass", [-7, -6, -4, -1.5, 0, 0, 0, 0, 0, 0]],
  ["Voices", [-5, -4, -2, 0, 2, 3.5, 3.5, 2, 0, -1]],
  ["Bright", [0, 0, 0, 0, 0, 0, 1.5, 3, 4.5, 5]],
  ["Warm", [2, 3, 3, 2, 0.5, 0, -1, -2, -3, -3.5]],
  ["Concert", [4.5, 4, 2, 0, -1.5, -1, 0.5, 2, 3.5, 4]],
  ["Late night", [-6, -4, -1.5, 0, 1, 1.5, 1.5, 0, -2, -4]],
];

export const presetOf = (gains: number[]) =>
  PRESETS.find(([, g]) => g.every((v, i) => Math.abs(v - gains[i]) < 0.05))?.[0] ?? null;
