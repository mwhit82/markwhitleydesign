import { newBook } from './wonders';
import type { Actor, Kind } from './simulation';
export const venues = {
  cocoa: ['Hot chocolate', 2, 0, 2, 'Warm cold hands and welcome your first families.'],
  bakery: ['Gingerbread bakery', 3, 6, 2, 'Bake extra biscuits for every visiting family.'],
  toyshelf: ['Toy shop', 4, 10, 2, 'Trade a workshop toy for a premium sale.'],
  baubles: ['Bauble boutique', 4, 12, 2, 'Handmade ornaments make every visit happier.'],
  grotto: ['Santa’s grotto', 5, 15, 2, 'Grant a wish and double the Spirit reward.'],
  post: ['Christmas post office', 3, 8, 2, 'Letters double rewards for matching a wish.'],
  inn: ['Village inn', 4, 18, 3, 'Room for four additional families to stay.'],
  station: ['Christmas Express', 6, 24, 3, 'Trains bring families twice as often and deliver timber.'],
  rink: ['Frozen lake', 5, 12, 3, 'Take a spin on the ice. Room for three families.'],
  carousel: ['Star carousel', 6, 24, 3, 'Ride painted ponies for extra coins.'],
  snowball: ['Snowball game', 2, 5, 2, 'Ring the bell for a Spirit bonus.'],
  sled: ['Sledging hill', 5, 12, 3, 'Race downhill on polished wooden sleds.'],
  icing: ['Biscuit studio', 3, 8, 2, 'Decorate biscuits for extra coins when the bakery is open.'],
  deer: ['Reindeer paddock', 7, 18, 3, 'Feed the reindeer for extra Spirit.'],
  railway: ['Little railway', 8, 26, 3, 'A miniature train ride with premium tickets.'],
  maze: ['Lantern maze', 9, 20, 3, 'Follow enchanted lights to earn extra Spirit.'],
  snowman: ['Snowman garden', 2, 4, 2, 'Build a snow friend to take home in a memory.'],
  parade: ['Light parade', 10, 32, 3, 'A golden procession doubles the Spirit reward.'],
} as const;
export type Venue = keyof typeof venues;
export function isVenue(k: Kind): k is Venue {
  return Object.hasOwn(venues, k);
}
export const attractions = Object.keys(venues) as Venue[];
export const nights = [
  'Lantern watch',
  'Pumpkin rush',
  'Bonfire procession',
  'The Bone Company',
  'Witches over the ice',
  'The haunted express',
  'Cursed forest',
  'Toy thieves',
  'Northern coven',
  'Midnight parade',
  'The longest night',
  'The Hollow King',
];
export const wishes: Venue[] = [
  'cocoa',
  'cocoa',
  'bakery',
  'toyshelf',
  'rink',
  'station',
  'grotto',
  'railway',
  'maze',
  'parade',
  'deer',
  'grotto',
];
export type Family = Actor & {
  id: number;
  wish: Venue;
  target: number;
  state: 'arriving' | 'queuing' | 'playing' | 'leaving';
  wait: number;
  joy: number;
  visited: number[];
};
export type Difficulty = 'Storybook' | 'Adventurer' | 'Commander';
export function festival(difficulty: Difficulty = 'Adventurer') {
  return {
    difficulty,
    book: newBook(),
    coins: 10,
    spirit: 0,
    happy: 0,
    visits: 0,
    nextTrain: 0,
    families: [] as Family[],
    auto: false,
    lit: false,
    festivalTime: 0,
    ward: 0,
    endless: false,
    season: 0,
    groups: [[], [], []] as number[][],
    line: false,
    report: '',
    lost: [] as Kind[],
    rebuild: [] as Kind[],
    daily: { happy: 0, toys: 0, spirit: 0 },
    manual: [] as number[],
  };
}
export type Festival = ReturnType<typeof festival>;
export const familyName = (id: number) =>
  ['Robin', 'Bramble', 'Winter', 'Starling', 'Holly', 'Frost', 'Snow', 'Birch'][id % 8];
export const elfName = (id: number) =>
  ['Pip', 'Sprig', 'Berry', 'Clover', 'Jingle', 'Hazel', 'Fern', 'Button', 'Ginger', 'Flint', 'Tinsel', 'Nutmeg'][
    id % 12
  ];

export function dailyWish(day: number, v: Festival) {
  return v.endless ? attractions[(v.season * 7) % attractions.length] : wishes[day - 1];
}
