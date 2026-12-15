import * as T from "three";
import { type StageSelection } from "../rally-core/stages";
import { rampHeight } from "../rally-core/jumps";
export { rampHeight, elevationPose } from "../rally-core/jumps";
function panel(text: string, color: string, width = 14) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const p = canvas.getContext("2d")!;
  p.fillStyle = color;
  p.fillRect(0, 0, 512, 96);
  p.fillStyle = "#fff0d5";
  p.font = "italic 900 42px sans-serif";
  p.textAlign = "center";
  p.fillText(text, 256, 64);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.PlaneGeometry(width, 2.2),
    new T.MeshStandardMaterial({
      map: texture,
      side: T.DoubleSide,
      roughness: 0.9,
    }),
  );
}
export class StageScenery {
  group = new T.Group();
  private birds: T.InstancedMesh | null = null;
  private object = new T.Object3D();
  private clock = 0;
  constructor(
    selection: StageSelection,
    points: T.Vector3[],
    reserved: (x: number, z: number) => boolean,
  ) {
    this.group.name = "stage-scenery";
    const mat = (color: string) =>
      new T.MeshStandardMaterial({ color, roughness: 0.9 });
    const box = (
      w: number,
      h: number,
      d: number,
      color: string,
      x: number,
      y: number,
      z: number,
      parent = this.group,
    ) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color));
      m.position.set(x, y, z);
      m.receiveShadow = true;
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    for (const [j, index] of bridgeIndices(points, reserved).entries()) {
      const p = points[index],
        next = points[index + 1],
        bridge = new T.Group();
      bridge.name = "sponsor-gantry";
      bridge.position.copy(p);
      bridge.rotation.y = Math.atan2(next.x - p.x, next.z - p.z);
      this.group.add(bridge);
      box(
        17,
        0.7,
        3.2,
        selection.stage === "desert" ? "#bd9169" : "#84918a",
        0,
        5.3,
        0,
        bridge,
      );
      for (const x of [-7.8, 7.8])
        box(0.8, 5.2, 2.8, "#7a8278", x, 2.5, 0, bridge);
      for (const z of [-1.65, 1.65]) {
        const ad = panel(
          j ? "TURBO • MOTOR OIL" : "APEX • RALLY TYRES",
          j ? "#35789d" : "#c65437",
        );
        ad.position.set(0, 6.1, z);
        bridge.add(ad);
      }
    }
    this.birds = new T.InstancedMesh(
      new T.ConeGeometry(0.4, 1.3, 3),
      mat(
        selection.stage === "alpine"
          ? "#f0eadd"
          : selection.stage === "desert"
            ? "#5c4939"
            : "#344e48",
      ),
      16,
    );
    this.birds.frustumCulled = false;
    this.group.add(this.birds);
    this.update(0, false);
  }
  private flock?: { anchor: T.Vector3; elapsed: number }[];
  update(dt: number, reduced: boolean, car?: T.Vector3, points?: T.Vector3[]) {
    this.clock += dt;
    if (!this.birds) return;
    if (car && points) {
      this.birds.visible = !reduced;
      if (reduced) return;
      this.flock ??= Array.from({ length: 8 }, (_, i) => {
        const sample = 38 + Math.floor(i / 2) * 156;
        const anchor = points[sample].clone(),
          direction = points[sample + 1].clone().sub(anchor).normalize();
        anchor.x += direction.z * (6.8 + (i % 2));
        anchor.z -= direction.x * (6.8 + (i % 2));
        return { anchor, elapsed: 0 };
      });
      for (let i = 0; i < this.flock.length; i++) {
        const bird = this.flock[i],
          a = bird.anchor;
        if (bird.elapsed > 0 || a.distanceToSquared(car) < 225)
          bird.elapsed += dt;
        if (bird.elapsed > 7 && a.distanceToSquared(car) > 70 * 70)
          bird.elapsed = 0;
        const t = bird.elapsed;
        const yaw = i * 2.85,
          fly = Math.min(1, t * 1.2);
        for (const side of [-1, 1]) {
          this.object.position.set(
            a.x + Math.sin(yaw) * t * 5 + side * 0.26 * Math.cos(yaw),
            0.48 + t * 3.6,
            a.z + Math.cos(yaw) * t * 5 - side * 0.26 * Math.sin(yaw),
          );
          this.object.rotation.set(
            0,
            yaw,
            side * (1.3 + fly * Math.sin(t * 17 + i) * 0.7),
          );
          this.object.scale.setScalar(t > 6 ? 0 : 0.5);
          this.object.updateMatrix();
          this.birds.setMatrixAt(
            i * 2 + (side === 1 ? 1 : 0),
            this.object.matrix,
          );
        }
      }
      this.birds.instanceMatrix.needsUpdate = true;
      return;
    }
    for (let i = 0; i < 8; i++)
      for (const side of [-1, 1]) {
        const t = this.clock * 0.12 + i * 2.3,
          x = Math.sin(t) * 50,
          z = Math.cos(t * 0.83 + i) * 48;
        this.object.position.set(x + side * 0.4, 10 + (i % 3) * 2, z);
        this.object.rotation.set(
          0,
          t,
          side * (reduced ? 0.3 : 0.3 + Math.sin(this.clock * 5 + i) * 0.45),
        );
        this.object.scale.set(0.7, 0.7, 0.18);
        this.object.updateMatrix();
        this.birds.setMatrixAt(
          i * 2 + (side === 1 ? 1 : 0),
          this.object.matrix,
        );
      }
    this.birds.instanceMatrix.needsUpdate = true;
  }
}

/** Supports must clear every road segment, not just the road beneath the deck. */
export function bridgeIndices(
  points: T.Vector3[],
  reserved: (x: number, z: number) => boolean,
) {
  const chosen: number[] = [];
  for (const preferred of [235, 445]) {
    const candidates = Array.from({ length: 490 }, (_, i) => i + 80).sort(
      (a, b) => Math.abs(a - preferred) - Math.abs(b - preferred),
    );
    const index = candidates.find((i) => {
      if (chosen.some((n) => Math.abs(n - i) < 90) || rampHeight(i) > 0)
        return false;
      const p = points[i],
        direction = points[i + 4]
          .clone()
          .sub(points[i - 4])
          .normalize();
      const before = p
          .clone()
          .sub(points[i - 10])
          .normalize(),
        after = points[i + 10].clone().sub(p).normalize();
      if (before.dot(after) < 0.97 || reserved(p.x, p.z)) return false;
      return [-1, 1].every((side) => {
        const x = p.x + direction.z * 7.8 * side,
          z = p.z - direction.x * 7.8 * side;
        return (
          !reserved(x, z) &&
          points.every((q) => Math.hypot(q.x - x, q.z - z) > 6.9)
        );
      });
    });
    if (index !== undefined) chosen.push(index);
  }
  return chosen;
}
