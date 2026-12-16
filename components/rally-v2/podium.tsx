import { HudIcon } from "../rally-core/ui";
import { formatTime } from "../rally-core/data";
import { useMemo, type ReactNode } from "react";
import type { StageSelection } from "../rally-core/stages";
import { medals, targets, total, type recordFinish } from "./competition";
import s from "./seasons.module.css";

export function MedalTimes({ selection }: { selection: StageSelection }) {
  const goals = useMemo(() => targets(selection), [selection]);
  return (
    <ol className={s.goals} aria-label="Trophy targets">
      {goals.map((goal, i) => (
        <li key={i}>
          <b>{medals[i]}</b> {formatTime(goal)}
        </li>
      ))}
    </ol>
  );
}

type Report = ReturnType<typeof recordFinish>;
function Cup({ level, arrival = false }: { level: number; arrival?: boolean }) {
  if (level < 0) return null;
  const file = "/rally-v2/trophies/" + medals[level].toLowerCase();
  return (
    <picture className={s.cup}>
      <source
        media="(prefers-reduced-motion: no-preference)"
        srcSet={file + (arrival ? ".webp" : "-turn.webp")}
      />
      <img src={file + "-still.webp"} width="224" height="224" alt="" />
    </picture>
  );
}

export function FinishBanner({
  time,
  report,
}: {
  time: number;
  report?: Report;
}) {
  return (
    <div className={s.victory} role="status">
      {report && <Cup level={report.level} arrival />}
      <div>
        <b data-medal={report?.level}>
          {!report
            ? "Practice finish"
            : report.level < 0
              ? "Stage complete"
              : medals[report.level] + " trophy"}
        </b>
        <strong>{formatTime(time)}</strong>
        {report?.sectors.length === 3 && (
          <span>Sector 3 {formatTime(report.sectors[2])}</span>
        )}
      </div>
    </div>
  );
}

export function Podium({
  time,
  report,
  best,
  share,
  track,
}: {
  time: number;
  report: Report;
  best: number | null;
  share: ReactNode;
  track: string;
}) {
  const { level, goals, advanced, times, sectors, splits } = report;
  const next = level < 0 ? 2 : Math.max(0, level - 1);
  const gap = (Math.round(time * 100) - Math.round(goals[next] * 100)) / 100;
  const progress = Math.min(1, goals[next] / time);
  return (
    <>
      <div className={s.podium} data-medal={level}>
        <Cup level={level} />
        <div className={s.award}>
          <div className={s.finishTime}>
            <div>
              <b>{level < 0 ? "Stage complete" : medals[level] + " trophy"}</b>
              <h2>{formatTime(time)}</h2>
            </div>
            {share}
          </div>
          <div
            className={s.target}
            data-target={next}
            role="meter"
            aria-label={medals[next] + " target " + formatTime(goals[next])}
            aria-valuenow={Math.round(progress * 100)}
            aria-valuetext={
              Math.abs(gap).toFixed(2) +
              (level === 0 ? "s inside gold" : "s to find")
            }
          >
            <i>
              <i style={{ width: progress * 100 + "%" }} />
            </i>
            <picture>
              <img
                src={
                  "/rally-v2/trophies/" +
                  medals[next].toLowerCase() +
                  "-still.webp"
                }
                width="22"
                height="22"
                alt=""
              />
            </picture>
            <span>
              {level === 0 ? (
                <HudIcon name="check" />
              ) : (
                "−" + gap.toFixed(2) + "s"
              )}
            </span>
          </div>
        </div>
      </div>
      {sectors.length === 3 && (
        <ol
          aria-label={
            splits.length ? "Sector times versus best run" : "Sector times"
          }
          className={s.sectors}
        >
          {sectors.map((t, i) => {
            const delta = t - splits[i];
            return (
              <li
                key={i}
                data-best={
                  (splits.length && t < splits[i] && t === report.ideal[i]) ||
                  undefined
                }
                style={
                  Number.isFinite(delta)
                    ? {
                        backgroundImage: `linear-gradient(to ${delta > 0 ? "right" : "left"},${delta > 0 ? "#ff96644a" : "#71efb547"} ${Math.min(100, Math.abs(delta) * 100)}%,transparent 0)`,
                        backgroundSize: "100% 3px",
                        backgroundRepeat: "no-repeat",
                        backgroundPosition: "bottom",
                      }
                    : undefined
                }
              >
                <span>S{i + 1}</span>
                <strong>{t < 60 ? t.toFixed(2) + "s" : formatTime(t)}</strong>
                {Number.isFinite(delta) && (
                  <small className={delta <= 0 ? s.gain : s.loss}>
                    {delta > 0 ? "+" : ""}
                    {delta.toFixed(2)}
                  </small>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <div className={s.runInfo}>
        <strong>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="5" cy="18" r="3" />
            <circle cx="19" cy="6" r="3" />
            <path d="M8 18h10a3 3 0 0 0 0-6H6a3 3 0 0 1 0-6h10" />
          </svg>
          {track}
        </strong>
        {best &&
          best !== report.keptTime &&
          formatTime(best) !== formatTime(time) && (
            <span>Best {formatTime(best)}</span>
          )}

        {advanced && (
          <strong>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M4 22V3h16v12H4" />
              <path
                fill="currentColor"
                stroke="none"
                d="M4 3h4v4H4zm8 0h4v4h-4zM8 7h4v4H8zm8 0h4v4h-4zM4 11h4v4H4zm8 0h4v4h-4z"
              />
            </svg>
            {times.length === 7
              ? "Tour complete"
              : "Stage " + times.length + "/7"}
          </strong>
        )}
        {advanced && times.length > 1 && (
          <strong>
            <svg role="img" aria-label="Championship time" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9.5" />
              <path d="M12 6v6l4 2" />
            </svg>
            {formatTime(total(times))}
          </strong>
        )}
        {report.keptTime !== undefined && (
          <span>Tour kept {formatTime(report.keptTime)}</span>
        )}
        {!report.saved && <span>Progress not saved</span>}
      </div>
    </>
  );
}
