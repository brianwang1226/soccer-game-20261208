// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle: x 70..1210, y 90..630. Goals sit on the left and right lines. */
export const PITCH = { x: 70, y: 90, w: 1140, h: 540 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

/** Half the height of a goal mouth, in pixels. */
export const GOAL_HALF = 72;
/** How deep the drawn net is, in pixels. */
export const GOAL_DEPTH = 30;
/** A shot must stay under this height (z) to count as a goal. */
export const CROSSBAR_Z = 46;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of play. */
export const MATCH_SECONDS = 120;
/** Seconds the goal celebration lasts before the next kick-off. */
export const GOAL_PAUSE = 3;

export const PLAYER_R = 14;
export const BALL_R = 8;

/** Movement speeds, pixels per second. */
export const SPEED = {
  walk: 235,
  sprint: 335,
  dribble: 238,
  ai: 225,
  keeper: 250,
};

/** Stamina: sprint drains, rest refills. Below 25 the player is gassed and slower. */
export const STAMINA = { max: 100, drain: 26, regen: 13, gassedBelow: 25, gassedSpeed: 0.72 };

/** Ball physics. */
export const BALL = {
  friction: 0.55, // exponential damping per second on a free ball
  rollFriction: 1.4,
  passSpeed: 560,
  shootSpeed: 760,
  maxSpeed: 900,
  controlRadius: 26, // how close a player must be to trap a slow ball
  trapSpeed: 260, // a ball slower than this can be trapped
  shotRise: 210, // upward velocity of a shot, so it visibly rises
};

/** A tackle only lands when the defender is this close, and then not again for a while. */
export const TACKLE = { radius: 22, cooldown: 0.9, stealChance: 0.45 };

/** The two teams. Home attacks to the right, away to the left. */
export const TEAMS = [
  {
    name: 'Ember Foxes',
    short: 'FOX',
    kit: '#e5484d',
    trim: '#ffd166',
    attack: 1,
  },
  {
    name: 'Azure Waves',
    short: 'WAV',
    kit: '#2f6fed',
    trim: '#7dd3fc',
    attack: -1,
  },
];

/** Formation spots, as fractions of the pitch from a team's own goal line (0) to the
 *  opponent's (1), and across the pitch (0 top, 1 bottom). Index 0 is the keeper. */
export const FORMATION = [
  { along: 0.05, across: 0.5, role: 'GK' },
  { along: 0.28, across: 0.24, role: 'DF' },
  { along: 0.28, across: 0.76, role: 'DF' },
  { along: 0.55, across: 0.5, role: 'MF' },
  { along: 0.78, across: 0.5, role: 'FW' },
];

/** Shirt numbers, keeper first. */
export const NUMBERS = [1, 4, 5, 8, 9];

export const BEST_KEY = 'neon-street-strikers-best';
