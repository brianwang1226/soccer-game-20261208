// The match itself: players, the ball, the clock, the AI, and every rule that makes
// it soccer — kick-off, passing, shooting, tackling, throw-ins, goals and full time.
// No drawing here; render.js paints whatever this state holds.
import {
  BALL,
  CROSSBAR_Z,
  FORMATION,
  GOAL_DEPTH,
  GOAL_HALF,
  MATCH_SECONDS,
  GOAL_PAUSE,
  NUMBERS,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  SPEED,
  STAMINA,
  STEP,
  TACKLE,
  TEAMS,
} from './config.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

export const EVENT_KICK = 'kick';
export const EVENT_GOAL = 'goal';
export const EVENT_SAVE = 'save';
export const EVENT_WHISTLE = 'whistle';
export const EVENT_STEAL = 'steal';
export const EVENT_OUT = 'out';
export const EVENT_FULLTIME = 'fulltime';

/** The x of the goal a team attacks. Team 0 attacks right, team 1 attacks left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.w : PITCH.x;
}
/** The x of the goal a team defends. */
export function ownGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.w;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a player stands at kick-off, from the formation table. */
function formationSpot(team, index) {
  const f = FORMATION[index];
  const dir = TEAMS[team].attack;
  const along = dir === 1 ? f.along : 1 - f.along;
  return {
    x: PITCH.x + along * PITCH.w,
    y: PITCH.y + f.across * PITCH.h,
  };
}

function makePlayer(team, index) {
  const spot = formationSpot(team, index);
  return {
    team,
    index,
    role: FORMATION[index].role,
    number: NUMBERS[index],
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    stamina: STAMINA.max,
    tackleCd: 0,
    homeX: spot.x,
    homeY: spot.y,
    // Where the player is running to right now (AI only).
    tx: spot.x,
    ty: spot.y,
  };
}

export function createWorld(rng) {
  const state = {
    rng,
    phase: PHASE_TITLE,
    players: [],
    ball: { x: PITCH_CX, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0, carrier: null, noTrap: 0 },
    score: [0, 0],
    clock: MATCH_SECONDS,
    goalTimer: 0,
    lastGoalTeam: -1,
    /** 0..1, how hard the crowd is bouncing right now. */
    crowd: 0.15,
    /** Crowd dots, fixed for the match so they never jump around. */
    crowdDots: [],
    confetti: [],
    events: [],
    /** The player the human controls (team 0, outfield). */
    controlled: 4,
    lastTouch: 0,
    stats: { passes: 0, shots: 0, saves: 0, tackles: 0 },
    passTarget: null,
    message: '',
    messageTimer: 0,
  };
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) state.players.push(makePlayer(team, i));
  }
  // Crowd dots in the stands above and below the pitch.
  for (let i = 0; i < 420; i += 1) {
    const top = rng() < 0.5;
    state.crowdDots.push({
      x: 40 + rng() * 1200,
      y: top ? 8 + rng() * 62 : 652 + rng() * 60,
      hue: rng(),
      phase: rng() * Math.PI * 2,
    });
  }
  kickoff(state, 0);
  return state;
}

/** Put everyone on their formation spots and give the ball to a team's forward. */
export function kickoff(state, team) {
  for (const p of state.players) {
    const spot = formationSpot(p.team, p.index);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.tackleCd = 0;
    // The kicking team's forward starts on the ball, the rest a step back.
    if (p.team === team && p.role === 'FW') {
      p.x = PITCH_CX - TEAMS[team].attack * 26;
      p.y = PITCH_CY;
    }
  }
  state.ball.x = PITCH_CX;
  state.ball.y = PITCH_CY;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.noTrap = 0;
  state.ball.carrier = state.players[team * 5 + 4];
  state.controlled = team === 0 ? 4 : 0;
  state.passTarget = null;
  state.lastTouch = team;
}

/** The ball's carrier dribbles it a step ahead of their feet. */
function carryBall(state, carrier) {
  const b = state.ball;
  const dx = carrier.vx;
  const dy = carrier.vy;
  const len = Math.hypot(dx, dy);
  const nx = len > 1 ? dx / len : TEAMS[carrier.team].attack;
  const ny = len > 1 ? dy / len : 0;
  b.x = carrier.x + nx * 18;
  b.y = carrier.y + ny * 18;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
}

/** Kick the ball toward a point, with speed and lift. */
function strike(state, from, tx, ty, speed, lift) {
  const b = state.ball;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const len = Math.hypot(dx, dy) || 1;
  b.vx = (dx / len) * speed;
  b.vy = (dy / len) * speed;
  b.vz = lift;
  b.carrier = null;
  // A fresh kick cannot be trapped for a moment, or the kicker re-traps their
  // own shot before it has travelled anywhere.
  b.noTrap = 0.3;
  state.events.push(EVENT_KICK);
  state.lastTouch = from.team;
}

/** The best teammate to pass to: the most open one in the direction of (tx, ty). */
export function bestPassTarget(state, from, tx, ty) {
  const mates = state.players.filter((p) => p.team === from.team && p !== from && p.role !== 'GK');
  if (mates.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const d = dist(from.x, from.y, m.x, m.y);
    if (d < 60 || d > 620) continue;
    // How well the mate lies toward the click, and how open they are.
    const aim = ((m.x - from.x) * (tx - from.x) + (m.y - from.y) * (ty - from.y)) / (d * (dist(from.x, from.y, tx, ty) || 1) + 1);
    let nearestFoe = Infinity;
    for (const f of state.players) {
      if (f.team === from.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(m.x, m.y, f.x, f.y));
    }
    // Prefer forward progress: a mate further up the pitch scores better.
    const progress = (m.x - from.x) * TEAMS[from.team].attack;
    const score = aim * 2 + Math.min(nearestFoe, 220) / 220 + progress / 500;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best ?? mates[0];
}

/** Pass to the best mate near the clicked point, leading them a little. */
export function doPass(state, from, tx, ty) {
  const target = bestPassTarget(state, from, tx, ty);
  if (!target) return false;
  const lead = 0.22;
  const px = target.x + target.vx * lead;
  const py = target.y + target.vy * lead;
  strike(state, from, px, py, BALL.passSpeed, 26);
  state.passTarget = target;
  state.stats.passes += 1;
  return true;
}

/** Shoot at the far corner of the goal the player's team attacks. */
export function doShoot(state, from) {
  const gx = attackGoalX(from.team);
  const nearPost = PITCH_CY - GOAL_HALF * 0.72;
  const farPost = PITCH_CY + GOAL_HALF * 0.72;
  // Aim at the corner further from the keeper.
  const keeper = state.players.find((p) => p.team !== from.team && p.role === 'GK');
  const aimY = keeper && keeper.y < PITCH_CY ? farPost : nearPost;
  const wobble = (state.rng() - 0.5) * 26;
  strike(state, from, gx, aimY + wobble, BALL.shootSpeed, BALL.shotRise);
  state.stats.shots += 1;
}

/** A defender close to the carrier may win the ball. */
function tryTackle(state, defender, carrier, dt) {
  if (defender.tackleCd > 0) return;
  if (dist(defender.x, defender.y, carrier.x, carrier.y) > TACKLE.radius) return;
  defender.tackleCd = TACKLE.cooldown;
  if (state.rng() < TACKLE.stealChance) {
    state.ball.carrier = defender;
    carryBall(state, defender);
    state.events.push(EVENT_STEAL);
    state.stats.tackles += 1;
    state.lastTouch = defender.team;
    if (defender.team === 0) state.controlled = defender.index;
  } else {
    // A failed tackle knocks the ball loose for a moment.
    const b = state.ball;
    b.carrier = null;
    const dx = b.x - defender.x;
    const dy = b.y - defender.y;
    const len = Math.hypot(dx, dy) || 1;
    b.vx = (dx / len) * 200;
    b.vy = (dy / len) * 200;
  }
}

/** Where a player wants to run, and how fast, when the AI drives them. */
function aiTarget(state, p) {
  const b = state.ball;
  const carrier = b.carrier;
  const myGoal = ownGoalX(p.team);
  const foeGoal = attackGoalX(p.team);

  if (p.role === 'GK') {
    // The keeper holds the line between the ball and the middle of their goal,
    // a step out when the ball is close, and rushes a loose ball at their feet.
    if (!carrier && dist(b.x, b.y, p.x, p.y) < 130 && Math.abs(b.x - myGoal) < 220) {
      return { x: b.x, y: b.y, speed: SPEED.keeper };
    }
    const t = clamp((b.x - myGoal) / (PITCH.w * 0.6), -0.4, 0.4);
    return {
      x: myGoal + TEAMS[p.team].attack * -26,
      y: PITCH_CY + (b.y - PITCH_CY) * 0.42 + t * 30,
      speed: SPEED.keeper,
    };
  }

  if (carrier && carrier.team === p.team) {
    if (carrier === p) {
      // The carrier dribbles at the goal, veering away from the nearest defender.
      let tx = foeGoal;
      let ty = PITCH_CY + (PITCH_CY - p.y) * 0.25;
      let nearest = null;
      let nearestD = Infinity;
      for (const f of state.players) {
        if (f.team === p.team) continue;
        const d = dist(p.x, p.y, f.x, f.y);
        if (d < nearestD) {
          nearestD = d;
          nearest = f;
        }
      }
      if (nearest && nearestD < 110) {
        ty += (p.y > nearest.y ? 1 : -1) * 120;
        tx = p.x + TEAMS[p.team].attack * 130;
      }
      return { x: tx, y: ty, speed: SPEED.dribble };
    }
    // Off the ball: hold a spread shape, not a scrum around the ball. Backs stay
    // back, the midfielder supports at a distance, the forward makes runs ahead.
    const rolePush = p.role === 'DF' ? 0.25 : p.role === 'MF' ? 0.7 : 1.15;
    const shift = (b.x - PITCH_CX) * 0.35 * rolePush;
    const ahead = TEAMS[p.team].attack * (p.role === 'FW' ? 130 : p.role === 'MF' ? 60 : 10);
    return {
      x: clamp(p.homeX + shift + ahead, PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: clamp(p.homeY + (b.y - PITCH_CY) * 0.25, PITCH.y + 30, PITCH.y + PITCH.h - 30),
      speed: SPEED.ai,
    };
  }

  if (carrier) {
    // Defending: the nearest two press the carrier, the rest stay goal-side.
    const pressers = state.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, c) => dist(a.x, a.y, carrier.x, carrier.y) - dist(c.x, c.y, carrier.x, carrier.y));
    if (pressers[0] === p || pressers[1] === p) {
      return { x: carrier.x, y: carrier.y, speed: SPEED.ai * 1.0 };
    }
    // The rest hold their shape goal-side, only drifting a third of the way
    // toward the ball, so the defence keeps its line instead of collapsing.
    return {
      x: clamp(p.homeX + (carrier.x - p.homeX) * 0.33, PITCH.x + 30, PITCH.x + PITCH.w - 30),
      y: clamp(p.homeY + (carrier.y - p.homeY) * 0.33, PITCH.y + 30, PITCH.y + PITCH.h - 30),
      speed: SPEED.ai,
    };
  }

  // Loose ball: the two nearest outfield players chase it; the rest hold their
  // shape, or every loose ball turns into a scrum.
  const chasers = state.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
  if (chasers[0] === p || chasers[1] === p) {
    return { x: b.x, y: b.y, speed: SPEED.ai * 1.05 };
  }
  return { x: p.homeX, y: p.homeY, speed: SPEED.ai };
}

function nearestOutfielder(state, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** The AI's decisions with the ball: shoot, pass, or keep dribbling. */
function aiWithBall(state, p, dt) {
  const foeGoal = attackGoalX(p.team);
  const dGoal = dist(p.x, p.y, foeGoal, PITCH_CY);
  const pressured = state.players.some(
    (f) => f.team !== p.team && dist(f.x, f.y, p.x, p.y) < 70,
  );
  // In range with a sight of goal: shoot, more often the closer they are.
  if (dGoal < 380 && state.rng() < dt * (2.6 - dGoal / 380)) {
    doShoot(state, p);
    return;
  }
  // Pressed, or a mate is wide open ahead: pass.
  if (pressured || state.rng() < dt * 0.25) {
    const mates = state.players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
    let best = null;
    let bestScore = -Infinity;
    for (const m of mates) {
      const progress = (m.x - p.x) * TEAMS[p.team].attack;
      if (progress < -40) continue;
      let nearestFoe = Infinity;
      for (const f of state.players) {
        if (f.team === p.team) continue;
        nearestFoe = Math.min(nearestFoe, dist(m.x, m.y, f.x, f.y));
      }
      const score = progress + Math.min(nearestFoe, 220);
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    if (best) {
      const lead = 0.22;
      strike(state, p, best.x + best.vx * lead, best.y + best.vy * lead, BALL.passSpeed, 26);
      state.passTarget = best;
      state.stats.passes += 1;
    }
  }
}

/** Steer a player toward a point, capped at speed, with a little separation. */
function steer(state, p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    const s = Math.min(speed, d / dt);
    p.vx = (dx / d) * s;
    p.vy = (dy / d) * s;
  } else {
    p.vx = 0;
    p.vy = 0;
  }
  // Gentle separation so players never stack on one spot — but never so strong
  // that a presser cannot close the last step to tackle the carrier.
  for (const q of state.players) {
    if (q === p) continue;
    if (q === state.ball.carrier) continue;
    const ox = p.x - q.x;
    const oy = p.y - q.y;
    const od = Math.hypot(ox, oy);
    if (od > 0.01 && od < 20) {
      p.vx += (ox / od) * 40;
      p.vy += (oy / od) * 40;
    }
  }
  p.x = clamp(p.x + p.vx * dt, PITCH.x - 40, PITCH.x + PITCH.w + 40);
  p.y = clamp(p.y + p.vy * dt, PITCH.y - 20, PITCH.y + PITCH.h + 20);
}

/** Move the controlled player from the human's input; returns what they did. */
function humanStep(state, p, input, dt) {
  const sprinting = input.sprint && p.stamina > 1 && (input.move.x !== 0 || input.move.y !== 0);
  if (sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
  else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * dt);
  let speed = state.ball.carrier === p ? SPEED.dribble : SPEED.walk;
  if (sprinting) speed = SPEED.sprint;
  if (p.stamina < STAMINA.gassedBelow) speed *= STAMINA.gassedSpeed;
  p.vx = input.move.x * speed;
  p.vy = input.move.y * speed;
  p.x = clamp(p.x + p.vx * dt, PITCH.x - 40, PITCH.x + PITCH.w + 40);
  p.y = clamp(p.y + p.vy * dt, PITCH.y - 20, PITCH.y + PITCH.h + 20);

  if (state.ball.carrier === p) {
    if (input.shoot) doShoot(state, p);
    else if (input.pass) {
      const target = input.click
        ? { x: input.click.x, y: input.click.y }
        : { x: attackGoalX(p.team), y: PITCH_CY };
      doPass(state, p, target.x, target.y);
    }
  }
}

/** The autopilot that plays the human's team in screenshots: chase, pass, shoot. */
export function autopilotInput(state) {
  const p = state.players[state.controlled];
  const b = state.ball;
  const carrier = b.carrier;
  if (carrier === p) {
    const dGoal = dist(p.x, p.y, attackGoalX(p.team), PITCH_CY);
    if (dGoal < 330) return { move: { x: 0, y: 0 }, sprint: false, shoot: true, pass: false, click: null };
    const pressured = state.players.some((f) => f.team !== p.team && dist(f.x, f.y, p.x, p.y) < 75);
    if (pressured) {
      const mate = bestPassTarget(state, p, attackGoalX(p.team), PITCH_CY);
      if (mate) return { move: { x: 0, y: 0 }, sprint: false, shoot: false, pass: true, click: { x: mate.x, y: mate.y } };
    }
    const tx = attackGoalX(p.team) - p.x;
    const ty = PITCH_CY - p.y;
    const len = Math.hypot(tx, ty) || 1;
    return { move: { x: tx / len, y: ty / len }, sprint: true, shoot: false, pass: false, click: null };
  }
  const tx = b.x - p.x;
  const ty = b.y - p.y;
  const len = Math.hypot(tx, ty) || 1;
  return { move: { x: tx / len, y: ty / len }, sprint: len > 140, shoot: false, pass: false, click: null };
}

/** A goal was scored: celebrate, then kick off to the team that conceded. */
function onGoal(state, team) {
  state.score[team] += 1;
  state.lastGoalTeam = team;
  state.phase = PHASE_GOAL;
  state.goalTimer = GOAL_PAUSE;
  state.crowd = 1;
  state.events.push(EVENT_GOAL);
  state.events.push(EVENT_WHISTLE);
  state.message = `GOAL! ${TEAMS[team].name} score!`;
  state.messageTimer = GOAL_PAUSE;
  // Confetti bursts from the crowd behind the goal that was scored in.
  const gx = attackGoalX(team);
  for (let i = 0; i < 90; i += 1) {
    state.confetti.push({
      x: gx + (state.rng() - 0.5) * 320,
      y: 60 + state.rng() * 120,
      vx: (state.rng() - 0.5) * 120,
      vy: 40 + state.rng() * 120,
      color: ['#ffd166', '#e5484d', '#2f6fed', '#ffffff'][Math.floor(state.rng() * 4)],
      size: 4 + state.rng() * 5,
      spin: (state.rng() - 0.5) * 8,
      rot: state.rng() * Math.PI,
    });
  }
}

/** The ball left the pitch: throw-in or goal kick, possession to the other team. */
function onOutOfBounds(state) {
  const b = state.ball;
  const conceding = state.lastTouch;
  const taker = 1 - conceding;
  // Put the ball back on the nearest spot inside the pitch.
  b.x = clamp(b.x, PITCH.x + 24, PITCH.x + PITCH.w - 24);
  b.y = clamp(b.y, PITCH.y + 24, PITCH.y + PITCH.h - 24);
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.noTrap = 0;
  const receiver = nearestOutfielder(state, taker) ?? state.players[taker * 5 + 4];
  b.carrier = receiver;
  carryBall(state, receiver);
  if (taker === 0) state.controlled = receiver.index;
  state.events.push(EVENT_OUT);
  state.message = 'Ball out — play resumes';
  state.messageTimer = 1.2;
}

/** Advance the world one fixed step. `input` is null when the AI plays both sides. */
export function stepWorld(state, input, dt = STEP) {
  state.events.length = 0;
  state.crowd = Math.max(0.15, state.crowd - dt * 0.25);
  if (state.messageTimer > 0) state.messageTimer -= dt;
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 60 * dt;
    c.rot += c.spin * dt;
  }
  state.confetti = state.confetti.filter((c) => c.y < 720 && c.x > -20 && c.x < 1300);

  if (state.phase === PHASE_TITLE) {
    // Idle sway on the title screen: players hold formation, the ball sits centre.
    return;
  }
  if (state.phase === PHASE_GOAL) {
    state.goalTimer -= dt;
    if (state.goalTimer <= 0) {
      state.phase = PHASE_PLAY;
      kickoff(state, 1 - state.lastGoalTeam);
    }
    return;
  }
  if (state.phase === PHASE_OVER) return;

  state.clock -= dt;
  if (state.clock <= 0) {
    state.clock = 0;
    state.phase = PHASE_OVER;
    state.events.push(EVENT_FULLTIME);
    state.events.push(EVENT_WHISTLE);
    return;
  }

  const b = state.ball;

  // Move the players.
  for (const p of state.players) {
    if (p.tackleCd > 0) p.tackleCd -= dt;
    // With no human input the autopilot drives this player after the loop.
    if (!input && p.team === 0 && p.index === state.controlled) continue;
    const isControlled = p.team === 0 && p.index === state.controlled && input;
    if (isControlled) {
      humanStep(state, p, input, dt);
    } else {
      const target = aiTarget(state, p);
      const speed = target.speed * (p.stamina < STAMINA.gassedBelow ? STAMINA.gassedSpeed : 1);
      steer(state, p, target.x, target.y, speed, dt);
      if (p.role !== 'GK') {
        p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen * 0.4 * dt);
      }
      if (b.carrier === p && p.team === 1) aiWithBall(state, p, dt);
    }
  }

  // The autopilot drives the human's player when no human input is given.
  if (!input && state.phase === PHASE_PLAY) {
    const p = state.players[state.controlled];
    if (p.team === 0) humanStep(state, p, autopilotInput(state), dt);
  }

  // Tackles: defenders near the carrier try to win it.
  if (b.carrier) {
    for (const f of state.players) {
      if (f.team === b.carrier.team) continue;
      tryTackle(state, f, b.carrier, dt);
      if (!b.carrier) break;
    }
  }

  // The ball.
  if (b.carrier) {
    carryBall(state, b.carrier);
  } else {
    if (b.noTrap > 0) b.noTrap -= dt;
    b.vz -= 520 * dt; // gravity pulls a rising shot back down
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z < 0) {
      b.z = 0;
      b.vz = 0;
      const damp = Math.exp(-BALL.rollFriction * dt);
      b.vx *= damp;
      b.vy *= damp;
    } else {
      const damp = Math.exp(-BALL.friction * dt * 0.4);
      b.vx *= damp;
      b.vy *= damp;
    }
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > BALL.maxSpeed) {
      b.vx = (b.vx / speed) * BALL.maxSpeed;
      b.vy = (b.vy / speed) * BALL.maxSpeed;
    }

    // Goal or out? The goal line is open only inside the mouth and under the bar.
    const inMouth = Math.abs(b.y - PITCH_CY) < GOAL_HALF;
    if (b.x <= PITCH.x - GOAL_DEPTH && inMouth && b.z < CROSSBAR_Z) {
      onGoal(state, 1); // away team attacked the left goal
      return;
    }
    if (b.x >= PITCH.x + PITCH.w + GOAL_DEPTH && inMouth && b.z < CROSSBAR_Z) {
      onGoal(state, 0);
      return;
    }
    if (b.x < PITCH.x - GOAL_DEPTH || b.x > PITCH.x + PITCH.w + GOAL_DEPTH || b.y < PITCH.y - 24 || b.y > PITCH.y + PITCH.h + 24) {
      onOutOfBounds(state);
      return;
    }
    // The posts and the lines bounce the ball back into play; a ball over the
    // bar sails past the line instead and is dealt with as out of bounds.
    if (!inMouth) {
      if (b.x < PITCH.x) {
        b.x = PITCH.x;
        b.vx = Math.abs(b.vx) * 0.55;
      } else if (b.x > PITCH.x + PITCH.w) {
        b.x = PITCH.x + PITCH.w;
        b.vx = -Math.abs(b.vx) * 0.55;
      }
    }
    if (b.y < PITCH.y) {
      b.y = PITCH.y;
      b.vy = Math.abs(b.vy) * 0.55;
    } else if (b.y > PITCH.y + PITCH.h) {
      b.y = PITCH.y + PITCH.h;
      b.vy = -Math.abs(b.vy) * 0.55;
    }

    // A slow, low ball near a player is trapped; a fast one can be saved by the keeper.
    if (b.noTrap <= 0 && speed < BALL.trapSpeed && b.z < 12) {
      for (const p of state.players) {
        if (dist(p.x, p.y, b.x, b.y) < BALL.controlRadius) {
          b.carrier = p;
          carryBall(state, p);
          state.lastTouch = p.team;
          if (p.team === 0) state.controlled = p.index;
          break;
        }
      }
    } else if (b.carrier === null) {
      // A hard shot at the keeper: a save parries it back upfield, once.
      const keeper = state.players.find((p) => p.role === 'GK' && p.team !== state.lastTouch);
      if (keeper && b.noTrap <= 0 && dist(keeper.x, keeper.y, b.x, b.y) < 46 && b.z < CROSSBAR_Z + 10) {
        b.vx = TEAMS[keeper.team].attack * (280 + state.rng() * 120);
        b.vy = (state.rng() - 0.5) * 320;
        b.vz = 90;
        b.noTrap = 0.4;
        state.events.push(EVENT_SAVE);
        state.stats.saves += 1;
        state.message = 'What a save!';
        state.messageTimer = 1.4;
      }
    }
  }

  // Control switches to the red outfield player nearest the ball.
  if (!b.carrier) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) state.controlled = best.index;
  } else if (b.carrier.team === 0) {
    state.controlled = b.carrier.index;
  }
}

/** Start the match from the title screen. */
export function startMatch(state) {
  state.score = [0, 0];
  state.clock = MATCH_SECONDS;
  state.stats = { passes: 0, shots: 0, saves: 0, tackles: 0 };
  state.confetti = [];
  state.crowd = 0.15;
  state.phase = PHASE_PLAY;
  kickoff(state, 0);
  state.events.push(EVENT_WHISTLE);
}
