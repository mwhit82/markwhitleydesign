"use client";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { cars, formatTime } from "../rally-core/data";
import {
  courseScale,
  stagePoints,
  trackName,
  weatherNames,
  timeOfDay,
  timeNames,
  type StageSelection,
} from "../rally-core/stages";
import { destination, locations } from "../rally-core/destinations";
import type { BoardPeriod } from "../../lib/rally/period";
import s from "./timing.module.css";

type Time = {
  rank: number;
  name: string;
  time: number;
  car: number;
  mine: boolean;
  selection?: StageSelection;
};
type Props = {
  challenge?:(entry:Time)=>void;
  selection?: StageSelection;
  period: BoardPeriod;
  setPeriod: (p: BoardPeriod) => void;
  rows: Time[];
  mine: Time[];
  busy: boolean;
  error: string;
  retry: () => void;
  more?: () => void;
  close: () => void;
  control: ReactNode;
  placeName?: string;
  choose?: (place: string) => void;
  summary?: string;
  gap?: number | null;
  query: string;
  children?: ReactNode;
};
const surfaces: Record<string, string> = {
  forest: "spring",
  mountain: "autumn",
  desert: "summer",
  alpine: "winter",
};
function Course({
  course,
  summary,
}: {
  course?: StageSelection;
  summary?: string;
}) {
  const place = course && destination(course);
  const route = useMemo(() => {
    if (!course) return null;
    const scale = courseScale(course);
    const points = stagePoints(course)
      .filter((_, i) => i % 5 === 0)
      .map((p) => [p.x / scale, p.z / scale]);
    return { path: points.join(" "), start: points[0] };
  }, [course]);
  const photo = course ? surfaces[course.stage] : "cover";
  return (
    <div
      className={s.course}
      style={{
        backgroundImage: `linear-gradient(95deg,#07070cf7,#080812a8 60%,#100d219c),url(/rally-v2/${photo}.webp)`,
      }}
    >
      <div>
        <b>{place ? place.name + "  /  " + place.area : "All destinations"}</b>
        <h3>{course ? trackName(course) : "Combined times"}</h3>
        {course ? (
          <div className={s.conditions}>
            <span>
              <i
                style={{
                  backgroundImage: `url(/rally-v2/conditions/${course.weather}.webp)`,
                }}
              />
              {weatherNames[course.weather]}
            </span>
            <span>
              <i
                style={{
                  backgroundImage: `url(/rally-v2/conditions/${timeOfDay(course)}.webp)`,
                }}
              />
              {timeNames[timeOfDay(course)]}
            </span>
            <span>{course.reverse ? "↶ Reverse" : "→ Forward"}</span>
          </div>
        ) : (
          <small>{summary || "All tracks and conditions"}</small>
        )}
      </div>
      {route && (
        <svg viewBox="-84 -80 168 160" aria-hidden="true">
          <polyline points={route.path} stroke="#1a1028" strokeWidth="13" />
          <polyline
            points={route.path}
            stroke="var(--accent)"
            strokeWidth="7"
          />
          <circle
            cx={route.start[0]}
            cy={route.start[1]}
            r="8"
            fill="white"
            stroke="#251433"
            strokeWidth="4"
          />
        </svg>
      )}
    </div>
  );
}
function TimeRow({
  entry,
  combined,
  leader,
}: {
  entry: Time;
  combined: boolean;
  leader?: number;
}) {
  const c = combined ? entry.selection : undefined;
  const gap =
    leader !== undefined && entry.time > leader ? entry.time - leader : null;
  return (
    <div
      className={s.row}
      data-mine={entry.mine || undefined}
      data-pos={entry.rank}
    >
      <b aria-label={`Position ${entry.rank}`}>{entry.rank}</b>
      <div className={s.driver}>
        <strong>
          {entry.name}
          {entry.mine && <em>You</em>}
        </strong>
        <small>{cars[entry.car]?.name}</small>
      </div>
      <div className={s.time}>
        {formatTime(entry.time)}
        {gap !== null && <small>+{gap.toFixed(2)}s</small>}
      </div>
      {c && (
        <div className={s.detail}>
          <b>
            {destination(c)?.name} · {trackName(c)}
          </b>{" "}
          {weatherNames[c.weather]} · {timeNames[timeOfDay(c)]} ·{" "}
          {c.reverse ? "Reverse" : "Forward"}
        </div>
      )}
    </div>
  );
}

export function TimingBoard({
  challenge,
  selection,
  period,
  setPeriod,
  rows,
  mine,
  busy,
  error,
  retry,
  more,
  close,
  control,
  placeName,
  choose,
  summary,
  gap,
  query,
  children,
}: Props) {
  const list = useRef<HTMLDivElement>(null),
    places = useRef<HTMLDivElement>(null);
  const selected = placeName ?? "";
  const extra = mine.filter(
    (e) => !rows.some((r) => r.mine && r.rank === e.rank),
  );
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [query]);
  useEffect(() => {
    const nav = places.current,
      active = nav?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (nav && active)
      nav.scrollLeft =
        active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, [selected]);
  return (
    <div className={s.scrim}>
      <div
        className={s.board}
        role="dialog"
        aria-modal="true"
        aria-label={choose ? "All rally leaderboards" : "Stage leaderboard"}
        data-rally-menu="true"
        data-timing-board="true"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            close();
          }
          if (
            (e.target as HTMLElement).closest("[data-menu-back],input,select")
          )
            return;
          if (e.key === "PageDown" || e.key === "PageUp") {
            e.preventDefault();
            list.current?.scrollBy({
              top: list.current.clientHeight * (e.key === "PageDown" ? 1 : -1),
            });
          }
        }}
      >
        <div className={s.header}>
          <h2>{choose ? "Leaderboards" : "Stage leaderboard"}</h2>
          <button
            onClick={close}
            aria-label={choose ? "Close leaderboards" : "Close leaderboard"}
          >
            ×
          </button>
        </div>
        <div className={s.layout}>
          <div className={s.preview}>
            {choose && (
              <div
                ref={places}
                className={s.places}
                role="group"
                aria-label="Choose leaderboard destination"
              >
                {[...locations.map((l) => l.name), ""].map((name) => (
                  <button
                    key={name}
                    data-menu-default={selected === name || undefined}
                    aria-pressed={selected === name}
                    onClick={() => choose(name)}
                  >
                    {name || "All"}
                  </button>
                ))}
              </div>
            )}
            <Course course={selection} summary={summary} />
          </div>
          <div className={s.results}>
            <div className={s.controls}>
              <div role="group" aria-label="Leaderboard period">
                <button
                  data-menu-default={!choose || undefined}
                  aria-pressed={period === "weekly"}
                  onClick={() => setPeriod("weekly")}
                >
                  This week
                </button>
                <button
                  aria-pressed={period === "all-time"}
                  onClick={() => setPeriod("all-time")}
                >
                  All time
                </button>
              </div>
              {control}
            </div>
            {selection && summary && (
              <small className={s.applied}>{summary}</small>
            )}
            <div className={s.columns}>
              <span>Rank</span>
              <span>Driver / car</span>
              <span>Time</span>
            </div>
            <div
              className={s.list}
              ref={list}
              tabIndex={0}
              data-time-list="true"
              role="region"
              aria-label="Ranked times"
            >
              <ol>
                {rows.map((e) => (
                  <li key={e.rank}>
                    <TimeRow
                      entry={e}
                      combined={!selection}
                      leader={
                        selection && rows[0]?.rank === 1
                          ? rows[0].time
                          : undefined
                      }
                    />
                    {challenge&&!e.mine&&<button className={s.challenge} onClick={()=>challenge(e)} aria-label={"Race "+e.name+"’s ghost"}>Race ghost →</button>}
                  </li>
                ))}
              </ol>
              {error && (
                <p role="alert">
                  {error} <button onClick={retry}>Retry</button>
                </p>
              )}
              {busy && <p role="status">Loading times…</p>}
              {!busy && !error && !rows.length && (
                <p role="status">
                  {more
                    ? "More records to search."
                    : summary
                      ? "No matching times. Try different filters."
                      : period === "weekly"
                        ? "No times this week. Set the first time or check All time."
                        : "No times yet. Finish a clean run to take the lead."}
                </p>
              )}
              {more && (
                <button disabled={busy} onClick={more}>
                  {rows.length ? "Show more" : "Continue search"}
                </button>
              )}
              {extra.length > 0 && (
                <>
                  <h4>Your other results</h4>
                  {extra.map((e) => (
                    <TimeRow entry={e} combined={!selection} key={e.rank} />
                  ))}
                </>
              )}
            </div>
            <div className={s.foot}>
              {mine[0] ? (
                <>
                  <b>You · #{mine[0].rank}</b> {formatTime(mine[0].time)}{" "}
                  {gap != null && mine[0].rank > 1 && (
                    <span>
                      {gap.toFixed(2)}s to #{mine[0].rank - 1}
                    </span>
                  )}
                </>
              ) : !selection ? (
                "Combined ranking by time across different routes"
              ) : period === "weekly" ? (
                "Resets Monday at 00:00 UK time"
              ) : (
                "Fastest recorded time per driver"
              )}
            </div>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
