import { useEffect, useRef } from "react";
import { onSlow } from "@/lib/clock";
import { reshape, toLab, toRgb, warm } from "@/lib/palette";
import { picture } from "@/lib/picture";
import { usePlayer } from "@/lib/player";
import { watchSpectrum } from "@/lib/spectrum";

const PICTURE = `precision highp float;
varying vec2 u;uniform sampler2D A,B;uniform float M,T,R,E,D;
vec2 turn(vec2 p,float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c)*p;}
vec3 pick(vec2 p){p=abs(fract(p*.5+.25)*2.-1.);p=p*.86+.07;return mix(texture2D(A,p).rgb,texture2D(B,p).rgb,M);}
float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
void main(){vec2 p=u*2.-1.;p.x*=R;
p*=1.-.07*E;p+=(.34+.12*E)*vec2(sin(p.y*1.9+T*.23)+.6*sin(p.y*3.3-T*.17),cos(p.x*1.7-T*.19)+.6*cos(p.x*2.9+T*.13));
vec3 a=pick(turn(p,T*.05)*.42);vec3 b=pick(turn(p*1.25+vec2(.6,-.4),-T*.04+2.)*.5+.3);vec3 c=pick(turn(p*.8-vec2(.5,.7),T*.03+4.)*.38-.2);
float x=.5+.5*sin(p.x*1.4+T*.11+b.r*2.),y=.5+.5*cos(p.y*1.2-T*.09+a.b*2.);
vec3 k=mix(mix(a,b,x),c,y*.6);
float g=dot(k,vec3(.2126,.7152,.0722));k=max(vec3(0.),mix(vec3(g),k,1.18));
g=dot(k*k,vec3(.2126,.7152,.0722));k*=sqrt(min(1.,.13/max(g,.001)));
k*=(1.-.42*dot(u-.5,u-.5)*2.)*(1.+.34*E);
float f=.5+.5*sin(p.x*.95+T*.12+1.7*sin(p.y*.8-T*.08)),s=.5+.5*sin(p.y*1.15-p.x*.55+T*.1);
k*=mix(1.,.07+1.9*smoothstep(.5,1.05,f*.62+s*.48),D);
gl_FragColor=vec4(k+(h(fract(u*31.7)+fract(T))-.5)*.018,1.);}`;

function load(cover: string | null): Promise<TexImageSource> {
  const plain = () => {
    const c = document.createElement("canvas");
    c.width = c.height = 2;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = "#26232c";
      g.fillRect(0, 0, 2, 2);
    }
    return c;
  };
  if (!cover) return Promise.resolve(plain());
  return picture(cover, 60).then(
    (image) => {
      const c = document.createElement("canvas");
      c.width = c.height = 32;
      const g = c.getContext("2d");
      if (!g) return plain();
      g.filter = "blur(1.5px)";
      g.drawImage(image, -2, -2, 36, 36);
      const pixels = g.getImageData(0, 0, 32, 32);
      const { data } = pixels;
      for (let i = 0; i < data.length; i += 4) {
        const own = warm(toLab([data[i] / 255, data[i + 1] / 255, data[i + 2] / 255]));
        const rich = { L: 0.2 + own.L * 0.36, a: own.a * 1.12, b: own.b * 1.12 };
        const rgb = toRgb(reshape(rich, 0.2, 0.54, 0.16));
        for (let k = 0; k < 3; k++) data[i + k] = rgb[k] * 255;
      }
      g.putImageData(pixels, 0, 0);
      return c;
    },
    () => plain(),
  );
}

export function Liquid({
  cover,
  slow,
  dark,
}: {
  cover: string | null;
  slow?: boolean;
  dark?: boolean;
}) {
  const box = useRef<HTMLCanvasElement>(null);
  const nightRef = useRef(dark);
  nightRef.current = dark;
  const change = useRef<(cover: string | null) => void>(() => {});

  useEffect(() => {
    const canvas = box.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false });
    if (!canvas || !gl) return;
    const part = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(
      program,
      part(
        gl.VERTEX_SHADER,
        "attribute vec2 a;varying vec2 u;void main(){u=a*.5+.5;gl_Position=vec4(a,0.,1.);}",
      ),
    );
    gl.attachShader(program, part(gl.FRAGMENT_SHADER, PICTURE));
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const places = { M: at("M"), T: at("T"), R: at("R"), E: at("E"), D: at("D") };
    gl.uniform1i(at("A"), 0);
    gl.uniform1i(at("B"), 1);
    const textures = [0, 1].map((unit) => {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return texture;
    });
    const put = (unit: number, picture: TexImageSource) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, picture);
    };

    let time = 40;
    let night = 0;
    let drawn = false;
    let beat = 0;
    const deaf = slow
      ? null
      : watchSpectrum((bars) => {
          let low = 0;
          for (let i = 2; i < 12; i++) low += bars[i];
          const strong = Math.max(0, low / 10 - 0.42) / 0.5;
          beat += (Math.min(1, strong) - beat) * (strong > beat ? 0.5 : 0.12);
        });
    let mix = 0;
    let shown: TexImageSource | null = null;
    let fading = 0;
    let ask = 0;
    change.current = (next) => {
      const mine = ++ask;
      load(next).then((picture) => {
        if (mine !== ask) return;
        if (!shown) put(0, picture);
        else put(0, shown);
        put(1, picture);
        fading = shown ? 1 : 0;
        mix = shown ? 0 : 1;
        shown = picture;
        draw();
      });
    };

    const size = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      canvas.width = 176;
      canvas.height = Math.max(60, Math.round((176 * h) / Math.max(1, w)));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(places.R, w / Math.max(1, h));
    };
    const draw = () => {
      gl.uniform1f(places.M, mix * mix * (3 - 2 * mix));
      gl.uniform1f(places.T, time);
      gl.uniform1f(places.E, beat);
      night += ((nightRef.current ? 1 : 0) - night) * (drawn ? 0.08 : 1);
      drawn = true;
      gl.uniform1f(places.D, night);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const watch = new ResizeObserver(() => {
      size();
      if (shown) draw();
    });
    watch.observe(canvas);
    size();

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let speed = 1;
    const go = (step: number) => {
      if (document.hidden || !shown) return;
      const wanted = still ? 0 : usePlayer.getState().playing ? 1 : 0;
      speed += (wanted - speed) * Math.min(1, step * 1.2);
      if (speed < 0.01 && !fading) return;
      time += step * speed * 1.6;
      if (fading) {
        mix = Math.min(1, mix + step / 1.6);
        if (mix === 1) fading = 0;
      }
      draw();
    };
    let last = performance.now();
    const timer = slow
      ? 0
      : window.setInterval(() => {
          const now = performance.now();
          const step = Math.min(0.1, (now - last) / 1000);
          last = now;
          go(step);
        }, 1000 / 30);
    const quiet = slow ? onSlow(go) : null;
    return () => {
      clearInterval(timer);
      quiet?.();
      deaf?.();
      watch.disconnect();
      ask++;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [slow]);

  useEffect(() => change.current(cover), [cover]);
  return <canvas ref={box} className="liquid" />;
}
