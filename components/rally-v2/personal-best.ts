import { boardKey, type StageSelection } from "../rally-core/stages";
import { matchingReplay, replayKey, type Replay } from "../rally-core/replay";
import { readPreference, savePreference } from "./preferences";

type Stage = { selection: StageSelection; selected: number };
function bestKey({ selection, selected }: Stage) {
  return "pocket-rally-best-" + boardKey(selection) + "-" + selected;
}
export function readBest(stage: Stage) {
  const value = Number(readPreference(bestKey(stage)));
  return Number.isFinite(value) && value > 0 ? value : null;
}
export function saveBest(stage: Stage, time: number, replay?: Replay) {
  savePreference(bestKey(stage), String(time));
  if (replay)
    savePreference(
      replayKey(stage.selection, stage.selected),
      JSON.stringify(replay),
    );
}
export function personalReplay({
  selection,
  selected,
  best,
}: Stage & { best: number | null }) {
  try {
    const data = JSON.parse(
      readPreference(replayKey(selection, selected)) || "null",
    );
    return matchingReplay(data, selection, selected, best ?? undefined)
      ? data
      : null;
  } catch {
    return null;
  }
}
