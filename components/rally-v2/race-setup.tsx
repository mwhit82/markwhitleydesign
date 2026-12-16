import { regions } from "../rally-core/destinations";
import {
  stageDefinition,
  trackNames,
  trackNumber,
  trackName,
  timeOfDay,
  timeNames,
  weatherNames,
  type StageSelection,
} from "../rally-core/stages";
import type { GhostSource } from "../rally-core/replay";
import { HudIcon } from "../rally-core/ui";
import styles from "../rally-core/rally.module.css";
import { SetupArt } from "./route-editor";
import type { SetupPanel } from "./setup-options";
import { SeasonSelect } from "./garage";
import g from "./garage.module.css";
import { MedalTimes } from "./podium";

export function RaceSetup({
  selection,
  editingPractice,
  unchanged,
  closeSetup,
  openOptions,
  ghostSource,
  changeStage,
}: {
  selection: StageSelection;
  editingPractice: boolean;
  unchanged: boolean;
  closeSetup: () => void;
  openOptions: (panel: SetupPanel, trigger: HTMLButtonElement) => void;
  ghostSource: GhostSource;
  changeStage: (next: StageSelection) => void;
}) {
  const { yard, stage, region } = selection;
  const title = editingPractice ? "Sandbox setup" : "Track & conditions";
  const routes = region ? regions[region].names : trackNames[stage];
  const ghostLabel = {
    off: "Off",
    personal: "My best",
    leader: "Leaderboard",
    rival: "Next rival",
  }[ghostSource];
  function tile(panel: SetupPanel, label: string, value: string) {
    const arrow = <HudIcon name="next" />;
    return (
      <button onClick={(e) => openOptions(panel, e.currentTarget)}>
        <SetupArt kind={panel} selection={selection} />
        <small>{label}</small>
        <strong>{value}</strong>
        {panel === "direction" || panel === "ghost" ? (
          <span>{arrow}</span>
        ) : (
          arrow
        )}
      </button>
    );
  }
  return (
    <div className={styles.optionScrim}>
      <section
        className={styles.optionPanel + " " + (editingPractice ? "" : g.setup)}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-rally-menu="true"
      >
        <header>
          <h2>{title}</h2>
          <button
            aria-label={yard ? "Close sandbox setup" : "Close race setup"}
            onClick={closeSetup}
          >
            ×
          </button>
        </header>
        {!editingPractice && (
          <SeasonSelect selection={selection} change={changeStage} />
        )}
        <div
          data-visual-setup=""
          className={
            styles.stageChoices + " " + (editingPractice ? "" : g.conditions)
          }
        >
          {tile(
            "track",
            yard
              ? "Terrain"
              : `Track ${trackNumber(selection)} / ${routes.length}`,
            yard ? stageDefinition(selection).surface : trackName(selection),
          )}
          {tile("weather", "Weather", weatherNames[selection.weather])}
          {tile("time", "Time of day", timeNames[timeOfDay(selection)])}
          {tile(
            "direction",
            "Route",
            selection.reverse ? "Reverse" : "Forward",
          )}
          {yard
            ? tile("editor", `${yard.path.length} points`, "Build a track")
            : tile("ghost", "Ghost", ghostLabel)}
          {editingPractice && (
            <button data-menu-default onClick={closeSetup} data-apply-practice="">
              <small>Free play</small>
              <strong>{unchanged ? "Resume" : "Apply & drive"}</strong>
              <HudIcon name="right" />
            </button>
          )}
        </div>
        {!yard && <MedalTimes selection={selection} />}
      </section>
    </div>
  );
}
