import { useCallback, useEffect, useRef, useState } from "react";
import { hasLibrary, useAccount } from "./account";
import { askOnce, justIn, onFresh, remember, remembered } from "./catalog";
import { knownPalette, NEUTRAL, type Palette, readPalette } from "./palette";

export type Loaded<T> =
  { is: "loading" } | { is: "ready"; data: T } | { is: "failed"; again: () => void };

export function useLoad<T>(key: string, load: () => Promise<T>, ofAccount = true): Loaded<T> {
  const account = useAccount((s) => s.is);
  const open = !ofAccount || hasLibrary(account);
  const [round, setRound] = useState(0);
  const [got, setGot] = useState<{ key: string; data?: T; failed?: boolean }>({ key: "" });
  useEffect(() => {
    if (!open) return;
    let live = true;
    let later: ReturnType<typeof setTimeout> | undefined;
    const stop = onFresh(key, (data) => live && setGot({ key, data: data as T }));
    if (round > 0 || !justIn(key))
      askOnce(key, load).then(
        (data) => live && remember(key, data),
        () => {
          if (!live || remembered(key) !== undefined) return;
          if (round < 2 && useAccount.getState().is === "ready")
            later = setTimeout(() => setRound((r) => r + 1), 900);
          else setGot({ key, failed: true });
        },
      );
    return () => {
      live = false;
      clearTimeout(later);
      stop();
    };
  }, [key, round, open]);
  const again = useCallback(() => {
    setGot({ key: "" });
    setRound((r) => r + 1);
  }, []);
  const before = useRef(account);
  const failed = got.key === key && got.failed;
  useEffect(() => {
    const was = before.current;
    before.current = account;
    if (!ofAccount || account !== "ready" || was === "ready") return;
    if (failed) again();
    else if (was === "offline") setRound((r) => r + 1);
  }, [account, failed, ofAccount, again]);
  if (got.key === key)
    return got.failed ? { is: "failed", again } : { is: "ready", data: got.data as T };
  const known = remembered(key);
  return known === undefined ? { is: "loading" } : { is: "ready", data: known as T };
}

export function usePalette(cover: string | null | undefined): Palette {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!cover || knownPalette(cover)) return;
    let live = true;
    readPalette(cover).then(() => live && redraw((n) => n + 1));
    return () => {
      live = false;
    };
  }, [cover]);
  return knownPalette(cover ?? null) ?? NEUTRAL;
}
