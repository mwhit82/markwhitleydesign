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
import type { RaceResult } from "./leaderboard";
import type { recordFinish } from "./competition";
import type { RallyWorld } from "./world";
import { Podium } from "./podium";
import { ShareResult } from "./replay-tools";

export type ScoreSave = {
  attempt: RaceResult;
  status: "saving" | "saved" | "failed" | "offline";
};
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
  race,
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
                Time not posted · Retry
              </button>
            ) : (
              "Offline · Time not posted"
            )}
          </p>
        )}
        <details
          onToggle={(event) => {
            if (report && event.currentTarget.open)
              event.currentTarget.scrollIntoView({ block: "nearest" });
          }}
        >
          <summary>Details</summary>
          {world && result?.eligible && <ShareResult world={world} />}
          <p>
            {weatherNames[selection.weather]} ·{" "}
            {timeNames[timeOfDay(selection)]} ·{" "}
            {selection.reverse ? "Reverse" : "Forward"}
            {""}
          </p>
          {!!result?.penalty && (
            <p>Recovery +{result.penalty.toFixed(2)}s included</p>
          )}
        </details>
      </div>
      <div className={styles.resultActions} data-replay-actions={"true"}>
        <button
          className={styles.start}
          data-menu-default
          disabled={preparing}
          onClick={race}
        >
          {nextStage ? "Next stage" : "Race again"} <HudIcon name="right" />
        </button>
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
