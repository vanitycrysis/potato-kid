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

  /** Water wrings out the hood with a two-beat shake. Drops break off its curved sides. */
  water: bake(2, (t, i) => {
    // All three cuts of the hood share the pool's width. Project from that common fit.
    const pool = part('water', 'front_pool');
    const pose = frame => ({
      rot: keys([[0, 0], [4, -4], [7, 5], [10, -5], [13, 4], [16, -2], [19, 1], [23, 0]])(frame),
      pivotY: MID,
      ...stretch(keys([[0, 1], [4, 0.96], [7, 1.02], [13, 1.01], [16, 0.98], [22, 1]])(frame)),
    });
    return {
      ...pose(i), face: i >= 6 && i <= 10 ? 'blink' : 'inherit',
      marks: [7, 10, 13].map(start => {
        const side = start === 10 ? -1 : 1;
        return cast('drop', onPart(pose(start), pool, 128 + 83 * side, 89), i - start, 8,
          55 * side, 18, { arc: 26, size: start === 13 ? 0.45 : 0.65, angle: -90 * side, spin: 90 * side });
      }),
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

  /** The wind comes from the left. Two curls pass the mouth of the inflated sock. */
  wind: bake(2.2, (t, i) => {
    const gust = keys([[2, 0], [7, 1, 'out'], [15, 1], [23, 0]])(i);
    return {
      rot: -4 * gust, pivotY: MID, ...stretch(1 - 0.02 * gust),
      parts: { [part('wind', 'front_windsock')]: { rot: gust * (-6 + 4 * sin(t * 3)), sx: 1 + 0.14 * gust } },
      marks: [3, 10].map(start => cast('steam', [HEAD, -149, -25], i - start, 7, 54, -7, { angle: 82, size: 0.8, grow: 0.25 })),
    };
  }),

  /** Stone Kid: bumps the pebble off its head, twice, and catches it each time with a thud. */
  stone: bake(2.2, (t) => {
    const up = hop(t, 0.35, 0.55, 20) + hop(t, 1.1, 0.5, 13);
    const land = (t0) => keys([[t0 - 0.01, 1], [t0 + 0.06, 0.93, 'out'], [t0 + 0.22, 1.02, 'out'], [t0 + 0.4, 1, 'inOut']])(t);
    const sy = t < 0.3 ? keys([[0, 1], [0.2, 0.95, 'out'], [0.3, 1.04, 'out']])(t) : t < 1.02 ? land(0.9) : t < 1.1 ? 1.03 : land(1.6);
    return {
      ...stretch(sy),
      parts: { [part('stone', 'front_pebble')]: { y: up, rot: -up * 0.9, about: 'centre' } },
      marks: [
        fly('tick', HEAD, t, 0.9, 0.25, -34, -6, -14, -6, { s0: 0.8, rot: 20 }),
        fly('tick', HEAD, t, 0.9, 0.25, 34, -6, 14, -6, { s0: 0.8, rot: -20 }),
      ],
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

  /** Snowman Kid: tips the snowball on its head, nearly loses it, and sets it straight. */
  snowman: bake(2.4, (t) => {
    const tip = keys([[0, 0], [0.4, -9, 'out'], [0.8, 14, 'inOut'], [1.05, 17, 'out'], [1.3, -4, 'out'], [1.6, 2], [1.9, 0, 'inOut']])(t);
    return {
      rot: tip * 0.22,
      pivotY: MID,
      ...stretch(keys([[0, 1], [0.95, 1], [1.08, 1.04, 'out'], [1.35, 0.96, 'in'], [1.7, 1, 'out']])(t)),
      face: t > 0.95 && t < 1.2 ? 'blink' : 'inherit',
      parts: {
        [part('snowman', 'back_snowball')]: { rot: tip, x: tip * 0.5 },
        [part('snowman', 'front_buttons')]: { y: keys([[0, 0], [1.08, -2, 'out'], [1.35, 1.5], [1.7, 0]])(t) },
      },
      marks: [fly('snow', HEAD, t, 1.05, 0.9, 40, -30, 18, 60, { s0: 0.5, rot: 120 }), fly('snow', HEAD, t, 1.2, 0.9, 26, -18, 10, 52, { s0: 0.4, rot: -120 })],
    };
  }),

  /** Steam Kid: holds its breath, swells, and lets it all out in two curls of steam. */
  steam: bake(2.4, (t) => {
    const hold = keys([[0, 1], [0.7, 1.07, 'inOut'], [0.9, 1.08], [1.1, 0.95, 'out'], [1.6, 1, 'inOut']])(t);
    return {
      sx: hold,
      sy: 2 - hold,
      parts: { [part('steam', 'front_vapour')]: { sy: keys([[0, 1], [0.9, 0.7, 'inOut'], [1.15, 1.06, 'out'], [1.8, 1, 'inOut']])(t), sx: keys([[0, 1], [0.9, 0.9], [1.15, 1.25, 'out'], [1.8, 1]])(t) } },
      marks: [
        fly('steam', HEAD, t, 1.0, 1.0, -24, -44, -10, -40, { s0: 0.8, s1: 0.6, rot: -12 }),
        fly('steam', HEAD, t, 1.15, 1.0, 22, -48, 12, -40, { s0: 0.7, s1: 0.6, rot: 12 }),
      ],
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

  /** Sail Kid: the sail takes the wind and carries the kid up on its toes. */
  sail: bake(2.4, (t) => {
    const fill = keys([[0, 0], [0.4, -0.3, 'out'], [0.8, 1, 'out'], [1.6, 0.9], [2.1, 0, 'inOut']])(t);
    return {
      rot: 4 * fill,
      pivotY: MID,
      y: -3 * Math.max(0, fill),
      ...stretch(1 + 0.03 * fill),
      parts: {
        [part('sail', 'back_sail')]: { sx: 1 + 0.14 * fill, rot: 3 * fill + (fill > 0.5 ? 1.5 * sin(t * 4) : 0) },
        [part('sail', 'front_rope')]: { rot: -2 * fill },
      },
      marks: [fly('tick', HEAD, t, 0.6, 0.4, -100, -20, 46, 0, { s0: 1.1, behind: true }), fly('tick', HEAD, t, 0.85, 0.4, -106, 12, 50, 0, { s0: 0.9, behind: true })],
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

  /** Builder Kid: tosses the brick straight up, watches it hang, and catches it with a bump. */
  builder: bake(2.2, (t) => {
    const k = span(t, 0.45, 0.8);
    const up = k < 0 ? 0 : 4 * k * (1 - k);
    return {
      ...stretch(keys([[0, 1], [0.35, 0.95, 'out'], [0.5, 1.04, 'out'], [1.2, 1.01], [1.3, 0.94, 'in'], [1.55, 1.02, 'out'], [1.8, 1]])(t)),
      faceX: -4 * Math.sqrt(up), faceY: -2.5 * up,
      parts: {
        [part('builder', 'front_brick')]: { x: 9 * Math.sqrt(up), sx: 1 - 0.1 * up, y: -55 * up + keys([[0, 0], [0.35, 3, 'out'], [0.45, 0], [1.25, 0], [1.32, 5, 'out'], [1.55, 0]])(t), rot: k < 0 ? 0 : 3 * Math.sin(k * Math.PI * 2), about: 'centre' },
        [part('builder', 'front_belt')]: { y: keys([[0, 0], [1.25, 0], [1.32, 1.5], [1.55, 0]])(t) },
      },
      marks: [fly('tick', HAND, t, 1.27, 0.25, 30, -46, 6, -12, { s0: 0.8, rot: -70 }), fly('tick', HAND, t, 1.27, 0.25, 48, -30, 14, -6, { s0: 0.8, rot: -30 })],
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
