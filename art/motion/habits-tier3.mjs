// Habits of the tier 3 kids (and Lantern, the first of tier 4), D-099. See habits.mjs for how
// habits are written.
import { cast, onPart } from './placement.mjs';
import { flutter, fly, hop, mark, MID, part, shake, span, stretch, HEAD, TORSO } from './habit-kit.mjs';
import { bake, clamp01, keys } from './lib.mjs';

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

  /** Lift the vase and tip it towards the light for a closer look. */
  glassblower: bake(2.4, (t, i) => {
    const lift = keys([[0, 0], [4, -0.12], [11, 1, 'out'], [17, 1], [24, -0.06], [28, 0]])(i);
    const tilt = keys([[0, 0], [6, -0.6], [14, 4.8], [17, 4.8], [24, -0.4], [28, 0]])(i);
    return {
      faceX: 3 * lift, faceY: -2 * lift,
      parts: { [part('glassblower', 'front_pipe')]: { about: [214, 158], y: -9 * lift, rot: tilt } },
    };
  }),

  /** The loaf rises once. The baker sinks under its weight and springs back. */
  baker: bake(2.3, (t, i) => {
    const rise = keys([[0, 0], [4, -0.12], [15, 1, 'out'], [18, 1], [22, -0.08], [26, 0]])(i);
    const weight = keys([[2, 0], [16, 1], [18, 1], [23, -0.12], [26, 0]])(i);
    return {
      ...stretch(1 - 0.042 * weight),
      face: i === 18 || i === 19 ? 'blink' : 'inherit',
      parts: { [part('baker', 'front_loaf')]: { about: [125, 65], sy: 1 + 0.28 * rise, sx: 1 + 0.095 * rise } },
    };
  }),

  /** Offer the cup, keeping it level as the host gives a small bow. */
  tea: bake(2.5, (t, i) => {
    const offer = keys([[0, 0], [4, -0.12], [12, 1, 'out'], [19, 1], [27, 0]])(i);
    const bow = keys([[4, 0], [13, 1], [16, 1], [24, 0]])(i);
    return {
      rot: -4 * bow, pivotY: MID,
      ...stretch(1 - 0.03 * bow),
      face: i >= 13 && i <= 15 ? 'blink' : 'inherit',
      parts: { [part('tea', 'front_cup')]: { x: -9 * offer, y: 4 * bow, rot: 4 * bow } },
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

  /** The stem springs up and tips the cap to puff spores from under its left rim. */
  mushroom: bake(2.5, (t, i) => {
    const spring = keys([[0, 0], [6, -0.42], [10, 1, 'out'], [15, 0.65], [19, -0.16], [23, 0.07], [28, 0]])(i);
    const tilt = keys([[0, 0], [7, -2], [11, 8, 'out'], [16, 5], [20, -2], [25, 0.6], [29, 0]])(i);
    return {
      face: i === 9 || i === 10 ? 'blink' : 'inherit',
      parts: {
        [part('mushroom', 'front_stem')]: { about: [124, 74], sy: 1 + 0.4 * spring },
        [part('mushroom', 'front_cap')]: { about: [124, 54], y: -8 * spring, rot: tilt },
      },
      marks: [fly('dust', HEAD, t, 0.75, 1, -70, -6, -25, 20, { s0: 0.22, s1: 0.46, arc: -6, rot: -22, behind: true })],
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

  /** A pair of blows on the near edge. The handle swings towards us, seen end-on at contact. */
  blacksmith: bake(2.4, (t, i) => {
    const hammer = part('blacksmith', 'front_hammer');
    const handle = part('blacksmith', 'front_handle');
    const lift = keys([[0, 0], [2, -0.18], [5, 1, 'out'], [6, 1], [8, 0], [13, 0.82, 'out'], [14, 0.82], [16, 0], [21, 0.38, 'out'], [25, -0.12], [28, 0]])(i);
    const age = i - (i < 16 ? 8 : 16);
    const blow = age === 0 || age === 1;
    const turn = keys([[6, 0], [7, 1], [10, 1], [12, 0], [14, 0], [15, 1], [18, 1], [21, 0]])(i);
    const dip = keys([[0, 0], [6, -0.03], [8, 0.06, 'in'], [13, -0.02, 'out'], [14, -0.02], [16, 0.06, 'in'], [21, -0.02, 'out'], [28, 0]])(i);
    // The lower corner of the striking face lands on the anvil. Cast from that same
    // corner at full compression so the sparks stay put as the kid springs back.
    const head = { about: [163, 95], x: 9, y: 78, sx: 0.86, sy: 0.56, rot: -6 };
    const rise = -17 * lift;
    const pose = {
      sy: 1 - dip, face: blow ? 'blink' : 'inherit',
      parts: {
        [handle]: blow ? { about: [213, 120], x: -7, y: 45, rot: -43, sy: 0.255 }
          : { y: rise, about: [213, 166], sy: 1 - 0.32 * turn, rot: 5 * turn },
        [hammer]: blow ? head
          : { about: [163, 95], x: 33 * turn, y: rise + 23 * turn, sx: 1 - 0.44 * turn, sy: 1 - 0.14 * turn },
      },
    };
    const edge = onPart({ sy: 0.94, parts: { [hammer]: head } }, hammer, ...head.about);
    pose.marks = [
      cast('spark', edge, age, 6, -75, 27, { size: 0.68, grow: -0.26, arc: 13, spin: 70 }),
      cast('spark', edge, age, 5, 67, -34, { size: 0.56, grow: -0.22, spin: -60 }),
    ];
    return pose;
  }),

  /** Sweep the light across the horizon and back, foreshortening it behind the lantern. */
  lighthouse: bake(2.8, (t, i) => {
    const reach = keys([[0, 1], [4, 0.94], [15, -0.88], [19, -0.88], [31, 1]])(i);
    // Tuck the foreshortened beam inside the lantern so filtering cannot smear it above the roof.
    const height = Math.min(1, 0.15 + 2 * Math.abs(reach));
    return {
      faceX: 2 * (1 - reach),
      parts: { [part('lighthouse', 'front_beam')]: { about: [135, 35], sx: reach, sy: height } },
    };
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
