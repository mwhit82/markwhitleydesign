import { formatTime } from "../rally-core/data";
import { useMemo } from "react";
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
function Cup({ level, animate = false }: { level: number; animate?: boolean }) {
  if (level < 0) return null;
  const file = "/rally-v2/trophies/" + medals[level].toLowerCase();
  return (
    <picture className={s.cup}>
      {animate && (
        <source
          media="(prefers-reduced-motion: no-preference)"
          srcSet={file + ".webp"}
        />
      )}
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
      {report && <Cup level={report.level} animate />}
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
}: {
  time: number;
  report: Report;
  best: number | null;
}) {
  const { level, goals, advanced, times, sectors, splits } = report;
  const next = level < 0 ? 2 : level - 1;
  return (
    <>
      <div className={s.podium} data-medal={level}>
        <Cup level={level} />
        <div>
          <b>{level < 0 ? "Stage complete" : medals[level] + " trophy"}</b>
          <h2>{formatTime(time)}</h2>
          <span>
            {level === 0
              ? `${Math.max(0, goals[0] - time).toFixed(2)}s inside gold`
              : `${medals[next]} · ${(time - goals[next]).toFixed(2)}s to find`}
          </span>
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
              <li key={i}>
                <span>Sector {i + 1}</span>
                <strong>{formatTime(t)}</strong>
                {Number.isFinite(delta) && (
                  <small className={delta <= 0 ? s.gain : s.loss}>
                    {delta > 0 ? "+" : ""}
                    {delta.toFixed(2)}s
                  </small>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <div className={s.runInfo}>
        {report.ideal?.length === 3 &&
          formatTime(total(report.ideal)) !== formatTime(time) && (
            <span>Ideal {formatTime(total(report.ideal))}</span>
          )}
        {best &&
          best !== report.keptTime &&
          formatTime(best) !== formatTime(time) && (
            <span>Best {formatTime(best)}</span>
          )}

        {advanced && (
          <span>
            {times.length === 7
              ? "Tour complete"
              : "Stage " + times.length + "/7"}{" "}
            {times.length > 1 && "· " + formatTime(total(times))}
          </span>
        )}
        {report.keptTime !== undefined ? (
          <span>Tour kept {formatTime(report.keptTime)}</span>
        ) : (
          report.canRetry && <span>Best stage time counts</span>
        )}
        {!report.saved && <span>Progress not saved</span>}
      </div>
    </>
  );
}
