import { bake, keys } from './lib.mjs';
import { MID, part } from './habit-kit.mjs';
import { cast, onPart } from './placement.mjs';

export const weatherHabits = {
  // Offer the larger end first. The left tip only swings down, away from the smile.
  watermelon: bake(2.25, (_, i) => {
    const offer = keys([[0, 0], [5, 0.12], [12, 1, 'out'], [17, 1], [23, 0.04], [26, 0]])(i);
    const lean = keys([[0, 0], [5, 2], [12, -4], [17, -4], [23, 1], [26, 0]])(i);
    return {
      rot: lean, pivotY: MID,
      face: i === 14 || i === 15 ? 'blink' : 'inherit',
      parts: { [part('watermelon', 'front_slice')]: { rot: -12 * offer, x: -5 * offer, y: 2 * offer } },
    };
  }),

  // Bend the stalk into the breeze. The two tufts take a little longer to drift back.
  dandelion: bake(2.5, (_, i) => {
    const bend = keys([[0, 0], [5, -2], [11, 7, 'out'], [17, 4], [23, -1], [29, 0]])(i);
    const drift = keys([[0, 0], [6, -4], [15, 6], [20, 5], [29, 0]])(i);
    return {
      rot: -bend * 0.35, pivotY: MID,
      face: i >= 9 && i <= 11 ? 'blink' : 'inherit',
      parts: {
        [part('dandelion', 'front_clock')]: { rot: bend * 0.45 },
        [part('dandelion', 'front_fluff')]: { x: bend, rot: bend, about: [180, 57] },
        [part('dandelion', 'front_seeds')]: { x: drift, y: -drift, rot: 2 * drift, about: [223, 38] },
      },
    };
  }),

  // Pour a drop from the long back brim.
  raincoat: bake(2.25, (_, i) => {
    const hat = part('raincoat', 'front_sou_wester');
    const tip = keys([[0, 0], [5, 0.2], [10, -1, 'out'], [14, -0.9], [21, 0.09], [26, 0]])(i);
    // The resting left hand tracks the outside of the cheek, even on the bean.
    const drop = cast('drop', ['hand_left', -22, -56], i - 10, 12, -1, 103, { size: 0.47, arc: 16 });
    return {
      rot: 4 * tip, pivotY: MID, parts: { [hat]: { rot: 10 * tip, x: 12 * tip } },
      face: i >= 9 && i <= 11 ? 'blink' : 'inherit',
      marks: drop ? [{ ...drop, behind: true }] : [],
    };
  }),

  // Sweep the pool of light down to the toes of a passing snail.
  flashlight: bake(2.5, (_, i) => {
    const sweep = keys([[0, 0], [5, -0.09], [14, 1], [18, 1], [25, -0.04], [29, 0]])(i);
    const torch = { rot: 26 * sweep, x: -20 * sweep, y: 2 * sweep };
    return {
      rot: 2.4 * sweep, pivotY: MID,
      face: i === 19 || i === 20 ? 'blink' : 'inherit',
      parts: { [part('flashlight', 'back_beam')]: torch, [part('flashlight', 'front_torch')]: torch },
    };
  }),

  // Tip the wet paints to the light. A single glint travels from red to violet.
  paintbox: bake(2.5, (_, i) => {
    const box = part('paintbox', 'front_paints');
    const tilt = keys([[0, 0], [5, -0.25], [10, 1], [21, 1], [26, -0.1], [29, 0]])(i);
    const pose = { sy: 1 + tilt * 0.035, parts: { [box]: { sy: 1 + tilt * 0.105, about: [128, 224] } } };
    const x = keys([[8, 53], [22, 203, 'linear']])(i);
    return {
      ...pose, face: i === 23 || i === 24 ? 'blink' : 'inherit',
      marks: [cast('spark', onPart(pose, box, x, 181), i - 8, 15, 0, 0, { size: 0.54, spin: 140 })],
    };
  }),

  // Snuggle down, pull up the patchwork and let it settle with a sleepy breath.
  quilt: bake(3, (_, i) => {
    const tuck = keys([[0, 0], [5, -0.18], [12, 1], [24, 0.95], [31, -0.06], [35, 0]])(i);
    return {
      sy: 1 - 0.075 * tuck,
      face: i >= 10 && i <= 26 ? 'asleep' : i === 9 || i === 27 ? 'blink' : 'inherit',
      parts: { [part('quilt', 'front_patchwork')]: { sy: 1 + 0.045 * tuck, about: [128, 224] } },
    };
  }),
};
