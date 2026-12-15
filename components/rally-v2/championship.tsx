import Image from "next/image";
import { useState, useMemo } from "react";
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
  status: "loading" | "ready" | "failed";
};
type Props = {
  times: number[];
  status?: Briefing["status"];
  exit: () => void;
  launch: () => void;
  saving?: boolean;
};
export function Championship({ times, status, exit, launch, saving }: Props) {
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
  const golds = times.filter(
    (t, i) => Math.round(t * 100) <= Math.round(goals[i][0] * 100),
  ).length;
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
                ? award < 0
                  ? "Seven stages down. Chase bronze next time."
                  : "Seven stages · " +
                    golds +
                    (golds === 1 ? " gold" : " golds")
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
