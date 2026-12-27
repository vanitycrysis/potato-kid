import { describe, expect, it } from 'vitest';
import type { DecorState } from '../sim/decor';
import { countLine, listed, matches, misfitLine, pieces } from './catalogue';

const shape = (name: string, seats = 0, water?: number) => ({ name, seats: Array.from({ length: seats }, () => [0, 0] as [number, number]), ...(water ? { water } : {}) });
const shapes = { bench: shape('Bench', 2), swing: shape('Swing', 1), daisy_pot: shape('Daisy pot'), shell_pool: shape('Shell pool', 1, 30), keepsake_flower: shape('Petal post'), keepsake_baker: shape('Cat loaf') };
const shop = { shell_pool: 432, daisy_pot: 6, hay_wagon: 648 };
const decor: DecorState = { owned: { bench: 1, swing: 1, daisy_pot: 3, keepsake_flower: 1 }, placed: [{ id: 'bench', x: 0, y: 0 }, null, { id: 'daisy_pot', x: 1, y: 1 }], recent: ['keepsake_flower', 'swing'] };
const all = pieces(decor, shapes, shop);
const ids = (tab: Parameters<typeof listed>[1]) => listed(all, tab, decor.recent).map((p) => p.id);

describe('the catalogue of decorations', () => {
  it('lists what the player has or can buy, never a keepsake still to come or a piece not drawn', () => {
    expect(all.map((p) => p.id).sort()).toEqual(['bench', 'daisy_pot', 'keepsake_flower', 'shell_pool', 'swing']);
    expect(all.find((p) => p.id === 'daisy_pot')).toMatchObject({ sites: [2], away: 2, price: 6, giver: null });
    expect(all.find((p) => p.id === 'keepsake_flower')).toMatchObject({ sites: [], away: 1, price: null, giver: 'flower' });
  });

  it('puts what was last in the hand first, then the shop from the cheapest, then the rest', () => {
    expect(ids('all')).toEqual(['keepsake_flower', 'swing', 'daisy_pot', 'shell_pool', 'bench']);
    expect(ids('away')).toEqual(['keepsake_flower', 'swing', 'daisy_pot']);
    expect(ids('shop')).toEqual(['daisy_pot', 'shell_pool']);
    expect(ids('keepsakes')).toEqual(['keepsake_flower']);
  });

  it('finds a piece by its name, its giver, its seats or its water', () => {
    const found = (q: string) => all.filter((p) => matches(p, q, p.giver === 'flower' ? 'Flower Kid' : '')).map((p) => p.id);
    expect(found('flower')).toEqual(['keepsake_flower']);
    expect(found('  POST kid ')).toEqual(['keepsake_flower']);
    expect(found('2 seats')).toEqual(['bench']);
    expect(found('splash')).toEqual(['shell_pool']);
    expect(found('')).toHaveLength(5);
    expect(found('rocket')).toEqual([]);
  });

  it('says how many there are, and why one can\'t stand somewhere', () => {
    expect(countLine(all.find((p) => p.id === 'daisy_pot')!)).toBe('1 in garden · 2 away');
    expect(countLine(all.find((p) => p.id === 'bench')!)).toBe('1 in garden');
    expect(misfitLine({ why: 'seat', of: 'bench' }, (id) => shapes[id as 'bench'].name)).toBe('Leave room to get to the bench.');
    expect(misfitLine({ why: 'scenery' }, String)).toBe('Try a clear patch of grass.');
  });
});
