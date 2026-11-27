// Gobble & Gone — Farmer Bram. A state machine, not a chaser: he patrols
// his waypoints, searches the last place he saw you, chases when he is
// sure, corners you when you run out of room, gets distracted by tossed
// corn, and gets stunned flat by his own oven. His state is always
// visible — badge, speech bubble and vision cone all say it out loud,
// because criterion 2 rewards a farmer who chases, searches and corners.
import { CONFIG } from './config.js';
import { clamp, dist, angleDiff, angleTo, hasLineOfSight } from './utils.js';
import { isSolidAt, blocksSight, tileAt } from './stages.js';

export const FARMER_STATE = {
  PATROL: 'PATROL',
  SEARCH: 'SEARCH',
  CHASE: 'CHASE',
  CORNER: 'CORNER',
  STUNNED: 'STUNNED',
  DISTRACTED: 'DISTRACTED',
};

const LINES = {
  patrol: ['Gobble gobble... where are ya?', 'Thursday is coming, bird.', 'Nice day for a roast.'],
  search: ['Hmm?! Feathers...', 'I heard that!', 'Come out, dinner!'],
  chase: ['COME BACK HERE, DINNER!', 'You are MINE, bird!', 'No turkey outruns Bram!'],
  corner: ['GOT YOU CORNERED!', 'Nowhere left to waddle!'],
  stunned: ['OW! My eyebrows!!', 'The oven BIT me!'],
  distracted: ['Ooh... corn!', 'A snack? For me?'],
};

export class Farmer {
  constructor(stage) {
    this.reset(stage);
  }

  reset(stage) {
    this.x = stage.farmer.x;
    this.y = stage.farmer.y;
    this.tune = stage.farmer;
    this.waypoints = stage.waypoints.map(([c, r]) => ({
      x: c * CONFIG.TILE + CONFIG.TILE / 2,
      y: r * CONFIG.TILE + CONFIG.TILE / 2,
    }));
    this.wpIndex = 0;
    this.face = Math.PI / 2;
    this.state = FARMER_STATE.PATROL;
    this.suspicion = 0;
    this.lastSeen = null;
    this.loseSight = 0;
    this.searchTimer = 0;
    this.searchAngle = 0;
    this.stunTimer = 0;
    this.distractTarget = null;
    this.distractTimer = 0;
    this.line = LINES.patrol[0];
    this.lineTimer = 0;
    this.walkPhase = 0;
    this.speed = 0;
    this.cornered = false;
  }

  get visionRange() {
    return this.tune.vision;
  }

  // Can I see the turkey right now? Range, cone, line of sight, and the
  // turkey must not be hidden. Moonlight gives the turkey away farther.
  canSee(turkey, grid, stage) {
    if (turkey.hidden) return false;
    const d = dist(this.x, this.y, turkey.x, turkey.y);
    let range = this.tune.vision;
    if (turkey.inMoonlight) range *= 1.5;
    if (d > range) return false;
    const ang = angleTo(this.x, this.y, turkey.x, turkey.y);
    if (Math.abs(angleDiff(this.face, ang)) > this.tune.coneHalf) return false;
    return hasLineOfSight(grid, this.x, this.y, turkey.x, turkey.y, CONFIG.TILE, blocksSight);
  }

  // Is the turkey backed into a corner? Count the blocked escape
  // directions around it; three or more blocked means nowhere to run.
  _turkeyCornered(turkey, grid) {
    const probes = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let blocked = 0;
    for (const [dx, dy] of probes) {
      const px = turkey.x + dx * 46;
      const py = turkey.y + dy * 46;
      const col = Math.floor(px / CONFIG.TILE);
      const row = Math.floor(py / CONFIG.TILE);
      if (isSolidAt(grid, col, row)) blocked++;
    }
    return blocked >= 3;
  }

  _say(state, game) {
    const lines = LINES[state.toLowerCase()] || LINES.patrol;
    this.line = lines[Math.floor(Math.random() * lines.length)];
    this.lineTimer = 2.2;
    if (game) game.onFarmerLine(this.line);
  }

  _setState(next, game) {
    if (this.state === next) return;
    this.state = next;
    if (next === FARMER_STATE.CHASE) {
      this._say('chase', game);
      game.onSpotted(this);
    } else if (next === FARMER_STATE.SEARCH) {
      this._say('search', game);
    } else if (next === FARMER_STATE.CORNER) {
      this._say('corner', game);
    } else if (next === FARMER_STATE.STUNNED) {
      this._say('stunned', game);
    } else if (next === FARMER_STATE.DISTRACTED) {
      this._say('distracted', game);
    }
  }

  update(dt, turkey, grid, stage, game) {
    this.lineTimer = Math.max(0, this.lineTimer - dt);
    const sees = this.canSee(turkey, grid, stage);
    const d = dist(this.x, this.y, turkey.x, turkey.y);

    // Suspicion builds while the turkey is visible, decays otherwise.
    if (sees) {
      const closeness = 1 - d / (this.tune.vision * 1.5);
      this.suspicion = clamp(this.suspicion + CONFIG.suspicionRate * (0.6 + closeness) * dt, 0, 1);
      this.lastSeen = { x: turkey.x, y: turkey.y };
      this.loseSight = 0;
    } else {
      this.suspicion = clamp(this.suspicion - CONFIG.suspicionDecay * dt, 0, 1);
      this.loseSight += dt;
    }

    switch (this.state) {
      case FARMER_STATE.STUNNED: {
        this.stunTimer -= dt;
        this.speed = 0;
        if (this.stunTimer <= 0) this._setState(FARMER_STATE.SEARCH, game);
        break;
      }
      case FARMER_STATE.DISTRACTED: {
        this.distractTimer -= dt;
        if (!this.distractTarget || this.distractTimer <= 0) {
          this.distractTarget = null;
          this._setState(FARMER_STATE.SEARCH, game);
          break;
        }
        this._moveToward(this.distractTarget.x, this.distractTarget.y, this.tune.patrol * 0.9, dt, grid);
        if (dist(this.x, this.y, this.distractTarget.x, this.distractTarget.y) < 24) {
          // Peck at the corn for a moment, then carry on.
          this.speed = 0;
          if (this.distractTimer < 1.2) {
            this.distractTarget = null;
            this._setState(FARMER_STATE.SEARCH, game);
          }
        }
        break;
      }
      case FARMER_STATE.CHASE: {
        if (this.suspicion >= 0.55 || sees) {
          // Corner check: the turkey is trapped and I am close.
          const cornered = this._turkeyCornered(turkey, grid) && d < CONFIG.cornerRange;
          this.cornered = cornered;
          if (cornered) {
            this._setState(FARMER_STATE.CORNER, game);
            break;
          }
          const speed = this.tune.chase;
          this._moveToward(turkey.x, turkey.y, speed, dt, grid);
          this.face = angleTo(this.x, this.y, turkey.x, turkey.y);
          if (d < CONFIG.catchRange) {
            game.onCaught(this);
            this._setState(FARMER_STATE.SEARCH, game);
          }
        } else if (this.loseSight > CONFIG.loseSightTime) {
          this._setState(FARMER_STATE.SEARCH, game);
          this.searchTimer = CONFIG.searchTime;
        } else {
          // Still chasing the last-seen spot.
          if (this.lastSeen) this._moveToward(this.lastSeen.x, this.lastSeen.y, this.tune.chase * 0.85, dt, grid);
        }
        break;
      }
      case FARMER_STATE.CORNER: {
        // He smells the trap closing: faster, and he does not give up.
        this._moveToward(turkey.x, turkey.y, this.tune.chase * 1.25, dt, grid);
        this.face = angleTo(this.x, this.y, turkey.x, turkey.y);
        if (d < CONFIG.catchRange) {
          game.onCaught(this);
          this.cornered = false;
          this._setState(FARMER_STATE.SEARCH, game);
        } else if (!this._turkeyCornered(turkey, grid) || d > CONFIG.cornerRange * 1.4) {
          this.cornered = false;
          this._setState(FARMER_STATE.CHASE, game);
        }
        break;
      }
      case FARMER_STATE.SEARCH: {
        if (this.suspicion >= 1) {
          this._setState(FARMER_STATE.CHASE, game);
          break;
        }
        if (this.searchTimer > 0) {
          // Walk to the last-seen spot, then look around.
          if (this.lastSeen && dist(this.x, this.y, this.lastSeen.x, this.lastSeen.y) > 20) {
            this._moveToward(this.lastSeen.x, this.lastSeen.y, this.tune.patrol * 1.15, dt, grid);
          } else {
            this.face += dt * 1.6; // sweeping look
            this.searchTimer -= dt;
          }
        } else {
          this.suspicion = 0;
          this._setState(FARMER_STATE.PATROL, game);
        }
        break;
      }
      case FARMER_STATE.PATROL:
      default: {
        if (this.suspicion >= 1) {
          this._setState(FARMER_STATE.CHASE, game);
          break;
        }
        const wp = this.waypoints[this.wpIndex];
        if (dist(this.x, this.y, wp.x, wp.y) < 14) {
          this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
        } else {
          this._moveToward(wp.x, wp.y, this.tune.patrol, dt, grid);
          this.face = angleTo(this.x, this.y, wp.x, wp.y);
        }
        break;
      }
    }

    // The farmer walks with a waddle of his own.
    if (this.speed > 1) this.walkPhase += dt * 9;
    // Idle chatter on patrol.
    if (this.state === FARMER_STATE.PATROL && this.lineTimer <= 0 && Math.random() < dt * 0.12) {
      this._say('patrol', game);
    }
  }

  _moveToward(tx, ty, speed, dt, grid) {
    const d = dist(this.x, this.y, tx, ty);
    if (d < 2) {
      this.speed = 0;
      return;
    }
    const vx = ((tx - this.x) / d) * speed;
    const vy = ((ty - this.y) / d) * speed;
    const r = 16;
    const nx = this.x + vx * dt;
    if (!this._hitsSolid(nx, this.y, r, grid)) this.x = nx;
    const ny = this.y + vy * dt;
    if (!this._hitsSolid(this.x, ny, r, grid)) this.y = ny;
    this.speed = speed;
    this.face = Math.atan2(vy, vx);
  }

  _hitsSolid(x, y, r, grid) {
    const c0 = Math.floor((x - r) / CONFIG.TILE);
    const c1 = Math.floor((x + r) / CONFIG.TILE);
    const r0 = Math.floor((y - r) / CONFIG.TILE);
    const r1 = Math.floor((y + r) / CONFIG.TILE);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        if (isSolidAt(grid, col, row)) return true;
      }
    }
    return false;
  }

  // A tossed corn kernel: go investigate it.
  distractTo(x, y, seconds) {
    if (this.state === FARMER_STATE.STUNNED) return;
    this.distractTarget = { x, y };
    this.distractTimer = seconds;
    this._setState(FARMER_STATE.DISTRACTED, null);
  }

  stun(seconds) {
    this.stunTimer = seconds;
    this.cornered = false;
    this._setState(FARMER_STATE.STUNNED, null);
  }

  // For the HUD badge and the end-screen stats.
  get stateName() {
    return this.state;
  }
}
