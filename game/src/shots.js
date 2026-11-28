// Gobble & Gone — screenshot staging. The maker takes the screenshots with
// ?shot=title|play|kitchen|end (&seed=N for determinism), exactly like the
// kit's starter does with shots.json: each staged state is a real render
// of the game's own code, never an edited or borrowed image. Without a
// ?shot param the game starts normally on the title screen.
import { CONFIG } from './config.js';
import { makeRng } from './utils.js';

export function applyShot(game, params) {
  const shot = params.get('shot');
  if (!shot) return false;
  const seed = Number(params.get('seed') || 1);
  const rng = makeRng(seed);
  if (shot === 'title') {
    game.toTitle();
    return true;
  }
  if (shot === 'play' || shot === 'kitchen') {
    // A busy mid-chase frame in the kitchen: the turkey mid-dash by the
    // oven, the farmer chasing, the knife mid-swing, corn on the floor.
    const stageIndex = shot === 'kitchen' ? 1 : 0;
    game.startRun(stageIndex, { silent: true });
    const t = game.turkey;
    const f = game.farmer;
    if (stageIndex === 1) {
      // Cover composition: the turkey mid-dash with the farmer closing in
      // from the right, the oven glowing at the left, the knife swinging
      // above — far enough apart (about 300 px) that the live game cannot
      // catch the turkey before the screenshot lands.
      t.x = 440;
      t.y = 300;
      t.face = 0;
      t.dashTimer = 0.12;
      f.x = 720;
      f.y = 230;
      f.face = Math.PI * 0.86;
      f.state = 'CHASE';
      f.suspicion = 1;
      f.line = 'COME BACK HERE, DINNER!';
      f.lineTimer = 99;
      game.score = 2480;
      game.closeCalls = 3;
      game.combo = 2;
      // Blast from the start so the cover always shows the flames; the
      // turkey starts just east of the blast zone (and dashes farther
      // east), so the staged frame keeps all three hearts.
      game.oven.phase = 'blast';
      game.oven.timer = 3;
      game.addText(t.x, t.y - 30, 'CLOSE CALL! +200', '#ffd76a', 20);
      game.addText(430, 300, '+25', '#fff', 15);
    } else {
      // The turkey hides in a real bush (row 6, col 8), so the game
      // itself marks it HIDDEN — the old staging put it on a wall tile.
      // The farmer searches the bush, walking toward where he last
      // heard feathers, about 190 px away so he cannot reach the
      // turkey before the screenshot lands.
      t.x = 340;
      t.y = 260;
      t.face = 0;
      f.x = 180;
      f.y = 160;
      f.face = 0.56;
      f.state = 'SEARCH';
      f.suspicion = 0.6;
      f.searchTimer = CONFIG.searchTime;
      f.lastSeen = { x: 340, y: 260 };
      f.line = 'Hmm?! Feathers...';
      f.lineTimer = 99;
      game.score = 1240;
      game.closeCalls = 1;
      t.hidden = true;
      t.onCover = true;
    }
    game.time = 96.4;
    game.hud.update(game.hudState());
    return true;
  }
  if (shot === 'end') {
    game.startRun(0, { silent: true });
    game.finishRun(true, {
      score: 5680,
      distance: 750,
      time: 176.4,
      corn: 27,
      closeCalls: 9,
      traps: 2,
      hearts: 3,
    });
    return true;
  }
  if (shot === 'caught') {
    game.startRun(0, { silent: true });
    game.finishRun(false, {
      score: 1240,
      distance: 210,
      time: 64.2,
      corn: 8,
      closeCalls: 1,
      traps: 0,
      hearts: 0,
    });
    return true;
  }
  return false;
}
