// Emberhold — every number the colony runs on, in one place: the grid and its layout, the
// season table, the buildings and what they cost, the needs and how fast they bite, the palette.
// A tuner changes this file alone; no other module owns a constant that changes how the game feels.

export const TITLE = 'Emberhold';
export const SUBTITLE = 'Hold the hearth through the Long Frost';

/** The valley: a 26 x 16 grid of plots, each TILE pixels square, drawn inside the map frame. */
export const GRID = { cols: 26, rows: 16, tile: 36 };

/** Where the map sits on the 1280 x 720 stage: clear of the top bar and the roster panel. */
export const FRAME = { x: 32, y: 88, w: 936, h: 576 };

/** One day is fifty seconds at 1x, so the twenty-day siege is about seventeen minutes. */
export const DAY_SECONDS = 50;
export const DAYS = 20;
export const DAYS_PER_SEASON = 5;
export const SPEEDS = [0, 1, 2, 3];

export const SEASONS = [
  {
    id: 'emberfall', name: 'Emberfall', tint: '#7d8a58',
    blurb: 'Mild air, dry wood, the last easy days.',
    warmthDrain: 1.0, emberBurn: 1.0, berryRegrow: 0.07, farm: true, snow: 0, foodDecay: 0,
  },
  {
    id: 'frost', name: 'Frost', tint: '#8fa0b4',
    blurb: 'The ground hardens and the bushes slow.',
    warmthDrain: 1.45, emberBurn: 1.25, berryRegrow: 0.03, farm: false, snow: 0.25, foodDecay: 0,
  },
  {
    id: 'deepwinter', name: 'Deepwinter', tint: '#c9d6e6',
    blurb: 'The hearth eats twice the fuel; the valley is bone-white.',
    warmthDrain: 1.95, emberBurn: 2.0, berryRegrow: 0, farm: false, snow: 1, foodDecay: 0.05,
  },
  {
    id: 'thaw', name: 'Thaw', tint: '#86a06a',
    blurb: 'The stream cracks open. Hold until the twentieth day.',
    warmthDrain: 0.9, emberBurn: 0.9, berryRegrow: 0.09, farm: true, snow: 0.15, foodDecay: 0,
  },
];

/** The valley as it is drawn: . meadow, , heather, = packed path, p pine, s scree, b berry,
 *  r rock outcrop, ~ stream, H the old hearth's flagstones. Rows are top to bottom. */
export const MAP_LAYOUT = [
  '~~~~..pppppppppppppppppppp',
  '~~~~..pppppppppppppppppppp',
  '~~~~..pppppppppppppppppprp',
  '~~......pppppppppppppppppp',
  '~~..,......===......pppppp',
  '~~.......r.=.....r..pppppp',
  '~~....,.===HHH===...pppppp',
  '~~.......,.HHH.,....pppppp',
  '~....r.....HHH.....,.ppppp',
  '~.......,..=..===,...ppppp',
  '~.ssss....,==.bbbbbb.ppppp',
  '~sssssss===.=,bbbbbb......',
  '~sssssss.......bbbb...,...',
  '~sssssssr..,.......r......',
  '~sssssss.........ssssss...',
  '~................ssssss...',
];

export const TILE_KIND = {
  meadow: { build: true, walk: true, name: 'Meadow' },
  heather: { build: true, walk: true, name: 'Heather' },
  path: { build: true, walk: true, name: 'Packed path' },
  pine: { build: false, walk: true, name: 'Pine stand' },
  scree: { build: true, walk: true, name: 'Scree' },
  berry: { build: false, walk: true, name: 'Berry bushes' },
  rock: { build: false, walk: false, name: 'Rock outcrop' },
  stream: { build: false, walk: false, name: 'Stream' },
  hearth: { build: false, walk: true, name: 'Hearth ring' },
};

/** What a plot holds before anyone works it. */
export const PLOT_YIELD = {
  pine: { wood: 14 },
  berry: { food: 26, foodMax: 30 },
  scree: { stone: 16 },
  rock: { stone: 22 },
};

/** Buildings: footprint w x h, cost, the work a crew must put in, and the one line the menu shows. */
export const BUILDINGS = {
  hearth: {
    name: 'Hearth', w: 3, h: 3, cost: { stone: 14, wood: 4 }, work: 14, icon: 'hearth',
    purpose: 'Warms a wide ring. Burns Ember each night — wood becomes heat.',
    hint: 'A second hearth warms more ground and doubles the fuel.',
  },
  shelter: {
    name: 'Shelter', w: 2, h: 2, cost: { wood: 9, stone: 2 }, work: 10, icon: 'shelter',
    purpose: 'Beds of pine and hide. Rest returns fast under a roof.',
    hint: 'Without one the folk sleep rough and wake slow.',
  },
  woodlot: {
    name: 'Woodlot', w: 1, h: 1, cost: { wood: 4 }, work: 6, icon: 'woodlot',
    purpose: 'Marks the nearby pines. Fellers take +2 wood a trip here.',
    hint: 'Clearing pines for farms costs the colony its forage.',
  },
  quarry: {
    name: 'Quarry', w: 1, h: 1, cost: { wood: 6, stone: 2 }, work: 8, icon: 'quarry',
    purpose: 'Cuts the scree. Masons take +3 stone a trip here.',
    hint: 'Needs scree under it — the pale ground in the south-west.',
  },
  forager: {
    name: "Forager's Hut", w: 1, h: 1, cost: { wood: 6 }, work: 6, icon: 'forager',
    purpose: 'A drying rack by the bushes. Foragers take +3 food a trip.',
    hint: 'Bushes fade in Deepwinter: bank food before it comes.',
  },
  farm: {
    name: 'Farm Plot', w: 2, h: 2, cost: { wood: 8, stone: 2 }, work: 9, icon: 'farm',
    purpose: 'Furrows that feed the colony — only in Emberfall and Thaw.',
    hint: 'Dead ground in Frost and Deepwinter. Plant early, eat later.',
  },
  storehouse: {
    name: 'Storehouse', w: 2, h: 2, cost: { wood: 10, stone: 4 }, work: 12, icon: 'storehouse',
    purpose: 'Raises every store by 40. The folk haul their take here.',
    hint: 'A full store wastes the trip: build shelves before the surplus.',
  },
  workshop: {
    name: 'Workshop', w: 2, h: 2, cost: { wood: 12, stone: 8 }, work: 14, icon: 'workshop',
    purpose: 'Tools of iron and ash: all work 25% faster, building too.',
    hint: 'Costly, and it pays back in every swing after.',
  },
};

/** The order the build menu lists them in, cheapest first for a new colony. */
export const BUILD_ORDER = ['shelter', 'woodlot', 'forager', 'quarry', 'farm', 'storehouse', 'hearth', 'workshop'];

/** The five hearthfolk. Cloak colours are their own; roles decide the default work. */
export const COLONISTS = [
  { name: 'Mara', role: 'woodcutter', cloak: '#a4552f', hood: '#c97a45', skin: '#e3b48d' },
  { name: 'Tobin', role: 'builder', cloak: '#4e6a52', hood: '#6d8a6a', skin: '#c99a74' },
  { name: 'Sela', role: 'forager', cloak: '#6b4d7a', hood: '#8b6b9a', skin: '#e8c3a1' },
  { name: 'Orin', role: 'mason', cloak: '#40566f', hood: '#5c7794', skin: '#b98a63' },
  { name: 'Wick', role: 'firekeeper', cloak: '#8a6a2c', hood: '#b08b3f', skin: '#d8ab84' },
];

export const ROLE_LABEL = {
  woodcutter: 'Woodcutter', builder: 'Builder', forager: 'Forager', mason: 'Mason', firekeeper: 'Firekeeper',
};

/** Needs: 0 empty, 100 full. Rates are per in-game second at 1x. */
export const NEEDS = {
  hungerDecay: 0.52,
  warmthDay: 0.15,
  warmthNight: 0.78,
  restAwake: 0.32,
  eatAt: 24, eatTo: 78, meal: 10, mealHunger: 46,
  warmAt: 55, warmTo: 88,
  sleepAt: 16, sleepTo: 82,
  hearthWarmth: 1.9,
  shelterRest: 4.2,
  roughRest: 0.9,
  healthCold: 0.9,
  healthStarve: 0.55,
  healthHeal: 0.35,
  collapseAt: 0,
};

/** Work: seconds of effort a trip costs, and what a trip carries before the workshop and huts. */
export const WORK = {
  chopSeconds: 2.6,
  forageSeconds: 2.2,
  quarrySeconds: 2.8,
  stokeSeconds: 4.0,
  stokeWood: 2,
  stokeEmber: 8,
  carry: { wood: 4, food: 6, stone: 4 },
  hutBonus: { wood: 2, food: 3, stone: 3 },
  toolsBonus: 1.25,
  walkSpeed: 2.35,
  walkSpeedWinter: 1.95,
  buildPerSecond: 1,
  builderBonus: 1.45,
};

/** The economy: starting stores, what a storehouse adds, ember burn and the score weights. */
export const ECONOMY = {
  start: { wood: 26, stone: 12, food: 44, ember: 14 },
  baseCap: 80,
  storeBonus: 40,
  emberCap: 60,
  nightBurn: 0.7,
  dayBurn: 0.09,
  farmFoodPerSecond: 0.55,
  farmOnlyLit: false,
  foodSpoil: 0.05,
  score: { day: 120, peak: 220, building: 60, resource: 1 },
};

/** The forecast: a fixed calendar of weather, two days of warning before each turn. */
export const EVENTS = [
  { day: 5, id: 'coldsnap', name: 'Cold snap', text: 'The wind turns — cold snap', span: 1 },
  { day: 8, id: 'blight', name: 'Blight', text: 'Blight — the berry bushes wither', span: 2 },
  { day: 11, id: 'gale', name: 'Gale', text: 'A gale gathers — work will slow', span: 1 },
  { day: 13, id: 'coldsnap', name: 'Cold snap', text: 'The wind turns — cold snap', span: 1 },
  { day: 16, id: 'blight', name: 'Blight', text: 'Blight — the berry bushes wither', span: 2 },
  { day: 18, id: 'thawwind', name: 'Thaw wind', text: 'A warm wind — the hearths need less', span: 1 },
];

/** The palette. Night indigo, moss and heather, warm amber, rust roofs, bone snow. */
export const COLORS = {
  ink: '#0c1120',
  deep: '#131a2c',
  panel: '#182136',
  panelEdge: '#2c3a58',
  text: '#e9e3d4',
  dim: '#9aa4b8',
  amber: '#f2a63f',
  ember: '#ff7a33',
  emberDeep: '#c74a18',
  bone: '#ece7da',
  rust: '#a8442c',
  rustDark: '#7c2f1f',
  moss: '#4f6b45',
  mossLight: '#6d8a5a',
  heather: '#6a5878',
  snow: '#dfe7f2',
  water: '#2b4a66',
  waterLight: '#3f6a8c',
  scree: '#7b8088',
  stone: '#9aa0a6',
  wood: '#8a5a34',
  woodDark: '#5d3b22',
  good: '#8fc072',
  warn: '#e5b95a',
  bad: '#d2604a',
};

/** A name for every plot the pointer can rest on. */
export const PLOT_LABEL = {
  meadow: 'Meadow', heather: 'Heather', path: 'Packed path', pine: 'Pine stand',
  scree: 'Scree', berry: 'Berry bushes', rock: 'Rock outcrop', stream: 'Stream', hearth: 'Hearth ring',
};
