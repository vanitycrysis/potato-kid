// `npm run art:sketches -- <folder>`: a sheet of costume sketches on the game's real kid (D-113).
// The folder holds `ideas.json` and the costume pieces as SVG on the 256 px canvas. This script
// draws the shared body and the shared face itself, from art/src, with the pieces behind and in
// front as the rig places them: a sketch can add to the kid, never redraw it.
//
// ideas.json: [{ "n": "01", "kid": "sail", "idea": "one line", "pieces": [
//   { "file": "01_sail.svg", "layer": "back"|"front", "attachTo": "head_top"|"torso"|"hand_right",
//     "fit": { "squat": [1.1, 0.94] } } ] }]      drawn on the round body, as docs/ART.md says
// A wild kid (rare or special, D-072/D-073) is its own body: { "n": "01", "kid": "fossil", "idea": "...",
// "body": "01_fossil.svg", "faceAt": [128, 116] }. The face is still the game's. The colour sheet shows
// the kid as it is now beside it. Any other kid with a "body" is refused.
//
// Writes grey.png (numbers only, for the blind reading) and colour.png (names and ideas).
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const dir = process.argv[2];
if (!dir) throw new Error('usage: npm run art:sketches -- <folder with ideas.json>');
const rig = JSON.parse(readFileSync('art/data/kid_rig_v2.json', 'utf8'));
const wild = JSON.parse(readFileSync('art/data/kid_wild_v1.json', 'utf8')).types;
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

const boxed = (inner, px) => `<span class="k" style="width:${px}px;height:${px}px"><span style="transform:scale(${px / 256})">${inner}</span></span>`;
const { sourcePivot: facePivot, states: face } = rig.faces.classic;

for (const i of ideas) {
  if (i.body && !wild[i.kid]) throw new Error(`${i.n}: ${i.kid} is an ordinary kid, so it keeps the game's body (D-113)`);
  if (wild[i.kid] && !i.body) throw new Error(`${i.n}: ${i.kid} is a wild kid and needs its "body"`);
}

/** A wild kid: its own body, sketched or as it is now, with the game's face on it. */
function wildKid(body, faceAt, faceScale, px) {
  return boxed(layer(body, [0, 0], [0, 0]) + layer(shared(face.open), faceAt, facePivot, [faceScale, faceScale]), px);
}
const wildNew = (i, px) => wildKid(uri(join(dir, i.body)), i.faceAt ?? wild[i.kid].faceAnchorPx, wild[i.kid].faceScale, px);
const wildNow = (i, px) => wildKid(shared(`wild/${wild[i.kid].frames.stand.asset}`), wild[i.kid].faceAnchorPx, wild[i.kid].faceScale, px);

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
  const faceAt = at(body, 'face_centre');
  const inner =
    pieces('back') +
    layer(shared(rig.bodies[body].frames.stand.asset), [0, 0], [0, 0]) +
    layer(shared(face.open), faceAt.position, facePivot, faceAt.scale) +
    pieces('front');
  return boxed(inner, px);
}

const esc = (s) => String(s).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (cells, extra) => `<!doctype html><meta charset="utf8"><style>
body{margin:0;padding:18px;width:1500px;background:#f4efe2;color:#1a1a1a;font:17px "Segoe UI",sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;${extra}}
.c{border:2px solid #1a1a1a22;border-radius:12px;padding:10px}.c b{font-size:21px}.c p{margin:2px 0 0;min-height:46px;line-height:1.3}
.r{display:flex;align-items:flex-end;justify-content:space-around}
.now{opacity:.55;text-align:center;font-size:14px}.now .k{display:block}
.k{position:relative;display:inline-block;overflow:hidden}.k>span{position:absolute;left:0;top:0;width:256px;height:256px;transform-origin:0 0}.k img{position:absolute;left:0;top:0;width:256px;height:256px}
</style>${cells.join('')}`;
const row = (idea, big, now) => {
  if (!idea.body) return [big, 55].flatMap((px) => BODIES.map((b) => kid(idea, b, px))).join('');
  const before = now ? `<span class="now">now${wildNow(idea, 100)}</span><span class="now">${wildNow(idea, 55)}</span>` : '';
  return wildNew(idea, big + 30) + wildNew(idea, 55) + before;
};
const cell = (idea, head, big, now = false) => `<div class="c">${head}<div class="r">${row(idea, big, now)}</div></div>`;

const named = (i) => `<b>${esc(i.n)} · ${esc(i.kid)}</b><p>${esc(i.idea)}</p>`;
const plain = { n: '', pieces: [] };
// The plain kid leads the named sheet: every ordinary kid after it must still be this kid.
const lead = ideas.some((i) => !i.body) ? [cell(plain, '<b>The plain kid</b><p>To compare against: every ordinary kid below is this one, with something added.</p>', 150)] : [];
const sheets = {
  colour: page([...lead, ...[...ideas].sort((a, b) => a.kid.localeCompare(b.kid) || a.n.localeCompare(b.n)).map((i) => cell(i, named(i), 150, true))], ''),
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
