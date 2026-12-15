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
          <Podium report={report} time={result.time} best={best} />
        ) : (
          <>
            <small>
              {result?.eligible ? "Stage complete" : "Practice finish"}
            </small>
            <h2>{formatTime(result?.time ?? time)}</h2>
          </>
        )}
        <p>
          {trackName(selection)} · {carName}
        </p>
        {result && !result.eligible ? (
          <p className={styles.practiceReason}>
            {result.reasons.map((r) => reasonText[r]).join(" · ")} — not ranked
          </p>
        ) : (
          !report && <p>{best ? "Best " + formatTime(best) : "First finish"}</p>
        )}
        {save && save.attempt === result && (
          <p data-ranking={save.status} role="status">
            {save.status === "saved" ? (
              <>
                <HudIcon name="check" /> Recorded · {driver}
              </>
            ) : save.status === "saving" ? (
              "Saving time…"
            ) : save.status === "failed" ? (
              <button onClick={() => publishTime(save.attempt)}>
                {report?.advanced?"Tour not synced · Retry":"Time not posted · Retry"}
              </button>
            ) : (
              save.status==="unranked" ? "Local progress · Tour unranked" : "Offline · Time not posted"
            )}
          </p>
        )}
        <div data-run-meta="">
          <div>
            <span>
              <HudIcon name={selection.reverse ? "left" : "right"} />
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
          {world && result?.eligible && <ShareResult world={world} />}
        </div>
      </div>
      <div className={styles.resultActions} data-replay-actions={"true"}>
        <button
          className={styles.start}
          data-menu-default
          disabled={preparing}
          onClick={race}
        >
          {complete ? "Tour results" : nextStage ? "Next stage" : "Race again"}{" "}
          <HudIcon name="right" />
        </button>
        {retryStage && (
          <button data-tour-retry disabled={preparing} onClick={retryStage}>
            <HudIcon name="recover" /> Retry stage
          </button>
        )}
        {
          <button
            type="button"
            data-watch-replay
            disabled={preparing}
            onClick={watchReplay}
          >
            <HudIcon name="replay" /> Watch replay
          </button>
        }
        <button onClick={openBoard}>
          <HudIcon name="list" />
          {"Leaderboard"}
        </button>
        <button onClick={mainMenu}>
          <HudIcon name="left" />
          Main menu
        </button>
      </div>
    </div>
  );
}
