import Image from "next/image";
import { useEffect, useState } from "react";
import { cars, formatTime } from "../rally-core/data";
import {
  boardKey,
  trackName,
  timeNames,
  weatherNames,
  timeOfDay,
  type StageSelection,
} from "../rally-core/stages";
import { cabinet, medals, daily, profile, total, targets } from "./competition";
import { locations, presets, destination } from "../rally-core/destinations";
import styles from "../rally-core/rally.module.css";
import s from "./events.module.css";

type Row = { name: string; rank: number; time: number; mine: boolean };

function EventBoard({ event,weekly=false }: {weekly?:boolean; event?: ReturnType<typeof daily> }) {
  const [board, setBoard] = useState<{
    entries: Row[];
    me: Row | null;
  } | null>();
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      edition: "v2",
      ...(event
        ? { daily: event.date, car: String(event.car) }
        : { championship: weekly?"weekly":"1" }),
    });
    for (const [key, value] of Object.entries(
      event?.selection ?? presets.Finland,
    ))
      query.set(key, String(value));
    fetch("/api/rally/leaderboard?" + query, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!controller.signal.aborted) setBoard(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setBoard(null);
      });
    return () => controller.abort();
  }, [event,weekly]);
  if (!board)
    return (
      <p role="status">
        {board === null ? "Standings unavailable" : "Loading times…"}
      </p>
    );
  const rows = board.entries.slice(0, 3);
  if (board.me && board.me.rank > 3) rows.push(board.me);
  return rows.length ? (
    <ol>
      {rows.map((row) => (
        <li key={row.rank} data-current={row.mine}>
          <span>
            #{row.rank} {row.name}
          </span>
          <b>{formatTime(row.time)}</b>
        </li>
      ))}
    </ol>
  ) : (
    <p>
      {event ? "Set today’s first clean time." : "No championship times yet."}
    </p>
  );
}
function Cabinet() {
  const [records] = useState(cabinet);
  return (
    <>
      <h3>Trophy cabinet</h3>
      <div className={s.cups}>
        {medals.map((metal, i) => (
          <div key={metal}>
            <Image
              unoptimized
              alt=""
              width="84"
              height="84"
              src={"/rally-v2/trophies/" + metal.toLowerCase() + "-still.webp"}
            />
            <b>
              {records.filter((r) => r.level === i).length}{" "}
              {metal.toLowerCase()}
            </b>
          </div>
        ))}
      </div>
      <p>
        {records.length
          ? "Fastest car for each route and set of conditions on this device."
          : "Finish a clean stage to add your first record."}
      </p>
      <ol className={s.records}>
        {records.map(({ name, selection, car, time, level }) => (
          <li key={boardKey(selection)}>
            <span>
              {name} · {trackName(selection)}
              <small>{cars[car].name}</small>
              <small>
                {weatherNames[selection.weather]} ·{" "}
                {timeNames[timeOfDay(selection)]} ·{" "}
                {selection.reverse ? "Reverse" : "Forward"}
              </small>
            </span>
            <b>
              {formatTime(time)}
              <small>{medals[level] ?? "Unplaced"}</small>
            </b>
          </li>
        ))}
      </ol>
    </>
  );
}
export function Events({
  car,
  close,
  launch,
  preview,
}: {
  car: number;
  close: () => void;
  launch: (selection: StageSelection, car: number, cup: boolean) => void;
  preview: (stage: string) => string | undefined;
}) {
  const [tab, setTab] = useState(0),
    [event, setEvent] = useState(() => daily()),
    [weekly,setWeekly]=useState(true),
    [p] = useState(profile);
  useEffect(() => {
    const timer = setInterval(() => {
      const next = daily();
      if (next.date !== event.date) setEvent(next);
    }, 10000);
    return () => clearInterval(timer);
  }, [event]);
  const stage = event.selection;
  const index = p.times.length % 7;
  const chosen = index ? p.car : car;
  const place = destination(stage)!;
  return (
    <div className={styles.optionScrim}>
      <div
        className={styles.optionPanel}
        role="dialog"
        aria-label="Events"
        aria-modal="true"
        data-rally-menu="true"
      >
        <header>
          <h2>Events</h2>
          <button aria-label="Close events" data-menu-back onClick={close}>
            ×
          </button>
        </header>
        <div className={s.events}>
          <nav aria-label="Event type">
            {["Daily", "Championship", "Records"].map((t, i) => (
              <button
                key={t}
                aria-pressed={tab === i}
                data-menu-default={i === 0 || undefined}
                onClick={() => setTab(i)}
              >
                {t}
              </button>
            ))}
          </nav>
          {tab === 0 ? (
            <>
              <section
                style={{
                  backgroundImage:
                    "linear-gradient(110deg,#07060de8,#07060d55),url(" +
                    (preview(stage.stage) || "/rally-v2/cover.webp") +
                    ")",
                }}
              >
                <b>
                  {place.name} / {place.area}
                </b>
                <h3>{trackName(stage)}</h3>
                <span>{cars[event.car].name}</span>
                <span>
                  {weatherNames[stage.weather]} · {timeNames[timeOfDay(stage)]}{" "}
                  · {stage.reverse ? "Reverse" : "Forward"}
                </span>
              </section>
              <div className={s.goals}>
                {targets(stage).map((t, i) => (
                  <span key={i}>
                    {medals[i]}
                    <b>{formatTime(t)}</b>
                  </span>
                ))}
              </div>
              <button
                data-launch
                className={styles.start}
                onClick={() => {
                  const now = daily();
                  if (now.date !== event.date) setEvent(now);
                  else launch(stage, event.car, false);
                }}
              >
                Race daily challenge
              </button>
              <p>Resets at midnight UK time</p>
              <EventBoard key={event.date} event={event} />
            </>
          ) : tab === 1 ? (
            <>
              <h3>World tour</h3>
              <b>
                {p.times.length === 7
                  ? "Tour complete"
                  : p.times.length + " of 7 stages complete"}
              </b>
              <progress
                max={7}
                value={p.times.length}
                aria-label="World tour progress"
              />
              <p>
                Seven clean stages in one car. Lowest total wins. Resume on this
                device within 30 days of each stage for a ranked time.
              </p>
              <b>{cars[chosen].name}</b>
              <ol>
                {locations.map((l, i) => (
                  <li key={l.name} data-current={i === p.times.length}>
                    <span>
                      {i + 1} {l.name}
                    </span>
                    <b>
                      {p.times[i]
                        ? formatTime(p.times[i])
                        : trackName(presets[l.name])}
                    </b>
                  </li>
                ))}
              </ol>
              <p>
                Total {formatTime(total(p.times))}
                {p.bestTotal > 0 && " · Best " + formatTime(p.bestTotal)}
              </p>
              <button
                data-launch
                className={styles.start}
                onClick={() =>
                  launch(presets[locations[index].name], chosen, true)
                }
              >
                {index
                  ? "Resume stage " + (index + 1)
                  : p.times.length
                    ? "New championship"
                    : "Start championship"}
              </button>
              <b>Championship standings</b>
              <div className={s.period}>
                <button aria-pressed={weekly} onClick={()=>setWeekly(true)}>This week</button>
                <button aria-pressed={!weekly} onClick={()=>setWeekly(false)}>All time</button>
              </div>
              {weekly&&<p>Start all seven stages in the same week to enter. Resets Monday at midnight UK time.</p>}
              <EventBoard key={String(weekly)} weekly={weekly}/>
            </>
          ) : (
            <>
              <Cabinet />
              <h3>Driver record</h3>
              <p>Clean stages on this device since the competition update</p>
              <ol>
                {Object.entries({
                  "Stages finished": p.stages,
                  "Gold wins": p.wins,
                  "Personal bests beaten": p.improvements,
                  Distance: (p.distance / 1000).toFixed(2) + " km",
                  "Time airborne": p.air.toFixed(1) + " s",
                  "Best championship": p.bestTotal
                    ? formatTime(p.bestTotal)
                    : "—",
                }).map(([key, value]) => (
                  <li key={key}>
                    <span>{key}</span>
                    <b>{value}</b>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
