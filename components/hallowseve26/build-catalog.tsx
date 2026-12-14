import Image from 'next/image';
import { isVenue, venues } from './festival';
import { useState } from 'react';
import { CATALOG, canAfford, type Game, type Kind, type Stock } from './simulation';

import { BUILD_INFO } from './campaign';
import { GameIcon } from './icons';
import styles from './game.module.css';
export function Costs({ cost, stock }: { cost: Stock; stock?: Stock }) {
  return (
    <div className={styles.costs}>
      {Object.entries(cost)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => (
          <span
            key={k}
            data-missing={stock !== undefined && stock[k as keyof Stock] < n}
            title={`${n} ${k}${stock && stock[k as keyof Stock] < n ? ` · need ${Math.ceil(n - stock[k as keyof Stock])} more` : ''}`}
          >
            <GameIcon name={k} size={22} />
            <b>{n}</b>
            <span className={styles.srOnly}>{k}</span>
          </span>
        ))}
    </div>
  );
}
export default function BuildCatalog({
  g,
  category,
  setCategory,
  onBuild,
}: {
  g: Game;
  category: string;
  setCategory: (c: string) => void;
  onBuild: (k: Kind) => void;
}) {
  const [selected, setSelected] = useState<Kind>(() =>
    category === 'Industry'
      ? 'workshop'
      : (Object.keys(CATALOG) as Kind[]).find((k) => k !== 'hearth' && CATALOG[k].category === category)!,
  );
  const item = CATALOG[selected];
  const affordable =
    canAfford(g, item.cost) &&
    (!isVenue(selected) || (g.day >= venues[selected][1] && g.village.coins >= venues[selected][2]));
  return (
    <div className={styles.catalog}>
      <nav className={styles.tabs} aria-label="Building categories">
        {['Market', 'Industry', 'Town', 'Defence'].map((c) => (
          <button
            key={c}
            aria-pressed={category === c}
            onClick={() => {
              setCategory(c);
              setSelected(
                (Object.keys(CATALOG) as Kind[]).find((k) => k !== 'hearth' && CATALOG[k].category === c)!,
              );
            }}
          >
            <GameIcon
              name={c === 'Market' ? 'coin' : c === 'Industry' ? 'build' : c === 'Town' ? 'followers' : 'army'}
              size={25}
            />
            {c}
          </button>
        ))}
      </nav>
      <div className={styles.catalogLayout}>
        <div className={styles.buildGrid}>
          {(Object.keys(CATALOG) as Kind[])
            .filter((k) => k !== 'hearth' && CATALOG[k].category === category)
            .map((k) => (
              <button key={k} aria-pressed={selected === k} onClick={() => setSelected(k)}>
                <div className={styles.portrait}>
                  <Image unoptimized src={`/hallowseve26/previews/${k}.svg`} alt="" width="320" height="250" />
                </div>
                <strong>{CATALOG[k].name}</strong>
                <Costs cost={CATALOG[k].cost} stock={g.stock} />
                <small>
                  {isVenue(k)
                    ? venues[k][1] > g.day
                      ? 'Chapter ' + venues[k][1]
                      : venues[k][2]
                        ? venues[k][2] + ' coins'
                        : ''
                    : canAfford(g, CATALOG[k].cost)
                      ? ''
                      : 'Short on supplies'}
                </small>
              </button>
            ))}
        </div>
        <aside className={styles.buildDetail}>
          <div className={styles.detailScroll}>
            <div className={styles.heroPortrait}>
              <Image
                unoptimized
                src={`/hallowseve26/previews/${selected}.svg`}
                alt={`${item.name} model preview`}
                width="320"
                height="250"
              />
            </div>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <small>{BUILD_INFO[selected].seconds ? `${BUILD_INFO[selected].seconds}s` : 'Instant'}</small>
            <small>
              {item.size} × {item.size}
            </small>
            <Costs cost={item.cost} stock={g.stock} />
            {isVenue(selected) && venues[selected][2] > 0 && (
              <p>
                {venues[selected][2]} coins · You have {g.village.coins}
              </p>
            )}
            {!canAfford(g, item.cost) && (
              <p className={styles.missing}>
                Need{' '}
                {Object.entries(item.cost)
                  .filter(([k, n]) => n > g.stock[k as keyof Stock])
                  .map(([k, n]) => `${Math.ceil(n - g.stock[k as keyof Stock])} ${k}`)
                  .join(', ')}{' '}
                more.
              </p>
            )}
          </div>
          <button className={styles.primary} disabled={!affordable} onClick={() => onBuild(selected)}>
            <GameIcon name="build" />
            Choose a site
          </button>
        </aside>
      </div>
    </div>
  );
}
