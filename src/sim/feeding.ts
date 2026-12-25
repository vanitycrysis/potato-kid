import { findKid, type SimContext } from './context';
import type { Command, GameEvent, RejectReason } from './game';

/**
 * One bite (D-056). Refused if the kid is gone, the food unknown (`invalid`), hated
 * (`hated`, nothing spent) or unaffordable. Accepted, the kid is happy from now: a
 * favourite for longer and more, and a new bite replaces the old happiness, never adds.
 */
export function feed(ctx: SimContext, c: Extract<Command, { type: 'feed' }>, events: GameEvent[]): void {
  const reject = (reason: RejectReason): void => {
    events.push({ type: 'rejected', command: 'feed', reason });
  };
  const found = findKid(ctx.state, c.kidId);
  if (!found) return reject('gone');
  const type = 'live' in found ? found.live.type : found.worker.type;
  const f = ctx.content.balance.feeding;
  const food = f.foods.find((x) => x.id === c.food);
  if (!food) return reject('invalid');
  const likes = ctx.content.personality[type];
  if (likes?.hatedFood === food.id) return reject('hated');
  // A bite comes from the pantry (D-069).
  if ((ctx.state.pantry[food.id] ?? 0) < 1) return reject('noFood');
  ctx.state.pantry[food.id]! -= 1;
  const favourite = likes?.favouriteFood === food.id;
  const happy = { left: favourite ? f.favouriteSeconds : f.happySeconds, favourite };
  // A farming kid's happiness counts down in its field; its income boost waits for the map.
  if ('live' in found) found.live.happy = happy;
  else found.worker.happiness = happy;
  events.push({ type: 'fed', kid: 'live' in found ? found.live : found.worker, food: food.id, favourite });
}
