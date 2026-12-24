export type Game = {
  slug: string; title: string; category: string; description: string; tone: string;
  artTitle: string; image?: string; alt?: string; platform?: string;
  metaStoreUrl?: string; comingSoon?: boolean;
};
export const games: Game[] = [
  {slug:'apezone',title:'ApeZone',category:'Meta Quest VR',description:'Swing through a jungle, plunge into an underground waterpark and hunt your friends in the dark. Free in Early Access on Quest.',tone:'rally',artTitle:'APEZONE',image:'/apezone/cover.webp',alt:'An ape reaches across a waterfall with a glowing pair of eyes in the trees.'},
  {slug:'rally-v2',title:'Pocket Rally V2',category:'Playable game',description:'Eight classic rally cars. Twelve routes across four seasons. Chase the weekly leaders or race your own ghost.',tone:'rally',artTitle:'POCKET RALLY V2',image:'/rally-v2/cover.webp',alt:'A blue Subaru Impreza on gold wheels slides through a forest bend, throwing gravel into the sunlight.'},
  {slug:'untitled-mine-game',title:'Untitled Mine Game',category:'Playable experiment',description:'Dodge Wardens and unlock slime skins across ten endless first-person mines. Play with touch, keyboard or controller.',tone:'mine',artTitle:'UNTITLED MINE GAME',image:'/mine/cover.webp',alt:'A yellow slime with a pickaxe in a glowing crystal mine'},
  {slug:'rally',title:'Pocket Rally Classic',category:'Playable experiment',description:'The original clay rally game, with karting, hover racing, motocross and multiplayer.',tone:'rally',artTitle:'POCKET\nRALLY.',image:'/rally/previews/v42/forest-1-weather-clear.webp',alt:'Handmade miniature forest rally course'},
  {slug:'soccer98',title:'Football meets Snake',category:'Playable experiment',description:'Retro football meets Snake. Every ball adds a defender. How long can you keep running?',tone:'rally',artTitle:'SOCCER98.',image:'/soccer98/cover.svg',alt:'Retro striped football pitch with a black-and-white-shirted player chased by red defenders'},
  {slug:'the-anomalous',title:'The Anomalous',category:'Playable experiment · By Fenn',description:'A fresh face. A very long night. Explore the lobby, find your colour and meet the night shift. Keyboard & mouse, or touch controls in portrait and landscape.',tone:'deader',artTitle:'THE\nANOMALOUS',image:'/deader/cover.png',alt:'Dimly lit horror room with a chained wooden door and ladder'},
  {slug:'hallowseve26',title:'Santa’s Village',category:'Playable game',description:'Build a Christmas market by day. Defend it with a toy army by night.',tone:'hallows',artTitle:'Santa’s Village',image:'/hallowseve26/village-market.webp',alt:'Santa waves beside an elf carrying a parcel in front of a decorated fir and snow-covered cottages.'},
  {slug:'pocket-racers-vr',title:'Pocket Racers VR',category:'Mixed Reality / Meta Quest',platform:'Meta Quest',description:'Tiny racing, big thrills. A mixed-reality racing experience that brings miniature cars and tracks into your real-world space.',tone:'racers',artTitle:'POCKET\nRACERS VR.',image:'/pocket-racers/snow-forest.webp',alt:'A blue miniature hatchback leads a red rival around a snowy forest bend, kicking up snow between red course flags.',comingSoon:true,
    // Set the official Meta Horizon Store URL here when the listing is ready.
    metaStoreUrl: undefined},
];
export const pocketRacers = games.find(game => game.slug === 'pocket-racers-vr')!;
export function gameDestination(game: Game) {
  return game.metaStoreUrl || `/playground/${game.slug}`;
}
