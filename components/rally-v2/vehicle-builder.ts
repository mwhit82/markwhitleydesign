import * as T from "three";
import { cars } from "../rally-core/data";
import { lighting } from "../rally-core/conditions";
import type { RallyWorld } from "./world";
import { VehicleVisual } from "./vehicle-visual";

type Builder = Pick<RallyWorld, "meshes" | "selection" | "selected">;

// The local car supplies lights for both models and stays usable if the GLB fails.
export function buildLocalCar(world: Builder) {
  const vehicle = new T.Group(),
    brakeLamps: T.Mesh[] = [],
    brakeHalos: T.Sprite[] = [];
  const c = cars[world.selected];
  const compact = ["golf", "peugeot", "clio"].includes(c.shape);
  const bodyLength = compact ? 3.65 : c.shape === "sierra" ? 4.5 : 4.1;
  world.meshes.box(2.15, 0.8, bodyLength, c.color, 0, 0.95, 0, vehicle);
  world.meshes.box(
    1.8,
    0.8,
    compact || c.shape === "hatch" ? 2.25 : 1.9,
    c.color,
    0,
    1.65,
    -0.25,
    vehicle,
  );
  if (c.shape === "golf")
    world.meshes.box(1.9, 0.17, 0.12, "#d73529", 0, 0.98, 1.88, vehicle);
  if (c.shape === "peugeot")
    for (const x of [-1.08, 1.08])
      world.meshes.box(0.12, 0.24, 3.4, "#303632", x, 0.78, 0, vehicle);
  if (c.shape === "clio")
    world.meshes.box(1.5, 0.12, 0.2, c.accent, 0, 0.74, 1.88, vehicle);
  if (c.shape === "sierra")
    world.meshes.box(2.25, 0.16, 0.5, c.accent, 0, 1.58, -2.05, vehicle);
  world.meshes.box(1.83, 0.52, 1.5, "#344b50", 0, 1.67, -0.12, vehicle);
  world.meshes.box(1.82, 0.18, 1.6, c.color, 0, 2, -0.12, vehicle);
  world.meshes.box(
    0.44,
    0.05,
    bodyLength - 0.2,
    c.accent,
    -0.53,
    1.38,
    0,
    vehicle,
  );
  world.meshes.box(
    0.44,
    0.05,
    bodyLength - 0.2,
    c.accent,
    0.53,
    1.38,
    0,
    vehicle,
  );
  world.meshes.box(1.5, 0.14, 0.5, c.color, 0, 1.47, 1.08, vehicle);
  world.meshes.box(1.1, 0.13, 0.12, "#243b39", 0, 1.5, 1.31, vehicle);
  world.meshes.box(
    2.2,
    0.17,
    0.5,
    c.accent,
    0,
    c.shape === "wing" ? 2.05 : 1.45,
    -1.85,
    vehicle,
  );
  if (c.shape === "wing")
    for (const x of [-0.7, 0.7])
      world.meshes.box(0.12, 0.65, 0.15, c.color, x, 1.72, -1.85, vehicle);
  const lamps = lighting(world.selection).lamps;
  for (const x of [-0.7, 0.7]) {
    const front = world.meshes.box(
        0.55,
        0.25,
        0.08,
        "#fff1b8",
        x,
        1.05,
        bodyLength / 2 + 0.03,
        vehicle,
      ),
      rear = world.meshes.box(
        0.5,
        0.2,
        0.09,
        "#b93625",
        x,
        1.05,
        -bodyLength / 2 - 0.03,
        vehicle,
      );
    brakeLamps.push(rear);
    for (const [mesh, color] of [
      [front, "#fff1b8"],
      [rear, "#b93625"],
    ] as const) {
      const m = mesh.material as T.MeshStandardMaterial;
      m.emissive.set(color);
      m.emissiveIntensity = lamps ? 1.5 : 0;
    }
    if (lamps) {
      const light = new T.SpotLight("#fff0cf", lamps, 28, Math.PI / 5, 0.65, 1);
      light.position.set(x, 1.2, 2.1);
      light.target.position.set(x, 0.05, 18);
      light.castShadow = false;
      vehicle.add(light, light.target);
    }
  }
  for (const x of [-1.08, 1.08])
    for (const z of [-1.3, 1.3]) {
      const wheel = new T.Mesh(
        new T.CylinderGeometry(0.52, 0.52, 0.42, 12),
        world.meshes.material("#303530"),
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.54, z);
      wheel.castShadow = true;
      vehicle.add(wheel);
      const hub = new T.Mesh(
        new T.CylinderGeometry(0.29, 0.29, 0.44, 10),
        world.meshes.material("#d8c88f"),
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      vehicle.add(hub);
    }
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 32;
  const gp = glowCanvas.getContext("2d")!;
  const gradient = gp.createRadialGradient(16, 16, 1, 16, 16, 16);
  gradient.addColorStop(0, "rgba(255,80,50,.8)");
  gradient.addColorStop(1, "rgba(255,30,10,0)");
  gp.fillStyle = gradient;
  gp.fillRect(0, 0, 32, 32);
  const glowTexture = new T.CanvasTexture(glowCanvas);
  for (const rear of brakeLamps) {
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: glowTexture,
        color: "#ff4935",
        transparent: true,
        depthWrite: false,
        opacity: 0,
      }),
    );
    halo.name = "brake-halo";
    halo.position.copy(rear.position);
    halo.position.z -= 0.08;
    halo.scale.set(1.6, 1.6, 1);
    vehicle.add(halo);
    brakeHalos.push(halo);
  }
  return { vehicle, brakeLamps, brakeHalos };
}

export function bindDetailedCar(
  model: T.Group,
  fallback: T.Group,
  finish?: (model: T.Group) => void,
) {
  const visual = new VehicleVisual(model).bind();
  const effects = transferCarEffects(model, fallback);
  // The running gear mounts the lights on the sprung body. Roll back the
  // transfer if a malformed model cannot be finished.
  try {
    finish?.(model);
  } catch (error) {
    for (const effect of effects) fallback.add(effect);
    throw error;
  }
  return visual;
}

function transferCarEffects(model: T.Group, fallback: T.Group) {
  // Keep the existing effects and light positions in the unchanged gameplay coordinate system.
  const keep = fallback.children.filter(
    (o) =>
      o instanceof T.Light ||
      o.name === "car-mud" ||
      o.name === "car-snow" ||
      o.name === "brake-halo" ||
      fallback.children.some((l) => l instanceof T.SpotLight && l.target === o),
  );
  for (const o of keep) {
    o.removeFromParent();
    model.add(o);
  }
  model.position.copy(fallback.position);
  model.quaternion.copy(fallback.quaternion);
  return keep;
}
