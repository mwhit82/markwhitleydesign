import sharp from "sharp";
const images = [];
const root = "art/rally-v2/";
for (const [i, name] of ["spring", "summer", "autumn", "winter"].entries()) {
  const img = sharp(root + name + ".png");
  const { width, height } = await img.metadata();
  if (width !== 3840 || height !== 2160) throw Error("Expected 4K");
  await img
    .clone()
    .resize(512)
    .webp({ quality: 86 })
    .toFile("public/rally-v2/" + name + ".webp");
  images.push({
    input: await img.resize(960).png().toBuffer(),
    left: (i % 2) * 960,
    top: Math.floor(i / 2) * 540,
  });
}
await sharp({
  create: { width: 1920, height: 1080, channels: 3, background: "#000" },
})
  .composite(images)
  .jpeg({ quality: 94 })
  .toFile(root + "comparison.jpg");
