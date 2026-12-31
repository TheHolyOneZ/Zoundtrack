export interface Home {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Shape =
  | { kind: "pill"; x: number; y: number; w: number; h: number }
  | { kind: "cone"; ax: number; ay: number; ar: number; bx: number; by: number; br: number };

class Spring {
  v = 0;
  constructor(public at = 0) {}
  to(goal: number, stiff: number, damp: number, dt: number) {
    this.v += (stiff * (goal - this.at) - damp * this.v) * dt;
    this.at += this.v * dt;
  }
  calm(goal: number, near = 0.04) {
    return Math.abs(this.v) < 0.6 && Math.abs(goal - this.at) < near;
  }
}

interface Body {
  x: Spring;
  y: Spring;
  size: Spring;
}
interface Thread {
  from: number;
  x: Spring;
  y: Spring;
  held: boolean;
}

export const reach = (home: Home) => 52 + Math.min(home.w, home.h) * 1.35;

const follow = (far: number, limit: number) => {
  const firm = limit * 0.42;
  if (far <= firm) return far;
  const slip = limit * 0.24;
  return firm + slip * (1 - Math.exp(-(far - firm) / slip));
};

const TIRED = 0.6;

const edge = (home: Home, x: number, y: number) => pill(x, y, home.x, home.y, home.w, home.h);

abstract class Slime {
  homes: Home[] = [];
  hand: { x: number; y: number } | null = null;
  held = -1;
  threads: Thread[] = [];
  private still = 0;

  move(hand: { x: number; y: number } | null) {
    const old = this.hand;
    if (!old || !hand || Math.hypot(old.x - hand.x, old.y - hand.y) > 0.4) this.still = 0;
    this.hand = hand;
    if (!hand) return this.letGo();
    const over = this.homes.findIndex((h) => edge(h, hand.x, hand.y) <= 0);
    if (over >= 0) {
      if (over !== this.held) this.letGo();
      this.held = over;
      if (this.threads.some((t) => t.held)) this.threads = this.threads.filter((t) => !t.held);
      return;
    }
    const home = this.homes[this.held];
    if (!home) return;
    if (edge(home, hand.x, hand.y) > reach(home)) return this.letGo();
    if (!this.threads.some((t) => t.held)) {
      const root = this.middle(this.held);
      const long = Math.hypot(hand.x - root.x, hand.y - root.y) || 1;
      const part = Math.max(0, 1 - edge(home, hand.x, hand.y) / long);
      const x = new Spring(root.x + (hand.x - root.x) * part);
      const y = new Spring(root.y + (hand.y - root.y) * part);
      this.threads.push({ from: this.held, x, y, held: true });
    }
  }

  protected letGo() {
    for (const t of this.threads) {
      if (!t.held) continue;
      t.held = false;
      const root = this.middle(t.from);
      this.kick(t.from, (root.x - t.x.at) * 1.1, (root.y - t.y.at) * 1.1);
    }
    this.held = -1;
  }

  protected pull() {
    const home = this.homes[this.held];
    if (!home || !this.hand) return 0;
    return Math.min(1, Math.max(0, edge(home, this.hand.x, this.hand.y)) / reach(home));
  }

  protected stepThreads(dt: number) {
    for (const t of this.threads) {
      const root = this.middle(t.from);
      if (t.held && this.hand) {
        const home = this.homes[t.from];
        const [dx, dy] = [this.hand.x - root.x, this.hand.y - root.y];
        const long = Math.hypot(dx, dy) || 1;
        const far = Math.max(0, edge(home, this.hand.x, this.hand.y));
        const part = (long - far + follow(far, reach(home))) / long;
        t.x.to(root.x + dx * part, 780, 50, dt);
        t.y.to(root.y + dy * part, 780, 50, dt);
      } else {
        t.x.to(root.x, 74, 17, dt);
        t.y.to(root.y, 74, 17, dt);
      }
    }
    if (this.threads.some((t) => t.held)) {
      this.still += dt;
      if (this.still > TIRED) this.letGo();
    }
    this.threads = this.threads.filter((t) => {
      if (t.held) return true;
      const home = this.homes[t.from];
      if (!home) return false;
      const root = this.middle(t.from);
      return Math.hypot(t.x.at - root.x, t.y.at - root.y) > Math.min(home.w, home.h) * 0.5;
    });
  }

  protected threadShapes(t: Thread, thick = 1): Shape[] {
    const home = this.homes[t.from];
    const root = this.middle(t.from);
    const [dx, dy] = [t.x.at - root.x, t.y.at - root.y];
    const long = Math.hypot(dx, dy) || 0.001;
    const r = Math.min(home.w, home.h);
    const stretch = Math.min(1, Math.max(0, edge(home, t.x.at, t.y.at)) / reach(home));
    const inner = { x: Math.max(-home.w + r, Math.min(home.w - r, dx)), y: 0 };
    const start = { x: root.x + inner.x, y: root.y + inner.y };
    const rootR = r * (0.74 - 0.42 * stretch) * thick;
    const waist = (r * 0.36 * (1 - stretch) ** 1.7 + 0.9) * thick;
    const bead = (r * 0.3 * (1 - 0.45 * stretch) + 1.4) * thick;
    const at = (part: number) => ({
      x: start.x + (t.x.at - start.x) * part,
      y: start.y + (t.y.at - start.y) * part,
    });
    const mid = at(0.5 + 0.2 * stretch);
    const out: Shape[] = [];
    if (long > 0.5) {
      out.push({
        kind: "cone",
        ax: start.x,
        ay: start.y,
        ar: rootR,
        bx: mid.x,
        by: mid.y,
        br: waist,
      });
      out.push({ kind: "cone", ax: mid.x, ay: mid.y, ar: waist, bx: t.x.at, by: t.y.at, br: bead });
    }
    return out;
  }

  abstract middle(i: number): { x: number; y: number };
  protected abstract kick(i: number, vx: number, vy: number): void;
  abstract step(seconds: number): boolean;
  abstract shapes(): Shape[];
}

const FINE = 1 / 240;

export class Drops extends Slime {
  bodies: Body[] = [];
  private pressed = -1;

  place(homes: Home[]) {
    this.homes = homes;
    while (this.bodies.length < homes.length)
      this.bodies.push({ x: new Spring(), y: new Spring(), size: new Spring() });
    this.bodies.length = homes.length;
  }
  middle(i: number) {
    const [home, body] = [this.homes[i], this.bodies[i]];
    return { x: home.x + body.x.at, y: home.y + body.y.at };
  }
  protected kick(i: number, vx: number, vy: number) {
    const body = this.bodies[i];
    if (!body) return;
    body.x.v += vx;
    body.y.v += vy;
  }
  press(i: number) {
    this.pressed = i;
  }
  release() {
    const body = this.bodies[this.pressed];
    if (body) body.size.v += 30;
    this.pressed = -1;
  }

  step(seconds: number) {
    const steps = Math.min(16, Math.max(1, Math.round(seconds / FINE)));
    const pull = this.pull();
    for (let n = 0; n < steps; n++) {
      this.stepThreads(FINE);
      this.bodies.forEach((b, i) => {
        const goal = this.goal(i, pull);
        b.x.to(goal.x, 125, 12, FINE);
        b.y.to(goal.y, 125, 12, FINE);
        if (this.pressed === i) b.size.to(goal.size, 900, 48, FINE);
        else b.size.to(goal.size, 190, 13, FINE);
      });
    }
    if (this.threads.length || this.pressed >= 0) return true;
    return !this.bodies.every((b, i) => {
      const goal = this.goal(i, pull);
      return b.x.calm(goal.x) && b.y.calm(goal.y) && b.size.calm(goal.size);
    });
  }

  private goal(i: number, pull: number) {
    const home = this.homes[i];
    if (this.pressed === i) return { x: 0, y: 0, size: -2.6 };
    if (this.held !== i || !this.hand) return { x: 0, y: 0, size: 0 };
    const [dx, dy] = [this.hand.x - home.x, this.hand.y - home.y];
    if (pull <= 0) return { x: dx * 0.16, y: dy * 0.16, size: 1.5 };
    const long = Math.hypot(dx, dy) || 1;
    const far = 2.5 + 7.5 * Math.sin((pull * Math.PI) / 2);
    return { x: (dx / long) * far, y: (dy / long) * far, size: 1.4 - 2.6 * pull };
  }

  shapes(only?: number, inset = 0): Shape[] {
    const out: Shape[] = [];
    this.homes.forEach((home, i) => {
      if (only !== undefined && i !== only) return;
      const { x, y } = this.middle(i);
      const more = this.bodies[i].size.at - inset;
      out.push({
        kind: "pill",
        x,
        y,
        w: Math.max(1, home.w + more),
        h: Math.max(1, home.h + more),
      });
    });
    const thick = inset ? 0.72 : 1;
    for (const t of this.threads)
      if (only === undefined || t.from === only) out.push(...this.threadShapes(t, thick));
    return out;
  }
}

export class Wanderer extends Slime {
  rest = -1;
  private lead = { x: new Spring(), y: new Spring(), w: new Spring(), h: new Spring() };
  private tail = { x: new Spring(), y: new Spring() };
  private size = new Spring();
  private last = -1;

  place(homes: Home[], rest = -1) {
    const moved = rest !== this.rest;
    this.homes = homes;
    this.rest = rest;
    if (this.last >= homes.length) this.last = -1;
    if (this.last < 0 && homes[rest]) this.settle(rest);
    return moved;
  }
  settle(i: number) {
    const home = this.homes[i];
    if (!home) return;
    this.last = i;
    for (const part of [this.lead, this.tail]) {
      part.x = new Spring(home.x);
      part.y = new Spring(home.y);
    }
    this.lead.w = new Spring(home.w);
    this.lead.h = new Spring(home.h);
    this.size = new Spring(1);
  }
  middle() {
    return { x: this.lead.x.at, y: this.lead.y.at };
  }
  shift(i: number) {
    const home = this.homes[i];
    if (!home || i !== this.last || this.size.at < 0.5) return { x: 0, y: 0 };
    const near = (v: number) => Math.max(-5, Math.min(5, v));
    const [x, y] = [this.lead.x.at - home.x, this.lead.y.at - home.y];
    return Math.hypot(x, y) > 14 ? { x: 0, y: 0 } : { x: near(x), y: near(y) };
  }
  protected kick(_: number, vx: number, vy: number) {
    this.lead.x.v += vx;
    this.lead.y.v += vy;
  }

  step(seconds: number) {
    const goal = this.held >= 0 ? this.held : this.threads.length ? this.last : this.rest;
    const home = this.homes[goal];
    if (home && goal !== this.last) {
      if (this.last < 0 || this.size.at < 0.12) {
        this.settle(goal);
        this.size = new Spring(0.2);
        if (this.hand) {
          this.lead.x.at = this.tail.x.at = home.x + (this.hand.x - home.x) * 0.6;
          this.lead.y.at = this.tail.y.at = home.y + (this.hand.y - home.y) * 0.6;
        }
      }
      this.last = goal;
    }
    const steps = Math.min(16, Math.max(1, Math.round(seconds / FINE)));
    const pull = this.pull();
    const at = this.homes[this.last];
    if (!at) return false;
    const size = home ? 1 : 0;
    let [x, y] = [at.x, at.y];
    if (this.held === this.last && this.hand) {
      const [dx, dy] = [this.hand.x - at.x, this.hand.y - at.y];
      const long = Math.hypot(dx, dy) || 1;
      const lean = pull > 0 ? 2.5 + 6 * Math.sin((pull * Math.PI) / 2) : 0;
      x += pull > 0 ? (dx / long) * lean : dx * 0.13;
      y += pull > 0 ? (dy / long) * lean : dy * 0.13;
    }
    for (let n = 0; n < steps; n++) {
      this.stepThreads(FINE);
      this.lead.x.to(x, 210, 23, FINE);
      this.lead.y.to(y, 210, 23, FINE);
      this.lead.w.to(at.w, 200, 25, FINE);
      this.lead.h.to(at.h, 200, 25, FINE);
      this.tail.x.to(this.lead.x.at, 92, 16, FINE);
      this.tail.y.to(this.lead.y.at, 92, 16, FINE);
      this.size.to(size, size ? 190 : 120, size ? 22 : 21, FINE);
    }
    if (this.threads.length) return true;
    const calm =
      this.lead.x.calm(x) &&
      this.lead.y.calm(y) &&
      this.tail.x.calm(this.lead.x.at) &&
      this.tail.y.calm(this.lead.y.at) &&
      this.lead.w.calm(at.w) &&
      this.size.calm(size, 0.01);
    if (calm && !size) this.last = -1;
    return !calm;
  }

  shapes(): Shape[] {
    if (this.last < 0 || this.size.at < 0.03) return [];
    const size = Math.max(0, this.size.at);
    const [w, h] = [this.lead.w.at * size, this.lead.h.at * size];
    const far = Math.hypot(this.lead.x.at - this.tail.x.at, this.lead.y.at - this.tail.y.at);
    const thin = 1 / (1 + far / (h * 5 + 20));
    const lead = { kind: "pill" as const, x: this.lead.x.at, y: this.lead.y.at };
    const out: Shape[] = [{ ...lead, w: Math.max(1, w * thin), h: Math.max(1, h * thin) }];
    if (far > 1.5) {
      const r = Math.min(w, h) * thin;
      const [ax, ay, bx, by] = [this.tail.x.at, this.tail.y.at, lead.x, lead.y];
      out.push({ kind: "cone", ax, ay, ar: r * 0.62, bx, by, br: r * 0.94 });
    }
    for (const t of this.threads) out.push(...this.threadShapes(t));
    return out;
  }
}

function pill(px: number, py: number, x: number, y: number, w: number, h: number) {
  const r = Math.min(w, h);
  const qx = Math.max(0, Math.abs(px - x) - w + r);
  const qy = Math.max(0, Math.abs(py - y) - h + r);
  return Math.hypot(qx, qy) - r;
}

function cone(px: number, py: number, s: Extract<Shape, { kind: "cone" }>) {
  const [bx, by, x, y] = [s.bx - s.ax, s.by - s.ay, px - s.ax, py - s.ay];
  const h = bx * bx + by * by;
  const b = s.ar - s.br;
  if (h <= b * b + 0.01) return Math.hypot(x, y) - Math.max(s.ar, s.br);
  const qx = Math.abs(x * by - y * bx) / h;
  const qy = (x * bx + y * by) / h;
  const cx = Math.sqrt(h - b * b);
  const k = cx * qy - b * qx;
  const n = qx * qx + qy * qy;
  if (k < 0) return Math.sqrt(h * n) - s.ar;
  if (k > cx) return Math.sqrt(h * (n + 1 - 2 * qy)) - s.br;
  return cx * qx + b * qy - s.ar;
}

const blend = (a: number, b: number, soft: number) => {
  const h = Math.max(soft - Math.abs(a - b), 0) / soft;
  return Math.min(a, b) - h * h * soft * 0.25;
};

const CELL = 3;
const SIDES = [
  [],
  [[3, 0]],
  [[0, 1]],
  [[3, 1]],
  [[1, 2]],
  [
    [3, 2],
    [1, 0],
  ],
  [[0, 2]],
  [[3, 2]],
  [[2, 3]],
  [[2, 0]],
  [
    [0, 3],
    [2, 1],
  ],
  [[2, 1]],
  [[1, 3]],
  [[1, 0]],
  [[0, 3]],
  [],
];

export function outline(shapes: Shape[], soft = 16): string {
  if (!shapes.length) return "";
  let [left, top, right, bottom] = [1e9, 1e9, -1e9, -1e9];
  for (const s of shapes) {
    const ends =
      s.kind === "pill"
        ? [[s.x, s.y, s.w, s.h]]
        : [
            [s.ax, s.ay, s.ar, s.ar],
            [s.bx, s.by, s.br, s.br],
          ];
    for (const [x, y, w, h] of ends) {
      left = Math.min(left, x - w);
      right = Math.max(right, x + w);
      top = Math.min(top, y - h);
      bottom = Math.max(bottom, y + h);
    }
  }
  const room = soft * 0.25 + CELL;
  const x0 = Math.floor((left - room) / CELL) * CELL;
  const y0 = Math.floor((top - room) / CELL) * CELL;
  const nx = Math.ceil((right + room - x0) / CELL);
  const ny = Math.ceil((bottom + room - y0) / CELL);
  const wide = nx + 1;
  const field = new Float32Array(wide * (ny + 1));
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const [x, y] = [x0 + i * CELL, y0 + j * CELL];
      let d = 1e9;
      for (const s of shapes) {
        const one = s.kind === "pill" ? pill(x, y, s.x, s.y, s.w, s.h) : cone(x, y, s);
        d = d === 1e9 ? one : blend(d, one, soft);
      }
      field[j * wide + i] = d;
    }

  const down = wide * (ny + 1);
  const next = new Map<number, number>();
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const o = j * wide + i;
      const kind =
        (field[o] < 0 ? 1 : 0) |
        (field[o + 1] < 0 ? 2 : 0) |
        (field[o + wide + 1] < 0 ? 4 : 0) |
        (field[o + wide] < 0 ? 8 : 0);
      if (kind === 0 || kind === 15) continue;
      const sides = [o, down + o + 1, o + wide, down + o];
      for (const [a, b] of SIDES[kind]) next.set(sides[a], sides[b]);
    }
  const point = (id: number) => {
    const across = id < down;
    const o = across ? id : id - down;
    const [a, b] = [field[o], field[o + (across ? 1 : wide)]];
    const part = a / (a - b);
    const [i, j] = [o % wide, Math.floor(o / wide)];
    return [x0 + (i + (across ? part : 0)) * CELL, y0 + (j + (across ? 0 : part)) * CELL];
  };
  let path = "";
  while (next.size) {
    const first = next.keys().next().value as number;
    const loop: number[][] = [];
    for (let id: number | undefined = first; id !== undefined; ) {
      loop.push(point(id));
      const to: number | undefined = next.get(id);
      next.delete(id);
      id = to === first ? undefined : to;
    }
    if (loop.length < 3) continue;
    const n = (v: number) => v.toFixed(1);
    const mid = (a: number[], b: number[]) => `${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2)}`;
    path += `M${mid(loop[loop.length - 1], loop[0])}`;
    loop.forEach((p, i) => {
      path += `Q${n(p[0])} ${n(p[1])} ${mid(p, loop[(i + 1) % loop.length])}`;
    });
    path += "Z";
  }
  return path;
}
