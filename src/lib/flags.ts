import { inApp } from "./window";

const testing = import.meta.env.DEV || !!import.meta.env.VITE_MEASURE;

export function flag(name: string): string | null {
  if (!testing || typeof location === "undefined") return null;
  return new URLSearchParams(location.hash.split("?")[1] ?? "").get(name);
}

export const demoMode = !inApp || (testing && localStorage.getItem("demo") === "1");
