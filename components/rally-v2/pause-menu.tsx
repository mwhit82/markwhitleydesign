import { formatTime } from "../rally-core/data";
import {
  trackName,
  timeNames,
  timeOfDay,
  type StageSelection,
} from "../rally-core/stages";
import { HudIcon } from "../rally-core/ui";
import styles from "../rally-core/rally.module.css";

type PauseActions = {
  selection: StageSelection;
  time: number;
  resume: () => void;
  restart: () => void;
  mainMenu: () => void;
  openControls: () => void;
  openPractice: () => void;
  openBoards: () => void;
};
export function PauseMenu({
  selection,
  time,
  resume,
  restart,
  mainMenu,
  openControls,
  openPractice,
  openBoards,
}: PauseActions) {
  const yard = selection.yard;
  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="Pause menu"
      data-rally-menu="true"
    >
      <div className={styles.pauseCard} data-season-pause={"true"}>
        <span className={styles.tag}>{"Service break"}</span>
        <h2>
          {"Paused"}
          <span>.</span>
        </h2>
        <p>
          {trackName(selection)} · {timeNames[timeOfDay(selection)]}
          {!yard && " / " + formatTime(time)}
        </p>
        <div className={`${styles.secondaryTiles} ${styles.menuUtilities}`}>
          <button onClick={openControls}>
            <HudIcon name="wheel" />
            Control
          </button>
          {yard ? (
            <button onClick={openPractice}>
              <HudIcon name="settings" />
              Sandbox setup
            </button>
          ) : (
            <button onClick={openBoards}>
              <HudIcon name="list" />
              Leaderboards
            </button>
          )}
        </div>
        <button className={styles.menuButton} onClick={restart}>
          {yard ? "Return to start" : "Restart stage"} <span>↻</span>
        </button>
        <button className={styles.menuButton} onClick={mainMenu}>
          Main menu <small>Ends this run</small>
        </button>
        <button
          className={styles.start}
          data-menu-default="true"
          onClick={resume}
        >
          {"Resume"}{" "}
          <span>
            <HudIcon name="right" />
          </span>
        </button>
      </div>
    </div>
  );
}
