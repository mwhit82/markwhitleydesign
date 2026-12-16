"use client";

import {useEffect, useRef, type RefObject} from 'react';
import styles from './agent-build.module.css';

const crew = ['Subagent', 'Claude', 'Codex'];
type Point = {x: number; y: number};
type Job = {kind: 'align' | 'select' | 'resize'; rect: DOMRect};

function planJobs(scope: HTMLElement): (Job | null)[] {
  const body = scope.closest('.collectionTransitionBody');
  const heading = body?.querySelector('h1');
  const intro = body?.querySelector('[aria-labelledby="design-intro-title"]');
  const top = document.querySelector('.workspaceHeader')?.getBoundingClientRect().bottom ?? 0;
  const visible = (r: DOMRect) => r.width && r.top >= top && r.bottom <= innerHeight - 12;
  const cards = Array.from(scope.querySelectorAll('[data-build-card]'));
  const art = cards.map(card => card.firstElementChild?.getBoundingClientRect()).filter(
    (r): r is DOMRect => !!r && !!visible(r)
  );
  const link = intro?.querySelector('nav a')?.getBoundingClientRect();
  const portrait = intro?.querySelector('a:has(canvas)')?.getBoundingClientRect();
  const tagline = heading?.nextElementSibling?.getBoundingClientRect();
  const align = link && visible(link) ? link : art.length > 1 ? art[0] : cards[0]?.querySelector('h3')?.getBoundingClientRect();
  const resize = portrait && visible(portrait) ? portrait : art[1] ?? art[0] ?? tagline;

  // Measure the glyph run instead of selecting the entire heading column.
  const range = document.createRange();
  if (heading) range.selectNodeContents(heading);
  const title = range.getClientRects()[0];
  return [
    align && visible(align) ? {kind: 'align', rect: align} : null,
    title && visible(title) ? {kind: 'select', rect: title} : null,
    resize && visible(resize) ? {kind: 'resize', rect: resize} : null,
  ];
}

function flight(from: Point, to: Point, bend: number, returning: boolean) {
  // A quick launch, then decelerate into the exact handle or toolbar icon.
  return Array.from({length: 17}, (_, i) => {
    const t = i / 16;
    const p = t * t * (3 - 2 * t);
    const x = from.x + (to.x - from.x) * p + bend * 4 * p * (1 - p);
    const y = from.y + (to.y - from.y) * p;
    const size = Math.min(1, (returning ? 1 - t : t) * 3);
    return {transform: translate({x, y}) + ' scale(' + size + ')', opacity: size};
  });
}

function translate({x, y}: Point) {
  return `translate(${x}px, ${y}px)`;
}

function perform(layer: HTMLElement, cursor: HTMLElement, job: Job, home: Point, index: number) {
  const {kind, rect: r} = job;
  const select = kind === 'select', align = kind === 'align';
  const box = document.createElement('div');
  box.className = select ? styles.selection : styles.frame;
  if (!select) for (let i = 0; i < 4; i++) box.append(document.createElement('i'));
  Object.assign(box.style, {left: r.left+'px', top: r.top+'px', height: r.height+'px', width: r.width+'px'});
  layer.prepend(box);

  const end = align ? {x: r.left + r.width * (r.height < 32 ? .66 : .35), y: r.top} :
    {x: r.right, y: select ? r.top + r.height * .65 : r.bottom};
  const dx = select ? -r.width : align ? 36 : -r.width * .26;
  const dy = select ? 0 : align ? 16 : -r.height * .26;
  const at = (p: number) => ({x: end.x + dx * (1-p), y: end.y + dy * (1-p)});
  cursor.toggleAttribute('data-above', (align && r.height < 60) || (select && r.height < 44));
  cursor.toggleAttribute('data-left', end.x > innerWidth - 106);

  const animations: Animation[] = [];
  function play(node: Element, frames: Keyframe[], delay: number, duration: number) {
    animations.push(node.animate(frames, {delay, duration}));
  }

  const launch = [0, 210, 105][index];
  const grab = [610, 820, 690][index];
  const release = [1390, 1840, 1630][index];
  const leave = [1760, 2290, 2030][index];
  const bend = [-65, 44, 74][index];
  play(cursor, flight(home, at(0), bend, false), launch, grab - launch - 120);
  play(cursor, [{transform: translate(at(0)), opacity: 1}, {transform: translate(at(0))+' scale(.88)', opacity: 1}], grab-120, 120);

  // The pointer and the selection share the same drag, correction and snap.
  const steps = [
    {offset: 0, p: 0, easing: 'cubic-bezier(.42,0,.15,1)'},
    {offset: .68, p: select ? .84 : .94, easing: 'ease-out'},
    {offset: .84, p: select ? .84 : 1.015, easing: 'ease-in-out'},
    {offset: 1, p: 1, easing: 'linear'},
  ];
  play(cursor, steps.map(({p, ...timing}) => ({
    ...timing, transform: translate(at(p))+' scale(.88)', opacity: 1,
  })), grab, release-grab);
  const shape = (p: number) => align ? {transform: translate({x: dx*(1-p), y: dy*(1-p)})} :
    {width: r.width + dx*(1-p)+'px', height: r.height + dy*(1-p)+'px'};
  play(box, steps.map(({p, ...timing}) => ({...timing, ...shape(p), opacity: 1})), grab, release-grab);
  const hold = leave-release;
  play(box, [{opacity: 1}, {opacity: 1, offset: .6}, {opacity: 0}], release, hold);
  if (!select) {
    const guide = document.createElement('div');
    guide.className = styles.guide;
    Object.assign(guide.style, {top: end.y+'px', left: Math.max(0, r.left-84)+'px', width: r.width+168+'px'});
    layer.prepend(guide);
    play(guide, [{opacity: 0}, {opacity: 1, offset: .25}, {opacity: 0}], release-150, hold+110);
  }
  const rest = {x: end.x + (select ? -12 : -8), y: end.y - 14};
  play(cursor, [
    {transform: translate(end)+' scale(.88)', opacity: 1},
    {transform: translate(end), opacity: 1, offset: .2, easing: 'ease-out'},
    {transform: translate(rest), opacity: 1, offset: .65},
    {transform: translate(rest), opacity: 1},
  ], release, hold);
  play(cursor, flight(rest, home, -bend, true), leave, 510);
  return animations;
}

export function AgentBuild({view, container}: {view: string; container: RefObject<HTMLDivElement|null>}) {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const scope = container.current, overlay = layer.current;
    if (!scope || !overlay || reduced.matches || document.hidden || document.querySelector('dialog[open]')) return;
    const animations: Animation[] = [];
    const events = new AbortController();
    const {signal} = events;
    const modal = new MutationObserver(() => { if (document.querySelector('dialog[open]')) stop(); });
    function stop() {
      if (signal.aborted) return;
      events.abort();
      modal.disconnect();
      animations.forEach(a => a.cancel());
      overlay?.querySelectorAll(':scope > div:not([data-name])').forEach(node => node.remove());
    }
    window.addEventListener('scroll', stop, {signal, passive: true});
    window.addEventListener('resize', stop, {signal});
    document.addEventListener('visibilitychange', stop, {signal});
    document.addEventListener('pointerdown', stop, {signal});
    document.addEventListener('keydown', stop, {signal});
    reduced.addEventListener('change', stop, {signal});
    modal.observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['open']});

    async function start() {
      await Promise.allSettled([
        document.fonts.ready,
        ...Array.from(document.querySelectorAll('[aria-labelledby="design-intro-title"]')).flatMap(el => el.getAnimations().map(a => a.finished)),
      ]);
      if (signal.aborted || !scope || !overlay) return;
      const cursors = overlay.querySelectorAll<HTMLElement>('[data-name]');
      const docks = ['.codexLogo', '.claudeLogo', '.codexLogo'].map(selector => document.querySelector(selector)?.getBoundingClientRect());
      planJobs(scope).forEach((job, i) => {
        const dock = docks[i];
        if (!job || !dock) return;
        const home = {x: dock.left + dock.width/2, y: dock.top + dock.height/2};
        animations.push(...perform(overlay, cursors[i], job, home, i));
      });
      await Promise.allSettled(animations.map(a => a.finished));
      stop();
    }
    void start();
    return stop;
  }, [view, container]);

  return <div ref={layer} className={styles.layer} aria-hidden="true">
    {crew.map(name => <div className={styles.cursor} data-name={name} key={name}>
      <svg width="23" height="27" viewBox="0 0 23 27" fill="currentColor">
        <path d="M2 2v20l6-6 5 9 4-2-5-9 9-1Z" stroke="var(--background)" strokeWidth="2"/>
      </svg>
      <span>{name}</span>
    </div>)}
  </div>;
}
