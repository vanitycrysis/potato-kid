// Draws Applebrook's parts (art/applebrook/parts.json, from compile.py) into one atlas, its soft
// ground and its brook, and writes the layout the game reads. Usage: npm run map:build
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const SRC = 'art/applebrook';
const OUT = 'assets/maps/applebrook';
/** The decorations' own pictures, one file each: the game loads those that stand in the garden. The seven every garden starts with are the map's, on its sheet. */
const DECOR = 'assets/maps/decor';
/** Orders tried for each sheet. */
const TRIES = 6000;
/** Clear pixels round each part, so neighbours never bleed in, even drawn at half size. */
const GAP = 4;
/** The soft ground is kept at a quarter of its size: it holds no line. */
const GROUND_SCALE = 0.25;
/** The lawn past the map's edges: the same lawn without its paths, softer still. */
const LAWN_SCALE = 1 / 16;
const WIDTH = 2048;
const TRAIL_WIDTH = 1024;
/** World units in a cell of a part's silhouette, which says what it hides. */
const CELL = 6;

const { defs, parts } = JSON.parse(readFileSync(`${SRC}/parts.json`, 'utf8'));
const layout = JSON.parse(readFileSync(`${SRC}/layout.json`, 'utf8'));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
await page.addScriptTag({
  content: `
  window.pics = {};
  window.load = (svg) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); });
  window.part = async (name, defs, body, k, cell) => {
    const R = 620, px = Math.ceil(R * 2 * k);
    const img = await load('<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + px + '" viewBox="' + [-R, -R, px / k, px / k].join(' ') + '" stroke-linecap="round" stroke-linejoin="round">' + defs + body + '</svg>');
    const c = new OffscreenCanvas(px, px), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, px, px).data;
    let l = px, t = px, r = -1, b = -1;
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) if (d[(y * px + x) * 4 + 3] > 2) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    if (r < 0) throw new Error('empty part ' + name);
    pics[name] = { c, l, t, w: r - l + 1, h: b - t + 1 };
    // Row by row from its top left, a bit for each cell with ink or colour in it.
    const w = r - l + 1, h = b - t + 1, cols = Math.ceil(w / k / cell), rows = Math.ceil(h / k / cell), bits = new Uint8Array(Math.ceil(cols * rows / 8));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[((y + t) * px + x + l) * 4 + 3] > 110) { const i = Math.floor(y / k / cell) * cols + Math.floor(x / k / cell); bits[i >> 3] |= 1 << (i & 7); }
    return { w, h, x: l / k - R, y: t / k - R, cols, bits: btoa(String.fromCharCode(...bits)) };
  };
  window.sheet = async (w, h, at) => {
    const c = new OffscreenCanvas(w, h), g = c.getContext('2d');
    for (const [n, x, y] of at) { const p = pics[n]; g.drawImage(p.c, p.l, p.t, p.w, p.h, x, y, p.w, p.h); }
    return bytes(c);
  };
  window.picture = async (svg, w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(await load(svg), 0, 0, w, h); return bytes(c); };
  window.bytes = async (c) => { const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
`,
});

/** Packs parts in this order on a skyline: each at the lowest place it fits, then the leftmost. */
function pack(sizes, order, WIDTH) {
  let sky = [{ x: 0, y: 0, w: WIDTH }];
  const frames = {};
  let height = 0;
  for (const name of order) {
    const s = sizes[name];
    const w = s.w + GAP;
    const h = s.h + GAP;
    let best = null;
    for (let i = 0; i < sky.length; i++) {
      const x = sky[i].x;
      if (x + w > WIDTH) break;
      let y = 0;
      for (let j = i, left = w; left > 0; left -= sky[j].w, j++) y = Math.max(y, sky[j].y);
      if (!best || y < best.y) best = { x, y };
    }
    const { x, y } = best;
    frames[name] = [x + GAP / 2, y + GAP / 2, s.w, s.h, +s.x.toFixed(2), +s.y.toFixed(2), s.k];
    height = Math.max(height, y + h);
    const next = [];
    for (const q of sky) {
      if (q.x + q.w <= x || q.x >= x + w) next.push(q);
      else {
        if (q.x < x) next.push({ x: q.x, y: q.y, w: x - q.x });
        if (q.x + q.w > x + w) next.push({ x: x + w, y: q.y, w: q.x + q.w - x - w });
      }
    }
    next.push({ x, y: y + h, w });
    sky = next.sort((a, b) => a.x - b.x);
  }
  // The height, and among equals the one with the least filled up to its skyline.
  return { frames, height, cost: height + sky.reduce((n, q) => n + q.w * q.y, 0) / WIDTH };
}

/** Draws the parts, each `{ svg, scale }` with its own origin at (0,0), and packs them: the tallest first, then that order bettered by moving one part at a time. The dice are always the same, so the same drawings give the same sheet. */
async function sheet(all, WIDTH) {
  const sizes = {};
  for (const [name, p] of Object.entries(all)) sizes[name] = { ...(await page.evaluate((a) => window.part(...a), [name, defs, p.svg, p.scale, CELL])), k: p.scale };
  let order = Object.keys(sizes).sort((a, b) => sizes[b].h - sizes[a].h || a.localeCompare(b));
  let best = pack(sizes, order, WIDTH);
  let seed = 1;
  const dice = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < TRIES; i++) {
    const next = [...order];
    next.splice(dice(next.length), 0, ...next.splice(dice(next.length), 1));
    const one = pack(sizes, next, WIDTH);
    if (one.cost <= best.cost) [best, order] = [one, next];
  }
  const { frames } = best;
  let { height } = best;
  height = Math.ceil(height / 4) * 4;
  return { sizes, frames, height, png: await page.evaluate((a) => window.sheet(...a), [WIDTH, height, Object.entries(frames).map(([n, f]) => [n, f[0], f[1]])]) };
}
const own = Object.keys(JSON.parse(readFileSync('art/data/decorations_v1.json', 'utf8')).pieces).filter((n) => parts[n]);
const { sizes, frames, height, png } = await sheet(Object.fromEntries(Object.entries(parts).filter(([n]) => !own.includes(n))), WIDTH);
rmSync(DECOR, { recursive: true, force: true });
mkdirSync(DECOR, { recursive: true });
/** Each decoration's frame in its own picture, in the form of the sheet's. */
const alone = {};
for (const name of own.sort()) {
  const s = (sizes[name] = { ...(await page.evaluate((a) => window.part(...a), [name, defs, parts[name].svg, parts[name].scale, CELL])), k: parts[name].scale });
  const [w, h] = [s.w + GAP, s.h + GAP];
  alone[name] = [GAP / 2, GAP / 2, s.w, s.h, +s.x.toFixed(2), +s.y.toFixed(2), s.k];
  writeFileSync(`${DECOR}/decor_${name}.png`, Buffer.from(await page.evaluate((a) => window.sheet(...a), [w, h, [[name, GAP / 2, GAP / 2]]]), 'base64'));
}

mkdirSync(OUT, { recursive: true });
const write = (name, data) => writeFileSync(`${OUT}/${name}.png`, Buffer.from(data, 'base64'));
write('applebrook_parts', png);

const [w, h] = layout.world;
const gw = w * GROUND_SCALE;
const gh = h * GROUND_SCALE;
const base = readFileSync(`${SRC}/base.svg`, 'utf8').replace(`width="${w}" height="${h}"`, `width="${gw}" height="${gh}" viewBox="0 0 ${w} ${h}"`);
write('applebrook_ground', await page.evaluate((a) => window.picture(...a), [base, gw, gh]));
const bare = readFileSync(`${SRC}/base.svg`, 'utf8').replace(/<g fill-rule="evenodd">.*$/s, '</svg>');
write('applebrook_lawn', await page.evaluate((a) => window.picture(...a), [bare.replace(`width="${w}" height="${h}"`, `width="${w * LAWN_SCALE}" height="${h * LAWN_SCALE}" viewBox="0 0 ${w} ${h}"`), w * LAWN_SCALE, h * LAWN_SCALE]));

// The brook, cut across: banks and water from side to side, and down it the water's colour by the
// world's height, as Astra's gradient has it along the whole river.
const bank = 184;
const wet = defs.match(/id="wet"[^>]*>(.*?)<\/linearGradient>/s)[1];
write(
  'applebrook_brook',
  await page.evaluate((a) => window.picture(...a), [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${bank * 2}" height="64" viewBox="${-bank} 0 ${bank * 2} ${h}" preserveAspectRatio="none"><defs><linearGradient id="w" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-100" y2="5499">${wet}</linearGradient></defs>` +
      layout.section.replaceAll('M0 -40 V40', `M0 -40 V${h + 40}`) +
      `<path d="M0 -40 V${h + 40}" stroke="url(#w)" fill="none" stroke-width="0"/><rect x="-121" y="0" width="242" height="${h}" fill="url(#w)"/><rect x="-58.5" y="0" width="117" height="${h}" fill="#ace1ce" opacity=".39"/></svg>`,
    bank * 2,
    64,
  ]),
);
// The two pictures the lessons show (GUI_MVP §27.2): a plot, empty and ripe.
const small = (out, uses) => page.evaluate((a) => window.picture(...a), [`<svg xmlns="http://www.w3.org/2000/svg" width="176" height="176" viewBox="-190 -262 380 380" stroke-linecap="round" stroke-linejoin="round">${defs}${uses.map(([n, x, y]) => `<g transform="translate(${x} ${y})">${parts[n].svg}</g>`).join('')}</svg>`, 176, 176]).then((data) => {
  mkdirSync('assets/ui/map', { recursive: true });
  writeFileSync(`assets/ui/map/${out}.png`, Buffer.from(data, 'base64'));
});
await small('fx_plant_plot', [['plot', 0, 0]]);
await small('fx_plant_ready', [['plot', 0, 0], ['plot_foot', 0, 0], ['ripe', 0, -75], ['ripe_sign', 98, -141]]);

// The trails' own sheets (D-137, D-139): one for all of them, the marks in the bunch's units and the tricks'
// pictures, which are icons (48 across) about their middle; and one for each trail, who waits there and its
// scenery. The game loads the first and the one it needs, only while the trail is watched.
const inside = (file) => readFileSync(file, 'utf8').replace(/^[^]*?<svg([^>]*)>/, (_, a) => `<g${(a.match(/ (fill|stroke[\w-]*)="[^"]*"/g) ?? []).join('')}>`).replace(/<\/svg>\s*$/, '</g>');
const { trails } = JSON.parse(readFileSync('src/content/trail.json', 'utf8'));
// Far, soft things without a line need no more; nor do the large ones in front.
const soft = /_(hill|bank|sun|cloud|willow|lime|bush|islet|foam|glint|star|ripple|ring|ridge|field|gold|meadow|green)$/;
// Nor what a place shows only small: as sharp as its largest there asks for.
const largest = {};
for (const [id, place] of Object.entries(JSON.parse(readFileSync('art/data/trail_places_v1.json', 'utf8')).places))
  for (const t of place.layers.flatMap((l) => l.things)) {
    const name = `scene_${id.split('_')[0]}_${t.part}`;
    largest[name] = Math.max(largest[name] ?? 0, t.scale);
  }
const fine = (name) => Math.min(soft.test(name) ? 1.1 : 1.9, 2.4 * (largest[name] ?? 1));
const places = Object.fromEntries([['all', {}], ...trails.map((t) => [t.id, {}])]);
for (const f of readdirSync('art/src/trail').sort()) {
  const [what, who] = f.slice(0, -4).split('_');
  const of = what === 'mark' ? 'all' : trails.find((t) => (what === 'foe' ? who in t.foes : t.id.startsWith(`${who}_`)))?.id;
  // Drawn, but not in the game yet.
  if (of) places[of][f.slice(0, -4)] = { svg: inside(`art/src/trail/${f}`), scale: { mark: 1.4, foe: 1.1, scene: fine(f.slice(0, -4)) }[what] };
}
const walkers = Object.keys(JSON.parse(readFileSync('src/content/trail.json', 'utf8')).friends);
for (const f of readdirSync('art/src/ui').sort()) if (f.startsWith('icon_trick_') && walkers.includes(f.slice(11, -4))) places.all[f.slice(5, -4)] = { svg: `<g transform="translate(-24 -24)">${inside(`art/src/ui/${f}`)}</g>`, scale: 2.4 };
rmSync('assets/trail', { recursive: true, force: true });
mkdirSync('assets/trail', { recursive: true });
mkdirSync('assets/data', { recursive: true });
const sheets = {};
for (const [id, all] of Object.entries(places)) {
  if (!Object.keys(all).length) continue;
  const one = await sheet(all, TRAIL_WIDTH);
  writeFileSync(`assets/trail/trail_${id}.png`, Buffer.from(one.png, 'base64'));
  sheets[id] = { size: [TRAIL_WIDTH, one.height], frames: one.frames };
}
const about = JSON.stringify(sheets) + '\n';
for (const d of ['art/data', 'assets/data']) writeFileSync(`${d}/trail_parts_v1.json`, about);
await browser.close();

delete layout.section;
layout.atlas = { size: [WIDTH, height], frames, alone };
layout.brookHalf = bank;
// Names once, then by number: the layout names a few thousand of them.
const names = [...Object.keys(frames), ...own].sort();
const id = Object.fromEntries(names.map((n, i) => [n, i]));
layout.names = names;
layout.flat = layout.flat.map(([n, ...r]) => [id[n], ...r]);
for (const k of ['glints', 'lilies']) layout[k] = layout[k].map(([n, ...r]) => [id[n], ...r]);
const shade = ([, m, , a]) => [m, a];
layout.shadows = layout.shadows.map(shade);
for (const k of Object.keys(layout.under)) layout.under[k] = layout.under[k].map(shade);
// The silhouettes of what can stand before a kid.
const stands = new Set([...layout.objects.flatMap((o) => o.parts.map(([n]) => n)), ...Object.keys(layout.play.seats), ...names.filter((n) => /^(cottage_\d|sprout|growing$|ripe|swing|crop_|lantern|pond_)/.test(n) && n !== 'ripe_glow')]);
layout.shapes = { cell: CELL, of: Object.fromEntries([...stands].sort().map((n) => [n, [sizes[n].cols, sizes[n].bits]])) };
for (const o of layout.objects) o.parts = o.parts.map(([n, ...r]) => [id[n], ...r]);
writeFileSync('art/data/applebrook_v1.json', JSON.stringify(layout) + '\n');
writeFileSync('assets/data/applebrook_v1.json', JSON.stringify(layout) + '\n');
for (const [id, s] of Object.entries(sheets)) console.log(`The trail's, ${id}: ${Object.keys(s.frames).length} parts in ${TRAIL_WIDTH} x ${s.size[1]} (${((TRAIL_WIDTH * s.size[1] * 4) / 2 ** 20).toFixed(1)} MiB)`);
console.log(`${own.length} decorations on their own; ${Object.keys(frames).length} parts in ${WIDTH} x ${height} (${((WIDTH * height * 4) / 2 ** 20).toFixed(1)} MiB, ${((WIDTH * height * 4 * 4) / 3 / 2 ** 20).toFixed(1)} with its smaller copies), ground ${gw} x ${gh} (${((gw * gh * 4) / 2 ** 20).toFixed(1)} MiB)`);
