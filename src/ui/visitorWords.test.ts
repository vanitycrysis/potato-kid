import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { mapData, visitorsData } from '../content/artData';
import { inWords, lineOf, receipt, termsOf, waitingLine } from './visitorWords';

const shapes = mapData!.play.seats;
const { guests } = content.balance.visitors;
const { visitors } = visitorsData!;

type State = Parameters<typeof termsOf>[1];
const garden = (over: { pantry?: Record<string, number>; materials?: number; placed?: unknown[]; kids?: unknown[]; farming?: unknown[] } = {}) =>
  ({ pantry: over.pantry ?? {}, materials: over.materials ?? 0, decor: { placed: over.placed ?? [] }, fields: [{ workers: over.farming ?? [] }], world: { kids: over.kids ?? [] } }) as unknown as State;
const terms = (who: string, state: State, price = 0, clue = false) => termsOf(content, state, { who, price }, visitors[who]!.name, shapes, clue);

describe('what a visitor says and asks (D-130)', () => {
  it('Astra’s words and the rules are about the same guests, business and gifts', () => {
    const kinds = { trade: ['bites', 'materials'], favour: ['seat', 'feed'], news: ['letter'] };
    expect(Object.keys(visitors).sort()).toEqual(Object.keys(guests).sort());
    for (const [who, art] of Object.entries(visitors)) {
      const { business, gift } = guests[who]!;
      expect(art.gift, who).toBe(gift);
      expect(kinds[art.business], who).toContain(business.kind);
      if (gift) expect(shapes[gift], gift).toBeDefined();
      for (const [beat, lines] of Object.entries(art.lines)) {
        expect(lines.length, `${who} ${beat}`).toBe(2);
        // A price in a line only where there is one.
        if (!['bites', 'materials'].includes(business.kind)) expect(lines.join()).not.toContain('{n}');
      }
    }
  });

  it('a line is the visit’s own, with the price in words or figures', () => {
    const at = (who: string, lines: number, price: number) => lineOf(visitors[who]!, { lines, price }, 'asking', guests[who]!.business.kind);
    for (const lines of [0, 2]) {
      expect(at('pip', lines, 2)).toMatch(/\btwo\b/i);
      expect(at('dell', lines, 1250)).toContain('1,250');
      expect(at('pip', lines, 2) + at('dell', lines, 90)).not.toContain('{');
    }
    expect(at('pip', 0, 2)).not.toBe(at('pip', 2, 2));
    // The other beats' lines don't change this one.
    expect(at('pip', 0b1101, 2)).toBe(at('pip', 0, 2));
    expect([inWords(1, true), inWords(1, false), inWords(12, true)]).toEqual(['One', 'one', '12']);
  });

  it('Pip: bites it can or can’t have', () => {
    const rich = terms('pip', garden({ pantry: { apple: 5 } }), 2);
    expect(rich.rows.map((r) => [r.title, r.line])).toEqual([['2 bites of apple', '5 bites in the pantry'], ['Berry pincushion', 'From Pip · For looks']]);
    expect(rich.act).toEqual({ face: 'Trade 2 bites', label: 'Trade 2 bites of apple for Berry pincushion', ready: true });
    const one = terms('pip', garden({ pantry: { apple: 1 } }), 2);
    expect([one.rows[0].line, one.foot, one.act.ready]).toEqual(['1 bite in the pantry', 'One more bite needed. Pip can wait.', false]);
    expect(terms('pip', garden(), 2).foot).toBe('Two bites needed. Pip can wait.');
  });

  it('Dell: Materials, to the last one', () => {
    expect(terms('dell', garden({ materials: 90 }), 90).act).toEqual({ face: 'Trade 90', label: 'Trade 90 Materials for Log engine', ready: true });
    const poor = terms('dell', garden({ materials: 89 }), 90);
    expect([poor.act.ready, poor.foot]).toEqual([false, 'You need 90 Materials. Dell can wait.']);
  });

  it('Moss: the bench with the most room, a busy one, and none', () => {
    const kid = (site: number) => ({ id: 1, type: 'plain', activity: { kind: 'visit', site } });
    const benches = [{ id: 'bench', x: 0, y: 0 }, null, { id: 'flower_bench', x: 9, y: 9 }];
    const some = terms('moss', garden({ placed: benches, kids: [kid(0)] }));
    expect([some.rows[0].line, some.go, some.act.ready]).toEqual(['Two places are free', { seat: 2 }, true]);
    expect(terms('moss', garden({ placed: benches, kids: [kid(0), kid(2)] })).rows[0].line).toBe('One place is free');
    expect(terms('moss', garden({ placed: benches.slice(0, 1), kids: [kid(0), kid(0)] })).rows[0].line).toBe('The bench is busy.');
    const none = terms('moss', garden());
    expect([none.rows[0].line, none.act.ready]).toEqual(['The bench is put away.', false]);
  });

  it('Dot: kids who would eat it, and none', () => {
    const hates = Object.entries(content.personality).find(([, p]) => p.hatedFood === 'apple')![0];
    const kids = [{ id: 4, type: hates, activity: {} }, { id: 7, type: 'plain', activity: {} }];
    expect(terms('dot', garden({ pantry: { apple: 1 }, kids })).go).toEqual({ feed: [7] });
    // One in a field eats there (Codex review).
    expect(terms('dot', garden({ pantry: { apple: 1 }, farming: kids })).go).toEqual({ feed: [7] });
    const nobody = terms('dot', garden({ pantry: { apple: 1 }, kids: kids.slice(0, 1) }));
    expect([nobody.act.ready, nobody.foot]).toEqual([false, 'No one wants apple just now.']);
    const bare = terms('dot', garden({ kids }));
    expect([bare.act.ready, bare.rows[0].line]).toEqual([false, 'No apple in the pantry.']);
  });

  it('Folio: only with a clue to give', () => {
    expect(terms('folio', garden(), 0, true)).toMatchObject({ foot: 'You’ve already done the kind part.', act: { ready: true } });
    expect(terms('folio', garden())).toMatchObject({ foot: 'I’ll keep this letter for you.', act: { ready: false } });
  });

  it('the receipt says what is left, and the return line where the guest is', () => {
    expect(receipt(content, garden({ pantry: { apple: 1 } }), 'pip', 'Pip')).toBe('Put away · From Pip · 1 bite left');
    expect(receipt(content, garden({ materials: 2366 }), 'dell', 'Dell')).toBe('Put away · From Dell · 2,366 Materials left');
    expect(receipt(content, garden(), 'moss', 'Moss')).toBe('Put away · From Moss');
    for (const sky of ['clear', 'breeze', 'rain', 'mist', 'rainbow', 'stars'] as const) expect(waitingLine('Pip', sky)).toMatch(/Pip.* arch|arch.*Pip/);
  });
});
