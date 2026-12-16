import * as T from "three";
import type { RallyWorld } from "./world";
import type { GhostSession } from "./ghost-session";
import type { SeasonalPresentation } from "./presentation";
import { retainVisual } from "../rally-core/visual-resources";
import { type VehicleVisual, VehicleTemplate } from "./vehicle-visual";
import { buildLocalCar, bindDetailedCar } from "./vehicle-builder";
import { readBest } from "./personal-best";
import { timeOfDay } from "../rally-core/stages";
import type { RaceSimulation } from "./race-simulation";

export class VehicleSession {
  private generation = 0;
  private loading = false;
  private waitingForCarFrame = false;
  pending: Promise<void> = Promise.resolve();
  private visual?: VehicleVisual;
  private brakeLamps: T.Mesh[] = [];
  private brakeHalos: T.Sprite[] = [];

  constructor(
    private world: RallyWorld,
    private presentation: SeasonalPresentation,
    private simulation: Pick<RaceSimulation, "axle" | "wheelOffset">,
    private ghosts: Pick<GhostSession, "clear">,
    private load?: typeof import("./vehicle-visual").loadVehicle,
  ) {}
  private template = new VehicleTemplate();
  dispose() {
    this.template.dispose();
  }
  // Release the active group through the stage root or the car swap, never both.
  clear() {
    this.generation++;
    this.loading = false;
    this.waitingForCarFrame = false;
    this.pending = Promise.resolve();
    this.visual = undefined;
    this.brakeLamps = [];
    this.brakeHalos = [];
    this.presentation.detachCar();
  }
  choose(index: number) {
    const w = this.world;
    if (w.disposed || w.mode !== "garage") return;
    w.cancelPreparation();
    this.ghosts.clear();
    this.clear();
    w.root.remove(w.vehicle);
    w.release(w.vehicle);
    this.mount(index);
  }
  mount(index: number) {
    const w = this.world;
    w.host.dataset.visualModel = "procedural";
    w.selected = ((index % 8) + 8) % 8;
    w.audio?.setCar(w.selected);
    w.callbacks.select(w.selected);
    const car = buildLocalCar(w);
    w.vehicle = car.vehicle;
    this.brakeLamps = car.brakeLamps;
    this.brakeHalos = car.brakeHalos;
    this.simulation.axle = 1.33;
    this.simulation.wheelOffset = 0.89;

    w.root.add(w.vehicle);
    w.best = readBest(w);
    w.callbacks.best(w.best);
    w.resetPosition();

    this.retry();
  }
  retry() {
    const w = this.world;
    if (this.visual || this.loading || w.disposed || w.mode !== "garage")
      return;
    this.loading = true;
    this.pending = this.install(w.selected, ++this.generation, w.vehicle);
  }
  private async install(index: number, generation: number, fallback: T.Group) {
    const w = this.world;
    const current = () =>
      !w.disposed &&
      generation === this.generation &&
      w.vehicle === fallback &&
      w.mode === "garage";
    this.waitingForCarFrame = false;
    fallback.visible = false;
    w.callbacks.vehicleLoading?.(true);
    const loaded = w.performanceSession?.timings.timer("vehicle");
    let model: T.Group | undefined;
    try {
      const timings = w.performanceSession?.timings;
      if (timings) timings.carReuse = this.template.has(index);
      model = await (this.load
        ? this.load(index, current)
        : this.template.acquire(index, current));
      if (!model || !current()) return;
      let animated = false;
      const visual = bindDetailedCar(model, fallback, (car) => {
        animated = this.presentation.finishCar(car);
      });
      const wheel = visual.wheels[0];
      const axle = wheel ? Math.abs(wheel.position.z) : 1.33;
      const offset = wheel ? Math.abs(wheel.position.x) : 0.89;
      if (animated) visual.wheels.length = 0;
      this.ghosts.clear();
      w.root.remove(fallback);
      w.vehicle = model;
      w.root.add(model);
      this.visual = visual;
      this.simulation.axle = axle;
      this.simulation.wheelOffset = offset;
      this.brakeLamps = visual.rear;
      w.host.dataset.visualModel = String(index);
      w.release(fallback);
    } catch {
      if (current()) this.presentation.detachCar();
    } finally {
      // Retain only after finishCar has replaced paint and attached the rig.
      if (model && !this.load) retainVisual(model);
      if (model && model !== w.vehicle) w.release(model);
      if (!w.disposed && generation === this.generation) {
        loaded?.();
        this.loading = false;
        w.vehicle.visible = true;
        this.waitingForCarFrame = true;
      }
    }
  }
  afterRender() {
    if (this.waitingForCarFrame) {
      this.waitingForCarFrame = false;
      this.world.callbacks.vehicleLoading?.(false);
    }
  }
  update(dt: number, steer: number, braking: boolean) {
    const w = this.world;
    this.visual?.update(
      w.mode === "paused" ? 0 : dt,
      w.velocity.x * Math.sin(w.angle) + w.velocity.z * Math.cos(w.angle),
      steer,
      braking,
      timeOfDay(w.selection) !== "midday",
    );
  }
  updateLights(braking: boolean, replaying: boolean, hand: boolean) {
    const spray =
        this.world.selection.weather === "rain" ||
        this.world.selection.weather === "snow",
      dirt = this.world.selection.stage !== "mountain",
      midday = timeOfDay(this.world.selection) === "midday";
    for (const lamp of this.brakeLamps)
      (lamp.material as T.MeshStandardMaterial).emissiveIntensity = braking
        ? 3
        : midday
          ? 0.15
          : 0.65;
    for (const halo of this.brakeHalos) {
      if (this.presentation?.hasWake) {
        const lit =
          (this.world.mode === "race" || replaying) && (braking || hand);
        halo.visible =
          replaying ||
          this.world.mode === "countdown" ||
          this.world.mode === "race" ||
          this.world.mode === "paused";
        halo.scale.setScalar(lit ? 2.6 : 1.68);
        const dim = spray || !midday;
        halo.material.opacity = lit ? 0.95 : dim ? 0.49 : 0.32;
        halo.renderOrder = 6;
        continue;
      }
      halo.visible = braking;
      (halo.material as T.SpriteMaterial).opacity = braking
        ? dirt || spray || this.world.selection.weather === "fog"
          ? 0.3
          : 0.14
        : 0;
    }
  }
}
