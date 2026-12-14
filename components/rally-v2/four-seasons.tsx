"use client";
import Image from "next/image";
import { DrivePad } from "./drive-pad";
import { Instruments, Speedometer, PauseGlass } from "./instruments";
import { RallyGame } from "../rally/rally-game";
import { SeasonalPresentation } from "./presentation";
import styles from "./seasons.module.css";
import type { StageSelection } from "../rally/stages";

import { destination, locations, presets, sandbox } from "./destinations";
import { courseScale, stagePoints } from "../rally/stages";
import { useMemo } from "react";

const photos = {
  forest: "spring",
  desert: "summer",
  mountain: "autumn",
  alpine: "winter",
};
function SeasonSelect({
  selection,
  change,
}: {
  selection: StageSelection;
  change: (s: StageSelection) => void;
}) {
  const places = useMemo(
    () =>
      [
        ...locations.map((l) => ({
          name: l.name,
          color: l.color,
          stage: l.stage,
          selection: presets[l.name],
        })),
        {
          name: "Sandbox",
          color: "#c19aff",
          stage: "forest" as const,
          selection: selection.yard ? selection : sandbox(),
        },
      ].map((l) => {
        const s = courseScale(l.selection);
        return {
          ...l,
          line: stagePoints(l.selection)
            .filter((_, i) => i % 5 === 0)
            .map((p) => [p.x / s, p.z / s].join(","))
            .join(" "),
        };
      }),
    [selection],
  );
  return (
    <div className={styles.seasons} role="group" aria-label="Destinations">
      {places.map((l) => (
        <button
          type="button"
          key={l.name}
          aria-pressed={
            selection.yard
              ? l.name === "Sandbox"
              : destination(selection)?.name === l.name
          }
          onClick={() =>
            change(l.selection.yard ? sandbox() : { ...l.selection })
          }
          style={{
            backgroundImage: l.selection.yard
              ? "linear-gradient(135deg,#503b75,#120d1f)"
              : `linear-gradient(#09080d60,#050408e8),url(/rally-v2/${photos[l.stage]}.webp)`,
          }}
        >
          <svg viewBox="-80 -72 160 144" aria-hidden="true">
            <polyline
              points={l.line}
              stroke={l.color}
              strokeWidth="10"
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
          {l.name}
        </button>
      ))}
    </div>
  );
}
export function GarageLoader({
  compact,
  quote,
}: {
  compact: boolean;
  quote: string;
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
        <span>“{quote}”</span>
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
  Speedometer,
  PauseGlass,
  initial: presets.Finland,
  preview(stage: string) {
    const name = photos[stage as keyof typeof photos];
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
