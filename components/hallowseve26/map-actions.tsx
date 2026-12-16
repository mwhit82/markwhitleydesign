import { useEffect, useRef, useState } from 'react';
import * as sim from './simulation';
import { GameIcon } from './icons';
import { elfName } from './festival';
import { SymbolIcon } from './village-controls';
import styles from './game.module.css';

export type MapTarget = {
  point: sim.Point;
  left: number;
  top: number;
  site?: number;
  deposit?: number;
  shrine?: number;
  camp?: number;
};
export function MapActions({
  target,
  g,
  selected,
  run,
  close,
  inspect,
  build,
}: {
  target: MapTarget;
  g: sim.Game;
  selected: number[];
  run: (fn: (game: sim.Game) => void | boolean) => void;
  close: () => void;
  inspect: () => void;
  build: () => void;
}) {
  const [error, setError] = useState('');
  const [choice, choose] = useState<'Santa' | 'Guard' | 'Attack' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    el?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }, [target, choice]);
  const site = g.buildings.find((s) => s.id === target.site);
  const deposit = g.deposits.find((d) => d.id === target.deposit);
  const shrine = g.shrines.find((s) => s.id === target.shrine);
  const camp = g.camps.find((c) => c.id === target.camp);
  const elf = g.elves.find((e) => e.id === selected[0]),
    santa = selected[0] === 0 || choice === 'Santa';
  const troops = selected.length > 0 && !elf && !santa;
  const day = g.phase === 'day',
    ground = !site && !deposit && !camp && !shrine;
  const job = sim.mapJob(g, site, deposit);
  const worker =
    job?.type === 'build'
      ? site?.progress === 1
        ? 'Repair'
        : 'Build'
      : job?.type === 'operate'
        ? site?.kind === 'workshop'
          ? 'Craft'
          : 'Saw'
        : job?.type === 'harvest'
          ? deposit?.resource === 'stone' || site?.kind === 'quarry'
            ? 'Mine'
            : 'Chop'
          : 'Move';
  const who = elf
    ? elfName(elf.id)
    : santa
      ? 'Santa'
      : troops
        ? selected.length === 1
          ? '1 guard'
          : selected.length + ' guards'
        : (choice ?? '');
  const where = site
    ? sim.CATALOG[site.kind].name
    : deposit
      ? deposit.resource === 'wood'
        ? 'Forest'
        : 'Stone'
      : (camp?.name ?? shrine?.name ?? 'Here');
  const point = target.point;
  const go = (game: sim.Game, ability?: 'cheer' | 'blessing') => sim.moveSanta(game, point, ability);
  const command = (type: sim.Order['type'], nearest = false) =>
    run((game) => {
      const group = nearest
        ? [...game.troops].sort((a, b) => sim.distance(a, point) - sim.distance(b, point)).slice(0, 1)
        : game.troops;
      sim.command(game, troops ? selected : group.map((t) => t.id), type, point);
    });
  const tactic = choice === 'Attack' ? 'attack' : 'guard';
  const send = () =>
    run((game) => {
      if (sim.dispatchElf(game, elf?.id, point, job)) return;
      setError(game.message);
      return false;
    });
  const action = (icon: string, label: string, click: () => void, disabled = false, aria = label) => (
    <button type="button" aria-label={aria} onClick={click} disabled={disabled}>
      {icon === 'view' ? <SymbolIcon name="view" /> : <GameIcon name={icon} size={26} />}
      {label}
    </button>
  );
  const ready = g.santa.recovering <= 0;
  const below = target.top < Math.min(190, window.innerHeight * 0.5);
  return (
    <>
      <span className={styles.spot} style={{ left: target.left, top: target.top }} aria-hidden="true" />
      <div
        ref={root}
        data-quick
        onKeyDown={(e) => {
          if (choice && e.key === 'Escape') {
            e.preventDefault();
            choose(null);
          }
        }}
        role="group"
        aria-label="Map actions"
        className={styles.quick}
        style={{
          left: Math.min(window.innerWidth - 163, Math.max(163, target.left)),
          top: below ? Math.max(86, target.top + 20) : Math.min(target.top - 18, window.innerHeight - 86),
        }}
        data-below={below}
      >
        <strong>
          {who && (
            <>
              {who} <span aria-hidden="true">→</span>{' '}
            </>
          )}
          {where}
        </strong>
        <div>
          {choice === 'Guard' || choice === 'Attack' ? (
            <>
              {action('army', 'Nearest', () => command(tactic, true))}
              {action('army', 'All ' + g.troops.length, () => command(tactic))}
            </>
          ) : troops ? (
            <>
              {action('move', 'Move', () => command('move'))}
              {action('army', 'Guard', () => command('guard'))}
              {action('attack', 'Attack', () => command('attack'))}
            </>
          ) : (
            <>
              {elf &&
                day &&
                action(
                  job ? (job.type === 'harvest' ? (worker === 'Mine' ? 'stone' : 'wood') : 'build') : 'move',
                  worker,
                  send,
                )}
              {!elf && !santa && day && job && action('followers', worker, send)}
              {!elf && !santa && day && ground && action('followers', 'Elf', send, false, 'Send elf')}
              {!elf &&
                (shrine && !shrine.restored && day
                  ? action('santa', 'Restore', () => run((game) => sim.restoreShrine(game, shrine.id)), !ready)
                  : action(
                      santa ? 'move' : 'santa',
                      santa ? 'Move' : 'Santa',
                      () => {
                        if (santa) run((game) => go(game));
                        else {
                          setError('');
                          choose('Santa');
                        }
                      },
                      !ready,
                      santa ? 'Move' : 'Send Santa',
                    ))}
              {santa &&
                action('cheer', 'Cheer', () => run((game) => go(game, 'cheer')), !ready || g.santa.burst > 0)}
              {santa &&
                action(
                  'blessing',
                  'Shield',
                  () => run((game) => go(game, 'blessing')),
                  !ready || g.santa.blessing > 0,
                )}
              {!santa && day && ground && action('build', 'Build', build, false, 'Build here')}
              {!santa &&
                !elf &&
                action(
                  camp ? 'attack' : 'army',
                  camp ? 'Attack' : 'Guard',
                  () => {
                    setError('');
                    choose(camp ? 'Attack' : 'Guard');
                  },
                  !g.troops.length,
                )}
            </>
          )}
          {!choice && (site || deposit) && action('view', 'Details', inspect)}
          {choice ? (
            <button type="button" aria-label="Back" onClick={() => choose(null)}>
              <SymbolIcon name="back" />
            </button>
          ) : (
            <button type="button" aria-label="Close actions" onClick={close}>
              ×
            </button>
          )}
        </div>
        {error && <small role="status">{error}</small>}
      </div>
    </>
  );
}
