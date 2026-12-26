import type { Content, KidId } from '../content/types';
import type { GameEvent, GameState, PlantedKid } from './game';
import { clearSpotFor } from './offlineWander';
import type { Rng } from './rng';
import { isFree } from './space';
import { docked } from './visits';
import { addKid, type Box, type Kid, type Look, type Obstacle } from './world';

/** What planting, farming and feeding share with the game: its state, and the few things they ask of it. */
export interface SimContext {
  readonly content: Content;
  readonly state: GameState;
  readonly rng: Rng;
  /** The spawn stream: what comes up, never how it looks or walks. */
  readonly spawnRng: Rng;
  /** Kids the map holds now. */
  capacity: () => number;
  /** Whether these two fuse. */
  isRecipe: (a: Kid, b: Kid) => boolean;
  /** A look with its box from the current art. */
  lookWithBox: (look: Look, type?: KidId) => Look & { box: Box };
  /** The nearest free spot to the Garden outlet, or null. */
  spotAtOutlet: (box: Box) => { x: number; y: number } | null;
  /** Whether the next newborn, of this type, would find a spot by the outlet. */
  newbornFits: (type: KidId) => boolean;
  /** A sprout comes up at the outlet, or null without a spot. */
  sproutAtOutlet: (type: KidId, events: GameEvent[]) => Kid | null;
  rollSpawnType: () => KidId;
}

/** Moves a kid clear of its recipe partners, if there is a spot; whether there was. */
export function moveClear(ctx: SimContext, kid: Kid): boolean {
  const spot = clearSpotFor(ctx.state.world, kid, ctx.content.balance.body.touchSlack, ctx.isRecipe);
  if (!spot) return false;
  [kid.x, kid.y] = [spot.x, spot.y];
  return true;
}

/**
 * A bought field or plot takes its ground (GUI_MVP §22.2, D-125). Kids standing there move to the
 * nearest spot clear of scenery, other kids and recipe partners, never fusing; if one has nowhere
 * to go, nobody moves, the ground stays as it was, and this is false.
 */
export function takeGround(ctx: SimContext, ground: Obstacle): boolean {
  const world = ctx.state.world;
  const moved: { kid: Kid; x: number; y: number }[] = [];
  world.obstacles.push(ground);
  for (const kid of world.kids) {
    // A kid in a decoration sits inside its obstacles: it stays (Codex review round 3, #121).
    if (docked(kid) || isFree(world, kid.box, kid.x, kid.y, kid.id)) continue;
    const [x, y] = [kid.x, kid.y];
    if (!moveClear(ctx, kid)) {
      for (const m of moved) [m.kid.x, m.kid.y] = [m.x, m.y];
      world.obstacles.splice(world.obstacles.indexOf(ground), 1);
      return false;
    }
    moved.push({ kid, x, y });
  }
  // Moved kids get a newborn's grace, as from a refused planting: a partner walking up in this
  // same step can't take them (Codex review, #90).
  for (const m of moved) giveGrace(ctx, m.kid);
  return true;
}

/** A newborn's grace at least: until it ends, a partner walking up can't take the kid. */
export function giveGrace(ctx: SimContext, kid: Kid): void {
  kid.grace = Math.max(kid.grace, ctx.content.balance.spawn.newbornGraceSeconds);
}

/** A refused kid is let go where it is, clear of its partners: a refusal never fuses (GUI_MVP §15.1). */
export function letDown(ctx: SimContext, kid: Kid): void {
  kid.held = false;
  moveClear(ctx, kid);
  giveGrace(ctx, kid);
}

/**
 * Kids back to the map from a plot or a field (D-069, D-074), all or none: room on the map
 * for every one (`full`), and a free spot by the Garden outlet clear of recipe partners for
 * each (`noRoom`), else nothing changes. They come back as they went in: id, look, name and
 * what is left of their happiness, with a newborn's grace, so they never fuse on the way.
 */
export function returnToMap(ctx: SimContext, leaving: readonly Omit<PlantedKid, 'happy'>[]): Kid[] | 'full' | 'noRoom' {
  const world = ctx.state.world;
  if (world.kids.length + leaving.length > ctx.capacity()) return 'full';
  const back: Kid[] = [];
  // All or none: the ones already placed go back where they were.
  const rollBack = (): 'noRoom' => {
    for (const b of back) world.kids.splice(world.kids.indexOf(b), 1);
    return 'noRoom';
  };
  for (const k of leaving) {
    const look = ctx.lookWithBox(k.look, k.type);
    const p = ctx.spotAtOutlet(look.box);
    if (!p) return rollBack();
    const kid = addKid(world, k.type, p.x, p.y, ctx.rng, ctx.content.balance.spawn.newbornGraceSeconds, look.box, { body: look.body, face: look.face, scale: look.scale }, k.id);
    if (k.name) kid.name = k.name;
    if (k.happiness) kid.happy = { ...k.happiness };
    // Clear of recipe partners, those already on the map and those coming back with it:
    // coming back never fuses a kid, now or once its grace ends. With no such spot, none
    // comes back (Codex review, PR #82).
    back.push(kid);
    if (!moveClear(ctx, kid)) return rollBack();
  }
  return back;
}

/** Planted and farming kids' happiness keeps counting down (D-069, D-074); `happy`, for the odds, stays. */
export function wearOffAway(state: GameState, dt: number): void {
  const kept = [...state.plots.flatMap((p) => p.seed?.planted ?? []), ...state.fields.flatMap((f) => f.workers)];
  for (const k of kept) {
    if (!k.happiness) continue;
    k.happiness.left -= dt;
    if (k.happiness.left <= 0) delete k.happiness;
  }
}

/** A kid on the map, or one farming (it keeps its card: Feed and Name, GUI_MVP §22.6). */
export function findKid(state: GameState, id: number): { live: Kid } | { worker: Omit<PlantedKid, 'happy'> } | null {
  const live = state.world.kids.find((k) => k.id === id);
  if (live) return { live };
  for (const f of state.fields) {
    const worker = f.workers.find((k) => k.id === id);
    if (worker) return { worker };
  }
  return null;
}
