import sharp from "sharp";
for (const name of ["beech", "maple", "frost", "fir"]) {
  const views = Array.from({ length: 16 }, (_, index) => ({
    left: (index % 4) * 256,
    top: Math.floor(index / 4) * 256,
    input: "/private/tmp/rally-canopy-" + name + index + ".png",
  }));
  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: "#00000000" },
  })
    .composite(views)
    .webp({ quality: 86, alphaQuality: 92 })
    .toFile("public/rally-v2/" + name + ".webp");
}
