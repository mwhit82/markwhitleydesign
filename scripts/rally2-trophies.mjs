// After running rally2-trophies.py, pass its output directory to this script.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const folder = "public/rally-v2/trophies";
await mkdir(folder, { recursive: true });
for (const name of ["gold", "silver", "bronze"]) {
  const frames = [];
  for (let i = 0; i < 32; i++) {
    frames.push(
      await sharp(
        `${process.argv[2]}/${name}-${String(i).padStart(2, "0")}.png`,
      )
        .resize(224)
        .ensureAlpha()
        .raw()
        .toBuffer(),
    );
  }
  const raw = { width: 224, height: 224, channels: 4 };
  await sharp(frames.at(-1), { raw })
    .webp({ quality: 92 })
    .toFile(`${folder}/${name}-still.webp`);
  await sharp(Buffer.concat(frames), {
    raw: { ...raw, height: 224 * frames.length, pageHeight: 224 },
  })
    .webp({ quality: 84, effort: 5, loop: 1, delay: frames.map(() => 45) })
    .toFile(`${folder}/${name}.webp`);
}
