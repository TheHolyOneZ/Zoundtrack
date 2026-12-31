import { invoke } from "@tauri-apps/api/core";
import { demoMode } from "./flags";
import { measure } from "./folders";
import { useOwn } from "./own";
import { position, usePlayer } from "./player";
import { useUi } from "./ui";
import { web } from "./web";
import { inApp } from "./window";

export function followManner() {
  if (demoMode || !inApp) return () => {};
  let last = "";
  const tell = () => {
    const { fade, speed, level } = useUi.getState();
    const now = JSON.stringify({ fade, speed, level });
    if (now === last) return;
    const { speed: before } = JSON.parse(last || "{}");
    last = now;
    if (before !== undefined && before !== speed)
      usePlayer.setState({ base: position(), since: performance.now() / 1000 });
    web.speed(speed);
    invoke("sound_files", { manner: { fade, speed, level } }).catch(() => {});
    if (level) void measure();
  };
  tell();
  const ui = useUi.subscribe(tell);
  let many = 0;
  const own = useOwn.subscribe((s) => {
    if (s.files.length === many) return;
    many = s.files.length;
    if (useUi.getState().level) void measure();
  });
  return () => {
    ui();
    own();
  };
}
