import { Container, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { mapData } from '../content/artData';
import { Cottage } from './mapView';
import { splashDrop, SPLASH_DROPS, SPLASH_SECONDS, splashing } from './breeze';
import { coverOf, fade, FADED, hides, type Hidden } from './scenery';
import { Sheet } from './sheet';

// What fades over a kid (D-045, D-125): only what is really drawn over its eyes or its mouth.
const map = mapData!;
const sheet = new Sheet(map, Texture.WHITE);
const place = (name: string) => map.decorations.find((d) => d.definition === name)!;
const cover = (name: string, site?: number) => coverOf(sheet, [new Container()], place(name).x, place(name).y, [{ name, at: [1, 0, 0, 1, 0, 0] }], site);
/** A kid standing at (x, y) from a decoration's ground, its face where a round one's is. */
const kid = (name: string, x: number, y: number, site: number | null = null): Hidden => {
  const d = place(name);
  return { x: d.x + x, y: d.y + y, faceX: d.x + x, faceY: d.y + y - 76, site };
};

describe('what hides a kid’s face', () => {
  it('the bird bath over a kid just behind it (Codex review, #165)', () => {
    expect(hides(cover('bird_bath'), kid('bird_bath', 0, -61))).toBe(true);
  });

  it('nothing hides a kid in front of it, nor one well behind or beside it', () => {
    const bath = cover('bird_bath');
    expect(hides(bath, kid('bird_bath', 0, 10))).toBe(false);
    expect(hides(bath, kid('bird_bath', 0, -300))).toBe(false);
    expect(hides(bath, kid('bird_bath', 260, -61))).toBe(false);
  });

  it('a kid at the very edge of being hidden never makes it blink', () => {
    const bath = cover('bird_bath');
    const [behind, clear] = [kid('bird_bath', 0, -61), kid('bird_bath', 260, -61)];
    for (let i = 0; i < 60; i++) fade(bath, [behind], 1 / 60);
    // In and out of it twice a second, as breathing does: it stays as it is.
    for (let i = 0; i < 240; i++) {
      fade(bath, [i % 30 < 15 ? clear : behind], 1 / 60);
      expect(bath.nodes[0]!.alpha).toBeCloseTo(FADED, 5);
    }
    for (let i = 0; i < 90; i++) fade(bath, [clear], 1 / 60);
    expect(bath.nodes[0]!.alpha).toBe(1);
  });

  it('the decoration a kid sits in is part of the picture, and still hides another kid', () => {
    const bath = cover('bird_bath', 3);
    expect(hides(bath, kid('bird_bath', 0, -61, 3))).toBe(false);
    expect(hides(bath, kid('bird_bath', 0, -61, 1))).toBe(true);
  });

  it('the open middle of the swing hides nobody; its beam does', () => {
    const swing = cover('swing');
    expect(hides(swing, kid('swing', 0, -40))).toBe(false);
    const top = swing.sides.top;
    expect(hides(swing, kid('swing', 0, top + 76 + 12))).toBe(true);
  });

  it('the roof’s sprout is part of what hides a kid behind the cottage, at every level', () => {
    const layer = new Container();
    const cottage = new Cottage(sheet, map.garden, layer, new Container());
    for (const level of [1, 5, 10]) {
      cottage.update(level, null, 0);
      const { x, y } = map.garden;
      // Up the middle of the roof, somewhere above the house itself, the leaves reach a face.
      const over = Array.from({ length: 60 }, (_, i) => cottage.top - 100 + i * 4).some((faceY) => faceY < cottage.top - 16 && hides(cottage.cover, { x, y: y - 100, faceX: x, faceY, site: null }));
      expect(over, `level ${level}`).toBe(true);
    }
  });

  it('a kid is small enough for the door it comes through, and never larger than itself', () => {
    const cottage = new Cottage(sheet, map.garden, new Container(), new Container());
    cottage.update(1, null, 0);
    const small = cottage.fit({ left: -60, right: 60, top: -130 });
    cottage.update(5, null, 0);
    const large = cottage.fit({ left: -60, right: 60, top: -130 });
    expect(small).toBeGreaterThan(0.2);
    expect(small).toBeLessThan(large);
    expect(large).toBeLessThanOrEqual(0.77);
    expect(cottage.fit({ left: -60, right: 90, top: -200 })).toBeLessThan(large);
  });

  it('every standing part says what it covers', () => {
    const { of } = map.shapes;
    for (const o of map.objects) for (const [part] of o.parts) expect(of, map.names[part]).toHaveProperty(map.names[part]!);
    for (const d of map.decorations) expect(of).toHaveProperty(d.definition);
  });
});

describe('what grows behind a field’s bed', () => {
  it('lies under it, and hides nobody', () => {
    const low = map.objects.filter((o) => o.low);
    expect(low.length).toBeGreaterThan(0);
    for (const o of low) expect(map.fields.some((f) => o.y < f.y && Math.abs(o.x - f.x) < 400)).toBe(true);
  });
});

describe('a splash', () => {
  it('comes round without a jump, its drops in the air only now and then', () => {
    const [a, b] = [splashing(0), splashing(SPLASH_SECONDS - 1e-6)];
    expect(Math.abs(a.bob - b.bob)).toBeLessThan(0.5);
    expect(Math.abs(a.hit - b.hit)).toBeLessThan(0.01);
    const flying = (t: number) => Array.from({ length: SPLASH_DROPS }, (_, i) => splashDrop(i, t)).filter(Boolean).length;
    expect(flying(0)).toBe(0);
    expect(flying(0.55)).toBeGreaterThan(1);
    expect(flying(2.9)).toBe(0);
  });
});
