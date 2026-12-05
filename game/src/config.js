// KESTREL SALVAGE — config: every number the game balances on, in one place.
// A salvage tug works the derelict Halcyon ring station: scan wrecks, cut them free
// with the beam, haul them back to the bay, spend credits on upgrades, finish the manifest.
export const STEP = 1 / 60;
/** Internal pixel buffer: the game is drawn at 640x360 and scaled 2x, smoothing off. */
export const VIEW = { width: 640, height: 360 };
export const WORLD = { width: 3600, height: 2400 };
export const STATION = { x: 1800, y: 1200, radius: 520 };
/** The looming banded planet, between the ring and the first wrecks. */
export const PLANET = { x: 1150, y: 350, radius: 420 };
/** A small cratered moon, out past the far wrecks. */
export const MOON = { x: 2300, y: 400, radius: 80 };
export const BAY = { angle: -Math.PI / 2, reach: 110 };
export const BEST_KEY = 'kestrel-salvage-best';

export const SHIP = {
  radius: 13,
  accel: 300,
  turnSpeed: 3.4,
  maxSpeed: 330,
  brake: 420,
  fuelMax: 100,
  fuelDrain: 2.8,
  fuelRefill: 30,
  hullMax: 100,
  cargoMax: 1,
};

export const SCAN = { range: 1500, cooldown: 1.2 };
export const CUT = { reach: 78, breakOff: 150, seconds: 2.6, secondsMk2: 1.3 };
export const COLLIDE = { damage: 4, invincible: 1.0, bounce: 0.55 };

/** The six wrecks of the Halcyon ring: name, value in credits, world position. */
export const WRECKS = [
  { name: 'Reactor core, Kestrel-class', value: 220, x: 1350, y: 750 },
  { name: 'Crew manifest fragment', value: 90, x: 2560, y: 620 },
  { name: 'Nav core, Halcyon ring', value: 160, x: 2900, y: 1500 },
  { name: 'Hydroponics seed vault', value: 130, x: 2350, y: 2050 },
  { name: "Captain's log, SS Meridian", value: 110, x: 900, y: 1900 },
  { name: 'Fusion coil array', value: 190, x: 1650, y: 280 },
];

export const UPGRADES = [
  { key: '1', name: 'BEAM MK II', cost: 150, desc: 'cut twice as fast' },
  { key: '2', name: 'FUEL TANK +50', cost: 120, desc: 'bigger tank' },
  { key: '3', name: 'THRUSTERS +35%', cost: 180, desc: 'faster burns' },
];

/** Pixel palette: warm salvage orange against teal nebula, green HUD readouts. */
export const PALETTE = {
  space: '#070a18',
  nebulaPink: '#c44a7c',
  nebulaTeal: '#1f7a8c',
  nebulaOrange: '#c96a2e',
  planetBand1: '#c98a4a',
  planetBand2: '#a86a38',
  planetBand3: '#e8b06a',
  planetBand4: '#8a5a30',
  planetRim: '#f2c078',
  ringMetal: '#5a6270',
  ringDark: '#2e3440',
  ringLight: '#8b95a6',
  hazard: '#e8c33a',
  window: '#ffd97a',
  beacon: '#ff4d4d',
  tugHull: '#d8d3c3',
  tugAccent: '#e86a2e',
  tugDark: '#3a3f4a',
  beam: '#7df9ff',
  beamCore: '#eaffff',
  spark: '#ffd23a',
  hudGreen: '#7dff8a',
  hudDim: '#9fb8a8',
  hudPanel: 'rgba(8, 18, 14, 0.85)',
  hudBorder: '#2e5a44',
  text: '#e8f2e4',
  debris1: '#6b5a4a',
  debris2: '#7a6a55',
  debris3: '#4a4a58',
};
