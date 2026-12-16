import { checkpointIndices } from "../rally-core/stages";

// Sector boundaries follow the same route definition as the timed gates.
export const firstSplit = Math.round(checkpointIndices.length / 3);
export const secondSplit = Math.round(2 * checkpointIndices.length / 3);
