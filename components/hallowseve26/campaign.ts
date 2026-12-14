import { attractions, venues } from './festival';
import type { Kind } from './simulation';
export const CHAPTERS = [
  ['October 31', 'The first lantern', 0],
  ['November 1', 'The First Snow', 240],
  ['November 5', 'Bonfire Night', 240],
  ['November 12', 'The Winter Market', 240],
  ['November 19', 'The Frozen Lake', 300],
  ['November 26', 'The Christmas Express', 300],
  ['December 1', 'Advent Begins', 300],
  ['December 6', 'The Toymaker’s Secret', 300],
  ['December 12', 'The Northern Lights', 360],
  ['December 18', 'The Grand Festival', 360],
  ['December 23', 'The Longest Night', 360],
  ['December 24', 'Christmas Eve', 360],
] as const;
export const BUILD_INFO: Record<Kind, { seconds: number; requires: string; produces: string; goal: string }> = {
  ...(Object.fromEntries(
    attractions.map((k) => [
      k,
      {
        seconds: k === 'cocoa' ? 12 : 24,
        requires: 'Opens in chapter ' + venues[k][1],
        produces: 'Coins and Christmas Spirit',
        goal: venues[k][4],
      },
    ]),
  ) as Record<keyof typeof venues, { seconds: number; requires: string; produces: string; goal: string }>),
  hearth: {
    seconds: 0,
    requires: 'Your protection',
    produces: 'Shared storage and a safe home',
    goal: 'Keep its lantern burning until Christmas.',
  },
  home: {
    seconds: 45,
    requires: 'A builder crew',
    produces: '6 housing spaces and 2 new elves',
    goal: 'Grow your workforce and make room for soldiers.',
  },
  store: {
    seconds: 60,
    requires: 'A reachable route',
    produces: 'A nearer delivery point',
    goal: 'Shorter journeys mean more supplies before sunset.',
  },
  lumber: {
    seconds: 45,
    requires: '1–3 assigned elves and a forest within 13 tiles',
    produces: 'Logs carried to storage',
    goal: 'Supply buildings and the sawmill.',
  },
  quarry: {
    seconds: 45,
    requires: '1–3 assigned elves and stone within 13 tiles',
    produces: 'Stone carried to storage',
    goal: 'Raise walls, towers and toy defences.',
  },
  sawmill: {
    seconds: 60,
    requires: '1 assigned operator; 4 logs per batch',
    produces: '3 planks per 5 seconds of work',
    goal: 'Supply cottages, workshops and your army.',
  },
  workshop: {
    seconds: 75,
    requires: '1 assigned operator; 3 planks + 1 stone per batch',
    produces: '4 toys per 5 seconds; recruitment',
    goal: 'Turn your economy into a Christmas army.',
  },
  wall: {
    seconds: 10,
    requires: 'A builder; leave a gate',
    produces: 'A barrier against ground raiders',
    goal: 'Delay attackers while your defenders fight. Witches fly over.',
  },
  gate: {
    seconds: 15,
    requires: 'A builder; a clear approach',
    produces: 'A friendly entrance through walls',
    goal: 'Keep deliveries moving while blocking ground raiders.',
  },
  road: {
    seconds: 0,
    requires: '1 stone per tile; no worker needed',
    produces: '50% faster friendly movement',
    goal: 'Optional: connect busy delivery routes. Buildings work without roads.',
  },
  nutcracker: {
    seconds: 40,
    requires: 'A builder; enemies within 9 tiles',
    produces: '28 damage each second; ground + air',
    goal: 'Cover the Keep and shoot down witches.',
  },
  snowglobe: {
    seconds: 40,
    requires: 'A builder; enemies within 7 tiles',
    produces: 'Area slowing and light ground damage',
    goal: 'Hold groups in range of your other defences.',
  },
  jackbox: {
    seconds: 50,
    requires: 'A builder; enemies within 7 tiles',
    produces: '48 area damage every 2.5 seconds; ground only',
    goal: 'Break dense groups of zombies and pumpkins.',
  },
};
export const POWERS = {
  cheer: {
    name: 'Christmas Cheer',
    cooldown: 25,
    duration: 0,
    radius: 7,
    heal: 90,
    damage: 50,
    damageRadius: 5,
    description: 'Heal Santa and nearby soldiers by 90. Damage close raiders by 50 and slow them for 4 seconds.',
    when: 'Use when your front line is wounded and enemies are close.',
  },
  blessing: {
    name: 'Winter Blessing',
    cooldown: 40,
    duration: 10,
    radius: 8,
    description: 'Nearby friendly troops and buildings take half damage for 10 seconds.',
    when: 'Use just before a large group reaches your walls or Keep.',
  },
} as const;
export type TipId =
  | 'welcome'
  | 'orders'
  | 'powers'
  | 'crews'
  | 'delivery'
  | 'builders'
  | 'planks'
  | 'road'
  | 'idle'
  | 'blocked'
  | 'exhausted'
  | 'sunset'
  | 'wounded'
  | 'witches'
  | 'liberate';
export const TIPS: Record<TipId, { who: string; text: string; action: string }> = {
  welcome: {
    who: 'Pip · Head elf',
    text: 'Protect the lantern until dawn.',
    action: 'Meet your guards',
  },
  orders: {
    who: 'Captain Holly',
    text: 'Select the guards, then tap Guard and choose a spot.',
    action: 'Select the guards',
  },
  powers: {
    who: 'Captain Holly',
    text: 'Use Santa’s magic when raiders get close.',
    action: 'Inspect Santa’s gifts',
  },
  crews: {
    who: 'Pip · Head elf',
    text: 'Build a cocoa stall. Guard the south road.',
    action: 'Open the market',
  },
  delivery: {
    who: 'Pip · Head elf',
    text: 'Your first delivery is here!',
    action: 'See the supply chain',
  },
  builders: {
    who: 'Pip · Head elf',
    text: 'Assign builders at the foundations.',
    action: 'Find construction',
  },
  planks: {
    who: 'Pip · Head elf',
    text: 'Staff a sawmill to make planks.',
    action: 'Find the sawmill',
  },
  road: {
    who: 'Pip · Head elf',
    text: 'Elves move 50% faster on roads.',
    action: 'Inspect roads',
  },
  idle: {
    who: 'Pip · Head elf',
    text: 'Some elves need work.',
    action: 'Manage crews',
  },
  blocked: {
    who: 'Pip · Head elf',
    text: 'Route blocked. Leave a gate or path.',
    action: 'Find the worker',
  },
  exhausted: {
    who: 'Pip · Head elf',
    text: 'Choose a new gathering site.',
    action: 'Find resources',
  },
  sunset: {
    who: 'Captain Holly',
    text: 'Nightfall is near.',
    action: 'Scout tonight',
  },
  wounded: {
    who: 'Captain Holly',
    text: 'Move Santa near wounded soldiers to heal them.',
    action: 'Inspect Cheer',
  },
  witches: {
    who: 'Captain Holly',
    text: 'Witches fly. Use rangers or watchtowers.',
    action: 'Scout the witches',
  },
  liberate: {
    who: 'Captain Holly',
    text: 'Free all three camps before Christmas.',
    action: 'Find a clan camp',
  },
};
