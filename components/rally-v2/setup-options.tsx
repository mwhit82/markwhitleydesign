import {
  courseWeather,
  regions,
  presets,
  destination,
} from "../rally-core/destinations";
import { sandbox, weatherDetail } from "./setup";
import {
  isCircuit,
  stages,
  stageDefinition,
  trackNames,
  trackNumber,
  stageTimes,
  timeNames,
  timeOfDay,
  timesOfDay,
  weatherNames,
  type StageSelection,
  type Weather,
  type TimeOfDay,
} from "../rally-core/stages";
import type { GhostSource } from "../rally-core/replay";
import { HudIcon } from "../rally-core/ui";
import { RouteEditor, SetupArt } from "./route-editor";
import styles from "../rally-core/rally.module.css";

export type SetupPanel =
  "stage" | "track" | "time" | "weather" | "direction" | "ghost" | "editor";
export function SetupOptions({
  optionPanel,
  selection,
  changeStage,
  closeOptions,
  ghostSource,
  ghostStatus,
  chooseGhost,
}: {
  optionPanel: SetupPanel;
  selection: StageSelection;
  changeStage: (s: StageSelection) => void;
  closeOptions: () => void;
  ghostSource: GhostSource;
  ghostStatus: string;
  chooseGhost: (source: GhostSource) => void;
}) {
  const stage = stageDefinition(selection);
  const yard = selection.yard;
  const place = !yard ? destination(selection) : undefined;
  const region = selection.region && regions[selection.region];
  const placeLabel = yard ? "Sandbox" : (place?.name ?? stage.name);
  const routes = region?.names ?? trackNames[selection.stage];
  const conditions = yard
    ? (Object.keys(weatherNames) as Weather[])
    : courseWeather(selection);
  const daylight = region?.times ?? stageTimes(selection.stage);
  const optionTitle = {
    stage: "Destination",
    track: yard ? "Terrain" : "Choose track",
    time: "Time of day",
    weather: "Choose weather",
    direction: "Route direction",
    ghost: "Ghost rival",
    editor: "Build a track",
  }[optionPanel];
  function choices() {
    switch (optionPanel) {
      case "stage":
        return [
          ...Object.entries(presets).map(([value, p]) => ({
            value,
            label: value,
            detail: destination(p)!.area,
            selected: value === placeLabel,
          })),
          {
            value: "Sandbox",
            label: "Sandbox",
            detail: "Untimed free play",
            selected: !!yard,
          },
        ];
      case "track":
        if (yard)
          return stages
            .filter((s) => !isCircuit({ stage: s.id }))
            .map((s) => ({
              value: s.id,
              label: s.surface,
              detail: s.name,
              selected: s.id === selection.stage,
            }));
        return routes.map((name, i) => ({
          value: String(i + 1),
          label: name,
          detail: "Point-to-point rally",
          selected: trackNumber(selection) === i + 1,
        }));
      case "time":
        return daylight.map((t) => ({
          value: t,
          label: timeNames[t],
          detail: place
            ? place.area + " · " + place.clock[timesOfDay.indexOf(t)]
            : t === "night"
              ? "Moonlight and headlights"
              : t === "midday"
                ? "Bright skies"
                : t === "sunrise"
                  ? "First light"
                  : "Golden hour",
          selected: timeOfDay(selection) === t,
        }));
      case "weather":
        return conditions.map((w) => ({
          value: w,
          label: weatherNames[w],
          detail: weatherDetail[w],
          selected: selection.weather === w,
        }));
      case "direction":
        return [
          {
            value: "forward",
            label: "Forward",
            detail: "Original route",
            selected: !selection.reverse,
          },
          {
            value: "reverse",
            label: "Reverse",
            detail: "Same stage, other direction",
            selected: selection.reverse,
          },
        ];
      case "ghost":
        return [
          {
            value: "off",
            label: "Off",
            detail: "Just you and the stage",
            selected: ghostSource === "off",
          },
          {
            value: "personal",
            label: "My best",
            detail: "Your fastest clean run on this device",
            selected: ghostSource === "personal",
          },
          {
            value: "leader",
            label: "Leaderboard best",
            detail: "Fastest submitted run · same car and conditions",
            selected: ghostSource === "leader",
          },
          {
            value: "rival",
            label: "Next rival",
            detail:
              "One place above your all-time rank · same car and conditions",
            selected: ghostSource === "rival",
          },
        ];
      case "editor":
        return [];
    }
  }
  const options = choices();
  const previewSelection = (value: string): StageSelection => {
    switch (optionPanel) {
      case "stage":
        return value === "Sandbox" ? sandbox() : { ...presets[value] };
      case "direction":
        return { ...selection, reverse: value === "reverse" };
      case "track":
        return yard
          ? { ...selection, stage: value as StageSelection["stage"] }
          : { ...selection, track: Number(value) as 1 | 2 | 3 };
      case "weather":
        return { ...selection, weather: value as Weather };
      case "time":
        return { ...selection, timeOfDay: value as TimeOfDay };
      default:
        return selection;
    }
  };

  function selectOption(value: string) {
    if (optionPanel === "ghost") chooseGhost(value as GhostSource);
    else changeStage(previewSelection(value));
    closeOptions();
  }
  return (
    <div className={styles.optionScrim}>
      <div
        className={styles.optionPanel}
        role="dialog"
        aria-modal="true"
        aria-label={optionTitle}
        data-rally-menu="true"
      >
        <header>
          <div>
            <span className={styles.tag}>{"Service park / select"}</span>
            <h2>{optionTitle}</h2>
          </div>
          <button aria-label="Close options" onClick={closeOptions}>
            ×
          </button>
        </header>

        {optionPanel === "ghost" && ghostStatus && <p>{ghostStatus}</p>}
        {optionPanel === "editor" ? (
          <RouteEditor
            selection={selection}
            save={(next) => {
              changeStage(next);
              closeOptions();
            }}
          />
        ) : (
          <div
            className={styles.optionList}
            data-conditions={
              optionPanel === "weather" || optionPanel === "time"
                ? optionPanel
                : undefined
            }
          >
            {options.map((o) => (
              <button
                key={o.value}
                aria-pressed={o.selected}
                data-menu-default={o.selected || undefined}
                data-setup-option={""}
                onClick={() => selectOption(o.value)}
              >
                {["stage", "track", "weather", "time"].includes(
                  optionPanel,
                ) && (
                  <SetupArt
                    kind={
                      optionPanel === "track" && yard ? "stage" : optionPanel
                    }
                    selection={previewSelection(o.value)}
                  />
                )}
                <span>
                  {o.label}
                  <small>{o.detail}</small>
                </span>
                <b>{o.selected ? "✓" : <HudIcon name="right" />}</b>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
