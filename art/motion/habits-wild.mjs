// Habits of the wild kids, D-099: the twenty specials and the rares (Star is in habits.mjs).
// Wild habits can move the whole rig or select a drawing from the kid's own frames.
import { cast, project } from './placement.mjs';
import { fly, mark, MID, span, TORSO } from './habit-kit.mjs';
import { bake, clamp01, keys, sin, steps } from './lib.mjs';

export const wildHabits = {
  // === Specials ==================================================================================

  /** A little curtsy sets the heart tag swinging on its thread. */
  gift: bake(2.5, (t, i) => {
    const tip = keys([[0, 0], [5, -2], [9, 3], [13, 0, 'in'], [16, -1], [19, 0]])(i);
    return {
      rot: tip, pivotY: MID, y: -1.5 * Math.abs(tip),
      body: steps([[0, 'stand'], [5, 'swing'], [7, 'stand'], [9, 'return'], [11, 'stand'],
        [12, 'swing'], [13, 'sweep'], [14, 'flip'], [17, 'sweep'], [18, 'swing'],
        [19, 'stand'], [20, 'return'], [22, 'stand'], [24, 'swing'], [26, 'stand']])(i),
    };
  }),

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

  /** Lift off the table and slide the left tab home. Light catches the snow caps in turn. */
  puzzle: bake(2.5, (t, i) => {
    const pose = {
      x: keys([[1, 0], [8, 2], [11, 2], [14, -5, 'in'], [18, 0, 'out']])(i),
      y: keys([[1, 0], [8, -12, 'out'], [11, -12], [14, 0, 'in'], [16, -2], [18, 0]])(i),
      rot: keys([[1, 0], [8, -2.5], [14, 0, 'in']])(i), pivotY: MID,
      face: i === 14 || i === 15 ? 'blink' : 'inherit',
    };
    pose.marks = [88, 167].map((x, n) => {
      const k = span(i, 14 + 4 * n, 8);
      return k >= 0 && mark('spark', ...project(pose, x, n ? 143 : 146), { s: 0.74 * sin(k / 2), rot: 90 * k });
    });
    return pose;
  }),

  /** Dip behind the bath rim, then kick a trail of bubbles out of the foam. */
  rubber_duck: bake(2.75, (t, i) => {
    const body = steps([[0, 'stand'], [4, 'dip'], [7, 'soak'], [11, 'dip'], [12, 'stand'],
      [13, 'kick'], [16, 'stand'], [18, 'dip'], [21, 'stand']])(i);
    return {
      body, faceY: ({ stand: 0, dip: 8, soak: 15, kick: -6 })[body] / 0.94,
      face: i >= 7 && i <= 12 ? 'asleep' : 'inherit',
      marks: [13, 16, 19].map((start, n) => cast('bubble', [undefined, 217 + 3 * n, n ? 131 : 120],
        i - start, 17 - 3 * n, n === 1 ? 36 : 17, -110 + 21 * n, { size: 0.43, grow: 0.68 - 0.17 * n })),
    };
  }),

  /** The brass swings under the handle. The clapper and loose velvet tail lag each reversal. */
  handbell: bake(2.75, (t, i) => {
    const ring = frame => {
      const rot = keys([[1, 0], [5, -3], [9, 8.5], [15, -7], [20, 3], [25, -1], [30, 0]])(frame);
      return { rot, pivotY: MID, y: -0.9 * Math.abs(rot) };
    };
    const body = steps([[0, 'stand'], [4, 'swing_left'], [6, 'stand'], [7, 'swing_right'],
      [8, 'strike_right'], [10, 'swing_right'], [12, 'stand'], [13, 'swing_left'], [14, 'strike_left'],
      [16, 'swing_left'], [18, 'stand'], [19, 'swing_right'], [21, 'stand']])(i);
    return {
      ...ring(i), body,
        marks: [8, 14].map((start, n) => cast('note', project(ring(start), n ? 9 : 253, 160),
          i - start, 14, n ? -13 : 12, -94, { size: 0.86, grow: 0.24, arc: 9, angle: n ? -16 : 16 })),
    };
  }),

  /** The fish remembers how to swim for a moment. The shale stays in its brass clips. */
  fossil: bake(2.75, (t, i) => ({
    body: steps([[0, 'stand'], [4, 'drift'], [7, 'stand'], [8, 'curl'], [11, 'stand'],
      [12, 'flick'], [14, 'drift'], [15, 'stand'], [16, 'curl'], [18, 'stand'],
      [19, 'drift'], [22, 'stand']])(i),
    face: i >= 7 && i <= 18 ? 'asleep' : 'inherit',
    marks: [9, 15].map((start, n) => cast('bubble', [undefined, 15, 75], i - start,
      15, n ? 15 : -7, n ? -59 : -70, { size: n ? 0.66 : 0.8, grow: 0.16 })),
  })),

  /** A minute in five quick ticks. The travelling kink in the chain reaches its last link. */
  pocket_watch: bake(2.5, (t, i) => {
    const tick = frame => ({
      rot: keys([[1, 0], [5, -3], [9, 4], [14, 2], [18, -3.5], [22, 1], [27, 0]])(frame),
      pivotY: 96,
      y: keys([[1, 0], [5, 1], [10, -6], [13, -6], [18, 0], [22, -1], [27, 0]])(frame),
    });
    return {
      ...tick(i),
      body: steps([[0, 'stand'], [6, 'tick_1'], [9, 'tick_2'], [12, 'tick_3'], [15, 'tick_4'], [18, 'stand']])(i),
      marks: [cast('spark', project(tick(12), 16, 69), i - 12, 10, -14, -39,
        { size: 0.52, grow: 0.48, spin: 90 })],
    };
  }),

  /** Tuck the two bookmarks in for the night, one after the other, without undoing the clasp. */
  storybook: bake(3, (t, i) => {
    const body = steps([[0, 'stand'], [5, 'tug'], [6, 'slip'], [7, 'tuck'], [12, 'sleep'],
      [23, 'tuck'], [28, 'slip'], [29, 'tug'], [30, 'stand']])(i);
    const nod = keys([[0, 0], [4, -1], [13, 3], [22, 3], [28, -1], [34, 0]])(i);
    // The longer bookmark touches down until the cover takes its weight.
    const tip = { stand: 209, tug: 207, slip: 203, tuck: 198, sleep: 192 }[body];
    const pose = { rot: nod, pivotY: MID };
    const ground = Math.max(project(pose, 111, tip)[2] + 2.5,
      project(pose, 50, 198)[2] + 3.75, project(pose, 215, 197)[2] + 3.75);
    return {
      body, ...pose, y: 211.5 - ground,
      face: steps([[0, 'inherit'], [6, 'blink'], [9, 'asleep'], [26, 'blink'], [28, 'inherit']])(i),
      marks: [fly('z', undefined, t, 1, 1.25, 143, 19, 38, -42, { s0: 0.47, s1: 0.44, rot: 15, behind: true })],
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

  /** Rock on a ripple. The dew rolls to the low edge, then back into the flower's shade. */
  lily_pad: bake(2.75, (t, i) => {
    const tilt = keys([[0, 0], [4, 2], [11, -6], [14, -6], [21, 4], [27, -1.5], [32, 0]])(i);
    return {
      rot: tilt, pivotY: 76,
      y: keys([[0, 0], [4, 1], [10, -6], [15, -2], [21, -5], [26, 0], [29, -1], [32, 0]])(i),
      body: steps([[0, 'stand'], [7, 'rolling'], [10, 'rim'], [16, 'rolling'],
        [18, 'stand'], [20, 'return'], [24, 'stand']])(i),
      face: i === 13 || i === 14 ? 'blink' : 'inherit',
      marks: [4, 15].map(start => {
        const k = span(i, start, 16);
        return k >= 0 && mark('ring', undefined, 128, 212, { s: 1.25 + 2.6 * k, a: 0.68 * (1 - k), behind: true });
      }),
    };
  }),

  /** Pop straight up. The butter lifts, then squishes down as two crumbs bounce off the crust. */
  toast: bake(2.5, (t, i) => {
    const squeeze = keys([[0, 0], [6, 1, 'in'], [8, 0, 'out'], [14, 0], [16, 0.8], [20, -0.16], [25, 0]])(i);
    return {
      sx: 1 + 0.045 * squeeze, sy: 1 - 0.115 * squeeze,
      y: keys([[0, 0], [7, 0], [11, -20, 'out'], [15, 0, 'in']])(i),
      body: steps([[0, 'stand'], [4, 'tuck'], [8, 'pop'], [15, 'land'], [18, 'tuck'], [21, 'stand']])(i),
      face: i === 6 || i === 7 || i === 16 ? 'blink' : 'inherit',
      marks: [
        fly('steam', undefined, i, 8, 14, 79, -23, -15, -53, { s0: 0.7, s1: 0.36, behind: true }),
        fly('steam', undefined, i, 13, 14, 174, -12, 12, -58, { s0: 0.7, s1: 0.4, behind: true }),
        cast('crumb', [undefined, 46, 204], i - 15, 9, -44, 21, { size: 0.63, arc: 16, spin: -130 }),
        cast('crumb', [undefined, 211, 204], i - 15, 10, 45, 21, { size: 0.71, arc: 21, spin: 155 }),
      ],
    };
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

  /** Wind in the pennant, drawbridge up, then a quick drop onto the road. */
  toy_castle: bake(2.75, (t, i) => {
    const tower = frame => ({
      body: steps([[0, 'stand'], [5, 'bridge_1'], [7, 'bridge_2'], [9, 'bridge_3'], [12, 'bridge_4'],
        [18, 'bridge_3'], [19, 'bridge_2'], [20, 'bridge_1'], [21, 'stand']])(frame),
      rot: keys([[1, 0], [5, -1.3], [11, 1.2], [15, 0], [20, -0.6], [22, 0.6], [26, 0]])(frame),
      pivotY: MID,
      y: keys([[3, 0], [7, 3], [18, 3], [21, 0], [23, -2], [27, 0]])(frame),
      face: frame === 21 || frame === 22 ? 'blink' : 'inherit',
    });
    const pose = tower(i);
    pose.marks = [0, 1].map(n => cast('dust', project(tower(21), n ? 184 : 72, 208),
      i - 21, 9, n ? 40 : -40, -9, { size: 0.36, grow: 0.5, arc: 5 }));
    return pose;
  }),

  /** Close the shutters, turn the right leaf over the left, then tip onto the spine.
   * The paper itself takes the perspective. The rig and the face stay at full scale. */
  paper_town: bake(3.5, (t, i) => {
    const body = steps([[0, 'stand'], [3, 'fold_1'], [5, 'fold_2'], [6, 'fold_3'],
      [8, 'fold_4'], [9, 'fold_5'], [10, 'fold_6'], [11, 'turn_1'], [12, 'turn_2'],
      [13, 'turn_3'], [14, 'packet'], [21, 'fall_1'], [22, 'fall_3'], [23, 'bounce'],
      [24, 'flutter'], [25, 'flat'], [29, 'fall_2'], [30, 'packet'], [33, 'turn_3'],
      [34, 'turn_1'], [35, 'fold_6'], [36, 'fold_5'], [37, 'fold_4'],
      [38, 'fold_3'], [39, 'fold_2'], [40, 'open'], [41, 'stand']])(i);
    if (body !== 'packet') return { body, rot: keys([[0, 0], [2, -1], [4, 0]])(i) };

    // Keep the lower corner grounded as the booklet slips left and tips right.
    // The long edge touches down from (48,209) to (232,209).
    const rot = keys([[14, 0], [15, -4], [16, 9], [17, 27], [18, 54], [19, 90],
      [20, 85], [30, 85], [31, 37], [32, 0]])(i);
    const heel = rot < 0 ? 63 : 129;
    const [, x, y] = project({ rot }, heel, 209);
    const slide = keys([[14, 0], [15, 0], [16, 7], [17, 32], [18, 65], [19, 81],
      [30, 81], [31, 39], [32, 5]])(i);
    return { body, rot, x: heel - slide - x, y: 209 - y };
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

  /** Cream and berry lead a wobble that dies away at the fluted skirt. The glass never moves. */
  jelly: bake(2.25, (t, i) => {
    const lean = steps([[0, 0], [3, 1], [5, 0], [6, -1], [7, -2], [9, -1], [10, 0],
      [11, 1], [12, 2], [13, 1], [14, 0], [15, -1], [17, 0], [18, 1], [20, 0],
      [21, -1], [22, 0]])(i);
    return {
      body: ['lean_left', 'sway_left', 'stand', 'sway_right', 'lean_right'][lean + 2],
      faceX: lean * 4, faceY: Math.abs(lean) === 2 ? 2 : 0,
      face: i === 7 || i === 8 ? 'blink' : 'inherit',
    };
  }),

  /** Bunch up, flop down on the tufting. The tassels splay, swing under and come to rest. */
  cushion: bake(2.5, (t, i) => {
    const body = steps([[0, 'stand'], [3, 'tuck'], [5, 'inhale'], [8, 'stand'], [9, 'sink'],
      [10, 'flop'], [15, 'sink'], [17, 'tuck'], [19, 'stand'], [20, 'sink'],
      [22, 'tuck'], [24, 'stand']])(i);
    return {
      body, faceY: { inhale: -5, sink: 6, flop: 13, tuck: 2, stand: 0 }[body],
      y: keys([[3, 0], [7, -8, 'out'], [10, 0, 'in']])(i),
      face: steps([[0, 'inherit'], [8, 'blink'], [10, 'asleep'], [22, 'blink'], [24, 'inherit']])(i),
    };
  }),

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

  /** Wind around the shaft until the socket clicks. The loose ribbon whips back after release. */
  wind_up_key: bake(2.5, (t, i) => {
    const body = steps([[0, 'stand'], [4, 'flick'], [6, 'stand'], [8, 'wind_1'], [11, 'wind_2'],
      [14, 'wind_3'], [18, 'wind_2'], [19, 'wind_1'], [20, 'stand'], [21, 'flick'],
      [23, 'stand'], [24, 'wind_1'], [25, 'stand']])(i);
    const rot = keys([[0, 0], [4, -2], [8, 1], [14, 3], [17, 3], [21, -2],
      [24, 1], [28, 0]])(i);
    return { body, rot, pivotY: 108, y: -85 * sin(rot / 360) };
  }),
};
