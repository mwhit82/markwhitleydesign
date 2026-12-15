/* eslint-disable @next/next/no-img-element -- Pre-rendered local car previews. */
import { useState } from "react";
import { cars } from "../rally-core/data";
import styles from "../rally-core/rally.module.css";
import g from "./garage.module.css";

const lineup = cars.slice(0, 8);
const specs = [
  ["power", "Power"],
  ["grip", "Grip"],
  ["steer", "Agility"],
] as const;
const ranges = specs.map(([key]) => {
  const values = lineup.map((car) => car[key]);
  return { min: Math.min(...values), max: Math.max(...values) };
});

export function CarPicker({
  selected,
  choose,
  close,
}: {
  selected: number;
  choose: (index: number) => void;
  close: () => void;
}) {
  const [index, show] = useState(selected);
  const car = lineup[index];
  return (
    <div className={styles.optionScrim}>
      <section
        role="dialog"
        aria-label="Choose car"
        aria-modal="true"
        data-rally-menu="true"
        className={styles.optionPanel + " " + g.picker}
      >
        <header>
          <h2>Choose car</h2>
          <button
            data-menu-back
            aria-label="Close car selection"
            onClick={close}
          >
            ×
          </button>
        </header>
        <div className={g.showroom}>
          <div className={g.hero} aria-live="polite">
            <img src={`/rally-v2/cars/garage-${index}.webp`} alt="" />
            <strong>{car.name}</strong>
            <span>
              {car.year} · {car.trait}
            </span>
            <div className={g.stats}>
              {specs.map(([key, label], i) => {
                const { min, max } = ranges[i];
                return (
                  <label key={key}>
                    {label}
                    <meter
                      min={min - (max - min) * 0.65}
                      max={max}
                      value={car[key]}
                    />
                  </label>
                );
              })}
            </div>
          </div>
          <div className={g.grid}>
            {lineup.map((item, i) => (
              <button
                key={item.name}
                aria-label={item.name}
                aria-pressed={index === i}
                onClick={() => show(i)}
              >
                <img src={`/rally-v2/cars/garage-${i}.webp`} alt="" />
                {item.name.split(" ")[item.name.startsWith("Ford ") ? 1 : 0]}
              </button>
            ))}
          </div>
        </div>
        <button
          data-menu-default
          className={g.confirm}
          onClick={() => choose(index)}
        >
          Select car
        </button>
      </section>
    </div>
  );
}
