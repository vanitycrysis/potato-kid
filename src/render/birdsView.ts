import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import { Lodger, Visitor, type Bird, type Spot, type View } from './birds';
import { ease } from './robin/motion';
import { drawRobin } from './robin/robin';
import type { MapData } from '../content/artData';
import type { Cover } from './scenery';

// The robins as drawn (D-128). Astra's robin is a drawing in code, so each one has a small canvas
// of its own, redrawn every frame it is on the screen at the size it shows: sharp when zoomed in,
// and no sheet of a thousand poses to keep.

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** The birdhouse's opening. */
const HOLE = { x: 0, y: -204, r: 28 };
/** What each one's canvas takes in about its place: all of the bath and its drops, or the birdhouse's front. */
const BATH: Box = { left: -160, top: -300, right: 175, bottom: -100 };
const HOUSE: Box = { left: -90, top: -290, right: 90, bottom: -110 };
/** About the feet of one that flies or hops, for a robin of size 1. */
const BIRD: Box = { left: -92, top: -112, right: 92, bottom: 40 };
/** Canvas pixels for each world unit: as the screen shows it, in steps, up to this. */
const SHARPEST = 3;
const STEP = 0.5;
/** Over every kid while it flies: it fades over a face like all the rest (D-045). */
const ALOFT = 5e5;
/** The part of it that hides a face, about its feet at size 1. */
const BODY = { x: 0, y: -30, rx: 44, ry: 34 };
const LINE = '#e6ffef';

/** One robin's canvas on the map. */
class Drawn {
  readonly sprite = new Sprite({ texture: Texture.EMPTY, eventMode: 'none', visible: false });
  readonly cover: Cover;
  private readonly canvas = document.createElement('canvas');
  private readonly c = this.canvas.getContext('2d')!;
  private key = '';
  /** Where it was drawn last, about its place. */
  private at: Spot = { x: 0, y: 0 };
  private k = 1;

  constructor(readonly place: Spot) {
    this.cover = {
      nodes: [this.sprite],
      x: place.x,
      y: place.y,
      sides: { left: 0, top: 0, right: 0, bottom: 0 },
      shapes: [(x, y) => this.sprite.visible && ((x - this.at.x - BODY.x * this.k) / (BODY.rx * this.k)) ** 2 + ((y + this.cover.y - this.place.y - this.at.y - BODY.y * this.k) / (BODY.ry * this.k)) ** 2 < 1],
    };
  }

  hide(): void {
    this.sprite.visible = false;
    // Nobody is behind it: no kid's face is even asked about.
    this.cover.sides.right = -Infinity;
  }

  /** Draws `bird` in `box` about its place, or about its feet, at `scale` px per world unit. */
  show(bird: Bird, box: Box | null, scale: number, view: View, z: number): void {
    const b = box ?? { left: BIRD.left * bird.k, right: BIRD.right * bird.k, top: BIRD.top * bird.k, bottom: BIRD.bottom * bird.k };
    const from = box ? { x: 0, y: 0 } : { x: bird.x, y: bird.y };
    const [x, y] = [this.place.x + from.x + b.left, this.place.y + from.y + b.top];
    this.at.x = bird.x;
    this.at.y = bird.y;
    this.k = bird.k;
    this.cover.y = z;
    const mid = { x: bird.x + BODY.x * bird.k, y: this.place.y + bird.y + BODY.y * bird.k - z };
    Object.assign(this.cover.sides, { left: mid.x - BODY.rx * bird.k, right: mid.x + BODY.rx * bird.k, top: mid.y - BODY.ry * bird.k, bottom: mid.y + BODY.ry * bird.k });
    this.sprite.visible = x < view.right && y < view.bottom && x + b.right - b.left > view.left && y + b.bottom - b.top > view.top;
    if (!this.sprite.visible) return this.hide();
    this.sprite.zIndex = z;
    this.sprite.position.set(x, y);
    this.fit(Math.ceil((b.right - b.left) * scale), Math.ceil((b.bottom - b.top) * scale));
    this.sprite.scale.set(1 / scale);
    this.c.setTransform(1, 0, 0, 1, 0, 0);
    this.c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.c.setTransform(scale, 0, 0, scale, -(from.x + b.left) * scale, -(from.y + b.top) * scale);
    this.c.lineCap = this.c.lineJoin = 'round';
    paint(this.c, bird);
    this.sprite.texture.source.update();
  }

  /** A canvas of this size, kept while it stays the same. */
  private fit(width: number, height: number): void {
    const key = `${width}x${height}`;
    if (key === this.key) return;
    this.key = key;
    this.canvas.width = width;
    this.canvas.height = height;
    const old = this.sprite.texture;
    this.sprite.texture = new Texture({ source: new CanvasSource({ resource: this.canvas, width, height }) });
    if (old !== Texture.EMPTY) old.destroy(true);
  }
}

/** The robin with what belongs to it: the bath's water before it and its rings and drops, the birdhouse's door. */
function paint(c: CanvasRenderingContext2D, b: Bird): void {
  const ring = (x: number, y: number, u: number | undefined, rx: number, ry: number) => {
    if (!u || u >= 1) return;
    c.save();
    c.globalAlpha = 1 - u;
    c.beginPath();
    c.ellipse(x, y, rx * (0.35 + 0.65 * u), ry * (0.35 + 0.65 * u), 0, 0, 2 * Math.PI);
    c.strokeStyle = LINE;
    c.lineWidth = 2.4;
    c.stroke();
    c.restore();
  };
  ring(24.68, -159.4, b.drink, 17, 4.2);
  ring(17, -140, b.splash, 36, 6);
  ring(7, -140, b.trace, 46, 7);
  c.save();
  if (b.inside && (b.emerge !== 0 || (b.time as number) < 0.51)) {
    c.beginPath();
    c.arc(HOLE.x, HOLE.y, HOLE.r, 0, 2 * Math.PI);
    // The bill passes in front of the door's edge once the head is up.
    if (b.emerge === 0) {
      const x = (b.flip ? 14 : -14) * ease(((b.time as number) - 0.37) / 0.13);
      c.moveTo(x + HOLE.r, HOLE.y);
      c.arc(x, HOLE.y, HOLE.r, 0, 2 * Math.PI);
    }
    c.clip();
  }
  let water: Path2D | null = null;
  if (b.wet) {
    const [w, y] = [b.waterWidth!, b.waterY!];
    water = new Path2D();
    water.moveTo(b.x - w, y - 2);
    water.quadraticCurveTo(b.x, y + 4, b.x + w, y - 2);
    const above = new Path2D(water);
    for (const [px, py] of [[180, y - 2], [180, -350], [-180, -350], [-180, y - 2]] as const) above.lineTo(px, py);
    above.closePath();
    c.clip(above);
  }
  c.save();
  c.translate(b.x, b.y);
  c.scale(b.flip ? -b.k : b.k, b.k);
  drawRobin(c, b);
  c.restore();
  c.restore();
  if (water) {
    c.strokeStyle = LINE;
    c.lineWidth = 3;
    c.stroke(water);
  }
  for (const d of b.drops ?? []) {
    if (d.size <= 0) continue;
    c.save();
    c.translate(d.x, d.y + b.waterY!);
    c.rotate(d.angle);
    c.scale(d.size * 0.54, d.size * 0.54);
    const drop = new Path2D('M0 10 Q-15 -7 0 -9 Q14 -6 0 10Z');
    c.fillStyle = '#b5eff1';
    c.fill(drop);
    c.strokeStyle = '#447875';
    c.lineWidth = 2.6;
    c.stroke(drop);
    c.restore();
  }
}

/** The map's soft shadow at a robin's feet, as Astra drew it: half its width and height, and how far above them. */
const SHADOW = { rx: 73.8, ry: 16.8, y: -3 };
/** The lawn the two hop on, where nothing stands. */
const LAWN = { x: 1385, y: 2999 };

/** Where the robins live on this map: its bird bath, its birdhouse and the lawn. */
export function birdPlaces(map: MapData): BirdPlaces {
  const at = (o: Spot | undefined) => (o ? { x: o.x, y: o.y } : LAWN);
  return { bath: at(map.decorations.find((d) => d.definition === 'bird_bath')), house: at(map.objects.find((o) => o.kind === 'birdhouse')), grass: LAWN };
}

export interface BirdPlaces {
  bath: Spot;
  house: Spot;
  grass: Spot;
}

export class BirdsView {
  private readonly bath: { visitor: Visitor; drawn: Drawn };
  private readonly grass: { visitor: Visitor; drawn: Drawn; shadow: Sprite; size: Spot }[];
  private readonly lodger: { lodger: Lodger; drawn: Drawn };

  constructor(
    places: BirdPlaces,
    /** The soft shadow the map's things have, for the two in the grass. */
    makeShadow: () => Sprite,
    layer: Container,
    ground: Container,
    addCover: (c: Cover) => void,
    /** The birdhouse, which its robin fades with. */
    private readonly house: Container | undefined,
  ) {
    const make = (at: Spot) => {
      const drawn = new Drawn(at);
      layer.addChild(drawn.sprite);
      addCover(drawn.cover);
      return drawn;
    };
    // Two rounds at the bath and it is off for a while; the pair in the grass stays until someone comes.
    this.bath = { visitor: new Visitor('birds-bath', places.bath, 0, 2), drawn: make(places.bath) };
    this.grass = [0, 1].map((i) => {
      const shadow = makeShadow();
      shadow.visible = false;
      ground.addChild(shadow);
      const { width, height } = shadow;
      return { visitor: new Visitor('birds-grass', places.grass, i), drawn: make(places.grass), shadow, size: { x: (2 * SHADOW.rx) / width, y: (2 * SHADOW.ry) / height } };
    });
    this.lodger = { lodger: new Lodger(places.house), drawn: make(places.house) };
  }

  /** One frame. `zoom`: screen px per world unit; `kids`: where kids stand, or are held; `still`: reduced motion. */
  update(dt: number, view: View, zoom: number, kids: readonly Spot[], still: boolean): void {
    const scale = Math.min(SHARPEST, Math.max(STEP, Math.ceil(zoom / STEP) * STEP));
    const { bath, lodger } = this;
    const b = bath.visitor.update(dt, view, kids, still);
    if (b) {
      const there = bath.visitor.doing === 'there' || still;
      bath.drawn.show(b, there ? BATH : null, scale, view, over(b, there, bath.visitor.place.y));
    } else bath.drawn.hide();
    for (const [i, g] of this.grass.entries()) {
      const bird = g.visitor.update(dt, view, kids, still);
      g.shadow.visible = bird !== null;
      if (!bird) {
        g.drawn.hide();
        continue;
      }
      const there = g.visitor.doing === 'there' || still;
      const feet = i ? 14 : -18;
      g.drawn.show(bird, null, scale, view, over(bird, there, g.visitor.place.y + feet));
      // Its shadow stays on the ground: a little smaller at the top of a hop, and gone once the bird is up.
      const high = Math.max(0, feet - bird.y);
      const k = 0.55 - 0.1 * Math.min(1, high / 18);
      g.shadow.position.set(g.visitor.place.x + bird.x, g.visitor.place.y + feet + SHADOW.y * k);
      g.shadow.scale.set(g.size.x * k, g.size.y * k);
      g.shadow.alpha = 1 - Math.min(1, Math.max(0, high - 18) / 60);
    }
    const l = lodger.lodger.update(dt, still);
    if (l) {
      lodger.drawn.show(l, HOUSE, scale, view, lodger.lodger.place.y + 1);
      lodger.drawn.sprite.alpha = Math.min(lodger.drawn.sprite.alpha, this.house?.alpha ?? 1);
    } else lodger.drawn.hide();
  }

  /** Test hook: what each robin does, and whether it is drawn. */
  shown(): { place: 'bath' | 'grass' | 'house'; doing: string; visible: boolean }[] {
    return [
      { place: 'bath', doing: this.bath.visitor.doing, visible: this.bath.drawn.sprite.visible },
      ...this.grass.map((g) => ({ place: 'grass' as const, doing: g.visitor.doing, visible: g.drawn.sprite.visible })),
      { place: 'house', doing: 'there', visible: this.lodger.drawn.sprite.visible },
    ];
  }
}

/** On its feet it stands among the kids by its ground; in the air it is over them all. */
const over = (b: Bird, there: boolean, ground: number): number => (there || !(b.flight as number) ? ground + 1 : ALOFT);
