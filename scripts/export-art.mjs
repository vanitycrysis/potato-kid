// Rasterizes ChatGPT's SVG art sources into runtime PNGs, checks them against
// the asset contract (ASSETS.md / ENGINEERING_PLAN.md §5), and renders review
// previews. Uses Playwright's Chromium so SVG rendering matches the game's
// WebView. Usage: npm run art:export [-- --check-only]
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'art/src');
const PREVIEWS = join(ROOT, '.review');
const checkOnly = process.argv.includes('--check-only');


/** Where each asset family is exported, and its contract. */
const FAMILIES = [
  { prefix: 'kid_', dir: 'assets/sprites/kids', size: [256, 256], padding: 8, opaque: false },
  { prefix: 'fx_shadow', dir: 'assets/sprites/fx', size: [128, 64], padding: 0, opaque: false },
  // Part B round 2: shared celebration/orbit canvases surround a 256px kid.
  { prefix: 'fx_fusion_', dir: 'assets/sprites/fx', size: [320, 320], padding: 8, opaque: false },
  { prefix: 'fx_discovery_', dir: 'assets/sprites/fx', size: [320, 320], padding: 8, opaque: false },
  { prefix: 'fx_', dir: 'assets/sprites/fx', size: [256, 256], padding: 8, opaque: false },
  // GUI is native DOM SVG (ASSETS.md v2): validated and copied as SVG, never rasterized.
  { prefix: 'icon_', dir: 'assets/ui', copySvg: true },
  { prefix: 'badge_', dir: 'assets/ui', copySvg: true },
  { prefix: 'banner_', dir: 'assets/ui', copySvg: true },
  { prefix: 'ui_', dir: 'assets/ui', copySvg: true },
  { prefix: 'wish_bubble', dir: 'assets/ui', copySvg: true },
  { prefix: 'doodle_', dir: 'assets/doodles', copySvg: true },
  // Adaptive icon: transparent foreground over an opaque background (ASSETS.md).
  { prefix: 'android_launcher_foreground', dir: 'art/exports/android', size: [432, 432], padding: 0, opaque: false },
  { prefix: 'android_launcher_background', dir: 'art/exports/android', size: [432, 432], padding: 0, opaque: true },
  { prefix: 'android_splash', dir: 'art/exports/android', size: [1152, 1152], padding: 0, opaque: false },
];
const NAME = /^[a-z0-9]+(_[a-z0-9]+)*$/;
/** Drawn by `npm run map:build` from art/applebrook (D-125), which owns the map: sidecars may name them. */
const FROM_MAP = new Set(['fx_plant_plot', 'fx_plant_ready']);
const MAP_DATA = new Set(['applebrook_v1.json', 'trail_parts_v1.json']);
/** Authored sidecars (ChatGPT): validated and copied to assets/data, never hand-maintained output. */
const DATA_SRC = join(ROOT, 'art/data');
const DATA_OUT = 'assets/data';
/** Any string in a sidecar that looks like an asset ID must name a delivered source. */
const ASSET_REF = /^(kid|fx|icon|ui|badge|doodle)_[a-z0-9_]+$/;
/** Generated files from the previous run, so removed or renamed sources don't leave stale PNGs. */
const MANIFEST = join(ROOT, 'art/.export-manifest.json');
/**
 * ROSTER-SCALE: transparent families are exported cropped to their visible pixels (plus a
 * 1 px clear margin, so edges filter cleanly) and the crop is recorded in a generated
 * `assets/data/trim.json` as [x, y, w, h, canvasW, canvasH]. The engine rebuilds each
 * texture with Pixi's orig/trim rects, so every pivot and anchor still refers to the
 * authored canvas; only the decoded memory shrinks.
 */
const TRIM_PREFIXES = ['kid_', 'fx_'];
const TRIM_OUT = join(ROOT, 'assets/data/trim.json');
const trims = {};

/**
 * Kid layer order and names. Must match src/render/layers.ts (LAYER_ORDER and
 * layerAssetName): shared `kid_plain_body` / `kid_plain_face`, optional
 * `kid_<id>_overlay_back` / `_front` (ASSETS.md). layers.test.ts pins the engine side.
 */
const kidLayerNames = (id) => [`kid_${id}_overlay_back`, 'kid_plain_body', 'kid_plain_face', `kid_${id}_overlay_front`];

function familyOf(name) {
  return FAMILIES.find((f) => name.startsWith(f.prefix));
}

function listSvgs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? listSvgs(join(dir, e.name)) : e.name.endsWith('.svg') ? [join(dir, e.name)] : [],
  );
}

/** The garden's decorations are cut into the map's sheet (`art/applebrook/compile.py`), and the trail's drawings into its own (`map:build`), not exported here. */
const svgs = listSvgs(SRC).filter((f) => ![join(SRC, 'decor'), join(SRC, 'weather'), join(SRC, 'visitors'), join(SRC, 'trail')].includes(dirname(f)));

// Outputs are named by basename only, so the same ID in two folders would silently
// overwrite one export with the other (Codex review, PR #6). Refuse before writing.
const byName = new Map();
for (const file of svgs) {
  const name = basename(file, '.svg');
  byName.set(name, [...(byName.get(name) ?? []), file.slice(ROOT.length + 1).replaceAll('\\', '/')]);
}
const duplicates = [...byName].filter(([, files]) => files.length > 1);
if (duplicates.length) {
  console.error('Duplicate asset IDs (one PNG per ID):');
  for (const [name, files] of duplicates) console.error(`  - ${name}: ${files.join(', ')}`);
  process.exit(1);
}

const browser = await chromium.launch();
const page = await browser.newPage();
const problems = [];
/** Rendered PNGs waiting to be written: nothing touches disk until every source passes. */
const pending = [];
const exported = [];

// Kid layer names must be ones the engine composes: the shared body/face, or a roster
// type's optional back/front overlay (ASSETS.md). A typo would otherwise export fine
// but never be drawn (Codex review, PR #6).
const roster = JSON.parse(readFileSync(join(ROOT, 'src/content/kids.json'), 'utf8')).map((k) => k.id);
// Art can precede content import (ASSET-MVP). A pre-content component must be
// explicitly declared for that type in the authored rig; arbitrary names still fail.
const authoredRigPath = join(DATA_SRC, 'kid_rig_v2.json');
const authoredCostumes = existsSync(authoredRigPath)
  ? JSON.parse(readFileSync(authoredRigPath, 'utf8')).costumes ?? {} : {};
// v2 names (ASSETS.md): kid_body_<body>_<frame>, kid_face_<face>_<state>,
// kid_<type>_<back|front>_<part>. Legacy r2 names stay valid during the transition.
const KID_LEGACY_OVERLAY = /^kid_([a-z0-9_]+?)_(overlay_back|overlay_front)$/;
const KID_BODY = /^kid_body_[a-z0-9]+_[a-z0-9_]+$/;
const KID_FACE = /^kid_face_[a-z0-9]+_[a-z0-9_]+$/;
// Lazy type match: a type may contain underscores (ice_sculptor), so the first
// `_back_`/`_front_` separates it from the part.
const KID_COSTUME = /^kid_([a-z0-9_]+?)_(back|front)_[a-z0-9_]+$/;
function kidNameProblem(name) {
  if (name === 'kid_plain_body' || name === 'kid_plain_face') return null;
  if (KID_BODY.test(name) || KID_FACE.test(name)) return null;
  const m = KID_LEGACY_OVERLAY.exec(name) ?? KID_COSTUME.exec(name);
  if (!m) {
    return `${name}: kid layers must be kid_body_<body>_<frame>, kid_face_<face>_<state>, kid_<type>_<back|front>_<part> (or legacy kid_plain_body/face, kid_<type>_overlay_back/front)`;
  }
  if (!roster.includes(m[1]) && !(authoredCostumes[m[1]]?.components ?? []).some((c) => c.asset === name)) {
    return `${name}: "${m[1]}" is not in content and this component is not declared in its art costume`;
  }
  return null;
}

const sourceNames = new Set(svgs.map((f) => basename(f, '.svg')));
const doodleData = 'doodles_v1.json';
const doodles = new Set(roster.map((id) => `doodle_${id}`));
for (const name of doodles) {
  if (!sourceNames.has(name)) problems.push(`Missing art/src/doodles/${name}.svg`);
}

for (const file of svgs) {
  const name = basename(file, '.svg');
  const fam = familyOf(name);
  if (!NAME.test(name)) problems.push(`${name}: name must be lowercase snake_case`);
  if (!fam) {
    problems.push(`${name}: unknown asset family (prefix)`);
    continue;
  }
  if (fam.copySvg) {
    const text = readFileSync(file, 'utf8');
    const doodle = fam.prefix === 'doodle_';
    if (doodle && (!doodles.has(name) || dirname(file) !== join(SRC, 'doodles'))) {
      problems.push(`${name}: expected art/src/doodles/doodle_<roster id>.svg`);
    }
    // Parse as XML in the browser (Codex review, PR #13): substring checks would accept
    // a truncated file the DOM can't render.
    const check = await page.evaluate(async ({ src, doodle }) => {
      const doc = new DOMParser().parseFromString(src, 'image/svg+xml');
      if (doc.getElementsByTagName('parsererror').length) return 'is not well-formed XML';
      const root = doc.documentElement;
      if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') return 'root element must be an SVG <svg>';
      const vb = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
      if (vb.length !== 4 || vb.some((n) => !Number.isFinite(n)) || vb[2] <= 0 || vb[3] <= 0) return 'needs a valid viewBox so the DOM can scale it';
      if (doc.getElementsByTagName('script').length) return 'may not contain scripts';
      for (const el of doc.getElementsByTagName('*')) {
        for (const a of el.attributes) if (/^on/i.test(a.name)) return 'may not contain event handlers';
      }
      if (doodle) {
        if (root.getAttribute('viewBox') !== '0 0 96 48' || root.textContent.trim() ||
            root.getAttributeNames().some((a) => !['xmlns', 'viewBox'].includes(a)) ||
            root.children.length < 1 || root.children.length > 5) return 'expected 1–5 paths in a 96 × 48 viewBox';
        const ink = { fill: 'none', stroke: '#332f26', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
        // Measure in the live SVG tree. Round caps and joins extend the box by half the pen width.
        const svg = document.body.appendChild(document.importNode(root, true));
        try {
          for (const p of svg.children) {
            const d = p.getAttribute('d');
            const width = Number(p.getAttribute('stroke-width'));
            if (!(p instanceof window.SVGPathElement) || p.children.length || p.attributes.length !== 6 ||
                Object.entries(ink).some(([k, v]) => p.getAttribute(k) !== v) ||
                !(width >= 2 && width <= 2.6) || !d || !window.CSS.supports('d', `path("${d}")`) ||
                !p.getTotalLength()) return 'invalid doodle stroke';
            const { x, y, width: w, height: h } = p.getBBox();
            if (Math.min(x, y, 96 - x - w, 48 - y - h) < 2 + width / 2) return 'ink inside the 2 unit margin';
          }
        } finally {
          svg.remove();
        }
      }
      // Still deliver the original SVG, but it must actually draw something
      // (Codex review, PR #13): an empty or fully transparent icon would pass otherwise.
      const img = new Image();
      img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(src)))}`;
      try {
        await img.decode();
      } catch {
        return 'cannot be decoded as an image';
      }
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = Math.max(1, Math.round((128 * vb[3]) / vb[2]));
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return null;
      return 'renders nothing visible';
    }, { src: text, doodle });
    if (check) problems.push(`${name}: GUI SVG ${check}`);
    pending.push({ out: join(ROOT, fam.dir, `${name}.svg`), text });
    continue;
  }
  if (fam.prefix === 'kid_') {
    const p = kidNameProblem(name);
    if (p) problems.push(p);
  }
  const [w, h] = fam.size;
  const svg = readFileSync(file, 'utf8');
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  // Render at exactly the contract size on a transparent page, then inspect pixels.
  const result = await page.evaluate(
    async ({ dataUrl, w, h, padding, doTrim }) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const { data } = ctx.getImageData(0, 0, w, h);
      let opaque = true;
      let empty = true;
      let paddingHit = false;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const a = data[(y * w + x) * 4 + 3];
          if (a < 255) opaque = false;
          if (a > 0) {
            empty = false;
            if (padding && (x < padding || y < padding || x >= w - padding || y >= h - padding)) paddingHit = true;
          }
        }
      }
      let trim = null;
      let png = c.toDataURL('image/png');
      if (doTrim && !empty) {
        let x0 = w;
        let y0 = h;
        let x1 = -1;
        let y1 = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (data[(y * w + x) * 4 + 3] > 0) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
          }
        }
        // One clear pixel around the art, so bilinear filtering never samples a cut edge.
        x0 = Math.max(0, x0 - 1);
        y0 = Math.max(0, y0 - 1);
        x1 = Math.min(w - 1, x1 + 1);
        y1 = Math.min(h - 1, y1 + 1);
        const tw = x1 - x0 + 1;
        const th = y1 - y0 + 1;
        const t = document.createElement('canvas');
        t.width = tw;
        t.height = th;
        t.getContext('2d').drawImage(c, x0, y0, tw, th, 0, 0, tw, th);
        png = t.toDataURL('image/png');
        trim = [x0, y0, tw, th, w, h];
      }
      return { png, trim, opaque, empty, paddingHit, naturalW: img.naturalWidth, naturalH: img.naturalHeight };
    },
    { dataUrl, w, h, padding: fam.padding, doTrim: TRIM_PREFIXES.some((t) => name.startsWith(t)) },
  );
  if (result.naturalW !== w || result.naturalH !== h) {
    problems.push(`${name}: SVG size is ${result.naturalW}x${result.naturalH}, contract is ${w}x${h}`);
  }
  if (result.empty) problems.push(`${name}: renders empty (omit unused optional layers instead)`);
  if (result.paddingHit) problems.push(`${name}: art inside the ${fam.padding}px clear padding`);
  if (fam.opaque === true && !result.opaque) problems.push(`${name}: must be fully opaque`);
  if (fam.opaque === false && result.opaque) problems.push(`${name}: must have transparency`);
  pending.push({ out: join(ROOT, fam.dir, `${name}.png`), png: result.png });
  if (result.trim) trims[name] = result.trim;
}
// Sorted, so the generated file is stable across runs.
pending.push({
  out: TRIM_OUT,
  text: JSON.stringify(Object.fromEntries(Object.keys(trims).sort().map((k) => [k, trims[k]])), null, 0).replaceAll('],"', '],\n"') + '\n',
});

// Authored sidecars: parse, check every asset reference resolves to a delivered source,
// and check the rig's clips only use body frames every body actually has.
const dataFiles = existsSync(DATA_SRC) ? readdirSync(DATA_SRC).filter((f) => f.endsWith('.json') && !MAP_DATA.has(f)) : [];
if (!dataFiles.includes(doodleData)) problems.push(`Missing art/data/${doodleData}`);
for (const f of dataFiles) {
  const label = `art/data/${f}`;
  let json;
  try {
    json = JSON.parse(readFileSync(join(DATA_SRC, f), 'utf8'));
  } catch (e) {
    problems.push(`${label}: invalid JSON (${e.message})`);
    continue;
  }
  const missing = new Set();
  const walk = (v) => {
    if (typeof v === 'string') {
      if (ASSET_REF.test(v) && !sourceNames.has(v) && !FROM_MAP.has(v)) missing.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  // `delivery` declares what a sample slice deliberately does NOT include
  // (deferredAssets, deferredClips...), so its names are expected to be missing.
  const { delivery, ...rest } = json && typeof json === 'object' && !Array.isArray(json) ? json : { delivery: undefined };
  void delivery;
  walk(Array.isArray(json) ? json : rest);
  for (const m of missing) problems.push(`${label}: references "${m}", which has no source in art/src`);
  if (f === 'kid_rig_v2.json') problems.push(...rigProblems(json, label));
  if (f === doodleData) {
    const titles = new Set();
    if (json?.schemaVersion !== 1 || json.revision !== 'doodles-v1' || json.status !== 'review' ||
        Object.keys(json.kinds ?? {}).length !== roster.length) problems.push(`${label}: invalid metadata or roster size`);
    for (const id of roster) {
      const title = json?.kinds?.[id]?.title;
      if (typeof title !== 'string' || !title.trim() || title !== title.trim() || [...title].length > 40 || titles.has(title)) {
        problems.push(`${label}: ${id} needs a unique title of 1–40 characters`);
      }
      titles.add(title);
    }
  }
  pending.push({ out: join(ROOT, DATA_OUT, f), text: JSON.stringify(json, null, 2) + '\n' });
}

function rigProblems(rig, label) {
  const out = [];
  const bodies = rig.bodies && typeof rig.bodies === 'object' ? Object.entries(rig.bodies) : [];
  if (bodies.length === 0) out.push(`${label}: no bodies`);
  for (const [clipName, clip] of Object.entries(rig.clips ?? {})) {
    for (const [i, frame] of (clip.frames ?? []).entries()) {
      if (!frame.bodyFrame) continue;
      for (const [bodyName, body] of bodies) {
        if (!body.frames?.[frame.bodyFrame]) {
          out.push(`${label}: clip "${clipName}" frame ${i} uses body frame "${frame.bodyFrame}", missing on body "${bodyName}"`);
        }
      }
    }
  }
  // Known asset fields are checked directly, whatever their spelling (Codex review,
  // PR #13): the generic ID scan only sees strings with a known prefix.
  const need = (where, asset) => {
    if (typeof asset !== 'string' || !asset) out.push(`${label}: ${where} has no asset`);
    else if (!sourceNames.has(asset)) out.push(`${label}: ${where} uses "${asset}", which has no source in art/src`);
  };
  for (const [bodyName, body] of bodies) {
    for (const [frameName, frame] of Object.entries(body.frames ?? {})) need(`body "${bodyName}" frame "${frameName}"`, frame.asset);
  }
  for (const [faceName, face] of Object.entries(rig.faces ?? {})) {
    for (const [state, asset] of Object.entries(face.states ?? {})) need(`face "${faceName}" state "${state}"`, asset);
  }
  for (const [type, costume] of Object.entries(rig.costumes ?? {})) {
    for (const [i, c] of (costume.components ?? []).entries()) need(`costume "${type}" component ${i}`, c.asset);
  }
  for (const [fxName, fx] of Object.entries(rig.effects ?? {})) {
    for (const [i, asset] of (fx.assets ?? []).entries()) need(`effect "${fxName}" frame ${i}`, asset);
  }
  return out;
}

if (checkOnly) {
  const manifest = new Set(existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : []);
  for (const { out, text } of pending) {
    const rel = out.slice(ROOT.length + 1).replaceAll('\\', '/');
    if (!rel.startsWith('assets/doodles/') && rel !== `${DATA_OUT}/${doodleData}`) continue;
    if (!manifest.delete(rel) || !existsSync(out) || readFileSync(out, 'utf8') !== text) {
      problems.push(`${rel}: missing or stale doodle export, run npm run art:export`);
    }
  }
  for (const rel of manifest) {
    if (rel.startsWith('assets/doodles/')) problems.push(`${rel}: stale doodle manifest entry`);
  }
}

// All-or-nothing (Codex review, PR #6): a rejected delivery must not replace or delete
// previously accepted exports. Only when every source passes are PNGs written, stale
// outputs from the previous run removed (only files listed in our own manifest), and
// the manifest updated.
const writeOutputs = !checkOnly && problems.length === 0;
if (writeOutputs) {
  for (const { out, png, text } of pending) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, text ?? Buffer.from(png.split(',')[1], 'base64'));
    exported.push(out.slice(ROOT.length + 1).replaceAll('\\', '/'));
  }
}
if (writeOutputs) {
  const previous = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : [];
  const current = new Set(exported);
  for (const rel of previous) {
    if (!current.has(rel) && existsSync(join(ROOT, rel))) {
      rmSync(join(ROOT, rel));
      console.log(`removed stale ${rel}`);
    }
  }
  mkdirSync(dirname(MANIFEST), { recursive: true });
  writeFileSync(MANIFEST, JSON.stringify([...current].sort(), null, 2) + '\n');
}

// Review previews: every kid composited back→body→face→front, at 48/64/96 CSS px on
// light and dark grounds, plus a crowded 40-kid portrait scene on the map if present.
// This composer only knows the legacy r2 layers. A v2 delivery (kid_rig_v2.json) is
// previewed by rendering the real engine instead, so this step neither deletes nor
// regenerates previews then, to avoid stale or wrong artwork (Codex review, PR #13).
const hasV2Rig = dataFiles.includes('kid_rig_v2.json');
if (hasV2Rig && writeOutputs) console.log('v2 rig present: kid previews come from the engine capture, not this composer.');
if (writeOutputs && !hasV2Rig) {
  const kidsJson = JSON.parse(readFileSync(join(ROOT, 'src/content/kids.json'), 'utf8'));
  const kidDir = join(ROOT, 'assets/sprites/kids');
  const layerUrl = (n) => {
    const f = join(kidDir, `${n}.png`);
    return existsSync(f) ? `data:image/png;base64,${readFileSync(f).toString('base64')}` : null;
  };
  const kids = kidsJson
    .map((k) => ({
      id: k.id,
      layers: kidLayerNames(k.id).map(layerUrl).filter(Boolean),
      hasOwnArt: k.id === 'plain' || !!layerUrl(`kid_${k.id}_overlay_front`) || !!layerUrl(`kid_${k.id}_overlay_back`),
    }))
    .filter((k) => k.hasOwnArt && k.layers.length > 0);

  if (kids.length === 0) {
    // No kid art left: remove generated previews so they never show art that no longer exists.
    for (const f of ['kids_sizes.png', 'crowd_40.png']) {
      if (existsSync(join(PREVIEWS, f))) rmSync(join(PREVIEWS, f));
    }
  }
  if (kids.length > 0) {
    mkdirSync(PREVIEWS, { recursive: true });
    const kidHtml = (k, px) =>
      `<div class="kid" style="width:${px}px;height:${px}px">${k.layers.map((u) => `<img src="${u}">`).join('')}</div>`;
    const sizes = [48, 64, 96, 256];
    const sheet = `<!doctype html><style>
      body{margin:0;font:14px sans-serif}
      .row{display:flex;align-items:flex-end;gap:16px;padding:12px}
      .light{background:#f4efe2}.dark{background:#2b2b2b;color:#eee}
      .kid{position:relative}.kid img{position:absolute;inset:0;width:100%;height:100%}
      .label{width:110px}</style>
      ${['light', 'dark']
        .map((bg) =>
          kids
            .map((k) => `<div class="row ${bg}"><div class="label">${k.id}</div>${sizes.map((px) => kidHtml(k, px)).join('')}</div>`)
            .join(''),
        )
        .join('')}`;
    const sheetPage = await browser.newPage({ viewport: { width: 760, height: 200 }, deviceScaleFactor: 3 });
    await sheetPage.setContent(sheet);
    await sheetPage.screenshot({ path: join(PREVIEWS, 'kids_sizes.png'), fullPage: true });
    await sheetPage.close();

    // Crowded scene: a 390 x 844 phone at 3x, the map fitted to width, 40 kids at 64 CSS px.
    const map = existsSync(join(ROOT, 'assets/maps/map_garden.png'))
      ? `data:image/png;base64,${readFileSync(join(ROOT, 'assets/maps/map_garden.png')).toString('base64')}`
      : null;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const crowd = Array.from({ length: 40 }, (_, i) => {
      const k = kids[i % kids.length];
      return `<div class="kid" style="position:absolute;left:${20 + rnd() * 300}px;top:${180 + rnd() * 540}px;width:64px;height:64px">${k.layers.map((u) => `<img src="${u}">`).join('')}</div>`;
    }).join('');
    // Render at 3x like a modern phone, so line weight reads as it will on device.
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
    await phone.setContent(`<!doctype html><style>
      body{margin:0;width:390px;height:844px;overflow:hidden;background:#f4efe2 ${map ? `url(${map}) center/390px auto no-repeat` : ''}}
      .kid img{position:absolute;inset:0;width:100%;height:100%}</style>${crowd}`);
    await phone.screenshot({ path: join(PREVIEWS, 'crowd_40.png') });
    await phone.close();
  }
}

await browser.close();
for (const p of exported) console.log(`exported ${p}`);
if (svgs.length === 0) console.log('No SVG sources in art/src.');
if (problems.length) {
  if (!checkOnly) console.error('\nNothing was written: existing exports are unchanged.');
  console.error(`\n${problems.length} contract problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`\n${sourceNames.size} source(s) and ${dataFiles.length} sidecar(s) meet the asset contract.`);
