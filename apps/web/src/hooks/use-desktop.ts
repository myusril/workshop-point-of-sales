import * as React from "react";

const DESKTOP_QUERY = "(min-width: 1024px)";

function subscribe(callback: () => void) {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getSnapshot() {
  return window.matchMedia(DESKTOP_QUERY).matches;
}

/**
 * Desktop split-pane uses the `lg` breakpoint. `null` means the layout has not
 * resolved on the client yet, so the workspace can avoid a mobile/desktop flash.
 */
export function useIsDesktop(): boolean | null {
  return React.useSyncExternalStore(subscribe, getSnapshot, () => null);
}
