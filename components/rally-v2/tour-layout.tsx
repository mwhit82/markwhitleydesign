import type { ReactNode } from "react";
import Image from "next/image";
import { locations, presets } from "../rally-core/destinations";
import { trackName } from "../rally-core/stages";
import { formatTime } from "../rally-core/data";
import { HudIcon } from "../rally-core/ui";
import { medals, targets } from "./competition";
import s from "./championship.module.css";

export function TourHero({
  place,
  children,
}: {
  place: string;
  children: ReactNode;
}) {
  return (
    <div
      className={s.hero}
      style={{
        backgroundImage:
          "url(/rally-v2/loading/" + place.toLowerCase() + ".webp)",
      }}
    >
      {children}
    </div>
  );
}

export function TourLegs({ times }: { times: number[] }) {
  return (
    <ol className={s.legs} aria-label="World tour progress">
      {locations.map((l, i) => {
        const level =
          times[i] === undefined
            ? -1
            : targets(presets[l.name]).findIndex(
                (t) => Math.round(times[i] * 100) <= Math.round(t * 100),
              );
        return (
          <li
            key={l.name}
            aria-current={i === times.length ? "step" : undefined}
          >
            <i
              style={{
                backgroundImage:
                  "url(/rally-v2/loading/" + l.name.toLowerCase() + ".webp)",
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
  );
}
