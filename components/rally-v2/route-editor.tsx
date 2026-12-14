"use client";
import { useMemo, useState, useRef, type PointerEvent } from "react";
import { stageCurve, stagePoints, type StageSelection } from "../rally/stages";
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
  const history = useRef<Point[][]>([]);
  const gesture = useRef<{
    id: number;
    index: number;
    before: Point[];
    origin: Point;
    insert: boolean;
    moved: boolean;
  } | null>(null);
  const remember = () => {
    history.current.push(path);
    if (history.current.length > 50) history.current.shift();
  };
  const coordinate = (e: PointerEvent<HTMLButtonElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(
        -144,
        Math.min(144, Math.round(((e.clientX - r.left) / r.width) * 320 - 160)),
      ),
      Math.max(
        -130,
        Math.min(130, Math.round(((e.clientY - r.top) / r.height) * 300 - 150)),
      ),
    ];
  };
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
    remember();
    setPath([...path, point]);
  };
  return (
    <div className={styles.editor}>
      <p aria-live="polite">
        {message ||
          "Tap to add a point. Drag a dot or pull the yellow road to bend it. Keyboard: arrows and Enter."}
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
        onPointerDown={(e) => {
          if (gesture.current || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const origin = coordinate(e);
          let index = -1,
            best = 14;
          path.forEach(([x, y], i) => {
            const d = Math.hypot(x - origin[0], y - origin[1]);
            if (d < best) {
              best = d;
              index = i;
            }
          });
          let insert = false;
          if (index < 0 && path.length >= 2 && path.length < 40) {
            const curve = stageCurve({
              ...selection,
              reverse: false,
              yard: { path, features },
            });
            // Uniform parameter steps keep every sampled bend tied to its two handles.
            const steps = 32;
            curve.getPoints((path.length - 1) * steps).forEach((p, i) => {
              const segment = Math.max(1, Math.ceil(i / steps));
              const d = Math.hypot(p.x - origin[0], p.z - origin[1]);
              if (d < best) {
                best = d;
                index = segment;
                insert = true;
              }
            });
          }
          gesture.current = {
            id: e.pointerId,
            index,
            before: path,
            origin,
            insert,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!g || g.id !== e.pointerId || g.index < 0) return;
          const point = coordinate(e);
          if (
            !g.moved &&
            Math.hypot(point[0] - g.origin[0], point[1] - g.origin[1]) < 4
          )
            return;
          const next = g.before.slice();
          next.splice(g.index, g.insert ? 0 : 1, point);
          if (
            [next[g.index - 1], next[g.index + 1]].some(
              (p) => p && Math.hypot(point[0] - p[0], point[1] - p[1]) < 12,
            )
          )
            return;
          g.moved = true;
          setCursor(point);
          setMessage("");
          setPath(next);
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          if (!g || g.id !== e.pointerId) return;
          gesture.current = null;
          if (g.moved) {
            history.current.push(g.before);
            if (history.current.length > 50) history.current.shift();
          } else if (g.index < 0 || g.insert) place(g.origin);
          else setCursor(g.before[g.index]);
        }}
        onLostPointerCapture={(e) => {
          if (gesture.current?.id === e.pointerId) {
            setPath(gesture.current.before);
            gesture.current = null;
          }
        }}
        onClick={(e) => {
          if (!e.detail) place(cursor);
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
              r={i ? 5 : 7}
              stroke="#15151a"
              strokeWidth="2"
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
          disabled={!path.length && !history.current.length}
          onClick={() => {
            setMessage("");
            setPath(history.current.pop() ?? path.slice(0, -1));
          }}
        >
          Undo
        </button>
        <button
          onClick={() => {
            setMessage("");
            remember();
            setPath([]);
          }}
        >
          Clear
        </button>
        <button
          onClick={() => {
            setMessage("");
            remember();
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

// Use the playable spline for the miniature, including mirrored regional routes.
export function SetupArt({
  kind,
  selection,
}: {
  kind: string;
  selection: StageSelection;
}) {
  const line = useMemo(
    () =>
      kind === "track" || kind === "editor"
        ? stagePoints(selection)
            .filter((_, i) => i % 5 === 0)
            .map((p) => [p.x, p.z].join(","))
            .join(" ")
        : "",
    [kind, selection],
  );
  const biome = (
    {
      forest: "spring",
      mountain: "autumn",
      desert: "summer",
      alpine: "winter",
    } as Record<string, string>
  )[selection.stage];
  const sky =
    kind === "weather"
      ? selection.weather
      : kind === "time"
        ? selection.timeOfDay
        : undefined;
  const image = sky
    ? "/rally-v2/conditions/" + sky + ".webp"
    : kind === "ghost"
      ? "/rally-v2/cover.webp"
      : "/rally-v2/" + biome + ".webp";
  return (
    <i
      aria-hidden="true"
      data-art={kind}
      data-sky={sky}
      style={{ backgroundImage: "url(" + image + ")" }}
    >
      {line && (
        <svg
          viewBox={
            selection.yard
              ? "-164 -154 328 308"
              : selection.tour
                ? "-114 -108 228 216"
                : "-80 -76 160 152"
          }
        >
          <polyline
            points={line}
            stroke="currentColor"
            strokeWidth={selection.yard ? 15 : selection.tour ? 11 : 8}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {kind === "direction" && (
        <svg
          viewBox="0 0 80 64"
          style={{ transform: selection.reverse ? "scaleX(-1)" : undefined }}
        >
          <path
            d="M7 26h29M7 39h23M37 9l22 23-22 23M53 9l22 23-22 23"
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
          />
        </svg>
      )}
    </i>
  );
}
