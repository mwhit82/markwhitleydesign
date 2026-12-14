import type { Game, Kind, Point } from './simulation';

// Permanent enchantments attach to buildings by kind, so rebuilding restores the magic.
export const wonders = [
  ['Grand Christmas Carousel', 100, 'carousel', 'Three families ride together. Each ride earns 6 extra coins.'],
  ['Tree of a Thousand Wishes', 150, 'hearth', 'Every fulfilled wish grows the tree and earns 3 extra Spirit.'],
  ['North Pole Express', 200, 'station', 'Lay tracks from the station. Carry families or haul supplies.'],
  ['Crystal Ice Palace', 300, 'rink', 'Six skating families at once. Each skate earns 4 extra Spirit.'],
  ['Aurora Observatory', 350, 'maze', 'Northern Lights are free. Every visit earns 1 extra Spirit.'],
  ['Santa’s Flying Academy', 400, 'deer', 'Launch the flying train and double the pace of arrivals.'],
  ['Grand Toy Factory', 500, 'workshop', 'Double toy batches. Toy shop sales earn 8 extra coins.'],
  ['Kingdom Above the Clouds', 1000, 'hearth', 'A floating royal village. Double all visitor Spirit.'],
] as const;
export const parties = [
  ['Festival of Lights', 10, 'Build faster under golden lanterns.'],
  ['Toy parade', 20, 'Double visitor spending.'],
  ['Great Snowfall', 15, 'Skating earns 5 extra Spirit.'],
  ['Reindeer Festival', 25, 'Welcome families twice as often.'],
  ['Northern Lights', 35, 'Every visit earns 3 extra Spirit.'],
  ['New Year fireworks', 50, 'Each fulfilled wish earns 20 Spirit.'],
] as const;
export const specialists = [
  ['Juniper', 'Master builder', '25% faster construction'],
  ['Pippin', 'Stationmaster', 'Trains travel 50% faster'],
  ['Noelle', 'Wish keeper', '2 Spirit per fulfilled wish'],
  ['Cedar', 'Master carver', '50% faster workshops'],
] as const;
export const regions = [
  ['Sugarpine Woods', -22, -21, 'wood', 'Amber pinecone'],
  ['Moonlit Glade', -17, 24, 'stone', 'Moon crystal'],
  ['Sunrise Vale', 28, 10, 'planks', 'Golden bell'],
] as const;
export const trials = [
  ['Pumpkin stampede', 35, 'pumpkin', 16],
  ['Witches’ moon', 60, 'witch', 12],
  ['The King returns', 100, 'king', 3],
] as const;
export const decor = [
  'Peppermint path',
  'Golden paving',
  'Lantern',
  'Snow fir',
  'Gift stack',
  'Candy arch',
  'Ice star',
  'Erase',
];
export const services = ['Passenger', 'Freight', 'Flying'];
export const ranks = ['Snowy hamlet', 'Lantern village', 'Winter town', 'Christmas capital', 'Enchanted kingdom'];
export const thresholds = [0, 25, 65, 120, 200];
export function newBook() {
  return {
    built: [] as number[],
    marks: [] as (Point & { kind: number })[],
    route: [] as Point[],
    service: 0,
    miles: 0,
    trips: 0,
    party: -1,
    hosted: [] as number[],
    hired: [] as number[],
    lands: [] as number[],
    found: [] as number[],
    trial: 0,
    medals: [0, 0, 0],
    wishes: 0,
    guests: [] as Kind[],
    best: 0,
  };
}
export type Book = ReturnType<typeof newBook>;
export function validBook(b: Book, inside: (x: number, z: number) => boolean) {
  const int = (n: number, max = 1e9) => Number.isInteger(n) && n >= 0 && n < max;
  const set = (a: number[], max: number) =>
    Array.isArray(a) && a.length <= max && a.every((n) => int(n, max)) && new Set(a).size === a.length;
  const points = (a: Point[], max: number) =>
    Array.isArray(a) &&
    a.length <= max &&
    a.every((p) => Number.isInteger(p.x) && Number.isInteger(p.z) && inside(p.x, p.z));
  return (
    !!b &&
    set(b.built, 8) &&
    set(b.hired, 4) &&
    set(b.hosted, 6) &&
    set(b.lands, 3) &&
    set(b.found, 3) &&
    b.found.every((i) => b.lands.includes(i)) &&
    points(b.marks, 256) &&
    b.marks.every((m) => int(m.kind, 7)) &&
    points(b.route, 128) &&
    new Set([...b.route, ...b.marks].map((p) => p.x + ',' + p.z)).size === b.route.length + b.marks.length &&
    b.route.every((p, i) => !i || Math.abs(p.x - b.route[i - 1].x) + Math.abs(p.z - b.route[i - 1].z) === 1) &&
    int(b.service, 3) &&
    (b.service !== 2 || b.built.includes(5)) &&
    (!b.route.length || b.built.includes(2)) &&
    Number.isFinite(b.miles) &&
    b.miles >= 0 &&
    b.miles < Math.max(1, 2 * (b.route.length - 1)) &&
    int(b.trips) &&
    int(b.wishes) &&
    int(b.best) &&
    int(b.trial, 3) &&
    Number.isInteger(b.party) &&
    int(b.party + 1, 7) &&
    (b.party === -1 || b.hosted.includes(b.party)) &&
    Array.isArray(b.medals) &&
    b.medals.length === 3 &&
    b.medals.every((n) => int(n)) &&
    Array.isArray(b.guests) &&
    new Set(b.guests).size === b.guests.length &&
    b.guests.length <= 18
  );
}
export function magic(b: Book) {
  return (
    Math.min(40, b.marks.length) +
    new Set(b.marks.map((m) => m.kind)).size * 4 +
    b.built.length * 15 +
    b.hired.length * 4 +
    b.found.length * 10 +
    b.hosted.length * 3 +
    b.medals.filter(Boolean).length * 5 +
    Math.min(12, b.trips)
  );
}
export const rank = (b: Book) => thresholds.filter((n) => n <= magic(b)).length - 1;
export const active = (g: Game, i: number) =>
  g.village.book.built.includes(i) &&
  g.buildings.some((b) => b.kind === wonders[i][2] && b.progress === 1 && b.hp > 0);
export function partyCost(b: Book, i: number) {
  return i === 4 && b.built.includes(4) ? 0 : parties[i][1];
}
export function trainAt(b: Book, offset = 0) {
  const end = b.route.length - 1;
  if (end < 1) return;
  const u = (b.miles + 2 * end - offset) % (2 * end),
    d = end - Math.abs(end - u),
    i = Math.min(end - 1, Math.floor(d)),
    a = b.route[i],
    c = b.route[i + 1];
  return {
    x: a.x + (c.x - a.x) * (d - i),
    z: a.z + (c.z - a.z) * (d - i),
    angle: Math.atan2(c.x - a.x, c.z - a.z) + (u > end ? Math.PI : 0),
  };
}
export const nearby = (p: Point, i: number) => Math.hypot(p.x - regions[i][1], p.z - regions[i][2]) < 6;
export function holidayStep(g: Game, dt: number) {
  const v = g.village,
    b = v.book;
  if (!v.endless) return;
  if (b.route.length >= 4 && active(g, 2)) {
    const length = 2 * (b.route.length - 1);
    b.miles += dt * (b.hired.includes(1) ? 1.5 : 1) * (b.service === 2 ? 3 : 2);
    if (b.miles >= length) {
      b.miles %= length;
      b.trips++;
      const delivery = Math.min(10, Math.floor(length / 6));
      if (b.service === 1) {
        g.stock.wood += delivery;
        g.stock.stone += delivery;
        g.stock.planks += delivery;
      } else {
        v.nextTrain = 0;
        v.coins += delivery;
        v.spirit += delivery;
        v.daily.spirit += delivery;
      }
    }
  }
  if (Math.floor(g.time) !== Math.floor(g.time - dt)) {
    b.best = Math.max(b.best, magic(b));
    for (const i of b.lands) {
      if (
        !b.found.includes(i) &&
        g.buildings.some((site) => site.progress === 1 && site.kind !== 'road' && nearby(site, i))
      ) {
        b.found.push(i);
        v.spirit += 50;
        v.daily.spirit += 50;
        g.message = regions[i][4] + ' discovered · +50 Spirit';
        g.messageTime = 6;
      }
      if (b.found.includes(i) && Math.floor(g.time) % 30 === 0) g.stock[regions[i][3]] += 10;
    }
  }
}
