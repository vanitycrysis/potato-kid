// Habits of the tier 4 kids, D-099 (Lantern is with tier 3; Bee, Sleepy and Umbrella are in
// habits.mjs). See habits.mjs for how habits are written.
import { cast, onPart } from './placement.mjs';
import { flutter, fly, hop, mark, MID, part, shake, span, stretch, HEAD, TORSO } from './habit-kit.mjs';
import { bake, keys, sin } from './lib.mjs';

export const tier4 = {
  /** Picnic Kid: swings the basket back and forth and does two small skips on the spot. */
  picnic: bake(2.4, (t) => {
    const swing = 13 * sin(t / 1.2) * keys([[0, 0], [0.3, 1, 'out'], [1.9, 1], [2.4, 0, 'inOut']])(t);
    const land = keys([[0, 1], [0.5, 1], [0.6, 0.96, 'out'], [0.75, 1.03, 'out'], [1.1, 1], [1.2, 0.96, 'out'], [1.35, 1.03, 'out'], [1.7, 1, 'inOut']])(t);
    return {
      y: hop(t, 0.62, 0.4, 7) + hop(t, 1.22, 0.4, 7),
      ...stretch(land),
      parts: {
        [part('picnic', 'front_basket')]: { rot: swing },
        [part('picnic', 'front_hat')]: { y: (hop(t, 0.62, 0.4, 7) + hop(t, 1.22, 0.4, 7)) * -0.3, rot: swing * 0.2 },
        [part('picnic', 'front_bib')]: { rot: -swing * 0.1 },
      },
    };
  }),

  /** Greenhouse Kid: lifts the roof like a lid to let the air in, and a leaf escapes. */
  greenhouse: bake(2.6, (t) => {
    const lift = keys([[0, 0], [0.4, -3, 'out'], [0.8, 16, 'out'], [1.6, 14], [2.1, 0, 'in'], [2.25, -2, 'out'], [2.5, 0]])(t);
    return {
      ...stretch(keys([[0, 1], [0.4, 0.97, 'out'], [0.8, 1.02, 'out'], [2.1, 1.01], [2.2, 0.97, 'in'], [2.5, 1, 'out']])(t)),
      parts: {
        [part('greenhouse', 'front_roof')]: { rot: -lift * 0.8, y: -lift * 0.35 },
        [part('greenhouse', 'front_tray')]: { y: keys([[0, 0], [2.1, 0], [2.2, 1.5], [2.5, 0]])(t) },
      },
      marks: [fly('leaf', HEAD, t, 0.9, 1.1, 10, -30, 38, -30, { s0: 0.5, s1: 0.2, rot: -160, arc: 14 })],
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

  /** Bubbles lift from the mushroom cap into the dome of the jar. */
  terrarium: bake(2.6, (t, i) => {
    const jar = part('terrarium', 'front_jar');
    const rock = keys([[0, 0], [5, -8], [13, 7], [23, -4], [29, 0]])(i);
    const pose = {
      rot: rock / 4, pivotY: MID,
      parts: { [jar]: { about: [84, 79], rot: rock } },
    };
    pose.marks = [5, 15].map((start, n) => {
      const k = span(i, start, 12);
      return k >= 0 && mark('bubble', ...onPart(pose, jar, 85 + (n ? -1 : 1) * 5 * sin(k / 2), 48 - 18 * k),
        { s: 0.29 + 0.13 * k, a: Math.min(1, 4 * k, 5 * (1 - k)) });
    });
    return pose;
  }),

  /** Teapot Kid: comes to the boil; the lid rattles, steam jets, and it tips itself to pour. */
  teapot: bake(2.8, (t) => {
    const boil = t > 0.3 && t < 1.2 ? flutter(t) : 0;
    const pour = keys([[0, 0], [1.2, 0], [1.6, -9, 'inOut'], [2.1, -9], [2.5, 0, 'inOut']])(t);
    return {
      rot: pour,
      pivotY: MID,
      ...stretch(keys([[0, 1], [0.3, 1.02, 'inOut'], [1.2, 1.03], [1.6, 1, 'inOut']])(t)),
      parts: {
        [part('teapot', 'front_lid')]: { y: -2.5 * Math.max(0, boil), rot: 3 * boil },
        [part('teapot', 'front_spout')]: { rot: pour * 0.3 },
        [part('teapot', 'back_handle')]: { rot: pour * 0.2 },
      },
      marks: [
        fly('steam', HEAD, t, 0.4, 0.7, -8, -30, -8, -36, { s0: 0.5, s1: 0.5 }),
        fly('steam', HEAD, t, 0.8, 0.7, 8, -30, 8, -36, { s0: 0.5, s1: 0.5 }),
        fly('drop', TORSO, t, 1.7, 0.45, -112, -2, -6, 40, { s0: 0.4, s1: 0.1 }),
        fly('drop', TORSO, t, 1.95, 0.45, -114, 0, -6, 38, { s0: 0.4, s1: 0.1 }),
      ],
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
        parts: { [cookie]: { rot: -6 * nib, y: 2.5 * nib }, [part('cookie', 'front_pocket')]: { y: nib } },
      };
    };
    const pose = bite(i);
    pose.marks = beats.map((start, n) => cast('crumb', onPart(bite(start), cookie, 154, 47), i - start, 9,
      42 + n * 8, 43, { size: n === 1 ? 0.53 : 0.46, arc: 14, spin: 125 }));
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

  /** A quick shake. The snow circles slowly back to its bank. */
  snowglobe: bake(3, (t, i) => {
    const glass = part('snowglobe', 'front_glass');
    const tilt = keys([[0, 0], [4, -2], [7, 3], [10, -2], [13, 1], [17, 0]])(i);
    const pose = { rot: tilt, pivotY: MID, face: i > 5 && i < 10 ? 'blink' : 'inherit' };
    pose.marks = [-1, 1].map((side, n) => {
      const k = span(i, 4 + 4 * n, 26);
      if (k < 0) return null;
      const angle = Math.PI * (0.71 - 1.42 * k);
      return mark('flurry', ...onPart(pose, glass, 128 + side * 87 * Math.sin(angle), 108 - 58 * Math.cos(angle)),
        { s: 0.58 + 0.09 * sin(2 * k), rot: 110 * side * k, a: Math.min(1, k * 10, (1 - k) * 7) });
    });
    return pose;
  }),

  /** Draw back, shave the ice behind the wing and check the new edge. */
  ice_sculptor: bake(2.25, (t, i) => {
    const chisel = part('ice_sculptor', 'front_chisel');
    const ice = part('ice_sculptor', 'front_ice');
    const cut = keys([[0, 0], [7, 1], [9, 1], [11, -0.5, 'in'], [14, 0.3], [23, 0]])(i);
    const pose = {
      face: i === 11 ? 'blink' : 'inherit',
      parts: { [chisel]: { rot: 14 * cut, y: -5 * cut } },
    };
    const k = span(i, 12, 11);
    pose.marks = [k >= 0 && mark('spark', ...onPart(pose, ice, 153 - 74 * k, 199 - 3 * k),
      { s: 0.72 * sin(k / 2), rot: 90 * k })];
    return pose;
  }),

  /** Weather Vane Kid: the wind changes: the arrow swings round to point the other way, and back, the compass quivering after it. */
  weather_vane: bake(2.6, (t) => {
    // Seen from the front, a vane turning on its post narrows to nothing and opens out the other way.
    const face = keys([[0, 1], [0.3, 1.06, 'out'], [0.9, -1, 'inOut'], [1.3, -1], [1.9, 1, 'inOut'], [2.1, 1.05, 'out'], [2.3, 1, 'inOut']])(t);
    return {
      rot: keys([[0, 0], [0.5, 2, 'inOut'], [1.2, -2, 'inOut'], [1.8, 0, 'inOut']])(t),
      pivotY: MID,
      parts: {
        [part('weather_vane', 'front_arrow')]: { sx: Math.abs(face) < 0.08 ? 0.08 * Math.sign(face || 1) : face, about: 'centre' },
        [part('weather_vane', 'front_compass')]: { rot: shake(t, 1.0, 1.0, 5, 14), about: 'centre' },
      },
      marks: [fly('tick', HEAD, t, 0.4, 0.4, -86, -30, 50, 0, { s0: 1, behind: true }), fly('tick', HEAD, t, 0.7, 0.4, -90, -8, 52, 0, { s0: 0.85, behind: true })],
    };
  }),

  /** Balloon Kid: the balloon tugs upward and the kid goes up on its toes after it, basket swaying. */
  balloon: bake(2.8, (t) => {
    const lift = keys([[0, 0], [0.5, 1, 'out'], [1.9, 1], [2.5, 0, 'inOut']])(t);
    const sway = lift * sin(t / 1.4);
    return {
      y: -3 * lift + 1 * sway,
      ...stretch(1 + 0.02 * lift),
      rot: 2 * sway,
      pivotY: MID,
      parts: {
        [part('balloon', 'back_balloon')]: { y: -1 * lift, rot: 5 * sway },
        [part('balloon', 'front_basket')]: { rot: -5 * sway },
      },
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

  /** Lifeguard Kid: on lookout. It leans to scan one way, then the other, the float held ready. */
  lifeguard: bake(3, (t) => {
    const side = keys([[0, 0], [0.5, -1, 'inOut'], [1.2, -1], [1.8, 1, 'inOut'], [2.4, 1], [2.9, 0, 'inOut']])(t);
    return {
      rot: 3 * side,
      pivotY: MID,
      faceX: 5 * side,
      ...stretch(1 + 0.02 * Math.abs(side)),
      parts: {
        [part('lifeguard', 'front_float')]: { rot: -8 * Math.abs(side), y: -4 * Math.abs(side) },
        [part('lifeguard', 'front_buoy')]: { rot: -3 * side },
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

  /** The rays brighten from west to east, folding back into the ribbon at rest. */
  aurora: bake(2.5, (t, i) => {
    const sweep = keys([[0, 0], [6, -1], [16, 1], [24, -0.2], [29, 0]])(i);
    const glow = keys([[0, 1], [5, 0.25], [12, 1.03], [20, 0.48], [29, 1]])(i);
    return {
      faceX: 5 * sweep, faceY: -3 * Math.abs(sweep),
      parts: {
        [part('aurora', 'front_curtain')]: { about: [169, 53], x: 6 * sweep, sx: 0.72 + glow * 0.28, sy: glow, rot: 5 * sweep },
      },
    };
  }),
};
