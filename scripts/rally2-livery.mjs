// Single UV atlas. Draw both sides separately so numbers, names and badges read correctly.
import sharp from "sharp";
const [file, id, body, ink, trim] = process.argv.slice(2);
const i = Number(id),
  base = "#" + body,
  a = "#" + ink,
  b = "#" + trim;
const brand = [
  "SUBARU",
  "FORD",
  "TOYOTA",
  "LANCIA",
  "FORD",
  "VOLKSWAGEN",
  "PEUGEOT",
  "RENAULT",
][i];
const team = [
  "WORLD RALLY TEAM",
  "ESCORT RS",
  "GT-FOUR",
  "DELTA INTEGRALE",
  "SIERRA RS",
  "GTI 16V",
  "205 GTI",
  "WILLIAMS",
][i];
const number = [5, 7, 2, 4, 11, 16, 8, 3][i];
const path = (p, c) => '<path d="' + p + '" fill="' + c + '"/>';
const rect = (x, y, w, h, c) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" fill="' +
  c +
  '"/>';
const label = (s, x, y, size, c, ital = true) =>
  `<text text-anchor="middle" x="${x}" y="${y}" fill="${c}" font-family="Arial, sans-serif" font-size="${size}" font-weight="900" font-style="${ital ? "italic" : "normal"}">${s}</text>`;
const star = (x, y, r) =>
  `<g transform="translate(${x} ${y}) scale(${r} ${r * 0.62})">${path("M0 -1 L.19 -.18 1.2 0 .19 .18 0 1 -.19 .18 -1.2 0 -.19 -.18Z", a)}</g>`;
const designs = [
  path(
    "M539 268 Q378 126 1088 36 Q595 141 854 259 L1249 260 L1101 277Z M843 155 Q983 1 1480 -4 L1280 27 Q1081 31 843 155Z",
    a,
  ) +
    [
      star(884, 173, 80),
      star(952, 99, 32),
      star(1015, 121, 24),
      star(963, 214, 35),
      star(1041, 167, 49),
      star(860, 232, 23),
    ].join(""),
  path(
    "M0 296 Q634 311 938 119 T1536 10 L1536 71 Q1205 52 962 191 T0 327Z",
    a,
  ) + path("M0 223 Q613 346 1155 0 L981 0 Q724 194 0 128Z", b),
  path(
    "M0 52 Q467 -61 757 134 T1536 44 L1536 281 Q990 380 726 201 Q516 68 0 163Z",
    a,
  ) +
    path(
      "M0 46 Q450 -68 735 112 T1536 30 L1536 0 Q1030 211 729 64 Q432 -91 0 19Z",
      b,
    ),
  path("M0 187 L900 187 1233 0 H1536 V85 L1182 282 H0Z", a) +
    path("M0 206 H915 L1283 0 H1372 L950 236 H0Z", b) +
    path(
      "M0 194 H911 L1254 0 H1273 L920 201 H0Z M0 241 H959 L1386 0 H1405 L968 249 H0Z",
      "#70bdea",
    ),
  path("M0 272H609 L1015 0 H1536 V45L1067 72 780 320H0Z", a) +
    path("M0 209H638 L987 0H931L604 165 H0Z", b),
  path("M0 183 L1536 162 V320H0Z", a) + path("M0 221L1536 189V201L0 233Z", b),
  path("M0 165 H913 L1084 0 H1171 L909 248 H0Z", b) +
    path("M0 265H915 L1189 0H1271L953 320H0Z", a),
  path(
    "M0 244 Q710 264 1536 134 V151 Q733 278 0 258Z M0 272 Q725 282 1536 165 V171 Q732 291 0 277Z",
    a,
  ),
];
let svg = rect(0, 0, 1536, 1024, base);
for (let side = 0; side < 2; side++) {
  const x = (t) => (side ? 1536 - t : t);
  const fg = [0, 5, 7].includes(i) ? "white" : "#101729";
  svg += `<svg x="0" y="${side * 320}" width="1536" height="320">`;
  svg +=
    '<g transform="' +
    (side ? "translate(1536 0) scale(-1 1)" : "") +
    '">' +
    designs[i] +
    "</g>";
  const n = x(598);
  svg +=
    rect(n - 78, 36, 156, 63, "#111825") +
    rect(n - 76, 37, 48, 61, "#030609") +
    label(number, n - 52, 85, 49, "#fff222", false) +
    label("RALLY", n + 23, 65, 23, "white") +
    label("STAGE", n + 23, 87, 18, a);
  if (i > 0)
    svg +=
      rect(n - 77, 99, 154, 138, "white") +
      label(number, n, 213, 131, "#11131b", false);
  svg += label(brand, x(790), 281, 26, fg) + label(team, x(790), 305, 17, fg);
  svg +=
    label("TURBO", x(411), 65, 19, fg) +
    label("MOTOR OIL", x(411), 88, 15, fg) +
    label("SPORT", x(843), 59, 17, fg);
  svg += "</svg>";
}
svg += `<svg x="0" y="640" width="704" height="384">`;
if (i === 0) {
  svg +=
    label("SUBARU", 352, 300, 49, "#e6f4ff") +
    label("WORLD RALLY TEAM", 352, 324, 18, a);
  for (const x of [107, 597])
    svg += label("SPORT", x, 223, 23, a) + label("RACING", x, 245, 18, "white");
} else {
  for (const x of [100, 604])
    svg += rect(x - 25, 0, 49, 384, a) + rect(x + 30, 0, 12, 384, b);
  svg +=
    label(brand, 352, 296, 48, i === 5 || i === 7 ? "white" : a) +
    label(team, 352, 324, 21, i === 5 ? "white" : b);
}
svg += "</svg>";
svg +=
  rect(720, 650, 800, 88, "#0c1428") + label(brand, 1120, 717, 76, "white");
svg +=
  rect(720, 755, 292, 74, "#f4f3eb") +
  label("R" + (503 + 23 * i) + " RLY", 866, 814, 61, "#0e131b", false);
svg +=
  rect(1040, 753, 230, 113, "#101724") +
  label(number, 1155, 839, 92, "#ff8014", false);
svg +=
  rect(1290, 766, 222, 54, "#ecda00") +
  label("SPORT", 1401, 812, 48, "#090f22");
svg +=
  rect(719, 882, 804, 131, "#111829") + label(team, 1121, 975, 61, "white");
await sharp(
  Buffer.from(
    '<svg width="1536" height="1024" xmlns="http://www.w3.org/2000/svg">' +
      svg +
      "</svg>",
  ),
)
  .png({ palette: true, colours: 96, dither: 0 })
  .toFile(file);
