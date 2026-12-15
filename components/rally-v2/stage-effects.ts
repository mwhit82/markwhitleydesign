import * as T from "three";
import { shower } from "./director";
import type { RallyWorld } from "./world";
import type { SeasonalPresentation } from "./presentation";
import type { StageScenery } from "./scenery";
import type { SurfaceEffects } from "../rally-core/surface-effects";
import type { RallyPlume } from "../rally-core/rally-effects";

export class StageEffects {
  constructor(
    private world: RallyWorld,
    private presentation: SeasonalPresentation,
    private floor: (x: number, z: number) => number,
    private scenery: StageScenery,
    readonly surface: SurfaceEffects,
    private plume?: RallyPlume,
  ) {}
  clearDust() {
    this.plume?.reset();
  }
  reset() {
    this.clearDust();
    this.surface.reset();
  }
  private updateWeather(dt: number) {
    if (!this.world.precipitation) return;
    const wet =
      this.world.selection.weather === "rain" ||
      this.world.selection.weather === "snow";
    const replay = this.world.mode === "finished" && this.world.replayEnabled;
    const intensity =
      wet && !this.world.atmosphere.reduced
        ? shower(
            replay
              ? this.world.replayClock
              : this.world.mode === "race"
                ? this.world.time
                : 0,
          )
        : 1;
    this.presentation.sound.shower = intensity;
    const count = Math.round(
      this.world.precipitation.count *
        (this.world.miniature.low ? 0.5 : 1) *
        intensity,
    );
    this.world.precipitation.object.geometry.setDrawRange(
      0,
      count *
        (this.world.precipitation.object instanceof T.LineSegments ? 2 : 1),
    );
    this.world.precipitation.update(dt, this.world.vehicle.position, count);
  }
  update(
    now: number,
    dt: number,
    replaying: boolean,
    steer: number,
    hand: boolean,
  ) {
    const speed = this.world.velocity.length();
    this.scenery.update(
      dt,
      this.world.atmosphere.reduced,
      this.world.vehicle.position,
      this.world.points,
    );
    this.surface.update(
      dt,
      this.world.vehicle.position,
      this.world.angle,
      speed,
      this.world.mode === "race" && !this.world.crest.airborne,
    );

    this.world.inFlight = replaying
      ? this.world.vehicle.position.y -
          this.floor(
            this.world.vehicle.position.x,
            this.world.vehicle.position.z,
          ) >
        0.25
      : this.world.mode === "race" && this.world.crest.airborne;
    if (this.world.mode === "race" && this.world.inFlight)
      this.world.flightTime += dt;
    if (!this.world.selection.yard)
      this.world.atmosphere.update(
        dt,
        now / 1000,
        this.world.vehicle.position,
        speed,
        this.world.mode === "race",
        this.world.inFlight,
      );
    this.world.checkpointEffects.update(dt);
    if (this.world.mode !== "paused") this.updateWeather(dt);
    const spray =
        this.world.selection.weather === "rain" ||
        this.world.selection.weather === "snow",
      dirt = this.world.selection.stage !== "mountain",
      emitting =
        this.world.mode === "race" && !this.world.inFlight && (dirt || spray);
    this.plume?.update(
      dt,
      this.world.vehicle.position,
      this.world.angle,
      speed,
      emitting ? (hand || Math.abs(steer) > 0.5 ? 1 : 0.8) : 0,
      false,
    );
  }
}
