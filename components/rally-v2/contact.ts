import * as T from "three";

// The footprint lives in XZ, just like the axle centres. Project the car's
// forward vector onto the road, so yaw never depends on Euler decomposition.
export class ContactShadow {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  private forward = new T.Vector3();
  private right = new T.Vector3();
  private normal = new T.Vector3();
  private basis = new T.Matrix4();

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    // The four small contact patches are centred at ±0.85 and ±1.33.
    // Keep the penumbra compact so it doesn't look like a second rotating car.
    const spot = (
      x: number,
      y: number,
      w: number,
      h: number,
      alpha: number,
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(w, h);
      const g = ctx.createRadialGradient(0, 0, 0.22, 0, 0, 1);
      g.addColorStop(0, `rgba(9,7,6,${alpha})`);
      g.addColorStop(0.6, `rgba(11,9,8,${alpha * 0.72})`);
      g.addColorStop(1, "rgba(11,9,8,0)");
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    };
    spot(64, 64, 54, 62, 0.65);
    for (const side of [-1, 1]) {
      spot(64, 64 + side * 21, 42, 34, 0.97);
      for (const axle of [-1, 1])
        spot(64 + side * 27.2, 64 + axle * 26.6, 9.5, 8.5, 1);
    }
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(4, 6.4).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(canvas),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.mesh.name = "tyre-contact";
    this.mesh.renderOrder = 2;
  }
  place(
    car: T.Object3D,
    ground: number,
    slopeX: number,
    slopeZ: number,
    side: number,
    axle: number,
  ) {
    const p = car.position,
      m = this.mesh;
    this.normal.set(-slopeX, 1, -slopeZ).normalize();
    this.forward.set(0, 0, 1).applyQuaternion(car.quaternion);
    this.right.crossVectors(this.normal, this.forward).normalize();
    this.forward.crossVectors(this.right, this.normal);
    m.quaternion.setFromRotationMatrix(
      this.basis.makeBasis(this.right, this.normal, this.forward),
    );
    m.scale.set(side / 0.85, 1, axle / 1.33);
    m.position.set(p.x, ground + 0.036, p.z);
    m.material.opacity =
      0.96 - Math.min(0.58, Math.max(0, p.y - ground - 0.08) * 0.21);
  }
}
