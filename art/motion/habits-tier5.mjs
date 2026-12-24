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

  /** Stretch up and bloom along the arch, from the crown to the right post. */
  botanical_garden: bake(3, (t, i) => {
    const arch = part('botanical_garden', 'back_trellis');
    const rise = keys([[0, 0], [4, -0.55], [11, 1, 'out'], [24, 1], [34, 0]])(i);
    const pose = {
      sy: 1 + 0.025 * rise,
      parts: { [arch]: { y: -4 * rise } },
    };
    pose.marks = [[7, 123, 28], [12, 181, 31], [17, 214, 68]].map(([start, x, y], n) => {
      const s = keys([[start, 0], [start + 5, 0.9, 'back'], [24 + n, 0.9], [31 + n, 0]])(i);
      return s > 0.2 && mark('bloom', ...onPart(pose, arch, x, y), { s, rot: n * 24 - 20 * s });
    });
    return pose;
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

  /** A swell lifts the water against the piles. The anchor swings on its pin. */
  harbor: bake(3, (t, i) => {
    const swell = keys([[0, 0], [5, -0.24], [13, 1], [22, -0.16], [28, 0.18], [35, 0]])(i);
    const swing = keys([[0, 0], [6, -4], [15, 22], [24, -4], [30, 4], [35, 0]])(i);
    return {
      parts: {
        [part('harbor', 'front_water')]: { about: [128, 225], sy: 1 + 0.3 * swell },
        [part('harbor', 'front_anchor')]: { about: [209, 151], rot: swing },
      },
    };
  }),

  /** Four level cars on a Ferris wheel. Slow down for the last view from the top.
   * The hanger pins follow the rim, slightly inset vertically for clearance over the platform. */
  sky_fair: bake(3, (t, i) => {
    const turn = keys([[0, 0], [3, 19.3, 'in'], [24, 289.3, 'linear'], [28, 315, 'out'],
      [29, 315], [35, 360]])(i);
    const parts = { [part('sky_fair', 'front_wheel')]: { about: [128, 115], rot: turn } };
    ['rose', 'gold', 'blue', 'red'].forEach((colour, n) => {
      const a = (n + 0.5) * Math.PI / 2;
      const b = a + turn * Math.PI / 180;
      parts[part('sky_fair', 'front_' + colour)] = {
        x: 89 * (Math.sin(b) - Math.sin(a)), y: 85 * (Math.cos(a) - Math.cos(b)),
      };
    });
    return { parts };
  }),

  /** Sound the alarm. The mounted ring winds back and snaps through a quarter turn. */
  rescue_station: bake(2.5, (t, i) => {
    const ring = part('rescue_station', 'front_ring');
    const alert = keys([[0, 0], [5, -1], [10, 1, 'out'], [17, 0.65], [26, 0]])(i);
    const turn = keys([[0, 0], [5, -16], [12, 103], [16, 84], [20, 92], [25, 90]])(i);
    const pose = {
      sy: 1 + 0.026 * alert,
      parts: { [ring]: { rot: turn } },
    };
    const [anchor, x, y] = onPart(pose, ring, 128, 55);
    const k = Math.max(span(i, 9, 6), span(i, 17, 6));
    if (k >= 0) {
      pose.marks = [-1, 1].map(side =>
        mark('tick', anchor, x + side * (59 + 26 * k), y - 23 - 6 * k,
          { s: 0.74 + 0.2 * k, rot: -side * 21, a: 1 - k * k }));
    }
    return pose;
  }),

  /** The statue holds still. Its dove turns to look the other way, then back.
   * Three drawings share the point just inside the post. At rest the two
   * foreshortened views sit under the post at one eighth their display size. */
  sculpture_park: bake(2.75, (t, i) => {
    const yaw = keys([[0, 0], [2, 0], [7, 90], [8, 90], [13, 180], [18, 180], [30, 0]])(i);
    const side = yaw > 90 ? -1 : 1;
    const angle = Math.min(yaw, 180 - yaw);
    const profile = angle < 32;
    const quarter = !profile && angle < 76;
    const end = !profile && !quarter;
    const width = Math.cos(angle * Math.PI / 180);
    return {
      parts: {
        [part('sculpture_park', 'front_bird')]: {
          about: [128, 66], sx: profile ? side * width : 0.125, sy: profile ? 1 : 0.125,
        },
        [part('sculpture_park', 'front_quarter')]: {
          about: [128, 146], sx: quarter ? side * (6.4 + 2.4 * width) : 1, sy: quarter ? 8 : 1,
        },
        [part('sculpture_park', 'front_breast')]: {
          about: [128, 146], sx: end ? 8 : 1, sy: end ? 8 : 1,
        },
      },
    };
  }),

  /** The rotor is seen from below. Project both spars onto the same ellipse,
   * a quarter turn apart, so they share one axle and clear the face. */
  windmill: bake(3, (t, i) => {
    const turn = keys([[0, 0], [2, -4], [7, 28.5, 'in'], [30, 327.5, 'linear'], [35, 360, 'out']])(i);
    const pair = (sign) => {
      const rad = Math.PI / 180;
      const tilt = 22 * rad; // Angle of the two drawn spars at rest.
      const angle = (turn + sign * 45) * rad;
      const x = Math.SQRT2 * Math.cos(tilt) * Math.cos(angle);
      const y = Math.SQRT2 * Math.sin(tilt) * Math.sin(angle);
      const s = Math.hypot(x, y);
      return { about: [128, 56], rot: Math.atan2(y, x) / rad - sign * tilt / rad, sx: s, sy: s };
    };
    return {
      parts: {
        [part('windmill', 'front_sails')]: pair(1),
        [part('windmill', 'front_crossbar')]: pair(-1),
      },
    };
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
