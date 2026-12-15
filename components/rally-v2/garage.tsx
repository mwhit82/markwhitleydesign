"use client";
import { sandbox, quotes } from "./setup";
import Image from "next/image";

import styles from "./seasons.module.css";
import type { StageSelection } from "../rally-core/stages";

import { destination, locations, presets } from "../rally-core/destinations";
import { courseScale, stagePoints } from "../rally-core/stages";
import { useMemo, useState, useEffect } from "react";

const photos = {
  forest: "spring",
  desert: "summer",
  mountain: "autumn",
  alpine: "winter",
};
export function SeasonSelect({
  selection,
  change,
}: {
  selection: StageSelection;
  change: (s: StageSelection) => void;
}) {
  const practice = selection.yard ? selection : undefined;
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
          selection: practice ?? sandbox(),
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
    [practice],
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
          onClick={(event) => {
            if (event.currentTarget.getAttribute("aria-pressed") !== "true")
              change({ ...l.selection });
          }}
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
  selection,
  seed,
}: {
  compact: boolean;
  selection: StageSelection;
  seed: number;
}) {
  const [first] = useState(seed);
  const [offset, setOffset] = useState(0);
  const place = destination(selection)?.name ?? "Finland";
  const shot = `/rally-v2/loading/${place.toLowerCase()}`;
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!motion.matches && !document.hidden) setOffset((i) => i + 1);
    }, 4200);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div
      className={styles.garageLoader}
      data-compact={compact}
      role="status"
      aria-label="Loading stage"
    >
      <div>
        <picture>
          {!compact && (
            <source
              media="(max-aspect-ratio: 4/5)"
              srcSet={shot + "-portrait.webp"}
            />
          )}
          <Image
            className={styles.loadScene}
            src={shot + ".webp"}
            alt=""
            fill
            unoptimized
            loading="eager"
            fetchPriority="high"
          />
        </picture>
        {!compact && (
          <Image
            className={styles.loadLogo}
            src="/rally-v2/wordmark.svg"
            alt="Pocket Rally V2"
            width={391}
            height={110}
            priority
            unoptimized
          />
        )}
        <div className={styles.loadLines} aria-hidden="true">
          {[0, 1].map((slot) => {
            const active = offset % 2 === slot;
            const line = active ? offset : Math.max(0, offset - 1);
            return (
              <q key={slot} data-active={active}>
                {quotes[(first + line) % quotes.length]}
              </q>
            );
          })}
        </div>
        <i aria-hidden="true" />
      </div>
    </div>
  );
}

export function preview(stage: string) {
  const name = photos[stage as keyof typeof photos];
  return name ? `/rally-v2/${name}.webp` : undefined;
}
