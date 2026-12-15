import { useState, useRef, useEffect, type RefObject } from "react";
import {
  driverAlias,
  validAlias,
  loadControls,
  saveControls,
  readPreference,
  savePreference,
  seasonalDefaults,
} from "./preferences";
import type { RallyWorld } from "./world";

export function usePreferences(api: RefObject<RallyWorld | null>) {
  const [controls, setControls] = useState(seasonalDefaults);
  const liveControls = useRef(controls);
  const [screenWeather, setScreenWeather] = useState(true);
  const alias = useRef("");
  const [driver, setDriver] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    liveControls.current = loadControls();
    setControls(liveControls.current);
    alias.current = driverAlias();
    setDriver(alias.current);
    setScreenWeather(readPreference("rally-screen-weather") !== "off");
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    liveControls.current = controls;
    if (api.current) api.current.controls = controls;
    saveControls(controls);
  }, [api, controls, loaded]);
  function saveDriver(value: string) {
    const name = value.trim();
    if (validAlias(name)) {
      alias.current = name;
      savePreference("name", name);
    }
    setDriver(alias.current);
  }
  function toggleScreenWeather() {
    savePreference("rally-screen-weather", screenWeather ? "off" : "on");
    setScreenWeather(!screenWeather);
  }
  return {
    controls,
    setControls,
    liveControls,
    screenWeather,
    toggleScreenWeather,
    alias,
    driver,
    setDriver,
    saveDriver,
  };
}
