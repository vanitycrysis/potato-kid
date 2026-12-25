// One habit per kid (D-099): a short animation of its own that it does now and then while it
// rests. Keyed by kid id; the build names each clip habit_<id>.
//
// How they are written (docs/ART.md, "Habits"):
// - A habit is two or three seconds: a small wind-up, one clear action, and a settle.
// - It moves the kid's own costume parts (`parts`, turned and scaled about the point they
//   attach to), the body (hop, squash, lean) and a few marks. The face only blinks or sleeps.
// - Marks are placed from an attachment (`anchor`), so they sit right on every body shape.
// - A wild kid (specials, rares) has one drawing: its habit is body motion and marks only.
import { cast, onPart } from './placement.mjs';
import { fly, hop, mark, MID, part, shake, span, stretch, HAND, HEAD, TORSO } from './habit-kit.mjs';
import { tier3 } from './habits-tier3.mjs';
import { tier4 } from './habits-tier4.mjs';
import { tier5 } from './habits-tier5.mjs';
import { wildHabits } from './habits-wild.mjs';
import { bake, clamp01, ease, keys, sin, steps } from './lib.mjs';


export const habits = {
  // === Tier 1 ===================================================================================

  /** Potato Kid: rocks from heel to heel, twice, then a pleased little hop. */
  plain: bake(2.2, (t) => ({
    rot: keys([[0, 0], [0.3, -6, 'out'], [0.7, 6], [1.1, -5], [1.4, 0, 'out']])(t),
    pivotY: MID,
    y: hop(t, 1.45, 0.4, 9),
    ...stretch(keys([[0, 1], [1.35, 1], [1.45, 0.94, 'out'], [1.6, 1.06, 'out'], [1.85, 0.96, 'in'], [2.05, 1.01, 'out'], [2.2, 1]])(t)),
    face: t > 1.85 && t < 2.05 ? 'blink' : 'inherit',
  })),

  /** Fire Kid: the flame flares up tall, flickers, and sheds two sparks of fire. */
  fire: bake(2, (t) => {
    const flare = keys([[0, 1], [0.2, 0.9, 'out'], [0.5, 1.16, 'out'], [1.3, 1.12], [1.7, 0.96, 'in'], [2, 1, 'out']])(t);
    const flick = t > 0.4 && t < 1.5 ? 5 * sin((t - 0.4) * 4) : 0;
    return {
      ...stretch(keys([[0, 1], [0.2, 0.96, 'out'], [0.5, 1.02, 'out'], [1.5, 1.01], [1.8, 1, 'inOut']])(t)),
      parts: {
        [part('fire', 'back_flame')]: { sy: flare, sx: 1 + (flare - 1) * 0.9, rot: flick },
        [part('fire', 'front_crest')]: { sy: 1 + (flare - 1) * 0.7, rot: -flick * 0.8 },
      },
      marks: [
        fly('flame', HEAD, t, 0.55, 0.7, -22, -52, -16, -34, { s0: 0.5, s1: 0.2, rot: -20 }),
        fly('flame', HEAD, t, 0.85, 0.7, 24, -50, 18, -36, { s0: 0.45, s1: 0.2, rot: 25 }),
      ],
    };
  }),

  /** The crest draws back, breaks to the right and throws a pair of drops. */
  water: bake(2.5, (t, i) => {
    const wave = part('water', 'front_wave');
    const swell = frame => {
      const travel = keys([[0, 0], [6, -9], [12, 13, 'out'], [18, -4], [23, 2], [29, 0]])(frame);
      const height = keys([[0, 1], [7, 1.09], [13, 0.74], [19, 1.04], [24, 0.98], [29, 1]])(frame);
      return {
        faceX: travel * 0.32, faceY: (1 - height) * 11,
        parts: { [wave]: { about: [128, 67], x: travel, sy: height, sx: 1.5 - height * 0.5 } },
      };
    };
    return {
      ...swell(i), face: i === 12 || i === 13 ? 'blink' : 'inherit',
      marks: [
        cast('drop', onPart(swell(10), wave, 175, 42), i - 10, 12, 41, 47, { size: 0.4, arc: 31, angle: -47, spin: 68 }),
        cast('drop', onPart(swell(12), wave, 176, 50), i - 12, 9, 10, 44, { size: 0.28, arc: 11, angle: -35, spin: 58 }),
      ],
    };
  }),

  /** Snow Kid: a shiver runs through it, the pom on its beanie bobbling, and two flakes drift off. */
  snow: bake(2.2, (t) => {
    const shiver = t > 0.3 && t < 1.3 ? (Math.floor(t * 12) % 2 ? 1 : -1) * (1 - span(t, 0.3, 1) * 0.5) : 0;
    return {
      x: 2.2 * shiver,
      ...stretch(keys([[0, 1], [0.3, 0.97, 'out'], [1.3, 0.97], [1.6, 1.03, 'out'], [1.9, 1, 'inOut']])(t)),
      parts: {
        [part('snow', 'front_beanie')]: { rot: 4 * shiver + keys([[0, 0], [1.3, 0], [1.6, -7, 'out'], [2, 0, 'inOut']])(t) },
        [part('snow', 'front_scarf')]: { rot: keys([[0, 0], [1.3, 0], [1.55, 6, 'out'], [1.9, 0, 'inOut']])(t) },
      },
      marks: [
        fly('snow', HEAD, t, 0.5, 1.1, -48, -18, -14, 44, { s0: 0.55, s1: 0.1, rot: 90 }),
        fly('snow', HEAD, t, 0.8, 1.1, 54, -24, 12, 46, { s0: 0.5, s1: 0.1, rot: -90 }),
      ],
    };
  }),

  /** A gust pulls the sock taut. Its tail flicks up and settles as the kid braces. */
  wind: bake(2.5, (t, i) => {
    const gust = keys([[0, 0], [5, -0.2], [10, 1, 'out'], [17, 0.85], [23, -0.08], [28, 0]])(i);
    const slack = keys([[0, 0], [5, 1], [10, 0], [21, 0.35], [28, 0]])(i);
    const flick = keys([[0, 0], [5, -1.5], [10, 4], [14, 0], [17, 2], [22, -1], [28, 0]])(i);
    return {
      rot: -2 * gust, pivotY: MID,
      ...stretch(1 - 0.025 * gust),
      parts: { [part('wind', 'front_windsock')]: { about: [230, 37], sx: 1 + 0.045 * gust - 0.13 * slack, rot: flick } },
    };
  }),

  /** Catch the top stone just as it slides to the right. The middle one rocks under it. */
  stone: bake(2.5, (t, i) => {
    const slide = keys([[1, 0], [6, -3], [14, 18, 'in'], [17, 18], [22, -4, 'out'], [26, 1], [29, 0]])(i);
    const tip = keys([[0, 0], [5, -2], [13, 6], [18, -7], [23, 2], [28, 0]])(i);
    return {
      rot: -0.44 * tip, pivotY: MID,
      face: i === 17 || i === 18 ? 'blink' : 'inherit',
      parts: {
        [part('stone', 'front_middle')]: { about: [132, 48], rot: tip },
        [part('stone', 'front_pebble')]: { x: slide, y: -0.1 * slide, about: [127, 33], rot: 0.8 * slide },
      },
    };
  }),

  // === Tier 2 ===================================================================================

  /** Load the pan, flip a little pancake once and cushion its landing. */
  chef: bake(2.2, (t, i) => {
    const pan = part('chef', 'front_pan');
    const k = span(i, 6, 10);
    const pose = {
      ...stretch(keys([[0, 1], [4, 0.96], [6, 1.04], [15, 1.01], [17, 0.95], [22, 1]])(i)),
      faceY: k < 0 ? 0 : -2.5 * Math.sin(k * Math.PI),
      parts: {
        [pan]: { about: [190, 165], rot: keys([[0, 0], [4, 11], [6, -16], [10, 0], [16, 0], [17, 11], [21, 0]])(i) },
        [part('chef', 'front_hat')]: { rot: keys([[4, 0], [7, -6, 'out'], [11, 3], [15, 0]])(i) },
      },
    };
    const [, x, y] = onPart(pose, pan, 218, 155);
    const lift = k < 0 ? 0 : 4 * k * (1 - k);
    pose.marks = [i < 3 || i > 19 ? null : mark('food', HAND, x + 18 * lift, y - 6 - 66 * lift,
      { s: 0.69, rot: pose.parts[pan].rot + (k < 0 ? 0 : k * 360), a: Math.min(1, (i - 2) / 3, (20 - i) / 3) })];
    return pose;
  }),

  /** Brace the hose, open the nozzle, then ease it upright as the pressure falls. */
  firefighter: bake(2, (t, i) => {
    const nozzle = part('firefighter', 'front_nozzle');
    const aim = keys([[0, 0], [4, -0.2], [7, 1, 'out'], [15, 1], [19, -0.1], [23, 0]])(i);
    const brace = amount => ({
      rot: -3 * amount, pivotY: MID, ...stretch(1 - 0.023 * amount),
      parts: {
        [nozzle]: { about: [208, 166], rot: 8 * amount },
        [part('firefighter', 'front_helmet')]: { rot: -3 * amount },
      },
    });
    const pose = brace(aim);
    const mouth = onPart(brace(1), nozzle, 221.5, 136);
    pose.marks = [7, 9, 11, 13, 15].map(start =>
      cast('drop', mouth, i - start, 7, 78, -4, { arc: 23, size: 0.49, grow: 0.07, angle: -138, spin: 88 }));
    return pose;
  }),

  /** A drop of meltwater swells at the brim. Dodge it and watch it fall. */
  snowman: bake(2.5, (t, i) => {
    const hat = part('snowman', 'front_hat');
    const lean = keys([[0, 0], [9, -1.5], [13, -1.5], [17, 4], [20, 4], [25, -0.7], [29, 0]])(i);
    const tip = keys([[0, 0], [11, -9], [14, -9], [18, 3], [22, -1], [27, 0]])(i);
    const pose = {
      rot: lean, pivotY: MID,
      faceX: keys([[2, 0], [9, -0.8], [20, -0.8], [27, 0]])(i),
      faceY: keys([[2, 0], [9, -3], [14, -3], [21, 4], [23, 4], [28, 0]])(i),
      face: i === 16 || i === 17 ? 'blink' : 'inherit',
      parts: { [hat]: { rot: tip } },
    };
    if (i >= 3 && i <= 22) {
      const size = keys([[3, 0.09], [12, 0.53], [19, 0.53], [22, 0.27]])(i);
      const fall = Math.max(0, i - 13);
      const brim = fall ? { rot: -1.5, pivotY: MID, parts: { [hat]: { rot: -9 } } } : pose;
      const slide = keys([[3, 0], [13, 1, 'in']])(i);
      const [anchor, x, y] = onPart(brim, hat, 88 - 20 * slide, 68 - 8 * slide);
      pose.marks = [mark('drop', anchor, x - 5.5 * fall, y + 15 * size + 1.47 * fall * fall,
        { s: size, a: Math.min(1, (23 - i) / 3) })];
    }
    return pose;
  }),

  /** Linger over a warm bath. One low puff uncurls from the rim and sways back to rest. */
  steam: bake(2.75, (t, i) => {
    const rise = keys([[0, 1], [9, 0.79, 'inOut'], [16, 1.11, 'out'], [22, 0.93], [28, 1.02], [32, 1]])(i);
    const curl = keys([[1, 0], [8, 1.5], [14, -3.5], [21, 1.4], [27, -1], [32, 0]])(i);
    return {
      rot: keys([[0, 0], [9, 1.7], [16, -1.5], [24, 0.4], [32, 0]])(i),
      pivotY: MID,
      face: i >= 8 && i <= 18 ? 'asleep' : 'inherit',
      parts: {
        [part('steam', 'front_billow')]: { about: [215, 154], sy: rise, rot: curl, sx: 1 - 0.44 * (1 - rise) },
      },
    };
  }),

  /** The two leaves fold together for the night and open one at a time. */
  sprout: bake(2.5, (t, i) => {
    const fold = start => keys([[0, 0], [4, -0.06], [10, 1], [start, 1], [start + 5, -0.08, 'out'], [start + 10, 0]])(i);
    const leaf = (k, side) => ({ about: [119, 58], sx: 1 - 0.40 * k, sy: 1 - 0.2 * k, rot: side * 21 * k });
    return {
      ...stretch(1 - 0.043 * fold(13)),
      face: i >= 9 && i <= 14 ? 'asleep' : 'inherit',
      parts: {
        [part('sprout', 'front_leaf_left')]: leaf(fold(13), 1),
        [part('sprout', 'front_leaf_right')]: leaf(fold(17), -1),
      },
    };
  }),

  /** The boat rides over one wave, bow first. The kid looks ahead of it. */
  sail: bake(2.5, (t, i) => {
    const glide = keys([[0, 0], [6, -7], [16, 15], [20, 12], [28, 0]])(i);
    const lift = keys([[0, 0], [5, 0.5], [12, -4], [17, 0.4], [22, -0.8], [28, 0]])(i);
    const pitch = keys([[0, 0], [5, 3], [10, -11], [17, 7], [22, -2], [26, 0.5], [29, 0]])(i);
    return {
      faceX: keys([[0, 0], [4, 0], [10, 4], [18, 4], [25, 0]])(i),
      parts: {
        [part('sail', 'front_boat')]: { about: [130, 70], x: glide, y: lift, rot: pitch },
      },
    };
  }),

  /** Brace in a gust as the loose end streams out and the flake tumbles. */
  blizzard: bake(2.5, (t, i) => {
    const gust = keys([[0, 0], [5, -0.15], [10, 1, 'out'], [18, 0.82], [23, -0.12], [29, 0]])(i);
    const flap = shake(i, 7, 15, 2, 4);
    return {
      rot: -3 * gust, pivotY: MID,
      face: i >= 9 && i <= 12 ? 'blink' : 'inherit',
      parts: {
        [part('blizzard', 'back_tail')]: { rot: -6 * gust + flap, about: [60, 184] },
        [part('blizzard', 'front_snowflake')]: { rot: -98 * gust, about: [45, 45], x: 3 * gust, y: -7 * gust },
      },
      marks: [4, 8, 12].map((start, n) => fly('snow', HEAD, i, start, 12,
        91, n === 1 ? -30 : -8, -136, n === 1 ? 9 : -17, { s0: 0.48, s1: 0.15, rot: -125 })),
    };
  }),

  /** Slide the lower brick square under the one in hand, check the edges, then stagger them again. */
  builder: bake(2.5, (t, i) => {
    const slide = keys([[0, 0], [4, -0.09], [11, 1, 'out'], [17, 1], [24, -0.04], [28, 0]])(i);
    const tap = keys([[8, 0], [11, 1, 'in'], [15, 0, 'out'], [21, 0], [24, 0.6], [28, 0]])(i);
    return {
      ...stretch(1 - 0.038 * tap),
      face: i === 11 || i === 12 ? 'blink' : 'inherit',
      parts: {
        [part('builder', 'front_lower')]: { x: 32 * slide, y: 2 * tap },
        [part('builder', 'front_upper')]: { x: -10 * slide, y: 2 * tap },
      },
    };
  }),

  /** Ring the anvil like a bell. The horn quivers as the note dies away. */
  forge: bake(2.5, (t, i) => {
    const anvil = part('forge', 'front_anvil');
    const brace = keys([[0, 0], [6, -0.4], [9, 1, 'in'], [14, -0.18, 'out'], [20, 0]]);
    const chime = frame => {
      const ring = shake(frame, 9, 14, 3, 4);
      return { rot: 3 * brace(frame) + ring, x: ring, about: [133, 77] };
    };
    const pose = {
      ...stretch(1 - 0.065 * brace(i)),
      face: i >= 9 && i <= 11 ? 'blink' : 'inherit',
      parts: { [anvil]: chime(i) },
    };
    pose.marks = [9, 14, 19].flatMap((start, n) => {
      const [, x, y] = onPart({ parts: { [anvil]: chime(start) } }, anvil, 47, 24);
      // Marks sit outside the rig. Include the compression about the feet at release.
      const { sx, sy } = stretch(1 - 0.065 * brace(start));
      const horn = [HEAD, x * sx, y + (165 - y) * (1 - sy)];
      return [-1, 1].map(side => cast('tick', horn, i - start, 6, -29, side * 16,
        { angle: side * -29, size: 0.18, grow: 0.74 - n * 0.19 }));
    });
    return pose;
  }),

  /** The wind banks the kite. Lean away, then reel it back over the shoulder. */
  kite: bake(2.75, (t, i) => {
    const pull = keys([[0, 0], [6, -0.32], [14, 1, 'out'], [19, 0.78], [26, -0.2], [32, 0]])(i);
    return {
      rot: -2 * pull, pivotY: MID,
      parts: {
        [part('kite', 'front_kite')]: { about: [177, 51], x: -8 * pull, y: 2 * pull, rot: -15 * pull },
        [part('kite', 'front_line')]: { about: [220, 162], rot: -3 * pull },
        [part('kite', 'front_spool')]: { about: [215, 162], rot: 14 * pull },
      },
    };
  }),

  // === The five of D-104 ========================================================================

  /** Bee Kid: the wings blur, and it lifts a little way off the ground and hangs there. */
  bee: bake(2.6, (t) => {
    const up = keys([[0, 0], [0.3, 0, 'out'], [0.7, 1, 'out'], [1.8, 1], [2.3, 0, 'in']])(t);
    const buzz = up > 0.02 || (t > 0.15 && t < 2.35) ? (Math.floor(t * 12) % 2 ? 1 : -1) : 0;
    return {
      y: -9 * up + 1.5 * up * sin(t * 1.5),
      ...stretch(keys([[0, 1], [0.3, 0.95, 'out'], [0.6, 1.04, 'out'], [1.8, 1.02], [2.3, 1.03], [2.4, 0.95, 'in'], [2.6, 1, 'out']])(t)),
      parts: {
        [part('bee', 'back_wing_left')]: { rot: 13 * buzz, sy: 1 - 0.12 * Math.abs(buzz) * (buzz > 0 ? 1 : 0) },
        [part('bee', 'back_wing_right')]: { rot: -13 * buzz, sy: 1 - 0.12 * Math.abs(buzz) * (buzz > 0 ? 1 : 0) },
        [part('bee', 'front_feelers')]: { rot: 5 * sin(t * 2.5) * up },
        [part('bee', 'front_band')]: { y: -1 * up },
      },
      marks: [fly('tick', TORSO, t, 0.7, 0.35, -34, 62, -12, 6, { s0: 0.8, rot: 70 }), fly('tick', TORSO, t, 0.7, 0.35, 34, 62, 12, 6, { s0: 0.8, rot: -70 })],
    };
  }),

  /** Sleepy Kid: nods off on its feet, sags, and catches itself with a start. */
  sleepy: bake(3, (t) => ({
    rot: keys([[0, 0], [0.5, 0], [1.6, 4.5, 'in'], [1.75, 5], [1.9, -1.5, 'out'], [2.2, 0, 'inOut']])(t),
    pivotY: MID,
    ...stretch(keys([[0, 1], [0.5, 1], [1.6, 0.95, 'in'], [1.75, 0.95], [1.92, 1.04, 'out'], [2.2, 0.98, 'inOut'], [2.5, 1, 'inOut']])(t)),
    y: hop(t, 1.78, 0.3, 4),
    face: steps([[0, 'inherit'], [0.5, 'blink'], [0.75, 'asleep'], [1.8, 'open'], [2.3, 'blink'], [2.45, 'inherit']])(t),
    parts: {
      [part('sleepy', 'front_cap')]: { rot: keys([[0, 0], [1.6, 5, 'in'], [1.78, 6], [1.95, -4, 'out'], [2.3, 2], [2.6, 0, 'inOut']])(t) },
      [part('sleepy', 'front_pillow')]: { y: keys([[0, 0], [1.6, 2, 'in'], [1.78, 2], [1.95, -2, 'out'], [2.3, 0, 'inOut']])(t), rot: keys([[0, 0], [1.6, -5, 'in'], [1.78, -5], [2.0, 2, 'out'], [2.3, 0]])(t) },
    },
    marks: [
      fly('z', HEAD, t, 0.9, 0.9, 52, -8, 24, -44, { s0: 0.6, s1: 0.5, rot: 14 }),
      fly('tick', HEAD, t, 1.8, 0.28, -52, -6, -16, -12, { s0: 0.8, rot: 30 }),
      fly('tick', HEAD, t, 1.8, 0.28, 62, 14, 16, -10, { s0: 0.8, rot: -30 }),
    ],
  })),

  /** Twirl about the shaft. The hook stays planted on the arm as the ribs fold in. */
  umbrella: bake(2.4, (t, i) => {
    const canopy = part('umbrella', 'front_canopy');
    const turn = frame => {
      const k = clamp01((frame - 5) / 15);
      const fold = 0.5 - 0.5 * Math.cos(4 * Math.PI * ease.inOut(k));
      return {
        ...stretch(keys([[0, 1], [4, 0.96], [7, 1.03], [19, 1.01], [24, 1]])(frame)),
        parts: {
          [canopy]: { about: [213, 67], sx: 1 - 0.25 * fold },
          [part('umbrella', 'front_handle')]: { about: [213, 160], x: -2, rot: -1.5 * fold },
        },
      };
    };
    const pose = turn(i);
    pose.marks = [7, 11, 14, 18].map((start, n) => {
      const side = n % 2 ? 1 : -1;
      return cast('drop', onPart(turn(start), canopy, 128 + side * 98, 72), i - start, 6, side * 32, 17,
        { size: 0.42, grow: 0.2, arc: 13, spin: -side * 65 });
    });
    return pose;
  }),

  /** Wizard Kid: winds up, flicks the wand, and something goes off: a puff and a scatter of stars. */
  wizard: bake(2.4, (t) => {
    const wand = keys([[0, 0], [0.45, -14, 'inOut'], [0.6, 6, 'out'], [0.8, 3], [1.0, 5], [1.6, 0, 'inOut']])(t);
    return {
      rot: keys([[0, 0], [0.45, -2.5, 'inOut'], [0.6, 2.5, 'out'], [1.2, 1], [1.6, 0, 'inOut']])(t),
      pivotY: MID,
      ...stretch(keys([[0, 1], [0.45, 0.95, 'inOut'], [0.62, 1.04, 'out'], [1.0, 1.01], [1.6, 1]])(t)),
      face: t > 0.62 && t < 0.85 ? 'blink' : 'inherit',
      parts: {
        [part('wizard', 'front_wand')]: { rot: wand },
        [part('wizard', 'front_hat')]: { rot: keys([[0, 0], [0.6, 0], [0.75, 6, 'out'], [1.1, -3], [1.5, 0, 'inOut']])(t), y: hop(t, 0.6, 0.35, 3) },
      },
      marks: [
        fly('dust', HAND, t, 0.62, 0.7, 30, -84, 6, -14, { s0: 0.7, s1: 0.9 }),
        fly('star', HAND, t, 0.66, 0.8, 26, -90, -30, -34, { s0: 0.45, s1: 0.4, rot: -90, arc: 6 }),
        fly('star', HAND, t, 0.72, 0.8, 34, -92, 26, -40, { s0: 0.4, s1: 0.4, rot: 90, arc: 6 }),
        fly('spark', HAND, t, 0.8, 0.8, 30, -96, 0, -50, { s0: 0.5, s1: 0.4 }),
      ],
    };
  }),

  /** Star Kid: twinkles. It swells, turns a little each way, and sparks light at its points. */
  star: bake(2.4, (t) => {
    const glow = keys([[0, 0], [0.3, -0.4, 'out'], [0.7, 1, 'out'], [1.1, 0.6], [1.5, 1, 'inOut'], [2.1, 0, 'inOut']])(t);
    return {
      sx: 1 + 0.05 * glow,
      sy: 1 + 0.05 * glow,
      rot: 5 * sin(t / 1.2) * Math.max(0, glow),
      pivotY: MID,
      marks: [
        fly('spark', HEAD, t, 0.7, 0.55, 0, -22, 0, -18, { s0: 0.5, s1: 0.5 }),
        fly('spark', TORSO, t, 0.95, 0.55, -96, -52, -14, -8, { s0: 0.45, s1: 0.4 }),
        fly('spark', TORSO, t, 1.2, 0.55, 96, -52, 14, -8, { s0: 0.45, s1: 0.4 }),
        fly('spark', HEAD, t, 1.5, 0.55, 4, -24, 0, -18, { s0: 0.4, s1: 0.4 }),
      ],
    };
  }),
  ...tier3,
  ...tier4,
  ...tier5,
  ...wildHabits,
};
