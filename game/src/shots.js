// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by the same
// autopilot a hurried player would use, so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { createWorld, PHASE_GOAL, PHASE_OVER, PHASE_PLAY, startMatch, stepWorld } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Run the world forward `seconds` with the autopilot on both sides. */
function simulate(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, null, STEP);
    if (world.phase === PHASE_OVER) break;
  }
}

/** Stage one named scene and return the screen it paints on. */
export function stageShot(name, rng) {
  const world = createWorld(rng);

  if (name === 'start') {
    // Kick-off: both teams in formation, the Foxes' forward on the ball.
    return { world, screen: SCREEN_TITLE, best: 0 };
  }

  startMatch(world);
  if (name === 'play') {
    // Mid-match: play until the ball is in open space with the teams spread
    // around it (up to 40 seconds), so the frame reads as a game, not a scrum.
    for (let t = 0; t < 40; t += 0.5) {
      simulate(world, 0.5);
      const b = world.ball;
      if (world.phase !== PHASE_PLAY) break;
      const inMiddle = b.x > 380 && b.x < 900 && b.y > 190 && b.y < 530;
      const nearBall = world.players.filter((p) => Math.hypot(p.x - b.x, p.y - b.y) < 90).length;
      if (inMiddle && nearBall <= 3 && t > 4) break;
    }
    return { world, screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'goal') {
    // Play until a goal lands (or 100 seconds pass), then freeze on the celebration.
    const deadline = Math.floor(100 / STEP);
    for (let i = 0; i < deadline; i += 1) {
      stepWorld(world, null, STEP);
      if (world.phase === PHASE_GOAL) break;
      if (world.phase === PHASE_OVER) break;
    }
    if (world.phase !== PHASE_GOAL) {
      // No goal fell in the simulated play: stage one by hand, a Foxes strike
      // into the right-hand net, so the celebration still shows real game state.
      world.score[0] += 1;
      world.lastGoalTeam = 0;
      world.phase = PHASE_GOAL;
      world.goalTimer = 2.4;
      world.crowd = 1;
      world.ball.x = 1200;
      world.ball.y = 360;
      world.ball.z = 0;
      world.ball.vx = 0;
      world.ball.vy = 0;
      world.ball.carrier = null;
      world.message = 'GOAL! Ember Foxes score!';
      world.messageTimer = 2.4;
      for (let i = 0; i < 60; i += 1) {
        world.confetti.push({
          x: 1150 + (rng() - 0.5) * 260,
          y: 60 + rng() * 100,
          vx: (rng() - 0.5) * 100,
          vy: 40 + rng() * 100,
          color: ['#ffd166', '#e5484d', '#2f6fed', '#ffffff'][Math.floor(rng() * 4)],
          size: 4 + rng() * 5,
          spin: (rng() - 0.5) * 8,
          rot: rng() * Math.PI,
        });
      }
    }
    return { world, screen: SCREEN_PLAY, best: 0 };
  }

  // end: a whole match, frozen on the full-time screen. Goal pauses stop the
  // clock, so keep simulating until the clock itself runs out.
  for (let t = 0; t < 200; t += 1) {
    simulate(world, 1);
    if (world.phase === PHASE_OVER) break;
  }
  world.phase = PHASE_OVER;
  world.clock = 0;
  return { world, screen: SCREEN_OVER, best: world.score[0] };
}
