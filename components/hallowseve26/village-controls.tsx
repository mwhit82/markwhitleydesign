import { useRef, useEffect } from 'react';
import type { ButtonHTMLAttributes } from 'react';
import styles from './game.module.css';
import { GameIcon } from './icons';
const glyphs = {
  pause: <path strokeWidth="4" d="M8 5v14M16 5v14" />,
  play: <path fill="currentColor" d="M6 4l13 8-13 8z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  view: (
    <>
      <path d="M2 12Q12 -3 22 12 12 27 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  map: <path d="M3 5l6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15M15 6v15" />,
  home: <path d="M2 11l10-8 10 8M5 9v12h5v-7h4v7h5V9" />,
  letter: (
    <>
      <rect x="2" y="5" width="20" height="15" rx="3" />
      <path d="m3 7 9 7 9-7" />
    </>
  ),
  back: <path d="M20 12H4m7 7-7-7 7-7" />,
  help: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M9 9a3 3 0 116 0c0 2-3 2-3 4m0 4v.1" />
    </>
  ),
  moon: <path fill="#ffde8a" d="M19 16A9 9 0 018 4a9 9 0 1011 12Z" />,
  sun: (
    <>
      <circle fill="#ffcf54" cx="12" cy="12" r="5" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1" />
    </>
  ),
};
export function SymbolIcon({ name }: { name: keyof typeof glyphs }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyphs[name]}
    </svg>
  );
}
export function Tool({
  icon,
  label,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: keyof typeof glyphs; label: string }) {
  return (
    <button type="button" className={styles.tool} title={label} aria-label={label} {...props}>
      <SymbolIcon name={icon} />
    </button>
  );
}
export function Tally({ icon, value, label }: { icon: string; value: string | number; label: string }) {
  return (
    <span className={styles.tally} title={label}>
      <GameIcon key={value} name={icon} size={24} />
      <span className={styles.srOnly}>{label} </span>
      {typeof value === 'number' ? <Count value={value} /> : value}
    </span>
  );
}

export function Count({ value, enter = false }: { value: number; enter?: boolean }) {
  const number = useRef<HTMLSpanElement>(null);
  const last = useRef(enter ? 0 : value);
  useEffect(() => {
    const el = number.current;
    if (!el) return;
    const from = last.current;
    const update = (n: number) => {
      last.current = n;
      el.textContent = String(n);
    };
    if (
      from === value ||
      el.closest('[data-reduced="true"]') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      update(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const animate = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / (enter ? 520 : 260)));
      update(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [value, enter]);
  return (
    <>
      <span className={styles.srOnly}>{value}</span>
      <span aria-hidden="true" ref={number} className={styles.count} />
    </>
  );
}

export function Metric({ icon, label, value }: { icon: string; label: string; value: number }) {
  return (
    <strong>
      <GameIcon name={icon} size={26} />
      <Count value={value} enter />
      <small>{label}</small>
    </strong>
  );
}
