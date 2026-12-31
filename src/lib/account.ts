import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { forgetPages } from "./catalog";
import { demoMode, flag } from "./flags";
import { toast } from "./ui";

export type Account = "none" | "browser" | "connecting" | "ready" | "offline" | "free";

export const useAccount = create<{ is: Account; known: boolean }>(() => ({
  is: (flag("account") as Account | null) ?? (demoMode ? "ready" : "connecting"),
  known: demoMode,
}));

export const hasLibrary = (is: Account) => ["connecting", "ready", "offline"].includes(is);

export function startAccount() {
  if (demoMode) return () => {};
  const stop = listen<Account>("account", (e) =>
    useAccount.setState({ is: e.payload, known: true }),
  );
  invoke<Account>("account_state").then((is) => useAccount.setState({ is, known: true }));
  return () => {
    stop.then((f) => f());
  };
}

export const account = {
  login: () =>
    invoke<boolean>("account_login").then((kept) => {
      if (!kept) toast("Your system has no password store, so you log in again next time");
    }),
  cancel: () => invoke("account_cancel"),
  logout: () => invoke("account_logout").then(forgetPages),
};
