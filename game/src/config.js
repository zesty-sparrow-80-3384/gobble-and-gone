// Gobble & Gone — tunable constants. Every number that shapes how the game
// feels lives here, so tuning never means touching game logic.
export const CONFIG = {
  // Logical canvas size (fixed; the page scales it to fit the window).
  VIEW_W: 960,
  VIEW_H: 600,
  TILE: 40,
  COLS: 24,
  ROWS: 15,

  // Turkey movement.
  turkeyWalk: 168, // px per second
  turkeyDashSpeed: 430, // burst speed at the start of a dash
  turkeyDashTime: 0.22, // seconds the burst lasts
  dashCooldown: 1.15, // seconds before the next dash
  flutterTime: 0.38, // seconds a flutter hop lasts
  flutterSpeed: 265, // speed while fluttering
  flutterCooldown: 0.9,
  turkeyRadius: 15,
  hideMoveSlow: 0.45, // speed factor while crouched in cover

  // Hearts and hits.
  maxHearts: 3,
  invulnTime: 1.6, // seconds of blinking safety after a hit
  knockback: 260, // px/s shove away from the thing that hit

  // Corn decoys.
  cornStart: 3,
  cornMax: 6,
  tossRange: 190, // how far a tossed kernel flies

  // Scoring.
  scoreCorn: 25,
  scoreGoldenCorn: 100,
  scoreCloseCall: 100,
  scoreOvenTrap: 300,
  scoreStageClear: 500,
  scoreEscape: 1000,
  closeCallWindow: 4, // seconds to chain a close-call combo

  // Grades on the end screen (score thresholds).
  gradeSPlus: 4500,
  gradeS: 3500,
  gradeA: 2500,
  gradeB: 1500,

  // Farmer base tuning (per-stage overrides live in stages.js).
  farmerPatrol: 56,
  farmerChase: 132,
  farmerVision: 225,
  farmerConeHalf: 0.61, // radians (~35 degrees) each side of facing
  suspicionRate: 1.9, // suspicion gained per second at full visibility
  suspicionDecay: 0.8,
  searchTime: 3.2, // seconds the farmer searches the last-seen spot
  loseSightTime: 2.4, // seconds out of sight before giving up the chase
  catchRange: 27, // px: closer than this and the turkey is caught
  cornerRange: 205, // px: farmer closer than this can corner the turkey
  stunTime: 3.0, // seconds the oven blast stuns the farmer

  // Oven cycle (stage 2).
  ovenIdle: 5.0,
  ovenHeat: 1.6, // telegraph: glow + hiss before the blast
  ovenBlast: 0.7,
  ovenCooldown: 2.0,
  ovenBlastDepth: 3, // tiles deep in front of the oven

  // Swinging knife (stage 2).
  knifePeriod: 1.7, // seconds per full swing
  knifeArc: 0.9, // radians each side of straight down
  knifeLength: 78, // px from pivot to blade tip
  knifeHitRange: 24, // px from the blade segment

  // Juice (see game-build-rules.md: earned juice by tier).
  shakeHit: 0.55, // trauma added on a hit (rare)
  shakeSpotted: 0.3, // trauma added when spotted (occasional)
  shakeBlast: 0.4,
  hitStopSpotted: 0.05, // seconds of freeze when spotted
  hitStopCaught: 0.12, // seconds of freeze on a hit
  hitStopWin: 0.15,
};
