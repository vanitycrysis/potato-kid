// Habits of the tier 3 kids (and Lantern, the first of tier 4), D-099. See habits.mjs for how
// habits are written.
import { cast, onPart } from './placement.mjs';
import { flutter, fly, hop, mark, MID, part, shake, span, stretch, HAND, HEAD, TORSO } from './habit-kit.mjs';
import { bake, clamp01, keys, sin } from './lib.mjs';

export const tier3 = {
  /** A tiny take-off. The cape fills, then lags behind as the feet touch down. */
  hero: bake(2.4, (t, i) => {
    const soar = keys([[0, 0], [5, -0.4], [10, 1, 'out'], [15, 1], [20, -0.38, 'in'], [24, 0.1], [28, 0]])(i);
    const billow = keys([[0, 0], [6, -0.15], [11, 1], [16, 0.75], [21, -0.2], [25, 0.08], [28, 0]])(i);
    return {
      body: i >= 8 && i <= 17 ? 'wave_high' : i >= 6 && i <= 19 ? 'wave_low' : 'stand',
      y: -17 * Math.max(0, soar), rot: -5 * soar, pivotY: MID,
      ...stretch(1 + 0.07 * Math.min(0, soar)),
      parts: {
        [part('hero', 'back_cape')]: { about: [128, 174], rot: -4 * billow, sy: 1 + 0.17 * billow },
      },
    };
  }),

  /** Sundae Kid: the cherry jumps off the top, hangs, and lands back with a wobble through the whole bowl. */
  sundae: bake(2.4, (t) => {
    const up = hop(t, 0.4, 0.6, 16);
    const wob = shake(t, 1.0, 0.9, 3, 1);
    return {
      sx: 1 + 0.035 * wob,
      sy: keys([[0, 1], [0.3, 0.95, 'out'], [0.45, 1.03, 'out'], [0.98, 1.01], [1.06, 0.95, 'in'], [1.3, 1, 'out']])(t) - 0.035 * wob,
      faceY: up * 0.12,
      parts: {
        [part('sundae', 'front_cherry')]: { y: up, rot: up * -1.2, about: 'centre' },
        [part('sundae', 'front_rim')]: { rot: 1.5 * wob },
        [part('sundae', 'back_bowl')]: { rot: 1.5 * wob },
      },
    };
  }),

  /** Plant the trowel, prise up one scoop and flick the soil off its tip. */
  gardener: bake(2.4, (t, i) => {
    const tool = part('gardener', 'front_trowel');
    const dig = frame => {
      const angle = keys([[0, 0], [5, -9], [10, 30, 'in'], [13, 36], [17, -10, 'out'], [21, -5], [28, 0]])(frame);
      const load = Math.max(0, angle / 36);
      return {
        ...stretch(1 - 0.055 * load), rot: 3 * load, pivotY: MID,
        parts: {
          [tool]: { about: [201, 163], rot: angle, y: 4 * load },
          [part('gardener', 'front_hat')]: { rot: 4 * load },
        },
      };
    };
    const pose = dig(i);
    pose.marks = [cast('soil', onPart(dig(16), tool, 233, 213), i - 16, 9, 36, 23,
      { size: 0.56, arc: 27, spin: 170 })];
    return pose;
  }),

  /** Raincloud Kid: the cloud rumbles, darkens its mood, and lets a shower go. */
  raincloud: bake(2.6, (t) => {
    const rumble = t > 0.3 && t < 0.9 ? 1.2 * flutter(t) : 0;
    const k = clamp01(span(t, 0.8, 1.2));
    return {
      ...stretch(keys([[0, 1], [0.8, 0.97, 'inOut'], [1.2, 1.01], [2.2, 1]])(t)),
      face: t > 0.9 && t < 1.1 ? 'blink' : 'inherit',
      parts: {
        [part('raincloud', 'back_cloud')]: { x: rumble, sx: keys([[0, 1], [0.8, 1.05, 'inOut'], [2.0, 1.02], [2.5, 1, 'inOut']])(t), sy: keys([[0, 1], [0.8, 0.9, 'inOut'], [2.0, 0.97], [2.5, 1]])(t), about: 'centre' },
        [part('raincloud', 'front_drop')]: { y: 8 * Math.sin(k * Math.PI * 3) ** 2 },
      },
      marks: [0, 1, 2, 3, 4].map((i) => fly('drop', HEAD, t, 0.85 + i * 0.22, 0.55, 72 + ((i * 13) % 24), -2, 0, 44, { s0: 0.42, s1: 0.1 })),
    };
  }),

  /** Inflate against the hot glass, hold the full sphere, then let it lift free. */
  glassblower: bake(2.8, (t, i) => {
    const pipe = part('glassblower', 'front_pipe');
    const breath = keys([[0, 0], [5, 1], [21, 1], [28, 0]])(i);
    const pose = {
      ...stretch(1 + 0.03 * breath),
      parts: { [pipe]: { about: [207, 162], y: -6, rot: -9 * breath } },
    };
    const s = keys([[6, 0.28], [17, 1.28, 'out'], [19, 1.21], [31, 1.32]])(i);
    const rise = clamp01((i - 19) / 12);
    if (i >= 6 && i < 31) {
      const [, x, y] = onPart(pose, pipe, 231, 139);
      const r = 15 * s - 3;
      pose.marks = [mark('bubble', HAND, x + 0.6 * r + 28 * rise, y - 0.8 * r - 76 * rise,
        { s, a: Math.min(1, 3 * (1 - rise)) })];
    }
    return pose;
  }),

  /** Baker Kid: slides the paddle out, shows the loaf, and draws it back in; it is still steaming. */
  baker: bake(2.4, (t) => {
    const out = keys([[0, 0], [0.3, -0.25, 'out'], [0.6, 1, 'out'], [1.4, 1], [1.9, 0, 'inOut']])(t);
    return {
      rot: 2 * out,
      pivotY: MID,
      ...stretch(1 - 0.02 * Math.abs(out)),
      parts: {
        [part('baker', 'front_paddle')]: { x: 5 * out, rot: -7 * out },
        [part('baker', 'front_apron')]: { rot: -1.5 * out },
      },
      marks: [
        fly('steam', HAND, t, 0.8, 0.9, 30, -26, 4, -34, { s0: 0.6, s1: 0.5 }),
        fly('steam', HAND, t, 1.1, 0.9, 16, -22, -6, -32, { s0: 0.5, s1: 0.5 }),
      ],
    };
  }),

  /** Tea Kid: the tag swings on its string while the cup is raised for a sip; steam curls off it. */
  tea: bake(2.6, (t) => {
    const sip = keys([[0, 0], [0.5, 1, 'inOut'], [1.3, 1], [1.8, 0, 'inOut']])(t);
    return {
      rot: -2 * sip,
      pivotY: MID,
      face: t > 0.7 && t < 1.25 ? 'blink' : 'inherit',
      parts: {
        [part('tea', 'front_tag')]: { rot: 13 * sin(t * 1.4) * (1 - 0.3 * sip) },
        [part('tea', 'front_cup')]: { y: -5 * sip, rot: -9 * sip },
      },
      marks: [
        fly('steam', TORSO, t, 0.3, 1.0, 84, -10, 8, -26, { s0: 0.5, s1: 0.4 }),
        fly('steam', TORSO, t, 1.5, 0.9, 98, -8, 8, -24, { s0: 0.5, s1: 0.4 }),
      ],
    };
  }),

  /** The marshmallow squashes, springs up and settles after a smaller second bounce. */
  cocoa: bake(2.4, (t, i) => {
    const squash = keys([[0, 0], [4, 1], [6, -0.5], [11, 1], [13, -0.3], [16, 0.5], [19, 0]])(i);
    return {
      ...stretch(1 - 0.035 * squash),
      parts: {
        [part('cocoa', 'front_marshmallow')]: {
          about: [128, 61], sx: 1 + 0.2 * squash, sy: 1 - 0.25 * squash,
          y: hop(i, 5, 6, 12) + hop(i, 12, 4, 7), rot: 7 * squash,
        },
      },
    };
  }),

  /** Flower Kid: closes up for a moment, then opens wide to the sun and turns after it. */
  flower: bake(2.6, (t) => {
    const open = keys([[0, 1], [0.4, 0.84, 'inOut'], [0.9, 1.14, 'out'], [1.8, 1.1], [2.3, 1, 'inOut']])(t);
    return {
      ...stretch(keys([[0, 1], [0.4, 0.97, 'inOut'], [0.9, 1.03, 'out'], [1.8, 1.02], [2.3, 1]])(t)),
      rot: keys([[0, 0], [0.9, 0], [1.4, 3, 'inOut'], [1.9, -2], [2.3, 0, 'inOut']])(t),
      pivotY: MID,
      parts: {
        [part('flower', 'front_blossom')]: { sx: open, sy: open, rot: keys([[0, 0], [0.4, -10, 'inOut'], [0.9, 24, 'out'], [1.8, 30], [2.3, 0, 'inOut']])(t), about: 'centre' },
        [part('flower', 'front_collar')]: { sx: 1 + (open - 1) * 0.4 },
      },
      marks: [fly('leaf', HEAD, t, 1.0, 1.1, 30, -34, 26, 78, { s0: 0.55, s1: 0, rot: 220 })],
    };
  }),

  /** Brace the pads, then unfurl one blossom on the tallest pad. */
  cactus: bake(2.6, (t, i) => {
    const pads = part('cactus', 'front_pads');
    const sway = keys([[0, 0], [5, -12], [10, 10], [14, 0], [23, 0], [26, -4], [29, 0]])(i);
    const pose = {
      rot: sway * 0.2, pivotY: MID,
      parts: { [pads]: { about: [126, 65], rot: sway, sy: 1 - 0.012 * Math.abs(sway) } },
    };
    const s = keys([[12, 0], [16, 0.92, 'out'], [18, 0.77], [23, 0.77], [28, 0]])(i);
    const [, x, y] = onPart(pose, pads, 126, 20);
    pose.marks = [s > 0 && mark('bloom', HEAD, x, y - 10 * s, { s, rot: 35 * s })];
    return pose;
  }),

  /** Mushroom Kid: the cap squashes down like a spring and pops up, letting go a puff of spores. */
  mushroom: bake(2.2, (t) => {
    const cap = keys([[0, 1], [0.35, 0.8, 'inOut'], [0.5, 1.14, 'out'], [0.75, 0.95, 'inOut'], [1.0, 1.03], [1.3, 1, 'inOut']])(t);
    return {
      ...stretch(keys([[0, 1], [0.35, 0.94, 'inOut'], [0.5, 1.04, 'out'], [0.8, 0.99], [1.2, 1]])(t)),
      parts: { [part('mushroom', 'front_cap')]: { sy: cap, sx: 2 - cap }, [part('mushroom', 'front_bib')]: { y: keys([[0, 0], [0.35, 2], [0.5, -1.5], [1.0, 0]])(t) } },
      marks: [
        fly('dust', HEAD, t, 0.5, 0.8, -52, 6, -26, -14, { s0: 0.35, s1: 0.35 }),
        fly('dust', HEAD, t, 0.55, 0.8, 54, 4, 26, -16, { s0: 0.35, s1: 0.35 }),
      ],
    };
  }),

  /** Tip the pitcher by its handle. Wait for the last drop before setting it upright. */
  potter: bake(2.4, (t, i) => {
    const jug = part('potter', 'front_jug');
    const tip = keys([[0, 0], [4, -0.08], [10, 1], [18, 1], [25, -0.05], [28, 0]])(i);
    const pour = amount => ({
      rot: -2 * amount, pivotY: MID,
      parts: { [jug]: { about: [199, 166], rot: 78 * amount, x: -3 * amount, y: 5 * amount } },
    });
    const pose = pour(tip);
    const lip = onPart(pour(1), jug, 232, 146);
    pose.marks = [10, 12, 17].map(start => cast('drop', lip, i - start, 6, 23, 36,
      { size: start === 17 ? 0.32 : 0.46, angle: -90, spin: 90, arc: 8 }));
    return pose;
  }),

  /** Crystal Kid: turns a little to the light, and three facets flash one after another. */
  crystal: bake(2.6, (t) => ({
    rot: keys([[0, 0], [0.5, -3, 'inOut'], [1.3, 3, 'inOut'], [2.1, 0, 'inOut']])(t),
    pivotY: MID,
    parts: { [part('crystal', 'front_cluster')]: { sx: 1 + 0.03 * sin(t * 1.5), sy: 1 + 0.03 * sin(t * 1.5), about: 'centre' } },
    marks: [
      fly('spark', HEAD, t, 0.4, 0.55, -22, -30, -2, -4, { s0: 0.3, s1: 0.6 }),
      fly('spark', HEAD, t, 0.9, 0.55, 4, -46, 0, -6, { s0: 0.3, s1: 0.7 }),
      fly('spark', HEAD, t, 1.4, 0.55, 26, -26, 2, -4, { s0: 0.3, s1: 0.6 }),
    ],
  })),

  /** Test the hammer's weight with a short lift, then inspect the polished edge. */
  blacksmith: bake(2.4, (t, i) => {
    const hammer = part('blacksmith', 'front_hammer');
    const lift = keys([[0, 0], [4, -0.3], [8, 1, 'out'], [11, 0.65], [16, 1], [20, 1], [24, -0.1], [27, 0]])(i);
    const pose = {
      ...stretch(1 + 0.038 * lift), rot: -2 * lift, pivotY: MID,
      parts: { [hammer]: { about: [204, 165], y: -12 * lift, rot: -2 * lift } },
    };
    const flash = span(i, 13, 9);
    pose.marks = [flash >= 0 && mark('spark', ...onPart(pose, hammer, 181 + 47 * flash, 39 + 6 * flash),
      { s: 0.7 * Math.sin(Math.PI * flash), rot: 70 * flash, a: Math.min(1, 5 * flash, 5 * (1 - flash)) })];
    return pose;
  }),

  /** One sweep from low to high on the beacon's lit side. */
  lighthouse: bake(2.8, (t, i) => {
    const beacon = part('lighthouse', 'front_beacon');
    const angle = keys([[0, 0], [7, 20], [22, -16], [30, 0]])(i);
    const pose = { parts: { [beacon]: { about: [126, 35], rot: angle } } };
    const [, x, y] = onPart(pose, beacon, 174, 35);
    const k = span(i, 5, 20);
    pose.marks = [-1, 0, 1].map(ray => {
      const a = angle + ray * 16;
      const r = 19 + 24 * Math.sin(k * Math.PI);
      return k >= 0 && mark('tick', HEAD, x + r * sin(a / 360 + 0.25), y + (r + 23) * sin(a / 360) - 23 * sin(angle / 360),
        { s: ray ? 0.72 : 1.05, rot: a, a: Math.min(1, k * 5, (1 - k) * 5) });
    });
    return pose;
  }),

  /** Take up the slack, hold the new heading and ease the wheel back to centre. */
  captain: bake(2.4, (t, i) => {
    const steer = keys([[0, 0], [3, -9], [12, 43], [17, 43], [25, -5], [28, 0]])(i);
    return {
      rot: -steer / 24, pivotY: MID,
      parts: {
        [part('captain', 'front_wheel')]: { about: [128, 176], rot: steer },
        [part('captain', 'front_cap')]: { rot: steer / 14 },
      },
    };
  }),

  /** Whistle Kid: the pipes give three toots, each sending up a note, as the valve turns. */
  whistle: bake(2.6, (t) => {
    const toot = (t0) => {
      const k = span(t, t0, 0.3);
      return k < 0 ? 0 : Math.sin(k * Math.PI);
    };
    const blast = toot(0.4) + toot(0.9) + toot(1.4);
    return {
      ...stretch(1 - 0.03 * blast),
      parts: {
        [part('whistle', 'front_pipes')]: { sy: 1 + 0.12 * blast, sx: 1 - 0.04 * blast },
        [part('whistle', 'front_valve')]: { rot: keys([[0, 0], [0.4, 0], [1.6, 270, 'inOut'], [1.9, 360, 'out']])(t) % 360, about: 'centre' },
      },
      marks: [
        fly('note', HEAD, t, 0.45, 0.8, -26, -44, -16, -34, { s0: 0.6, s1: 0.2, rot: -15 }),
        fly('note', HEAD, t, 0.95, 0.8, 8, -50, 6, -36, { s0: 0.6, s1: 0.2, rot: 10 }),
        fly('note', HEAD, t, 1.45, 0.8, 34, -42, 18, -34, { s0: 0.6, s1: 0.2, rot: 20 }),
      ],
    };
  }),

  /** The stick and vanes are one drawing. Swing the stick through a gust and coast to rest. */
  pinwheel: bake(2.4, (t, i) => {
    const sweep = keys([[0, 0], [6, -13, 'in'], [11, 19, 'in'], [15, -11, 'out'], [21, 4], [27, 0]])(i);
    return {
      rot: sweep / 6, pivotY: MID,
      parts: { [part('pinwheel', 'front_pinwheel')]: { about: [215, 164], x: -5, y: -6, rot: sweep } },
      marks: [6, 11].map(start => cast('steam', [HAND, 106, -31], i - start, 7, -41, 6, { size: 0.77, angle: -96 })),
    };
  }),

  /** Lantern Kid: the glow swells and sinks twice, like a slow breath, and the star badge winks. */
  lantern: bake(3, (t) => {
    const glow = 0.5 - 0.5 * Math.cos(clamp01(span(t, 0.3, 2.2)) * Math.PI * 4);
    return {
      ...stretch(1 + 0.015 * glow),
      parts: {
        [part('lantern', 'back_glow')]: { sx: 1 + 0.08 * glow, sy: 1 + 0.08 * glow, about: 'centre' },
        [part('lantern', 'front_star')]: { rot: 18 * glow, sx: 1 + 0.1 * glow, sy: 1 + 0.1 * glow, about: 'centre' },
        [part('lantern', 'front_cap')]: { y: -1.5 * glow },
      },
      marks: [fly('spark', TORSO, t, 0.75, 0.5, 36, 14, 8, -6, { s0: 0.3, s1: 0.5 }), fly('spark', TORSO, t, 1.85, 0.5, -40, 16, -8, -6, { s0: 0.3, s1: 0.5 })],
    };
  }),
};
