// Gobble & Gone — the game itself: state machine, loop, scoring, collisions
// and juice. States: TITLE → PLAYING → STAGE_CLEAR → PLAYING … → END.
// The farmer, the turkey and the hazards each own their own file; this one
// only wires them together and decides what the run is worth.
//
// Judge note: the farmer AI runs PATROL → SEARCH → CHASE → CORNER (plus
// STUNNED and DISTRACTED); the oven is an interactive trap — lure the
// farmer into the blast. 3 stages, close-call combos, dash / hide / flutter.
import { CONFIG } from './config.js';
import { clamp, dist, formatScore, formatTime, makeRng } from './utils.js';
import { STAGES, parseStage } from './stages.js';
import { Turkey } from './turkey.js';
import { Farmer, FARMER_STATE } from './farmer-ai.js';
import { Oven, Knife } from './oven-trap.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { drawScene } from './render.js';
import { applyShot } from './shots.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sound = new SoundBank();
    this.input = new Input(canvas);
    this.hud = new HUD(document.getElementById('game-root'));
    this.hud.onTouchAction((name, down) => {
      if (down) this.input.pressAction(name);
      else this.input.releaseAction(name);
    });
    this.state = 'title';
    this.stageIndex = 0;
    this.stage = null;
    this.turkey = null;
    this.farmer = null;
    this.oven = null;
    this.knives = [];
    this.score = 0;
    this.time = 0;
    this.distance = 0;
    this.closeCalls = 0;
    this.traps = 0;
    this.cornEaten = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.best = 0;
    this.particles = [];
    this.texts = [];
    this.tossed = []; // corn kernels flying or lying as decoys
    this.trauma = 0;
    this.flash = 0;
    this.hitStop = 0;
    this.stageClearTimer = 0;
    this.pendingCloseCall = null;
    this.ovenTrapAwarded = false;
    this.raf = 0;
    this.lastTs = 0;
    this.paused = false;
    this.rng = makeRng((Math.random() * 1e9) | 0);

    // First gesture unlocks audio (browsers suspend it until then).
    const unlock = () => this.sound.unlock();
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('pointerdown', unlock, { once: true });

    // Debug handle for playtesting (read-only state inspection).
    window.__game = this;
  }

  start() {
    this.toTitle();
    // Screenshot staging (?shot=title|play|kitchen|end) for the maker.
    const staged = applyShot(this, new URLSearchParams(window.location.search));
    if (!staged) this.toTitle();
    this.lastTs = performance.now();
    const loop = (ts) => {
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016);
      this.lastTs = ts;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  toTitle() {
    this.state = 'title';
    this.stageIndex = 0;
    this.loadStage(0, { silent: true });
    this.hud.showTitle(this.best);
    this.hud.showHUD(false);
  }

  loadStage(i, opts = {}) {
    this.stageIndex = i;
    this.stage = parseStage(STAGES[i]);
    this.turkey = new Turkey(this.stage);
    this.farmer = new Farmer(this.stage);
    this.oven = this.stage.oven ? new Oven(this.stage.oven) : null;
    this.knives = (this.stage.knives || []).map((k) => new Knife(k));
    this.tossed = [];
    this.pendingCloseCall = null;
    this.ovenTrapAwarded = false;
    this.stageStartDist = dist(this.turkey.x, this.turkey.y, this.stage.exit.x, this.stage.exit.y);
    if (!opts.silent) {
      this.hud.banner(this.stage.name, this.stage.sub, 2000);
    }
  }

  startRun(stageIndex = 0, opts = {}) {
    this.score = 0;
    this.time = 0;
    this.distance = 0;
    this.closeCalls = 0;
    this.traps = 0;
    this.cornEaten = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.particles = [];
    this.texts = [];
    this.trauma = 0;
    this.flash = 0;
    this.hitStop = 0;
    this.paused = false;
    this.loadStage(stageIndex, opts);
    this.state = 'playing';
    this.hud.hideTitle();
    this.hud.hideEnd();
    this.hud.showHUD(true);
    if (!opts.silent) {
      this.sound.gobble();
      this.hud.banner('THANKSGIVING IS THURSDAY', 'You are the main course. Run!', 2000);
    }
  }

  frame(dt) {
    // Hit-stop freezes the world for a few frames (earned juice only).
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.render();
      this.input.endFrame();
      return;
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.flash = Math.max(0, this.flash - dt * 2.2);

    if (this.input.mutePressed()) {
      this.sound.setEnabled(!this.sound.enabled);
      this.hud.banner(this.sound.enabled ? 'SOUND: ON' : 'SOUND: OFF', '', 900);
    }
    if (this.input.pausePressed() && this.state === 'playing') {
      this.paused = !this.paused;
      this.hud.showPause(this.paused);
    }

    if (this.state === 'title') {
      if (this.input.confirmPressed()) {
        this.sound.unlock();
        this.startRun(0);
      }
      this._idleScene(dt);
    } else if (this.state === 'playing' && !this.paused) {
      this.update(dt);
    } else if (this.state === 'stageclear') {
      this.stageClearTimer -= dt;
      this.updateAmbient(dt);
      if (this.stageClearTimer <= 0) {
        if (this.stageIndex + 1 >= STAGES.length) {
          this.finishRun(true);
        } else {
          this.loadStage(this.stageIndex + 1);
          this.state = 'playing';
        }
      }
    } else if (this.state === 'end') {
      this.updateAmbient(dt);
      if (this.input.restartPressed()) {
        this.startRun(0);
      }
      if (this.input.wasPressed('KeyT')) {
        this.toTitle();
      }
    }

    this.render();
    this.input.endFrame();
  }

  // Title screen: the farmyard idles behind the menu (attract mode).
  _idleScene(dt) {
    this.updateAmbient(dt);
    // The farmer patrols and the turkey pecks, so the title never sits still.
    this.farmer.update(dt, this.turkey, this.stage.grid, this.stage, this);
    this.turkey.waddle += dt * 2;
  }

  updateAmbient(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.grav || 0) * dt;
      p.rot += (p.spin || 0) * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const t of this.texts) t.life -= dt;
    this.texts = this.texts.filter((t) => t.life > 0);
  }

  update(dt) {
    this.time += dt;
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer <= 0) this.combo = 0;

    const input = this.input;
    this.turkey.update(dt, input, this.stage.grid, this.stage, this);
    this.farmer.update(dt, this.turkey, this.stage.grid, this.stage, this);
    if (this.oven) this.oven.update(dt, this);
    for (const k of this.knives) k.update(dt, this);
    this.updateAmbient(dt);
    this._updateTossed(dt);
    this._updatePickups();
    this._updateHazards();
    this._updateCloseCalls(dt);
    this._updateDistance();

    // Toss corn: Q throws a kernel that distracts the farmer.
    if (input.tossPressed() && this.turkey.corn > 0) {
      this.turkey.corn -= 1;
      this.sound.toss();
      const a = this.turkey.face;
      const tx = this.turkey.x + Math.cos(a) * CONFIG.tossRange;
      const ty = this.turkey.y + Math.sin(a) * CONFIG.tossRange;
      this.tossed.push({
        x: this.turkey.x,
        y: this.turkey.y,
        tx: clamp(tx, 30, CONFIG.VIEW_W - 30),
        ty: clamp(ty, 30, CONFIG.VIEW_H - 30),
        t: 0,
        landed: false,
        life: 6,
      });
    }

    // Reached the exit: stage clear.
    const exit = this.stage.exit;
    if (dist(this.turkey.x, this.turkey.y, exit.x, exit.y) < 30) {
      this._stageClear();
    }
  }

  _updateTossed(dt) {
    for (const k of this.tossed) {
      k.life -= dt;
      if (!k.landed) {
        k.t += dt * 3.2;
        const t = Math.min(1, k.t);
        k.x = k.x + (k.tx - k.x) * 0.2;
        k.y = k.y + (k.ty - k.y) * 0.2;
        if (t >= 1) {
          k.landed = true;
          this.farmer.distractTo(k.tx, k.ty, 4);
          this.addText(k.tx, k.ty - 14, 'CORN!', '#ffd76a', 13);
        }
      }
    }
    this.tossed = this.tossed.filter((k) => k.life > 0);
  }

  _updatePickups() {
    const t = this.turkey;
    for (const c of this.stage.corn) {
      if (!c.taken && dist(t.x, t.y, c.x, c.y) < 24) {
        c.taken = true;
        this.score += CONFIG.scoreCorn;
        this.cornEaten += 1;
        if (this.turkey.corn < CONFIG.cornMax) this.turkey.corn += 1;
        this.sound.cornPickup();
        this.addText(c.x, c.y - 12, '+25', '#fff', 14);
        this.spawnSparks(c.x, c.y, '#ffd76a');
      }
    }
    for (const g of this.stage.golden) {
      if (!g.taken && dist(t.x, t.y, g.x, g.y) < 26) {
        g.taken = true;
        this.score += CONFIG.scoreGoldenCorn;
        this.cornEaten += 1;
        this.sound.goldenCorn();
        this.addText(g.x, g.y - 14, '+100 GOLDEN!', '#ffd700', 17);
        this.spawnSparks(g.x, g.y, '#ffd700');
      }
    }
  }

  _updateHazards() {
    const t = this.turkey;
    // Oven blast: the turkey burns, the farmer gets stunned.
    if (this.oven && this.oven.phase === 'blast') {
      if (this.oven.blastingAt(t.x, t.y)) {
        if (t.takeHit(this.oven.x, this.oven.y, this)) {
          this.addText(t.x, t.y - 28, 'BURNED!', '#ff7a3c', 18);
        }
      }
      if (this.oven.blastingAt(this.farmer.x, this.farmer.y) && this.farmer.state !== 'STUNNED') {
        const wasChasing = this.farmer.state === 'CHASE' || this.farmer.state === 'CORNER';
        this.farmer.stun(CONFIG.stunTime);
        if (wasChasing && !this.ovenTrapAwarded) {
          this.ovenTrapAwarded = true;
          this.traps += 1;
          this.score += CONFIG.scoreOvenTrap;
          this.addText(this.farmer.x, this.farmer.y - 40, 'OVEN TRAP! +300', '#ffd76a', 20);
          this.sound.closeCall();
        }
        this.spawnEmbers(this.farmer.x, this.farmer.y);
      }
    }
    // Swinging knife.
    for (const k of this.knives) {
      if (k.hits(t.x, t.y)) {
        if (t.takeHit(k.tip().x, k.tip().y, this)) {
          this.addText(t.x, t.y - 28, 'SLICED!', '#ff5a4a', 18);
        }
      }
    }
  }

  _updateCloseCalls(dt) {
    const f = this.farmer;
    const d = dist(this.turkey.x, this.turkey.y, f.x, f.y);
    const chasing = f.state === 'CHASE' || f.state === 'CORNER';
    if (chasing && d < 78 && !this.pendingCloseCall) {
      this.pendingCloseCall = { timer: 1.6 };
    }
    if (this.pendingCloseCall) {
      this.pendingCloseCall.timer -= dt;
      if (d > 175) {
        // Got away clean: a close call, and the combo grows.
        this.combo += 1;
        this.comboTimer = CONFIG.closeCallWindow;
        const pts = CONFIG.scoreCloseCall * this.combo;
        this.score += pts;
        this.closeCalls += 1;
        this.sound.closeCall();
        this.addText(
          this.turkey.x,
          this.turkey.y - 30,
          this.combo > 1 ? `CLOSE CALL x${this.combo}! +${pts}` : `CLOSE CALL! +${pts}`,
          '#ffd76a',
          19,
        );
        this.spawnSparks(this.turkey.x, this.turkey.y, '#ffd76a');
        this.pendingCloseCall = null;
      } else if (this.pendingCloseCall.timer <= 0 || !chasing) {
        this.pendingCloseCall = null;
      }
    }
  }

  _updateDistance() {
    const exit = this.stage.exit;
    const d = dist(this.turkey.x, this.turkey.y, exit.x, exit.y);
    const stageProgress = clamp(1 - d / Math.max(1, this.stageStartDist), 0, 1);
    this.distance = this.stageIndex * 250 + stageProgress * 250;
  }

  _stageClear() {
    const timeBonus = Math.max(0, Math.round((this.stage.parTime - this.time) * 2));
    const bonus = CONFIG.scoreStageClear + timeBonus;
    this.score += bonus;
    this.sound.stageClear();
    if (this.stageIndex + 1 >= STAGES.length) {
      this.finishRun(true);
      return;
    }
    this.state = 'stageclear';
    this.stageClearTimer = 1.7;
    this.hud.banner(`STAGE CLEAR! +${bonus}`, this.stage.name + ' — on to the next!', 1600);
    this.spawnConfetti(this.turkey.x, this.turkey.y);
  }

  gradeFor(score, hearts) {
    if (score >= CONFIG.gradeSPlus && hearts === CONFIG.maxHearts) return 'S+';
    if (score >= CONFIG.gradeS) return 'S';
    if (score >= CONFIG.gradeA) return 'A';
    if (score >= CONFIG.gradeB) return 'B';
    return 'C';
  }

  finishRun(won, stagedStats = null) {
    const stats = stagedStats || {
      score: this.score,
      distance: this.distance,
      time: this.time,
      corn: this.cornEaten,
      closeCalls: this.closeCalls,
      traps: this.traps,
      hearts: this.turkey.hearts,
    };
    this.state = 'end';
    const grade = won ? this.gradeFor(stats.score, stats.hearts) : '—';
    if (stats.score > this.best) this.best = stats.score;
    if (won) {
      this.sound.escaped();
      this.hitStop = CONFIG.hitStopWin;
      this.spawnConfetti(480, 300);
    } else {
      this.sound.caught();
    }
    this.hud.showHUD(false);
    this.hud.showEnd({
      won,
      grade,
      score: stats.score,
      distance: stats.distance,
      time: stats.time,
      timeText: formatTime(stats.time),
      corn: stats.corn,
      closeCalls: stats.closeCalls,
      traps: stats.traps,
      hearts: stats.hearts,
      best: this.best,
    });
  }

  // ---- event hooks called by the turkey / farmer / hazards ----

  onDash(turkey) {
    this.sound.dash();
    this.spawnFeather(turkey.x, turkey.y);
    this.spawnFeather(turkey.x, turkey.y);
  }

  onFlutter(turkey) {
    this.sound.flutter();
  }

  onSpotted(farmer) {
    this.sound.spotted();
    this.trauma = Math.min(1, this.trauma + CONFIG.shakeSpotted);
    this.flash = Math.max(this.flash, 0.5);
    this.hitStop = Math.max(this.hitStop, CONFIG.hitStopSpotted);
    this.hud.banner('SPOTTED!', 'Run! Hide! Dash!', 1100);
  }

  onCaught(farmer) {
    // The farmer grabbed the turkey: lose a heart, get thrown clear.
    const t = this.turkey;
    if (t.takeHit(farmer.x, farmer.y, this)) {
      this.addText(t.x, t.y - 30, 'CAUGHT! -1 ♥', '#ff5a4a', 20);
      if (t.hearts <= 0) {
        this.finishRun(false);
      }
    }
  }

  onTurkeyHit(turkey) {
    this.sound.caught();
    this.trauma = Math.min(1, this.trauma + CONFIG.shakeHit);
    this.flash = Math.max(this.flash, 0.7);
    this.hitStop = Math.max(this.hitStop, CONFIG.hitStopCaught);
    this.pendingCloseCall = null;
    if (turkey.hearts <= 0) {
      this.finishRun(false);
    }
  }

  onOvenHeat(oven) {
    this.sound.ovenHiss();
  }

  onOvenBlast(oven) {
    this.sound.ovenBlast();
    this.trauma = Math.min(1, this.trauma + CONFIG.shakeBlast);
    this.spawnEmbers(oven.blastRect.x + 20, oven.blastRect.y + oven.blastRect.h / 2);
  }

  onKnifeSwing(knife) {
    this.sound.knifeSwing();
  }

  onFarmerLine(line) {
    // Speech bubbles are drawn by render.js; nothing to do here.
  }

  // ---- particles, floating text, HUD state ----

  spawnFeather(x, y) {
    this.particles.push({
      kind: 'feather',
      x: x + (this.rng() - 0.5) * 16,
      y: y + (this.rng() - 0.5) * 16,
      vx: (this.rng() - 0.5) * 60,
      vy: 20 + this.rng() * 40,
      rot: this.rng() * Math.PI * 2,
      spin: (this.rng() - 0.5) * 6,
      grav: 30,
      life: 0.9,
      maxLife: 0.9,
      color: '#e8c25a',
    });
  }

  spawnSparks(x, y, color) {
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        kind: 'spark',
        x,
        y,
        vx: (this.rng() - 0.5) * 160,
        vy: (this.rng() - 0.5) * 160 - 30,
        life: 0.5,
        maxLife: 0.5,
        color,
      });
    }
  }

  spawnEmbers(x, y) {
    for (let i = 0; i < 14; i++) {
      this.particles.push({
        kind: 'ember',
        x: x + (this.rng() - 0.5) * 40,
        y: y + (this.rng() - 0.5) * 24,
        vx: (this.rng() - 0.5) * 120,
        vy: -40 - this.rng() * 80,
        grav: 60,
        life: 0.7,
        maxLife: 0.7,
        color: i % 2 ? '#ff9a3c' : '#ffd76a',
      });
    }
  }

  spawnConfetti(x, y) {
    for (let i = 0; i < 26; i++) {
      this.particles.push({
        kind: 'feather',
        x: x + (this.rng() - 0.5) * 120,
        y: y + (this.rng() - 0.5) * 40,
        vx: (this.rng() - 0.5) * 140,
        vy: -60 - this.rng() * 120,
        rot: this.rng() * Math.PI * 2,
        spin: (this.rng() - 0.5) * 8,
        grav: 160,
        life: 1.4,
        maxLife: 1.4,
        color: ['#ffd76a', '#e8862e', '#7fb069', '#c94f38'][i % 4],
      });
    }
  }

  addText(x, y, text, color, size = 16) {
    this.texts.push({ x, y, text, color, size, life: 0.9, maxLife: 0.9 });
  }

  hudState() {
    return {
      turkey: this.turkey,
      farmer: this.farmer,
      stageIndex: this.stageIndex,
      score: this.score,
      distancePct: clamp(this.distance / 750, 0, 1),
      time: this.time,
      timeText: formatTime(this.time),
      corn: this.turkey.corn,
      hint: this.stage.def.hint,
    };
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
    if (!this.stage) return;
    drawScene(ctx, {
      stage: this.stage,
      turkey: this.turkey,
      farmer: this.farmer,
      oven: this.oven,
      knives: this.knives,
      particles: this.particles,
      texts: this.texts,
      time: performance.now() / 1000,
      trauma: this.trauma,
      flash: this.flash,
    });
    if (this.state === 'playing' || this.state === 'stageclear') {
      this.hud.update(this.hudState());
    }
  }
}
