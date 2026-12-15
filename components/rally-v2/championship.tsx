import Image from "next/image";
import { useState, useMemo, useEffect } from "react";
import { locations, presets } from "../rally-core/destinations";
import { formatTime } from "../rally-core/data";
import {
  trackName,
  timeNames,
  timeOfDay,
  weatherNames,
} from "../rally-core/stages";
import { HudIcon } from "../rally-core/ui";
import { EventBoard } from "./events";
import { targets, total, medals } from "./competition";
import s from "./championship.module.css";

export type Briefing = {
  times: number[];
  previous?: number[];
  status: "loading" | "ready" | "failed";
};
type Props = {
  times: number[];
  previous?: number[];
  status?: Briefing["status"];
  exit: () => void;
  launch: () => void;
  saving?: boolean;
  personalBest?: boolean;
  sync?: string;
  retry?: () => void;
};
type Split = { rank: number; leader: number | null };
async function split(
  times: number[],
  signal: AbortSignal,
): Promise<Split | null> {
  if (!times.length) return null;
  const q = new URLSearchParams({
    edition: "v2",
    championship: "1",
    leg: String(times.length),
    ms: String(Math.round(total(times) * 1000)),
  });
  for (const [key, value] of Object.entries(presets.Finland))
    q.set(key, String(value));
  const r = await fetch("/api/rally/leaderboard?" + q, { signal });
  if (!r.ok) return null;
  const data = await r.json();
  return Number.isInteger(data.rank) && data.leader != null ? data : null;
}
function gap(seconds: number) {
  return (seconds > 0 ? "+" : "") + seconds.toFixed(2) + "s";
}
export function Championship({
  times,
  previous,
  status,
  exit,
  launch,
  saving,
  personalBest,
  sync,
  retry,
}: Props) {
  const [comparison, setComparison] = useState<{
    now: Split;
    change: number;
  } | null>(null);
  useEffect(() => {
    if (
      saving ||
      sync === "offline" ||
      sync === "unranked" ||
      sync === "failed"
    )
      return;
    const controller = new AbortController();
    Promise.all([
      split(times, controller.signal),
      split(times.slice(0, -1), controller.signal),
    ])
      .then(([now, last]) => {
        if (now && !controller.signal.aborted)
          setComparison({ now, change: last ? last.rank - now.rank : 0 });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [times, saving, sync]);
  const [board, setBoard] = useState(false);
  const complete = times.length === locations.length;
  const place = locations[complete ? locations.length - 1 : times.length];
  const stage = presets[place.name];
  const goals = useMemo(
    () => locations.map((l) => targets(presets[l.name])),
    [],
  );
  const sum = total(times);
  const award = medals.findIndex(
    (_, i) =>
      Math.round(sum * 100) <= Math.round(total(goals.map((g) => g[i])) * 100),
  );
  const strongest = times.reduce(
    (best, t, i) => (t / goals[i][0] < times[best] / goals[best][0] ? i : best),
    0,
  );
  const deficit = sum - total(goals.slice(0, times.length).map((g) => g[0]));
  const pace = complete
    ? 0
    : goals[times.length][0] - deficit / (locations.length - times.length);
  const delta = previous ? sum - total(previous.slice(0, times.length)) : null;
  const heading =
    ["World tour gold!", "Silver secured!", "Bronze earned!"][award] ??
    "You went the distance!";
  return (
    <div className={s.scrim}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={complete ? "Championship complete" : "Next stage"}
        data-rally-menu
        className={s.card}
      >
        <div
          className={s.hero}
          style={{
            backgroundImage:
              "url(/rally-v2/loading/" + place.name.toLowerCase() + ".webp)",
          }}
        >
          {complete && (
            <Image
              unoptimized
              className={s.trophy}
              src="/rally-v2/trophies/championship.webp"
              width="512"
              height="512"
              alt="World tour trophy"
            />
          )}
          <div>
            <strong>
              {complete
                ? "Championship complete"
                : "World tour · Stage " +
                  (times.length + 1) +
                  " / " +
                  locations.length}
            </strong>
            <h2>{complete ? heading : place.name}</h2>
            <span>
              {complete
                ? personalBest
                  ? "New tour personal best!"
                  : award < 0
                    ? "Seven stages down. Chase bronze next time."
                    : "Best stage · " + locations[strongest].name
                : place.area + " · " + trackName(stage)}
            </span>
          </div>
        </div>
        <div className={s.body}>
          <div className={s.title}>
            <b>
              {board
                ? "This tour"
                : complete
                  ? "Your stages"
                  : weatherNames[stage.weather] +
                    " · " +
                    timeNames[timeOfDay(stage)]}
            </b>
            <strong>{formatTime(sum)}</strong>
          </div>
          {!board && (
            <div className={s.pace} aria-live="polite">
              {!complete && (
                <strong>
                  {pace >= 15
                    ? "Gold pace · " + formatTime(pace)
                    : "Gold · " + gap(deficit)}
                </strong>
              )}
              {complete && (
                <strong>
                  {award === 0
                    ? "Inside gold · " + formatTime(Math.max(0, -deficit))
                    : "To " +
                      medals[award < 0 ? 2 : award - 1].toLowerCase() +
                      " · " +
                      formatTime(
                        sum -
                          total(goals.map((g) => g[award < 0 ? 2 : award - 1])),
                      )}
                </strong>
              )}
              {comparison && (!sync || sync === "saved") && (
                <span>
                  Est. #{comparison.now.rank}
                  {comparison.change !== 0 &&
                    (comparison.change > 0 ? " ↑" : " ↓") +
                      Math.abs(comparison.change)}{" "}
                  · {gap(sum - comparison.now.leader!)} vs leader
                </span>
              )}
              {delta !== null && <span>{gap(delta)} vs last tour</span>}
            </div>
          )}
          {sync === "saving" && !board && (
            <span role="status">Saving tour…</span>
          )}
          {sync === "failed" && (
            <button onClick={retry}>Tour not synced · Retry</button>
          )}
          {sync === "offline" && <span>Local tour · No race connection</span>}
          {sync === "unranked" && <span>Local progress · Tour unranked</span>}
          {board ? (
            <div
              className={s.board}
              data-time-list
              tabIndex={0}
              aria-label="Championship best times"
            >
              {saving ? (
                <p role="status">Saving time…</p>
              ) : (
                <EventBoard expanded />
              )}
            </div>
          ) : (
            <ol className={s.legs} aria-label="World tour progress">
              {locations.map((l, i) => {
                const level =
                  times[i] === undefined
                    ? -1
                    : goals[i].findIndex(
                        (t) =>
                          Math.round(times[i] * 100) <= Math.round(t * 100),
                      );
                return (
                  <li
                    key={l.name}
                    aria-current={i === times.length ? "step" : undefined}
                  >
                    <i
                      style={{
                        backgroundImage:
                          "url(/rally-v2/loading/" +
                          l.name.toLowerCase() +
                          ".webp)",
                      }}
                    >
                      {times[i] ? <HudIcon name="check" /> : i + 1}
                    </i>
                    <span>{l.name}</span>
                    {times[i] ? (
                      <b>{formatTime(times[i])}</b>
                    ) : (
                      <small>{trackName(presets[l.name])}</small>
                    )}
                    {level >= 0 && (
                      <Image
                        unoptimized
                        src={
                          "/rally-v2/trophies/" +
                          medals[level].toLowerCase() +
                          "-still.webp"
                        }
                        alt={medals[level]}
                        width="28"
                        height="28"
                      />
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          <div className={s.actions}>
            {complete ? (
              <>
                <button
                  data-menu-default
                  data-menu-back={board || undefined}
                  onClick={() => setBoard(!board)}
                >
                  <HudIcon name={board ? "left" : "list"} />
                  {board ? "Your stages" : "Standings"}
                </button>
                <button onClick={launch}>
                  <HudIcon name="wheel" />
                  Stage results
                </button>
              </>
            ) : (
              <button
                key={status}
                data-menu-default
                data-start-cue
                disabled={status === "loading"}
                onClick={launch}
                autoFocus={status === "ready"}
              >
                {status === "loading"
                  ? "Preparing…"
                  : status === "failed"
                    ? "Retry loading"
                    : "Race"}
                <HudIcon name="right" />
              </button>
            )}
            <button data-menu-back onClick={exit}>
              <HudIcon name="left" />
              Main menu
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
