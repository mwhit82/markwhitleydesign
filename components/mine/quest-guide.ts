// Painted once per headset session. Keep the labels sharp without DOM overlays in XR.
export function questGuide(c: CanvasRenderingContext2D) {
  const gold = '#ffe46e',
    mint = '#77efda';
  function text(label: string, x: number, y: number, size = 30, color = '#ffffff') {
    c.fillStyle = color;
    c.font = 'bold ' + size + 'px system-ui';
    c.textAlign = 'center';
    c.fillText(label, x, y);
  }
  function box(x: number, y: number, w: number, h: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  box(0, 0, 1440, 850, 55, '#101721');
  text('Quest 3', 720, 77, 52);
  for (const right of [false, true]) {
    const x = right ? 920 : 520,
      dir = right ? 1 : -1,
      tint = right ? gold : mint;
    const label = right ? 1190 : 250;
    text(right ? 'Right' : 'Left', x, 150, 32, tint);
    box(x - 52, 264, 104, 313, 50, '#a8bacb');
    box(x - 98, 185, 196, 258, 92, '#e3eaf1');
    box(x - 88, 195, 176, 229, 80, '#283549');
    box(x + dir * 32 - 38, 227, 76, 76, 38, '#0b121a');
    box(x + dir * 32 - 28, 237, 56, 56, 28, '#566880');
    const rows = right
      ? [
          'Turn',
          'B   Shop / return',
          'A   Jump',
          'Trigger   Magic',
          'Grip   Climb',
          'Stick click   Guide',
        ]
      : ['Move', 'Y   Scan', 'X   Use / sell', 'Trigger   Tool', 'Grip   Climb', 'Tap stick   Slide'];
    for (let j = 0; j < 2; j++) {
      const bx = x - dir * (j ? 14 : 43),
        by = 288 + j * 81;
      box(bx - 26, by - 26, 52, 52, 26, tint);
      text((right ? 'BA' : 'YX')[j], bx, by + 11, 31, '#162536');
    }
    text(right ? 'Meta' : 'Menu', x, 482, 23, '#182334');
    text('System', x, 514, 19, '#182334');
    rows.forEach((name, j) =>
      text(name, label, 224 + j * 67, 30, j === 1 || j === 2 ? tint : '#ffffff'),
    );
  }
  text('Grip and pull to climb   ·   Auto-roll under beams', 720, 640, 36);
  text('Swing into ore   ·   Auto-jump at pits   ·   X / Y at mirrors', 720, 697, 33, mint);
  box(493, 738, 454, 83, 40, gold);
  text('A    Play', 720, 793, 38, '#101721');
}
