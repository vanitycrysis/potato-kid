import { expect, test, type Page } from '@playwright/test';
import { boot } from './helpers';

// The menus on narrow phones (look review of #166): no word is split over two lines, nothing hangs
// over the page's edge, and the counts stand beside their marks.

const nav = (page: Page, key: string) => page.locator(`[data-nav=${key}]`).click();
const tool = async (page: Page, key: string) => {
  await nav(page, 'notebook');
  await page.locator(`.sheet[role=dialog] [data-row=${key}]`).click();
};
const tab = async (page: Page, name: string) => {
  await nav(page, 'garden');
  await page.getByRole('dialog').getByRole('tab', { name }).click();
};
const food = async (page: Page) => {
  await tab(page, 'Fields');
  await page.getByRole('dialog').getByRole('button', { name: /^View field/ }).first().click();
};

const bias = async (page: Page) => {
  // Its button is at its longest once it is built.
  await page.evaluate(() => window.__PK__!.debugCommand!({ type: 'upgrade', building: 'bias' }));
  await tool(page, 'bias');
};
const review = async (page: Page) => {
  await page.evaluate(() => {
    const pk = window.__PK__!;
    for (const [i, t] of ['plain', 'firefighter'].entries()) pk.debugCommand!({ type: 'plant', plot: 0, kidIds: [pk.debugAdd!(t, 1500 + 150 * i, 2500)] });
  });
  await tab(page, 'Plots');
  await page.getByRole('dialog').getByRole('button', { name: /plot/i }).first().click();
};

const PAGES: [string, (page: Page) => Promise<void>][] = [
  ['Notebook', (p) => nav(p, 'notebook')],
  ['Pantry', (p) => tool(p, 'pantry')],
  ['Capacity', (p) => tool(p, 'capacity')],
  ['Spawn bias', (p) => tool(p, 'bias')],
  ['Wishes and clues', (p) => tool(p, 'wishes')],
  [
    'A wish on its kid’s page',
    async (p) => {
      await tool(p, 'wishes');
      await p.locator('.wish-entry').first().click();
    },
  ],
  ['Potato-Dex', (p) => nav(p, 'dex')],
  ['Plots', (p) => tab(p, 'Plots')],
  ['Fields', (p) => tab(p, 'Fields')],
  ['Spawn rate', (p) => tab(p, 'Spawn rate')],
  ['Field 1', food],
  [
    'Food for Field 1',
    async (p) => {
      await food(p);
      await p.locator('.field-change-food').click();
    },
  ],
  ['Spawn bias, built', bias],
  ['Compendium', (p) => tool(p, 'compendium')],
  ['A plot being filled', review],
  [
    'A kid in the Dex',
    async (p) => {
      await nav(p, 'dex');
      await p.locator('.dex-tile[data-kid=plain]').click();
    },
  ],
];

async function garden(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 700 });
  await boot(page, '?seed=3&debug=1&calm=1');
  await page.evaluate(() => {
    const pk = window.__PK__!;
    pk.debugGive!({ materials: 5000, pantry: { mushroom: 2, berries: 3, apple: 3 } });
    pk.debugCommand!({ type: 'unlockField' });
    pk.debugCommand!({ type: 'setFieldFood', field: 0, food: 'apple' });
    const id = pk.debugAdd!('plain', 1300, 2500);
    pk.debugCommand!({ type: 'farm', field: 0, kidIds: [id] });
    // The longest names there are, in a wish and in clues at each step; one of them solved.
    const at = pk.debugAdd!('ice_sculptor', 1700, 2900);
    pk.debugWishes!({
      open: [{ kidId: at, type: 'ice_sculptor', want: { kind: 'food', food: 'berry_jam' } }],
      progress: 0,
      clues: [
        { recipe: 'glassblower|greenhouse', known: 'glassblower' },
        { recipe: 'gardener|glassblower', known: 'glassblower', options: ['gardener', 'firefighter', 'blacksmith'] },
      ] as never,
    });
  });
}

/** Words of the open page that are split over two lines, and texts that reach over its edges. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const sheet = document.querySelector('.sheet[role=dialog]')!;
    const edge = sheet.getBoundingClientRect();
    const out: string[] = [];
    const walk = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const box = n.parentElement!.getBoundingClientRect();
      if (box.width < 2 || getComputedStyle(n.parentElement!).fontSize === '0px') continue;
      for (const m of n.textContent!.matchAll(/[^\s-]+/g)) {
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0.5).map((r) => Math.round(r.top)));
        if (tops.size > 1) out.push(`"${m[0]}" split`);
        const r = range.getBoundingClientRect();
        if (r.width && (r.left < edge.left + 12 || r.right > edge.right - 12)) out.push(`"${m[0]}" over the edge`);
      }
    }
    return out;
  });

for (const width of [320, 360, 390]) {
  test(`${width} px: every page keeps its words whole and inside`, async ({ page }) => {
    // Every page of the game, one after another: a busy computer needs over 30 s.
    test.slow();
    await garden(page, width);
    for (const [name, open] of PAGES) {
      await open(page);
      await page.waitForTimeout(450);
      expect.soft(await faults(page), name).toEqual([]);
      // A plot's own page goes back to the plots first.
      await expect(async () => {
        await page.keyboard.press('Escape');
        await expect(page.locator('.sheet[role=dialog]')).toHaveCount(0, { timeout: 600 });
      }).toPass();
    }
  });
}

for (const width of [384, 400]) {
  test(`${width} px: the arrow to what the Compendium brings stands free (look review, #166)`, async ({ page }) => {
    await garden(page, width);
    await tool(page, 'compendium');
    await page.waitForTimeout(450);
    const gap = await page.locator('.sheet[role=dialog] .compare').evaluate((n) => {
      const words = document.createRange();
      words.selectNodeContents(n.querySelector('.compare-value-small')!);
      const box = n.getBoundingClientRect();
      return Math.min(...[...words.getClientRects()].map((r) => r.left)) - (box.left + box.width / 2);
    });
    // The arrow is drawn in the middle 12 px of its picture.
    expect(gap).toBeGreaterThan(8);
  });
}

test('360 px: a ripe plot’s Harvest sprout is on one line (look review, #166)', async ({ page }) => {
  await garden(page, 360);
  await page.evaluate(() => {
    const pk = window.__PK__!;
    pk.debugCommand!({ type: 'plant', plot: 0, kidIds: ['plain', 'fire', 'snow'].map((t, i) => pk.debugAdd!(t, 1500 + 150 * i, 2500)) });
    pk.debugCommand!({ type: 'startGrowing', plot: 0 });
    pk.debugReadySeed!(0, 'gift', true);
  });
  await tab(page, 'Plots');
  const button = page.getByRole('dialog').getByRole('button', { name: 'Harvest sprout' });
  await expect(button).toBeVisible();
  expect(await button.evaluate((n) => {
    const r = document.createRange();
    r.selectNodeContents(n);
    return r.getBoundingClientRect().height;
  })).toBeLessThan(32);
});

test('360 px: a long amount and a full map stay beside their marks, on one line', async ({ page }) => {
  await garden(page, 360);
  await page.evaluate(() => {
    const pk = window.__PK__!;
    pk.debugGive!({ materials: 999.4e6 });
    for (let i = 0; i < 10; i++) pk.debugAdd!('plain', 1100 + 90 * i, 2700);
  });
  await expect(page.locator('.hud-stat').nth(2)).toContainText(/1\d\/12/);
  const heights = await page.locator('.hud-stat').evaluateAll((c) => c.map((n) => Math.round(n.getBoundingClientRect().height)));
  expect(heights).toEqual([44, 44, 44]);
});
