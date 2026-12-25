import type { KidId } from '../content/types';
import { giveGrace, letDown, moveClear, returnToMap, type SimContext } from './context';
import type { Command, GameEvent, RejectReason } from './game';
import { isFree } from './space';
import { docked } from './visits';
import type { Kid, Obstacle } from './world';

// Food fields (D-069, GUI_MVP §22): bought one by one, each grows the food the player chose
// with the kids sent to it. The game keeps the state; this module has the rules.

export class Farming {
  constructor(
    private readonly ctx: SimContext,
    /** Each field's bay, in field order: scenery once the field is bought. */
    private readonly bays: readonly Obstacle[],
  ) {}

  /** Field `i`'s bay becomes scenery (it is bought). */
  addBay(i: number): void {
    const bay = this.bays[i];
    if (bay && !this.ctx.state.world.obstacles.includes(bay)) this.ctx.state.world.obstacles.push(bay);
  }

  /**
   * The next field, for Materials. Kids standing in its bay move to the nearest spot clear
   * of scenery, other kids and recipe partners, never fusing; if one has nowhere to go,
   * nothing is bought and nobody moves (`noRoom`, GUI_MVP §22.2 as Claude decided).
   */
  unlock(events: GameEvent[]): void {
    const reject = (reason: RejectReason): void => {
      events.push({ type: 'rejected', command: 'unlockField', reason });
    };
    const fm = this.ctx.content.balance.farming;
    const n = this.ctx.state.fields.length;
    if (n >= fm.maxFields) return reject('maxLevel');
    const price = fm.unlockPrices[n]!;
    if (this.ctx.state.materials < price) return reject('cost');
    const world = this.ctx.state.world;
    const bay = this.bays[n];
    const moved: { kid: Kid; x: number; y: number }[] = [];
    if (bay) {
      world.obstacles.push(bay);
      for (const kid of world.kids) {
        // A kid in a decoration sits inside its obstacles: it stays (Codex review round 3, #121).
        if (docked(kid) || isFree(world, kid.box, kid.x, kid.y, kid.id)) continue;
        const [x, y] = [kid.x, kid.y];
        if (!moveClear(this.ctx, kid)) {
          for (const m of moved) [m.kid.x, m.kid.y] = [m.x, m.y];
          world.obstacles.splice(world.obstacles.indexOf(bay), 1);
          return reject('noRoom');
        }
        moved.push({ kid, x, y });
      }
    }
    // Moved kids get a newborn's grace, as from a refused planting: a partner walking up in
    // this same step can't take them (Codex review, #90).
    for (const m of moved) giveGrace(this.ctx, m.kid);
    this.ctx.state.materials -= price;
    this.ctx.state.fields.push({ food: null, workers: [], progress: 0 });
    events.push({ type: 'fieldUnlocked', fields: this.ctx.state.fields.length });
  }

  /**
   * A field's food. The same food changes nothing (`unchanged`). A change loses the progress
   * toward the next bite (whole bites are already in the pantry), and kids who hate the new
   * food go back to the map, all or none (`full`, `noRoom`): if they can't, nothing changes.
   */
  setFood(c: Extract<Command, { type: 'setFieldFood' }>, events: GameEvent[]): void {
    const reject = (reason: RejectReason): void => {
      events.push({ type: 'rejected', command: 'setFieldFood', reason });
    };
    const field = this.ctx.state.fields[c.field];
    if (!field) return reject('gone');
    if (!this.ctx.content.balance.feeding.foods.some((f) => f.id === c.food)) return reject('invalid');
    if (field.food === c.food) return reject('unchanged');
    // The change confirms what was reviewed, or nothing (§22.3).
    if (c.from !== undefined && field.food !== c.from) return reject('changed');
    if (c.kidIds && (c.kidIds.length !== field.workers.length || field.workers.some((k) => !c.kidIds!.includes(k.id)))) return reject('changed');
    const haters = field.workers.filter((k) => this.ctx.content.personality[k.type]?.hatedFood === c.food);
    let back: Kid[] = [];
    if (haters.length) {
      const r = returnToMap(this.ctx, haters);
      if (typeof r === 'string') return reject(r);
      back = r;
      const ids = new Set(haters.map((k) => k.id));
      field.workers = field.workers.filter((k) => !ids.has(k.id));
    }
    field.food = c.food;
    field.progress = 0;
    for (const kid of back) events.push({ type: 'unfarmed', kid, field: c.field, count: field.workers.length });
    events.push({ type: 'fieldFood', field: c.field, food: c.food });
  }

  /**
   * Kids start farming (D-069), all or none: each on the map (`gone`), the field bought
   * (`gone`) with a food (`noCrop`), none hating it (`hated`), and places for all (`fieldFull`).
   * They leave the map, earn nothing while farming, and keep their name and happiness.
   */
  farm(c: Extract<Command, { type: 'farm' }>, events: GameEvent[]): void {
    const world = this.ctx.state.world;
    const field = this.ctx.state.fields[c.field];
    const kids = c.kidIds.map((id) => world.kids.find((k) => k.id === id));
    const reason: RejectReason | null =
      !field || kids.some((k) => !k) || new Set(c.kidIds).size !== c.kidIds.length || c.kidIds.length === 0
        ? 'gone'
        : c.food !== undefined && field.food !== c.food
          ? 'changed'
          : field.food === null
          ? 'noCrop'
          : kids.some((k) => this.ctx.content.personality[k!.type]?.hatedFood === field.food)
            ? 'hated'
            : field.workers.length + c.kidIds.length > this.ctx.content.balance.farming.kidsPerField
              ? 'fieldFull'
              : null;
    if (reason || !field) {
      // A kid held over the field lands where it was let go, clear of its partners (as a
      // refused planting).
      for (const kid of kids) if (kid?.held) letDown(this.ctx, kid);
      events.push({ type: 'rejected', command: 'farm', reason: reason ?? 'gone' });
      return;
    }
    for (const kid of kids as Kid[]) {
      world.kids.splice(world.kids.indexOf(kid), 1);
      field.workers.push({
        id: kid.id,
        type: kid.type,
        look: { ...kid.look },
        ...(kid.name ? { name: kid.name } : {}),
        ...(kid.happy ? { happiness: { ...kid.happy } } : {}),
      });
      events.push({ type: 'farming', kid, field: c.field, count: field.workers.length });
    }
  }

  /** One farming kid, or all of them, back to the map, all or none (`full`, `noRoom`). The field keeps its food and progress. */
  unfarm(c: Extract<Command, { type: 'unfarm' | 'emptyField' }>, events: GameEvent[]): void {
    const reject = (reason: RejectReason): void => {
      events.push({ type: 'rejected', command: c.type, reason });
    };
    const field = this.ctx.state.fields[c.field];
    if (!field) return reject('gone');
    const leaving = c.type === 'unfarm' ? field.workers.filter((k) => k.id === c.kidId) : [...field.workers];
    if (leaving.length === 0) return reject('gone');
    // Take all back returns the roster that was reviewed, or nobody (§22.5).
    if (c.type === 'emptyField' && c.kidIds && (c.kidIds.length !== leaving.length || leaving.some((k) => !c.kidIds!.includes(k.id)))) return reject('changed');
    const back = returnToMap(this.ctx, leaving);
    if (typeof back === 'string') return reject(back);
    const ids = new Set(leaving.map((k) => k.id));
    field.workers = field.workers.filter((k) => !ids.has(k.id));
    for (const kid of back) events.push({ type: 'unfarmed', kid, field: c.field, count: field.workers.length });
  }

  /** The next field's price (D-069), or null at the most fields. */
  get unlockCost(): number | null {
    const fm = this.ctx.content.balance.farming;
    const n = this.ctx.state.fields.length;
    return n >= fm.maxFields ? null : (fm.unlockPrices[n] ?? null);
  }

  /** How many bites a second one kid of `type` grows of `food`: faster on its favourite (D-069). */
  rateOf(type: KidId, food: string): number {
    const fm = this.ctx.content.balance.farming;
    return (this.ctx.content.personality[type]?.favouriteFood === food ? fm.favouriteFactor : 1) / fm.biteSeconds;
  }

  /** How many bites a second a field grows: each kid's rate, faster on its favourite (D-069). */
  fieldRate(i: number): number {
    const field = this.ctx.state.fields[i];
    if (!field?.food) return 0;
    let rate = 0;
    for (const k of field.workers) rate += this.rateOf(k.type, field.food);
    return rate;
  }

  /** Fields grow for `dt` seconds; whole bites go to the pantry (D-069). Returns the harvests. */
  advance(dt: number, events: GameEvent[]): GameEvent[] {
    const out: GameEvent[] = [];
    this.ctx.state.fields.forEach((field, i) => {
      const rate = this.fieldRate(i);
      if (!field.food || rate <= 0) return;
      field.progress += rate * dt;
      const bites = Math.floor(field.progress + 1e-9);
      if (bites <= 0) return;
      field.progress = Math.max(0, field.progress - bites);
      this.ctx.state.pantry[field.food] = (this.ctx.state.pantry[field.food] ?? 0) + bites;
      const e: GameEvent = { type: 'harvested', field: i, food: field.food, bites };
      events.push(e);
      out.push(e);
    });
    return out;
  }
}
