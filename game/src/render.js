// Everything the eye sees: the pitch and its markings, the two goals, the teams in
// their kits, the ball (with a shadow that shows how high a shot has risen), the
// crowd around the ground, the scoreboard and clock, and the title, goal and
// full-time screens. Nothing here changes the match; world.js owns the rules.
import {
  BALL_R,
  FIELD,
  GOAL_DEPTH,
  GOAL_HALF,
  PITCH,
  PITCH_CX,
  PITCH_CY,
  STAMINA,
  TEAMS,
} from './config.js';
import { PHASE_GOAL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - FIELD.width * scale) / 2, (canvas.height - FIELD.height * scale) / 2);
  }

  /** Map a point relative to the canvas element into logical field coordinates. */
  function toLogical(x, y) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return { x: (x - ox) / scale, y: (y - oy) / scale };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCrowd(state, time) {
    for (const dot of state.crowdDots) {
      const bounce = state.crowd * Math.abs(Math.sin(time * 7 + dot.phase)) * 7;
      ctx.fillStyle = `hsl(${Math.floor(dot.hue * 360)}, 55%, ${52 + (dot.hue % 0.2) * 60}%)`;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - bounce, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch() {
    // Mown stripes.
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
      ctx.fillRect(PITCH.x + (i * PITCH.w) / 10, PITCH.y, PITCH.w / 10, PITCH.h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    // Boundary.
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH_CX, PITCH.y);
    ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(PITCH_CX, PITCH_CY, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and corner arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(gx, gx + dir * 168), PITCH_CY - 132, 168, 264);
      ctx.strokeRect(Math.min(gx, gx + dir * 72), PITCH_CY - 78, 72, 156);
      ctx.beginPath();
      ctx.arc(gx + dir * 118, PITCH_CY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 168, PITCH_CY, 78, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      // Corner arcs.
      const cy = PITCH.y;
      const cy2 = PITCH.y + PITCH.h;
      ctx.beginPath();
      ctx.arc(gx, cy, 18, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, cy2, 18, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
  }

  function drawGoal(side) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, gx + dir * GOAL_DEPTH), PITCH_CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const y = PITCH_CY - GOAL_HALF + (i * GOAL_HALF * 2) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + dir * GOAL_DEPTH, y);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i += 1) {
      const x = gx + dir * (i * GOAL_DEPTH) / 3;
      ctx.beginPath();
      ctx.moveTo(x, PITCH_CY - GOAL_HALF);
      ctx.lineTo(x, PITCH_CY + GOAL_HALF);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, PITCH_CY - GOAL_HALF);
    ctx.lineTo(gx, PITCH_CY + GOAL_HALF);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(gx, PITCH_CY - GOAL_HALF, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx, PITCH_CY + GOAL_HALF, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(p, controlled, time) {
    const team = TEAMS[p.team];
    // Stamina ring under the controlled player.
    if (controlled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
      ctx.stroke();
      const frac = p.stamina / STAMINA.max;
      ctx.strokeStyle = frac < STAMINA.gassedBelow / STAMINA.max ? '#ff6b6b' : '#ffd166';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
    }
    // Shadow, then the kit.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + 9, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = team.kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Facing tick.
    const len = Math.hypot(p.vx, p.vy);
    const nx = len > 1 ? p.vx / len : TEAMS[p.team].attack;
    const ny = len > 1 ? p.vy / len : 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x + nx * 8, p.y + ny * 8);
    ctx.lineTo(p.x + nx * 15, p.y + ny * 15);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, p.y + 0.5);
    // A tired player puffs: small sweat drops when gassed.
    if (p.stamina < STAMINA.gassedBelow && Math.sin(time * 6 + p.index) > 0.6) {
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(p.x + 12, p.y - 12, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBall(state) {
    const b = state.ball;
    // Trail when the ball is flying.
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 380) {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x - (b.vx / speed) * 34, b.y - (b.vy / speed) * 34);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Shadow stays on the grass; the ball rises above it.
    const lift = b.z * 0.55;
    const scale = 1 + b.z / 260;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x + 2, b.y + 6, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y - lift, BALL_R * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pentagon spots so the ball reads at speed.
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(b.x, b.y - lift, 2.6 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x - 4.5 * scale, b.y - lift + 3.5 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x + 4.5 * scale, b.y - lift + 3.5 * scale, 1.8 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawScoreboard(state) {
    const w = 460;
    const x = (FIELD.width - w) / 2;
    const y = 12;
    ctx.fillStyle = 'rgba(10,14,20,0.88)';
    roundRect(x, y, w, 52, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = TEAMS[0].kit;
    ctx.fillText(`${TEAMS[0].short}`, x + 118, y + 27);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS[1].kit;
    ctx.fillText(`${TEAMS[1].short}`, x + w - 118, y + 27);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(`${state.score[0]} — ${state.score[1]}`, x + w / 2, y + 20);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = state.clock < 15 ? '#ff6b6b' : '#ffd166';
    ctx.fillText(fmtClock(state.clock), x + w / 2, y + 42);
    // Pass/shoot hints and stamina of the controlled player.
    const p = state.players[state.controlled];
    if (p) {
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'left';
      ctx.fillText('WASD move · Shift sprint · Space shoot · Click / X pass · P pause', 16, FIELD.height - 16);
      ctx.textAlign = 'right';
      ctx.fillText(`Stamina ${Math.round(p.stamina)}%`, FIELD.width - 16, FIELD.height - 16);
    }
  }

  function drawBanner(state) {
    if (state.phase !== PHASE_GOAL) return;
    const team = TEAMS[state.lastGoalTeam];
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(FIELD.width / 2 - 260, 240, 520, 110, 16);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = team.kit;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('GOAL!', FIELD.width / 2, 282);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(`${team.name}  ${state.score[0]} — ${state.score[1]}`, FIELD.width / 2, 322);
  }

  function drawMessage(state) {
    if (state.messageTimer <= 0 || state.phase === PHASE_GOAL) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillText(state.message, FIELD.width / 2, 120);
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8,12,18,0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.fillText('NEON STREET STRIKERS', FIELD.width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].name}  vs  ${TEAMS[1].name}`, FIELD.width / 2, 258);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('Two minutes. Five a side. One street crown.', FIELD.width / 2, 300);
    ctx.fillText('Move with WASD or arrows · Hold Shift to sprint (watch your stamina)', FIELD.width / 2, 350);
    ctx.fillText('Space shoots · Click or X passes to a teammate · P pauses', FIELD.width / 2, 382);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press ENTER to kick off', FIELD.width / 2, 448);
    if (best > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(`Best win so far: ${best} goals for the Foxes`, FIELD.width / 2, 500);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,18,0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('Paused', FIELD.width / 2, 320);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Press P to resume · R to restart', FIELD.width / 2, 372);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(8,12,18,0.85)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const [a, b] = state.score;
    const result = a > b ? 'FOXES WIN!' : a < b ? 'WAVES WIN!' : 'A DRAW!';
    ctx.fillStyle = a >= b ? TEAMS[0].kit : TEAMS[1].kit;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('FULL TIME', FIELD.width / 2, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[0].name} ${a} — ${b} ${TEAMS[1].name}`, FIELD.width / 2, 300);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(result, FIELD.width / 2, 360);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Passes ${state.stats.passes} · Shots ${state.stats.shots} · Saves ${state.stats.saves} · Tackles ${state.stats.tackles}`, FIELD.width / 2, 412);
    if (best > 0) ctx.fillText(`Best Foxes score: ${best}`, FIELD.width / 2, 446);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('Press R to play again', FIELD.width / 2, 500);
  }

  function draw(state, screen, best, time) {
    fit();
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawCrowd(state, time);
    drawPitch();
    drawGoal(0);
    drawGoal(1);
    // Players sorted so the lower ones paint last (a hint of depth).
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      drawPlayer(p, screen === SCREEN_PLAY && p.team === 0 && p.index === state.controlled, time);
    }
    drawBall(state);
    drawConfetti(state);
    drawScoreboard(state);
    drawBanner(state);
    drawMessage(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw, toLogical };
}
