import { describe, expect, it } from 'vitest';
import { MapCamera, ZOOM_MAX, ZOOM_MIN } from './mapCamera';

const WORLD = { width: 2160, height: 3840 };

/** A camera on a portrait phone, with the container it moves and a screen that can change. */
function camera(width = 540, height = 960) {
  const screen = { width, height };
  const root = { zoom: 0, x: 0, y: 0 };
  const at = {
    scale: { set: (z: number) => void (root.zoom = z) },
    position: { set: (x: number, y: number) => void ([root.x, root.y] = [x, y]) },
  } as unknown as ConstructorParameters<typeof MapCamera>[0];
  const cam = new MapCamera(at, () => screen, WORLD);
  cam.layout();
  cam.centerOn(1080, 1920);
  /** The world point drawn at a screen point, from the container as it is placed. */
  const under = (x: number, y: number) => ({ x: (x - root.x) / root.zoom, y: (y - root.y) / root.zoom });
  return { cam, screen, under };
}

describe('MapCamera', () => {
  it('fits 1080 units across a portrait screen, and keeps the centre when the screen changes', () => {
    const { cam, screen, under } = camera();
    expect(cam.zoom).toBeCloseTo(0.5);
    expect(under(270, 480)).toEqual({ x: 1080, y: 1920 });
    [screen.width, screen.height] = [960, 540];
    cam.layout();
    expect(under(480, 270).x).toBeCloseTo(1080);
    expect(under(480, 270).y).toBeCloseTo(1920);
  });

  it('stops at the edges of the world, where the overlays end', () => {
    const { cam, under } = camera();
    cam.setInsets(80, 100);
    cam.centerOn(-9999, -9999);
    expect(under(0, 80)).toEqual({ x: 0, y: 0 });
    cam.centerOn(9999, 9999);
    expect(under(540, 860).x).toBeCloseTo(WORLD.width);
    expect(under(540, 860).y).toBeCloseTo(WORLD.height);
  });

  it('zooms about a screen point, within its range', () => {
    const { cam, under } = camera();
    const before = under(200, 300);
    cam.zoomAt(200, 300, 1.5);
    expect(cam.factor).toBe(1.5);
    expect(under(200, 300).x).toBeCloseTo(before.x);
    expect(under(200, 300).y).toBeCloseTo(before.y);
    cam.zoomAt(200, 300, 99);
    expect(cam.factor).toBe(ZOOM_MAX);
    cam.zoomAt(200, 300, 0);
    expect(cam.factor).toBe(ZOOM_MIN);
  });

  it('a pan keeps the world under the finger; a quick lift flings on and dies out', () => {
    const { cam, under } = camera();
    cam.startPan(1, { x: 300, y: 500 }, 0);
    const held = under(300, 500);
    cam.movePan({ x: 280, y: 440 }, 16);
    cam.movePan({ x: 260, y: 380 }, 32);
    expect(under(260, 380).x).toBeCloseTo(held.x);
    expect(under(260, 380).y).toBeCloseTo(held.y);
    cam.endPan(true, 32);
    expect(cam.gesture).toBe(false);
    expect(cam.coasting).toBe(true);
    const y = cam.y;
    cam.coast(0.016);
    expect(cam.y).toBeGreaterThan(y);
    for (let i = 0; i < 200; i++) cam.coast(0.016);
    expect(cam.coasting).toBe(false);
    const rest = cam.y;
    cam.coast(0.016);
    expect(cam.y).toBe(rest);
  });

  it('no fling after a rest, nor from a cancelled touch', () => {
    for (const [fling, lift] of [[true, 200], [false, 16]] as const) {
      const { cam } = camera();
      cam.startPan(1, { x: 300, y: 500 }, 0);
      cam.movePan({ x: 300, y: 400 }, 16);
      cam.endPan(fling, lift);
      expect(cam.coasting).toBe(false);
    }
  });

  it('a pinch keeps the point between the fingers there; the finger that stays pans on from where it is', () => {
    const { cam, under } = camera();
    const mid = under(270, 480);
    cam.startPinch({ id: 1, x: 220, y: 480 }, { id: 2, x: 320, y: 480 });
    cam.movePinch(1, { x: 200, y: 500 });
    cam.movePinch(2, { x: 350, y: 500 });
    expect(cam.factor).toBeCloseTo(1.5);
    expect(under(275, 500).x).toBeCloseTo(mid.x);
    expect(under(275, 500).y).toBeCloseTo(mid.y);
    expect([cam.isPinching(2), cam.isPinching(3)]).toEqual([true, false]);
    cam.endPinch(1, true, 100);
    expect(cam.panning).toEqual({ pointerId: 2, x: 350, y: 500 });
    const { x, y } = cam;
    cam.movePan({ x: 350, y: 500 }, 116);
    expect([cam.x, cam.y]).toEqual([x, y]);
  });

  it('released, no finger moves it any more', () => {
    const { cam } = camera();
    cam.startPinch({ id: 1, x: 220, y: 480 }, { id: 2, x: 320, y: 480 });
    cam.release();
    expect([cam.gesture, cam.isPinching(), cam.panning]).toEqual([false, false, null]);
    const key = cam.key();
    cam.movePinch(1, { x: 0, y: 0 });
    cam.movePan({ x: 0, y: 0 }, 5);
    expect(cam.key()).toBe(key);
  });
});
