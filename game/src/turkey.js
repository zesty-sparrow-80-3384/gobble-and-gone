// Gobble & Gone — the turkey (the player). Movement, dash, flutter, hiding
// and getting caught live here. The turkey answers input at once: a dash
// starts on the frame the key goes down, never after an animation finishes.
import { CONFIG } from './config.js';
import { clamp, dist } from './utils.js';
import { isSolidAt, isCover, FLUTTERABLE, tileAt } from './stages.js';

export class Turkey {
  constructor(stage) {
    this.reset(stage);
  }

  reset(stage) {
    this.x = stage.player.x;
    this.y = stage.player.y;
    this.vx = 0;
    this.vy = 0;
    this.face = -Math.PI / 2; // facing up the yard
    this.hearts = CONFIG.maxHearts;
    this.invuln = 0;
    this.dashTimer = 0; // time left in the dash burst
    this.dashCooldown = 0;
    this.flutterTimer = 0;
    this.flutterCooldown = 0;
    this.hiding = false;
    this.hidden = false; // actually concealed from the farmer right now
    this.onCover = false;
    this.inMoonlight = false;
    this.corn = CONFIG.cornStart;
    this.waddle = 0; // walk-cycle phase for the waddle animation
    this.moving = false;
    this.featherTimer = 0;
  }

  tilePos() {
    return {
      col: Math.floor(this.x / CONFIG.TILE),
      row: Math.floor(this.y / CONFIG.TILE),
    };
  }

  // Can the farmer see me at all right now? Cover + holding still (or
  // holding the hide key) makes the turkey invisible, even in the cone.
  // stage is the parsed stage: it carries the moonlight pools (moon).
  updateConcealment(grid, stage, input) {
    const { col, row } = this.tilePos();
    const ch = tileAt(grid, col, row);
    this.onCover = isCover(ch);
    this.inMoonlight = stage.moonlight && stage.moon.some((m) => dist(this.x, this.y, m.x, m.y) < CONFIG.TILE * 0.7);
    const holdingHide = input.hideHeld();
    const still = !this.moving;
    this.hiding = holdingHide && this.onCover;
    this.hidden = this.onCover && (this.hiding || still);
  }

  update(dt, input, grid, stage, game) {
    const move = input.moveVector();
    this.moving = move.active;
    if (move.active) {
      this.face = Math.atan2(move.y, move.x);
      this.waddle += dt * 11;
    }

    // Dash: edge-triggered, with a cooldown. The burst starts this frame.
    if (input.dashPressed() && this.dashCooldown <= 0 && this.dashTimer <= 0) {
      this.dashTimer = CONFIG.turkeyDashTime;
      this.dashCooldown = CONFIG.dashCooldown;
      game.onDash(this);
    }
    // Flutter: a hop that crosses low hedges and adds speed.
    if (input.flutterPressed() && this.flutterCooldown <= 0 && this.flutterTimer <= 0) {
      this.flutterTimer = CONFIG.flutterTime;
      this.flutterCooldown = CONFIG.flutterCooldown;
      game.onFlutter(this);
    }
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.flutterCooldown = Math.max(0, this.flutterCooldown - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    let speed = CONFIG.turkeyWalk;
    if (this.hiding) speed *= CONFIG.hideMoveSlow;
    let vx = move.x * speed;
    let vy = move.y * speed;
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const burst = CONFIG.turkeyDashSpeed;
      vx = Math.cos(this.face) * burst;
      vy = Math.sin(this.face) * burst;
      // A dash sheds feathers.
      this.featherTimer -= dt;
      if (this.featherTimer <= 0) {
        this.featherTimer = 0.05;
        game.spawnFeather(this.x, this.y);
      }
    } else if (this.flutterTimer > 0) {
      this.flutterTimer -= dt;
      vx = move.x * CONFIG.flutterSpeed || Math.cos(this.face) * CONFIG.flutterSpeed * 0.4;
      vy = move.y * CONFIG.flutterSpeed || Math.sin(this.face) * CONFIG.flutterSpeed * 0.4;
    }

    this.vx = vx;
    this.vy = vy;
    this._moveWithCollision(dt, grid, this.flutterTimer > 0);
    this.updateConcealment(grid, stage, input);
  }

  _moveWithCollision(dt, grid, fluttering) {
    const r = CONFIG.turkeyRadius;
    // X axis, then Y axis, so sliding along a wall works.
    let nx = this.x + this.vx * dt;
    if (!this._hitsSolid(nx, this.y, r, grid, fluttering)) {
      this.x = nx;
    }
    let ny = this.y + this.vy * dt;
    if (!this._hitsSolid(this.x, ny, r, grid, fluttering)) {
      this.y = ny;
    }
    this.x = clamp(this.x, r + 2, CONFIG.COLS * CONFIG.TILE - r - 2);
    this.y = clamp(this.y, r + 2, CONFIG.ROWS * CONFIG.TILE - r - 2);
  }

  _hitsSolid(x, y, r, grid, fluttering) {
    // Check the tiles overlapped by the turkey's circle.
    const c0 = Math.floor((x - r) / CONFIG.TILE);
    const c1 = Math.floor((x + r) / CONFIG.TILE);
    const r0 = Math.floor((y - r) / CONFIG.TILE);
    const r1 = Math.floor((y + r) / CONFIG.TILE);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const ch = tileAt(grid, col, row);
        if (isSolidAt(grid, col, row)) return true;
        // Low hedges block walking but a flutter hop clears them.
        if (FLUTTERABLE.has(ch) && !fluttering) return true;
      }
    }
    return false;
  }

  // The turkey took a hit: lose a heart, get knocked back, blink safe.
  takeHit(fromX, fromY, game) {
    if (this.invuln > 0) return false;
    this.hearts -= 1;
    this.invuln = CONFIG.invulnTime;
    const d = Math.max(1, dist(this.x, this.y, fromX, fromY));
    const kx = ((this.x - fromX) / d) * CONFIG.knockback;
    const ky = ((this.y - fromY) / d) * CONFIG.knockback;
    this.vx = kx;
    this.vy = ky;
    this.x += kx * 0.12;
    this.y += ky * 0.12;
    game.onTurkeyHit(this);
    return true;
  }
}
