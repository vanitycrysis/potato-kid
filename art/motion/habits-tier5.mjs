// Habits of the tier 5 kids, D-099 (Wizard is in habits.mjs). See habits.mjs for how habits
// are written.
import { cast, onPart } from './placement.mjs';
import { fly, mark, MID, part, shake, span, stretch, HEAD } from './habit-kit.mjs';
import { bake, clamp01, keys } from './lib.mjs';

export const tier5 = {
  /** A marching cadence. Each side of the drum gives under its beat, then rebounds. */
  festival: bake(2.75, (t, i) => {
    const drum = part('festival', 'front_drum');
    const beats = [5, 10, 13, 20];
    const play = frame => {
      let tilt = 0;
      let press = 0;
      beats.forEach((start, n) => {
        const impulse = keys([[-3, 0], [-2, -0.25], [0, 1, 'in'], [2, -0.25, 'out'], [4, 0]])(frame - start);
        press += impulse;
        tilt += impulse * (n % 2 ? 1 : -1);
      });
      return {
        sy: 1 - 0.048 * press,
        parts: {
          [drum]: { rot: 4 * tilt, sy: 1 - 0.18 * press, y: 3 * press },
          [part('festival', 'back_pennants')]: { rot: -2 * tilt },
        },
      };
    };
    const pose = play(i);
    pose.marks = beats.map((start, n) => {
      const side = n % 2 ? 1 : -1;
      // Leave room for the squat body's arm and the full width of the note.
      const [anchor, , y] = onPart(play(start), drum, 128 + 80 * side, 164);
      return cast('note', [anchor, 124 * side, y - 10], i - start, 10, 7 * side, -72,
        { size: 0.77, grow: 0.28, spin: 23 * side });
    });
    return pose;
  }),

  /** Sweep the slot, stop on a star, then lower the tube. */
  observatory: bake(3, (t, i) => {
    const angle = keys([[0, 0], [7, 14], [15, -6, 'out'], [18, -3], [25, -3], [34, 0]])(i);
    const found = span(i, 15, 13);
    const scope = part('observatory', 'front_telescope');
    const pose = {
      faceY: angle * 0.22,
      parts: { [scope]: { about: [146, 62], rot: angle } },
    };
    const [, x, y] = onPart(pose, scope, 218, 34);
    pose.marks = [found >= 0 && mark('star', HEAD, x + 32, y - 14,
      { s: 0.25 + 0.56 * clamp01(found / 0.25), a: Math.min(1, (1 - found) * 4), rot: 28 * found })];
    return pose;
  }),

  /** Turn the specimen aside to read its tag, then fan the blade open. */
  botanical_garden: bake(2.5, (t, i) => {
    const show = keys([[0, 0], [7, -1], [10, -1], [16, 0.26, 'out'], [21, -0.08], [29, 0]])(i);
    return {
      faceX: keys([[0, 0], [6, 4], [11, 4], [18, 0]])(i),
      parts: {
        [part('botanical_garden', 'front_plant')]: { about: [211, 154], sx: 1 + 0.22 * show, rot: -5 * show, y: 6 * show },
      },
    };
  }),

  /** Rock the crescent to sleep. The flower nods a beat behind it. */
  moon_garden: bake(3, (t, i) => {
    const swing = keys([[0, 0], [6, -1], [15, 1], [24, -0.58], [31, 0.18], [35, 0]]);
    const rock = swing(i);
    const nod = swing(i - 2) - rock;
    return {
      rot: 2 * rock, pivotY: MID, face: i >= 9 && i < 25 ? 'asleep' : 'inherit',
      parts: {
        [part('moon_garden', 'front_crescent')]: { about: [138, 65], rot: 9 * rock },
        [part('moon_garden', 'front_flower')]: { about: [138, 65], rot: 9 * rock + 14 * nod },
      },
      marks: [fly('spark', HEAD, t, 0.75, 1.3, 96, -19, 10, -39, { s0: 0.52, s1: 0.32, rot: 70 })],
    };
  }),

  /** Give the sponge a springy dip. The strawberry tips into the icing and rights itself. */
  patisserie: bake(2.5, (t, i) => {
    const dip = keys([[0, 0], [6, 1], [10, -0.45], [15, 0.3], [21, 0]])(i);
    const tip = keys([[1, 0], [7, -8], [12, 30], [17, -12], [22, 5], [28, 0]])(i);
    const cake = { about: [128, 89], sy: 1 - 0.17 * dip };
    return {
      ...stretch(1 - 0.037 * dip),
      parts: {
        [part('patisserie', 'front_cake')]: cake,
        [part('patisserie', 'front_cream')]: { about: [119, 46], y: 7 * dip, sy: 1 - 0.17 * dip },
        [part('patisserie', 'front_berry')]: { about: [153, 48], y: 7 * dip, rot: tip },
      },
    };
  }),

  /** Snow slides down the awning. A quick shake scatters two flakes off the edge. */
  winter_market: bake(2.5, (t, i) => {
    const snow = part('winter_market', 'front_snow');
    const stall = (frame) => {
      const slip = keys([[0, 0], [10, 1, 'in'], [12, 1], [15, -0.32], [19, 0.1], [24, 0]])(frame);
      return {
        sy: 1 - 0.04 * slip, x: shake(frame / 12, 1, 0.65, 2, 3),
        parts: { [snow]: { about: [128, 41], x: 13 * slip, rot: 4 * slip } },
      };
    };
    const pose = stall(i);
    pose.marks = [12, 15].map((start, n) =>
      cast('snow', onPart(stall(start), snow, 203 - 2 * n, 36), i - start, 13, 38 + 11 * n, 68,
        { size: 0.72 - 0.17 * n, arc: 47 + 5 * n, spin: 105 }));
    return pose;
  }),

  /** Heave up a wet anchor. The last drops fall from the two flukes in turn. */
  harbor: bake(2.75, (t, i) => {
    const anchor = part('harbor', 'front_anchor');
    const haul = frame => {
      const lift = keys([[0, 0], [6, -0.28], [14, 1, 'out'], [20, 0.9], [27, -0.1], [32, 0]])(frame);
      return {
        sy: 1 + 0.024 * lift, faceY: -2 * lift,
        parts: { [anchor]: { y: -12 * lift, about: [208, 159], rot: -2.5 * lift } },
      };
    };
    return {
      ...haul(i),
      marks: [[13, 166, 177], [18, 230, 163]].map(([start, x, y]) =>
        cast('drop', onPart(haul(start), anchor, x, y), i - start, 10, 0, 62,
          { size: 0.48, grow: 0.18, arc: 13 })),
    };
  }),

  /** Coast up to the lookout, linger for the view, then roll into the station.
   * Lift the whole stand just enough for the low car to clear the eyes.
   * Opposite cars match. Swap pairs on leaving the stop so the last frame is the exact resting pose. */
  sky_fair: bake(2.5, (t, i) => {
    const turn = keys([[0, 0], [4, 22.5, 'in'], [8, 67.5, 'linear'], [12, 90, 'out'],
      [17, 90], [21, 112.5, 'in'], [25, 157.5, 'linear'], [29, 180, 'out']])(i);
    const rotation = turn > 90 ? turn - 180 : turn;
    const parts = { [part('sky_fair', 'front_rim')]: { about: [187, 57], rot: rotation } };
    const angle = rotation * Math.PI / 180;
    ['north', 'east', 'south', 'west'].forEach((name, n) => {
      const a = (n - 1) * Math.PI / 2;
      const b = a + angle;
      parts[part('sky_fair', 'front_car_' + name)] = {
        x: 35.1 * (Math.cos(b) - Math.cos(a)), y: 28.55 * (Math.sin(b) - Math.sin(a)),
      };
    });
    const lift = keys([[0, 0], [6, 6], [23, 6], [29, 0]])(i);
    return lift ? { parts, hands: { hand_right: [0, -lift] } } : { parts };
  }),

  /** Test the handle with two little tugs before setting out. */
  rescue_station: bake(2.25, (t, i) => {
    const tug = keys([[0, 0], [5, -0.28], [8, 1, 'out'], [12, -0.2], [15, 0.8, 'out'], [21, -0.09], [26, 0]])(i);
    const lift = { about: [206, 155], rot: -8 * tug, y: -1.5 * tug };
    return {
      faceX: 3 * tug, faceY: 2 * tug,
      parts: {
        [part('rescue_station', 'front_case')]: lift,
      },
    };
  }),

  /** The kid freezes. The stone dove turns to greet a visitor, then turns back.
   * Park the two unused views behind the top block of the plinth. */
  sculpture_park: bake(2.75, (t, i) => {
    const yaw = keys([[0, 0], [2, 0], [8, 90], [9, 90], [15, 180], [20, 180], [30, 0]])(i);
    const angle = Math.min(yaw, 180 - yaw);
    const side = yaw > 90 ? -1 : 1;
    const view = angle < 33 ? 'dove' : angle < 74 ? 'turn' : 'front';
    const parts = {};
    for (const name of ['dove', 'turn', 'front']) {
      const profile = name === 'dove';
      const active = name === view;
      const scale = (active ? 1 : 0.15) * (profile ? 1 : 2);
      parts[part('sculpture_park', 'front_' + name)] = {
        about: [128, 65], y: profile || !active ? 0 : -11,
        sx: active ? side * scale * (profile ? 1 - angle / 250 : 1) : scale, sy: scale,
      };
    }
    return { parts };
  }),

  /** A breeze gathers, holds and dies away. Project the spar tips on an ellipse
   * so that the blades sweep past the door without dipping into the face. */
  windmill: bake(3, (t, i) => {
    const turn = keys([[0, 0], [9, 30, 'in'], [27, 152, 'linear'], [35, 180, 'out']])(i);
    const pair = (sign) => {
      const rad = Math.PI / 180;
      const tilt = 29 * rad;
      const angle = (turn + sign * 45) * rad;
      const x = Math.SQRT2 * Math.cos(tilt) * Math.cos(angle);
      const y = Math.SQRT2 * Math.sin(tilt) * Math.sin(angle);
      const s = Math.hypot(x, y);
      const bearing = Math.atan2(y, x) + (angle > Math.PI ? 2 * Math.PI : 0);
      return { about: [127, 50], rot: (bearing - sign * tilt) / rad, sx: s, sy: s };
    };
    return {
      parts: {
        [part('windmill', 'front_sails')]: pair(1),
        [part('windmill', 'front_crossbar')]: pair(-1),
      },
    };
  }),

  /** Turn the last tile edge-on, fit it back in its bed, then check the shine. */
  mosaic: bake(2.25, (t, i) => {
    const sun = part('mosaic', 'front_sun');
    const pose = {
      ...stretch(keys([[0, 1], [4, 0.97], [10, 1], [15, 0.97], [20, 1]])(i)),
      parts: { [sun]: {
        about: [128, 69],
        sx: keys([[0, 1], [4, 1], [8, 0.06], [11, 0.06], [15, 1]])(i),
        sy: keys([[0, 1], [4, 1], [9, 0.82], [15, 1]])(i),
      } },
    };
    const k = span(i, 16, 9);
    pose.marks = [k >= 0 && mark('spark', ...onPart(pose, sun, 117 + 22 * k, 70),
      { s: 0.49 * Math.sin(Math.PI * k), rot: 90 * k })];
    return pose;
  }),
};
