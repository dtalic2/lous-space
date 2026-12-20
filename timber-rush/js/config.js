// Every number that shapes the race lives here.
// World units are metres: +z points toward the camera (south), -z toward the river.

export const CFG = {
  // ---- wood field (the big wooden board) ----
  tile: 1.3,            // spacing between wood tiles
  tileSize: 1.16,       // visible size of one tile
  tileHeight: 0.16,
  cols: 18,
  rows: 14,
  fieldZ0: 4.2,         // north edge of the field (closest to the river)
  regrowDelay: 4.6,     // seconds a tile stays gone before it starts to grow back
  regrowTime: 1.0,      // seconds the grow-back animation takes
  pickRadius: 0.85,

  // ---- land ----
  shoreZ: 0,            // the cliff edge on the start side
  bankMinX: -22,
  bankMaxX: 22,
  bankMaxZ: 33,
  startZ: 27,

  // ---- bridges ----
  lanes: [-4.2, 4.2],   // x of the player's lane, then the AI's lane
  laneHalf: 1.05,       // how far from the lane centre a runner may walk
  plankDepth: 0.75,
  planks: 64,           // planks needed to reach the far bank
  bridgeWidth: 2.5,

  // ---- runners ----
  carry: 24,            // most planks one runner can carry
  baseSpeed: 6.2,       // m/s with no bonus and nothing carried
  boostPerCorrect: 0.1, // +10% top speed for every right answer
  loadPenalty: 0.006,   // -0.6% for every plank carried
  accel: 26,
  radius: 0.45,

  // ---- maths ----
  questions: 3,
  quizTime: 20,

  // ---- AI difficulty ----
  // think: seconds per question, acc: chance of a right answer,
  // legs: speed factor, noise: how sloppy its tile choice is,
  // greed: share of its carry it fills before heading out, pause: chance to dither
  levels: {
    easy:   { label: 'Easy',   tables: [2, 5],  think: [4.5, 7.5], acc: 0.7,  legs: 0.86, noise: 4.0, greed: [0.5, 0.75], pause: 0.18 },
    medium: { label: 'Medium', tables: [2, 10], think: [3.0, 5.5], acc: 0.85, legs: 0.95, noise: 1.6, greed: [0.75, 0.95], pause: 0.08 },
    hard:   { label: 'Hard',   tables: [3, 12], think: [2.0, 3.8], acc: 0.95, legs: 1.0,  noise: 0.0, greed: [1, 1],       pause: 0.0 },
  },
};

export const bridgeEndZ = () => CFG.shoreZ - CFG.planks * CFG.plankDepth;

// helpers
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
