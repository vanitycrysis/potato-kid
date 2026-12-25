// Habits of the wild kids, D-099: the twenty specials and the rares (Star is in habits.mjs).
// A wild kid is one drawing, so its habit is how the whole body moves, and a few marks. Marks
// anchor to points of its lifetime box: HEAD its top middle, TORSO its middle, HAND its right
// side. See habits.mjs for how habits are written.
import { cast, project } from './placement.mjs';
import { flutter, fly, hop, mark, MID, shake, span, stretch, HEAD, TORSO } from './habit-kit.mjs';
import { bake, clamp01, keys, sin, steps } from './lib.mjs';

/** A pulse: 0 to 1 and back over `d` seconds from `t0`. */
const pulse = (t, t0, d) => {
  const k = span(t, t0, d);
  return k < 0 ? 0 : Math.sin(k * Math.PI);
};

export const wildHabits = {
  // === Specials ==================================================================================

  /** Gift Kid: rattles itself to guess what is inside, then jumps at the answer. */
  gift: bake(2.6, (t) => ({
    x: t > 0.3 && t < 1.0 ? 2.5 * flutter(t) : 0,
    rot: t > 0.3 && t < 1.0 ? 3 * flutter(t) : 0,
    pivotY: MID,
    y: hop(t, 1.3, 0.45, 6),
    ...stretch(keys([[0, 1], [1.2, 1], [1.3, 0.93, 'out'], [1.5, 1.03, 'out'], [1.75, 0.95, 'in'], [2.0, 1, 'out']])(t)),
    marks: [fly('spark', HEAD, t, 1.45, 0.6, 0, -24, 0, -18, { s0: 0.4, s1: 0.5 }), fly('tick', HEAD, t, 0.4, 0.3, -70, 20, -14, -4, { s0: 0.7, rot: 20 }), fly('tick', HEAD, t, 0.7, 0.3, 70, 20, 14, -4, { s0: 0.7, rot: -20 })],
  })),

  /** A draft catches the leading fold. Bank, glide, then touch down tail first. */
  origami: bake(2.5, (t, i) => {
    const bank = keys([[0, 0], [4, -0.06], [10, 1], [18, 0.4], [24, 0], [29, 0]])(i);
    return {
      sx: 1 - 0.37 * bank,
      rot: keys([[0, 0], [4, -2], [10, 9], [18, -4], [24, 2], [29, 0]])(i),
      pivotY: 97,
      x: keys([[0, 0], [8, 5], [17, -9], [26, 0]])(i),
      y: keys([[0, 0], [4, 1], [11, -11, 'out'], [17, -9], [24, 1, 'in'], [29, 0]])(i),
    };
  }),

  /** Puzzle Kid: turns this way and that looking for its fit, and snaps square with a click. */
  puzzle: bake(2.4, (t) => ({
    rot: keys([[0, 0], [0.5, -5.5, 'inOut'], [1.1, 5.5, 'inOut'], [1.45, -2, 'inOut'], [1.55, 0, 'in']])(t),
    pivotY: MID,
    ...stretch(keys([[0, 1], [1.5, 1], [1.58, 0.94, 'out'], [1.8, 1.02, 'out'], [2.0, 1]])(t)),
    marks: [fly('tick', HEAD, t, 1.56, 0.25, -44, -4, -16, -10, { s0: 0.8, rot: 30 }), fly('tick', HEAD, t, 1.56, 0.25, 44, -4, 16, -10, { s0: 0.8, rot: -30 })],
  })),

  /** A squeeze blows a single bubble. Rock back as it rises past the bill. */
  rubber_duck: bake(2.75, (t, i) => {
    const duck = frame => {
      const squeeze = keys([[1, 0], [7, 1], [10, -0.3, 'out'], [14, 0.12], [17, 0]])(frame);
      const bob = keys([[7, 0], [12, 1], [19, -0.58], [25, 0.22], [31, 0]])(frame);
      return {
        sx: 1 + 0.045 * squeeze, sy: 1 - 0.18 * squeeze, rot: 5 * bob, pivotY: MID,
        y: -3 * Math.abs(bob), face: frame === 7 || frame === 8 ? 'blink' : 'inherit',
      };
    };
    const pose = duck(i);
    const k = span(i, 7, 20);
    if (k >= 0) {
      const [, x, y] = project(duck(Math.min(i, 10)), 26, 103);
      pose.marks = [mark('bubble', undefined, x - 10 * sin(k), y - 96 * k,
        { s: 0.32 + 0.84 * k, a: Math.min(1, (1 - k) * 5) })];
    }
    return pose;
  }),

  /** Handbell Kid: rings itself, four swings dying away, and two notes ring out. */
  handbell: bake(2.6, (t) => ({
    rot: shake(t, 0.3, 1.5, 4, 6.5),
    pivotY: MID,
    marks: [
      fly('note', HEAD, t, 0.45, 0.9, -40, 10, -24, -34, { s0: 0.6, s1: 0.2, rot: -15 }),
      fly('note', HEAD, t, 0.85, 0.9, 40, 10, 24, -34, { s0: 0.6, s1: 0.2, rot: 15 }),
      fly('tick', TORSO, t, 0.4, 0.25, -80, 30, -16, 0, { s0: 0.7 }),
      fly('tick', TORSO, t, 0.62, 0.25, 80, 30, 16, 0, { s0: 0.7 }),
    ],
  })),

  /** The stone pries one edge up, pauses, then thumps down in a puff of dust. */
  fossil: bake(3, (t, i) => {
    const tilt = keys([[0, 0], [4, -1.5], [15, 7], [20, 7], [23, 0, 'in'], [26, -1.5], [31, 0]])(i);
    const thud = keys([[22, 0], [23, 1], [26, -0.25], [30, 0]])(i);
    const squash = k => ({ sy: 1 - 0.055 * k, sx: 1 + 0.025 * k });
    const pose = {
      rot: tilt, pivotY: 58, y: -0.8 * Math.abs(tilt),
      ...squash(thud),
      face: steps([[0, 'inherit'], [20, 'blink'], [22, 'asleep'], [24, 'blink'], [25, 'inherit']])(i),
    };
    pose.marks = [0, 1].map(n => cast('dust', project(squash(1), 59 + 126 * n, 204),
      i - 23, 10, n ? 49 : -40, -15, { size: 0.32, grow: 0.64, arc: 7 }));
    return pose;
  }),

  /** Pocket Watch Kid: ticks. Six crisp little turns, left and right, one each third of a second. */
  pocket_watch: bake(2.4, (t) => {
    const n = Math.floor(clamp01(span(t, 0.2, 2.0)) * 6);
    const on = t > 0.2 && t < 2.2;
    return {
      rot: on ? (n % 2 ? 3.5 : -3.5) : 0,
      pivotY: MID,
      marks: [0, 1, 2, 3, 4, 5].map((i) => fly('tick', HEAD, t, 0.2 + i / 3, 0.22, (i % 2 ? 1 : -1) * 34, -18, (i % 2 ? 1 : -1) * 12, -10, { s0: 0.6, rot: (i % 2 ? -1 : 1) * 40 })),
    };
  }),

  /** Accordion Kid: draws itself in, lets itself out, and in again; three notes come of it. */
  accordion: bake(2.6, (t) => {
    const bellows = keys([[0, 1], [0.5, 0.82, 'inOut'], [1.0, 1.05, 'inOut'], [1.5, 0.86, 'inOut'], [2.0, 1.02, 'inOut'], [2.4, 1, 'inOut']])(t);
    return {
      sx: bellows,
      sy: 1 + (1 - bellows) * 0.25,
      marks: [
        fly('note', HEAD, t, 0.5, 0.8, -30, -14, -18, -34, { s0: 0.6, s1: 0.2, rot: -12 }),
        fly('note', HEAD, t, 1.0, 0.8, 30, -16, 18, -34, { s0: 0.6, s1: 0.2, rot: 12 }),
        fly('note', HEAD, t, 1.5, 0.8, 0, -22, 0, -36, { s0: 0.6, s1: 0.2 }),
      ],
    };
  }),

  /** Storybook Kid: turns two pages of itself, and a star slips out from between them. */
  storybook: bake(2.8, (t) => {
    const page = pulse(t, 0.3, 0.6) + pulse(t, 1.1, 0.6);
    return {
      sx: 1 - 0.2 * page,
      rot: -2 * page,
      pivotY: MID,
      marks: [fly('star', HEAD, t, 1.5, 0.9, 10, -14, 22, -44, { s0: 0.35, s1: 0.4, rot: 120, arc: 8 })],
    };
  }),

  /** Sleep on the string for a spin, then wind back up in one pull. */
  yo_yo: bake(2.5, (t, i) => {
    const wind = keys([[0, 0], [6, 1], [14, 0.88], [19, 0.55], [23, 0], [26, 0.08], [29, 0]])(i);
    const pose = {
      sx: 1 - 0.19 * wind,
      sy: keys([[1, 1], [6, 0.93], [13, 1], [18, 0.96], [23, 0.91, 'in'], [27, 1, 'out']])(i),
      y: keys([[12, 0], [18, -21, 'out'], [23, 0, 'in']])(i),
      rot: keys([[1, 0], [6, -6], [13, 2], [18, -10], [23, 1.5], [28, 0]])(i),
      pivotY: MID,
      face: i === 6 || i === 7 ? 'blink' : 'inherit',
    };
    // Two sweeps trace the exposed side of the spinning rim.
    pose.marks = [4, 12].flatMap(start => [0, 1].map(lag => {
      const k = span(i, start + lag, 7);
      if (k < 0) return null;
      const a = 0.58 + 0.34 * k;
      return mark('tick', ...project(pose, 103 + 96 * sin(a), 134 - 93 * sin(a + 0.25)),
        { rot: a * 360 + pose.rot, s: lag ? 0.52 : 0.87, a: sin(k / 2) });
    }));
    return pose;
  }),

  /** A slowing top. Integrate a linearly falling speed so the phase never reverses. */
  acorn: bake(2.8, (t, i) => {
    const k = clamp01((i - 2) / 29);
    const phase = 5 * k - 2 * k * k;
    const tip = (2 + 7 * k) * sin(phase);
    return { rot: tip, pivotY: 10, sx: 1 - 0.024 * Math.abs(tip) };
  }),

  /** Postcard Kid: a breeze catches it; it flutters, slides a step, and is set straight again. */
  postcard: bake(2.6, (t) => {
    const gust = keys([[0, 0], [0.3, 0, 'out'], [0.6, 1, 'out'], [1.5, 1], [2.0, 0, 'inOut']])(t);
    return {
      rot: gust * (5 + 3 * sin(t * 4)),
      pivotY: 30,
      x: 4 * gust,
      sx: 1 - 0.06 * gust * (0.5 + 0.5 * sin(t * 4)),
      marks: [fly('tick', TORSO, t, 0.4, 0.4, -110, -30, 60, 0, { s0: 1, behind: true }), fly('tick', TORSO, t, 0.9, 0.4, -112, 10, 62, 0, { s0: 0.85, behind: true })],
    };
  }),

  /** Lean into the crank, then listen as the last note slowly floats off. */
  music_box: bake(3, (t, i) => {
    const play = frame => {
      const lean = keys([[0, 0], [6, 3], [10, -3.5], [14, 2], [20, -2.5], [28, 0.8], [34, 0]])(frame);
      return { rot: lean, pivotY: MID, y: -1.2 * Math.abs(lean) };
    };
    const pose = play(i);
    pose.face = i >= 19 && i <= 26 ? 'asleep' : 'inherit';
    pose.marks = [10, 19].map((start, n) => {
      const k = span(i, start, n ? 15 : 10);
      if (k <= 0) return null;
      const [, x, y] = project(play(start), 144, 78);
      return mark('note', undefined, x + (n ? 98 : 80) * (2 * k - k * k), y - 74 * k,
        { s: 0.38 + 0.48 * k, rot: 18 * k, a: Math.min(1, k * 3, (1 - k) * 4) });
    });
    return pose;
  }),

  /** A row of stars draws itself across the slate. One quick shake wipes it clean. */
  magic_slate: bake(2.5, (t, i) => {
    const wipe = keys([[0, 0], [14, 0], [17, -3], [19, 5], [21, -4], [23, 2], [26, 0]])(i);
    const pose = {
      x: wipe, y: -Math.abs(wipe), rot: wipe * 0.65, pivotY: MID,
      face: i === 19 || i === 20 ? 'blink' : 'inherit',
    };
    pose.marks = [0, 1, 2].map(n => {
      const start = 2 + n * 4;
      const s = keys([[start, 0], [start + 3, 0.75, 'back'], [16 + n, 0.75], [19 + n, 0]])(i);
      return s > 0.3 && mark('star', ...project(pose, 85 + n * 43, 87), { s, rot: 14 * (n - 1) });
    });
    return pose;
  }),

  /** One marble waits in the tray while the other rolls and hops into the cup. */
  marble_run: bake(3, (t, i) => {
    const lean = keys([[0, 0], [4, -1.5], [11, 3], [20, -3], [28, 2], [34, 0]])(i);
    const catchBall = keys([[30, 0], [32, 1, 'in'], [34, -0.35, 'out'], [35, 0]])(i);
    const pose = {
      rot: lean, pivotY: MID, y: -Math.abs(lean),
      sy: 1 - 0.05 * catchBall, face: i === 32 ? 'blink' : 'inherit',
    };
    // Centres along the chute, then a short arc off the upturned end.
    const route = [
      [80, 61], [87, 62], [96, 63], [108, 65], [122, 67], [138, 69], [157, 71],
      [178, 74], [196, 80], [208, 93], [212, 109], [207, 125], [196, 137],
      [178, 146], [158, 149], [137, 152], [115, 154], [92, 157], [68, 161],
      [46, 167], [35, 180], [43, 193], [61, 198], [85, 199], [111, 199],
      [133, 197], [151, 190], [165, 182], [177, 179], [186, 182], [190, 191],
      [190, 196], [190, 201],
    ];
    const point = route[i - 3];
    if (point) {
      const size = Math.min(1, (i - 2) / 3, (35 - i) / 3);
      // Let the highlight reverse direction with each switchback.
      const roll = (point[0] - route[0][0]) * 180 / (15 * Math.PI);
      pose.marks = [mark('marble', ...project(pose, ...point), { s: size, rot: roll + lean })];
    }
    return pose;
  }),

  /** Three chuffs slow to a station stop. The last puff hangs over the cab. */
  toy_train: bake(3, (t, i) => {
    const beats = [5, 11, 20];
    const engine = frame => {
      const chug = Math.max(0, ...beats.map(start => 1 - Math.abs(frame - start) / 2));
      return {
        x: keys([[0, 0], [4, -5], [19, 5], [23, 1], [27, 0]])(frame),
        sy: 1 - 0.055 * chug,
      };
    };
    const pose = engine(i);
    pose.marks = beats.map((start, n) => cast('dust', project(engine(start), 178, 29),
      i - start, 11 + n * 2, -88, -44, { size: 0.45, grow: 0.65, arc: 17 }));
    return pose;
  }),

  /** Lift the booth for a hello, bow from the footboard and wait for applause. */
  puppet_theatre: bake(3, (t, i) => {
    const bow = keys([[0, 0], [6, -0.22], [14, 1], [20, 1], [26, -0.18], [30, 0]])(i);
    const pose = {
      sy: 1 - 0.14 * bow, sx: 1 + 0.022 * bow, rot: 1.4 * bow, pivotY: 15,
      face: i >= 12 && i <= 21 ? 'asleep' : 'inherit',
    };
    pose.marks = [25, 28].map((start, n) => {
      const k = span(i, start, 7);
      return k >= 0 && mark('spark', ...project(pose, n ? 228 + 12 * k : 28 - 12 * k, 136 - 48 * k),
        { s: 0.7 + k * 0.25, a: 1 - k * k, rot: k * 70 });
    });
    return pose;
  }),

  /** Toy Castle Kid: draws itself up tall, as if on guard, holds it, and stands easy. */
  toy_castle: bake(2.8, (t) => {
    const up = keys([[0, 0], [0.3, -0.5, 'out'], [0.6, 1, 'out'], [1.8, 1], [2.3, 0, 'inOut']])(t);
    return {
      ...stretch(1 + 0.045 * up),
      face: up > 0.9 ? 'open' : 'inherit',
      marks: [fly('tick', HEAD, t, 0.65, 0.3, -30, -18, -12, -14, { s0: 0.7, rot: 60 }), fly('tick', HEAD, t, 0.65, 0.3, 30, -18, 12, -14, { s0: 0.7, rot: -60 })],
    };
  }),

  /** Accordion folds open in a gust and spring shut, losing a folded sheet. */
  paper_town: bake(2.6, (t, i) => {
    const fold = frame => ({
      sx: keys([[1, 1], [7, 0.81], [12, 1.05, 'out'], [18, 0.85], [24, 1.02], [29, 1]])(frame),
      sy: keys([[1, 1], [7, 1.04], [12, 0.91], [18, 1.04], [25, 1]])(frame),
    });
    const pose = fold(i);
    pose.marks = [
      cast('steam', [undefined, -15, 53], i - 3, 7, 53, -24, { angle: 72, size: 0.95 }),
      cast('paper', project(fold(12), 162, 52), i - 12, 16, 91, -37, { size: 0.66, grow: 0.12, arc: 29, spin: 275 }),
    ];
    return pose;
  }),

  /** The pebbles knock against the lid twice. Each knock lets a glint escape at one end of the seam. */
  treasure_chest: bake(2.5, (t, i) => {
    const knock = keys([[0, 0], [5, -0.35], [7, 0.8, 'out'], [10, -0.2], [13, 0],
      [16, -0.5], [18, 1, 'out'], [21, -0.35], [26, 0]])(i);
    const pose = {
      sy: 1 + 0.055 * knock, sx: 1 - 0.036 * knock, y: 1.5 * knock,
      face: i === 8 || i === 19 ? 'blink' : 'inherit',
    };
    pose.marks = [7, 18].map((start, n) => {
      const k = span(i, start, 8);
      const dx = (n ? 1 : -1) * (107 + 20 * k);
      return k >= 0 && mark('spark', ...project(pose, 128 + dx, 139 - 24 * k),
        { s: (n ? 0.81 : 0.68) * (1 - 0.5 * k), a: 1 - k * k, rot: 55 * k });
    });
    return pose;
  }),

  // === Rares =====================================================================================

  /** The cloud lofts a glint over the arch and cushions its landing. */
  rainbow: bake(3, (t, i) => {
    const k = span(i, 5, 22);
    const squash = keys([[0, 0], [5, 1], [13, -0.55], [22, 0], [27, 1], [31, -0.2], [35, 0]])(i);
    const pose = { sy: 1 - 0.07 * squash, sx: 1 + 0.04 * squash };
    if (k >= 0) {
      const x = 128 - 75 * Math.cos(Math.PI * k);
      const y = 139 - 94 * sin(k / 2);
      pose.marks = [mark('spark', ...project(pose, x, y),
        { s: 0.5 + 0.55 * sin(k / 2), rot: k * 180, a: Math.min(1, k * 8, (1 - k) * 8) })];
    }
    return pose;
  }),

  /** The nose rises first. The tail catches up as the airship floats past. */
  blimp: bake(3, (t, i) => ({
    rot: keys([[0, 0], [7, 7], [17, -1.5], [26, -5], [32, 1], [35, 0]])(i),
    pivotY: 104,
    x: keys([[0, 0], [6, 3], [21, -5], [35, 0]])(i),
    y: keys([[0, 0], [4, -1], [14, -11], [19, -9], [32, 0]])(i),
  })),

  /** A pull on the loose end draws the spool left. It winds tight and snaps upright. */
  spool: bake(3, (t, i) => {
    const pull = keys([[0, 0], [4, -0.12], [15, 1, 'out'], [20, 1], [24, -0.24, 'out'], [28, 0.1], [32, 0]])(i);
    const taut = Math.max(0, pull);
    return {
      x: -13 * pull, rot: -6.5 * pull, pivotY: 28, y: -5.2 * taut,
      sx: 1 - 0.18 * taut, sy: 1 - 0.055 * taut + 0.02 * taut * sin(t * 3),
      face: i === 23 ? 'blink' : 'inherit',
    };
  }),

  /** Close over the pin, flick open and send a leaf tumbling off the last fold. */
  paper_fan: bake(2.5, (t, i) => {
    const sweep = frame => ({
      sx: keys([[1, 1], [9, 0.55], [12, 1, 'out'], [16, 0.9], [22, 1]])(frame),
      rot: keys([[0, 0], [9, -8], [12, 3], [16, -2.5], [24, 0]])(frame),
      pivotY: 28,
    });
    const pose = sweep(i);
    pose.marks = [cast('leaf', project(sweep(12), 207, 66), i - 12, 16, 33, -31,
      { size: 0.85, grow: -0.32, arc: 32, spin: 300 })];
    return pose;
  }),

  /** Jelly Kid: wobbles. A poke from nowhere sets it going and it takes its time to stop. */
  jelly: bake(2.8, (t) => {
    const wob = shake(t, 0.3, 2.0, 6, 1);
    return { sx: 1 + 0.085 * wob, sy: 1 - 0.085 * wob, rot: 2.5 * shake(t, 0.3, 2.0, 3, 1), pivotY: 20 };
  }),

  /** Cushion Kid: flops flat with a sigh, then plumps itself up fuller than before. */
  cushion: bake(2.8, (t) => ({
    ...stretch(keys([[0, 1], [0.5, 0.9, 'in'], [1.2, 0.91], [1.5, 1.05, 'out'], [1.9, 0.98, 'inOut'], [2.3, 1, 'inOut']])(t)),
    face: t > 0.6 && t < 1.2 ? 'asleep' : 'inherit',
    marks: [fly('dust', TORSO, t, 0.5, 0.6, -80, 50, -26, -6, { s0: 0.4, s1: 0.4 }), fly('dust', TORSO, t, 0.5, 0.6, 80, 50, 26, -6, { s0: 0.4, s1: 0.4 })],
  })),

  /** Tip onto one corner of the hinge as the tide comes in. A ripple trails the return. */
  seashell: bake(3, (t, i) => {
    const tide = keys([[0, 0], [4, -0.2], [12, 1], [22, -0.66], [30, 0.13], [35, 0]])(i);
    const lift = Math.max(0, keys([[3, 0], [13, 1], [25, 0]])(i));
    const pose = { rot: 6 * tide, pivotY: 41, y: -7 * lift, x: -4 * tide };
    pose.marks = [6, 20].map(start => {
      const k = span(i, start, 15);
      return k >= 0 && mark('ring', undefined, 128, 208, { s: 1.4 + 1.7 * k, a: 0.56 * (1 - k), behind: true });
    });
    return pose;
  }),

  /** Flying Saucer Kid: lifts into a hover, tilting about its rim, lights flickering underneath. */
  flying_saucer: bake(3, (t) => {
    const up = keys([[0, 0], [0.5, 1, 'out'], [2.2, 1], [2.9, 0, 'inOut']])(t);
    return {
      y: -8 * up,
      rot: 5 * up * sin(t / 0.9),
      pivotY: MID,
      marks: [0, 1, 2, 3, 4, 5].map((i) => fly('tick', TORSO, t, 0.6 + i * 0.27, 0.22, (i % 3 - 1) * 26, 66, 0, 12, { s0: 0.7, rot: 90 })),
    };
  }),

  /** The moon skims the lower rim in front, then rises clear of the far horizon. */
  ring_planet: bake(3.2, (t, i) => {
    const k = span(i, 3, 32);
    const pose = { rot: keys([[0, 0], [9, -8], [24, 8], [35, 0]])(i), pivotY: MID };
    const y = sin(k);
    const x = 128 + 126 * sin(k + 0.25);
    pose.marks = [k >= 0 && mark('star', ...project(pose, x, 125 + (y < 0 ? 96 : 76) * y), {
      behind: y < 0, s: 0.68 + 0.1 * y, rot: 270 * k, a: Math.min(1, k * 10, (1 - k) * 10),
    })];
    return pose;
  }),

  /** Three ratchet clicks wind the key. Hold the tension, then spring back. */
  wind_up_key: bake(2.75, (t, i) => {
    const teeth = [6, 11, 16];
    const turn = frame => {
      const angle = keys([[1, 0], [5, -1.5], [6, 3], [10, 2], [11, 6], [15, 5], [16, 9],
        [20, 9], [23, -4, 'out'], [26, 2], [29, -0.7], [32, 0]])(frame);
      return { rot: angle, pivotY: 109, y: angle * 0.58 };
    };
    const pose = turn(i);
    pose.marks = teeth.map((start, n) => {
      const side = n === 1 ? 1 : -1;
      return cast('tick', project(turn(start), 140, side < 0 ? 52 : 183), i - start, 4, 31, side * 17,
        { angle: side * 32, size: 0.38, grow: 0.7 });
    });
    return pose;
  }),
};
