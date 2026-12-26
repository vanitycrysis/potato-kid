import { Container, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { mapData } from '../content/artData';
import type { Plot } from '../sim/game';
import { DEFAULT_LOOK } from '../sim/world';
import { plotAt, plotRect, plotShows, PlotsView, READY_SIGN_MIN_CSS, readySignRect } from './plotsView';
import { hides, type Cover } from './scenery';
import { Sheet } from './sheet';

// What each plot shows (GUI_MVP §15.2), as Applebrook draws it (D-125).
const map = mapData!;
const sheet = new Sheet(map, Texture.WHITE);
const sign = sheet.bounds('ripe_sign');
const grow = 100;
const kid = { id: 1, type: 'plain', look: DEFAULT_LOOK };
const filling = (n: number): Plot => ({ seed: { planted: Array.from({ length: n }, () => kid), sprout: null, grown: 0 } });
const growing = (grown: number, type = 'fire'): Plot => ({ seed: { planted: [kid, kid, kid], sprout: { type }, grown } });

describe('what a plot shows (GUI_MVP §15.2)', () => {
  it('empty: smooth soil and nothing in it', () => {
    expect(plotShows({ seed: null }, grow)).toEqual({ stage: 'empty', markers: 0, grown: 0 });
    expect(plotShows(filling(0), grow).stage).toBe('empty');
  });

  it('filling: a marker for each kid, up to five', () => {
    for (const n of [1, 3, 5]) expect(plotShows(filling(n), grow)).toEqual({ stage: 'filling', markers: n, grown: 0 });
  });

  it('growing by its progress, then ripe until it is tapped, also while it waits for a clear spot (D-088)', () => {
    expect(plotShows(growing(25), grow)).toEqual({ stage: 'growing', markers: 0, grown: 0.25 });
    expect(plotShows(growing(99.99), grow).stage).toBe('growing');
    expect(plotShows(growing(grow), grow).stage).toBe('ripe');
    expect(plotShows(growing(grow * 3), grow)).toEqual({ stage: 'ripe', markers: 0, grown: 1 });
  });

  it('never shows what the seed will be', () => {
    expect(plotShows(growing(50, 'hero'), grow)).toEqual(plotShows(growing(50), grow));
  });
});

describe('tapping a plot (GUI_MVP §15.2)', () => {
  const at = (n: number, p: { x: number; y: number }, zoom: number, ...more: [number?, ((i: number) => boolean)?]) => plotAt(map.plots, sign, n, p, zoom, ...more);
  const middle = (i: number) => {
    const r = plotRect(map.plots[i]!);
    return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
  };

  it('hits the tub drawn there, and never a locked plot', () => {
    const r = plotRect(map.plots[1]!);
    expect(at(4, middle(1), 1)).toBe(1);
    expect(at(1, middle(1), 1)).toBeNull();
    expect(at(4, { x: r.right + 30, y: r.top - 30 }, 1)).toBeNull();
  });

  it('zoomed out, a tap near a small plot still hits it: its envelope grows to 44 CSS px', () => {
    const c = middle(0);
    expect(at(1, { x: c.x, y: c.y + 105 }, 0.2)).toBe(0);
    expect(at(1, { x: c.x, y: c.y + 105 }, 1)).toBeNull();
  });

  it('where grown envelopes overlap, the nearest plot centre wins, then the lower index', () => {
    const [a, b] = [middle(1), middle(2)];
    const between = (k: number) => ({ x: a.x, y: a.y + k * (b.y - a.y) });
    // Far enough out that both reach the middle.
    const zoom = 44 / (Math.abs(b.y - a.y) * 1.2);
    expect(at(4, between(0.7), zoom)).toBe(2);
    expect(at(4, between(0.5), zoom)).toBe(1);
  });

  it("a ready plot's enlarged sign is that plot's, past its own tub too (§27.6; Codex review, #115)", () => {
    const zoom = 0.1;
    const s = readySignRect(sign, map.plots[0]!, zoom);
    expect((s.right - s.left) * zoom).toBeGreaterThanOrEqual(READY_SIGN_MIN_CSS - 1e-9);
    const p = { x: s.right - 1, y: s.top + 1 };
    expect(p.x).toBeGreaterThan(plotRect(map.plots[0]!).right);
    expect(at(1, p, zoom, 0)).toBeNull();
    expect(at(1, p, zoom, 0, () => true)).toBe(0);
  });

  it('where two ready signs overlap, the one lower on the map, drawn on top, is hit (Codex review round 2, #115)', () => {
    const places = [{ x: 500, y: 500, scale: 1 }, { x: 520, y: 470, scale: 1 }];
    const s = readySignRect(sign, places[1]!, 1);
    expect(plotAt(places, sign, 2, { x: s.left + 5, y: s.bottom - 5 }, 1, 44, () => true)).toBe(0);
  });
});

describe('drawing plots (§27.6)', () => {
  const view = () => {
    const layer = new Container();
    const ground = new Container();
    return { layer, ground, plots: new PlotsView(map.plots, sheet, layer, ground) };
  };

  it('stands each among the kids at its ground, a ripe one with its glow beneath them and its sign', () => {
    const { layer, plots } = view();
    plots.update([growing(grow), { seed: null }], grow, 0.18, 0);
    expect(layer.children.map((c) => c.zIndex)).toEqual([map.plots[0]!.y, map.plots[1]!.y]);
    expect(plots.ready(0.18).map((r) => r.glow)).toEqual([true, false]);
    expect(plots.ready(0.18)[0]!.signCss).toBeGreaterThanOrEqual(READY_SIGN_MIN_CSS - 1e-9);
    // Harvested: the sign and the glow go.
    plots.update([{ seed: null }, { seed: null }], grow, 0.18, 0);
    expect(plots.ready(0.18)).toEqual([{ glow: false, signCss: null }, { glow: false, signCss: null }]);
    expect(plots.shown()).toEqual(['empty:0', 'empty:0']);
  });

  it('a ripe sign hides what it is drawn over, at any zoom (Codex review, #165)', () => {
    const covers: Cover[] = [];
    const plots = new PlotsView(map.plots, sheet, new Container(), new Container(), (c) => covers.push(c));
    const p = map.plots[0]!;
    for (const zoom of [0.18, 0.8, 0.18]) {
      plots.update([growing(grow)], grow, zoom, null);
      const r = readySignRect(sign, p, zoom);
      const top = covers[0]!.y + covers[0]!.sides.top;
      expect(top).toBeLessThan(r.top + 2);
      // Just inside the sign's upper edge.
      expect(hides(covers[0]!, { x: p.x, y: p.y - 60, faceX: (r.left + r.right) / 2, faceY: r.top + 14, site: null }), `zoom ${zoom}`).toBe(true);
    }
  });

  it('reduced motion, turned on while a marker goes in: it is in, and stays still (Codex review, #168)', () => {
    const { layer, plots } = view();
    const last = () => {
      let found: Container | null = null;
      const look = (n: Container): void => (n.label === 'mark1' ? void (found = n) : n.children.forEach(look));
      look(layer);
      const m = found!;
      return JSON.stringify([m.x, m.y, m.scale.x, m.children.map((q) => [q.y, q.rotation, q.scale.y])]);
    };
    plots.update([filling(1)], grow, 0.4, 0, 0.1);
    plots.update([filling(2)], grow, 0.4, 0.1, 0.02);
    plots.update([filling(2)], grow, 0.4, 0.4, 0.25);
    const moving = last();
    plots.update([filling(2)], grow, 0.4, null, 0.02);
    const still = last();
    expect(still).not.toBe(moving);
    plots.update([filling(2)], grow, 0.4, null, 0.02);
    expect(last()).toBe(still);
  });

  it('a harvested plant and its sign hide what is behind them until they have faded (Codex review, #168)', () => {
    const covers: Cover[] = [];
    const plots = new PlotsView(map.plots, sheet, new Container(), new Container(), (c) => covers.push(c));
    const p = map.plots[0]!;
    const r = readySignRect(sign, p, 0.4);
    const kid = { x: p.x, y: p.y - 60, faceX: (r.left + r.right) / 2, faceY: r.top + 14, site: null };
    plots.update([growing(grow)], grow, 0.4, 0);
    for (const t of [0.01, 0.2, 0.4]) {
      plots.update([{ seed: null }], grow, 0.4, t, 0.1);
      expect(hides(covers[0]!, kid), `${t} s`).toBe(true);
    }
    for (const t of [0.6, 0.8, 1]) plots.update([{ seed: null }], grow, 0.4, t, 0.2);
    expect(hides(covers[0]!, kid)).toBe(false);
  });

  it('keeps in step with a save that has fewer plots', () => {
    const { layer, ground, plots } = view();
    plots.update([growing(10), filling(2)], grow, 0.4, null);
    // Each tub's shadow lies on the ground, never among the kids.
    expect(ground.children.map((c) => c.y)).toEqual([map.plots[0]!.y, map.plots[1]!.y]);
    plots.update([growing(10)], grow, 0.4, null);
    expect(plots.shown()).toEqual(['growing:0']);
    expect(layer.children).toHaveLength(1);
    expect(ground.children).toHaveLength(1);
  });
});
