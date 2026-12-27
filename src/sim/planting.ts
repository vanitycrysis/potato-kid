import type { KidId } from '../content/types';
import { letDown, returnToMap, type SimContext } from './context';
import type { Command, GameEvent, PlantedKid, Plot, PlotWaiting, RejectReason, Sprout } from './game';
import type { Kid } from './world';

// Planting (D-061): kids go into a plot, the player starts it, it grows, and a tap brings its
// kid up at the Garden outlet. The game keeps the state; this module has the rules.

/**
 * Whether a kid's happiness counts in planting (D-056): a food's does, a decoration's small one
 * doesn't (D-090). Previews, cards and the seed all ask this.
 */
export function plantsHappy(kid: { happy?: { small?: true } }): boolean {
  return !!kid.happy && !kid.happy.small;
}

export class Planting {
  /** Ready plots that couldn't sprout at their last tap, and why. */
  private readonly waits = new Map<number, PlotWaiting>();
  private readonly tiers: ReadonlyMap<KidId, number>;

  constructor(private readonly ctx: SimContext) {
    this.tiers = new Map(ctx.content.kids.map((k) => [k.id, k.tier]));
  }

  /**
   * Started seeds grow; a ready one waits, as long as it takes, for the player to tap it
   * (D-088). A plot no longer ready forgets why its last tap was refused, and so does one
   * whose kid would now find a clear spot: it says so without coming up (§27.6; Codex
   * review, #115).
   */
  advance(dt: number): void {
    const grow = this.ctx.content.balance.planting.growSeconds;
    this.ctx.state.plots.forEach((plot, i) => {
      if (plot.seed?.sprout) plot.seed.grown = Math.min(grow, plot.seed.grown + dt);
      if (!this.ready(plot)) this.waits.delete(i);
      else if (this.waits.has(i) && this.ctx.newbornFits(plot.seed!.sprout!.type)) this.waits.delete(i);
    });
  }

  /** A started seed that has grown its full time: its kid comes up when the plot is tapped (D-088). */
  ready(plot: Plot): boolean {
    return !!plot.seed?.sprout && plot.seed.grown >= this.ctx.content.balance.planting.growSeconds;
  }

  /**
   * The player taps a ready plot (D-088): its kid comes up at the Garden outlet. A full map
   * doesn't stop it (D-084): a map of kids that can't fuse would otherwise be stuck for good.
   * Without a clear spot by the Garden it is refused, and the plot says why until it works.
   */
  harvest(index: number, events: GameEvent[]): void {
    const reject = (reason: RejectReason) => void events.push({ type: 'rejected', command: 'harvest', reason });
    const plot = this.ctx.state.plots[index];
    if (!plot?.seed) return reject('gone');
    if (!this.ready(plot)) return reject('notReady');
    if (!this.sproutFrom(index, events)) {
      this.waits.set(index, 'noRoom');
      return reject('noRoom');
    }
    this.waits.delete(index);
  }

  /** A ready plot's kid comes up at the outlet; the plot empties. Null if no spot. */
  private sproutFrom(index: number, events: GameEvent[]): Kid | null {
    const plot = this.ctx.state.plots[index]!;
    const sprout = plot.seed!.sprout!;
    const kid = this.ctx.sproutAtOutlet(sprout.type, events);
    if (!kid) return null;
    plot.seed = null;
    for (const e of events) if (e.type === 'spawned' && e.kid === kid) e.plot = index;
    return kid;
  }

  /** Why plot `i` is ready but its last tap brought nothing up; null if it isn't waiting. */
  waiting(i: number): PlotWaiting | null {
    return this.waits.get(i) ?? null;
  }

  /** Materials to unlock the next plot, or null when every plot is unlocked. */
  get unlockCost(): number | null {
    const p = this.ctx.content.balance.planting;
    const n = this.ctx.state.plots.length;
    if (n >= p.maxPlots) return null;
    return Math.ceil(p.unlockCostBase * p.unlockCostGrowth ** (n - p.startPlots));
  }

  /** Starts a filled plot: what it will bring up is rolled now. */
  start(index: number, events: GameEvent[]): void {
    const seed = this.ctx.state.plots[index]?.seed;
    const reason: RejectReason | null = !seed || seed.sprout ? 'plotsBusy' : seed.planted.length < this.ctx.content.balance.planting.minKids ? 'tooFewKids' : null;
    if (reason || !seed) {
      events.push({ type: 'rejected', command: 'startGrowing', reason: reason ?? 'plotsBusy' });
      return;
    }
    const { trail } = this.ctx.state;
    seed.sprout = this.rollSprout(seed.planted);
    if (trail.seeds > 0) {
      trail.seeds--;
      seed.lucky = true;
    }
    events.push({ type: 'growing', plot: index });
  }

  /**
   * The chances a seed of these kids sprouts a special (D-063) and a rare (D-062) (D-061):
   * from the floor (minKids kids, all below tier 3) to the ceiling (maxKids kids of tier 5
   * or above), at x = the average of a count factor and a tier factor, each clamped to 0..1.
   * `lucky`: with a lucky seed from the trail (D-131); if not said, whether one waits for the next plot.
   */
  oddsFor(planted: readonly (KidId | Pick<PlantedKid, 'type' | 'happy'>)[], lucky = this.ctx.state.trail.seeds > 0): { special: number; rare: number } {
    const p = this.ctx.content.balance.planting;
    const n = planted.length;
    // A kid happy when added counts one tier higher; the curve's caps still hold (D-056, §15.3).
    const tierOf = (k: KidId | Pick<PlantedKid, 'type' | 'happy'>) => (typeof k === 'string' ? (this.tiers.get(k) ?? 1) : (this.tiers.get(k.type) ?? 1) + (k.happy ? 1 : 0));
    const meanTier = n ? planted.reduce((t, k) => t + tierOf(k), 0) / n : 1;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const x = (clamp((n - p.minKids) / Math.max(1, p.maxKids - p.minKids)) + clamp((meanTier - 2) / 3)) / 2;
    const at = ([lo, hi]: readonly [number, number]) => lo + (hi - lo) * x;
    const more = lucky ? this.ctx.content.trail?.rules.seed : undefined;
    return { special: at(p.specialOdds) + (more?.special ?? 0), rare: at(p.rareOdds) + (more?.rare ?? 0) };
  }

  /**
   * What a seed sprouts (D-061): a random Garden kid; a special (D-063) at its chance, and,
   * independently, a rare kid (D-072) at its own. If both hit, the rare wins: the rarer roll.
   * A roll with no kids of its kind in the content gives nothing. Both chances are always
   * rolled, then the type, on the spawn stream, so saves replay it.
   */
  private rollSprout(kids: readonly PlantedKid[]): Sprout {
    const odds = this.oddsFor(kids);
    const specials = this.ctx.content.kids.filter((k) => k.special && !k.found);
    const rares = this.ctx.content.kids.filter((k) => k.rare);
    const special = this.ctx.spawnRng.next() < odds.special && specials.length > 0;
    const rare = this.ctx.spawnRng.next() < odds.rare && rares.length > 0;
    const pick = <T>(list: readonly T[]) => list[Math.floor(this.ctx.spawnRng.next() * list.length)]!;
    return { type: rare ? pick(rares).id : special ? pick(specials).id : this.ctx.rollSpawnType() };
  }

  /**
   * Planting (D-061), all or none. Refused if a kid is gone (`gone`), if no plot takes kids
   * (`plotFull` when filled plots only wait to be started, else `plotsBusy`), or if the plot is
   * growing (`plotsBusy`) or lacks the spaces (`plotFull`). Refused kids are put down clear of
   * recipe partners, with a newborn's grace: a refusal never fuses (GUI_MVP §15.1; Codex
   * review, PR #72).
   */
  plant(c: Extract<Command, { type: 'plant' }>, events: GameEvent[]): void {
    const world = this.ctx.state.world;
    const max = this.ctx.content.balance.planting.maxKids;
    const kids = c.kidIds.map((id) => world.kids.find((k) => k.id === id));
    const plot = c.plot ?? this.plotForDrop();
    const target = plot === null ? undefined : this.ctx.state.plots[plot];
    const filled = target?.seed?.planted.length ?? 0;
    const reason: RejectReason | null = kids.some((k) => !k)
      ? 'gone'
      : new Set(c.kidIds).size !== c.kidIds.length || c.kidIds.length === 0
        ? 'gone'
        : kids.some((k) => this.ctx.content.kids.find((d) => d.id === k!.type)?.found)
          ? 'onlyOne'
          : plot === null || !target
          ? this.ctx.state.plots.some((p) => p.seed && !p.seed.sprout) ? 'plotFull' : 'plotsBusy'
          : target.seed?.sprout
            ? 'plotsBusy'
            : filled + c.kidIds.length > max
              ? 'plotFull'
              : null;
    if (reason || plot === null || !target) {
      // "Release to keep this kid": it can't fuse for a newborn's grace either, so a
      // partner walking up later this step can't take it (Codex review, PR #72).
      for (const kid of kids) if (kid) letDown(this.ctx, kid);
      events.push({ type: 'rejected', command: 'plant', reason: reason ?? 'plotsBusy' });
      return;
    }
    for (const kid of kids as Kid[]) {
      world.kids.splice(world.kids.indexOf(kid), 1);
      // Whether it was happy stays with the seed for good (D-056). Its name and what is left
      // of its happiness come back with it if it is taken out (D-074).
      const snapshot: PlantedKid = {
        id: kid.id,
        type: kid.type,
        look: { ...kid.look },
        ...(kid.name ? { name: kid.name } : {}),
        // A decoration's small happiness doesn't count, and doesn't come along (D-090).
        ...(plantsHappy(kid) ? { happy: true, happiness: { ...kid.happy! } } : {}),
      };
      if (target.seed) target.seed.planted.push(snapshot);
      else target.seed = { planted: [snapshot], sprout: null, grown: 0 };
      events.push({ type: 'planted', kid, plot, count: target.seed.planted.length });
    }
  }

  /**
   * Taking kids back out of a plot (D-074), all or none: one kid from a plot still filling
   * (`unplant`), or every kid in a filling or growing plot (`emptyPlot`), which loses the
   * growing time. Refused if the plot or kid is gone (`gone`), if the plot is growing and only
   * one kid was asked for (`plotsBusy`), if its sprout is ready (`ready`), if the map hasn't
   * room for them all (`full`), or if a kid finds no free spot by the Garden or none clear of
   * recipe partners (`noRoom`). They come back by the Garden outlet with their id, look, name
   * and remaining happiness, clear of recipe partners and with a newborn's grace, so they never
   * fuse on the way back.
   */
  unplant(c: Extract<Command, { type: 'unplant' | 'emptyPlot' }>, events: GameEvent[]): void {
    const reject = (reason: RejectReason): void => {
      events.push({ type: 'rejected', command: c.type, reason });
    };
    const seed = this.ctx.state.plots[c.plot]?.seed;
    if (!seed) return reject('gone');
    if (seed.sprout && seed.grown >= this.ctx.content.balance.planting.growSeconds) return reject('ready');
    if (c.type === 'unplant' && seed.sprout) return reject('plotsBusy');
    const leaving = c.type === 'unplant' ? seed.planted.filter((k) => k.id === c.kidId) : [...seed.planted];
    if (leaving.length === 0) return reject('gone');
    const back = returnToMap(this.ctx, leaving);
    if (typeof back === 'string') return reject(back);
    const ids = new Set(leaving.map((k) => k.id));
    seed.planted = seed.planted.filter((k) => !ids.has(k.id));
    if (seed.planted.length === 0) this.ctx.state.plots[c.plot]!.seed = null;
    const left = this.ctx.state.plots[c.plot]!.seed?.planted.length ?? 0;
    for (const kid of back) events.push({ type: 'unplanted', kid, plot: c.plot, count: left });
  }

  /** The plot a dragged kid goes into: the one still filling with room, else the lowest empty; null if none. */
  plotForDrop(): number | null {
    const max = this.ctx.content.balance.planting.maxKids;
    const filling = this.ctx.state.plots.findIndex((p) => p.seed && !p.seed.sprout && p.seed.planted.length < max);
    if (filling >= 0) return filling;
    const empty = this.ctx.state.plots.findIndex((p) => !p.seed);
    return empty >= 0 ? empty : null;
  }
}
