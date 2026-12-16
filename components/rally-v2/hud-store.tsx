"use client";
import { useSyncExternalStore, type ReactNode } from "react";
export type RaceStats = {
  playhead?: number;
  turn?: import("./navigation").Turn;
  delta?: number;
  goldDelta?: number;
  splitSource?: string;
  gear?: number | "R";
  time: number;
  speed: number;
  rpm: number;
  limited: boolean;
  progress: number;
  count: number;
};
export class HudStore {
  value: RaceStats = {
    time: 0,
    speed: 0,
    rpm: 950,
    limited: false,
    progress: 0,
    count: 3,
  };
  private listeners = new Set<() => void>();
  set = (value: RaceStats) => {
    this.value = value;
    this.listeners.forEach((fn) => fn());
  };
  read = () => this.value;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
}
export function HudRead({
  store,
  children,
}: {
  store: HudStore;
  children: (stats: RaceStats) => ReactNode;
}) {
  return children(
    useSyncExternalStore(store.subscribe, store.read, store.read),
  );
}
