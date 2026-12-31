import { useEffect, useRef, useState } from "react";
import { glide, Spring, still } from "@/lib/spring";
import { calm } from "@/lib/stick";
import { FRAGMENT, TRACKS, VERTEX } from "./disc-shader";
import { drawLabel } from "./label";

export interface View {
  x: number;
  y: number;
  radius: number;
  tilt: number;
  roll: number;
}
export interface Track {
  color: [number, number, number];
  on: boolean;
  lamp: number;
  done: boolean;
}

const RAD = Math.PI / 180;
const mixed = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

function open(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const flat = gl.getExtension("EXT_texture_filter_anisotropic");
  if (flat) gl.texParameteri(gl.TEXTURE_2D, flat.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  return {
    gl,
    at: Object.fromEntries(
      ["S", "P", "R", "A", "B", "W", "T", "G", "H", "Q", "C", "K", "L", "D"].map((n) => [n, at(n)]),
    ),
    label(picture: HTMLCanvasElement) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
  };
}

export function Disc({
  view,
  tracks,
  names,
  leaving,
  onGone,
}: {
  view: View;
  tracks: Track[];
  names: string[];
  leaving: boolean;
  onGone: () => void;
}) {
  const box = useRef<HTMLCanvasElement>(null);
  const [none, setNone] = useState(false);
  const now = useRef({ view, tracks, leaving, onGone });
  now.current = { view, tracks, leaving, onGone };
  const print = useRef<(names: string[]) => void>(() => {});
  const wake = useRef(() => {});

  useEffect(() => {
    const canvas = box.current;
    const picture = canvas && open(canvas);
    if (!canvas || !picture) return setNone(true);
    const { gl, at, label } = picture;
    const first = now.current.view;
    const slow = 3.4;
    const cam = {
      x: new Spring(first.x + 0.25, first.x, slow),
      y: new Spring(first.y - 0.5, first.y, slow),
      radius: new Spring(first.radius * 0.86, first.radius, slow),
      tilt: new Spring(first.tilt + 12, first.tilt, slow),
      roll: new Spring(first.roll - 10, first.roll, slow),
    };
    const room = new Spring(0, 1, 2.4);
    const dark = new Spring(1, 1, 6);
    const cut = now.current.tracks.map((t) => new Spring(+t.on, +t.on, 5));
    const lamps = now.current.tracks.map((t) => new Spring(0, t.lamp, 6));
    const done = now.current.tracks.map((t) => new Spring(+t.done, +t.done, 5));
    const speed = new Spring(0.5, 0.16, 1.6);
    let turned = -0.35;
    let time = 0;
    let away = 0;
    let out: { x: number; y: number; radius: number; tilt: number; roll: number } | null = null;
    const colors = new Float32Array(TRACKS * 3);
    const some = {
      K: new Float32Array(TRACKS),
      L: new Float32Array(TRACKS),
      D: new Float32Array(TRACKS),
    };

    let sharp = Math.min(1.5, devicePixelRatio || 1);
    let late = 0;
    let count = 0;
    const size = () => {
      canvas.width = Math.max(2, Math.round(canvas.clientWidth * sharp));
      canvas.height = Math.max(2, Math.round(canvas.clientHeight * sharp));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    size();

    const draw = () => {
      const { width, height } = canvas;
      const wide = width / height;
      let place = {
        x: cam.x.at,
        y: cam.y.at,
        radius: cam.radius.at,
        tilt: cam.tilt.at,
        roll: cam.roll.at,
      };
      if (out) {
        const come = inOut(Math.min(1, away / 0.85));
        const fly = inOut(Math.min(1, Math.max(0, (away - 0.42) / 1.25)));
        const roll = out.roll > 90 ? 180 : 0;
        place = {
          x: mixed(out.x, 0, come),
          y: mixed(out.y, 0, come),
          radius: Math.exp(mixed(Math.log(out.radius), Math.log(66 * Math.max(1, wide)), fly)),
          tilt: mixed(out.tilt, 0, come),
          roll: mixed(out.roll, roll, come),
        };
      }
      gl.uniform2f(at.S, width, height);
      gl.uniform2f(at.P, place.x * wide, place.y);
      gl.uniform1f(at.R, place.radius);
      gl.uniform1f(at.A, place.tilt * RAD);
      gl.uniform1f(at.B, place.roll * RAD);
      gl.uniform1f(at.W, turned);
      gl.uniform1f(at.T, time);
      gl.uniform1f(at.G, room.at);
      gl.uniform1f(at.H, out ? 1 : 0);
      gl.uniform1f(at.Q, dark.at);
      now.current.tracks.forEach((t, i) => {
        colors.set(t.color, i * 3);
        some.K[i] = cut[i].at;
        some.L[i] = lamps[i].at;
        some.D[i] = done[i].at;
      });
      gl.uniform3fv(at.C, colors);
      gl.uniform1fv(at.K, some.K);
      gl.uniform1fv(at.L, some.L);
      gl.uniform1fv(at.D, some.D);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    let last = performance.now();
    const step = (dt: number) => {
      const quiet = calm();
      const { view, tracks, leaving, onGone } = now.current;
      if (leaving && !out) {
        out = {
          x: cam.x.at,
          y: cam.y.at,
          radius: cam.radius.at,
          tilt: cam.tilt.at,
          roll: cam.roll.at,
        };
        dark.to = 0;
        speed.to = 3.49;
        speed.pull = 3;
      }
      for (const key of ["x", "y", "radius", "tilt", "roll"] as const) {
        cam[key].to = view[key];
        if (quiet) cam[key].jump(view[key]);
        else cam[key].step(dt);
      }
      tracks.forEach((t, i) => {
        cut[i].to = +t.on;
        cut[i].pull = t.on ? 4.2 : 9;
        lamps[i].to = t.lamp;
        done[i].to = +t.done;
        for (const s of [cut[i], lamps[i], done[i]]) s.step(dt);
      });
      room.step(dt);
      dark.step(dt);
      speed.step(dt);
      if (!quiet) turned += speed.at * dt;
      time += dt;
      if (out) away += quiet ? dt * 3 : dt;
      draw();
      const real = performance.now();
      const took = real - last;
      last = real;
      if (took < 200 && ++count > 20) {
        late = late * 0.94 + took * 0.06;
        if (late > 27 && sharp > 0.55) {
          sharp *= 0.75;
          late = 16;
          count = 0;
          size();
        }
      }
      if (out && away > 1.72) {
        onGone();
        return false;
      }
      const rests = [cam.x, cam.y, cam.radius, cam.tilt, cam.roll, room, ...cut, ...lamps, ...done];
      return !quiet || !!out || rests.some((s) => s.at !== s.to);
    };
    wake.current = () => glide(step);
    const paper = document.createElement("canvas");
    print.current = (names) => {
      drawLabel(paper, names);
      label(paper);
      glide(step);
    };
    const watch = new ResizeObserver(() => {
      size();
      draw();
    });
    watch.observe(canvas);
    glide(step);
    return () => {
      still(step);
      watch.disconnect();
      print.current = () => {};
      wake.current = () => {};
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  const printed = names.join("\n");
  useEffect(() => {
    const all = printed ? printed.split("\n") : [];
    print.current(all);
    let live = true;
    document.fonts
      .load('640 50px "Hanken Grotesk Variable"')
      .then(() => live && print.current(all));
    return () => {
      live = false;
    };
  }, [printed]);
  useEffect(() => wake.current(), [view, tracks, leaving]);
  useEffect(() => {
    if (none && leaving) onGone();
  }, [none, leaving, onGone]);
  if (none) return <div className="welcome-plain" aria-hidden="true" />;
  return <canvas ref={box} className="welcome-disc" />;
}
