(() => {
  const { postMessage: tell, OffscreenCanvas: Canvas } = self;
  const post = tell.bind(self);
  for (const door of [
    "fetch",
    "XMLHttpRequest",
    "WebSocket",
    "WebSocketStream",
    "WebTransport",
    "EventSource",
    "importScripts",
    "indexedDB",
    "caches",
    "BroadcastChannel",
    "Worker",
    "SharedWorker",
    "postMessage",
    "navigator",
    "eval",
    "Function",
    "Notification",
    "webkitRequestFileSystem",
    "RTCPeerConnection",
  ]) {
    for (let at = self; at; at = Object.getPrototypeOf(at)) {
      try {
        delete at[door];
      } catch {}
    }
    try {
      Object.defineProperty(self, door, { value: undefined, writable: false, configurable: false });
    } catch {}
  }

  for (const maker of [() => {}, async () => {}, function* () {}, async function* () {}]) {
    try {
      Object.defineProperty(Object.getPrototypeOf(maker), "constructor", {
        value: undefined,
        writable: false,
        configurable: false,
      });
    } catch {}
  }

  let number = 0;
  const waiting = new Map();
  const listeners = new Map();
  const calls = new Map();
  const canvases = new Map();
  let state = { song: null, playing: false, position: 0, since: 0, volume: 1 };

  const ask = (what, ...args) =>
    new Promise((resolve, reject) => {
      const id = ++number;
      waiting.set(id, { resolve, reject });
      post({ ask: what, id, args });
    });
  const wrong = (error) =>
    post({ wrong: String((error && (error.stack || error.message)) || error).slice(0, 2000) });
  const run = async (fn, ...args) => {
    try {
      return await fn(...args);
    } catch (error) {
      wrong(error);
    }
  };

  function pack(value, keep, path) {
    if (typeof value === "function") {
      const name = path;
      calls.set(name, value);
      keep.add(name);
      return { $call: name };
    }
    if (Array.isArray(value)) return value.map((v, i) => pack(v, keep, `${path}.${i}`));
    if (value && typeof value === "object") {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = pack(v, keep, `${path}.${k}`);
      return out;
    }
    return value;
  }

  const taken = new Set();
  function idFor(kind, title) {
    const base = `${kind}-${
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 30) || "x"
    }`;
    let id = base;
    for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
    taken.add(id);
    return id;
  }

  function place(kind, name, options, render) {
    const title = String(name);
    const id = idFor(kind, title);
    const { icon, edge, size } = options;
    let kept = new Set();
    let asked = false;
    const draw = async () => {
      asked = false;
      const blocks = await run(render);
      if (!blocks) return;
      const keep = new Set();
      const packed = pack([blocks].flat(9).filter(Boolean), keep, id);
      for (const name of kept) if (!keep.has(name)) calls.delete(name);
      kept = keep;
      post({ draw: id, kind, title, icon, edge, size, blocks: packed });
    };
    const update = () => {
      if (asked) return;
      asked = true;
      Promise.resolve().then(draw);
    };
    calls.set(`${id} open`, update);
    post({ place: id, kind, title, icon, edge, size });
    update();
    return { update };
  }

  const zt = {
    on(event, listener) {
      const all = listeners.get(event) || new Set();
      listeners.set(event, all.add(listener));
      if (event === "spectrum") ask("spectrum", true).catch(wrong);
      return () => {
        all.delete(listener);
        if (event === "spectrum" && !all.size) ask("spectrum", false).catch(() => {});
      };
    },
    now() {
      const { since, ...now } = state;
      const more = now.playing ? (Date.now() - since) / 1000 : 0;
      const most = now.song ? now.song.seconds : 0;
      return { ...now, position: Math.min(most, now.position + more) };
    },
    player: Object.fromEntries(
      [
        "play",
        "pause",
        "toggle",
        "next",
        "previous",
        "seek",
        "volume",
        "playSongs",
        "addNext",
        "addLater",
      ].map((name) => [name, (...args) => ask(`player.${name}`, ...args)]),
    ),
    library: Object.fromEntries(
      ["liked", "playlists", "playlist", "search", "similar", "history"].map((name) => [
        name,
        (...args) => ask(`library.${name}`, ...args),
      ]),
    ),
    look: Object.fromEntries(
      ["get", "set", "style", "wear"].map((name) => [
        name,
        (...args) => ask(`look.${name}`, ...args),
      ]),
    ),
    go: (page) => ask("go", String(page)),
    lyrics: (song) => ask("lyrics", song),
    toast: (text) => ask("toast", String(text)),
    command(title, action, options = {}) {
      const name = `command ${title}`;
      calls.set(name, action);
      post({ command: name, title, icon: options.icon });
    },
    songMenu(title, action, options = {}) {
      const name = `menu ${title}`;
      calls.set(name, action);
      post({ menu: name, title, icon: options.icon });
    },
    button(title, action, options = {}) {
      const name = idFor("button", String(title));
      calls.set(name, action);
      post({ button: name, title, icon: options.icon });
    },
    panel: (title, render, options = {}) => place("panel", title, options, render),
    page: (title, render, options = {}) => place("page", title, options, render),
    homeSection: (title, render, options = {}) => place("section", title, options, render),
    strip: (edge, render, options = {}) => place("strip", edge, { ...options, edge }, render),
    shelf: (title, songs) => place("shelf", title, {}, async () => ({ songs: await songs() })),
    settings: (render) => place("settings", "", {}, render),
    store: {
      get: async (key, fallback) => {
        const all = await ask("store");
        return key in all ? all[key] : fallback;
      },
      set: (key, value) => ask("keep", key, value),
    },
    async fetch(address, { method, headers, body } = {}) {
      const text = body === undefined || typeof body === "string" ? body : JSON.stringify(body);
      const answer = await ask("fetch", { address, method, headers, body: text });
      return {
        status: answer.status,
        ok: answer.status >= 200 && answer.status < 300,
        text: async () => answer.text,
        json: async () => JSON.parse(answer.text),
      };
    },
  };
  Object.freeze(zt.player);
  Object.freeze(zt.library);
  Object.freeze(zt.look);
  Object.freeze(zt.store);
  Object.defineProperty(self, "zt", { value: Object.freeze(zt) });

  function animate(name) {
    const c = canvases.get(name);
    if (!c) return;
    const { g, width, height, scale } = c;
    const now = performance.now();
    g.setTransform(scale, 0, 0, scale, 0, 0);
    try {
      calls.get(name)?.(g, { width, height, time: now / 1000, colors: c.colors, ...zt.now() });
    } catch (error) {
      canvases.delete(name);
      return wrong(error);
    }
    c.timer = setTimeout(animate, 33, name);
  }

  self.addEventListener("message", ({ data }) => {
    if (data.answer !== undefined) {
      const asked = waiting.get(data.answer);
      waiting.delete(data.answer);
      if (data.error !== undefined) asked?.reject(new Error(data.error));
      else asked?.resolve(data.ok);
    } else if (data.state) {
      state = data.state;
    } else if (data.event) {
      for (const listener of listeners.get(data.event) || []) run(listener, data.with);
    } else if (data.call) {
      const fn = calls.get(data.call);
      if (fn) run(fn, ...(data.args || []));
    } else if (data.canvas && Canvas) {
      const { canvas, name, width, height, scale, colors } = data;
      const old = canvases.get(name);
      if (old) clearTimeout(old.timer);
      canvases.set(name, { g: canvas.getContext("2d"), width, height, scale, colors });
      animate(name);
    } else if (data.gone) {
      const old = canvases.get(data.gone);
      if (old) clearTimeout(old.timer);
      canvases.delete(data.gone);
    } else if (data.ping) {
      post({ pong: data.ping });
    }
  });
  self.addEventListener("error", (e) => wrong(e.error || e.message));
  self.addEventListener("unhandledrejection", (e) => {
    e.preventDefault();
    wrong(e.reason);
  });
})();
