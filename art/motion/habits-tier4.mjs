// Habits of the tier 4 kids, D-099 (Lantern is with tier 3; Bee, Sleepy and Umbrella are in
// habits.mjs). See habits.mjs for how habits are written.
import { cast, onPart } from './placement.mjs';
import { fly, mark, MID, part, span, stretch, HEAD } from './habit-kit.mjs';
import { bake, keys, sin } from './lib.mjs';

export const tier4 = {
  /** Test the weight of the packed basket with a single swing from the wrist. */
  picnic: bake(2.5, (t, i) => {
    const swing = keys([[0, 0], [5, -3], [11, 13], [17, -4], [22, 3], [26, -1], [29, 0]])(i);
    const look = keys([[0, 0], [6, 1], [20, 1], [28, 0]])(i);
    return {
      faceX: 3 * look, faceY: 3 * look,
      parts: { [part('picnic', 'front_willow')]: { about: [196, 161], rot: swing } },
    };
  }),

  /** A glint crosses the roof. Each seedling turns towards it in turn. */
  greenhouse: bake(2.5, (t, i) => {
    const panes = part('greenhouse', 'front_panes');
    const track = keys([[0, 0], [5, -1], [9, -1], [19, 1], [22, 1], [29, 0]]);
    const turn = keys([[0, 0], [6, -12], [14, 7], [18, 2], [21, 4], [26, 0]]);
    const plant = (x, angle) => ({ about: [x, 66], rot: angle, sy: 1 - 0.013 * Math.abs(angle) });
    const light = span(i, 4, 18);
    return {
      faceX: 4 * track(i), faceY: -3 * Math.abs(track(i)),
      parts: {
        [part('greenhouse', 'front_west')]: plant(98, turn(i)),
        [part('greenhouse', 'front_east')]: plant(156, turn(i - 3)),
      },
      marks: [light >= 0 && mark('spark', ...onPart({}, panes, 88 + 80 * light, 32 - 7 * sin(light / 2)),
        { s: 0.76 * sin(light / 2), rot: 95 * light, a: Math.min(1, light * 5, (1 - light) * 5) })],
    };
  }),

  /** A courtly bow, flowers first. One petal tumbles free as the posy tips. */
  bouquet: bake(2.75, (t, i) => {
    const bow = frame => {
      const dip = keys([[0, 0], [4, -0.11], [11, 1], [17, 1], [26, -0.05], [32, 0]])(frame);
      const tip = keys([[0, 0], [6, 1], [13, -9], [18, -8], [26, 3], [32, 0]])(frame);
      return {
        sy: 1 - 0.15 * dip, rot: -3 * dip, pivotY: MID,
        face: frame >= 10 && frame < 20 ? 'asleep' : 'inherit',
        parts: { [part('bouquet', 'front_flowers')]: { rot: tip, y: -5 * dip } },
      };
    };
    const pose = bow(i);
    const from = onPart(bow(12), part('bouquet', 'front_flowers'), 44, 57);
    pose.marks = [cast('petal', from, i - 12, 18, -30, 105, { size: 0.9, arc: 25, spin: -245 })];
    return pose;
  }),

  /** A little shudder dislodges just one leaf. The kid watches it go. */
  bonsai: bake(2.5, (t, i) => {
    const tree = part('bonsai', 'front_tree');
    const sway = keys([[0, 0], [6, 4], [9, -5], [12, 3], [15, -2], [20, 0]])(i);
    const pose = {
      faceX: keys([[8, 0], [15, -5], [24, -5], [29, 0]])(i),
      parts: { [tree]: { about: [126, 72], rot: sway } },
    };
    const k = span(i, 9, 19);
    pose.marks = [k >= 0 && mark('leaf', HEAD, -92 - 13 * sin(k / 3) - 6 * sin(k), -10 + 104 * k,
      { behind: true, s: 0.62, rot: 240 * k, a: Math.min(1, 4 * (1 - k)) })];
    return pose;
  }),

  /** A bead of dew collects under the cork and falls onto the springy leaves. */
  terrarium: bake(2.5, (t, i) => {
    const jar = part('terrarium', 'front_jar');
    const dew = keys([[0, 0], [9, 0.32], [13, 0.32], [15, 0]])(i);
    const fall = keys([[0, 37], [9, 42], [14, 57, 'in']])(i);
    const dip = keys([[0, 0], [13, 0], [16, 1, 'out'], [20, -0.25], [24, 0.13], [29, 0]])(i);
    return {
      faceY: 3 * dip - 9 * dew, face: i === 15 || i === 16 ? 'blink' : 'inherit',
      parts: {
        [part('terrarium', 'front_plant')]: { about: [128, 68], sx: 1 + 0.12 * dip, sy: 1 - 0.33 * dip },
      },
      marks: [dew > 0 && mark('drop', ...onPart({}, jar, 128, fall), { s: dew })],
    };
  }),

  /** Balance the pot on its belly, tip out a measured pour, then ease it upright. */
  teapot: bake(2.5, (t, i) => {
    const pot = part('teapot', 'front_pot');
    const tilt = keys([[0, 0], [5, 4], [12, -32, 'out'], [18, -32], [24, 3], [29, 0]]);
    const pour = frame => {
      const rot = tilt(frame);
      return { parts: { [pot]: { about: [128, 71], rot, x: rot * 0.48, y: rot * 0.14 } } };
    };
    const watch = keys([[0, 0], [10, 1], [21, 1], [28, 0]])(i);
    return {
      ...pour(i), faceX: -6 * watch, faceY: -3 * watch * sin(i / 30),
      marks: [12, 17].map((start, n) => cast('drop', onPart(pour(start), pot, 73, 34),
        i - start, 10, -30, 54, { size: n === 1 ? 0.33 : 0.46, arc: 14, angle: 55, spin: -58 })),
    };
  }),

  /** Three nibbles at the bite in the drawing, each shedding a biscuit crumb. */
  cookie: bake(2.4, (t, i) => {
    const cookie = part('cookie', 'front_cookie');
    const beats = [6, 11, 16];
    const bite = frame => {
      const nib = Math.max(0, ...beats.map(start => 1 - Math.abs(frame - start) / 2));
      return {
        ...stretch(1 - 0.03 * nib), face: nib > 0.4 ? 'blink' : 'inherit',
        parts: { [cookie]: { rot: -6 * nib, y: 2.5 * nib } },
      };
    };
    const pose = bite(i);
    pose.marks = beats.map((start, n) => cast('crumb', onPart(bite(start), cookie, 154, 36), i - start, 9,
      52 + n * 7, 49, { size: n === 1 ? 0.53 : 0.46, arc: 14, spin: 125 }));
    return pose;
  }),

  /** Wind the dough up tight, then let the whole knot spring wide. */
  pretzel: bake(2.25, (t, i) => {
    const coil = keys([[0, 0], [8, 1], [10, 1], [14, -0.55, 'out'], [18, 0.23], [22, -0.08], [26, 0]])(i);
    return {
      ...stretch(1 - 0.055 * coil),
      rot: -3 * coil, pivotY: MID,
      face: i === 10 || i === 11 ? 'blink' : 'inherit',
      parts: {
        [part('pretzel', 'front_pretzel')]: { sx: 1 - 0.23 * coil, sy: 1 + 0.08 * coil, rot: 10 * coil },
      },
    };
  }),

  /** Swirl the ladle in the broth, then bring a spoonful up to the rim. */
  soup: bake(2.5, (t, i) => {
    const stir = span(i, 2, 14);
    const turn = stir < 0 ? 0 : sin(stir);
    const dip = stir < 0 ? 0 : 1 - sin(stir + 0.25);
    const lift = keys([[16, 0], [21, 1, 'out'], [24, 1], [29, 0]])(i);
    return {
      ...stretch(1 + 0.026 * lift),
      parts: {
        [part('soup', 'front_ladle')]: {
          about: [167, 158], x: -7 * turn + 3 * lift, y: 2.5 * dip - 4 * lift, rot: 6 * turn + 2 * lift,
        },
      },
    };
  }),

  /** A brisk shake sends three flakes up the glass. Each takes its own way down. */
  snowglobe: bake(2.5, (t, i) => {
    const tilt = keys([[0, 0], [4, -2], [7, 4], [10, -3], [13, 1], [17, 0]])(i);
    const drift = (start, end, dx, dy) => {
      const lift = keys([[start, 0], [start + 5, 1, 'out'], [end, 0]])(i);
      return { x: lift * (dx + 3 * sin((i - start) / 10)), y: -dy * lift };
    };
    return {
      rot: tilt, pivotY: MID, face: i >= 6 && i <= 8 ? 'blink' : 'inherit',
      parts: {
        [part('snowglobe', 'front_left')]: drift(4, 25, 11, 13),
        [part('snowglobe', 'front_top')]: drift(6, 22, -7, 2),
        [part('snowglobe', 'front_right')]: drift(7, 29, -4, 13),
      },
    };
  }),

  /** Draw back, score the ice, then check the new edge. */
  ice_sculptor: bake(2.25, (t, i) => {
    const chisel = part('ice_sculptor', 'front_chisel');
    const ice = part('ice_sculptor', 'front_ice');
    const cut = keys([[0, 0], [7, 1], [9, 1], [11, -0.5, 'in'], [14, 0.3], [23, 0]])(i);
    const pose = {
      face: i === 11 ? 'blink' : 'inherit',
      parts: { [chisel]: { rot: 10 * cut, y: -5 * cut } },
    };
    const k = span(i, 12, 11);
    pose.marks = [k >= 0 && mark('spark', ...onPart(pose, ice, 126 - 50 * k, 207 - 2 * k),
      { s: 0.54 * sin(k / 2), rot: 90 * k })];
    return pose;
  }),

  /** The rooster swings west, holds into the wind, then hunts for east. */
  weather_vane: bake(2.5, (t, i) => {
    const turn = keys([[0, 1], [4, 1.04], [7, 0.5, 'in'], [8, -0.5, 'linear'], [11, -1, 'out'], [16, -1], [19, -0.5, 'in'], [20, 0.5, 'linear'], [23, 1, 'out'], [26, 0.9], [29, 1]])(i);
    return {
      faceX: 4 * (turn - 1) / 2,
      parts: { [part('weather_vane', 'front_arrow')]: { about: [128, 70], sx: turn } },
    };
  }),

  /** A gust tips the balloon sideways. Its pull lifts both feet. */
  balloon: bake(2.5, (t, i) => {
    const tug = keys([[0, 0], [5, -0.2], [11, 1], [15, 0.8], [23, -0.13], [29, 0]])(i);
    const rise = keys([[0, 0], [7, 0], [14, 1, 'out'], [23, 0, 'in'], [25, 0.11], [29, 0]])(i);
    return {
      y: -6 * rise, faceY: -2 * tug, faceX: 2 * tug,
      parts: { [part('balloon', 'front_balloon')]: { about: [217, 101], rot: -4 * tug, y: -6 * tug } },
    };
  }),

  /** A hesitant paddle stroke catches, then two chuffs carry the boat forward. */
  steamboat: bake(2.5, (t, i) => {
    const funnel = part('steamboat', 'front_funnel');
    const sail = (frame) => ({
      x: keys([[0, 0], [5, -3], [18, 3], [29, 0]])(frame),
      rot: keys([[0, 0], [5, 1], [10, -2], [16, 1], [21, -1.5], [29, 0]])(frame),
      pivotY: MID,
      parts: {
        [part('steamboat', 'front_wheel')]: {
          about: [83, 197], rot: keys([[0, 0], [4, -12], [10, 44, 'in'], [21, 181, 'linear'], [29, 240, 'out']])(frame),
        },
      },
    });
    return {
      ...sail(i),
      marks: [6, 15].map(start => cast('dust', onPart(sail(start), funnel, 38, 48), i - start, 12,
        -12, -36, { size: 0.44, grow: 0.59 })),
    };
  }),

  /** Check both ends of the beach. The eyes lead each shift of weight. */
  lifeguard: bake(2.5, (t, i) => {
    const scan = keys([[0, 0], [4, -1], [9, -1], [15, 1], [21, 1], [26, 0]]);
    const lean = scan(i - 3);
    return {
      face: i === 11 || i === 12 ? 'blink' : 'inherit',
      faceX: 7 * scan(i), faceY: -3 * Math.abs(scan(i)),
      pivotY: MID, rot: 4 * lean, x: 6 * lean,
    };
  }),

  /** Stoke the kiln. Two tongues of fire lick up around the pot and subside. */
  kiln: bake(2.5, (t, i) => {
    const heat = keys([[0, 0], [5, -0.5], [10, 1], [15, 0.48], [19, 0.82], [29, 0]])(i);
    return {
      ...stretch(1 + 0.026 * heat),
      marks: [
        fly('spark', HEAD, t, 0.66, 0.74, -75, -20, -16, -38, { s0: 0.4, s1: 0.24, rot: 64 }),
        fly('spark', HEAD, t, 1.33, 0.68, 75, -20, 9, -33, { s0: 0.33, s1: 0.22, rot: -50 }),
      ],
      parts: {
        [part('kiln', 'front_fire')]: { about: [128, 86], sy: 1 + 0.45 * heat },
      },
    };
  }),

  /** One swell of light runs from west to east. */
  aurora: bake(2.5, (t, i) => {
    const sweep = keys([[0, 0], [6, -1], [18, 1], [23, 1], [29, 0]])(i);
    const ripple = (delay, x) => {
      const k = keys([[0, 0], [4, -0.22], [9, 1], [15, -0.17], [19, 0]])(i - delay);
      return { about: [x, 76], sy: 1 - 0.54 * k, rot: 4 * k };
    };
    return {
      faceX: 5 * sweep, faceY: -3 * Math.abs(sweep),
      parts: {
        [part('aurora', 'back_west')]: ripple(0, 63),
        [part('aurora', 'back_centre')]: ripple(5, 132),
        [part('aurora', 'back_east')]: ripple(10, 206),
        [part('aurora', 'back_ribbon')]: { about: [128, 60], rot: -3 * sweep },
      },
    };
  }),
};
