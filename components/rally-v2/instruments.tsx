import { firstSplit } from "./sector-layout";
import { formatTime } from "../rally-core/data";
import type { CheckpointNotice } from "../rally-core/checkpoints";
import type { RaceStats } from "./hud-store";
import { HudIcon } from "../rally-core/ui";
import styles from "./seasons.module.css";

type Props = {
  freePlay?: boolean;
  stats: RaceStats;
  best: number;
  practice: boolean;
  checkpoint?: CheckpointNotice;
  notice: string;
  recover: () => void;
};

const dial = "M 23 103 A 61 61 0 1 1 127 103";
const rpmFormat = new Intl.NumberFormat("en-GB");

export function Instruments({
  freePlay,
  stats,
  best,
  practice,
  checkpoint,
  notice,
  recover,
}: Props) {
  const missed = checkpoint?.outcome === "missed";
  const delta = checkpoint?.delta;
  const gate = checkpoint?.checkpoints
    .map((n) => String(n).padStart(2, "0"))
    .join("–");
  const gold = stats.goldDelta;
  const recovery = notice.startsWith("RECOVER ");
  return (
    <>
      {freePlay ? (
        <button type="button" className={styles.freeReset} onClick={recover}>
          <HudIcon name="recover" /> Reset car
        </button>
      ) : (
        <div className={styles.timing}>
          <div className={styles.chrono}>
            <div className={styles.clockLabel}>
              Stage time {practice && <b>Practice</b>}
            </div>
            <strong>{formatTime(stats.time)}</strong>
            <div
              className={styles.routeBar}
              role="progressbar"
              aria-label="Stage progress"
              aria-valuenow={Math.round(stats.progress * 100)}
            >
              <div style={{ transform: `scaleX(${stats.progress})` }} />
            </div>
          </div>
          <div className={styles.split}>
            {missed ? (
              <b role="alert">Missed checkpoint {gate}</b>
            ) : notice ? (
              <span aria-label={notice}>
                {recovery ? notice.split(" · ")[1] : notice}
              </span>
            ) : (
              <>
                {gold !== undefined && (
                  <span className={styles.goldSplit}>
                    Gold
                    <strong data-ahead={gold <= 0}>
                      {gold > 0 ? "+" : ""}
                      {gold.toFixed(2)}s
                    </strong>
                  </span>
                )}
                {(stats.delta != null || gold === undefined || !!best) && (
                  <span>
                    {stats.delta == null ? "Best" : "vs best"}{" "}
                    <strong
                      style={
                        stats.delta == null
                          ? undefined
                          : { color: stats.delta <= 0 ? "#8fffc5" : "#ffcf81" }
                      }
                    >
                      {stats.delta != null
                        ? (stats.delta > 0 ? "+" : "") +
                          stats.delta.toFixed(2) +
                          "s"
                        : best
                          ? formatTime(best)
                          : "—"}
                    </strong>
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      )}
      {!freePlay &&
        checkpoint?.sectorTime !== undefined &&
        !missed &&
        !notice && (
          <aside
            className={styles.splitPopup}
            key={checkpoint.id}
            role="status"
            data-sector="true"
          >
            <b>Sector {checkpoint.checkpoints[0] === firstSplit ? 1 : 2}</b>
            <strong>{formatTime(checkpoint.sectorTime)}</strong>
            {delta !== undefined && (
              <small className={delta <= 0 ? styles.gain : styles.loss}>
                {delta > 0 ? "+" : ""}
                {delta.toFixed(2)}s vs {stats.splitSource ?? "best"}
              </small>
            )}
          </aside>
        )}
      <Speedometer stats={stats} recover={recover} />
    </>
  );
}
// The arrow tip follows the tangent at the exit of each corner.
const arrows = [
  "M20 59V27a17 17 0 0 1 34 0v11 M44 28l10 10 10-10",
  "M19 59V32Q19 12 37 17L59 25 M52 12l7 13-14 6",
  "M19 59V36Q19 21 34 21H59 M48 10l11 11-11 11",
  "M21 59V42Q21 28 35 23L56 15 M42 9l14 6-6 14",
  "M24 59V46Q24 34 34 25L49 11 M34 11h15v15",
  "M27 59Q27 33 43 10 M29 14l14-4 4 14",
];
function TurnPanel({
  turn,
  recover,
}: {
  recover?: () => void;
  turn: NonNullable<RaceStats["turn"]>;
}) {
  const { side, grade, metres } = turn;
  if (turn.returnAngle !== undefined)
    return (
      <button
        type="button"
        className={styles.turnPanel}
        data-rejoin
        onClick={recover}
        title="Rejoin at last checkpoint · +1.5s"
        aria-label={`Rejoin stage, +1.5 seconds. Road ${metres} metres away`}
      >
        <svg viewBox="0 0 100 100">
          <path
            d="M50 45V8M34 24L50 8L66 24"
            transform={`rotate(${turn.returnAngle} 50 27)`}
            stroke="url(#rally-turn)"
            strokeWidth="9"
            strokeLinejoin="round"
            strokeLinecap="round"
            style={{ filter: "drop-shadow(0 1px 2px #000)" }}
          />
          <text
            x="50"
            y="67"
            fontSize="20"
            fontWeight="900"
            textAnchor="middle"
            fill="white"
          >
            Rejoin
          </text>
          <text
            x="50"
            y="89"
            fontSize="19"
            fontWeight="800"
            textAnchor="middle"
            fill="var(--accent)"
          >
            +1.5s
          </text>
        </svg>
      </button>
    );
  const label = grade ? side + " " + grade : "hairpin " + side;
  return (
    <div
      className={styles.turnPanel}
      data-turn={label}
      data-brake={turn.urgent}
      role="img"
      aria-label={`${label} in ${metres} metres${turn.urgent ? ", brake" : ""}${turn.after ? ", then " + turn.after.side + " " + (turn.after.grade || "hairpin") : ""}`}
    >
      {turn.after && (
        <div className={styles.afterTurn}>
          <span>Then</span>
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <path
              d={arrows[turn.after.grade]}
              transform={
                turn.after.side === "left"
                  ? "translate(88 6) scale(-1 1)"
                  : "translate(12 6)"
              }
              stroke="url(#rally-turn)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x="50"
              y="95"
              textAnchor="middle"
              fontSize="31"
              fontWeight="900"
              fill="white"
            >
              {turn.after.grade || "H"}
            </text>
          </svg>
        </div>
      )}
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <g
          fill="none"
          transform={
            side === "right"
              ? "translate(13 10)"
              : "translate(87 10) scale(-1 1)"
          }
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={arrows[grade]} stroke="#090a14a6" strokeWidth="10" />
          <path
            d={arrows[grade]}
            stroke={turn.urgent ? "#ff9b42" : "url(#rally-turn)"}
            strokeWidth="6"
          />
        </g>
        <text
          x={side === "right" ? 65 : 35}
          y="70"
          textAnchor="middle"
          fill="white"
          fontSize={grade ? 26 : 21}
          fontStyle="italic"
          fontWeight="950"
        >
          {grade || "H"}
        </text>
        <text
          x="50"
          y="92"
          textAnchor="middle"
          fill="white"
          fontSize="20"
          fontWeight="800"
        >
          {metres} m
        </text>
      </svg>
    </div>
  );
}

export function Speedometer({
  stats,
  recover,
  replay = false,
}: {
  stats: RaceStats;
  recover?: () => void;
  replay?: boolean;
}) {
  return (
    <div className={styles.dial} data-replay-dial={replay || undefined}>
      {!replay && stats.turn && (
        <TurnPanel turn={stats.turn} recover={recover} />
      )}
      <svg
        viewBox="0 0 150 130"
        role="meter"
        aria-label="Engine revs"
        aria-valuemin={0}
        aria-valuemax={7400}
        aria-valuenow={stats.rpm}
      >
        <defs>
          <linearGradient id="rally-revs" x1="0" y1="1" x2="0.25" y2="0">
            <stop stopColor="#ad50ff" />
            <stop offset=".26" stopColor="#fa82ca" />
            <stop offset=".48" stopColor="var(--accent)" />
          </linearGradient>
          <linearGradient id="rally-redline" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="65" y2="104">
            <stop stopColor="#ff9844" />
            <stop offset=".48" stopColor="#ff493f" />
            <stop offset="1" stopColor="#ff174c" />
          </linearGradient>
          <linearGradient id="rally-turn" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="19" y2="59">
            <stop stopColor="var(--accent)" />
            <stop offset=".48" stopColor="#ffbc48" />
            <stop offset=".76" stopColor="#ff83cb" />
            <stop offset="1" stopColor="#ad50ff" />
          </linearGradient>
        </defs>
        <path d={dial} pathLength="100" stroke="#ffffff55" strokeWidth="4" />
        <path
          d={dial}
          pathLength="100"
          stroke="#ffffff"
          strokeWidth="8"
          strokeDasharray=".48 4.52"
          transform="translate(6 6) scale(.92)"
        />
        <path
          d={dial}
          pathLength="100"
          stroke="url(#rally-redline)"
          strokeWidth="4"
          opacity=".55"
          strokeDasharray="0 89 11 0"
        />
        <path
          d={dial}
          pathLength="100"
          stroke="url(#rally-revs)"
          strokeWidth="5"
          strokeDasharray="100"
          strokeDashoffset={100 - Math.min(89, (100 * stats.rpm) / 7400)}
        />
        <path
          d={dial}
          pathLength="100"
          stroke="url(#rally-redline)"
          strokeWidth={stats.limited ? 8 : 6}
          strokeDasharray={`0 89 ${stats.limited ? 11 : Math.max(0, (100 * stats.rpm) / 7400 - 89)} 100`}
        />
      </svg>
      {stats.gear !== undefined && (
        <b className={styles.gear} data-limit={stats.limited || stats.rpm >= 6600}>
          {stats.gear}
        </b>
      )}
      <strong>{stats.speed}</strong>
      <span>KM/H</span>
      <small>{rpmFormat.format(stats.rpm)} RPM</small>
    </div>
  );
}

// Static displacement map. Only a few pixels near the edge bend, and the
// filter runs on the pause backdrop, never on the lettering or race canvas.
const rim =
  "data:image/svg+xml," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">
<defs><linearGradient id="x"><stop stop-color="#ff8000"/><stop offset=".035" stop-color="#808000"/><stop offset=".965" stop-color="#808000"/><stop offset="1" stop-color="#008000"/></linearGradient>
<linearGradient id="y" x2="0" y2="1"><stop stop-color="#80ff00"/><stop offset=".035" stop-color="#808000" stop-opacity="0"/><stop offset=".965" stop-color="#808000" stop-opacity="0"/><stop offset="1" stop-color="#800000"/></linearGradient></defs>
<path d="M0 0H100V100H0Z" fill="url(#x)"/><path d="M0 0H100V100H0Z" fill="url(#y)"/></svg>`);
export function PauseGlass() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: "absolute" }}
    >
      <defs>
        <filter
          id="rally-pause-lens"
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feImage href={rim} preserveAspectRatio="none" result="rim" />
          <feDisplacementMap
            in="SourceGraphic"
            in2="rim"
            scale="12"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}
