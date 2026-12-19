// Skyhook Archipelago — the island world: terrain, runway, rings, landmarks.
// Everything is deterministic from coordinates, so the same coast greets every
// pilot and screenshots render the exact world the player flies.

export const WORLD = {
  seaLevel: 0,
  runway: { x: 0, z: 0, heading: 0, length: 920, width: 46, elevation: 14 },
  homeName: 'Ternfield',
};

// Island peaks: [x, z, radius, height]. The runway island sits at the origin;
// a volcanic cone, a lighthouse islet and a farming island ring it.
const PEAKS = [
  [0, -500, 1500, 120], [900, 300, 1100, 150], [-1100, 500, 1200, 170],
  [2600, 2400, 1700, 620], [-2900, 2600, 1500, 430], [3400, -1800, 1400, 380],
  [-3400, -2200, 1600, 520], [600, 4300, 1800, 300], [-800, -4600, 1700, 340],
  [5200, 600, 1300, 260], [-5400, -400, 1400, 300], [1800, -3400, 900, 210],
  [-1900, 3800, 1000, 240], [4600, 4200, 1200, 330], [-4700, 4600, 1100, 280],
];

function ridgeNoise(x, z) {
  return Math.sin(x * 0.0011 + z * 0.0007) * 26
    + Math.sin(x * 0.0037 - z * 0.0029) * 13
    + Math.sin((x + z) * 0.0091) * 4.5
    + Math.sin(x * 0.021) * Math.cos(z * 0.017) * 1.6;
}

// Terrain height in metres at (x east, z north). Sea floor is negative.
export function terrainHeight(x, z) {
  let h = -26;
  for (const [px, pz, r, ph] of PEAKS) {
    const dx = x - px, dz = z - pz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 4) h += ph * Math.exp(-d2 * 1.65);
  }
  if (h > -4) h += ridgeNoise(x, z) * Math.min(1, (h + 4) / 60);
  // Flatten the airfield plateau and the southern approach corridor so
  // runway 36 finals are not flown into a hillside.
  const rx = Math.abs(x), rz = z < 0 ? Math.abs(z) * 0.42 : Math.abs(z);
  const flat = smoothstep(560, 240, Math.max(rx * 1.9, rz));
  h = h * (1 - flat) + WORLD.runway.elevation * flat;
  return h;
}

export function smoothstep(edge0, edge1, v) {
  const t = Math.min(1, Math.max(0, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// Colour of a terrain cell by height, slope and a patchwork-field hash.
export function terrainColour(x, z, h, slope) {
  if (h < 1.6) return '#e8d9a8';                       // wet sand
  if (h < 5) return '#dcc98d';                         // dry beach
  if (slope > 0.85) return h > 575 ? '#eef3f7' : '#7d7468'; // rock / snowcap
  if (h > 590) return '#f2f6fa';
  if (h > 390) return '#8a7f6d';
  const field = hash2(Math.floor(x / 190), Math.floor(z / 190));
  if (h < 46 && field > 0.62) return ['#c9a94e', '#b5b95a', '#d9bd6a'][Math.floor(field * 97) % 3];
  if (field > 0.45) return '#4d8f4a';
  return field > 0.22 ? '#3f7f43' : '#35703d';
}

// The ring course: a climbing slalom from Ternfield over the bay to the
// volcano and home. Each ring: centre, radius, facing heading (radians).
export const RINGS = [
  { x: 0, y: 150, z: 1050, r: 52, name: 'Harbour Gate' },
  { x: 620, y: 230, z: 1900, r: 50, name: 'Gullwing Turn' },
  { x: 1500, y: 330, z: 2350, r: 48, name: 'Volcano Shoulder' },
  { x: 2550, y: 560, z: 2650, r: 54, name: 'Crater Crown' },
  { x: 3300, y: 430, z: 1500, r: 48, name: 'Tradewind Drop' },
  { x: 2900, y: 260, z: 300, r: 46, name: 'Lighthouse Line' },
  { x: 1750, y: 190, z: -650, r: 46, name: 'Ferry Crossing' },
  { x: 650, y: 150, z: -1250, r: 50, name: 'Finals Gate' },
];

// Landmark waypoints for the Island Tour mission.
export const LANDMARKS = [
  { x: 2950, y: 300, z: -1150, r: 260, name: 'Pale Lighthouse' },
  { x: 2600, y: 700, z: 2400, r: 420, name: 'Mount Sable crater' },
  { x: -2900, y: 520, z: 2600, r: 380, name: 'Twin Falls ridge' },
  { x: -3400, y: 620, z: -2200, r: 400, name: 'Old observatory peak' },
  { x: 600, y: 420, z: 4300, r: 380, name: 'Wind farm headland' },
  { x: 0, y: 170, z: 0, r: 320, name: 'Ternfield tower' },
];

// Deterministic scatter: trees, houses and turbines near a point.
export function scatterNear(cx, cz, radius) {
  const out = [];
  const cell = 90;
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
    const r = hash2(ix * 3.1, iz * 7.7);
    if (r > 0.42) continue;
    const x = ix * cell + hash2(ix, iz) * cell;
    const z = iz * cell + hash2(iz, ix) * cell;
    const h = terrainHeight(x, z);
    if (h < 4 || h > 300) continue;
    if (Math.abs(x) < 90 && Math.abs(z) < 620) continue; // keep the strip clear
    const town = Math.hypot(x - 420, z - 260) < 520 || Math.hypot(x + 2300, z - 1500) < 420;
    out.push({ x, z, h, kind: town && r < 0.2 ? 'house' : 'tree', s: 0.8 + r * 1.5, seed: r });
  }
  return out;
}

export const TURBINES = [
  [520, 4150], [760, 4320], [380, 4380], [980, 4480], [180, 4250], [700, 4050],
].map(([x, z]) => ({ x, z, h: terrainHeight(x, z) }));

export const BOATS = [
  { x: 900, z: 900, heading: 0.7 }, { x: -1400, z: -900, heading: 2.4 },
  { x: 2100, z: -1600, heading: -0.5 }, { x: -700, z: 2100, heading: 1.2 },
];

export function onRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.width / 2 && Math.abs(z - r.z) <= r.length / 2;
}

export function compassName(deg) {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return names[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}
