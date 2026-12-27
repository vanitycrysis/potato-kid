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
/** What each one's canvas takes in about its place, over its whole scene: the bath and its drops, or the birdhouse's door. */
const BATH: Box = { left: -111, top: -289, right: 125, bottom: -130 };
const HOUSE: Box = { left: -44, top: -231, right: 46, bottom: -151 };
/** About the feet of one that flies or hops, for a robin of size 1; and the largest one flies. */
const BIRD: Box = { left: -57, top: -85, right: 57, bottom: 7 };
const LARGEST = 1.17;
/** Canvas pixels for each world unit: as the screen shows it, in steps, up to a phone's nearest zoom. */
const SHARPEST = 1.5;
const STEP = 0.5;
const room = (b: Box, k = 1): number => 4 * Math.ceil((b.right - b.left) * k * SHARPEST) * Math.ceil((b.bottom - b.top) * k * SHARPEST);
/** The most all four canvases ever take as textures (`budget.test.ts`). */
export const BIRD_BYTES = room(BATH) + room(HOUSE) + 2 * room(BIRD, LARGEST);
/** Over every kid while it flies: it fades over a face like all the rest (D-045). */
const ALOFT = 5e5;
/** A pixel of it at least this solid (0 to 255) hides what is under it. */
const SOLID = 40;
const LINE = '#e6ffef';

/** One robin's canvas on the map. */
class Drawn {
  readonly sprite = new Sprite({ texture: Texture.EMPTY, eventMode: 'none', visible: false });
  readonly cover: Cover;
  private readonly canvas = document.createElement('canvas');
  private readonly c = this.canvas.getContext('2d', { willReadFrequently: true })!;
  private key = '';
  private scale = 1;
  /** Its picture's pixels, read only when a kid's face is somewhere under it. */
  private pixels: Uint8ClampedArray | null = null;

  constructor(private place: Spot) {
    this.cover = {
      nodes: [this.sprite],
      x: place.x,
      y: place.y,
      sides: { left: 0, top: 0, right: 0, bottom: 0 },
      shapes: [(x, y) => this.solid(this.cover.x + x, this.cover.y + y)],
    };
  }

  /** Its place is elsewhere now. */
  settle(place: Spot): void {
    this.hide();
    this.place = place;
    [this.cover.x, this.cover.y] = [place.x, place.y];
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
    this.cover.y = z;
    Object.assign(this.cover.sides, { left: from.x + b.left, right: from.x + b.right, top: y - z, bottom: y + b.bottom - b.top - z });
    this.sprite.visible = x < view.right && y < view.bottom && x + b.right - b.left > view.left && y + b.bottom - b.top > view.top;
    if (!this.sprite.visible) return this.hide();
    this.sprite.zIndex = z;
    this.sprite.position.set(x, y);
    this.fit(Math.ceil((b.right - b.left) * scale), Math.ceil((b.bottom - b.top) * scale));
    this.sprite.scale.set(1 / scale);
    this.scale = scale;
    this.pixels = null;
    this.c.setTransform(1, 0, 0, 1, 0, 0);
    this.c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.c.setTransform(scale, 0, 0, scale, -(from.x + b.left) * scale, -(from.y + b.top) * scale);
    this.c.lineCap = this.c.lineJoin = 'round';
    paint(this.c, bird);
    this.sprite.texture.source.update();
  }

  /** Whether it is drawn at world point (x, y): its wings, tail and bill as well as its body (Codex review, #168). */
  private solid(x: number, y: number): boolean {
    const { width, height } = this.canvas;
    const [i, j] = [Math.floor((x - this.sprite.x) * this.scale), Math.floor((y - this.sprite.y) * this.scale)];
    if (!this.sprite.visible || i < 0 || j < 0 || i >= width || j >= height) return false;
    this.pixels ??= this.c.getImageData(0, 0, width, height).data;
    return this.pixels[4 * (j * width + i) + 3]! > SOLID;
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
/** World units a robin keeps between itself and a decoration's ground. */
const ROOM = 50;
/** The lawn the two hop on, where nothing stands at first. */
const LAWN = { x: 1385, y: 2999 };

/** Where the robins live on this map: its birdhouse and the lawn. The bath's robin goes with the bath (`settle`). */
export function birdPlaces(map: MapData): BirdPlaces {
  const at = (o: Spot | undefined) => (o ? { x: o.x, y: o.y } : LAWN);
  return { house: at(map.objects.find((o) => o.kind === 'birdhouse')), grass: LAWN };
}

export interface BirdPlaces {
  house: Spot;
  grass: Spot;
}

export class BirdsView {
  /** The visitor: null while no bird bath stands anywhere. */
  private readonly bath: { visitor: Visitor | null; drawn: Drawn };
  /** The first garden is there from the start; what stands later, the player put there. */
  private settled = false;
  private readonly grass: { visitor: Visitor; drawn: Drawn; shadow: Sprite; size: Spot; shut: boolean }[];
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
    this.bath = { visitor: null, drawn: make(places.grass) };
    // The pair in the grass stays until someone comes.
    this.grass = [0, 1].map((i) => {
      const shadow = makeShadow();
      shadow.visible = false;
      ground.addChild(shadow);
      const { width, height } = shadow;
      return { visitor: new Visitor('birds-grass', places.grass, i), drawn: make(places.grass), shadow, size: { x: (2 * SHADOW.rx) / width, y: (2 * SHADOW.ry) / height }, shut: false };
    });
    this.lodger = { lodger: new Lodger(places.house), drawn: make(places.house) };
  }

  /** The garden has changed (D-130): `bath`, where a bird bath stands, if one does, and the ground of everything that stands. */
  settle(bath: Spot | null, grounds: readonly { minX: number; minY: number; maxX: number; maxY: number }[]): void {
    const was = this.bath.visitor?.place;
    if (bath?.x !== was?.x || bath?.y !== was?.y) {
      // Two rounds at the bath and it is off for a while.
      this.bath.visitor = bath && new Visitor('birds-bath', { x: bath.x, y: bath.y }, 0, 2);
      if (this.settled) this.bath.visitor?.come();
      this.bath.drawn.settle(bath ?? LAWN);
    }
    this.settled = true;
    for (const g of this.grass) {
      const [x, y] = [g.visitor.place.x + g.visitor.home.x, g.visitor.place.y];
      g.shut = grounds.some((b) => x > b.minX - ROOM && x < b.maxX + ROOM && y > b.minY - ROOM && y < b.maxY + ROOM);
    }
  }

  /** One frame. `zoom`: screen px per world unit; `kids`: where kids stand, or are held; `still`: reduced motion. */
  update(dt: number, view: View, zoom: number, kids: readonly Spot[], still: boolean): void {
    const scale = Math.min(SHARPEST, Math.max(STEP, Math.ceil(zoom / STEP) * STEP));
    const { bath, lodger } = this;
    const b = bath.visitor?.update(dt, view, kids, still);
    if (b && bath.visitor) {
      const there = bath.visitor.doing === 'there' || still;
      bath.drawn.show(b, there ? BATH : null, scale, view, over(b, there, bath.visitor.place.y));
    } else bath.drawn.hide();
    for (const [i, g] of this.grass.entries()) {
      // Something stands where it would hop: as good as somebody.
      const bird = g.visitor.update(dt, view, g.shut ? [g.visitor.place, ...kids] : kids, still);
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
      { place: 'bath', doing: this.bath.visitor?.doing ?? 'away', visible: this.bath.drawn.sprite.visible },
      ...this.grass.map((g) => ({ place: 'grass' as const, doing: g.visitor.doing, visible: g.drawn.sprite.visible })),
      { place: 'house', doing: 'there', visible: this.lodger.drawn.sprite.visible },
    ];
  }
}

/** On its feet it stands among the kids by its ground; in the air it is over them all. */
const over = (b: Bird, there: boolean, ground: number): number => (there || !(b.flight as number) ? ground + 1 : ALOFT);
