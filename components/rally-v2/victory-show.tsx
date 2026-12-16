import { useEffect, useRef } from "react";

const palette = [
  "#ffdf08",
  "#fff8bc",
  "#b984ff",
  "#ff7395",
  "#ffffff",
  "#55ffde",
];

export function VictoryShow() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext("2d");
    if (
      !surface ||
      !ctx ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const random = Math.random;
    const ribbons = Array.from({ length: 180 }, (_, i) => ({
      x: random(),
      delay: random() * 2.8,
      spin: 3 + random() * 6,
      duration: 2.6 + random() * 2,
      color: palette[i % palette.length],
    }));
    const shells = Array.from({ length: 13 }, (_, i) => ({
      x: (i % 2 ? 0.8 : 0.04) + random() * 0.16,
      y: 0.08 + random() * 0.52,
      delay: i * 0.39,
      color: palette[i % palette.length],
      sparks: Array.from({ length: 55 }, (_, j) => {
        const angle = j * 2.4,
          radius = 42 + random() * 110;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius];
      }),
    }));
    const start = performance.now();
    let frame = 0;
    function draw(now: number) {
      if (!surface || !ctx) return;
      const t = (now - start) / 1000,
        w = surface.clientWidth,
        h = surface.clientHeight;
      if (surface.width !== w || surface.height !== h) {
        surface.width = w;
        surface.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      if (t >= 7.5) return;
      ctx.globalCompositeOperation = "lighter";
      for (const shell of shells) {
        const age = t - shell.delay;
        if (age < -0.28 || age > 1.25) continue;
        const x = shell.x * w,
          y = shell.y * h;
        ctx.strokeStyle = shell.color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.globalAlpha = Math.min(1, 1 - age / 1.25);
        if (age < 0) {
          ctx.moveTo(x, y - age * h * 3);
          ctx.lineTo(x, y - age * h * 3 + 24);
        } else {
          const r = 1 - Math.exp(-age * 3.5),
            tail = Math.max(0, r - 0.095 + 0.07 * age);
          for (const [dx, dy] of shell.sparks) {
            ctx.moveTo(x + dx * r, y + dy * r + age * age * 62);
            ctx.lineTo(x + dx * tail, y + dy * tail + age * age * 56);
          }
        }
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      for (const p of ribbons) {
        const a = (t - p.delay) / p.duration;
        if (a < 0 || a > 1) continue;
        const angle = t * p.spin;
        ctx.globalAlpha = 0.88 * Math.min(1, (1 - a) * 7);
        ctx.fillStyle = p.color;
        const c = Math.cos(angle),
          s = Math.sin(angle);
        ctx.setTransform(
          c,
          s,
          -s,
          c,
          p.x * w + 32 * Math.sin(angle * 0.5),
          a * (h + 20) - 10,
        );
        ctx.fillRect(-4, -2, 8, 4 * Math.sin(angle * 1.4));
      }
      ctx.resetTransform();
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <canvas
      ref={canvas}
      data-victory
      aria-hidden
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 4,
      }}
    />
  );
}
