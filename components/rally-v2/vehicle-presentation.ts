import { StageFinish } from "./finish";
import { ContactShadow } from "./contact";
import * as T from "three";
import type { RallyWorld } from "./world";
import { RunningGear } from "./running-gear";
import type { SeasonalSound } from "./sound";
function finishMaterials(model: T.Object3D, finish?: StageFinish) {
  // Preserve the imported textures and material sharing across body panels.
  const paintwork = new Map<T.MeshStandardMaterial, T.MeshPhysicalMaterial>();
  const coat = (original: T.Material) => {
    if (
      !(original instanceof T.MeshStandardMaterial) ||
      !/body|blue clay|clay_blue|livery|paint|fairing|shell|bonnet/i.test(
        original.name,
      )
    )
      return original;
    const prior = paintwork.get(original);
    if (prior) return prior;
    const panel = new T.MeshPhysicalMaterial();
    T.MeshStandardMaterial.prototype.copy.call(panel, original);
    panel.defines = { STANDARD: "", PHYSICAL: "" };
    panel.clearcoat = 0.74;
    panel.clearcoatRoughness = 0.15;
    paintwork.set(original, panel);
    return panel;
  };
  model.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.material = Array.isArray(o.material)
      ? o.material.map(coat)
      : coat(o.material);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof T.MeshStandardMaterial)) continue;
      const paint =
        /body|blue clay|clay_blue|livery|paint|fairing|shell|bonnet/i.test(
          m.name,
        );
      if (paint || /glaz|glass|visor|window/i.test(m.name)) {
        finish?.bind(m, !paint);
        m.roughness = paint ? 0.26 : 0.13;
        m.metalness = paint ? 0.37 : 0.52;
        m.envMapIntensity = paint ? 1.33 : 2.15;
        m.normalScale.setScalar(0.014);
        if (!paint) {
          m.color.set(0x233643);
          m.depthWrite = false;
          m.forceSinglePass = true;
        }
      } else if (/alloy|chrome|gold|metal/i.test(m.name)) {
        m.roughness = 0.29;
        m.metalness = 0.72;
        m.envMapIntensity = 1.5;
      } else if (/tyre|rubber/i.test(m.name)) {
        m.color.set(0x1b1b1c);
        m.roughness = 0.82;
        m.normalScale.setScalar(0.37);
      } else if (/lens|lamp/i.test(m.name)) m.roughness = 0.14;
      else if (/trim|charcoal|grille/i.test(m.name)) {
        m.roughness = 0.54;
        m.metalness = 0.16;
      } else if (/instrument_light/i.test(m.name)) {
        m.color.set(0xffe6b2);
        m.roughness = 0.23;
      }
    }
  });
  for (const original of paintwork.keys()) original.dispose();
}

export class VehiclePresentation {
  private ghostMaterials = new WeakMap<T.Group, T.Material[]>();
  gear?: RunningGear;
  private contact?: ContactShadow;
  private finish?: StageFinish;

  attach(root: T.Group) {
    this.contact = new ContactShadow();
    root.add(this.contact.mesh);
  }
  prepareFinish(...args: ConstructorParameters<typeof StageFinish>) {
    this.finish = new StageFinish(...args);
    return this.finish;
  }
  get halfWidth() {
    return Math.abs(this.gear?.wheels[0]?.x || 0.85);
  }
  get axle() {
    return Math.abs(this.gear?.wheels[0]?.z || 1.33);
  }
  detach() {
    this.gear = undefined;
  }
  finishCar(model: T.Group) {
    finishMaterials(model, this.finish);
    this.gear = undefined;
    const pivots: T.Object3D[] = [];
    model.traverse((o) => {
      if (/^wheel_(front|rear)_(left|right)$/.test(o.name)) pivots.push(o);
    });
    const hero = !!model.getObjectByName("approved_impreza");
    if (
      pivots.length !== 4 ||
      (!hero && !model.children.some((o) => /^vehicle_[0-7]$/.test(o.name)))
    )
      return false;
    this.gear = new RunningGear(model, pivots, hero);
    const coated = new Set<T.MeshStandardMaterial>();
    model.traverse((o) => {
      if (
        !(o instanceof T.Mesh) ||
        !(o.material instanceof T.MeshStandardMaterial)
      )
        return;
      const rim = o.name === "rolling-rim";
      if ((rim || o.material.name === "tyre") && !coated.has(o.material)) {
        this.finish?.bindWheel(o.material, rim);
        coated.add(o.material);
      }
    });
    this.finish?.setAxle(Math.abs(this.gear.wheels[0].z));
    return true;
  }

  recover() {
    this.gear?.reset();
  }
  resetFilm() {
    this.finish?.film.reset();
  }
  projectShadow(w: RallyWorld, surface?: (x: number, z: number) => number) {
    const p = w.vehicle.position;
    if (this.contact) {
      // The service pad is level. In the race project the patch onto the hill.
      const level = w.mode === "garage";

      const side = this.halfWidth,
        axle = this.axle;
      if (level || !surface)
        this.contact.place(
          w.vehicle,
          surface?.(p.x, p.z) ?? w.roadHeightAt(p.x, p.z),
          0,
          0,
          side,
          axle,
        );
      else this.contact.sample(w.vehicle, side, axle, surface);
      // Diffuse skies soften the contact patch without detaching the tyres.
      if (w.selection?.weather === "fog" || w.selection?.weather === "snow")
        this.contact.mesh.material.opacity *= 0.83;
      else if (w.selection?.weather === "rain")
        this.contact.mesh.material.opacity *= 0.91;
    }
  }
  updateFinish(
    lightTime: number,
    bladeTime: number,
    dt: number,
    driving: boolean,
    speed: number,
    slip: number,
    sound: Pick<SeasonalSound, "shoulder" | "wet">,
    airborne: boolean,
    garage = false,
  ) {
    this.finish?.setTime(lightTime, bladeTime, garage);
    if (driving)
      this.finish?.film.advance(
        dt,
        speed,
        slip,
        sound.shoulder,
        sound.wet,
        airborne,
      );
  }
  update(
    w: RallyWorld,
    dt: number,
    steer: number,
    hand: boolean,
    shoulder: boolean,
  ) {
    const p = w.vehicle.position;
    this.gear?.update(
      w,
      dt,
      steer,
      hand,
      w.inFlight,
      shoulder,
      this.contact?.heights,
    );
    const ghost = w.ghostCar;
    if (ghost?.visible) {
      const opacity =
        0.3 *
        T.MathUtils.smoothstep(ghost.position.distanceToSquared(p), 0.75, 21);
      if (ghost.userData.fade !== opacity) {
        let materials = this.ghostMaterials.get(ghost);
        if (!materials) {
          const list: T.Material[] = [];
          ghost.traverse((o) => {
            if (!(o instanceof T.Mesh)) return;
            if (Array.isArray(o.material)) list.push(...o.material);
            else list.push(o.material);
          });
          this.ghostMaterials.set(ghost, list);
          materials = list;
        }
        for (const material of materials) material.opacity = opacity;
        ghost.userData.fade = opacity;
      }
      if (!opacity) ghost.visible = false;
    }
  }
  clear() {
    this.contact = undefined;
    this.finish?.dispose();
    this.finish = undefined;

    this.gear = undefined;
  }
}
