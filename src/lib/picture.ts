import { coverAt } from "./cover";

export async function picture(cover: string, width: number) {
  const image = new Image();
  if (/^(https:|own:)/.test(cover)) image.crossOrigin = "anonymous";
  image.src = coverAt(cover, width);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  for (let i = 0; g && i < 25; i++) {
    g.drawImage(image, 0, 0, 1, 1);
    if (g.getImageData(0, 0, 1, 1).data[3]) break;
    await new Promise((again) => setTimeout(again, 30));
  }
  return image;
}
