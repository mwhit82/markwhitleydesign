import { destination } from "../rally-core/destinations";
import { formatTime } from "../rally-core/data";
import {
  trackName,
  timeNames,
  timeOfDay,
  weatherNames,
  type StageSelection,
} from "../rally-core/stages";
import { HudIcon } from "../rally-core/ui";
import styles from "../rally-core/rally.module.css";
import { reasonText } from "../rally-core/checkpoints";
import type { RaceResult, ScoreSave } from "./score";
import type { recordFinish } from "./competition";
import type { RallyWorld } from "./world";
import { Podium } from "./podium";
import { ShareResult } from "./replay-tools";

type ResultsProps = {
  world: RallyWorld | null;
  result: RaceResult | null;
  report?: ReturnType<typeof recordFinish>;
  save?: ScoreSave;
  driver: string;
  best: number | null;
  selection: StageSelection;
  carName: string;
  time: number;
  preparing: boolean;
  nextStage: boolean;
  complete: boolean;
  retryStage?: () => void;
  race: () => void;
  watchReplay: () => void;
  openBoard: () => void;
  mainMenu: () => void;
  publishTime: (attempt: RaceResult) => void;
};
export function RaceResults({
  world,
  result,
  report,
  save,
  driver,
  best,
  selection,
  carName,
  time,
  preparing,
  nextStage,
  complete,
  race,
  retryStage,
  watchReplay,
  openBoard,
  mainMenu,
  publishTime,
}: ResultsProps) {
  const place = destination(selection);
  const share = world && result?.eligible && <ShareResult world={world} />;
  return (
    <div
      className={`${styles.overlay} ${styles.finishResults}`}
      role="dialog"
      aria-label="Race results"
      data-rally-menu="true"
    >
      <div
        className={styles.resultSummary}
        data-podium={report ? "true" : undefined}
      >
        {report && result ? (
          <Podium
            report={report}
            time={result.time}
            best={best}
            share={share}
            track={trackName(selection)}
          />
        ) : (
          <>
            <small>
              {result?.eligible ? "Stage complete" : "Practice finish"}
            </small>
            <h2>{formatTime(result?.time ?? time)}</h2>
            {share}
            <p>{trackName(selection)}</p>
          </>
        )}
        <div data-crew="">
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="7" r="4" />
              <path d="M4 21v-2a8 6 0 0 1 16 0v2Z" />
            </svg>
            {driver}
          </span>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m4 10 2-5h12l2 5 2 2v6H2v-6l2-2h16M5 14h3m8 0h3M4 18v3m16-3v3" />
            </svg>
            {carName}
          </span>
        </div>
        {result && !result.eligible ? (
          <p className={styles.practiceReason}>
            {result.reasons.map((r) => reasonText[r]).join(" · ")} — not ranked
          </p>
        ) : (
          !report && <p>{best ? "Best " + formatTime(best) : "First finish"}</p>
        )}
        {save && save.status !== "saved" && save.attempt === result && (
          <p data-ranking={save.status} role="status">
            {save.status === "saving" ? (
              "Saving time…"
            ) : save.status === "failed" ? (
              <button onClick={() => publishTime(save.attempt)}>
                {report?.advanced
                  ? "Tour not synced · Retry"
                  : "Time not posted · Retry"}
              </button>
            ) : save.status === "unranked" ? (
              "Local progress · Tour unranked"
            ) : (
              "Offline · Time not posted"
            )}
          </p>
        )}
        <div data-run-meta="">
          <div>
            {place && (
              <span>
                <i
                  style={{
                    backgroundImage:
                      "url(/rally-v2/loading/" +
                      place.name.toLowerCase() +
                      ".webp)",
                  }}
                />
                {place.name}
              </span>
            )}
            <span>
              <i>
                <HudIcon name={selection.reverse ? "left" : "right"} />
              </i>
              {selection.reverse ? "Reverse" : "Forward"}
            </span>
            <span>
              <i
                style={{
                  backgroundImage:
                    "url(/rally-v2/conditions/" + selection.weather + ".webp)",
                }}
              />
              {weatherNames[selection.weather]}
            </span>
            <span>
              <i
                style={{
                  backgroundImage:
                    "url(/rally-v2/conditions/" +
                    timeOfDay(selection) +
                    ".webp)",
                }}
              />
              {timeNames[timeOfDay(selection)]}
            </span>
            {!!result?.penalty && (
              <span>
                <HudIcon name="recover" />+{result.penalty.toFixed(2)}s
              </span>
            )}
          </div>
        </div>
      </div>
      <div
        className={styles.resultActions}
        data-replay-actions="true"
        data-tour-actions={nextStage || retryStage ? "true" : undefined}
      >
        <button onClick={mainMenu}>
          <HudIcon name="left" />
          Main menu
        </button>
        <button
          type="button"
          data-watch-replay
          disabled={preparing}
          onClick={watchReplay}
        >
          <HudIcon name="replay" /> Watch replay
        </button>
        <button onClick={openBoard}>
          <HudIcon name="list" />
          {complete ? "Stage leaderboard" : "Leaderboard"}
        </button>
        {retryStage && (
          <button data-tour-retry disabled={preparing} onClick={retryStage}>
            <HudIcon name="recover" /> Retry stage
          </button>
        )}
        <button
          className={styles.start}
          data-menu-back={complete || undefined}
          data-menu-default
          disabled={preparing}
          onClick={race}
        >
          {complete ? "Back to tour" : nextStage ? "Next stage" : "Race again"}{" "}
          <HudIcon name={complete ? "left" : "right"} />
        </button>
      </div>
    </div>
  );
}
