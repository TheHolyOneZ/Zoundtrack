import { convertFileSrc } from "@tauri-apps/api/core";

let coarse = false;
export const coarseCovers = (on: boolean) => {
  coarse = on;
};

export function coverAt(src: string, width: number) {
  const pixels = coarse ? 1 : width * (globalThis.devicePixelRatio || 1);
  if (src.startsWith("https://") || src.startsWith("own:")) {
    const size = pixels <= 64 ? 64 : pixels <= 330 ? 320 : 640;
    return `${convertFileSrc(src, "cover")}?w=${size}`;
  }
  const size = pixels <= 64 ? "-s" : pixels <= 330 ? "-m" : "";
  return src.replace(/(\/demo\/c-\d\d)\.jpg$/, `$1${size}.jpg`);
}
