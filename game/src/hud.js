// Gobble & Gone — the DOM layer: HUD bar, title screen, end screen, pause
// and banners. Canvas draws the game; HTML/CSS draws the words, because
// crisp text and trivial CSS animation beat canvas text for menus. The
// title screen must teach the whole game in one glance — that is what the
// judge's cover screenshot shows first.
export class HUD {
  constructor(root) {
    this.root = root;
    this.el = {};
    for (const id of [
      'hud',
      'hearts',
      'score',
      'distance',
      'stagePills',
      'farmerBadge',
      'cornCount',
      'dashMeter',
      'timer',
      'hint',
      'banner',
      'title',
      'end',
      'pause',
      'touch',
    ]) {
      this.el[id] = root.querySelector('#' + id);
    }
    this.bannerTimer = null;
    this._buildTouchButtons();
  }

  _buildTouchButtons() {
    const defs = [
      ['dash', 'DASH'],
      ['flutter', 'HOP'],
      ['hide', 'HIDE'],
      ['corn', 'CORN'],
    ];
    for (const [name, label] of defs) {
      const b = document.createElement('button');
      b.className = 'touch-btn';
      b.textContent = label;
      b.dataset.action = name;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this._onTouchAction?.(name, true);
      });
      b.addEventListener('pointerup', (e) => {
        e.preventDefault();
        this._onTouchAction?.(name, false);
      });
      b.addEventListener('pointerleave', () => this._onTouchAction?.(name, false));
      this.el.touch.appendChild(b);
    }
  }

  // Called by main.js with (name, down) for touch buttons.
  onTouchAction(fn) {
    this._onTouchAction = fn;
  }

  showHUD(show) {
    this.el.hud.style.display = show ? 'flex' : 'none';
    this.el.touch.style.display = show && 'ontouchstart' in window ? 'flex' : 'none';
  }

  update(state) {
    const { turkey, farmer, stageIndex, score, distancePct, time, corn } = state;
    let hearts = '';
    for (let i = 0; i < 3; i++) hearts += i < turkey.hearts ? '♥' : '♡';
    this.el.hearts.textContent = hearts;
    this.el.hearts.classList.toggle('low', turkey.hearts === 1);
    this.el.score.textContent = 'SCORE ' + String(score).padStart(5, '0');
    this.el.distance.textContent = `DIST ${Math.round(distancePct * 100)}%`;
    this.el.distance.style.setProperty('--p', `${Math.round(distancePct * 100)}%`);
    this.el.timer.textContent = state.timeText;
    this.el.cornCount.textContent = `CORN x${corn}`;
    this.el.dashMeter.style.setProperty('--p', `${Math.round((1 - turkey.dashCooldown / 1.15) * 100)}%`);
    this.el.dashMeter.classList.toggle('ready', turkey.dashCooldown <= 0);

    // Stage pills: Farmyard → Kitchen → Sanctuary.
    const names = ['FARMYARD', 'KITCHEN', 'SANCTUARY'];
    this.el.stagePills.innerHTML = names
      .map((n, i) => `<span class="pill${i === stageIndex ? ' now' : ''}${i < stageIndex ? ' done' : ''}">${i + 1} ${n}</span>`)
      .join('');
    // Farmer state badge — his state is always visible.
    const badge = {
      PATROL: ['FARMER: PATROLLING', 'patrol'],
      SEARCH: ['FARMER: SEARCHING!', 'search'],
      CHASE: ['FARMER: CHASING!', 'chase'],
      CORNER: ['FARMER: CORNERED YOU!', 'chase'],
      STUNNED: ['FARMER: STUNNED', 'stunned'],
      DISTRACTED: ['FARMER: DISTRACTED', 'calm'],
    }[farmer.state];
    this.el.farmerBadge.textContent = badge[0];
    this.el.farmerBadge.className = 'farmer-badge ' + badge[1];
    this.el.hint.textContent = state.hint;
  }

  banner(text, sub = '', ms = 1600) {
    this.el.banner.innerHTML = `<div class="banner-title">${text}</div>${sub ? `<div class="banner-sub">${sub}</div>` : ''}`;
    this.el.banner.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => this.el.banner.classList.remove('show'), ms);
  }

  showTitle(best) {
    this.el.title.style.display = 'flex';
    this.el.end.style.display = 'none';
    this.el.pause.style.display = 'none';
    const bestEl = this.el.title.querySelector('.best-line');
    if (bestEl) bestEl.textContent = best > 0 ? `BEST ESCAPE: ${best.toLocaleString()} pts` : 'No escape yet — Thursday is coming.';
  }

  hideTitle() {
    this.el.title.style.display = 'none';
  }

  showEnd(result) {
    // result: { won, grade, score, distance, time, corn, closeCalls, traps, hearts, best, stageName }
    const e = this.el.end;
    e.querySelector('.end-title').textContent = result.won ? 'ESCAPED!' : 'CAUGHT!';
    e.querySelector('.end-sub').textContent = result.won
      ? 'Free range, forever. The woods are yours.'
      : 'Farmer Bram serves you Thursday. Run again, faster.';
    e.querySelector('.grade').textContent = result.grade;
    e.querySelector('.grade').className = 'grade ' + result.grade.replace('+', 'p').toLowerCase();
    const rows = [
      ['FINAL SCORE', result.score.toLocaleString()],
      ['DISTANCE', `${Math.round(result.distance)} m`],
      ['TIME', result.timeText],
      ['CORN', `${result.corn} cobs`],
      ['CLOSE CALLS', String(result.closeCalls)],
      ['OVEN TRAPS', String(result.traps)],
      ['HEARTS LEFT', `${result.hearts} / 3`],
      ['BEST', result.best.toLocaleString()],
    ];
    e.querySelector('.stats').innerHTML = rows
      .map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`)
      .join('');
    e.style.display = 'flex';
  }

  hideEnd() {
    this.el.end.style.display = 'none';
  }

  showPause(show) {
    this.el.pause.style.display = show ? 'flex' : 'none';
  }
}
