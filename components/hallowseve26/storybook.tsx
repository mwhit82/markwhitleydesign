import { useState } from 'react';
import { GameIcon } from './icons';
import type { TipId } from './campaign';
import styles from './game.module.css';

const pages = [
  {
    name: 'Guard',
    icon: 'army',
    title: 'The first light',
    text: 'Keep the lantern burning until dawn. Tap a guard, tap the gate, then choose Guard.',
    action: 'Select guards',
    tip: 'orders',
  },
  {
    name: 'Market',
    icon: 'coin',
    title: 'Cocoa for two',
    text: 'Open a hot chocolate stall by day. Happy families bring coins and Christmas Spirit.',
    action: 'Open market',
    tip: 'crews',
  },
  {
    name: 'Magic',
    icon: 'santa',
    title: 'Santa’s magic',
    text: 'Bring Santa close to tired guards. Cast Cheer to heal them.',
    action: 'Try magic',
    tip: 'powers',
  },
  {
    name: 'Toys',
    icon: 'toys',
    title: 'The toymakers',
    text: 'Elves turn logs into planks. Add stone at the workshop to make toys for your army.',
    action: 'Find sawmill',
    tip: 'planks',
  },
] as const;

export function Portrait({ tip }: { tip: TipId }) {
  const page = ['powers', 'wounded'].includes(tip)
    ? 2
    : ['welcome', 'orders', 'witches', 'sunset', 'liberate'].includes(tip)
      ? 0
      : tip === 'crews'
        ? 1
        : 3;
  return <div className={styles.adviserPortrait} data-page={page} aria-hidden="true" />;
}

export function Storybook({
  night,
  act,
  reduced,
}: {
  night: boolean;
  act?: (tip: TipId) => void;
  reduced: boolean;
}) {
  const [index, setIndex] = useState(night ? 0 : 1);
  const [controls, setControls] = useState(false);
  const page = pages[index];
  return (
    <div className={styles.book} data-still={reduced}>
      <nav aria-label="Storybook pages">
        {pages.map((entry, i) => (
          <button
            key={entry.name}
            aria-pressed={!controls && i === index}
            onClick={() => {
              setControls(false);
              setIndex(i);
            }}
          >
            <GameIcon name={entry.icon} size={26} />
            {entry.name}
          </button>
        ))}
      </nav>
      <section aria-live="polite">
        <div key={index} className={styles.picture} data-page={index} aria-hidden="true" />
        <div>
          {controls ? (
            <>
              <h3>Controls</h3>
              <p>Tap the snow for actions. Shift-drag a squad. Drag to pan. Pinch or scroll to zoom.</p>
              <p>
                <kbd>Space</kbd> Pause
                <br />
                <kbd>R</kbd> Rotate building
                <br />
                <kbd>Esc</kbd> Back
              </p>
            </>
          ) : (
            <>
              <h3>{page.title}</h3>
              <p>{page.text}</p>
              {act && !(night && index === 1) ? (
                <button className={styles.primary} onClick={() => act(page.tip)}>
                  {page.action}
                </button>
              ) : (
                <button className={styles.primary} onClick={() => setIndex((index + 1) % pages.length)}>
                  Turn page →
                </button>
              )}
            </>
          )}
        </div>
      </section>
      <footer>
        <button onClick={() => setControls(!controls)}>{controls ? 'Back to story' : 'Controls'}</button>
        <button
          aria-label="Previous page"
          onClick={() => {
            setControls(false);
            setIndex((index + 3) % 4);
          }}
        >
          ←
        </button>
        <span>{index + 1} / 4</span>
        <button
          aria-label="Next page"
          onClick={() => {
            setControls(false);
            setIndex((index + 1) % 4);
          }}
        >
          →
        </button>
      </footer>
    </div>
  );
}
