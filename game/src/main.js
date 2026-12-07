// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_GOAL,
  EVENT_KICK,
  EVENT_SAVE,
  EVENT_STEAL,
  EVENT_WHISTLE,
  PHASE_OVER,
  PHASE_PLAY,
  createWorld,
  startMatch,
  stepWorld,
} from './world.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Turn the world's events into sounds, and the status line for screen readers. */
function handleEvents(world) {
  for (const event of world.events) {
    if (event === EVENT_KICK) audio.kick(0.6);
    else if (event === EVENT_GOAL) audio.cheer();
    else if (event === EVENT_SAVE) audio.groan();
    else if (event === EVENT_WHISTLE) audio.whistle(world.phase === PHASE_OVER ? 3 : 2);
    else if (event === EVENT_STEAL) audio.kick(0.25);
  }
  const [a, b] = world.score;
  status.textContent = `Ember Foxes ${a}, Azure Waves ${b}. ${world.phase === PHASE_OVER ? 'Full time.' : ''}`;
}

function runShot(name) {
  const scene = stageShot(name, createRandom(seed));
  const world = scene.world;
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, 12.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const world = createWorld(createRandom(seed));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const act = input.read();
    audio.unlock();
    // A mouse click passes in field coordinates, not canvas pixels: convert it
    // before the world step consumes the input.
    if (act.click) {
      const logical = renderer.toLogical(act.click.x, act.click.y);
      act.click.x = logical.x;
      act.click.y = logical.y;
    }

    if (screen === SCREEN_TITLE) {
      if (act.confirm) {
        startMatch(world);
        handleEvents(world);
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_PLAY) {
      if (act.pause) {
        screen = SCREEN_PAUSED;
      } else {
        accumulator += elapsed;
        while (accumulator >= STEP) {
          stepWorld(world, act, STEP);
          handleEvents(world);
          accumulator -= STEP;
          if (world.phase === PHASE_OVER) {
            screen = SCREEN_OVER;
            if (world.score[0] > best) {
              best = world.score[0];
              saveBest(best);
            }
            break;
          }
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      if (act.pause) screen = SCREEN_PLAY;
      else if (act.restart) {
        startMatch(world);
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_OVER) {
      if (act.restart || act.confirm) {
        startMatch(world);
        screen = SCREEN_PLAY;
      }
    }

    renderer.draw(world, screen, best, now / 1000);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
