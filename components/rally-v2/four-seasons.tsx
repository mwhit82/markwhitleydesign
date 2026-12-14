"use client";
import Image from "next/image";
import { DrivePad } from "./drive-pad";
import { Instruments, PauseGlass } from "./instruments";
import { RallyGame } from "../rally/rally-game";
import { SeasonalPresentation } from "./presentation";
import styles from "./seasons.module.css";
import type { StageSelection } from "../rally/stages";

export const presets: Record<string, StageSelection> = {
  Spring: {
    stage: "forest",
    track: 1,
    weather: "rain",
    timeOfDay: "sunrise",
    reverse: false,
  },
  Summer: {
    stage: "desert",
    track: 2,
    weather: "clear",
    timeOfDay: "midday",
    reverse: false,
  },
  Autumn: {
    stage: "mountain",
    track: 1,
    weather: "clear",
    timeOfDay: "sunset",
    reverse: false,
  },
  Winter: {
    stage: "alpine",
    track: 1,
    weather: "snow",
    timeOfDay: "midday",
    reverse: false,
  },
};

function SeasonSelect({
  selection,
  change,
}: {
  selection: StageSelection;
  change: (stage: StageSelection) => void;
}) {
  return (
    <div className={styles.seasons} role="group" aria-label="Seasonal stages">
      {Object.entries(presets).map(([label, preset]) => (
        <button
          key={label}
          type="button"
          aria-pressed={
            selection.stage === preset.stage &&
            (selection.track ?? 1) === preset.track &&
            selection.weather === preset.weather &&
            selection.timeOfDay === preset.timeOfDay &&
            !selection.reverse
          }
          style={{
            backgroundImage: `linear-gradient(transparent 15%, #040404eb),url(/rally-v2/${label.toLowerCase()}.webp)`,
          }}
          onClick={() => change({ ...preset })}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function GarageLoader({
  compact,
  name,
}: {
  compact: boolean;
  name: string;
}) {
  return (
    <div className={styles.garageLoader} data-compact={compact} role="status">
      <div>
        {!compact && (
          <Image
            src="/rally-v2/wordmark.svg"
            alt="Pocket Rally V2"
            width={391}
            height={110}
            priority
            unoptimized
          />
        )}
        <span>Loading {name}…</span>
        <i aria-hidden="true" />
      </div>
    </div>
  );
}

const edition = {
  presets,
  GarageLoader,
  Presentation: SeasonalPresentation,
  SeasonSelect,
  DrivePad,
  Instruments,
  PauseGlass,
  initial: presets.Spring,
  preview(stage: string) {
    const name = Object.keys(presets).find(
      (key) => presets[key].stage === stage,
    );
    return name ? `/rally-v2/${name.toLowerCase()}.webp` : undefined;
  },
};
export function FourSeasons() {
  return (
    <div className={styles.preview}>
      <RallyGame immersive edition={edition} />
    </div>
  );
}
