import { extraVerge, roadHalfWidth } from "../rally-core/course-width";
import * as T from "three";
import {
  courseScale,
  stageDefinition,
  type StageSelection,
} from "../rally-core/stages";
import { roadRelief } from "../rally-core/road-relief";
import type { Ramp } from "../rally-core/jumps";
import type { SeasonalPresentation } from "./presentation";

export function* buildRoad(
  root: T.Group,
  selection: StageSelection,
  points: T.Vector3[],
  ramps: Ramp[],
  presentation: Pick<SeasonalPresentation, "paintSeasonal" | "paint">,
  mobile: boolean,
  lean: boolean,
  maxAnisotropy: number,
) {
  const extent = courseScale(selection);
  const stage = stageDefinition(selection);
  // A single stamped surface cannot fold over itself at tight bends, unlike the old ribbon triangles.
  const canvas = document.createElement("canvas");
  const roadSize = mobile && lean ? 1024 : 2048;
  canvas.width = canvas.height = roadSize;
  const paint = canvas.getContext("2d");
  if (!paint) throw new Error("Track texture could not be created");
  paint.scale(roadSize / (170 * extent), roadSize / (160 * extent));
  paint.translate(85 * extent, 80 * extent);
  if (!(yield* presentation.paintSeasonal(paint, points, selection))) {
    paint.lineJoin = "round";
    paint.lineCap = "round";
    paint.beginPath();
    points.forEach((p, i) => {
      if (i === 0) paint.moveTo(p.x, p.z);
      else paint.lineTo(p.x, p.z);
    });
    // Feather the shoulder outwards from the same edge used by the grip model.
    paint.strokeStyle = stage.ground;
    for (let width = 21; width >= 13; width -= 0.7) {
      paint.globalAlpha = 0.06;
      paint.lineWidth = width + 2 * extraVerge;
      paint.stroke();
    }
    paint.strokeStyle = stage.edge;
    for (let width = 15; width >= 11.4; width -= 0.45) {
      paint.globalAlpha = 0.09;
      paint.lineWidth = width + 2 * extraVerge;
      paint.stroke();
    }
    paint.globalAlpha = 1;
    paint.strokeStyle = stage.road;
    paint.lineWidth = 2 * roadHalfWidth;
    paint.stroke();

    for (let i = 0; i < points.length - 1; i += 2) {
      const p = points[i],
        q = points[i + 1],
        a = Math.atan2(q.x - p.x, q.z - p.z);
      for (const side of [-1, 1]) {
        const d = roadHalfWidth + (Math.sin(i * 17) * 0.5 + 0.5) * 2;
        paint.fillStyle = stage.ground;
        paint.globalAlpha = 0.58;
        paint.beginPath();
        paint.ellipse(
          p.x + Math.cos(a) * side * d,
          p.z - Math.sin(a) * side * d,
          0.3 + (i % 5) * 0.17,
          0.55,
          a,
          0,
          Math.PI * 2,
        );
        paint.fill();
      }
    }
    paint.globalAlpha = 1;
    paint.globalCompositeOperation = "source-atop";
    paint.fillStyle = "#69583b28";
    let grain = 37;
    for (let i = 0; i < 14000; i++) {
      grain = (grain * 16807) % 2147483647;
      const x = (grain / 2147483647 - 0.5) * 170;
      grain = (grain * 16807) % 2147483647;
      const z = (grain / 2147483647 - 0.5) * 160;
      paint.fillRect(x, z, 0.13, 0.1);
    }
    presentation?.paint(paint, points, selection);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = Math.min(mobile ? 2 : 4, maxAnisotropy);
  const relief = roadRelief(points, ramps, extent, roadHalfWidth);
  const roadGeometry = relief?.road ?? new T.PlaneGeometry(170, 160);
  if (relief?.earth.attributes.position) {
    const terrain = new T.Mesh(
      relief.earth,
      new T.MeshStandardMaterial({ color: stage.ground, roughness: 1 }),
    );
    terrain.name = "jump-earth";
    terrain.rotation.x = -Math.PI / 2;
    terrain.receiveShadow = true;
    root.add(terrain);
  }
  const road = new T.Mesh(
    roadGeometry,
    new T.MeshStandardMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.015,
      roughness: selection.weather === "rain" ? 0.35 : 1,
    }),
  );
  road.renderOrder = -10; // Transparent road first, then decals/weather and ghosts.
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.04;
  road.receiveShadow = true;
  road.updateMatrixWorld(true);
  root.add(road);
  return { road, relief };
}
