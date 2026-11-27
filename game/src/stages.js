// Gobble & Gone — the three stages. Each stage is a 24 x 15 tile map drawn
// as text, so the layout is easy to read and tune. Legend:
//   # fence or wall (solid, blocks the farmer's sight)
//   . open floor
//   H haystack (solid, blocks sight)
//   B bush (walkable cover — hide here and the farmer cannot see you)
//   , low hedge (blocks walking; flutter over it)
//   T table (solid, blocks sight)
//   S cover nook (walkable cover, under a table or in a pantry shadow)
//   O oven (solid; blasts heat in front of it on a cycle)
//   K swinging carving knife (pendulum hazard, hangs from this anchor)
//   M moonlight pool (walkable, but the farmer spots you farther away)
//   ~ stream (solid)
//   C corn pickup (+25)   G golden corn (+100)
//   P turkey start   F farmer start   E exit
import { CONFIG } from './config.js';

export const STAGES = [
  {
    id: 1,
    name: 'Golden Farmyard',
    sub: 'Stage 1 of 3 — slip past Farmer Bram',
    hint: 'Hide in the bushes. Dash between cover. Reach the barn door!',
    palette: {
      floor: '#d9a441',
      floorAlt: '#cfa03c',
      dirt: '#b57e2e',
      wall: '#8a5a1d',
      wallTop: '#a06c24',
      hay: '#e8c25a',
      bush: '#5d8a3c',
      bushDark: '#466b2c',
      hedge: '#6f9a44',
      water: '#7fae8e',
      exit: '#7fb069',
    },
    farmer: { patrol: 56, chase: 132, vision: 225, coneHalf: 0.61 },
    waypoints: [
      [5, 3],
      [18, 3],
      [18, 11],
      [5, 11],
    ],
    oven: null,
    knives: [],
    moonlight: false,
    parTime: 75,
    map: [
      '########################',
      '#....B......C......P...#',
      '#..H.....,......,......#',
      '#......##......B....C..#',
      '#..C.....H....F........#',
      '#....,.......##.....E..#',
      '#.......B...........#..#',
      '#..H...C.....,.........#',
      '#....B....##....C......#',
      '#.......H..........B...#',
      '#..C......,....H.......#',
      '#.....B.........,..C...#',
      '#...H......C......B....#',
      '#..C.......B.......H...#',
      '########################',
    ],
  },
  {
    id: 2,
    name: 'Blazing Kitchen',
    sub: 'Stage 2 of 3 — the oven is lit and the knife is swinging',
    hint: 'Mind the oven blast — lure the farmer into it! Mind the knife!',
    palette: {
      floor: '#e8dcc0',
      floorAlt: '#dccfae',
      dirt: '#c9b489',
      wall: '#7a4a2b',
      wallTop: '#93582f',
      hay: '#e8c25a',
      bush: '#5d8a3c',
      bushDark: '#466b2c',
      hedge: '#6f9a44',
      water: '#7fae8e',
      exit: '#7fb069',
    },
    farmer: { patrol: 66, chase: 152, vision: 255, coneHalf: 0.7 },
    waypoints: [
      [12, 7],
      [18, 10],
      [6, 10],
      [6, 2],
    ],
    oven: { col: 5, row: 6, dir: 'E' }, // 2x2 block, blasts east
    knives: [{ col: 12, row: 4 }],
    moonlight: false,
    parTime: 80,
    map: [
      '########################',
      '#..T.....C......S...P..#',
      '#..........T.......T...#',
      '#..S...##.....C........#',
      '#.....T.....K......C...#',
      '#..C......T.....S......#',
      '#....OO.........T...E..#',
      '#....OO....F...........#',
      '#..T.......##.....C....#',
      '#.....S........T.......#',
      '#..C....T......S...C...#',
      '#.......##.....T.......#',
      '#..S.......C.......T...#',
      '#....T......S....C.....#',
      '########################',
    ],
  },
  {
    id: 3,
    name: 'Moonlit Sanctuary',
    sub: 'Stage 3 of 3 — the woods are yours if you can reach them',
    hint: 'Moonlight gives you away. Stay in the dark. The sign is close!',
    palette: {
      floor: '#2e4a3a',
      floorAlt: '#294233',
      dirt: '#22382c',
      wall: '#1b2f24',
      wallTop: '#24402f',
      hay: '#e8c25a',
      bush: '#3f6b34',
      bushDark: '#2f5228',
      hedge: '#4a7a3c',
      water: '#3d6b8e',
      exit: '#9fd67a',
    },
    farmer: { patrol: 78, chase: 172, vision: 285, coneHalf: 0.79 },
    waypoints: [
      [14, 4],
      [5, 8],
      [18, 11],
      [8, 2],
    ],
    oven: null,
    knives: [],
    moonlight: true,
    parTime: 85,
    map: [
      '########################',
      '#..B.....M......C...P..#',
      '#.....,......~......B..#',
      '#..M....##.....M.......#',
      '#.....B......F.....C...#',
      '#..C.....~........M....#',
      '#......B.....,......E..#',
      '#..M.......~....B......#',
      '#.....,....##....M.....#',
      '#..B.....M.......C.....#',
      '#....C.....~....B......#',
      '#..M.....,.....M....G..#',
      '#.....B......~.....C...#',
      '#..C......M......B.....#',
      '########################',
    ],
  },
];

// Tiles the turkey and the farmer cannot walk through.
export const SOLID = new Set(['#', 'H', 'T', 'O', '~']);
// Tiles a flutter hop can cross (low hedges).
export const FLUTTERABLE = new Set([',']);
// Tiles that block the farmer's line of sight.
export function blocksSight(ch) {
  return ch === '#' || ch === 'H' || ch === 'T' || ch === 'O';
}
// Tiles that count as cover: hide here and the farmer cannot see you.
export function isCover(ch) {
  return ch === 'B' || ch === 'S';
}

// Parse a stage map into a runtime-ready object.
export function parseStage(def) {
  const grid = def.map.map((row) => row.split(''));
  if (grid.length !== CONFIG.ROWS) throw new Error(`stage ${def.id}: bad row count`);
  for (const row of grid) {
    if (row.length !== CONFIG.COLS) throw new Error(`stage ${def.id}: bad row length`);
  }
  let player = null;
  let farmer = null;
  let exit = null;
  const corn = [];
  const golden = [];
  const moon = [];
  for (let r = 0; r < CONFIG.ROWS; r++) {
    for (let c = 0; c < CONFIG.COLS; c++) {
      const ch = grid[r][c];
      const cx = c * CONFIG.TILE + CONFIG.TILE / 2;
      const cy = r * CONFIG.TILE + CONFIG.TILE / 2;
      if (ch === 'P') {
        player = { x: cx, y: cy };
        grid[r][c] = '.';
      } else if (ch === 'F') {
        farmer = { ...(def.farmer || {}), x: cx, y: cy };
        grid[r][c] = '.';
      } else if (ch === 'E') {
        exit = { x: cx, y: cy, col: c, row: r };
        grid[r][c] = '.';
      } else if (ch === 'C') {
        corn.push({ x: cx, y: cy, taken: false });
        grid[r][c] = '.';
      } else if (ch === 'G') {
        golden.push({ x: cx, y: cy, taken: false });
        grid[r][c] = '.';
      } else if (ch === 'M') {
        moon.push({ x: cx, y: cy });
        grid[r][c] = '.';
      } else if (ch === 'K') {
        // Knife anchors are listed in def.knives; the tile itself is floor.
        grid[r][c] = '.';
      }
    }
  }
  if (!player || !farmer || !exit) throw new Error(`stage ${def.id}: missing P, F or E`);
  // Dirt paths along the farmer's patrol route, for the floor painter.
  const paths = [];
  const wps = def.waypoints.map(([c, r]) => ({
    x: c * CONFIG.TILE + CONFIG.TILE / 2,
    y: r * CONFIG.TILE + CONFIG.TILE / 2,
  }));
  for (let i = 0; i < wps.length; i++) {
    const a = wps[i];
    const b = wps[(i + 1) % wps.length];
    const x = Math.min(a.x, b.x) - 8;
    const y = Math.min(a.y, b.y) - 8;
    const w = Math.abs(a.x - b.x) + 16;
    const h = Math.abs(a.y - b.y) + 16;
    paths.push([x, y, Math.max(w, 16), Math.max(h, 16)]);
  }
  return { def, ...def, grid, player, farmer, exit, corn, golden, moon, paths };
}

export function tileAt(grid, col, row) {
  if (row < 0 || row >= grid.length || col < 0 || col >= grid[0].length) return '#';
  return grid[row][col];
}

export function isSolidAt(grid, col, row) {
  return SOLID.has(tileAt(grid, col, row));
}
