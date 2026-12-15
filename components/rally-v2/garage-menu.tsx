/* eslint-disable @next/next/no-img-element -- Locally captured, pre-sized WebP previews need no image service. */
import { cars } from "../rally-core/data";
import {
  trackName,
  timeNames,
  timeOfDay,
  weatherNames,
  type StageSelection,
} from "../rally-core/stages";
import { HudIcon } from "../rally-core/ui";
import styles from "../rally-core/rally.module.css";
import { SeasonSelect } from "./garage";

type GarageProps = {
  selected: number;
  selection: StageSelection;
  placeLabel: string;
  driver: string;
  preparing: boolean;
  loadingCar: boolean;
  choose: (index: number) => void;
  setDriver: (value: string) => void;
  saveDriver: (value: string) => void;
  openSetup: (button: HTMLButtonElement) => void;
  start: () => void;
  changeStage: (stage: StageSelection) => void;
};

export function GarageMenu({
  selected,
  selection,
  placeLabel,
  driver,
  preparing,
  loadingCar,
  choose,
  setDriver,
  saveDriver,
  openSetup,
  start,
  changeStage,
}: GarageProps) {
  const car = cars[selected],
    yard = selection.yard;
  return (
    <>
      <div className={styles.garageCopy} data-edition={"seasons"}>
        <img src={"/rally-v2/wordmark.svg"} alt={"Pocket Rally V2"} />
      </div>
      <div
        className={styles.garage}
        data-season-garage={"true"}
        data-rally-menu="true"
      >
        <div className={styles.garageScroll}>
          <div className={styles.carSelect}>
            <button
              aria-label="Previous car"
              onClick={() => choose(selected - 1)}
            >
              <HudIcon name="left" />
            </button>
            <div>
              <span className={styles.eyebrow}>
                {`${car.year} / ${String(selected + 1).padStart(2, "0")} ${"of"} 08`}
              </span>
              <h3>{car.name}</h3>
              <p>{car.trait}</p>
            </div>
            <button aria-label="Next car" onClick={() => choose(selected + 1)}>
              <HudIcon name="right" />
            </button>
          </div>
          {
            <label data-driver-name="">
              <span>Driver name</span>
              <input
                value={driver}
                maxLength={20}
                autoComplete="nickname"
                aria-label="Leaderboard name"
                title="Leaderboard name · Eligible times post automatically"
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onChange={(e) => setDriver(e.target.value)}
                onBlur={(e) => saveDriver(e.target.value.trim())}
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M4 16L16 4Q18 2 20 4T20 8L8 20L3 21Z M14 6L18 10" />
              </svg>
            </label>
          }
          <button
            className={styles.raceSetup}
            onClick={(e) => openSetup(e.currentTarget)}
          >
            <HudIcon name="settings" />
            <span>
              <strong>{yard ? "Sandbox setup" : "Race setup"}</strong>
              <small>
                {placeLabel + " · "}
                {trackName(selection)} · {weatherNames[selection.weather]} ·{" "}
                {timeNames[timeOfDay(selection)]}
              </small>
            </span>
            <HudIcon name="next" />
          </button>
        </div>
        <div className={styles.garageActions}>
          <button
            className={styles.start}
            data-menu-default="true"
            data-start-cue="true"
            disabled={preparing || loadingCar}
            onClick={start}
          >
            {loadingCar
              ? "Loading…"
              : preparing
                ? "Preparing…"
                : yard
                  ? "Free play"
                  : "Start stage"}{" "}
            <span>
              <HudIcon name="next" />
            </span>
          </button>
          <SeasonSelect selection={selection} change={changeStage} />
        </div>
      </div>
    </>
  );
}
