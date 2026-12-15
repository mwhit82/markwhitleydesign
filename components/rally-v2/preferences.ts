import {
  defaultControls,
  readControls,
  type ControlSettings,
} from "../rally-core/controls";

export const seasonalDefaults: ControlSettings = {
  ...defaultControls,
  sensitivity: 1.05,
};

export function readPreference(key: string) {
  try {
    return localStorage.getItem("rally2:" + key);
  } catch {
    return null;
  }
}
export function savePreference(key: string, value: string) {
  try {
    localStorage.setItem("rally2:" + key, value);
  } catch {}
}
export function loadControls() {
  let saved;
  try {
    saved = JSON.parse(readPreference("rally-controls") || "null");
  } catch {
    return { ...seasonalDefaults };
  }
  const controls = readControls(saved);
  // Migrate the old default once. Choosing 1.00 manually now sticks.
  if (!saved?.version && controls.sensitivity === 1)
    controls.sensitivity = seasonalDefaults.sensitivity;
  return controls;
}

export function saveControls(controls: ControlSettings) {
  savePreference("rally-controls", JSON.stringify({ ...controls, version: 2 }));
}
export function validAlias(name: string) {
  return /^[\p{L}\p{N} _.-]{2,20}$/u.test(name.trim());
}
export function driverAlias() {
  const saved = readPreference("name")?.trim();
  if (saved && validAlias(saved)) return saved;
  const generated = "Driver " + Math.floor(10000 + Math.random() * 90000);
  savePreference("name", generated);
  return generated;
}
export function removePreference(key: string) {
  try {
    localStorage.removeItem("rally2:" + key);
  } catch {}
}
