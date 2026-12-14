import { Metric } from './village-controls';
import Image from 'next/image';
import { elfName, familyName, venues, dailyWish } from './festival';
import { restoreVillage, relief, CATALOG, type Game } from './simulation';
import styles from './game.module.css';

export function HolidayPanel({
  g,
  follow,
  mutate,
}: {
  g: Game;
  follow: (id: number) => void;
  mutate: (fn: () => void) => void;
}) {
  const v = g.village;
  return (
    <>
      <div className={styles.wish}>
        <Image
          unoptimized
          src={'/hallowseve26/previews/' + dailyWish(g.day, v) + '.svg'}
          width={92}
          height={72}
          alt=""
        />
        <div>
          <small>{v.endless ? 'Holiday ' + v.season : 'Today’s wish'}</small>
          <h3>{venues[dailyWish(g.day, v)][0]}</h3>
        </div>
      </div>
      <div className={styles.stats}>
        <Metric icon="followers" value={v.happy} label="Happy families" />
        <Metric icon="santa" value={v.visits} label="Visits" />
        <Metric icon="coin" value={v.coins} label="Coins" />
        <Metric icon="cheer" value={v.spirit} label="Spirit" />
      </div>
      {v.report && (
        <details>
          <summary>Dawn report</summary>
          <p>{v.report}</p>
        </details>
      )}
      <details>
        <summary>Staffing & supplies</summary>
        <button
          className={styles.secondary}
          onClick={() =>
            mutate(() => {
              v.auto = !v.auto;
              if (v.auto) v.manual = [];
            })
          }
        >
          Automatic crews · {v.auto ? 'On' : 'Off'}
          {v.manual.length ? ' · manual choices preserved until re-enabled' : ''}
        </button>
        <button
          className={styles.secondary}
          disabled={
            g.phase !== 'day' ||
            v.coins < 12 ||
            (g.stock.wood >= 20 && g.stock.stone >= 12 && g.stock.planks >= 10)
          }
          onClick={() =>
            mutate(() => {
              relief(g);
            })
          }
        >
          Restock · 12 coins (+20 wood, 12 stone, 10 planks)
        </button>
        <button
          className={styles.secondary}
          disabled={
            g.phase !== 'day' || v.coins < 40 || !g.buildings.some((b) => b.progress === 1 && b.hp < b.maxHp)
          }
          onClick={() =>
            mutate(() => {
              restoreVillage(g);
            })
          }
        >
          Repair all · 40 coins (+150 health each)
        </button>
      </details>
      <details open>
        <summary>Families · {v.families.length}</summary>
        {v.endless && (
          <p>
            A fresh wish arrives every five minutes. Each of your first six holidays adds four lanterns around the
            tree. Visit the Keep menu to call an optional challenge.
          </p>
        )}
        {!v.families.length && (
          <p>
            {g.phase === 'night'
              ? 'Everyone is tucked in for the night.'
              : 'Families arrive at the west road. Build hot chocolate first.'}
          </p>
        )}
        {v.families.map((f) => {
          const b = g.buildings.find((b) => b.id === f.target);
          return (
            <button key={f.id} className={styles.listButton} onClick={() => follow(f.id)}>
              <span>
                {familyName(f.id)} · {Math.floor(f.joy)}% happy
              </span>
              <small>
                {venues[f.wish][0]} · {f.state} {b ? CATALOG[b.kind].name : ''}
              </small>
            </button>
          );
        })}
      </details>
      <details>
        <summary>Elves · {g.elves.length}</summary>
        {g.elves.map((e) => (
          <button className={styles.listButton} key={e.id} onClick={() => follow(e.id)}>
            <span>
              {elfName(e.id)} · {e.job}
            </span>
          </button>
        ))}
      </details>{' '}
    </>
  );
}
