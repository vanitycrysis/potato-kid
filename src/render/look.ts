import type { Vec2 } from '../content/artData';

/**
 * Where a face goes: the clip's offset plus a greeting's glance, no further left or up than the
 * body allows this face (`lookMin` in the rig), so no eye runs into the outline. Fills `out`.
 */
export function heldLook(look: Readonly<Vec2>, glance: number, min: Readonly<Vec2> | undefined, out: Vec2): Vec2 {
  out[0] = look[0] + glance;
  out[1] = look[1];
  if (min) {
    out[0] = Math.max(out[0], min[0]);
    out[1] = Math.max(out[1], min[1]);
  }
  return out;
}
