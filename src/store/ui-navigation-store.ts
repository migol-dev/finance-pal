import { create } from "zustand";
import { MOBILE_SWIPE_ROUTES } from "@/components/app/nav-items";

export type NavDirection = -1 | 0 | 1;
export type NavSource = "tap" | "swipe" | "system";

interface NavigationTransitionState {
  direction: NavDirection;
  source: NavSource;
  lastPath: string | null;
  recordNavigation: (fromPath: string, toPath: string, source?: NavSource) => void;
  setPendingDirection: (direction: NavDirection, source?: NavSource) => void;
}

const SWIPE_ROUTE_LIST: readonly string[] = MOBILE_SWIPE_ROUTES;

export function resolveRouteDirection(fromPath: string, toPath: string): NavDirection {
  const fromIdx = SWIPE_ROUTE_LIST.indexOf(fromPath);
  const toIdx = SWIPE_ROUTE_LIST.indexOf(toPath);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return 0;
  return toIdx > fromIdx ? 1 : -1;
}

export const useNavigationTransition = create<NavigationTransitionState>((set) => ({
  direction: 0,
  source: "system",
  lastPath: null,
  recordNavigation: (fromPath, toPath, source = "tap") =>
    set({
      direction: resolveRouteDirection(fromPath, toPath),
      source,
      lastPath: toPath,
    }),
  setPendingDirection: (direction, source = "swipe") => set({ direction, source }),
}));
