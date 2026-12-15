import { moduleUrl } from "../../scripts/rally-test-loader.mjs";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
const { stagePoints } = await import(
  await moduleUrl(resolve("components/rally-core/stages.ts"))
);
const routes = [
  ["forest", 1, 82],
  ["desert", 2, 98],
  ["mountain", 1, 87],
  ["alpine", 1, 408],
];
writeFileSync(
  "/private/tmp/pocket-routes.json",
  JSON.stringify(
    routes.map(([stage, track, i]) => {
      const p = stagePoints({ stage, track, reverse: false, weather: "clear" }),
        a = p[i],
        v = p[i + 1].clone().sub(p[i]).normalize();
      return p.map((b) => {
        const d = b.clone().sub(a);
        return [d.x * v.z - d.z * v.x, d.dot(v)];
      });
    }),
  ),
);
