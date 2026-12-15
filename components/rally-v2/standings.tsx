"use client";
import { courseWeather, destination } from "../rally-core/destinations";
import { TimingBoard } from "./timing-board";
import { useEffect, useRef, useState } from "react";
import { cars } from "../rally-core/data";
import {
  stageLayouts,
  compatibleCar,
  stages,
  trackNames,
  stageTimes,
  weatherNames,
  timeNames,
  timesOfDay,
  timeOfDay,
  trackName,
  type StageSelection,
  type Weather,
} from "../rally-core/stages";
import styles from "../rally-core/rally.module.css";
import { HudIcon } from "../rally-core/ui";
import { useBoardPeriod } from "../rally-core/board-period";
type Entry = {
  rank: number;
  name: string;
  car: number;
  time: number;
  mine: boolean;
  selection: StageSelection;
};
export function Standings({
  onClose,
  presets,
  stage,
  selection,
}: {
  selection?: StageSelection;
  presets: Record<string, StageSelection>;
  stage?: string;
  onClose: () => void;
}) {
  function courseFilters(name: string) {
    const course: StageSelection | undefined =
      selection && !selection.yard && destination(selection)?.name === name
        ? selection
        : name
          ? presets[name]
          : undefined;
    return {
      stage: name,
      track: course ? String(course.track ?? 1) : "",
      reverse: course ? String(course.reverse) : "",
      weather: course?.weather ?? ("" as Weather | ""),
      timeOfDay: course ? timeOfDay(course) : "",
    };
  }
  const { period, setPeriod, window, setWindow, rollover } = useBoardPeriod();
  const [showFilters, setShowFilters] = useState(false);
  const filterButton = useRef<HTMLButtonElement>(null);
  const filterDialog = useRef<HTMLDivElement>(null);
  const closeFilters = () => {
    setShowFilters(false);
    requestAnimationFrame(() => filterButton.current?.focus());
  };
  useEffect(() => {
    if (showFilters)
      filterDialog.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [showFilters]);
  const [filters, setFilters] = useState(() => ({
    ...courseFilters(
      Object.keys(presets).find(
        (k) => (presets[k].region ?? presets[k].stage) === stage,
      ) ?? "",
    ),
    car: "",
    search: "",
  }));
  const [mine, setMine] = useState<Entry[]>([]);
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(filters.search.trim()), 300);
    return () => clearTimeout(timer);
  }, [filters.search]);
  const place = presets[filters.stage];
  const biome = place?.stage ?? filters.stage;
  const preset =
    place &&
    filters.track &&
    filters.weather &&
    filters.timeOfDay &&
    filters.reverse
      ? {
          ...place,
          track: Number(filters.track) as 1 | 2 | 3,
          weather: filters.weather as Weather,
          timeOfDay: filters.timeOfDay as keyof typeof timeNames,
          reverse: filters.reverse === "true",
        }
      : undefined;
  const query = new URLSearchParams(
    Object.entries({
      ...filters,
      tour: "2",
      ...(place
        ? { stage: place.stage, region: place.region ?? "original" }
        : {}),
      search,
      period,
      edition: "v2",
    }).filter(([, v]) => v !== ""),
  ).toString();
  useEffect(() => {
    const version = ++generation.current;
    pending.current?.abort();
    const abort = new AbortController();
    pending.current = abort;
    setWindow(null);
    setRows([]);
    setMine([]);
    setCursor(null);
    setBusy(true);
    setError("");
    fetch(`/api/rally/standings?${query}`, { signal: abort.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw Error(data.error);
        if (version === generation.current) {
          setWindow(data.window);
          setRows(data.entries);
          setMine(data.me ?? []);
          setCursor(data.cursor);
        }
      })
      .catch((e) => {
        if (!abort.signal.aborted)
          setError(e.message || "Could not load times.");
      })
      .finally(() => {
        if (version === generation.current) setBusy(false);
      });
    return () => {
      abort.abort();
      generation.current = version + 1;
    };
  }, [query, revision, rollover, setWindow]);
  const more = async () => {
    if (!cursor || busy) return;
    const version = generation.current;
    const abort = new AbortController();
    pending.current?.abort();
    pending.current = abort;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/rally/standings?${query}&cursor=${encodeURIComponent(cursor)}${period === "weekly" && window?.week ? `&week=${window.week}` : ""}`,
        { signal: abort.signal },
      );
      const data = await response.json();
      if (version !== generation.current) return;
      if (response.status === 409) {
        setRevision((n) => n + 1);
        return;
      }
      if (!response.ok) throw Error(data.error);
      if (version === generation.current) {
        setRows((previous) => [...previous, ...data.entries]);
        setCursor(data.cursor);
      }
    } catch (e) {
      if (!abort.signal.aborted)
        setError(e instanceof Error ? e.message : "Could not load times.");
    } finally {
      if (version === generation.current) setBusy(false);
    }
  };
  const change = (key: keyof typeof filters, value: string) => {
    setFilters((f) => ({
      ...f,
      [key]: value,
      ...(key === "stage"
        ? { weather: "", timeOfDay: "", car: "", track: "" }
        : {}),
    }));
  };
  const filterCount = Object.values(
    preset ? [filters.search, filters.car] : filters,
  ).filter(Boolean).length;
  const conditions = place
    ? courseWeather(place)
    : filters.stage
      ? stages.find((s) => s.id === biome)!.conditions
      : (Object.keys(weatherNames) as Weather[]);
  const drawer = showFilters && (
    <div className={styles.standingsFilterScrim}>
      <div
        ref={filterDialog}
        className={styles.standingsFilterDialog}
        role="dialog"
        aria-modal="true"
        aria-label="Leaderboard filters"
        data-rally-menu="true"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            closeFilters();
          }
        }}
      >
        <header>
          <h2>Filter results</h2>
          <button
            data-menu-back
            onClick={closeFilters}
            aria-label="Close filters"
          >
            ×
          </button>
        </header>
        <div className={styles.standingsFilterBody}>
          <div className={styles.boardFilters}>
            <label>
              Find a driver
              <input
                type="search"
                maxLength={20}
                placeholder="Player name…"
                value={filters.search}
                onChange={(e) => change("search", e.target.value)}
              />
            </label>
            {
              <label>
                Destination
                <select
                  value={filters.stage}
                  onChange={(e) => change("stage", e.target.value)}
                >
                  <option value="">All destinations</option>
                  {Object.keys(presets).map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            }
            <label>
              Track
              <select
                value={filters.track}
                onChange={(e) => change("track", e.target.value)}
              >
                <option value="">All layouts</option>
                {(filters.stage
                  ? stageLayouts(biome as StageSelection["stage"])
                  : [1, 2, 3]
                ).map((n) => (
                  <option key={n} value={n}>
                    {place
                      ? trackName({ ...place, track: n as 1 | 2 | 3 })
                      : filters.stage
                        ? trackNames[biome as keyof typeof trackNames][n - 1]
                        : `Track ${n}`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Direction
              <select
                value={filters.reverse}
                onChange={(e) => change("reverse", e.target.value)}
              >
                <option value="">Both directions</option>
                <option value="false">Forward</option>
                <option value="true">Reverse</option>
              </select>
            </label>
            <label>
              Weather
              <select
                value={filters.weather}
                onChange={(e) => change("weather", e.target.value)}
              >
                <option value="">All weather</option>
                {conditions.map((w) => (
                  <option key={w} value={w}>
                    {weatherNames[w]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Time of day
              <select
                value={filters.timeOfDay}
                onChange={(e) => change("timeOfDay", e.target.value)}
              >
                <option value="">Any time</option>
                {(filters.stage
                  ? stageTimes(biome as keyof typeof trackNames)
                  : timesOfDay
                ).map((t) => (
                  <option key={t} value={t}>
                    {timeNames[t]}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Car
              <select
                value={filters.car}
                onChange={(e) => change("car", e.target.value)}
              >
                <option value="">All cars</option>
                {cars.slice(0, 8).map(
                  (c, i) =>
                    (!filters.stage ||
                      compatibleCar(
                        {
                          stage: biome as StageSelection["stage"],
                          weather: "clear",
                          reverse: false,
                        },
                        i,
                      )) && (
                      <option key={c.name} value={i}>
                        {c.name}
                      </option>
                    ),
                )}
              </select>
            </label>
          </div>
          <p>
            Choose one route and matching conditions to compare stage times.
          </p>
        </div>
        <footer>
          <button
            onClick={() => {
              setFilters({
                stage: "",
                weather: "",
                reverse: "",
                timeOfDay: "",
                car: "",
                track: "",
                search: "",
              });
            }}
          >
            Clear filters
          </button>
          <button onClick={closeFilters}>Show results</button>
        </footer>
      </div>
    </div>
  );
  {
    const summary = [
      ...(preset
        ? []
        : [
            filters.stage,
            filters.track &&
              (place
                ? trackName({
                    ...place,
                    track: Number(filters.track) as 1 | 2 | 3,
                  })
                : "Track " + filters.track),
            filters.weather && weatherNames[filters.weather as Weather],
            filters.timeOfDay &&
              timeNames[filters.timeOfDay as keyof typeof timeNames],
            filters.reverse &&
              (filters.reverse === "true" ? "Reverse" : "Forward"),
          ]),
      filters.car && cars[Number(filters.car)]?.name,
      filters.search,
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <TimingBoard
        selection={preset}
        placeName={filters.stage}
        query={query}
        period={period}
        setPeriod={setPeriod}
        rows={rows}
        mine={mine}
        busy={busy}
        error={error}
        retry={() => setRevision((n) => n + 1)}
        more={cursor ? more : undefined}
        close={onClose}
        summary={summary}
        choose={(name) => setFilters((f) => ({ ...f, ...courseFilters(name) }))}
        control={
          <button
            ref={filterButton}
            aria-haspopup="dialog"
            onClick={() => setShowFilters(true)}
          >
            <HudIcon name="settings" /> Filters
            {filterCount ? " · " + filterCount : ""}
          </button>
        }
      >
        {drawer}
      </TimingBoard>
    );
  }
}
