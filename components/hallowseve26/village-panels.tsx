import { useState } from 'react';
import * as sim from './simulation';
import { GameIcon } from './icons';
import styles from './game.module.css';
export function BuildingPurpose({ kind }: { kind: sim.Kind }) {
  const info = sim.BUILD_INFO[kind];
  return (
    <dl className={styles.purpose}>
      <dt>Requires</dt>
      <dd>{info.requires}</dd>
      <dt>Produces</dt>
      <dd>{info.produces}</dd>
      <dt>Your bigger goal</dt>
      <dd>{info.goal}</dd>
    </dl>
  );
}
export function CrewControls({
  g,
  b,
  mutate,
  depositId,
}: {
  g: sim.Game;
  b: sim.Building;
  mutate: (fn: (game: sim.Game) => void) => void;
  depositId?: number;
}) {
  const candidates = g.deposits.filter(
    (d) =>
      d.amount > 0 &&
      d.resource === (b.kind === 'lumber' ? 'wood' : 'stone') &&
      sim.distance(d, sim.centre(b)) < 13,
  );
  const [selected, setSelected] = useState(
    depositId ?? sim.crewFor(g, b.id)[0]?.assignment?.depositId ?? candidates[0]?.id,
  );
  const harvesting = ['lumber', 'quarry'].includes(b.kind) && b.progress === 1,
    operating = ['sawmill', 'workshop'].includes(b.kind) && b.progress === 1,
    building = b.progress < 1 || b.hp < b.maxHp;
  if (!harvesting && !operating && !building) return null;
  const assignment: sim.Assignment = building
    ? { type: 'build', buildingId: b.id }
    : harvesting
      ? { type: 'harvest', buildingId: b.id, depositId: selected }
      : { type: 'operate', buildingId: b.id };
  const crew = sim.crewFor(g, b.id);
  const max = operating && !building ? 1 : 3;
  return (
    <section className={styles.crewControls}>
      <h3>{building ? 'Builder crew' : harvesting ? 'Gathering crew' : 'Workplace operator'}</h3>
      <small>
        {sim.idleElves(g).length} idle elves · {crew.length} assigned
        {g.phase === 'night' ? ' · shelters until dawn' : ''}
      </small>
      {harvesting && (
        <label>
          Harvest site
          <select
            aria-label="Harvest site"
            value={selected ?? ''}
            onChange={(e) => setSelected(Number(e.target.value))}
          >
            {!candidates.length && <option value="">No nearby deposits</option>}
            {candidates.map((d) => (
              <option value={d.id} key={d.id}>
                {d.resource === 'wood' ? 'Forest' : 'Stone'} {d.id} · {Math.floor(d.amount)} left
              </option>
            ))}
          </select>
        </label>
      )}
      <div className={styles.crewButtons}>
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            aria-pressed={crew.length === n}
            disabled={n > crew.length + sim.idleElves(g).length || (harvesting && !candidates.length)}
            onClick={() =>
              mutate((game) => {
                if (!g.village.manual.includes(b.id)) g.village.manual.push(b.id);
                sim.assignCrew(game, assignment, n);
              })
            }
          >
            Send {n} {n === 1 ? 'elf' : 'elves'}
          </button>
        ))}
      </div>
      <button
        className={styles.textButton}
        disabled={!crew.length}
        onClick={() =>
          mutate((game) => {
            if (!g.village.manual.includes(b.id)) g.village.manual.push(b.id);
            sim.recallCrew(game, b.id);
          })
        }
      >
        Recall crew · deliver carried supplies first
      </button>
      {crew.map((e) => (
        <p key={e.id} className={styles.workerLine}>
          <GameIcon name="followers" size={22} />
          <span>
            Elf {e.id} · {e.job}
            <small>
              {Object.entries(e.cargo)
                .filter(([, v]) => v > 0)
                .map(([k, v]) => `${Math.floor(v)} ${k}`)
                .join(' · ') || 'No cargo'}
            </small>
          </span>
        </p>
      ))}
    </section>
  );
}
export function SupplyGuide() {
  return (
    <div className={styles.supplyGuide}>
      <h3>From forest to fortress</h3>
      <p>
        <GameIcon name="wood" /> Forest → assigned woodcutters → delivered logs
      </p>
      <p>
        <GameIcon name="planks" /> 4 logs → staffed sawmill → 3 planks
      </p>
      <p>
        <GameIcon name="stone" /> Stone deposit → assigned miners → delivered stone
      </p>
      <p>
        <GameIcon name="toys" /> 3 planks + 1 stone → staffed workshop → 4 toys
      </p>
      <p>
        <GameIcon name="army" /> Toys + planks → guards, rangers and cannons
      </p>
      <small>
        Storehouses shorten deliveries. Cottages welcome elves and provide housing. Roads are optional: workers
        move 50% faster on paved tiles.
      </small>
    </div>
  );
}
export function ThreatBrief({ g }: { g: sim.Game }) {
  const r = sim.readiness(g),
    enemies = sim.forecast(g);
  const air = enemies.filter((e) => e === 'witch').length;
  const direction =
    ({ 1: 'West forest', 2: 'South road', 6: 'East bank', 9: 'West forest' } as Record<number, string>)[g.day] ??
    'West, east & south';
  return (
    <>
      <div className={styles.readiness} data-level={r.label}>
        <strong>{r.label}</strong>
        <span>{enemies.length} raiders</span>
      </div>
      {enemies.length > 0 && (
        <>
          <p>
            {direction} ·{' '}
            {enemies.includes('king') ? 'The Hollow King' : air ? air + ' flying witches' : 'Ground raid'}
          </p>
          <div className={styles.tiles}>
            <div>
              <GameIcon name="army" size={32} />
              <strong>{g.troops.length}</strong>
              <small>Defenders</small>
            </div>
            <div>
              <GameIcon name="cheer" size={32} />
              <strong>{g.troops.filter((t) => t.kind === 'ranger').length}</strong>
              <small>Rangers</small>
            </div>
            <div>
              <GameIcon name="build" size={32} />
              <strong>{g.buildings.filter((b) => b.kind === 'nutcracker' && b.progress === 1).length}</strong>
              <small>Towers</small>
            </div>
          </div>
          <p>
            {!g.troops.length
              ? 'Train guards at a toy workshop.'
              : air
                ? 'Cover the Keep with rangers and watchtowers.'
                : g.day === 2
                  ? 'Guard the south road before sunset.'
                  : 'Guard the roads into your market.'}
          </p>
          {r.warnings.length > 0 && (
            <details>
              <summary>Preparation tips · {r.warnings.length}</summary>
              <ul>
                {r.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </>
  );
}
