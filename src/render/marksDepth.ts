/** What sorting needs of a kid on the map: where its feet are drawn, and its depth there. */
export interface Standing {
  x: number;
  y: number;
  zIndex: number;
}

/**
 * How deep a kid's marks from behind it (a sleeper's rising z's) are drawn. They climb past the
 * crown, onto whoever stands behind, and kids lower on the map draw over those above them: so
 * they go under every kid within `reach` behind this one, and never cross a face (D-045).
 * Scenery further back than those kids stays behind the marks.
 */
export function marksDepth(self: Standing, others: readonly Standing[], reach: number): number {
  let depth = self.zIndex;
  for (const o of others) {
    const back = self.y - o.y;
    if (back >= 0 && back < reach && Math.abs(o.x - self.x) < reach && o.zIndex < depth) depth = o.zIndex;
  }
  return depth - 0.01;
}
