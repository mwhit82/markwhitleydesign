import { moduleUrl } from "./rally-test-loader.mjs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const load = async (n) =>
  import(await moduleUrl(resolve("components/" + n + ".ts")));
const { Crest, Relief } = await load("rally-v2/crest"),
  { trackNames, stagePoints } = await load("rally-core/stages"),
  { selectRamps } = await load("rally-core/jumps"),
  { roadRelief } = await load("rally-core/road-relief");
let jumps = 0,
  runs = 0,
  air = 0,
  slow = 0,
  landed = 0,
  high = 0,
  worst = 0,
  step = 0;
for (const stage of ["forest", "desert", "mountain", "alpine"])
  for (const [i] of trackNames[stage].entries())
    for (const reverse of [false, true]) {
      const sel = { stage, track: i + 1, weather: "clear", reverse },
        pts = stagePoints(sel),
        ramps = selectRamps(pts, sel);
      if (!ramps.length) ramps.push(...selectRamps(pts, sel, true));
      assert.ok(ramps.length, stage + " must have a jump on route " + (i + 1));
      const plane = roadRelief(pts, ramps),
        surface = new Relief();
      surface.add(plane.road, 0.04);
      surface.add(plane.earth, 0);
      const floor = (x, z) => surface.height(x, z) + 0.04;
      for (const ramp of ramps) {
        jumps++;
        const p = pts[ramp.index],
          d = pts[ramp.index + 1]
            .clone()
            .sub(pts[ramp.index - 1])
            .normalize();
        assert.ok(Math.abs(floor(p.x, p.z) - ramp.height - 0.095) < 0.002);
        for (const speed of [4, 14, 26, 28.5])
          for (const hz of [30, 60, 120])
            for (const offset of [0, 5.75, -7])
              for (const yaw of [0, 0.65, Math.PI]) {
                const pose = new Crest(),
                  dt = 1 / hz;
                let flew = false,
                  duration = 0,
                  peak = 0,
                  hits = 0,
                  settling = 0;
                for (let dist = -15; dist < 33; dist += speed * dt) {
                  const x = p.x + dist * d.x + offset * d.z,
                    z = p.z + dist * d.z - offset * d.x,
                    angle = Math.atan2(d.x, d.z) + yaw;
                  const previous = pose.y;
                  pose.step(
                    floor,
                    x,
                    z,
                    angle,
                    1.33,
                    0.89,
                    speed,
                    dt,
                    ramp.compact,
                  );
                  if (dist > -14)
                    step = Math.max(step, Math.abs(pose.y - previous) * hz);
                  if (pose.airborne) {
                    flew = true;
                    duration += dt;
                    peak = Math.max(peak, pose.y - floor(x, z));
                  }
                  if (pose.impact) hits++;
                  if (hits) settling += dt;
                  if (pose.impact) landed++;
                  high = Math.max(high, pose.y - floor(x, z));
                  for (const a of [-0.89, 0.89])
                    for (const b of [-1.33, 1.33]) {
                      const h = floor(
                        x + a * Math.cos(angle) + b * Math.sin(angle),
                        z - a * Math.sin(angle) + b * Math.cos(angle),
                      );
                      worst = Math.max(
                        worst,
                        h -
                          pose.y -
                          a * Math.tan(pose.roll) +
                          b * Math.tan(pose.pitch),
                      );
                    }
                  assert.ok(Number.isFinite(pose.y));
                }
                assert.ok(!pose.airborne);
                if (speed >= 26 && yaw === 0 && offset === 0) {
                  const label = [
                    stage,
                    i + 1,
                    reverse,
                    hz,
                    speed,
                    duration,
                    peak,
                    hits,
                  ].join(" ");
                  assert.ok(
                    duration > 0.48 && duration < 1 && peak > 1.2 && hits === 1,
                    label,
                  );
                  if (settling > 0.34)
                    assert.ok(Math.abs(pose.compression) < 0.02, label);
                }
                if (flew) {
                  air++;
                  if (speed === 4) slow++;
                }
                runs++;
              }
      }
      plane.road.dispose();
      plane.earth.dispose();
    }
console.log({ jumps, runs, air, slow, landed, high, worst, step });
assert.ok(
  jumps >= 18 &&
    slow === 0 &&
    worst < 0.001 &&
    high < 3.8 &&
    air > 0 &&
    landed >= air,
);
