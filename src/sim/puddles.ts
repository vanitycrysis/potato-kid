import type { World } from './world';

// Kids and puddles (D-130): while water stands on the paths, a kid that walks by a free puddle goes
// and jumps in it for a few seconds. It draws nothing from the game's random streams and is not
// saved: a game opened again has kids that have yet to find their puddle.

/** How near a kid notices one, how near its middle it stops, in world units. */
const NOTICE = 600;
const IN = 20;
/** It gives up on one it can't reach after walking this long, plays for so long, and then leaves them be, in seconds. */
const TRY = 14;
const PLAY = 7.5;
const ENOUGH = 75;

export class Puddles {
  /** What each kid is at: on its way to a puddle, or past it for a while. */
  private readonly at = new Map<number, { spot: number | null; left: number; playing?: boolean }>();

  constructor(private readonly spots: readonly { x: number; y: number }[]) {}

  /** One step, before the kids walk. `wet`: whether there are puddles now. */
  step(world: World, wet: boolean, dt: number): void {
    if (!wet) return this.at.clear();
    const resting = new Set(world.kids.filter((k) => k.activity.kind !== 'walk').map((k) => k.id));
    for (const [id, a] of this.at) {
      // A rest on the way there doesn't count.
      if (a.spot !== null && !a.playing && resting.has(id)) continue;
      a.left -= dt;
      if (a.left > 0) continue;
      if (a.spot === null) this.at.delete(id);
      else this.at.set(id, { spot: null, left: ENOUGH });
    }
    const taken = new Set([...this.at.values()].map((a) => a.spot));
    for (const kid of world.kids) {
      if (kid.held || kid.activity.kind !== 'walk') continue;
      const reach = (s: { x: number; y: number }) => Math.hypot(s.x - kid.x, s.y - kid.y);
      let a = this.at.get(kid.id);
      if (!a) {
        let best = -1;
        this.spots.forEach((s, i) => {
          if (!taken.has(i) && reach(s) < NOTICE && (best < 0 || reach(s) < reach(this.spots[best]!)) && !world.kids.some((k) => k !== kid && Math.hypot(k.x - s.x, k.y - s.y) < 110)) best = i;
        });
        if (best < 0) continue;
        this.at.set(kid.id, (a = { spot: best, left: TRY }));
        taken.add(best);
      }
      if (a.spot === null) continue;
      const s = this.spots[a.spot]!;
      if (reach(s) < IN) {
        kid.activity = { kind: 'pause', left: PLAY };
        // The puddle is its own until it walks on.
        a.left = PLAY;
        a.playing = true;
      } else kid.heading = Math.atan2(s.y - kid.y, s.x - kid.x);
    }
  }
}
