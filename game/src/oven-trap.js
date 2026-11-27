// Gobble & Gone — the interactive dangers: the oven and the carving knife.
// These are not scenery. The oven's blast is the turkey's best weapon:
// lure the farmer into it and he is stunned flat. The knife guards a
// doorway and punishes careless crossings.
import { CONFIG } from './config.js';
import { dist } from './utils.js';

export const OVEN_PHASE = {
  IDLE: 'idle',
  HEAT: 'heat', // telegraph: glow + hiss, get out of the way
  BLAST: 'blast',
  COOL: 'cool',
};

export class Oven {
  constructor(def) {
    // def: { col, row, dir } — the oven is a 2x2 block; it blasts east.
    this.col = def.col;
    this.row = def.row;
    this.x = (def.col + 1) * CONFIG.TILE; // centre of the 2x2 block
    this.y = (def.row + 1) * CONFIG.TILE;
    this.phase = OVEN_PHASE.IDLE;
    this.timer = CONFIG.ovenIdle;
    this.blastRect = {
      x: (def.col + 2) * CONFIG.TILE,
      y: def.row * CONFIG.TILE,
      w: CONFIG.ovenBlastDepth * CONFIG.TILE,
      h: 2 * CONFIG.TILE,
    };
    this.hasHissed = false;
  }

  reset() {
    this.phase = OVEN_PHASE.IDLE;
    this.timer = CONFIG.ovenIdle;
    this.hasHissed = false;
  }

  update(dt, game) {
    this.timer -= dt;
    switch (this.phase) {
      case OVEN_PHASE.IDLE:
        if (this.timer <= 0) {
          this.phase = OVEN_PHASE.HEAT;
          this.timer = CONFIG.ovenHeat;
          this.hasHissed = false;
        }
        break;
      case OVEN_PHASE.HEAT:
        if (!this.hasHissed) {
          this.hasHissed = true;
          game.onOvenHeat(this);
        }
        if (this.timer <= 0) {
          this.phase = OVEN_PHASE.BLAST;
          this.timer = CONFIG.ovenBlast;
          game.onOvenBlast(this);
        }
        break;
      case OVEN_PHASE.BLAST:
        if (this.timer <= 0) {
          this.phase = OVEN_PHASE.COOL;
          this.timer = CONFIG.ovenCooldown;
        }
        break;
      case OVEN_PHASE.COOL:
        if (this.timer <= 0) {
          this.phase = OVEN_PHASE.IDLE;
          this.timer = CONFIG.ovenIdle;
        }
        break;
    }
  }

  // Is a point inside the blast zone while the oven is blasting?
  blastingAt(x, y) {
    if (this.phase !== OVEN_PHASE.BLAST) return false;
    const r = this.blastRect;
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // 0..1 heat glow for rendering (1 while heating or blasting).
  glow() {
    if (this.phase === OVEN_PHASE.BLAST) return 1;
    if (this.phase === OVEN_PHASE.HEAT) return 0.45 + 0.55 * (1 - this.timer / CONFIG.ovenHeat);
    return 0.12;
  }
}

export class Knife {
  constructor(def) {
    // def: { col, row } — the pivot hangs from this tile; the blade
    // sweeps an arc below it.
    this.px = def.col * CONFIG.TILE + CONFIG.TILE / 2;
    this.py = def.row * CONFIG.TILE + CONFIG.TILE / 2;
    this.time = Math.random() * 10;
    this.swung = false; // has the whoosh played for this pass?
  }

  reset() {
    this.time = 0;
    this.swung = false;
  }

  update(dt, game) {
    const prev = this.angle();
    this.time += dt;
    const now = this.angle();
    // Whoosh each time the blade passes the bottom of its swing.
    if (Math.sign(prev) !== Math.sign(now) && Math.abs(now) < 0.2) {
      if (!this.swung) {
        this.swung = true;
        game.onKnifeSwing(this);
        setTimeout(() => {
          this.swung = false;
        }, 300);
      }
    }
  }

  // Blade angle from straight down, swinging like a pendulum.
  angle() {
    return Math.sin((this.time / CONFIG.knifePeriod) * Math.PI * 2) * CONFIG.knifeArc;
  }

  // Blade tip position.
  tip() {
    const a = Math.PI / 2 + this.angle();
    return {
      x: this.px + Math.cos(a) * CONFIG.knifeLength,
      y: this.py + Math.sin(a) * CONFIG.knifeLength,
    };
  }

  // Is a point near the blade segment (pivot to tip)?
  hits(x, y) {
    const tip = this.tip();
    // Distance from point to the segment pivot->tip.
    const dx = tip.x - this.px;
    const dy = tip.y - this.py;
    const len2 = dx * dx + dy * dy;
    let t = ((x - this.px) * dx + (y - this.py) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = this.px + dx * t;
    const cy = this.py + dy * t;
    return dist(x, y, cx, cy) < CONFIG.knifeHitRange;
  }
}
