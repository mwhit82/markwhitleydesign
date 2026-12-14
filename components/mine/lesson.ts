import {
  counter,
  dist,
  gear,
  inShop,
  levels,
  nearest,
  objective,
  payday,
  pursuing,
  quote,
  targetTile,
} from '@/lib/mine/simulation';
import type { Session } from './session';

type Hint = { title: string; action: string; control?: string };

// Read live controls each time so connecting a controller mid-lesson changes the hint.
export function hint(s: Session): Hint | undefined {
  const { g, device, save } = s;
  const key = (keyboard: string, touch: string, pad: string) =>
    device === 'touch' ? touch : device === 'pad' ? pad : keyboard;
  const move = key('WASD', 'Drag left side', 'Left stick');
  const look = key('Drag or use arrows', 'Swipe', 'Right stick');
  const swing = key('Hold F or click', 'Hold Mine', 'Hold RT');
  const change = (tool: number) =>
    key('Press ' + (tool + 1), 'Tap ' + gear[g.tool], 'Press RB') +
    ' for the ' +
    gear[tool].toLowerCase();
  const w = pursuing(g);
  if (!g.lesson) {
    if (g.phase !== 'dig' || inShop(g)) return;
    if (w && !w.kind && save.wardenTip) {
      if (w.lost) return { title: 'Stay out of sight', action: 'Keep a wall or rock between you.' };
      if (w.notice > 0)
        return { title: 'Red eye! It saw you.', action: 'Hide behind a rock to lose the Warden.' };
      return {
        title: 'Wardens ignore magic',
        action: key('Hold Shift', 'Tap Slide', 'Hold LB') + ' to reach the mint circle.',
        control: 'ride',
      };
    }
    if (!w && g.hunter > 0 && save.magicTip) {
      const tool = g.ice > 0 ? 3 : 2;
      const equipped = g.tool === tool;
      return {
        title:
          tool === 3 ? 'Banish it before it thaws' : 'Freeze ' + levels[g.i].foe.replace('The ', 'the '),
        action: equipped ? key('Press F or click', 'Tap Cast', 'Press RT') : change(tool),
        control: equipped ? 'mine' : 'tool',
      };
    }
    if (!w && save.wardenTip && g.walkers.some((p) => p.investigate > 0 && dist(p, g) < 15))
      return { title: 'A Warden heard you', action: 'Blue means searching. Hide behind rock.' };
    return;
  }
  const ore = objective(g);
  const behind = Math.cos(Math.atan2(ore.x - g.x, ore.z - g.z) - g.yaw) < 0.25;
  if (inShop(g)) {
    if (!payday(g))
      return {
        title: 'We still need ore',
        action: key('Press R to go back', 'Tap Return', 'Press Y to go back'),
        control: 'market',
      };
    if (!counter(g))
      return { title: 'Meet the shopkeeper', action: 'Walk to the purple slime.', control: 'stick' };
    return {
      title: 'Sell for ' + quote(g) + ' credits',
      action: key('Press E', 'Tap Sell', 'Press X') + ' to bank your haul.',
      control: 'alarm',
    };
  }
  if (payday(g))
    return {
      title: 'Iron! That’s the whole order.',
      action: key('Press R', 'Tap Shop', 'Press Y') + ' to visit the shop.',
      control: 'market',
    };
  if (g.nodes[0].hp) {
    if (nearest(g) >= 0) {
      if (g.tool !== 0) return { title: 'Use your pickaxe', action: change(0), control: 'tool' };
      return {
        title: 'Mine copper with the pickaxe',
        action: swing + ' until it breaks.',
        control: 'mine',
      };
    }
    if (behind) return { title: 'Copper is behind you', action: look + ' to turn around.' };
    if (g.z < 1 && g.time < 8)
      return {
        title: 'Let’s earn your first upgrade',
        action: move + ' to move · ' + look + ' to look',
        control: 'stick',
      };
    return {
      title: 'Find the orange copper',
      action: 'Follow the arrow and get close.',
      control: 'stick',
    };
  }
  if (g.z < 16) {
    return {
      title: 'Copper in the pack!',
      action: g.slide
        ? 'Move forward to roll under the beam.'
        : key('Hold Shift', 'Tap Slide', 'Hold LB') + ' and move under the beam.',
      control: g.slide ? 'stick' : 'ride',
    };
  }
  if (g.z < 23) {
    return {
      title: g.falls ? 'I’ll help you jump' : 'Jump across the break',
      action: g.falls
        ? 'Keep moving towards the gap.'
        : key('Space', 'Jump', 'A') + ' while moving, or take the right path.',
      control: 'jump',
    };
  }
  if (!g.lesson.scanned)
    return {
      title: 'Find iron inside the rock',
      action: key('Press C', 'Tap Scan', 'Press View') + ' to reveal the seam.',
      control: 'scan',
    };
  if (g.tool !== 1) return { title: 'Drills cut through rock', action: change(1), control: 'tool' };
  if (targetTile(g) < 0)
    return {
      title: 'Find the silver seam',
      action: behind ? look + ' to face the arrow.' : 'Get close and face the silver rock.',
      control: 'stick',
    };
  return { title: 'Drill out the iron', action: swing + ' to fill the order.', control: 'mine' };
}
