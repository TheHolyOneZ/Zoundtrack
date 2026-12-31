import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { demoMode } from "./flags";
import { BASES, blank, type OwnTheme, readTheme, slugOf } from "./theme";
import { toast, useUi } from "./ui";

interface Themes {
  all: OwnTheme[];
  draft: OwnTheme | null;
  before: Pick<ReturnType<typeof useUi.getState>, "theme" | "own" | "side"> | null;
}
export const useThemes = create<Themes>(() => ({ all: [], draft: null, before: null }));

export function useWorn() {
  const draft = useThemes((s) => s.draft);
  const own = useUi((s) => s.own);
  return draft ?? own;
}
export function useTheme() {
  const chosen = useUi((s) => s.theme);
  return useWorn()?.base ?? chosen;
}
export const worn = () => useThemes.getState().draft ?? useUi.getState().own;

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
const sorted = (all: OwnTheme[]) => all.toSorted((a, b) => a.name.localeCompare(b.name));

export async function readThemes() {
  if (demoMode) return;
  const raw = await invoke<object[]>("themes_read").catch(() => []);
  const all = raw.flatMap((r) => {
    try {
      return [readTheme(r)];
    } catch {
      return [];
    }
  });
  useThemes.setState({ all: sorted(all) });
}

async function keep(theme: OwnTheme) {
  if (!demoMode) await invoke("theme_save", { id: theme.id, theme });
  useThemes.setState((s) => ({ all: sorted([...s.all.filter((t) => t.id !== theme.id), theme]) }));
}

function freeId(name: string) {
  const { all } = useThemes.getState();
  const base = slugOf(name).padEnd(2, "x");
  for (let i = 1; ; i++) {
    const id = i === 1 ? base : `${base}-${i}`;
    if (!all.some((t) => t.id === id)) return id;
  }
}

export function makeTheme(from?: OwnTheme) {
  const { theme, own, side } = useUi.getState();
  useThemes.setState({ draft: from ?? { ...blank(theme) }, before: { theme, own, side } });
  useUi.setState({ side: null, equalizer: false, stage: false });
}
export const change = (values: Partial<OwnTheme>) =>
  useThemes.setState((s) => (s.draft ? { draft: { ...s.draft, ...values } } : s));

export function stopMaking() {
  const { before } = useThemes.getState();
  if (before) useUi.setState(before);
  useThemes.setState({ draft: null, before: null });
}

export async function finishTheme() {
  const { draft, before } = useThemes.getState();
  if (!draft) return;
  const name = draft.name.trim() || "My theme";
  const theme = { ...draft, name, id: draft.id || freeId(name) };
  try {
    await keep(theme);
  } catch (e) {
    return toast(why(e));
  }
  useUi.setState({ theme: theme.base, own: theme, side: before?.side ?? null });
  useThemes.setState({ draft: null, before: null });
  toast(`${name} is saved and in the settings under Look.`);
}

export async function deleteTheme(theme: OwnTheme) {
  if (!demoMode) await invoke("theme_delete", { id: theme.id }).catch(() => {});
  useThemes.setState((s) => ({ all: s.all.filter((t) => t.id !== theme.id) }));
  if (useUi.getState().own?.id === theme.id) useUi.setState({ own: null });
}

export async function takeTheme(raw: unknown, quiet = false) {
  try {
    const theme = readTheme(typeof raw === "string" ? raw : JSON.stringify(raw));
    await keep(theme);
    return theme;
  } catch (e) {
    if (!quiet) toast(why(e));
    return null;
  }
}

const plainId = (base: OwnTheme["base"]) => `my-${base}`;
let later = 0;
function dress(theme: OwnTheme) {
  useUi.setState({ theme: theme.base, own: theme });
  clearTimeout(later);
  later = window.setTimeout(() => void keep(theme).catch((e) => toast(why(e))), 400);
}

export async function setBackground(file: Blob) {
  const { theme, own } = useUi.getState();
  const now = own?.base ?? theme;
  const base = BASES[now].picture ? now : "room";
  const start: OwnTheme =
    own && base === now
      ? own
      : { ...blank(base), id: plainId(base), name: `My ${base[0].toUpperCase()}${base.slice(1)}` };
  try {
    dress({ ...start, picture: { veil: 30, blur: 0, ...start.picture, ...(await shrink(file)) } });
  } catch {
    toast("This picture cannot be read. PNG, JPEG and WebP work.");
  }
}
export function tuneBackground(values: { veil?: number; blur?: number }) {
  const { own } = useUi.getState();
  if (own?.picture) dress({ ...own, picture: { ...own.picture, ...values } });
}
export async function dropBackground() {
  const { own } = useUi.getState();
  if (!own) return;
  clearTimeout(later);
  if (own.id === plainId(own.base)) return deleteTheme(own);
  dress({ ...own, picture: null });
}

export async function shrink(file: Blob): Promise<{ src: string; bright: number }> {
  const image = await createImageBitmap(file);
  const part = Math.min(1, 1920 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * part);
  canvas.height = Math.round(image.height * part);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no canvas");
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  const small = document.createElement("canvas");
  small.width = small.height = 40;
  const s = small.getContext("2d", { willReadFrequently: true });
  s?.drawImage(image, 0, 0, 40, 40);
  const { data } = s?.getImageData(0, 0, 40, 40) ?? { data: [255, 255, 255, 255] };
  const lights = Array.from(
    { length: data.length / 4 },
    (_, i) => (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255,
  ).sort((a, b) => a - b);
  return {
    src: canvas.toDataURL("image/jpeg", 0.84),
    bright: Math.round(lights[Math.floor(lights.length * 0.92)] * 100) / 100,
  };
}
