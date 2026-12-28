import { Assets, Container, Graphics, type Sprite, type Texture } from 'pixi.js';
import type { KidRig, MapData, TrailPlace, TrailWords, WildData } from '../content/artData';
import type { KidId } from '../content/types';
import type { Kid } from '../sim/world';
import { defaultBox } from '../sim/world';
import type { Battle, BattleEvent } from '../trail/battle';
import { WAKE, type TrailEvent, type Trails } from '../trail/trails';
import { TICK } from '../trail/battle';
import { Lane } from './lane';
import type { Layers, Parts } from './layers';
import { Place } from './place';
import { KidRigView } from './rigView';
import { Sheet } from './sheet';

// Watching the trail (D-137; Astra's design, mockups-5/trails and motion.md): the friends in their file,
// whoever waits at the stop, and what each does to the other. It only shows: the fight goes on in
// `trails.ts` the same whether anybody looks. Units are the lane's: 412 across on a phone.

type XY = readonly [number, number];
/** Where the friends stand, from the back to the front. */
const FILE: readonly XY[] = [[40, 404], [85, 470], [130, 536], [175, 602]];
/** Where the others stand, the nearest first, by how many came; Big Crumble needs room. */
const PLACES: Record<number, readonly XY[]> = { 1: [[300, 515]], 2: [[277, 549], [357, 430]], 3: [[269, 551], [318, 461], [367, 565]] };
const BIG: XY = [310, 538];
/** A world unit in the lane's: a kid's drawing is 68 across. */
const K = 68 / 180;
/** The part of the lane that everything happens in. */
const TOP = 337;
const BOTTOM = 625;
/** How far a walk to the next stop goes, and how long its steps take: the last part of the leg. */
const WALK = 240;
const STEPS = 1.5;
const BODIES = ['round', 'bean', 'squat', 'tall'];
const MOST_MARKS = 60;
/** What each throws; the rest throw a seed. */
const THROWN: Readonly<Record<string, string>> = { dart: 'mark_drop', admiral: 'mark_scoop', crumb: 'mark_slice' };
/** What each pours; the rest pour water. */
const POURED: Readonly<Record<string, string>> = { maple: 'mark_syrup' };
const REST = { friend: '#287354', foe: '#ae4e31' };

/** How a friend looks out here: always the same body and face for its kind, on a button too. */
export function trailLook(kind: KidId, kinds: readonly KidId[]): { body: string; face: string; scale: number } {
  return { body: BODIES[Math.max(0, kinds.indexOf(kind)) % BODIES.length]!, face: 'classic', scale: 1 };
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const out = (u: number) => 1 - (1 - u) ** 3;
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Something short a body does, `t` seconds into it (before 0: about to). */
interface Move {
  do: 'poke' | 'flinch' | 'trick' | 'wake';
  t: number;
}

abstract class Actor {
  readonly root = new Container();
  /** Everything that moves with it; its bar and shadow stay on the ground. */
  protected readonly body = new Container();
  private readonly bar = new Container();
  private readonly fill = new Graphics();
  readonly moves: Move[] = [];
  x = 0;
  y = 0;
  /** Where it goes to stand. */
  home: XY = [0, 0];
  energy = 1;
  private drawn = -1;
  down = false;
  readonly badges = new Map<string, Container>();

  constructor(
    readonly friend: boolean,
    width: number,
  ) {
    const shade = new Graphics().ellipse(0, 0, width * 0.35, 5).fill({ color: '#624320', alpha: friend ? 0 : 0.22 });
    const w = friend ? 42 : Math.max(36, width * 0.59);
    this.bar.addChild(new Graphics().roundRect(-w / 2, 0, w, 8, 4).fill('#fff6d9'), this.fill, new Graphics().roundRect(-w / 2, 0, w, 8, 4).stroke({ width: 1.6, color: '#352f24' }));
    this.bar.y = 8;
    this.fill.position.set(-w / 2, 0);
    this.fill.roundRect(0, 0.8, w, 6.4, 3.2).fill(friend ? REST.friend : REST.foe);
    this.root.addChild(shade, this.bar, this.body);
  }

  /** Something under its feet that goes where it goes, so wide. */
  standOn(node: Container, wide: number, drawn: { left: number; right: number }): void {
    node.scale.set(wide / (drawn.right - drawn.left));
    this.root.addChildAt(node, 0);
  }

  hideBar(): void {
    this.bar.visible = false;
  }

  /** Above its head, about its ground. */
  abstract get top(): number;

  move(what: Move['do'], after = 0): void {
    const same = this.moves.findIndex((m) => m.do === what);
    if (same >= 0) this.moves.splice(same, 1);
    this.moves.push({ do: what, t: -after });
  }

  /** How far into it, or null. */
  protected during(what: Move['do'], seconds: number): number | null {
    const m = this.moves.find((x) => x.do === what);
    return m && m.t >= 0 && m.t < seconds ? m.t : null;
  }

  update(dt: number, still: boolean, bars: boolean): void {
    for (const m of this.moves) m.t += dt;
    for (let i = this.moves.length - 1; i >= 0; i--) if (this.moves[i]!.t > 1.5) this.moves.splice(i, 1);
    const k = still ? 1 : 1 - Math.exp(-dt * 11);
    this.x += (this.home[0] - this.x) * k;
    this.y += (this.home[1] - this.y) * k;
    this.root.position.set(this.x, this.y);
    this.root.zIndex = this.y;
    if (Math.abs(this.drawn - this.energy) > 0.002) {
      this.drawn = this.drawn < 0 || still ? this.energy : this.drawn + (this.energy - this.drawn) * (1 - Math.exp(-dt * 16));
      this.fill.scale.x = Math.max(0.0001, this.drawn);
      this.fill.visible = this.drawn > 0.01;
    }
    this.bar.visible = bars && !(this.down && this.drawn < 0.02);
    // A little hit: back, towards the other side, and home.
    const toward = this.friend ? 1 : -1;
    const poke = still ? null : this.during('poke', 0.36);
    const flinch = still ? null : this.during('flinch', 0.24);
    let [x, turn] = [0, 0];
    if (poke !== null) {
      const back = clamp(poke / 0.08) - clamp((poke - 0.08) / 0.08);
      const go = clamp((poke - 0.08) / 0.06) - clamp((poke - 0.16) / 0.2);
      [x, turn] = [4 * toward * go, (-3 * back + 3 * go) * toward];
    }
    if (flinch !== null) x -= 5 * toward * (1 - out(clamp((flinch - 0.04) / 0.2)));
    this.body.position.set(x, 0);
    this.body.angle = turn;
  }

  destroy(): void {
    for (const b of this.badges.values()) b.destroy({ children: true });
    this.root.destroy({ children: true });
  }
}

class Friend extends Actor {
  private readonly view: KidRigView;
  private asleep = 0;
  private readonly offset = Math.random() * 3;
  walking = false;

  constructor(kind: KidId, kinds: readonly KidId[], rig: KidRig, textures: Map<string, Texture>, reduced: boolean, wild?: WildData) {
    super(true, 68);
    const kid = { id: 0, type: kind, look: trailLook(kind, kinds), x: 0, y: 0, heading: 0, activity: { kind: 'pause', left: 1e9 }, grace: 0, held: false, box: defaultBox(60) } as unknown as Kid;
    this.view = new KidRigView(kid, rig, textures, reduced, wild);
    // Its view sets its own scale as it moves.
    const small = new Container();
    small.scale.set(K);
    small.addChild(this.view.root);
    this.body.addChild(small);
  }

  get top(): number {
    return -62;
  }

  /** At its place at once. */
  place(at: XY): void {
    this.home = at;
    [this.x, this.y] = at;
  }

  act(clock: number, dt: number, still: boolean, step: number): void {
    const t = clock + this.offset;
    this.asleep = this.down ? this.asleep + dt : 0;
    const wake = this.during('wake', 0.5);
    const trick = this.during('trick', 0.5);
    let tilt = 0;
    if (this.down) {
      if (still) this.view.updatePosed(0, 0, 'sleep', 0);
      else if (this.asleep < 0.5) this.view.updatePosed(0, 0, 'sit_down', this.asleep);
      else this.view.updatePosed(0, 0, 'sleep', this.asleep - 0.5);
      tilt = still ? 0 : -14 * smooth(clamp((this.asleep - 0.3) / 0.24));
    } else if (still) this.view.updatePosed(0, 0, 'idle', 0, dt);
    else if (wake !== null) this.view.updatePosed(0, 0, 'wake', wake);
    else if (trick !== null) {
      // Gathers itself, hops, lands.
      if (trick < 0.25) this.view.updatePosed(0, 0, 'fusion_parent', Math.min(trick, 0.16));
      else this.view.updatePosed(0, 0, 'drop', 0.09 + (trick - 0.25));
      this.body.x += 6 * Math.sin(Math.PI * clamp(trick / 0.4));
      this.body.y -= 10 * Math.sin(Math.PI * clamp(trick / 0.33));
    } else if (this.walking) this.view.updatePosed(0, 0, 'walk', t + step);
    else this.view.updatePosed(0, 0, 'idle', t, dt);
    this.body.angle += tilt;
  }

  /** What it is doing, for tests. */
  get doing(): string {
    return this.view.presenting.clip;
  }

  override destroy(): void {
    this.view.destroy();
    super.destroy();
  }
}

type Pose = 'rest' | 'tell' | 'tell_jump' | 'hit' | 'beaten';

class Foe extends Actor {
  private readonly poses: Partial<Record<Pose, Container>>;
  readonly width: number;
  readonly height: number;
  /** Where it begins on the side of the friends, and how high it is in each pose. */
  readonly left: number;
  private readonly tall: Partial<Record<Pose, number>>;
  pose: Pose = 'rest';
  /** About to do something, or shut in its shell; and whether it is a jump. */
  tells = false;
  jumps = false;
  /** How high it is on its way to a landing. */
  lift = 0;
  fade = 1;

  constructor(
    sheet: Bunch,
    readonly kind: string,
  ) {
    const b = sheet.bounds(`foe_${kind}_rest`);
    super(false, (b.right - b.left) * K);
    this.width = (b.right - b.left) * K;
    this.height = -b.top * K;
    this.left = b.left * K;
    const drawn = (['rest', 'tell', 'tell_jump', 'hit', 'beaten'] as const).filter((p) => sheet.has(`foe_${kind}_${p}`));
    this.tall = Object.fromEntries(drawn.map((p) => [p, -sheet.bounds(`foe_${kind}_${p}`).top * K]));
    this.poses = Object.fromEntries(drawn.map((p) => [p, sheet.sprite(`foe_${kind}_${p}`)]));
    const all = new Container();
    all.scale.set(K);
    all.addChild(...Object.values(this.poses));
    this.body.addChild(all);
  }

  get top(): number {
    return -(this.tall[this.pose] ?? this.height);
  }

  act(still: boolean): void {
    // Knocked, for a moment, unless its shell took it.
    const hit = !still && !this.tells && this.during('flinch', 0.17) !== null;
    this.pose = this.down && !hit ? 'beaten' : hit ? 'hit' : this.tells ? (this.jumps && this.poses.tell_jump ? 'tell_jump' : 'tell') : 'rest';
    for (const [p, s] of Object.entries(this.poses)) s.visible = p === this.pose;
    this.body.y -= this.lift;
    this.root.alpha = this.fade;
  }
}

interface Mark {
  node: Container;
  t: number;
  seconds: number;
  draw: (u: number) => void;
}

export interface TrailArt {
  /** The map's drawings: the lane is made of them. */
  sheet: Sheet;
  map: MapData;
  /** The trails' sheets: one for all, and each trail's own. */
  parts: Record<string, MapData['atlas']>;
  places: Record<string, TrailPlace>;
  rig: KidRig;
  wild?: WildData;
  textures: { map: Map<string, Texture>; ready: (kind: KidId) => boolean; ensure: (kind: KidId) => Promise<void> };
  reducedMotion: boolean;
  words: TrailWords;
}

export interface Room {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const SHEETS = Object.fromEntries(Object.entries(import.meta.glob('../../assets/trail/trail_*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>).map(([path, url]) => [path.replace(/^.*trail_|\.png$/g, ''), url]));

/** The two sheets a trail is drawn from: every trail's, and its own. */
class Bunch implements Parts {
  constructor(private readonly sheets: readonly Sheet[]) {}

  has(name: string): boolean {
    return this.sheets.some((s) => s.has(name));
  }

  sprite(name: string): Sprite {
    return this.of(name).sprite(name);
  }

  bounds(name: string): { left: number; top: number; right: number; bottom: number } {
    return this.of(name).bounds(name);
  }

  private of(name: string): Sheet {
    return this.sheets.find((s) => s.has(name)) ?? this.sheets[0]!;
  }
}

export class TrailView {
  readonly root = new Container({ label: 'trail', eventMode: 'none', visible: false });
  /** What stands along the trail they are on. */
  private scenery: Layers | null = null;
  private readonly backdrop = new Container();
  /** What lies on the ground under them all. */
  private readonly below = new Container();
  private readonly actors = new Container({ sortableChildren: true });
  private readonly above = new Container();
  private parts: Bunch | null = null;
  /** The trail whose drawings are there. */
  private place = '';
  private readonly loaded = new Map<string, Texture>();
  private friends: Friend[] = [];
  private foes: Foe[] = [];
  private team = '';
  private foesOf = -1;
  private seen: Battle | null = null;
  private readonly marks: Mark[] = [];
  private clock = 0;
  /** How far they have walked before this leg. */
  private base = 0;
  private wasWalking = false;
  private room: Room = { left: 0, top: 0, right: 412, bottom: 700 };
  private readonly events: BattleEvent[] = [];
  private loading = false;
  private retryAt = 0;
  private spotted: { kind: KidId; parts: string } | null = null;

  constructor(
    private readonly trails: Trails,
    private readonly art: TrailArt,
    private readonly screen: () => { width: number; height: number },
  ) {
    this.root.addChild(this.backdrop, this.below, this.actors, this.above);
  }

  get on(): boolean {
    return this.root.visible;
  }

  /** Whether its drawings are there; until then only the lane shows. */
  get ready(): boolean {
    return this.parts !== null && this.place === this.trails.now.where && this.kinds.every((k) => this.art.textures.ready(k));
  }

  /** The kinds it draws now: their costumes stay loaded. */
  get kinds(): KidId[] {
    const { team, pair } = this.trails.now;
    return this.on ? [...team, ...(pair ? [pair] : [])] : [];
  }

  open(): void {
    this.root.visible = true;
    this.retryAt = 0;
    this.events.length = 0;
    this.load();
  }

  close(): void {
    this.root.visible = false;
    this.clear();
    // Its drawings are only for whoever watches.
    this.leave();
    for (const id of this.loaded.keys()) void Assets.unload(SHEETS[id]!);
    this.loaded.clear();
  }

  /** Where nothing of the screen's own covers the lane, in CSS px. */
  fit(room: Room): void {
    this.room = room;
  }

  onEvents(events: readonly TrailEvent[]): void {
    if (!this.on) return;
    for (const e of events) if (e.type !== 'arrived' && e.type !== 'stopDone' && e.type !== 'napping' && e.type !== 'moved on') this.events.push(e);
  }

  /** Nothing of a place is drawn any more. */
  private leave(): void {
    this.clear();
    this.scenery?.destroy();
    this.scenery = null;
    this.parts = null;
    this.place = '';
  }

  /** The drawings of the trail they are on, in the last one's place. */
  private arrive(where: string): void {
    this.leave();
    for (const id of [...this.loaded.keys()])
      if (id !== 'all' && id !== where) {
        this.loaded.delete(id);
        void Assets.unload(SHEETS[id]!);
      }
    const cut = (id: string) => new Sheet({ atlas: this.art.parts[id], names: [], under: {}, shapes: { cell: 1, of: {} } } as unknown as MapData, this.loaded.get(id)!);
    this.parts = new Bunch(['all', where].map(cut));
    const about = this.art.places[where];
    this.scenery = about ? new Place(this.parts, about, `scene_${where.split('_')[0]}_`, WALK) : new Lane(this.art.sheet, this.art.map);
    this.backdrop.addChild(this.scenery.root);
    this.place = where;
    [this.base, this.wasWalking] = [0, false];
  }

  private load(): void {
    if (this.loading || !this.on || performance.now() < this.retryAt) return;
    if (this.ready) return;
    this.loading = true;
    const { where } = this.trails.now;
    const needed = ['all', where].filter((id) => !this.loaded.has(id));
    Promise.all([Promise.all(needed.map((id) => Assets.load<Texture>(SHEETS[id]!))), ...this.kinds.map((k) => this.art.textures.ensure(k))]).then(
      ([textures]) => {
        this.loading = false;
        if (!this.on) return void needed.forEach((id) => void Assets.unload(SHEETS[id]!));
        needed.forEach((id, i) => this.loaded.set(id, (textures as Texture[])[i]!));
        // Closed and opened again meanwhile, it may lack the other sheet: then it loads on.
        if (this.place !== where && ['all', where].every((id) => this.loaded.has(id))) this.arrive(where);
      },
      () => {
        this.loading = false;
        this.retryAt = performance.now() + 2000;
      },
    );
  }

  private clear(): void {
    for (const a of [...this.friends, ...this.foes]) a.destroy();
    for (const m of this.marks) m.node.destroy({ children: true });
    this.friends = [];
    this.foes = [];
    this.marks.length = 0;
    this.team = '';
    this.foesOf = -1;
    this.seen = null;
    this.above.removeChildren();
  }

  /** One frame; `since`: seconds since the fight's last tick. */
  update(dt: number, since: number): void {
    this.clock += dt;
    const { width, height } = this.screen();
    const r = this.room;
    const [w, h] = [Math.max(1, r.right - r.left), Math.max(1, r.bottom - r.top)];
    const s = clamp(Math.min(w / 412, h / (BOTTOM - TOP)), 0.4, 1.5);
    const spare = Math.max(0, h - (BOTTOM - TOP) * s);
    const [ox, oy] = [r.left + (w - 412 * s) / 2, r.bottom - Math.min(47 * s, spare / 2) - BOTTOM * s];
    this.root.scale.set(s);
    this.root.position.set(ox, oy);

    const now = this.trails.now;
    const { rules } = this.trails.def;
    const still = this.art.reducedMotion;
    // The steps of a walk are its last part: before them they catch their breath.
    const into = now.leg === 'walk' ? now.ticks * TICK + since - (rules.walk - STEPS) : -1;
    const walking = into >= 0;
    if (this.wasWalking && !walking) this.base += WALK;
    this.wasWalking = walking;
    const gone = still || !walking ? 0 : WALK * smooth(clamp(into / STEPS));
    this.scenery?.update(still ? 0 : this.base + gone, -ox / s, (width - ox) / s, -oy / s, (height - oy) / s);

    if (this.scenery instanceof Place && !still) this.scenery.turn(this.clock);

    if (!this.ready) this.load();
    if (this.ready && now.team.length) {
      this.sync(walking, since);
      for (const e of this.events) this.show(e, still);
      for (const [i, f] of this.friends.entries()) {
        // On something that floats they are carried along.
        f.walking = walking && !still && !this.stand;
        f.update(dt, still, now.leg === 'fight');
        f.act(this.clock, dt, still, i % 2 ? 0.25 : 0);
      }
      for (const f of this.foes) {
        // They stand by the way: as the friends come nearer, so do they.
        if (walking && !still) f.x = f.home[0] + (WALK - gone) * (this.scenery instanceof Place ? this.scenery.pace(f.home[1]) : 1);
        f.fade = walking && !still ? clamp(into / 0.3) : f.fade + (1 - f.fade) * (1 - Math.exp(-dt * 10));
        f.update(dt, still, now.leg === 'fight');
        f.act(still);
      }
      this.badges(still);
      this.warm(still);
    }
    this.events.length = 0;
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]!;
      m.t += dt;
      m.node.visible = m.t >= 0;
      if (m.t < m.seconds) {
        if (m.t >= 0) m.draw(clamp(m.t / m.seconds));
        continue;
      }
      m.node.destroy({ children: true });
      this.marks.splice(i, 1);
    }
  }

  /** The squares that are about to puff glow, more and more (D-139). */
  private warm(still: boolean): void {
    const cloth = this.scenery instanceof Place ? this.scenery.cloth : null;
    if (!cloth) return;
    const { battle } = this.trails;
    const place = this.trails.def.place;
    const hot = battle && !battle.over ? battle.heat : null;
    if (!hot || place?.do !== 'squares') return cloth.heat([], 0);
    const u = clamp(1 - hot.left / place.tell);
    cloth.heat(
      hot.slots.map((i) => this.friends[i]!.home),
      still ? 0.9 : clamp(u * 6) * (0.7 + 0.3 * u + (u > 0.6 ? 0.08 * Math.sin(this.clock * 16) : 0)),
    );
  }

  /** The friends and the others as the game has them now. */
  private sync(walking: boolean, since: number): void {
    const now = this.trails.now;
    const kinds = Object.keys(this.trails.def.friends);
    // Another trail, another place to stand: all of it anew.
    const team = [now.where, ...now.team].join();
    if (team !== this.team) {
      this.clear();
      this.team = team;
      this.friends = now.team.map((k, i) => {
        const f = new Friend(k, kinds, this.art.rig, this.art.textures.map, this.art.reducedMotion, this.art.wild);
        f.place((this.art.places[now.where]?.file ?? FILE)[i]!);
        this.carry(f, 92);
        this.actors.addChild(f.root);
        return f;
      });
    }
    const { battle } = this.trails;
    // Past a stop, those dozing there stay until the friends walk on.
    const fresh = battle ? battle !== this.seen : walking || (this.foesOf < 0 && now.leg === 'nap') || (now.leg === 'nap' && this.foesOf !== now.stop && now.ticks * TICK > this.trails.def.rules.nap - 1);
    if (fresh && (this.foesOf !== now.stop || (battle && this.foes.some((f) => f.down)))) this.meet(now.stop);
    if (battle && battle !== this.seen) for (const f of this.friends) if (f.down) f.move('wake');
    this.seen = battle;
    const line = battle?.line ?? this.foes.map((_, i) => i + 4);
    for (const [i, f] of this.friends.entries()) {
      const b = battle?.bodies[i];
      const down = b ? b.energy <= 0 : now.leg === 'nap' ? now.ticks * TICK < this.trails.def.rules.nap - WAKE : f.down && !walking;
      if (f.down && !down) f.move('wake');
      f.down = down;
      f.energy = b ? b.energy / b.most : 1;
    }
    for (const [i, f] of this.foes.entries()) {
      const b = battle?.bodies[i + 4];
      const places = this.big(f.kind) ? [BIG] : PLACES[this.foes.length]!;
      f.home = places[line.indexOf(i + 4)] ?? places[0]!;
      if (!b) {
        f.tells = false;
        f.lift = 0;
        if (this.foesOf !== now.stop && now.leg === 'walk') [f.down, f.energy] = [true, 0];
        continue;
      }
      f.energy = b.energy / b.most;
      f.down = b.energy <= 0;
      f.tells = b.telling || b.shut > 0;
      const w = battle.warning;
      f.jumps = w?.act.do === 'jump';
      const air = w?.act.do === 'jump' ? 0.5 : w?.act.do === 'bounce' ? 0.34 : 0;
      const left = w ? w.left - since * (1 - (b.slow?.by ?? 0)) : Infinity;
      const u = b.telling && air && left < air ? clamp(1 - left / air) : null;
      f.lift = u === null || this.art.reducedMotion ? 0 : (air === 0.5 ? 46 : 20) * 4 * u * (1 - u);
      // The seed is on its way before it lands.
      if (b.telling && w?.act.do === 'throw' && left < 0.32 && w.at !== null && !this.marks.some((m) => m.node.label === 'seed')) {
        const at = this.friends[battle.bodies[w.at]!.energy > 0 ? w.at : battle.friends[0]!.id]!;
        this.fly(this.thrown(f), this.side(f), battle.bouncing === null ? this.side(at) : this.side(this.friends[battle.bouncing]!), { size: 16, seconds: Math.max(0.06, left), arc: 44, label: 'seed' });
      }
    }
  }

  /** Whoever waits at a trail's end is big, and alone. */
  private big(kind: string): boolean {
    return this.trails.def.stops.at(-1)!.foes[0]![0] === kind;
  }

  private meet(stop: number): void {
    for (const f of this.foes) f.destroy();
    this.foesOf = stop;
    this.foes = this.trails.def.stops[stop]!.foes.map(([kind], i, all) => {
      const f = new Foe(this.parts!, kind);
      f.home = this.big(kind) ? BIG : PLACES[all.length]![i]!;
      [f.x, f.y] = f.home;
      f.fade = 0;
      this.carry(f, Math.max(92, f.width * 1.2), f.kind);
      this.actors.addChild(f.root);
      return f;
    });
  }

  /** What everybody stands on here, if anything. */
  private get stand(): string | null {
    const of = this.art.places[this.place]?.stand;
    return of ? `scene_${this.place.split('_')[0]}_${of}` : null;
  }

  private carry(a: Actor, wide: number, kind = ''): void {
    if (!this.stand || !this.parts) return;
    const own = `scene_${this.place.split('_')[0]}_${this.art.places[this.place]?.own?.[kind]}`;
    if (this.parts.has(own)) {
      const b = this.parts.bounds(own);
      a.standOn(this.parts.sprite(own), (b.right - b.left) * K, b);
    } else a.standOn(this.parts.sprite(this.stand), wide, this.parts.bounds(this.stand));
  }

  private actor(id: number): Actor | undefined {
    return id < 4 ? this.friends[id] : this.foes[id - 4];
  }

  /** The side of a body that faces the others, where things are thrown from and land: beside its face, not on it. */
  private side(a: Actor): XY {
    return a.friend ? [a.x + 30, a.y - 30] : [a.x + (a as Foe).left + 2, a.y - (a as Foe).height * 0.28];
  }

  private thrown(a: Actor): string {
    return THROWN[(a as Foe).kind] ?? 'mark_seed';
  }

  /** What just happened, as it is seen. */
  private show(e: BattleEvent, still: boolean): void {
    if (e.type === 'trick') {
      const who = this.friends[e.who];
      const kind = this.trails.now.team[e.who];
      if (!who || !kind) return;
      who.move('trick');
      this.spotted = { kind: e.echo ?? kind, parts: `trick_${e.echo ?? kind}` };
      this.grow(this.spotted.parts, [who.x + 27, who.y - 47], 30, 0.45);
      return;
    }
    if (e.type === 'pair') {
      for (const i of e.who) this.friends[i]?.move('trick', 0.1);
      this.thought(e.who, e.result);
      return;
    }
    if (e.type === 'part') {
      const to = this.actor(e.to);
      const trick = this.spotted?.parts;
      // A wall comes up by itself; the rest is brought to whoever it is for.
      if (!to || !trick || e.part === 'shield' || e.part === 'stun' || e.part === 'reflect') return;
      this.fly(trick, this.caster(), e.part === 'haste' ? [to.x + 26, to.y - 12] : this.side(to), { size: 24, seconds: 0.26, after: 0.12, arc: 16 });
      return;
    }
    if (e.type === 'heal') {
      const to = this.actor(e.to);
      const from = this.actor(e.from);
      if (!to || !from || e.amount <= 0) return;
      const at: XY = to.friend ? [to.x + 27, to.y - 8] : this.side(to);
      this.fly(to.friend ? 'trick_' + (this.spotted && this.healing(this.spotted.kind) ? this.spotted.kind : 'water') : (POURED[(from as Foe).kind] ?? 'trick_water'), this.side(from), at, { size: 22, seconds: 0.28, after: to.friend ? 0.12 : 0, arc: 22 });
      this.pop('mark_spark', [at[0] + 6, at[1] - 14], 24, 0.36);
      return;
    }
    if (e.type === 'popped') {
      const f = this.actor(e.who) as Foe | undefined;
      if (f) this.pop('mark_bubble_pop', this.middle(f), this.around(f) * 1.15, 0);
      return;
    }
    if (e.type === 'puff') {
      for (const i of e.slots) {
        const f = this.friends[i];
        if (f) this.pop('mark_puff_hot', [f.x, f.y - 2], 116, 0, this.below);
      }
      return;
    }
    if (e.type !== 'hit') return;
    const [from, to] = [this.actor(e.from), this.actor(e.to)];
    if (!to) return;
    if (!from) {
      // The place itself (D-139): its puff is an event of its own.
      if (e.amount > 0.5) to.move('flinch');
      return;
    }
    const at = this.side(to);
    const felt = e.amount > 0.5;
    if (e.cause === 'tap') {
      from.move('poke');
      if (from.friend) this.fly('mark_pip', this.side(from), at, { size: 12, seconds: 0.12, after: 0.08, arc: 0 });
      if (felt) to.move('flinch', 0.2);
      this.pop('mark_pop', [at[0] + (to.friend ? 4 : -8), at[1] - 6], 20, 0.2);
    } else if (e.cause === 'trick' || e.cause === 'pair') {
      const nth = e.to - 4;
      const roll = this.spotted?.kind === 'snowman' && e.cause === 'trick';
      const after = e.cause === 'pair' ? 0.26 : 0.1 + (roll ? 0.16 * Math.max(0, nth) : 0);
      this.fly(e.cause === 'pair' ? 'mark_puff' : (this.spotted?.parts ?? 'mark_pip'), e.cause === 'pair' ? this.side(from) : this.caster(), at, { size: e.cause === 'pair' ? 46 : roll ? 26 + 8 * nth : 34, seconds: 0.2, after, arc: 14 });
      to.move('flinch', after + 0.18);
      this.pop('mark_pop', [at[0] - 8, at[1] - 10], 32, after + 0.18);
    } else if (e.cause === 'back') {
      this.fly(this.thrown(to), this.side(from), at, { size: 16, seconds: 0.22, arc: 30 });
      to.move('flinch', 0.2);
      this.pop('mark_pop', [at[0] - 8, at[1] - 8], 32, 0.2);
    } else {
      if (felt) to.move('flinch');
      if (felt) this.pop('mark_pop', [at[0] + 2, at[1] - 4], 24, 0);
      if (e.cause === 'jump' && !still) {
        // Once for its landing, not for everybody it shook.
        if (!this.marks.some((m) => m.node.label === 'ring' && m.t < 0.02)) for (const [i, y] of [4, 13].entries()) this.grow('mark_ring', [from.x, from.y + y], (from as Foe).width * (1.05 - 0.25 * i), 0.3, 'ring');
      }
    }
  }

  /** Where a bubble round it has its middle, and how wide it is. */
  private middle(f: Foe): XY {
    return [f.x, f.y - f.height * 0.5 - f.lift];
  }

  private around(f: Foe): number {
    return Math.hypot(f.width, f.height) * 1.12;
  }

  private healing(kind: KidId): boolean {
    return this.trails.def.friends[kind]?.parts.some((p) => p.do === 'heal') ?? false;
  }

  private caster(): XY {
    const i = this.friends.findIndex((f) => f.moves.some((m) => m.do === 'trick' && m.t <= 0.02));
    const f = this.friends[i < 0 ? 0 : i]!;
    return [f.x + 32, f.y - 44];
  }

  /** What stays on somebody while it lasts: stars, a flake, a wall, a bubble, the red sign. */
  private badges(still: boolean): void {
    const { battle } = this.trails;
    const all: [Actor, number][] = [...this.friends.map((f, i) => [f, i] as [Actor, number]), ...this.foes.map((f, i) => [f, i + 4] as [Actor, number])];
    for (const [a, id] of all) {
      const b = battle?.bodies[id];
      const has = (name: string, on: boolean, make: () => Container): Container | null => {
        let node = a.badges.get(name);
        if (!on) {
          if (node) node.destroy({ children: true });
          a.badges.delete(name);
          return null;
        }
        if (!node) {
          node = make();
          node.label = String(this.clock);
          a.badges.set(name, node);
          this.above.addChild(node);
        }
        return node;
      };
      const age = (n: Container) => (still ? 1 : clamp((this.clock - Number(n.label)) / 0.12));
      const up = !!b && b.energy > 0;
      const stars = has('stars', up && b.stun > 0 && !a.friend, () => {
        const c = new Container();
        for (let i = 0; i < 3; i++) c.addChild(this.part('mark_star', 15));
        return c;
      });
      stars?.children.forEach((s, i) => s.position.set(a.x + 20 * Math.cos((still ? 0 : this.clock * 4) + i * 2.1), a.y + a.top - 8 + 6 * Math.sin((still ? 0 : this.clock * 4) + i * 2.1)));
      const flake = has('flake', up && !!b.slow, () => this.part('trick_snow', 17));
      flake?.position.set(a.x + (a.friend ? 24 : (a as Foe).width * 0.5), a.y + a.top + 4);
      const place = this.trails.def.place;
      const round = has('round', up && !a.friend && !!b.shield && place?.do === 'bubble', () => this.part('mark_bubble', 100));
      if (round && place?.do === 'bubble') {
        const f = a as Foe;
        // It closes round it, trembles a little, and thins as it is spent.
        const share = clamp(b!.shield!.amount / place.amount);
        round.position.set(...this.middle(f));
        round.scale.set(this.size('mark_bubble', this.around(f)) * (0.6 + 0.4 * out(age(round))) * (still ? 1 : 1 + 0.015 * Math.sin(this.clock * 5)));
        round.alpha = f.fade * (0.45 + 0.55 * share);
      }
      // Two curls of steam rise beside whoever stands on a hot square.
      const steam = has('steam', a.friend && !!battle?.heat?.slots.includes(id) && !battle.over, () => {
        const c = new Container();
        c.addChild(this.part('mark_steam', 26), this.part('mark_steam', 26));
        return c;
      });
      steam?.children.forEach((s, i) => {
        s.position.set(a.x + (i ? 41 : -39), a.y - 6 - (still ? 0 : 4 + 4 * Math.sin(this.clock * 4 + i * 2)));
        // A shield stands on that side.
        s.alpha = i && b?.shield ? 0 : age(steam);
      });
      const wall = has('wall', up && a.friend && !!b.shield, () => this.part('mark_shield', 27));
      if (wall) {
        wall.position.set(a.x + 45, a.y - 27);
        wall.scale.set(this.size('mark_shield', 27) * (0.65 + 0.35 * age(wall)));
      }
      const bubble = has('bubble', up && battle?.bouncing === id, () => this.part('trick_rubber_duck', 34));
      bubble?.position.set(a.x + 48, a.y - 30 + (still ? 0 : 2 * Math.sin(this.clock * 3)));
      const bow = has('bow', up && !!b.haste, () => this.part('trick_kite', 15));
      bow?.position.set(a.x + 27, a.y - 7);
      const sign = has('sign', up && b.telling, () => this.part('mark_warn', 28));
      if (sign) {
        sign.position.set(a.x, a.y + a.top - 24 - (a as Foe).lift);
        sign.scale.set(this.size('mark_warn', 34) * (still ? 1 : 0.7 + 0.3 * age(sign) + 0.05 * Math.sin(this.clock * 9)));
      }
      const doze = has('doze', a.down && !a.friend, () => {
        const c = new Container();
        c.addChild(this.part('mark_z', 9), this.part('mark_z', 13));
        return c;
      });
      doze?.children.forEach((z, i) => z.position.set(a.x + (a as Foe).width * 0.36 + i * 10, a.y + a.top - 3 - i * 11 + (still ? 0 : 2 * Math.sin(this.clock * 2 + i))));
      if (doze) doze.alpha = (a as Foe).fade;
    }
  }

  // --- what flies and pops -----------------------------------------------------------

  private size(name: string, width: number): number {
    const b = this.parts!.bounds(name);
    return width / Math.max(b.right - b.left, b.bottom - b.top);
  }

  private part(name: string, width: number): Sprite {
    const s = this.parts!.sprite(name);
    s.scale.set(this.size(name, width));
    return s;
  }

  private mark(name: string, width: number, seconds: number, after: number, draw: (s: Sprite, u: number) => void, label = '', on = this.above): void {
    if (this.marks.length >= MOST_MARKS) return;
    const s = this.part(name, width);
    s.visible = false;
    s.label = label;
    on.addChild(s);
    this.marks.push({ node: s, t: -after, seconds, draw: (u) => draw(s, u) });
  }

  private fly(name: string, from: XY, to: XY, o: { size: number; seconds: number; after?: number; arc: number; label?: string }): void {
    // Held still, it is there at once and shows for as long.
    if (this.art.reducedMotion) return this.mark(name, o.size, 0.45, 0, (s) => s.position.set(to[0], to[1]), o.label);
    this.mark(name, o.size, o.seconds, o.after ?? 0, (s, u) => s.position.set(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u - o.arc * 4 * u * (1 - u)), o.label);
  }

  private pop(name: string, at: XY, size: number, after: number, on = this.above): void {
    const k = this.size(name, size);
    if (this.art.reducedMotion) return;
    this.mark(name, size, 0.2, after, (s, u) => {
      s.position.set(at[0], at[1]);
      s.scale.set(k * (0.6 + 0.5 * out(u)));
      s.alpha = 1 - clamp((u - 0.6) / 0.4);
    }, '', on);
  }

  private grow(name: string, at: XY, size: number, seconds: number, label = ''): void {
    const k = this.size(name, size);
    this.mark(name, size, seconds, 0, (s, u) => {
      s.position.set(at[0], at[1]);
      s.scale.set(k * (this.art.reducedMotion ? 1 : 0.4 + 0.6 * out(clamp(u * 3))));
      s.alpha = 1 - clamp((u - 0.7) / 0.3);
    }, label);
  }

  /** What two friends would make, as a small thought over them: nobody is made. */
  private thought(who: readonly [number, number], result: KidId): void {
    if (!this.art.textures.ready(result)) return;
    const [a, b] = who.map((i) => this.friends[i]!);
    const at: XY = [Math.max(48, (a!.x + b!.x) / 2 + 46), Math.min(a!.y, b!.y) - 92];
    const node = new Container();
    node.addChild(new Graphics().ellipse(0, 0, 43, 41).fill('#fffbeb').stroke({ width: 2.4, color: '#332f26' }).circle(-34, 50, 6).circle(-46, 62, 4).fill('#fffbeb').stroke({ width: 2, color: '#332f26' }));
    const kid = new Friend(result, [], this.art.rig, this.art.textures.map, this.art.reducedMotion, this.art.wild);
    kid.place([0, 29]);
    kid.root.position.set(0, 29);
    kid.act(0, 0, true, 0);
    kid.hideBar();
    node.addChild(kid.root);
    node.position.set(at[0], at[1]);
    this.above.addChild(node);
    const { reducedMotion } = this.art;
    this.marks.push({
      node,
      t: reducedMotion ? 0 : -0.12,
      seconds: 1.1,
      draw: (u) => {
        node.scale.set(reducedMotion ? 1 : 0.5 + 0.5 * out(clamp(u * 7)));
        node.alpha = 1 - clamp((u - 0.86) / 0.14);
      },
    });
  }

  /** What is drawn now, for tests: each friend's clip, each other's pose and place, and the marks in the air. */
  get shown(): { friends: { doing: string; down: boolean; x: number; y: number }[]; foes: { kind: string; pose: string; lift: number; x: number; y: number }[]; marks: number; scale: number; walked: number } | null {
    if (!this.on || !this.ready) return null;
    const at = (a: Actor) => ({ x: Math.round(this.root.x + a.x * this.root.scale.x), y: Math.round(this.root.y + a.y * this.root.scale.x) });
    return {
      friends: this.friends.map((f) => ({ doing: f.doing, down: f.down, ...at(f) })),
      foes: this.foes.map((f) => ({ kind: f.kind, pose: f.pose, lift: f.lift, ...at(f) })),
      marks: this.marks.length,
      scale: this.root.scale.x,
      walked: this.base,
    };
  }
}
