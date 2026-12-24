// Habits of the tier 4 kids, D-099 (Lantern is with tier 3; Bee, Sleepy and Umbrella are in
// habits.mjs). See habits.mjs for how habits are written.
import { cast, onPart } from './placement.mjs';
import { flutter, fly, mark, MID, part, span, stretch, HEAD } from './habit-kit.mjs';
import { bake, keys, sin } from './lib.mjs';

export const tier4 = {
  /** The cloth flips up in a breeze, then flaps once on the way down. */
  picnic: bake(2.25, (t, i) => {
    const flap = keys([[0, 0], [4, -0.07], [9, 1, 'out'], [12, 0.77], [15, 0.92], [20, 0, 'in'], [22, 0.17], [26, 0]])(i);
    return {
      faceX: -4 * flap, faceY: 3 * flap,
      parts: {
        [part('picnic', 'front_cloth')]: { about: [119, 173], sy: 1 - 0.65 * flap, sx: 1 + 0.07 * flap },
      },
    };
  }),

  /** The seedling by the glass stretches into a patch of sun. */
  greenhouse: bake(2.5, (t, i) => {
    const growth = keys([[0, 0], [5, -0.17], [13, 1, 'out'], [17, 0.9], [21, 1], [29, 0]])(i);
    return {
      faceX: -4 * growth,
      parts: { [part('greenhouse', 'front_plant')]: { about: [59, 201], sy: 1 + 0.36 * growth, rot: 1 * growth } },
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

  /** The toadstool pushes up through the moss. The leaves bob beside it. */
  terrarium: bake(2.5, (t, i) => {
    const pop = keys([[0, 1], [6, 0.48], [11, 1.12, 'out'], [16, 0.91], [22, 1]])(i);
    const lean = keys([[0, 0], [7, 5], [13, -4], [19, 2], [27, 0]])(i);
    return {
      faceX: -3 * (1 - pop), faceY: 3 * (1 - pop),
      parts: {
        [part('terrarium', 'front_mushroom')]: { about: [62, 213], sy: pop },
        [part('terrarium', 'front_leaves')]: { about: [192, 204], rot: lean, sy: 0.55 + 0.45 * pop },
      },
    };
  }),

  /** The lid rattles, then two drops fall from the lip. */
  teapot: bake(2.75, (t, i) => {
    const spout = part('teapot', 'front_spout');
    const tip = frame => {
      const boil = frame > 3 && frame < 14 ? flutter(frame / 12) : 0;
      return {
        rot: keys([[0, 0], [14, 0], [20, -9], [26, -9], [32, 0]])(frame),
        pivotY: MID,
        parts: { [part('teapot', 'front_lid')]: { y: -3 * Math.max(0, boil), rot: 4 * boil } },
      };
    };
    const pose = tip(i);
    pose.marks = [20, 23].map(start => cast('drop', onPart(tip(start), spout, 29, 126), i - start, 9,
      -16, 55, { size: 0.51, grow: -0.16, arc: 6 }));
    return pose;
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

  /** The loose snow flies up inside the glass, then drifts down behind the kid. */
  snowglobe: bake(3, (t, i) => {
    const tilt = keys([[0, 0], [4, -2], [7, 3], [10, -2], [13, 1], [17, 0]])(i);
    const lift = keys([[4, 0], [11, 1, 'out'], [32, 0]])(i);
    return {
      rot: tilt, pivotY: MID, face: i > 5 && i < 10 ? 'blink' : 'inherit',
      parts: {
        [part('snowglobe', 'back_snow')]: {
          about: [128, 120], sx: 1 + 0.24 * lift, x: 7 * lift * sin((i - 7) / 13), y: -68 * lift, rot: 3 * lift * sin(i / 18),
        },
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

  /** Scan one shore, then the other, rolling the ring as the gaze leads. */
  lifeguard: bake(2.5, (t, i) => {
    const scan = keys([[0, 0], [6, -1], [10, -1], [18, 1], [22, 1], [27, 0]]);
    return {
      faceX: 5 * scan(i),
      parts: {
        [part('lifeguard', 'front_buoy')]: { about: [128, 124], rot: 13 * scan(i - 2) },
        [part('lifeguard', 'back_canvas')]: { about: [128, 124], rot: 11 * scan(i - 2) },
        [part('lifeguard', 'front_straps')]: { about: [128, 124], rot: 11 * scan(i - 2) },
        [part('lifeguard', 'front_bands')]: { about: [128, 124], rot: 11 * scan(i - 2) },
      },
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
