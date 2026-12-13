import { useSyncExternalStore } from "react";

export const APP_VERSION = "1.2.0";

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
