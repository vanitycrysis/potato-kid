// Habits of the tier 4 kids, D-099 (Lantern is with tier 3; Bee, Sleepy and Umbrella are in
// habits.mjs). See habits.mjs for how habits are written.
import { cast, onPart } from './placement.mjs';
import { flutter, fly, hop, mark, MID, part, shake, span, stretch, HAND, HEAD, TORSO } from './habit-kit.mjs';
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

  /** A long sniff dislodges one leaf from the rightmost flower. */
  bouquet: bake(2.8, (t, i) => {
    const flowers = part('bouquet', 'front_flowers');
    const inhale = frame => {
      const sniff = keys([[0, 0], [7, 1], [19, 1], [27, 0]])(frame);
      return {
        rot: 2 * sniff, pivotY: MID, ...stretch(1 + 0.035 * sniff),
        face: frame > 8 && frame < 20 ? 'asleep' : 'inherit',
        parts: {
          [flowers]: { about: [209, 159], y: -4 * sniff, rot: 2 * sniff },
          [part('bouquet', 'front_wrap')]: { rot: -1.5 * sniff },
        },
      };
    };
    const pose = inhale(i);
    pose.marks = [cast('leaf', onPart(inhale(15), flowers, 228, 94), i - 15, 16, 32, 91,
      { size: 0.56, arc: 14, spin: 215 })];
    return pose;
  }),

  /** Bonsai Kid: stands perfectly still, then the little tree shivers and drops one leaf. */
  bonsai: bake(2.8, (t) => ({
    ...stretch(keys([[0, 1], [0.9, 1], [1.05, 0.98, 'out'], [1.3, 1.01], [1.6, 1]])(t)),
    parts: {
      [part('bonsai', 'front_tree')]: { rot: shake(t, 0.9, 0.7, 4, 5) },
      [part('bonsai', 'front_tray')]: { rot: shake(t, 0.9, 0.7, 4, -1) },
    },
    marks: [fly('leaf', HEAD, t, 1.2, 1.3, -60, -26, -42, 80, { s0: 0.5, s1: 0, rot: -260 })],
    face: t > 2.3 && t < 2.5 ? 'blink' : 'inherit',
  })),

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

  /** Three nibbles at the bite in the drawing, each shedding a dark crumb. */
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

  /** Pretzel Kid: the pretzel gives itself an extra twist one way, then the other, and springs back. */
  pretzel: bake(2.4, (t) => {
    const twist = keys([[0, 0], [0.5, 22, 'inOut'], [1.0, -22, 'inOut'], [1.3, 6, 'out'], [1.6, 0, 'inOut']])(t);
    return {
      rot: twist * 0.12,
      pivotY: MID,
      parts: {
        [part('pretzel', 'front_pretzel')]: { rot: twist, sx: 1 - Math.abs(twist) * 0.006, about: 'centre' },
        [part('pretzel', 'front_ribbon')]: { rot: -twist * 0.3 },
      },
    };
  }),

  /** Stir twice, draw the bowl up through the rim and ease it back in. */
  soup: bake(2.8, (t, i) => {
    const stir = span(i, 3, 16);
    const turn = stir < 0 ? 0 : sin(stir * 2);
    const dip = stir < 0 ? 0 : 1 - sin(stir * 2 + 0.25);
    const scoop = keys([[18, 0], [23, 1, 'out'], [26, 1], [31, 0]])(i);
    return {
      rot: -1.5 * turn, pivotY: MID, ...stretch(1 + 0.035 * scoop),
      parts: {
        [part('soup', 'front_ladle')]: {
          about: [220, 157], x: -15 - 2 * turn, y: -4 + 2 * dip - 21 * scoop, rot: 8 + 9 * turn + 6 * scoop,
        },
        [part('soup', 'front_pot')]: { rot: -2 * turn, y: 3 * scoop },
      },
    };
  }),

  /** A sharp shake lifts the snow off its bank. Flakes spiral down inside the glass. */
  snowglobe: bake(2.8, (t, i) => {
    const glass = part('snowglobe', 'back_globe');
    const shake = keys([[0, 0], [4, -1], [7, 1], [10, -0.8], [13, 0.45], [17, 0]])(i);
    const pose = {
      rot: 3 * shake, pivotY: MID,
      parts: { [glass]: { about: [190, 84], rot: 7 * shake, y: -2 * Math.abs(shake) } },
    };
    pose.marks = [5, 10].map((start, n) => {
      const k = span(i, start, 21);
      const x = 193 + 10 * sin(k + n / 2);
      const y = 57 - 18 * Math.sin(Math.PI * k);
      return k >= 0 && mark('snow', ...onPart(pose, glass, x, y),
        { s: 0.36, rot: 140 * k, a: Math.min(1, 6 * k, 6 * (1 - k)) });
    });
    return pose;
  }),

  /** Turn the whole carving in the light. A glint runs along the top bevel. */
  ice_sculptor: bake(2.6, (t, i) => {
    const ice = part('ice_sculptor', 'front_ice');
    const angle = keys([[0, 0], [7, -5], [16, 6], [21, 6], [28, 0]])(i);
    const pose = {
      rot: -angle / 2, pivotY: MID,
      parts: { [ice]: { about: [204, 157], rot: angle, sx: 1 - Math.abs(angle) * 0.035 } },
    };
    const k = span(i, 11, 10);
    pose.marks = [k >= 0 && mark('spark', ...onPart(pose, ice, 211 + 22 * k, 100 + 5 * k),
      { s: 0.72 * Math.sin(k * Math.PI), rot: 60 * k, a: Math.min(1, k * 4, (1 - k) * 4) })];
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

  /** Steamboat Kid: rocks as if on a swell while the funnel sends up three puffs. */
  steamboat: bake(2.8, (t) => {
    const swell = 4 * sin(t / 1.4) * keys([[0, 0], [0.4, 1, 'out'], [2.2, 1], [2.8, 0, 'inOut']])(t);
    const puff = (t0) => {
      const k = span(t, t0, 0.25);
      return k < 0 ? 0 : Math.sin(k * Math.PI);
    };
    const chuff = puff(0.5) + puff(1.1) + puff(1.7);
    return {
      rot: swell,
      pivotY: MID,
      y: -1.5 * Math.abs(swell) * 0.4,
      parts: {
        [part('steamboat', 'front_funnel')]: { sy: 1 - 0.1 * chuff, sx: 1 + 0.06 * chuff },
        [part('steamboat', 'front_hull')]: { rot: -swell * 0.25 },
      },
      marks: [0.55, 1.15, 1.75].map((t0, i) => fly('dust', HEAD, t, t0, 0.8, 2 + i * 2, -42, -18, -30, { s0: 0.4, s1: 0.5 })),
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

  /** Two strokes of the tile fan the flame, with the foot fixed to the hearth. */
  kiln: bake(2.6, (t, i) => {
    const arch = part('kiln', 'front_arch');
    const fan = keys([[0, 0], [5, -1], [8, 1], [14, -1], [17, 1], [25, 0]])(i);
    const s = keys([[4, 0], [9, 0.43], [14, 0.24], [18, 0.45], [22, 0.34], [28, 0]])(i);
    const pose = {
      ...stretch(1 - 0.02 * fan),
      parts: { [part('kiln', 'front_tile')]: { about: [209, 170], x: -3, y: -13, rot: fan * 20 } },
    };
    const [, x, y] = onPart(pose, arch, 128, 64);
    pose.marks = [s > 0 && mark('flame', HEAD, x, y - 22 * s, { s })];
    return pose;
  }),

  /** Aurora Kid: the curtain of light ripples across the sky behind it, and the pendant swings. */
  aurora: bake(3, (t) => {
    const on = keys([[0, 0], [0.5, 1, 'inOut'], [2.3, 1], [3, 0, 'inOut']])(t);
    return {
      rot: 1.5 * on * sin(t / 1.5),
      pivotY: MID,
      parts: {
        [part('aurora', 'back_curtain')]: { sx: 1 + 0.07 * on * sin(t / 0.9), sy: 1 + 0.05 * on * sin(t / 0.9 + 0.25), rot: 3 * on * sin(t / 1.5) },
        [part('aurora', 'front_pendant')]: { rot: 12 * on * sin(t / 0.75) },
      },
      marks: [
        fly('spark', HEAD, t, 0.7, 0.7, -60, -28, 20, -6, { s0: 0.3, s1: 0.4, behind: true }),
        fly('spark', HEAD, t, 1.3, 0.7, 40, -36, 22, -4, { s0: 0.3, s1: 0.4, behind: true }),
      ],
    };
  }),
};
