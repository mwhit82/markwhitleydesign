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
import { SetupArt } from "./route-editor";
import g from "./garage.module.css";

type GarageProps = {
  selected: number;
  selection: StageSelection;
  placeLabel: string;
  driver: string;
  preparing: boolean;
  loadingCar: boolean;
  openModes: (button: HTMLButtonElement) => void;
  openCars: (button: HTMLButtonElement) => void;
  setDriver: (value: string) => void;
  saveDriver: (value: string) => void;
  openSetup: (button: HTMLButtonElement) => void;
  start: () => void;
};

export function GarageMenu({
  selected,
  selection,
  placeLabel,
  driver,
  preparing,
  loadingCar,
  openModes,
  openCars,
  setDriver,
  saveDriver,
  openSetup,
  start,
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
        <section className={g.picks}>
          <button
            className={g.car}
            aria-label={`Choose car, ${car.name}`}
            onClick={(e) => openCars(e.currentTarget)}
          >
            <span>Change car</span>
            <img src={`/rally-v2/cars/garage-${selected}.webp`} alt="" />
            <HudIcon name="next" />
          </button>
          <button
            className={g.track}
            onClick={(e) => openSetup(e.currentTarget)}
          >
            <SetupArt kind="track" selection={selection} />
            <span>{placeLabel}</span>
            <strong>{yard ? "Free play" : trackName(selection)}</strong>
            <small>
              {weatherNames[selection.weather]} ·{" "}
              {timeNames[timeOfDay(selection)]}
              {selection.reverse && " · Reverse"}
            </small>
            <HudIcon name="next" />
          </button>
          <button
            className={g.modes}
            aria-haspopup="dialog"
            onClick={(e) => openModes(e.currentTarget)}
          >
            <img
              src="/rally-v2/trophies/gold-still.webp"
              alt=""
              width="44"
              height="44"
            />
            <div>
              <strong>Race modes</strong>
              <small>Single race · Daily challenge · Championship</small>
            </div>
            <HudIcon name="next" />
          </button>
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
        </section>
        <footer className={g.launch}>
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
                  : "Start race"}{" "}
            <span>
              <HudIcon name="next" />
            </span>
          </button>
        </footer>
      </div>
    </>
  );
}
