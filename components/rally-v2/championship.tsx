import { VictoryShow } from "./victory-show";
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
import { EventBoard } from "./event-board";
import { TourLegs, TourHero } from "./tour-layout";
import { targets, total, medals } from "./competition";
import s from "./championship.module.css";

export type Briefing = {
  times: number[];
  previous?: number[];
  status: "loading" | "ready" | "failed";
};
type Props = {
  victory?: () => boolean;
  diagnostics?: import("./session-performance").SessionPerformance;
  times: number[];
  previous?: number[];
  status?: Briefing["status"];
  exit: () => void;
  launch: () => void;
  saving?: boolean;
  personalBest?: boolean;
  sync?: string;
  keptTime?: number;
  retryStage?: () => void;
  retry?: () => void;
};
type Split = { rank: number; next?: number; leader: number | null };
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
  victory,
  diagnostics,
  times,
  previous,
  status,
  exit,
  launch,
  saving,
  personalBest,
  sync,
  retry,
  keptTime,
  retryStage,
}: Props) {
  const [copy, setCopy] = useState("Copy report");
  const [manual, setManual] = useState("");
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
  const first = complete && sync === "saved" && comparison?.now.rank === 1;
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    if (complete && !board && (award === 0 || first) && victory?.()) setCelebrate(true);
  }, [complete, board, award, first, victory]);
  const strongest = times.reduce(
    (best, t, i) => (t / goals[i][0] < times[best] / goals[best][0] ? i : best),
    0,
  );
  const deficit = sum - total(goals.slice(0, times.length).map((g) => g[0]));
  const pace = complete
    ? 0
    : goals[times.length][0] - deficit / (locations.length - times.length);
  const delta = previous ? sum - total(previous.slice(0, times.length)) : null;
  const heading = first
    ? "World tour winner!"
    : (["World tour gold!", "Silver secured!", "Bronze earned!"][award] ??
      "You went the distance!");
  return (
    <div className={s.scrim}>
      {celebrate && !board && <VictoryShow />}
      <section
        role="dialog"
        aria-modal="true"
        aria-label={complete ? "Championship complete" : "Next stage"}
        data-tour-card
        data-rally-menu
        className={s.card}
      >
        <TourHero place={place.name}>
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
                ? first
                  ? (medals[award] ?? "World tour") + " · First place"
                  : personalBest
                    ? "New tour personal best!"
                    : award < 0
                      ? "Seven stages down. Chase bronze next time."
                      : "Best stage · " + locations[strongest].name
                : place.area + " · " + trackName(stage)}
            </span>
          </div>
        </TourHero>
        <div className={s.body}>
          <div className={s.title}>
            <b>
              {board
                ? "Tour standings"
                : complete
                  ? "Tour results"
                  : weatherNames[stage.weather] +
                    " · " +
                    timeNames[timeOfDay(stage)]}
            </b>
            {complete && !board && diagnostics && (
              <button className={s.copyReport} onClick={async () => {
                const text = diagnostics.tourReport() || diagnostics.report();
                if (!text) return setCopy("No data");
                try {
                  await navigator.clipboard.writeText(text);
                  setCopy("Copied ✓");
                } catch {
                  setManual(text);
                  setCopy("Select below");
                }
              }} aria-live="polite">{copy}</button>
            )}
            <strong>{formatTime(sum)}</strong>
          </div>
          {manual && !board && (
            <textarea readOnly aria-label="Championship report" value={manual}
              onFocus={e => e.currentTarget.select()} />
          )}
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
              {complete && retryStage && keptTime !== undefined && (
                <span>
                  {place.name} · Kept {formatTime(keptTime)}
                </span>
              )}
              {comparison && (!sync || sync === "saved") && (
                <span className={s.estimate}>
                  <b className={s.rank} data-climb={comparison.change > 0}>
                    {complete ? "" : "Est. "}#{comparison.now.rank}
                    {comparison.change !== 0 &&
                      (comparison.change > 0 ? " ↑" : " ↓") +
                        Math.abs(comparison.change)}{" "}
                  </b>{" "}
                  ·{" "}
                  {comparison.now.next != null && comparison.now.rank > 1
                    ? `${(sum - comparison.now.next).toFixed(2)}s to #${comparison.now.rank - 1}`
                    : comparison.now.rank === 1
                      ? "Leading"
                      : `${gap(sum - comparison.now.leader!)} vs leader`}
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
            <TourLegs times={times} />
          )}
          <div className={s.actions}>
            {complete && !board && (
              <button onClick={launch}>
                <HudIcon name="list" />
                {place.name} stage details
              </button>
            )}
            {complete && !board && retryStage && (
              <button onClick={retryStage}>
                <HudIcon name="recover" /> Retry stage
              </button>
            )}
            <button data-menu-back={!board || undefined} onClick={exit}>
              <HudIcon name="left" />
              Main menu
            </button>
            {complete ? (
              <button
                data-menu-default
                data-menu-back={board || undefined}
                onClick={() => { setCelebrate(false); setBoard(!board); }}
              >
                <HudIcon name={board ? "left" : "list"} />
                {board ? "Back to tour" : "Standings"}
              </button>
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
          </div>
        </div>
      </section>
    </div>
  );
}
