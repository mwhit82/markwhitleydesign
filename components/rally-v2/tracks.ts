import * as T from "three";
import { courseScale, type StageSelection } from "../rally-core/stages";

// One continuous pair of tyre ribbons per stage. Only upload the newly driven
// segment. On very long excursions the oldest section is reused in place.
// Five seconds at the 60 Hz presentation cap, plus a little headroom.
const capacity = 320;
const life = 5;
export class WheelTracks {
  // Low-frequency darkening is independent of the short-lived tread.
  // One byte per cell, uploaded at most eight times per second.
  private bed = new Uint8Array(256 * 256);
  readonly wear = new T.DataTexture(this.bed, 256, 256, T.RedFormat);
  private dirty = false;
  private nextUpload = 0;
  private extent = 1;
  private muddy = false;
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
  // The two tyres share a sparse history of one-metre ground cells. Store
  // contact time separately from the five-second visual fade.
  private contacts = new Map<number, { time: number; strength: number }>();
  private nextPrune = 0;
  private lastWidth = 0;
  private loose: boolean;
  private tint: T.Color;
  private width: number;
  private opacity: number;
  constructor(
    selection: StageSelection,
    private height: (x: number, z: number) => number,
  ) {
    this.wear.minFilter = this.wear.magFilter = T.LinearFilter;
    this.wear.needsUpdate = true;
    this.extent = courseScale(selection);
    this.muddy = selection.weather === "rain";
    const snow = selection.stage === "alpine" || selection.weather === "snow",
      sand = selection.stage === "desert",
      wet = selection.weather === "rain";
    this.loose = snow || selection.stage !== "mountain";
    const shoulder = new T.Color(
      snow ? 0xe4f4ff : wet ? 0x745442 : sand ? 0xffb977 : 0xc59b72,
    );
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
    // Pack tread, churned soil and displaced stones into one texture lookup.
    const rows = 256;
    const tread = new Uint8Array(64 * rows * 4);
    let seed = 26;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < 64; x++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        const random = (seed >>> 0) / 4294967296;
        const d = Math.abs(x - 31.5) / 32;
        const ridge = (y + d * 18) % 16 < 4;
        const edge =
          d +
          0.046 * Math.sin((y * Math.PI) / 16 + (x < 32 ? 2 : 0)) +
          0.13 * (random - 0.5);
        const contact =
          (1 - T.MathUtils.smoothstep(d, 0.25, 0.48)) *
          (0.72 + 0.28 * random) *
          (ridge ? 0.54 : 1);
        const bank =
          T.MathUtils.smoothstep(edge, 0.36, 0.55) *
          (1 - T.MathUtils.smoothstep(edge, 0.56, 0.97));
        const grit = snow ? 0.48 + 0.52 * random : random ** 3;
        const smear =
          (1 - T.MathUtils.smoothstep(edge, 0.18, 0.68)) *
          (0.55 + 0.45 * random);
        const i = (x + y * 64) * 4;
        tread[i] = Math.round(255 * contact);
        tread[i + 1] = Math.round(255 * smear);
        tread[i + 2] = this.loose ? Math.round(255 * bank * grit) : 0;
        tread[i + 3] = 255;
      }
    const texture = new T.DataTexture(tread, 64, rows);
    texture.wrapT = T.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    this.mesh.material.map = texture;
    // Age the ribbons in the vertex shader. Only new wheel contacts need uploads.
    this.mesh.material.onBeforeCompile = (shader) => {
      shader.uniforms.markTime = this.clock;
      shader.uniforms.edgeTint = { value: shoulder };
      shader.uniforms.trackTint = { value: this.tint };
      // Vertex colour carries lateral slip, previous passes and contact
      // opacity. Blend colours before fog so the road and its ruts match.
      shader.fragmentShader =
        "uniform vec3 edgeTint, trackTint;\n" +
        shader.fragmentShader.replace("#include <map_fragment>", "").replace(
          "#include <color_fragment>",
          `vec3 marks = texture2D(map, vMapUv).rgb;
           float churn = vColor.r;
           float worn = vColor.g;
           float rut = mix(marks.r, marks.g, churn) * (1.0 + .45*worn);
           float bank = marks.b * (.48 + 1.35*churn + .32*worn);
           float coverage = rut + bank;
           diffuseColor.rgb = mix(trackTint, edgeTint, bank / max(.001,coverage));
           diffuseColor.a *= min(.75, coverage * vColor.a);`,
        );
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
    this.bed.fill(0);
    this.dirty = false;
    this.nextUpload = 0;
    this.wear.needsUpdate = true;
    this.contacts.clear();
    this.nextPrune = 0;
    this.clearMarks();
  }
  private clearMarks() {
    this.lastMark = 0;
    this.count = 0;
    this.length = 0;
    this.disconnect();
    this.mesh.geometry.setDrawRange(0, 0);
  }
  advance(dt: number) {
    this.clock.value += dt;
    if (this.dirty && this.clock.value >= this.nextUpload) {
      this.nextUpload = this.clock.value + 0.125;
      this.wear.needsUpdate = true;
      this.dirty = false;
    }
    if (this.count && this.clock.value - this.lastMark >= life)
      this.clearMarks();
    if (this.clock.value >= this.nextPrune) {
      for (const [key, cell] of this.contacts)
        if (this.clock.value - cell.time >= 30) this.contacts.delete(key);
      this.nextPrune = this.clock.value + 5;
    }
  }
  disconnect() {
    this.connected = false;
  }
  private compact(x: number, z: number, churn: number, edge: number) {
    const col = Math.floor(128 + (256 * x) / (170 * this.extent));
    const row = Math.floor(128 - (256 * z) / (160 * this.extent));
    if (col < 1 || row < 1 || col > 254 || row > 254) return;
    const i = row * 256 + col;
    const load = 17 + 32 * churn + (this.muddy ? 16 + 60 * edge : 0);
    this.bed[i] = Math.min(255, this.bed[i] + load);
    for (let j = -1; j <= 1; j += 2) {
      this.bed[i + j] = Math.min(255, this.bed[i + j] + load * 0.24);
      this.bed[i + j * 256] = Math.min(
        255,
        this.bed[i + j * 256] + load * 0.24,
      );
    }
    this.dirty = true;
  }
  private pass(x: number, z: number) {
    const key = Math.floor(x) * 65536 + Math.floor(z);
    const now = this.clock.value;
    const cell = this.contacts.get(key);
    if (!cell) {
      this.contacts.set(key, { time: now, strength: 0 });
      return 0;
    }
    const age = now - cell.time;
    // Multiple samples inside the same cell only count as one pass.
    if (age > 0.6)
      cell.strength =
        Math.min(1, cell.strength + 0.42) * Math.max(0, 1 - age / 30);
    cell.time = now;
    return cell.strength;
  }
  update(
    p: T.Vector3,
    angle: number,
    slip: number,
    submerged = false,
    edge = 0,
  ) {
    if (submerged) {
      this.disconnect();
      return;
    }
    const distance = p.distanceTo(this.previous);
    if (this.connected && distance < 0.65) return;
    const churn = T.MathUtils.smoothstep(Math.abs(slip), 0.6, 8);
    const width = this.width * (2.1 + churn * (this.loose ? 1.45 : 0.65));
    if (this.connected && distance < 4) {
      const start = (this.count++ % capacity) * 8;
      this.lastMark = this.clock.value;
      const alpha = Math.min(0.59, this.opacity + Math.min(0.31, slip * 0.052));
      const dx = Math.cos(angle),
        dz = -Math.sin(angle);
      this.compact(p.x - dx, p.z - dz, churn, edge);
      this.compact(p.x + dx, p.z + dz, churn, edge);
      const left = this.pass(p.x - dx, p.z - dz);
      const right = this.pass(p.x + dx, p.z + dz);
      for (let j = 0; j < 8; j++) {
        const rear = (j & 2) === 0,
          pos = rear ? this.previous : p,
          yaw = rear ? this.heading : angle;
        const side =
          (j < 4 ? -1 : 1) +
          (j % 2 === 0 ? -1 : 1) * (rear ? this.lastWidth : width);
        const x = pos.x + Math.cos(yaw) * side,
          z = pos.z - Math.sin(yaw) * side;
        const y = this.height(x, z) + 0.029;
        this.uv.setXY(
          start + j,
          j % 2,
          (this.length + (rear ? 0 : distance)) * 0.33,
        );
        this.born.setX(start + j, this.clock.value);
        this.positions.setXYZ(start + j, x, y, z);
        this.colors.setXYZW(start + j, churn, j < 4 ? left : right, 0, alpha);
      }
      this.length += distance;
      for (const attr of [this.colors, this.positions, this.uv, this.born]) {
        attr.addUpdateRange(start * attr.itemSize, 8 * attr.itemSize);
        attr.needsUpdate = true;
      }
      this.mesh.geometry.setDrawRange(0, Math.min(capacity, this.count) * 12);
    }
    this.lastWidth = width;
    this.previous.copy(p);
    this.heading = angle;
    this.connected = true;
  }
}
