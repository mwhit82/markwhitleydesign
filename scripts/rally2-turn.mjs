// Encode the frames from rally2-trophies.py -- /tmp/cups turn
import sharp from "sharp";
import { join } from "node:path";

const size = 176;
for (const medal of ["gold", "silver", "bronze"]) {
  const frames = [];
  for (let i = 0; i < 96; i++) {
    const file = medal + "-turn-" + String(i).padStart(2, "0") + ".png";
    frames.push(
      await sharp(join(process.argv[2], file)).ensureAlpha().raw().toBuffer(),
    );
  }
  await sharp(Buffer.concat(frames), {
    raw: {
      width: size,
      height: size * frames.length,
      channels: 4,
      pageHeight: size,
    },
  })
    .webp({ quality: 80, delay: 100, loop: 0 })
    .toFile("public/rally-v2/trophies/" + medal + "-turn.webp");
}
