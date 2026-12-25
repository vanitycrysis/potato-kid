// `npm run art:sketches -- <folder>`: a sheet of costume sketches on the game's real kid (D-113).
// The folder holds `ideas.json` and the costume pieces as SVG on the 256 px canvas. This script
// draws the shared body and the shared face itself, from art/src, with the pieces behind and in
// front as the rig places them: a sketch can add to the kid, never redraw it.
//
// ideas.json: [{ "n": "01", "kid": "sail", "idea": "one line", "pieces": [
//   { "file": "01_sail.svg", "layer": "back"|"front", "attachTo": "head_top"|"torso"|"hand_right",
//     "fit": { "squat": [1.1, 0.94] } } ] }]      drawn on the round body, as docs/ART.md says
//
// Writes grey.png (numbers only, for the blind reading) and colour.png (names and ideas).
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('usage: npm run art:sketches -- <folder with ideas.json>');
const rig = JSON.parse(readFileSync('art/data/kid_rig_v2.json', 'utf8'));
const ideas = JSON.parse(readFileSync(join(dir, 'ideas.json'), 'utf8'));
const BODIES = ['round', 'squat'];

const uri = (file) => `data:image/svg+xml;base64,${readFileSync(file).toString('base64')}`;
const shared = (asset) => uri(join('art/src/kids', `${asset}.svg`));
const at = (body, name) => {
  const a = rig.bodies[body].frames.stand.attachments[name];
  if (!a) throw new Error(`no attachment "${name}"`);
  return a;
};
/** One 256 px layer whose `pivot` lands on `to`, scaled about it (as the rig view does). */
const layer = (src, to, pivot, scale = [1, 1]) =>
  `<img src="${src}" style="transform-origin:${pivot[0]}px ${pivot[1]}px;transform:translate(${to[0] - pivot[0]}px,${to[1] - pivot[1]}px) scale(${scale[0]},${scale[1]})">`;

function kid(idea, body, px) {
  const pieces = (which) =>
    (idea?.pieces ?? [])
      .filter((p) => p.layer === which)
      .map((p) => {
        if (/body|face/.test(basename(p.file))) throw new Error(`${p.file}: the body and the face come from the game, not from a sketch`);
        const a = at(body, p.attachTo);
        const fit = p.fit?.[body] ?? [1, 1];
        return layer(uri(join(dir, p.file)), a.position, at('round', p.attachTo).position, [a.scale[0] * fit[0], a.scale[1] * fit[1]]);
      })
      .join('');
  const face = at(body, 'face_centre');
  const inner =
    pieces('back') +
    layer(shared(rig.bodies[body].frames.stand.asset), [0, 0], [0, 0]) +
    layer(shared(rig.faces.classic.states.open), face.position, rig.faces.classic.sourcePivot, face.scale) +
    pieces('front');
  return `<span class="k" style="width:${px}px;height:${px}px"><span style="transform:scale(${px / 256})">${inner}</span></span>`;
}

const esc = (s) => String(s).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (cells, extra) => `<!doctype html><meta charset="utf8"><style>
body{margin:0;padding:18px;width:1500px;background:#f4efe2;color:#1a1a1a;font:17px "Segoe UI",sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;${extra}}
.c{border:2px solid #1a1a1a22;border-radius:12px;padding:10px}.c b{font-size:21px}.c p{margin:2px 0 0;min-height:46px;line-height:1.3}
.r{display:flex;align-items:flex-end;justify-content:space-around}
.k{position:relative;display:inline-block;overflow:hidden}.k>span{position:absolute;left:0;top:0;width:256px;height:256px;transform-origin:0 0}.k img{position:absolute;left:0;top:0;width:256px;height:256px}
</style>${cells.join('')}`;
const cell = (idea, head, big) =>
  `<div class="c">${head}<div class="r">${BODIES.map((b) => kid(idea, b, big)).join('')}${BODIES.map((b) => kid(idea, b, 55)).join('')}</div></div>`;

const named = (i) => `<b>${esc(i.n)} · ${esc(i.kid)}</b><p>${esc(i.idea)}</p>`;
const plain = { n: '', pieces: [] };
const sheets = {
  // The plain kid leads the named sheet: everything after it must still be this kid.
  colour: page([cell(plain, '<b>The plain kid</b><p>To compare against: every kid below is this one, with something added.</p>', 150), ...[...ideas].sort((a, b) => a.kid.localeCompare(b.kid) || a.n.localeCompare(b.n)).map((i) => cell(i, named(i), 150))], ''),
  grey: page([...ideas].sort((a, b) => a.n.localeCompare(b.n)).map((i) => cell(i, `<b>${esc(i.n)}</b>`, 110)), 'filter:grayscale(1);background:#eee'),
};

const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width: 1536, height: 100 } });
  for (const [name, html] of Object.entries(sheets)) {
    await tab.setContent(html, { waitUntil: 'load' });
    await tab.screenshot({ path: join(dir, `${name}.png`), fullPage: true });
  }
} finally {
  await browser.close();
}
console.log(`${ideas.length} sketches: ${join(dir, 'grey.png')}, ${join(dir, 'colour.png')}`);
