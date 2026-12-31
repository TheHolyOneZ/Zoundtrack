export class Spring {
  v = 0;
  constructor(
    public at: number,
    public to = at,
    public pull = 26,
  ) {}
  step(dt: number) {
    const w = this.pull;
    const off = this.at - this.to;
    const c = this.v + w * off;
    const e = Math.exp(-w * dt);
    this.at = this.to + (off + c * dt) * e;
    this.v = (this.v - w * c * dt) * e;
    if (Math.abs(this.at - this.to) > 0.0008 || Math.abs(this.v) > 0.01) return true;
    this.jump(this.to);
    return false;
  }
  jump(to: number) {
    this.at = this.to = to;
    this.v = 0;
  }
}

type Step = (dt: number) => boolean;
const moving = new Set<Step>();
let frame = 0;
let last = 0;
function tick(now: number) {
  const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000));
  last = now;
  for (const step of moving) if (!step(dt)) moving.delete(step);
  frame = moving.size ? requestAnimationFrame(tick) : 0;
}
export function glide(step: Step) {
  moving.add(step);
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}
export const still = (step: Step) => moving.delete(step);
