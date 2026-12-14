import { useState, useRef, useEffect } from 'react';
import { specialistPost, buyMagic, CATALOG, centre, type Game, type Kind, type Point } from './simulation';
import {
  active,
  decor,
  magic,
  parties,
  partyCost,
  rank,
  ranks,
  regions,
  services,
  specialists,
  thresholds,
  wonders,
} from './wonders';
import { Count } from './village-controls';
import { GameIcon } from './icons';
import styles from './game.module.css';

const sections = ['Wonders', 'Decorate', 'Celebrate', 'Railway', 'Specialists', 'Explore', 'Memories', 'Midnight'];
const pictures = ['🎠', '🎄', '🚂', '🏰', '🔭', '🦌', '🎁', '☁️'];
const badges = ['🪄', '🎨', '🎉', '🚂', '🧝', '🗺️', '📖', '🌙'];
const partyArt = ['🏮', '🥁', '❄️', '🦌', '🌌', '🎆'];
const decorArt = ['🍬', '🟨', '🏮', '🌲', '🎁', '🍭', '❄️', '🧽'];
function Badge({ art }: { art: string }) {
  return (
    <span aria-hidden="true" className={styles.medallion}>
      {art}
    </span>
  );
}
export function MagicPanel({
  g,
  mutate,
  look,
  build,
  draw,
  ride,
  midnight,
}: {
  g: Game;
  mutate: (fn: (game: Game) => void) => void;
  look: (p: Point) => void;
  build: (kind: Kind) => void;
  draw: (kind: number) => void;
  ride: () => void;
  midnight: () => void;
}) {
  const [page, setPage] = useState(-1),
    [item, select] = useState(-1);
  const v = g.village,
    b = v.book,
    r = rank(b);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
    back.current?.parentElement?.parentElement?.scrollTo({ top: 0 });
  }, [page, item]);
  const go = (i: number) => {
    setPage(i);
    select(-1);
  };
  const tree = { x: 2, z: 1 };
  const spend = (group: Parameters<typeof buyMagic>[1], i: number, p?: Point) => {
    mutate((game) => {
      if (buyMagic(game, group, i) && p) look(p);
    });
  };
  const station = g.buildings.find((s) => s.kind === 'station' && s.progress === 1);
  const card = (name: string, art: string, action: () => void, sub?: string, disabled = false) => (
    <button key={name} onClick={action} disabled={disabled}>
      <Badge art={art} />
      <span>
        {name}
        {sub && <small>{sub}</small>}
      </span>
    </button>
  );
  const project = () => {
    const [name, cost, kind, benefit] = wonders[item];
    const site = g.buildings.find((s) => s.kind === kind && s.progress === 1);
    const target = kind === 'hearth' ? tree : site && centre(site);
    const owned = b.built.includes(item);
    return (
      <div className={styles.magicDetail}>
        <Badge art={pictures[item]} />
        <h3>{name}</h3>
        <p>{benefit}</p>
        {!site ? (
          <button onClick={() => build(kind)}>Build {CATALOG[kind].name}</button>
        ) : owned ? (
          <button onClick={() => target && look(target)}>Visit</button>
        ) : (
          <button
            className={styles.primary}
            disabled={v.spirit < cost}
            onClick={() => spend('built', item, target)}
          >
            Enchant {CATALOG[kind].name} · {cost} Spirit
          </button>
        )}
        {item === 2 && owned && <button onClick={() => go(3)}>Railway</button>}
      </div>
    );
  };
  return (
    <div className={styles.magic}>
      <div className={styles.magicRank}>
        <div>
          <strong>{ranks[r]}</strong>
          <small>
            {magic(b)} Magic {r < 4 ? ' / ' + thresholds[r + 1] : ''} ·{' '}
            {r ? '+' + r + ' guest slots' : 'Decorate to grow'}
          </small>
        </div>
        <span>
          <GameIcon name="cheer" size={22} /> <Count value={v.spirit} /> Spirit
        </span>
      </div>
      {page >= 0 && (
        <button ref={back} className={styles.magicBack} onClick={() => (item >= 0 ? select(-1) : go(-1))}>
          ‹ {item >= 0 ? 'Wonders' : 'Magic'} · {item >= 0 ? 'Project' : (sections[page] ?? 'Visitor scrapbook')}
        </button>
      )}
      <div key={page + '-' + item} className={styles.magicCards}>
        {page === -1 &&
          sections.map((name, i) =>
            card(
              name,
              badges[i],
              () => (i === 7 ? midnight() : go(i)),
              [
                b.built.length + ' / 8',
                'Free',
                v.festivalTime ? Math.ceil(v.festivalTime) + 's left' : '45 seconds',
                b.trips + ' trips',
                b.hired.length + ' / 4',
                b.found.length + ' / 3',
                'Your story',
                'Optional',
              ][i],
            ),
          )}
        {page === 0 &&
          (item >= 0
            ? project()
            : wonders.map(([name, cost], i) =>
                card(
                  name,
                  pictures[i],
                  () => select(i),
                  b.built.includes(i) ? (active(g, i) ? 'Enchanted' : 'Rebuild') : cost + ' Spirit',
                ),
              ))}
        {page === 1 &&
          decor.map((name, i) => card(name, decorArt[i], () => draw(i), i < 2 ? 'Faster travel' : undefined))}
        {page === 2 &&
          parties.map(([name, , effect], i) =>
            card(
              name,
              partyArt[i],
              () => spend('hosted', i, tree),
              partyCost(b, i) + ' Spirit · ' + effect,
              v.festivalTime > 0 || v.spirit < partyCost(b, i),
            ),
          )}
        {page === 3 &&
          (!station || !active(g, 2) ? (
            card(
              'North Pole Express',
              '🚂',
              () => {
                go(0);
                select(2);
              },
              'Open project',
            )
          ) : (
            <>
              {card('Lay track', '🛤️', () => draw(8), b.route.length + ' / 128 tiles')}
              {card('Ride along', '🎟️', ride, '4+ tiles', b.route.length < 4)}
              {services.map((name, i) =>
                card(
                  name,
                  ['🧳', '📦', '🪽'][i],
                  () =>
                    mutate(() => {
                      b.service = i;
                    }),
                  i === 2 && !active(g, 5)
                    ? 'Needs Flying Academy'
                    : (b.service === i ? '✓ ' : '') + (i === 1 ? 'Materials' : 'Guests & Spirit'),
                  i === 2 && !active(g, 5),
                ),
              )}
              {card(
                'Undo track',
                '↩️',
                () =>
                  mutate(() => {
                    b.route = b.route.slice(0, -1);
                    b.miles = 0;
                  }),
                undefined,
                !b.route.length,
              )}
            </>
          ))}
        {page === 4 &&
          specialists.map(([name, role, skill], i) =>
            card(
              name,
              ['🛠️', '🚂', '💌', '🪵'][i],
              () => (b.hired.includes(i) ? look(specialistPost(g, i)) : spend('hired', i, specialistPost(g, i))),
              (b.hired.includes(i) ? '✓ ' : '60 Spirit · ') + role + ' · ' + skill,
              !b.hired.includes(i) && v.spirit < 60,
            ),
          )}
        {page === 5 &&
          regions.map(([name, x, z, key, treasure], i) =>
            card(
              name,
              ['🌲', '💎', '🔔'][i],
              () => (b.lands.includes(i) ? look({ x, z }) : spend('lands', i, { x, z })),
              b.found.includes(i)
                ? treasure + ' · +10 ' + key + ' / 30s'
                : b.lands.includes(i)
                  ? 'Build near the flag · +50 Spirit'
                  : '75 Spirit · ' + key,
              !b.lands.includes(i) && v.spirit < 75,
            ),
          )}
        {page === 8 &&
          Object.values(CATALOG)
            .filter((site) => site.category === 'Market')
            .map((site) => (
              <div key={site.name} className={styles.stamp}>
                {b.guests.some((k) => CATALOG[k] === site) ? '★' : '☆'} {site.name}
              </div>
            ))}
        {page === 6 && (
          <>
            {card('Tree wishes', '🌟', () => look(tree), b.wishes + ' fulfilled')}
            {card('Visitor scrapbook', '💌', () => go(8), b.guests.length + ' / 18 places visited')}
            {card('Celebrations', '🎆', () => go(2), b.hosted.length + ' / 6')}
            {card('Railway journeys', '🎟️', () => go(3), String(b.trips))}
            {card('Treasures', '💎', () => go(5), b.found.length + ' / 3')}
            {card('Midnight wins', '🏅', midnight, String(b.medals.reduce((n, x) => n + x, 0)))}
            <details>
              <summary>Book of Christmas Memories · Best Magic {Math.max(b.best, magic(b))}</summary>
              {[
                ...b.built.map((i) => wonders[i][0]),
                ...b.hosted.map((i) => parties[i][0]),
                ...b.found.map((i) => regions[i][4]),
                ...b.guests.map((k) => CATALOG[k].name),
              ].map((name) => (
                <p key={name}>{name}</p>
              ))}
            </details>
          </>
        )}
      </div>
    </div>
  );
}
