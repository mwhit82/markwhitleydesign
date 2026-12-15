"use client";
import { TimingBoard } from "./timing-board";
import { compatibleCar } from "../rally-core/stages";
import { useEffect, useRef, useState } from "react";
import { cars } from "../rally-core/data";
import { boardKey, timeOfDay, type StageSelection } from "../rally-core/stages";
import { type Eligibility } from "../rally-core/checkpoints";
import { matchingReplay } from "../rally-core/replay";
import type { Replay } from "../rally-core/replay";
import { useBoardPeriod } from "../rally-core/board-period";
export type RaceResult = Eligibility & {
  time: number;
  penalty?: number;
  trace: number[][];
  replay?: Replay;
  run: Promise<string | null>;
};
type Entry = {
  rank: number;
  name: string;
  time: number;
  car: number;
  mine: boolean;
};
export function Leaderboard({
  selection,
  onClose,
  onChallenge,
}: {
  onChallenge?: (run: Replay, name: string) => void;
  selection: StageSelection;
  onClose: () => void;
}) {
  const { period, setPeriod, window, setWindow, rollover } = useBoardPeriod();
  const generation = useRef(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [me, setMe] = useState<Entry | null>(null);
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [gap, setGap] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const key = boardKey(selection);
  const query = new URLSearchParams({
    edition: "v2",
    period,
    ...(selection.tour ? { tour: "2" } : {}),
    ...(selection.region ? { region: selection.region } : {}),
    stage: selection.stage,
    weather: selection.weather,
    reverse: String(selection.reverse),
    timeOfDay: timeOfDay(selection),
    track: String(selection.track ?? 1),
    ...(filter ? { car: filter } : {}),
  }).toString();
  useEffect(() => {
    const version = ++generation.current;
    const abort = new AbortController();
    setWindow(null);
    setLoading(true);
    setError("");
    setEntries([]);
    setMe(null);
    setMore(false);
    fetch(`/api/rally/leaderboard?${query}`, { signal: abort.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (version !== generation.current) return;
        setEntries(data.entries);
        setMe(data.me);
        setGap(data.gap ?? null);
        setMore(data.more);
        setWindow(data.window);
      })
      .catch((e) => {
        if (!abort.signal.aborted)
          setError(e.message || "Could not load leaderboard.");
      })
      .finally(() => {
        if (!abort.signal.aborted) setLoading(false);
      });
    return () => {
      abort.abort();
      generation.current = version + 1;
    };
  }, [key, query, revision, rollover, setWindow]);
  const showMore = async () => {
    if (loading) return;
    const version = generation.current;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/rally/leaderboard?${query}&offset=${entries.length}${period === "weekly" && window?.week ? `&week=${window.week}` : ""}`,
      );
      const data = await response.json();
      if (version !== generation.current) return;
      if (response.status === 409) {
        setRevision((r) => r + 1);
        return;
      }
      if (!response.ok) throw new Error(data.error);
      setEntries((current) => [...current, ...data.entries]);
      setMe(data.me);
      setGap(data.gap ?? null);
      setMore(data.more);
    } catch (e) {
      if (version === generation.current)
        setError(e instanceof Error ? e.message : "Could not load more times.");
    } finally {
      if (version === generation.current) setLoading(false);
    }
  };
  async function challenge(e: Entry) {
    if (busy || !onChallenge) return;
    const id = generation.current;
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams(query);
      for (const [key, val] of Object.entries({
        rank: e.rank,
        time: e.time,
        name: e.name,
        car: e.car,
        allCars: filter ? "0" : "1",
      }))
        params.set(key, String(val));
      const response = await fetch("/api/rally/ghost?" + params, {
        signal: AbortSignal.timeout(6000),
      });
      if (id !== generation.current) return;
      const data = await response.json();
      if (id !== generation.current) return;
      if (
        !response.ok ||
        !matchingReplay(data.replay, selection, e.car, e.time)
      )
        setError(
          response.status === 409
            ? "Standings changed. Refresh to race this driver."
            : "No recording for this time. Try another driver.",
        );
      else onChallenge(data.replay, e.name);
    } catch {
      if (id === generation.current)
        setError("Recording unavailable. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <TimingBoard
      challenge={onChallenge && !busy && !loading ? challenge : undefined}
      selection={selection}
      query={query}
      period={period}
      setPeriod={setPeriod}
      rows={entries}
      mine={me ? [me] : []}
      busy={loading}
      error={error}
      gap={gap}
      close={onClose}
      retry={() => setRevision((n) => n + 1)}
      more={more ? showMore : undefined}
      control={
        <select
          aria-label="Filter by car"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All cars</option>
          {cars.map(
            (car, i) =>
              compatibleCar(selection, i) && (
                <option key={i} value={i}>
                  {car.name}
                </option>
              ),
          )}
        </select>
      }
    />
  );
}
