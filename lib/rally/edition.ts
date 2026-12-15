import { isCircuit, type StageSelection } from "../../components/rally-core/stages";

// Omitted edition is the original client. Never accept a client-supplied Redis prefix.
export function competition(value: unknown) {
  if (value === null || value === undefined || value === "classic")
    return "rally";
  return value === "v2" ? "rally2" : null;
}
export function supportsStage(space: string, selection: StageSelection) {
  return (
    space === "rally" ? !selection.tour && !selection.region && !selection.yard :
    (!selection.yard && !isCircuit(selection) &&
      selection.laps === undefined &&
      selection.circuitVersion === undefined)
  );
}
