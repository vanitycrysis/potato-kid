// Marks live outside the rig in KidRigView. Project a point on the drawing through
// the same transforms at bake time, including the rotation about the feet.
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { mark } from './habit-kit.mjs';

const rig = JSON.parse(readFileSync(new URL('../data/kid_rig_v2.json', import.meta.url), 'utf8'));
const components = new Map(Object.values(rig.costumes).flatMap(c => c.components.map(p => [p.asset, p])));

function turn({ x = 0, y = 0, sx = 1, sy = 1, rot = 0, pivotY = 0 }, u, v) {
  const a = rot * Math.PI / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x + c * sx * u - s * (sy * v + pivotY), y + s * sx * u + c * sy * v];
}

/** Absolute canvas position for a point on a wild kid. */
export function project(pose, x, y) {
  const [gx, gy] = rig.groundAnchor;
  const [dx, dy] = turn(pose, x - gx, y - gy);
  return [undefined, gx + dx, gy + dy];
}

/**
 * Source SVG point on a standing costume part, relative to its own attachment.
 * A clip has just one offset for all bodies. Centre the range of fitted offsets
 * on each axis to minimise the worst error (exact for a common fit with no lean).
 */
export function onPart(pose, asset, x, y) {
  const { attachTo, sourcePivot: [px, py], fitByBody } = components.get(asset);
  const delta = pose.parts?.[asset] ?? {};
  const [cx, cy] = delta.about ?? [px, py];
  const points = Object.entries(rig.bodies).map(([id, body]) => {
    const [ax, ay] = body.frames.stand.attachments[attachTo].position;
    const [fx, fy] = fitByBody[id] ?? [1, 1];
    const [u, v] = turn(delta, (x - cx) * fx, (y - cy) * fy);
    const [, mx, my] = project(pose, ax + (cx - px) * fx + u, ay + (cy - py) * fy + v);
    return [mx - ax, my - ay];
  });
  const middle = values => (Math.min(...values) + Math.max(...values)) / 2;
  return [attachTo, middle(points.map(p => p[0])), middle(points.map(p => p[1]))];
}

/** Start on the actual release frame. The origin stays fixed once the mark is free. */
export function cast(name, [anchor, x, y], age, frames, dx, dy, { size = 0.5, grow = 0, arc = 0, angle = 0, spin = 0 } = {}) {
  if (age < 0 || age >= frames) return null;
  const k = age / frames;
  return mark(name, anchor, x + dx * k, y + dy * k - 4 * arc * k * (1 - k), {
    s: size + grow * k, rot: angle + spin * k, a: Math.min(1, (1 - k) * 3),
  });
}
