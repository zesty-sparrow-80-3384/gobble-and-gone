// Gobble & Gone — small helpers shared by every system. No game logic here,
// just the math and text tools the rest of the game leans on.
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

// Shortest signed difference between two angles, in (-PI, PI].
export function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Ease-out with a little overshoot (back ease) — feedback should never be
// linear; see game-build-rules.md.
export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function easeInCubic(t) {
  return t * t * t;
}

// Deterministic RNG (mulberry32) so screenshot staging with a seed renders
// the same scene every time.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Grid line of sight: true when no solid tile blocks the straight line
// between two points (sampled in small steps). Walls and haystacks block
// sight; bushes, hedges and tables do not block it fully (see stages.js).
export function hasLineOfSight(grid, x0, y0, x1, y1, tile, blocksSight) {
  const steps = Math.ceil(dist(x0, y0, x1, y1) / (tile * 0.4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = lerp(x0, x1, t);
    const y = lerp(y0, y1, t);
    const col = Math.floor(x / tile);
    const row = Math.floor(y / tile);
    if (row < 0 || row >= grid.length || col < 0 || col >= grid[0].length) {
      return false;
    }
    if (blocksSight(grid[row][col])) return false;
  }
  return true;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatScore(n) {
  return String(Math.max(0, Math.round(n))).padStart(5, '0');
}
