import { useSyncExternalStore } from "react";

export const APP_VERSION = "1.8.13";

export function buildHash(): string {
  const node = document.querySelector("script[src*='assets/index-'], link[href*='assets/index-']");
  const url = node?.getAttribute("src") ?? node?.getAttribute("href") ?? "";
  return url.match(/index-([A-Za-z0-9_-]+)/)?.[1] ?? "dev";
}

let enabled = new URLSearchParams(location.search).get("debug") === "1";
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function debugEnabled() {
  return enabled;
}

export function toggleDebug() {
  enabled = !enabled;
  emit();
}

export function useDebug() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    debugEnabled,
  );
}
