import * as T from "three";
import type { StageSelection } from "../rally/stages";

// One continuous pair of tyre ribbons per stage. Only upload the newly driven
// segment. On very long excursions the oldest section is reused in place.
// Five seconds at the 60 Hz presentation cap, plus a little headroom.
const capacity = 320;
const life = 5;
export class WheelTracks {
  private positions = new T.BufferAttribute(
    new Float32Array(capacity * 8 * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  private colors = new T.BufferAttribute(
    new Float32Array(capacity * 8 * 4),
    4,
  ).setUsage(T.DynamicDrawUsage);
  private born = new T.BufferAttribute(
    new Float32Array(capacity * 8),
    1,
  ).setUsage(T.DynamicDrawUsage);
  private clock = { value: 0 };
  private lastMark = 0;
  private previous = new T.Vector3();
  private heading = 0;
  private length = 0;
  private uv = new T.BufferAttribute(
    new Float32Array(capacity * 8 * 2),
    2,
  ).setUsage(T.DynamicDrawUsage);
  private connected = false;
  private count = 0;
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private tint: T.Color;
  private width: number;
  private opacity: number;
  constructor(
    selection: StageSelection,
    private height: (x: number, z: number) => number,
  ) {
    const snow = selection.stage === "alpine" || selection.weather === "snow",
      sand = selection.stage === "desert",
      wet = selection.weather === "rain";
    this.tint = new T.Color(snow ? 0x58738c : sand ? 0x9a502c : 0x302720);
    this.width = snow ? 0.24 : sand ? 0.21 : 0.165;
    this.opacity = snow
      ? 0.36
      : sand
        ? 0.26
        : wet
          ? 0.27
          : selection.stage === "mountain"
            ? 0.04
            : 0.18;
    const geo = new T.BufferGeometry(),
      indices = [];
    for (let i = 0; i < capacity * 8; i += 4)
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    geo.setIndex(indices);
    geo.setAttribute("markBorn", this.born);
    geo.setAttribute("uv", this.uv);
    geo.setAttribute("position", this.positions);
    geo.setAttribute("color", this.colors);
    this.mesh = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const tread = new Uint8Array(64 * 64 * 4);
    let seed = 26;
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        const d = Math.abs(x - 31.5) / 32,
          ridge = (y + d * 8) % 16 < 4;
        const grain = 0.71 + (0.29 * (seed >>> 0)) / 4294967296;
        const strength =
          (1 - T.MathUtils.smoothstep(d, 0.58, 1)) * grain * (ridge ? 0.58 : 1);
        const i = (x + y * 64) * 4;
        const tint = d > 0.67 && snow ? 245 : 155;
        tread.set([tint, tint, tint, Math.round(255 * strength)], i);
      }
    const texture = new T.DataTexture(tread, 64, 64);
    texture.wrapT = T.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    this.mesh.material.map = texture;
    // Age the ribbons in the vertex shader. Only new wheel contacts need uploads.
    this.mesh.material.onBeforeCompile = (shader) => {
      shader.uniforms.markTime = this.clock;
      shader.vertexShader =
        "attribute float markBorn;\nuniform float markTime;\n" +
        shader.vertexShader.replace(
          "#include <color_vertex>",
          `#include <color_vertex>
         vColor.a *= 1.0 - smoothstep(2.5, ${life.toFixed(1)}, markTime - markBorn);`,
        );
    };
    this.mesh.material.forceSinglePass = true;
    this.mesh.name = "seasonal-tyre-marks";
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.reset();
  }
  reset() {
    this.clock.value = 0;
    this.lastMark = 0;
    this.count = 0;
    this.length = 0;
    this.disconnect();
    this.mesh.geometry.setDrawRange(0, 0);
  }
  advance(dt: number) {
    this.clock.value += dt;
    if (this.count && this.clock.value - this.lastMark >= life) this.reset();
  }
  disconnect() {
    this.connected = false;
  }
  update(p: T.Vector3, angle: number, slip: number) {
    const distance = p.distanceTo(this.previous);
    if (this.connected && distance < 0.65) return;
    if (this.connected && distance < 4) {
      const start = (this.count++ % capacity) * 8;
      this.lastMark = this.clock.value;
      const alpha = Math.min(0.59, this.opacity + Math.min(0.31, slip * 0.052));
      for (let j = 0; j < 8; j++) {
        const rear = (j & 2) === 0,
          pos = rear ? this.previous : p,
          yaw = rear ? this.heading : angle;
        const side = (j < 4 ? -1 : 1) + (j % 2 === 0 ? -1 : 1) * this.width;
        const x = pos.x + Math.cos(yaw) * side,
          z = pos.z - Math.sin(yaw) * side;
        const y = Math.max(0.065, this.height(x, z) + 0.029);
        this.uv.setXY(
          start + j,
          j % 2,
          (this.length + (rear ? 0 : distance)) * 1.32,
        );
        this.born.setX(start + j, this.clock.value);
        this.positions.setXYZ(start + j, x, y, z);
        this.colors.setXYZW(
          start + j,
          this.tint.r,
          this.tint.g,
          this.tint.b,
          alpha,
        );
      }
      this.length += distance;
      for (const attr of [this.colors, this.positions, this.uv, this.born]) {
        attr.addUpdateRange(start * attr.itemSize, 8 * attr.itemSize);
        attr.needsUpdate = true;
      }
      this.mesh.geometry.setDrawRange(0, Math.min(capacity, this.count) * 12);
    }
    this.previous.copy(p);
    this.heading = angle;
    this.connected = true;
  }
}
