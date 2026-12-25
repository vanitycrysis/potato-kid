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
        [part('hero', 'back_cape')]: { about: [128, 132], sy: 1 + 0.1 * billow },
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

  /** Swirl the mug once. The two marshmallows dip down and bob back in turn. */
  cocoa: bake(2.5, (t, i) => {
    const swirl = keys([[0, 0], [4, -0.5], [9, 1], [16, -1], [21, 0.36], [26, 0]])(i);
    const dip = start => keys([[start, 0], [start + 4, 1], [start + 8, -0.2], [start + 13, 0]])(i);
    const bob = (x, k) => ({ about: [x, 166], x: 4 * swirl, rot: 12 * k, sy: 1 - 0.52 * k, y: 2 * k });
    return {
      x: 2 * swirl,
      parts: {
        [part('cocoa', 'front_handle')]: { x: 3 * swirl },
        [part('cocoa', 'front_mug')]: { x: 4 * swirl },
        [part('cocoa', 'front_left')]: bob(116, dip(5)),
        [part('cocoa', 'front_right')]: bob(149, dip(12)),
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

  /** Turn into the light and let a glint travel across the swinging pendant. */
  crystal: bake(2.5, (t, i) => {
    const gem = part('crystal', 'front_gem');
    const turn = keys([[0, 0], [5, -0.55], [13, 1], [19, 0.9], [26, 0]])(i);
    const swing = keys([[0, 0], [6, 6], [14, -9], [19, 3], [24, -2], [29, 0]])(i);
    const pose = {
      rot: 4 * turn, pivotY: MID,
      parts: { [gem]: { about: [128, 164], rot: swing, x: turn * 4 } },
    };
    const k = span(i, 7, 11);
    if (k >= 0) {
      const [, x, y] = onPart(pose, gem, 95 + 66 * k, 177);
      pose.marks = [mark('spark', TORSO, x - 0.8 * turn, y + (x + 4) * Math.sin(turn * 4 * Math.PI / 180), { s: 0.72 * Math.sin(k * Math.PI), rot: k * 95 })];
    }
    return pose;
  }),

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

  /** Two parade cues. A short peep, then a long one through the same vent. */
  whistle: bake(2.5, (t, i) => {
    const whistle = part('whistle', 'front_whistle');
    const puff = keys([[0, 0], [5, -0.6], [7, 1, 'out'], [11, -0.35], [14, 1, 'out'], [20, 0.9], [26, 0]])(i);
    const pose = {
      sy: 1 - 0.032 * puff,
      parts: { [whistle]: { about: [105, 58], rot: -5 * puff } },
    };
    const [anchor, x, y] = onPart(pose, whistle, 132, 27);
    const k = Math.max(span(i, 7, 4), span(i, 14, 9));
    if (k >= 0) {
      pose.marks = [-1, 0, 1].map(n => mark('tick', anchor,
        x + n * (23 + 15 * k), y - 26 - 18 * k + 5 * Math.abs(n),
        { rot: -90 + 40 * n, s: 0.66 + 0.35 * k, a: 1 - k * k }));
    }
    return pose;
  }),

  /** A false start, then the breeze catches the paper. Coast through the last quarter turn. */
  pinwheel: bake(2.5, (t, i) => {
    const turn = keys([[0, 0], [3, 10], [6, -5], [11, 55, 'in'], [20, 271, 'linear'], [28, 360, 'out']])(i);
    return {
      face: i === 6 ? 'blink' : 'inherit',
      parts: { [part('pinwheel', 'front_blades')]: { about: [194, 58], rot: turn } },
    };
  }),

  /** The wick nearly goes out, then flares back to life. */
  lantern: bake(2.25, (t, i) => {
    const light = keys([[0, 1], [4, 0.84], [6, 1.06], [11, 0.35], [13, 0.37], [16, 1.42, 'out'], [20, 0.88], [23, 1.08], [26, 1]])(i);
    return {
      face: i === 15 || i === 16 ? 'blink' : 'inherit',
      faceY: 4 * (1 - light),
      parts: {
        [part('lantern', 'front_flame')]: { about: [128, 208], sy: light, sx: 0.6 + 0.4 * light, rot: 14 * (1 - light) },
      },
    };
  }),
};
