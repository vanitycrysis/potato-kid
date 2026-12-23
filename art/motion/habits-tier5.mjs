// Habits of the tier 5 kids, D-099 (Wizard is in habits.mjs). See habits.mjs for how habits
// are written.
import { cast, onPart } from './placement.mjs';
import { fly, mark, MID, part, shake, span, stretch, HAND, HEAD } from './habit-kit.mjs';
import { bake, clamp01, keys, sin } from './lib.mjs';

export const tier5 = {
  /** Four beats, with the head of each note starting on the drum skin. */
  festival: bake(2.6, (t, i) => {
    const drum = part('festival', 'front_drum');
    const beats = [5, 10, 15, 21];
    const play = frame => {
      const beat = Math.max(0, ...beats.map(start => 1 - Math.abs(frame - start) / 2));
      return {
        ...stretch(1 - 0.045 * beat),
        parts: {
          [drum]: { about: [207, 178], y: -22, sy: 1 - 0.2 * beat, rot: -15 * beat },
          [part('festival', 'front_bunting')]: { rot: 5 * beat },
        },
      };
    };
    const pose = play(i);
    pose.marks = beats.map((start, n) => {
      const [, x, y] = onPart(play(start), drum, 218, 177);
      return cast('note', [HAND, x + 5, y - 9], i - start, 9, n % 2 ? 24 : 38, -58,
        { size: 0.72, grow: 0.2, spin: n % 2 ? 16 : -18 });
    });
    return pose;
  }),

  /** Raise the telescope by the eyepiece. A star appears in its line of sight. */
  observatory: bake(3, (t, i) => {
    const scope = part('observatory', 'front_telescope');
    const up = keys([[0, 0], [9, 1], [24, 1], [32, 0]])(i);
    const found = span(i, 13, 12);
    const pose = {
      rot: -2.5 * up, pivotY: MID, faceY: -2 * up,
      parts: {
        [scope]: { about: [204, 160], rot: -9 * up, x: 2 * up, y: -3 * up },
        [part('observatory', 'front_dome')]: { rot: -5 * up },
      },
    };
    const [, x, y] = onPart(pose, scope, 227, 120);
    pose.marks = [found >= 0 && mark('star', HAND, x + 23, y - 77,
      { s: 0.25 + 0.45 * clamp01(found / 0.25), a: Math.min(1, (1 - found) * 4), rot: 20 * found })];
    return pose;
  }),

  /** Present the tray, then let the two shoots unfurl a leaf apiece. */
  botanical_garden: bake(2.8, (t, i) => {
    const tray = part('botanical_garden', 'front_tray');
    const show = keys([[0, 0], [8, 1, 'out'], [23, 1], [31, 0]])(i);
    const pose = {
      ...stretch(1 + 0.045 * show),
      parts: {
        [tray]: { about: [205, 184], x: 3, y: -24, rot: -14 * show },
        [part('botanical_garden', 'back_trellis')]: { rot: 3 * show * sin(t * 0.7) },
      },
    };
    pose.marks = [9, 13].map((start, n) => {
      const s = keys([[start, 0], [start + 5, 0.49, 'back'], [23, 0.49], [29, 0]])(i);
      const [, x, y] = onPart(pose, tray, n ? 220 : 213, n ? 175 : 174);
      return s > 0 && mark('leaf', HAND, x + (n ? 15 : -8) * s, y - 15 * s, { s, rot: n ? -14 : 92 });
    });
    return pose;
  }),

  /** Moon Garden Kid: the crescent rocks like a cradle and the lamp swings with it, slow and even. */
  moon_garden: bake(3.2, (t) => {
    const on = keys([[0, 0], [0.5, 1, 'inOut'], [2.6, 1], [3.2, 0, 'inOut']])(t);
    const rock = on * sin(t / 1.6);
    return {
      rot: 1.5 * rock,
      pivotY: MID,
      face: t > 1.4 && t < 2.2 ? 'asleep' : 'inherit',
      parts: {
        [part('moon_garden', 'front_crescent')]: { rot: 8 * rock },
        [part('moon_garden', 'front_lamp')]: { rot: -9 * rock },
      },
      marks: [fly('spark', HAND, t, 1.0, 0.7, 26, -18, 4, -10, { s0: 0.3, s1: 0.4 })],
    };
  }),

  /** Squeeze, release and move along the row of piped rosettes. */
  patisserie: bake(2.8, (t, i) => {
    const bag = part('patisserie', 'front_bag');
    const beats = [7, 14, 21];
    const pipe = frame => {
      const press = Math.max(0, ...beats.map(start => 1 - Math.abs(frame - start - 2) / 3));
      const angle = keys([[0, 0], [6, 20], [10, 20], [14, 0], [17, 0], [21, -20], [24, -20], [31, 0]])(frame);
      return {
        ...stretch(1 - 0.025 * press),
        parts: { [bag]: { about: [214, 169], x: -8, y: -12, rot: angle, sx: 1 - 0.18 * press } },
      };
    };
    const pose = pipe(i);
    pose.marks = beats.map(start => {
      const k = span(i, start, 10);
      const [, x, y] = onPart(pipe(Math.min(i, start + 3)), bag, 198, 204);
      return k >= 0 && mark('cream', HAND, x, y + 4 + 12 * Math.min(1, k * 3), {
        s: 0.25 + 0.4 * Math.min(1, 3 * k), a: Math.min(1, 3 * (1 - k)),
      });
    });
    return pose;
  }),

  /** Winter Market Kid: snow gathers on the awning until the kid shakes it off in one go. */
  winter_market: bake(3, (t) => {
    const load = keys([[0, 0], [1.5, 1, 'linear'], [1.7, 1], [1.85, 0, 'out']])(t);
    const off = shake(t, 1.7, 0.6, 4, 1);
    return {
      x: 2 * off,
      ...stretch(1 - 0.03 * load + (t > 1.85 && t < 2.3 ? 0.03 * Math.sin(clamp01((t - 1.85) / 0.45) * Math.PI) : 0)),
      parts: {
        [part('winter_market', 'front_awning')]: { y: 3 * load, rot: 5 * off },
        [part('winter_market', 'front_apron')]: { rot: -2 * off },
      },
      marks: [
        fly('snow', HEAD, t, 0.2, 0.7, -30, -70, 4, 40, { s0: 0.35, rot: 90 }),
        fly('snow', HEAD, t, 0.6, 0.7, 20, -74, -4, 42, { s0: 0.35, rot: -90 }),
        fly('snow', HEAD, t, 1.0, 0.7, -6, -72, 2, 40, { s0: 0.35, rot: 90 }),
        fly('dust', HEAD, t, 1.75, 0.6, -50, -12, -30, 26, { s0: 0.35, s1: 0.3, arc: 10 }),
        fly('dust', HEAD, t, 1.8, 0.6, 52, -12, 30, 26, { s0: 0.35, s1: 0.3, arc: 10 }),
      ],
    };
  }),

  /** Haul the anchor up, pay it out and hold it at the waterline as the ripple spreads. */
  harbor: bake(3, (t, i) => {
    const anchor = part('harbor', 'front_anchor');
    const haul = keys([[0, 0], [9, 1], [13, 1], [17, -0.55, 'in'], [27, -0.55], [34, 0]])(i);
    const pose = {
      ...stretch(1 + 0.045 * haul),
      parts: { [anchor]: { about: [211, 159], x: -1, y: -7 * haul, rot: 3 * Math.max(0, haul), sx: 0.92 - 0.13 * Math.max(0, haul) } },
    };
    const k = span(i, 17, 10);
    pose.marks = [k >= 0 && mark('ring', ...onPart(pose, anchor, 211, 198),
      { s: 0.39 + 1.18 * k, a: 1 - k * k })];
    return pose;
  }),

  /** Offer the ticket, hold it out for inspection, then tuck it back against the belly. */
  sky_fair: bake(2.6, (t, i) => {
    const offer = keys([[0, 0], [5, -0.16], [12, 1, 'out'], [21, 1], [28, 0]])(i);
    const present = Math.max(0, offer);
    return {
      rot: 2 * offer, pivotY: MID,
      parts: {
        [part('sky_fair', 'front_ticket')]: {
          about: [129, 198], x: 63 * offer, y: -15 * offer,
          rot: 13 * offer + shake(t, 1.1, 0.55, 1, 10), sx: 1 + 0.45 * present, sy: 1 + 0.45 * present,
        },
      },
    };
  }),

  /** Flash twice. Each fan is centred on the torch axis at the lens. */
  rescue_station: bake(2.8, (t, i) => {
    const torch = part('rescue_station', 'front_torch');
    const alert = keys([[0, 0], [6, 1], [26, 1], [32, 0]])(i);
    const angle = alert * keys([[11, 34], [19, 19]])(i);
    const pose = {
      y: -5 * alert,
      parts: {
        [torch]: { about: [213, 174], x: -6, y: -16, rot: angle },
        [part('rescue_station', 'back_stretcher')]: { rot: 1.5 * alert },
      },
    };
    const [, x, y] = onPart(pose, torch, 217.5, 168);
    const k = Math.max(span(i, 8, 5), span(i, 20, 5));
    pose.marks = [-1, 0, 1].map(ray => {
      const a = angle + 26 * ray;
      const length = 15 + 24 * k;
      return k >= 0 && mark('tick', HAND, x + length * sin(a / 360), y - length * sin(a / 360 + 0.25),
        { s: ray ? 0.66 : 0.9, rot: a - 90, a: 1 - k * k });
    });
    return pose;
  }),

  /** Balance on the plinth's corner, catch it in two frames, freeze. */
  sculpture_park: bake(3, (t, i) => {
    const lean = keys([[1, 0], [10, 0.34], [18, 1, 'in'], [20, -0.18, 'out'], [23, 0]])(i);
    return {
      rot: -4 * lean, pivotY: MID, face: i === 19 ? 'blink' : 'inherit',
      parts: {
        [part('sculpture_park', 'front_spiral')]: { about: [149, 77], rot: 19 * lean },
        [part('sculpture_park', 'front_plinth')]: { rot: 4 * lean },
      },
    };
  }),

  /** A curl reaches the sails. The kid braces, jolting flour out of the sack. */
  windmill: bake(2.8, (t, i) => {
    const sack = part('windmill', 'front_grain');
    const brace = frame => {
      const gust = keys([[3, 0], [11, 1, 'out'], [19, 0.8], [29, 0]])(frame);
      const jolt = keys([[8, 0], [11, -1], [13, 1], [17, -0.3], [21, 0]])(frame);
      return {
        rot: -3.5 * gust, pivotY: MID, ...stretch(1 - 0.055 * gust),
        parts: {
          [part('windmill', 'back_sails')]: { about: [45, 125], rot: 11 * gust + 3 * jolt },
          [sack]: { about: [212, 180], x: -6, y: -24 - 3 * jolt, rot: 19 * jolt },
        },
      };
    };
    const pose = brace(i);
    pose.marks = [
      cast('steam', [HEAD, -180, -23], i - 2, 8, 54, 4, { angle: 93, size: 0.92 }),
      cast('dust', onPart(brace(13), sack, 217, 178), i - 13, 10, 38, -27, { size: 0.4, grow: 0.44, arc: 10 }),
    ];
    return pose;
  }),

  /** Lift the crooked row, slide it into register, tamp it down and polish one corner. */
  mosaic: bake(2.8, (t, i) => {
    const tiles = part('mosaic', 'front_tiles');
    const pose = {
      ...stretch(keys([[0, 1], [6, 0.97], [12, 1], [16, 0.96], [19, 1]])(i)),
      parts: { [tiles]: {
        x: keys([[0, 0], [6, -18], [10, -18], [14, 0]])(i),
        y: keys([[0, 0], [9, -7], [14, -7], [16, 4, 'in'], [18, 0]])(i),
        rot: keys([[0, 0], [6, -11], [11, 0]])(i),
      } },
    };
    const k = span(i, 19, 10);
    pose.marks = [k >= 0 && mark('spark', ...onPart(pose, tiles, 161, 45),
      { s: 0.75 * Math.sin(Math.PI * k), rot: 75 * k, a: Math.min(1, 4 * k, 4 * (1 - k)) })];
    return pose;
  }),
};
