import { formatTime } from "../rally/data";
import type { CheckpointNotice } from "../rally/checkpoints";
import type { RaceStats } from "../rally/hud-store";
import { HudIcon } from "../rally/ui";
import styles from "./seasons.module.css";

type Props = {
  freePlay?: boolean;
  stats: RaceStats;
  best: number;
  laps: number;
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
  laps,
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
              {laps > 1 ? "Race time" : "Stage time"}
              {practice ? (
                <b>Practice</b>
              ) : laps > 1 ? (
                <b>
                  Lap {stats.lap}/{laps}
                </b>
              ) : null}
            </div>
            <strong>{formatTime(stats.time)}</strong>
            <button
              type="button"
              aria-label="Recover +1.5s"
              title="Recover +1.5s"
              onClick={recover}
            >
              <HudIcon name="recover" />
              +1.5s
            </button>
            <div
              className={styles.routeBar}
              role="progressbar"
              aria-label="Stage progress"
              aria-valuenow={Math.round(stats.progress * 100)}
            >
              <div style={{ transform: `scaleX(${stats.progress})` }} />
            </div>
          </div>
          <div className={styles.split} role="status" aria-atomic="true">
            {missed ? (
              <b>Missed checkpoint {gate}</b>
            ) : notice ? (
              <span aria-label={notice}>
                {recovery ? notice.split(" · ")[1] : notice}
              </span>
            ) : (
              <>
                <span>{stats.delta == null ? "Best" : "vs best"}</span>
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
              </>
            )}
          </div>
        </div>
      )}
      {!freePlay && checkpoint && !missed && !notice && (
        <aside
          className={styles.splitPopup}
          key={checkpoint.id}
          role="status"
          data-sector={checkpoint.sectorTime !== undefined || undefined}
        >
          <b>
            {checkpoint.sectorTime !== undefined
              ? "Sector " + checkpoint.checkpoints[0] / 6
              : "Gate " + gate + " / 18"}
          </b>
          <strong>
            {formatTime(checkpoint.sectorTime ?? checkpoint.time)}
          </strong>
          {delta !== undefined && (
            <small className={delta <= 0 ? styles.gain : styles.loss}>
              {delta > 0 ? "+" : ""}
              {delta.toFixed(2)}s overall
            </small>
          )}
        </aside>
      )}
      <Speedometer stats={stats} />
    </>
  );
}
export function Speedometer({
  stats,
  replay = false,
}: {
  stats: RaceStats;
  replay?: boolean;
}) {
  return (
    <div className={styles.dial} data-replay-dial={replay || undefined}>
      <svg
        viewBox="0 0 150 130"
        role="meter"
        aria-label="Engine revs"
        aria-valuemin={0}
        aria-valuemax={7400}
        aria-valuenow={stats.rpm}
      >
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
          stroke="var(--accent)"
          strokeWidth="4"
          strokeDasharray="0 85 15 0"
        />
        <path
          d={dial}
          pathLength="100"
          stroke={stats.rpm > 6400 ? "#ffffff" : "var(--accent)"}
          strokeWidth="5"
          strokeDasharray="100"
          strokeDashoffset={100 - (100 * stats.rpm) / 7400}
        />
      </svg>
      <strong>{stats.speed}</strong>
      <span>KM/H</span>
      <small>
        {stats.limited ? "Limit" : rpmFormat.format(stats.rpm) + " RPM"}
      </small>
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
