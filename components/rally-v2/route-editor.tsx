"use client";
import { useMemo, useState } from "react";
import { stagePoints, type StageSelection } from "../rally/stages";
import { yardPath } from "./destinations";
import styles from "./seasons.module.css";

type Point = [number, number];
export function RouteEditor({
  selection,
  save,
}: {
  selection: StageSelection;
  save: (s: StageSelection) => void;
}) {
  const [path, setPath] = useState<Point[]>(selection.yard!.path);
  const [cursor, setCursor] = useState<Point>([0, 0]);
  const [message, setMessage] = useState("");
  const [features, setFeatures] = useState(selection.yard!.features);
  const line = useMemo(
    () =>
      path.length < 2
        ? ""
        : stagePoints({ ...selection, yard: { path, features } })
            .map((p) => [p.x, p.z].join(","))
            .join(" "),
    [path, selection, features],
  );
  const place = ([x, z]: Point) => {
    const point: Point = [
      Math.round(Math.max(-144, Math.min(144, x))),
      Math.round(Math.max(-130, Math.min(130, z))),
    ];
    setCursor(point);
    const last = path.at(-1);
    if (last && Math.hypot(last[0] - point[0], last[1] - point[1]) < 12) {
      setMessage("Leave more space between points.");
      return;
    }
    if (path.length >= 40) {
      setMessage("40 points maximum. Undo to change the last one.");
      return;
    }
    setMessage("");
    setPath([...path, point]);
  };
  return (
    <div className={styles.editor}>
      <p aria-live="polite">
        {message ||
          "Clear to start fresh. Tap the map to lay road, or move with arrows and press Enter."}
      </p>
      <button
        type="button"
        data-route-map=""
        aria-label="Plot route point"
        data-menu-default
        onKeyDown={(e) => {
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          e.stopPropagation();
          setCursor(([x, y]) => [
            Math.max(
              -144,
              Math.min(
                144,
                x +
                  (e.key === "ArrowRight"
                    ? 12
                    : e.key === "ArrowLeft"
                      ? -12
                      : 0),
              ),
            ),
            Math.max(
              -130,
              Math.min(
                130,
                y +
                  (e.key === "ArrowDown" ? 12 : e.key === "ArrowUp" ? -12 : 0),
              ),
            ),
          ]);
        }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          place(
            e.detail
              ? [
                  ((e.clientX - r.left) / r.width) * 320 - 160,
                  ((e.clientY - r.top) / r.height) * 300 - 150,
                ]
              : cursor,
          );
        }}
      >
        <svg viewBox="-160 -150 320 300" aria-hidden="true">
          <polyline
            points={line}
            stroke="#ffdf00"
            strokeWidth="4"
            fill="none"
            strokeLinejoin="round"
          />
          {path.map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i ? 3 : 6}
              fill={i ? "white" : "#bc84ff"}
            />
          ))}
          <path
            d="M-9 0H9M0 -9V9"
            transform={`translate(${cursor.join(" ")})`}
            stroke="white"
            strokeWidth="2"
          />
        </svg>
      </button>
      <div>
        <button
          disabled={!path.length}
          onClick={() => {
            setMessage("");
            setPath(path.slice(0, -1));
          }}
        >
          Undo
        </button>
        <button
          onClick={() => {
            setMessage("");
            setPath([]);
          }}
        >
          Clear
        </button>
        <button
          onClick={() => {
            setMessage("");
            setPath(yardPath);
          }}
        >
          Preset
        </button>
      </div>
      <p>Scenery & jumps</p>
      <div>
        {["Bare", "Light", "Mixed", "Full"].map((v, i) => (
          <button
            key={v}
            aria-pressed={i === features}
            onClick={() => setFeatures(i)}
          >
            {v}
          </button>
        ))}
      </div>
      <button
        disabled={path.length < 3}
        onClick={() => {
          const yard = { path, features };
          try {
            localStorage.setItem("rally2:yard", JSON.stringify(yard));
          } catch {}
          save({ ...selection, yard });
        }}
      >
        {path.length < 3
          ? "Place at least 3 points"
          : "Use layout · " + path.length + " points"}
      </button>
    </div>
  );
}
