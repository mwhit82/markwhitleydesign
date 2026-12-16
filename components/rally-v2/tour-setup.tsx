import { useState, useRef } from "react";
import { cars, formatTime } from "../rally-core/data";
import { locations, presets } from "../rally-core/destinations";
import {
  trackName,
  weatherNames,
  timeNames,
  timeOfDay,
} from "../rally-core/stages";
import { HudIcon } from "../rally-core/ui";
import { total } from "./competition";
import { EventBoard } from "./event-board";
import { TourHero, TourLegs } from "./tour-layout";
import s from "./championship.module.css";

type Setup = {
  times: number[];
  best: number;
  car: number;
  garageCar: number;
  launch: (index: number, car: number) => void;
  back: () => void;
  close: () => void;
};

export function TourSetup({ times, best, car, garageCar, launch, back, close }: Setup) {
  const [board, setBoard] = useState(false);
  const [weekly, setWeekly] = useState(true);
  const card = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const complete = times.length === locations.length;
  const [fresh, setFresh] = useState(false);
  const index = complete || fresh ? 0 : times.length;
  const selected = fresh ? garageCar : car;
  const progress = fresh ? [] : times;
  const place = locations[index];
  const stage = presets[place.name];
  const label = index
    ? "Resume stage " + (index + 1)
    : complete
      ? "New championship"
      : "Start tour";
  function flip() {
    toggle.current?.focus({ preventScroll: true });
    setBoard(!board);
    card.current?.scrollTo(0, 0);
  }
  return (
    <div className={s.scrim}>
      <section
        ref={card}
        className={s.card + " " + s.setup}
        aria-label="Championship"
        role="dialog"
        aria-modal="true"
        data-tour-card
        data-rally-menu
      >
        <TourHero place={place.name}>
          <nav className={s.nav} aria-label="Championship navigation">
            <button
              data-menu-back
              onClick={board ? flip : fresh ? () => setFresh(false) : back}
              aria-label={board || fresh ? "Back to championship" : "Back to race modes"}
            >
              <HudIcon name="left" />
            </button>
            <button onClick={close} aria-label="Close race modes">
              ×
            </button>
          </nav>
          <div>
            <strong>
              World tour ·{" "}
              {complete
                ? "Tour complete"
                : "Stage " + (index + 1) + " / " + locations.length}
            </strong>
            <h2>{place.name}</h2>
            <span>
              {complete
                ? "Next tour starts here"
                : place.area + " · " + trackName(stage)}
            </span>
          </div>
        </TourHero>
        <div className={s.deck}>
          <div className={s.faces} data-board={board}>
            <div className={s.front} inert={board} aria-hidden={board}>
              <div className={s.title}>
                <b>{cars[selected].name}</b>
                {progress.length > 0 && (
                  <strong>{formatTime(total(progress))}</strong>
                )}
              </div>
              <div className={s.pace}>
                <strong>
                  {weatherNames[stage.weather]} · {timeNames[timeOfDay(stage)]}
                </strong>
                <span>
                  {best > 0
                    ? "Best · " + formatTime(best)
                    : "One car · Lowest total wins"}
                </span>
              </div>
              <TourLegs times={progress} />
            </div>
            <div className={s.reverse} inert={!board} aria-hidden={!board}>
              <div className={s.title}>
                <strong>Championship standings</strong>
              </div>
              <div className={s.period}>
                <button aria-pressed={weekly} onClick={() => setWeekly(true)}>
                  This week
                </button>
                <button aria-pressed={!weekly} onClick={() => setWeekly(false)}>
                  All time
                </button>
              </div>
              <div
                className={s.board}
                data-time-list
                tabIndex={0}
                aria-label="Championship best times"
              >
                {board && (
                  <EventBoard expanded key={String(weekly)} weekly={weekly} />
                )}
              </div>
              <small>
                {weekly
                  ? "Start all seven stages in one week. Resets Monday at midnight UK time."
                  : "Seven stages in one car. Each rejoin adds 1.5s. Resume on this device within 30 days of each stage to rank."}
              </small>
            </div>
          </div>
          {fresh && (
            <div className={s.pace} role="status">
              Finishing Finland replaces your current tour. Your best times stay saved.
            </div>
          )}
          <div className={s.actions}>
            {index > 0 && !board && (
              <button onClick={() => {
                setFresh(true);
                toggle.current?.focus({ preventScroll: true });
              }}>
                <HudIcon name="recover" /> New championship
              </button>
            )}
            <button ref={toggle} aria-pressed={fresh ? undefined : board}
              onClick={fresh ? () => setFresh(false) : flip}>
              <HudIcon name={board || fresh ? "left" : "list"} />
              {fresh ? "Cancel" : board ? "Your stages" : "Standings"}
            </button>
            <button data-menu-default data-launch autoFocus onClick={() => launch(index, selected)}>
              {label}
              <HudIcon name="right" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
