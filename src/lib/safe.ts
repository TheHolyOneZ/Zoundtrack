import { invoke } from "@tauri-apps/api/core";
import { demoMode } from "./flags";
import { resetLook } from "./reset";

export function startSafely(run: () => () => void) {
  let stop = () => {};
  let gone = false;
  const safe = demoMode ? Promise.resolve(false) : invoke<boolean>("start_safe");
  safe
    .catch(() => false)
    .then((yes) => {
      if (gone) return;
      if (yes) resetLook();
      else stop = run();
    });
  return () => {
    gone = true;
    stop();
  };
}
