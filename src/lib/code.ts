export type Kind = "theme" | "playlist" | "extension";
const HEAD = /\bzt1:(theme|playlist|extension):([\w-]+)/;

async function squeeze(bytes: Uint8Array<ArrayBuffer>, how: "pack" | "open") {
  const via =
    how === "pack" ? new CompressionStream("deflate") : new DecompressionStream("deflate");
  const stream = new Blob([bytes]).stream().pipeThrough(via);
  const parts: Uint8Array[] = [];
  let size = 0;
  for (const reader = stream.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 40e6) throw new Error("too large");
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function encode(kind: Kind, what: unknown): Promise<string> {
  const packed = await squeeze(new TextEncoder().encode(JSON.stringify(what)), "pack");
  let raw = "";
  for (const b of packed) raw += String.fromCharCode(b);
  return `zt1:${kind}:${btoa(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
}

export const hasCode = (text: string) => HEAD.test(text);
export async function decode(text: string): Promise<{ kind: Kind; what: unknown } | null> {
  const found = text.replace(/\s+/g, "").match(HEAD);
  if (!found) return null;
  try {
    const raw = atob(found[2].replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const open = new TextDecoder().decode(await squeeze(bytes, "open"));
    return { kind: found[1] as Kind, what: JSON.parse(open) };
  } catch {
    return null;
  }
}
