"""Turns Astra's drawing of Applebrook (D-125) into game pieces.

draw.py and the round files are Astra's own code for the map the owner approved, unchanged. This
runs them with the small drawings (a stem, a tuft, a bush, a tree) swapped for named markers, so
each piece is drawn once and placed many times. It writes:

  parts.json   every drawing, as SVG about its own ground point, and the scale it is kept at
  base.svg     the soft ground under everything: lawn and paths, no ink
  layout.json  where each part goes: the flat ground, the brook, and the things kids walk behind

`npm run map:build` then draws the parts into the atlas. Python, numpy, scipy and scikit-image are
needed only here, never by the game or CI.   Usage: python -X utf8 compile.py [--check approved.svg]
"""
import json, math, re, sys, os
import xml.etree.ElementTree as ET

here = os.path.dirname(os.path.abspath(__file__))
os.chdir(here)
check = sys.argv[sys.argv.index('--check') + 1] if '--check' in sys.argv else None
sys.argv = ['draw.py', 'a']


def load(markers):
    """Astra's modules in one namespace. `markers(ns)` may replace drawings before the map is laid out."""
    r2 = open('round2.py', encoding='utf-8-sig').read()
    end = "return s+''.join(v for y,v in sorted(objs)),masks"
    assert r2.count(end) == 1
    r2 = r2.replace(end, "globals().update(GROUND=s,PLACED=placed);" + end)
    r2 = r2.replace('objs=[];masks=[]', 'objs=[];masks=[];placed=[]')
    r2 = r2.replace("frame=g(art,x,y,k,t)\n", "frame=g(art,x,y,k,t)\n  placed.append(dict(x=x,y=y,k=k,t=t,a=a,b=b,key=key,art=art))\n", 1)
    r4 = open('round4.py', encoding='utf-8-sig').read()
    r4 = r4.replace(" mask=''.join(", " globals()['ROAD']=revised\n mask=''.join(", 1)
    src = open('draw.py', encoding='utf-8-sig').read()
    for n, name in (('2', 'R2'), ('4', 'R4')):
        src = src.replace(f"exec(Path('round{n}.py').read_text(encoding='utf-8-sig'))", f'exec({name})')
    src = src.replace("root=Path('../../..')", "root=Path('../..')")
    ns = {'R2': r2, 'R4': r4, '__name__': 'applebrook'}
    exec(compile(src, 'draw.py', 'exec'), ns)
    if markers:
        markers(ns)
    ns['R'].seed(721)
    whole, footprints = ns['orchard']()
    return ns, whole, footprints


if check:
    ns, whole, _ = load(None)
    same = ns['svg'](3072, 5376, whole) == open(check, encoding='utf8').read()
    print('the drawing code gives exactly the approved map:', same)
    if not same:
        sys.exit(1)

DEFS = {}  # part name -> its SVG, which may hold further markers


def mark(name, art):
    DEFS.setdefault(name, art)
    return f'<part n="{name}"/>'


def expand(art):
    while '<part ' in art:
        art = re.sub(r'<part n="([^"]+)"/>', lambda m: DEFS[m.group(1)], art)
    return art


PUFFS = 4  # scribble variants kept per bush colour


def markers(ns):
    o = dict(ns)
    shade, g = o['shade'], o['g']
    unshade = lambda art, s: art.replace(s, '', 1)

    ns['bird'] = lambda a=0: ''  # Birds are their own thing (MOCKUPS-2).

    def stem(c=o['Q'], a=0):
        return g(mark(f'stem_{c}', o['stem'](c)), t=a)

    def tuft(c=o['V'], a=0):
        return g(mark(f'tuft_{c}', o['tuft'](c)), t=a)

    def flower(c=o['W']):
        return mark(f'flower_{c}', o['flower'](c))

    def bush(seed=0):
        state = ns['R'].getstate()
        art = o['bush'](seed)
        after = ns['R'].getstate()
        colours = re.search(r'fill="#(91b955|78b073|a8c865)"', art).group(1)
        i = ['91b955', '78b073', 'a8c865'].index(colours)
        flat = [('91b955', 'bedc7b', '628f4f'), ('78b073', 'b2d680', '4d8961'), ('a8c865', 'dae27a', '7f9d4b')][i]
        v = seed % PUFFS
        s = shade(99) + mark(f'bush_{i}_{v}', o['puff'](*flat, seed=v + 11 * i))
        if seed % 3:
            at = [[(-62, -64), (-23, -88), (43, -46), (66, -75)], [(-55, -45), (10, -97), (54, -68)], [(-32, -79), (-9, -64), (53, -49)]][seed // 3 % 3]
            s += ''.join(g(flower([o['W'], o['Q'], 'ffcb68'][seed % 3]), x, y, .82) for x, y in at)
        ns['R'].setstate(after)
        return s

    def tree(seed=0, fruit=True):
        sh = shade(147, 46)
        s = sh + mark(f'tree_{seed % 3}', unshade(o['tree'](seed, False), sh))
        if fruit:
            whole, bare = o['tree'](seed, True), o['tree'](seed, False)
            assert whole.startswith(bare)
            apple = re.search(r'opacity="1">(.*)</g>$', o['tree'](0, True)[len(o['tree'](0, False)):].split('</g><g transform="translate(40')[0] + '</g>', re.S).group(1)
            for x, y in [(-120, -190), (40, -256), (111, -152), (-31, -300), (-59, -136)]:
                s += g(mark('apple', apple), x, y)
            assert expand(s) == expand(whole)
        return s

    def fir():
        # The layout recolours a fir by replacing its colours in the text, so they stand in its name.
        sh = shade(115, 31)
        return sh + '<part n="fir_598866_699e65_8cb967"/>'

    def solo(name):
        return lambda *a, **k: mark(name, o[name](*a, **k)) if not a and not k else mark(name + '_' + '_'.join(map(str, a)), o[name](*a, **k))

    ns.update(stem=stem, tuft=tuft, flower=flower, bush=bush, tree=tree, fir=fir)
    for n in ('rock', 'lily', 'rush'):
        ns[n] = solo(n)
    DEFS['fir'] = unshade(o['fir'](), shade(115, 31))


ns, whole, footprints = load(markers)
g, shade = ns['g'], ns['shade']

# --- Reading the drawing ---------------------------------------------------------------------
ID = (1, 0, 0, 1, 0, 0)


def mul(m, q):
    a, b, c, d, e, f = m
    A, B, C, D, E, F = q
    return (a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f)


def matrix(el):
    m = ID
    for fn, args in re.findall(r'(\w+)\(([^)]*)\)', el.get('transform', '')):
        v = [float(x) for x in args.replace(',', ' ').split()]
        if fn == 'translate':
            m = mul(m, (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0))
        elif fn == 'scale':
            m = mul(m, (v[0], 0, 0, v[1] if len(v) > 1 else v[0], 0, 0))
        elif fn == 'rotate':
            t = math.radians(v[0])
            m = mul(m, (math.cos(t), math.sin(t), -math.sin(t), math.cos(t), 0, 0))
    return m


def parse(art):
    return ET.fromstring('<g>' + re.sub(r'href="#', 'ref="#', art) + '</g>')


# Shapes drawn again and again with only their colour changed: one white drawing, tinted.
DABS = {
    'M-34 2 Q-20 -8 -9 -5 Q6 -14 21 -5 Q35 -5 40 2 Q18 9 7 7 Q-20 10 -34 2Z': 'dab_long',
    'M-29 0 Q-13 -11 2 -5 Q14 -10 34 0 Q14 10 1 5 Q-14 11 -29 0Z': 'dab_short',
}
PAD = ns['p']('M0 0 L31 -3 C28 -29 -39 -20 -30 4 C-24 21 19 22 29 6Z', '8cb751', ns['J'], 3)
CLOVER = re.sub(r'\s+', ' ', ''.join(g(ns['e'](0, -6, 6, 8, '8fba55', '78a34c', 1.5), t=j * 120) for j in range(3)))
LINES = {}  # stroke drawings by their path: ripples, blades of grass


def hexof(c):
    return c.lstrip('#').lower() if c and c != 'none' else None


def flatten(art):
    """The parts of a piece in drawing order: (name, matrix, tint, alpha); anything else is left over."""
    art = art.replace(CLOVER, mark('clover', CLOVER)) if CLOVER in art else art
    art = art.replace(PAD, mark('pad', PAD))
    out, left = [], []

    def walk(el, m, alpha):
        for c in el:
            m2, a2 = mul(m, matrix(c)), alpha * float(c.get('opacity', 1))
            tag = c.tag
            if tag == 'g':
                walk(c, m2, a2)
            elif tag == 'part':
                out.append((c.get('n'), m2, None, a2))
            elif tag == 'ellipse' and (c.get('fill') == 'url(#shade)' or c.get('stroke') == 'none'):
                x, y, rx, ry = (float(c.get(k)) for k in ('cx', 'cy', 'rx', 'ry'))
                soft = c.get('fill') == 'url(#shade)'
                out.append(('shade' if soft else 'disc', mul(m2, (rx / 32, 0, 0, ry / 32, x, y)), None if soft else hexof(c.get('fill')), a2))
            elif tag == 'path' and c.get('d') in DABS:
                out.append((DABS[c.get('d')], m2, hexof(c.get('fill')), a2))
            elif tag == 'path' and c.get('fill') == 'none' and re.sub(r'[^MQqlhvLC]', '', c.get('d'))[:2] in ('Mq', 'Ml', 'MQ', 'MC') and len(c.get('d')) < 110:
                name = LINES.setdefault((c.get('d'), c.get('stroke-width')), f'line_{len(LINES)}')
                DEFS.setdefault(name, f'<path d="{c.get("d")}" fill="none" stroke="#ffffff" stroke-width="{c.get("stroke-width")}"/>')
                out.append((name, m2, hexof(c.get('stroke')), a2))
            else:
                left.append(c)
    walk(parse(art), ID, 1)
    return out, left


for name, d in (('dab_long', 0), ('dab_short', 1)):
    DEFS[name] = f'<path d="{list(DABS)[d]}" fill="#ffffff"/>'
DEFS['disc'] = '<circle r="32" fill="#ffffff"/>'
DEFS['shade'] = '<circle r="32" fill="url(#shade)"/>'

# --- The things that stand on the ground -------------------------------------------------------
NAMES = {}  # leftover drawings, named by the place the layout gave them
SOLO = {(1062, 2497): None}
LIBRARY = {6: 'arch'}
objects = []
river_mark = [i for i, _ in enumerate(ns['PLACED'])]
lib = {(647, 1079): 'hive', (835, 1190): 'hive', (1664, 1125): 'birdhouse', (1362, 1687): 'arch', (1935, 1042): 'cart', (2434, 789): 'can', (1169, 2361): 'lantern',
       (1918, 2367): 'post', (2465, 3701): 'well', (386, 4144): 'basket', (492, 4988): 'swing'}
decor = {(781, 2433): 'bench', (2380, 3391): 'bird_bath', (499, 3712): 'flower_bench', (1104, 4042): 'shallow_pond', (1018, 4668): 'picnic_blanket', (2292, 4984): 'sitting_log'}
fields, plots, decorations, garden = [], [], [], None
FOODS = ['corn', 'carrot', 'berries', 'mushroom']


def r3(m):
    return [round(v, 4) if i < 4 else round(v, 2) for i, v in enumerate(m)]


def alias(name):
    """A fir recoloured in the text: its drawing, with those colours."""
    m = re.fullmatch(r'fir_(\w{6})_(\w{6})_(\w{6})', name)
    if m and name not in DEFS:
        art = DEFS['fir']
        for old, new in zip(('598866', '699e65', '8cb967'), m.groups()):
            art = art.replace(old, new)
        DEFS[name] = art
    return name


shadows = []
# The swing's are its own: it is the player's to move, as the other decorations are (D-130).
under_swing = []
# Moved a step aside: the bush left of the flower bench stood on the way to its left seat.
ASIDE = {(322, 3804): (-17, 0)}
for p in ns['PLACED']:
    at = (p['x'], p['y'])
    if at in ASIDE:
        p['x'], p['y'] = p['x'] + ASIDE[at][0], p['y'] + ASIDE[at][1]
    if p['a'] == 263:
        fields.append(dict(x=p['x'], y=p['y'], scale=p['k'], food=FOODS[len(fields)]))
        continue
    if p['a'] == 166 and p['b'] == 154:
        plots.append(dict(x=p['x'], y=p['y'], scale=p['k']))
        continue
    if p['a'] == 235:
        garden = dict(x=p['x'], y=p['y'], scale=p['k'])
        continue
    if at in decor:
        decorations.append(dict(definition=decor[at], x=p['x'], y=p['y'], scale=p['k']))
        continue
    parts, left = flatten(p['art'])
    placed = mul((p['k'] * math.cos(math.radians(p['t'])), 0, 0, p['k'], 0, 0), ID)
    own = [(n, m, c, a) for n, m, c, a in parts if n != 'shade']
    for n, m, c, a in parts:
        if n == 'shade' and lib.get(at) == 'swing':
            under_swing.append(['shade', r3(mul((p['k'], 0, 0, p['k'], 0, 0), m)), None, round(a, 3)])
        elif n == 'shade':
            shadows.append(['shade', r3(mul((p['k'], 0, 0, p['k'], p['x'], p['y']), m)), None, round(a, 3)])
    kind = 'plant'
    if left:
        # A drawing of its own: whole, but for its shadow on the ground.
        kind = lib.get(at) or ('fence' if p['b'] == 120 else 'thing')
        name = kind if kind != 'fence' else f'fence_{round(p["a"] / 60)}'
        body = re.sub(r'<ellipse[^>]*url\(#shade\)[^>]*/>', '', p['art'])
        if name not in DEFS:
            DEFS[name] = re.sub(r'^<g transform="translate\(0 0\) rotate\(0\) scale\(-0\.86 0\.86\)" opacity="1">(.*)</g>$', r'\1', body, flags=re.S)
        own = [(name, (-.86, 0, 0, .86, 0, 0) if at == (835, 1190) else ID, None, 1)]
    elif any(n.startswith(('tree', 'fir')) for n, *_ in own):
        kind = 'tree'
    elif any(n.startswith('bush') for n, *_ in own):
        kind = 'bush'
    solid = None
    if p['b'] == 379:
        solid = (75 * p['k'], 104 * p['k'])
    elif kind == 'arch':
        solid = 'arch'
    elif p['b'] >= 80:
        solid = (p['a'] * p['k'], (p['b'] if p['b'] in (154, 270, 175, 240) else min(117, p['b'])) * p['k'])
    boxes = []
    if solid == 'arch':
        boxes = [[side * 125 - 64, -77 + 34, side * 125 + 64, 8] for side in (-1, 1)]
    elif solid:
        a, b = solid
        # Astra's footprint is an ellipse at the foot of the drawing; a box as wide as its middle.
        boxes = [[round(-a * .86), round(-b * .9), round(a * .86), round(b * .1)]]
    objects.append(dict(kind=kind, x=round(p['x'], 1), y=round(p['y'], 1), solid=boxes,
                        parts=[[alias(n), r3(mul((p['k'], 0, 0, p['k'], 0, 0), m))] + ([c, round(a, 3)] if c or a < 1 else []) for n, m, c, a in own]))

# --- The flat ground ----------------------------------------------------------------------------
ground = ns['GROUND']
river = ns['river']
# What is drawn before the brook lies under it; its place is kept while the marks are counted.
stroke = r'<path d="' + re.escape(river) + r'"[^>]*/>'
ground = re.sub(stroke, '', re.sub(stroke, mark('brook_here', ''), ground, count=1))
bridge = g(ns['bridge'](), 2083, 4117)
assert ground.count(bridge) == 1
ground = ground.replace(bridge, g(mark('bridge', re.sub(r'<ellipse[^>]*url\(#shade\)[^>]*/>', '', ns['bridge']())), 2083, 4117))
stones = ns['stones']()
assert ground.count(stones) == 1
ground = ground.replace(stones, mark('stepping_stones', stones))
marks, base = flatten(ground)
brook_at = next(i for i, q in enumerate(marks) if q[0] == 'brook_here')
del marks[brook_at], DEFS['brook_here']
road = ns['ROAD']


def covered(m):
    x, y = m[4] / 4, m[5] / 4
    h, w = road.shape
    return 0 <= int(y) < h and 0 <= int(x) < w and road[int(y), int(x)] > .38


# Lawn marks come first, then the road over them: those the road covers are gone.
lawn = len(flatten(ns['grass']() if False else re.search(r'<g id="land">.*?</g>(?=<g fill-rule)', ns['GROUND'], re.S).group(0)[len('<g id="land">'):-4])[0])
flat = []
sunk = set()  # those under the brook
for i, (n, m, c, a) in enumerate(marks):
    if i < lawn and covered(m):
        continue
    if not (-120 < m[4] < 3192 and -120 < m[5] < 5496):
        continue
    flat.append([n, r3(m), c, round(a, 3)])
    if i < brook_at:
        sunk.add(id(flat[-1]))

# The soft base: the lawn, its light and dark pools, and the worn paths, without ink.
soft = re.sub(r'<part [^>]*/>', '', ns['GROUND'])
land = re.search(r'<g id="land">(.*?)</g>(?=<g fill-rule)', soft, re.S).group(1)
rest = soft[soft.index('<g fill-rule'):]
bands = re.findall(r'<g fill-rule="evenodd">.*?</g></g>', rest, re.S)
clip = re.search(r'<clipPath id="changes">.*?</clipPath>', rest, re.S).group(0)
land = ns['ground']  # drawn again below with the same random numbers
ns['R'].seed(721)
lawnArt = ns['ground']()
base_svg = ns['svg'](3072, 5376, '<g id="land">' + lawnArt + '</g>' + bands[0] + clip + '<g clip-path="url(#changes)"><use href="#land"/>' + bands[1] + '</g>')

water = [[round(x, 1), round(y, 1)] for x, y in ns['water'][::4]]


def onward(a, b):
    """More of the brook past the map's edge, for as far as the camera sees there: it bends to run straight off."""
    (ax, ay), (x, y) = a, b
    t = math.atan2(y - ay, x - ax)
    down = math.pi / 2 if y > ay else -math.pi / 2
    out = []
    while -900 < y < 6276:
        t += (down - t) * .06
        x, y = x + 30 * math.cos(t), y + 30 * math.sin(t)
        out.append([round(x, 1), round(y, 1)])
    return out


water = onward(water[1], water[0])[::-1] + water + onward(water[-2], water[-1])
section = ''.join([ns['line']('M0 -40 V40', c, w) for c, w in (('8eae60', 361), ('668654', 310), ('a58250', 286), ('f1d38b', 266))])

# --- What changes while playing: the cottage, the plots, the fields, the decorations kids use ---
bare = lambda art: re.sub(r'<ellipse[^>]*url\(#shade\)[^>]*/>', '', art)


def shades(art, x=0, y=0, k=1):
    """The soft shadows of a drawing, placed as it is: they lie on the ground, under every kid."""
    return [['shade', r3(mul((k, 0, 0, k, x, y), m)), None, round(a, 3)] for n, m, _, a in flatten(expand(art))[0] if n == 'shade']


shadows += shades(ns['bridge'](), 2083, 4117)
# Tubs, fields and the cottage come and change while playing: theirs are kept with them.
under = {}
o = ns
for level in (1, 5, 10):
    art = o['cottage'](level)
    top = g(o['sprout'](.82), -5, -279)
    assert art.count(top) == 1
    door = o['cottage'](level, 1)
    house = re.sub(r'<g [^>]*opacity="0">.*?</g>', '', bare(door.replace(top, '')), flags=re.S)
    # Whoever comes out, and the door, are between the dark inside and the house, which has a hole for
    # its doorway: the frame, the doorstep and the roof's edge hang over both.
    dark = 'M-52 -10 V-73 C-52 -147 51 -149 52 -73 V-10Z'
    step = o['p']('M-61 -14 Q7 -19 63 -13 L74 3 Q12 15 -73 4Z', 'f4d3a2')
    inside = o['p'](dark, '493937')
    assert house.count(step) == 1 and house.count(inside) == 1
    walls, over = house.split(step)
    start = re.match(r'(<g [^>]*>)', house).group(1)
    walls = walls[len(start):].replace(inside, '')
    DEFS[f'cottage_{level}'] = f'<mask id="hole" maskUnits="userSpaceOnUse" x="-500" y="-500" width="1000" height="700"><rect x="-500" y="-500" width="1000" height="700" fill="#fff"/><path d="{dark}"/></mask>' + start + '<g mask="url(#hole)">' + walls + '</g>' + step + over
    DEFS[f'cottage_inside_{level}'] = start + o['p'](dark, '493937', '493937', 4) + '</g>'
    if level == 5:
        shut = [a for a in re.findall(r'<g transform="translate\(0 0\) rotate\(0\) scale\(1 1\)" opacity="1">(.*?)</g>', art, re.S) if '579d83' in a]
        DEFS['cottage_door'] = shut[0]
# The flowers of a window box again, alone: they stand before the lit glass (D-133).
DEFS['window_flowers'] = bare(expand(g(o['bed'](3), 0, -34, .49)))
DEFS['sprout'] = o['sprout'](1)
DEFS['growing'] = g(o['sprout'](.69), t=-7)
DEFS['ripe'] = o['crown'](4)
DEFS['plot'] = bare(o['plot'](2, bare=True)).replace(o['e'](0, -75, 55, 15, '764938'), '')
DEFS['plot_foot'] = o['e'](0, -75, 55, 15, '764938')
# What a tub shows while it is being filled, and the pieces its plant grows from (round5.py, D-128).
exec(compile(open('round5.py', encoding='utf8').read(), 'round5.py', 'exec'), ns)
DEFS['plot_raked'] = o['raked']
DEFS['mark_heap'] = o['heap']
DEFS['mark_stalk'] = o['stalk']
DEFS['mark_leaf_1'], DEFS['mark_leaf_2'] = o['leaves']
for i, piece in enumerate(o['plant']):
    DEFS[f'plant_{i + 1}'] = piece
DEFS['crumb'] = o['crumb']
DEFS['ripe_sign'] = o['g'](o['line']('M0 3 v62', o['D'], 13) + o['r'](-44, -43, 88, 78, 15, o['W']) + o['line']('M-22 -5 l16 17 30 -36', o['J'], 12), 0, 0, .92, 9)
DEFS['star_gold'] = o['star'](o['Y'])
DEFS['star_white'] = o['star'](o['W'])
DEFS['ripe_glow'] = o['e'](0, -65, 208, 117, 'fff3a6') + o['e'](0, -65, 188, 105, 'fffbe1')
DEFS['field'] = bare(o['field']())
under.update(plot=shades(o['plot'](2, bare=True)), field=shades(o['field']()), cottage=shades(o['cottage'](5)))
for food in FOODS:
    DEFS[f'crop_{food}'] = o['crop'](food)
    DEFS[f'crop_{food}_young'] = o['crop'](food, True)
# The other eight foods came later, drawn to match (crops.py).
more = {'__name__': 'crops', '__file__': os.path.join(here, 'crops.py'), 'theirs': o}
exec(compile(open('crops.py', encoding='utf-8-sig').read().replace('_map = _applebrook()', '_map = theirs'), 'crops.py', 'exec'), more)
for food in ('apple', 'berry_jam', 'cheese', 'cocoa', 'cracker', 'pickle', 'soup', 'toast'):
    DEFS[f'crop_{food}'] = more['crop8'](food)
    DEFS[f'crop_{food}_young'] = more['crop8'](food, True)
DEFS['crop_foot'] = o['e'](0, 5, 38, 8, '915133')
for name, fn in (('bench', lambda: o['bench']()), ('flower_bench', lambda: o['bench'](True)), ('bird_bath', o['bath']), ('picnic_blanket', o['rug']), ('shallow_pond', lambda: o['pond'](1)), ('sitting_log', o['log'])):
    DEFS[name] = bare(fn())
    under[name] = shades(fn())
under['swing'] = under_swing
# What swings, apart from what holds it.
whole = bare(o['swing'](0))
DEFS['swing'] = o['line']('M-193 0 l36 -264 35 260', o['D'], 21) + o['line']('M-193 0 l36 -264 35 260', o['H'], 11) + o['line']('M121 0 l36 -264 35 260', o['D'], 21) + o['line']('M121 0 l36 -264 35 260', o['H'], 11) + o['r'](-184, -278, 368, 27, 9, o['P']) + ''.join(o['dot'](q, -248, 7, o['H'], o['D']) for q in (-69, 69)) + expand(g(o['bed'](7), -206, -2, .39))
DEFS['swing'] = bare(DEFS['swing'])
DEFS['swing_seat'] = o['p']('M-72 -19 H72 L83 0 L81 14 H-83 V0Z', o['H']) + o['line']('M-78 0 H81', o['D'])
DEFS['swing_rope'] = '<path d="M0 0 V100" fill="none" stroke="#464638" stroke-width="6"/>'
d = 'M-40 0 V-219 Q-40 -255 -6 -255 H38 Q69 -255 53 -232'
DEFS['lantern'] = o['line'](d, o['D'], 19) + o['line'](d, o['H'], 9) + bare(expand(g(o['bed'](1), -30, 1, .64)))
lamp = expand(o['lantern']()).split(o['line'](d, o['H'], 9))[1].split(expand(g(o['bed'](1), -30, 1, .64)))[0]
assert 'url(#shade)' not in lamp
DEFS['lantern_lamp'] = g(lamp, -50, 223)
DEFS['butterfly_wing'] = o['p']('M0 0 C-29 -70 -70 -3 -25 2 C-43 34 -9 40 0 0Z', 'ffc65b', o['D'], 4) + o['dot'](-25, -14, 6, o['Q']) + o['dot'](-15, 13, 4, o['W'])
DEFS['butterfly_body'] = o['line']('M0 12 V-13 M0 -8 l-8 -12 M0 -8 l8 -12', o['D'], 4)

# Glints and rings on the brook move, and so do its lilies and rushes.
GLINT = {'e6ffef', 'e8ffe1', 'f0fff1'}
glints = [f for f in flat if f[0].startswith('line_') and f[2] in GLINT]
lilies = [f for f in flat if f[0] == 'lily' or f[0].startswith('pad')]
for f in [f for f in flat if f[0].startswith('rush')]:
    m = f[1]
    objects.append(dict(kind='rush', x=m[4], y=m[5], solid=[], parts=[[f[0], m[:4] + [0, 0]]]))
taken = []
for f in [f for f in flat if f[0] == 'rock']:
    m = f[1]
    w, h = abs(m[0]), abs(m[3])
    # Astra drew rocks before every plant, so they sort by the back of the ground they stand on.
    # Nobody's feet get between that and their front.
    up = 21 * h
    # The grass drawn over its corner goes with it.
    beside = [t for t in flat if id(t) not in sunk and t[0].startswith('tuft') and abs(t[1][4] - m[4]) < 60 and 0 <= t[1][5] - m[5] < 30]
    taken += beside
    objects.append(dict(kind='rock', x=m[4], y=round(m[5] - up, 1), solid=[[round(-50 * w), round(up - 22 * h), round(50 * w), round(up + 2 * h)]], parts=[[f[0], m[:4] + [0, round(up, 2)]]] + [[t[0], t[1][:4] + [round(t[1][4] - m[4], 2), round(t[1][5] - m[5] + up, 2)]] for t in beside]))
# Two things stand elsewhere in the order Astra drew them: a rock behind its bush, grass behind its fence.
for at, y in (((1481, 4065.6), 4030), ((756, 5175), 5174.5)):
    q = next(q for q in objects if (round(q['x']), round(q['y'], 1)) == at)
    for part in q['parts']:
        part[1][5] = round(part[1][5] + q['y'] - y, 2)
    q['solid'] = [[l, round(t + q['y'] - y), r, round(b + q['y'] - y)] for l, t, r, b in q['solid']]
    q['y'] = y
# What grows behind a field's bed: the bed lies flat, under every kid, and over these.
low = []
for q in [q for q in objects if q['kind'] == 'plant']:
    under_bed = [t for t in q['parts'] for f in fields if q['y'] < f['y'] and abs(q['x'] + t[1][4] - f['x']) < 272 * f['scale'] and -276 * f['scale'] < q['y'] + t[1][5] - f['y'] < 0]
    if under_bed:
        low.append(dict(kind='plant', x=q['x'], y=q['y'], solid=[], low=True, parts=under_bed))
        q['parts'] = [t for t in q['parts'] if t not in under_bed]
objects = [q for q in objects if q['parts']] + low
print('behind a bed:', [(q['x'], q['y'], len(q['parts'])) for q in low])
flat = [f for f in flat if f[0] != 'rock' and f not in taken and f not in glints and f not in lilies and not f[0].startswith('rush')]

# What moves on the pond by itself: its lilies, its ring and what grows on its bank.
for x, y in [(-140, -123), (-93, -152), (121, -133), (92, -157)]:
    pad = g(o['p']('M0 0 L31 -3 C28 -29 -39 -20 -30 4 C-24 21 19 22 29 6Z', '7fb859', o['J'], 3), x, y, 1, 15)
    DEFS['pond_lily'] = pad.replace(f'translate({x} {y})', 'translate(0 0)')
    assert DEFS['shallow_pond'].count(pad) == 1
    DEFS['shallow_pond'] = DEFS['shallow_pond'].replace(pad, '')
for art in (g(o['flower']('ffd4cb'), -94, -157, 1.26), g(o['reeds'](), -167, -162), g(o['reeds'](), 136, -177, .71), g(o['tuft'](), -147, -26), g(o['tuft'](), 56, -10)):
    assert expand(DEFS['shallow_pond']).count(expand(art)) == 1
    DEFS['shallow_pond'] = expand(DEFS['shallow_pond']).replace(expand(art), '')
DEFS['pond_flower'] = g(o['flower']('ffd4cb'), k=1.26)
DEFS['pond_reeds'] = o['reeds']()
DEFS['pond_tuft'] = o['tuft']()
DEFS['pond_ring'] = o['ripple'](.74)
DEFS['drop'] = o['p']('M0 10 Q-15 -7 0 -9 Q14 -6 0 10Z', 'b5eff1', '447875', 2.6)

# --- How it plays (Claude): what stands in the way, where kids sit, where they come out ----------
SEATS = {  # the ground point of a sitting kid about the decoration's own, and where it walks up from
    'bench': dict(solid=[-168, -92, 168, 6], drop=[-185, -200, 185, 80], clip='decoration_sitting', seats=[(-98, -44), (98, -44)], up=125, name='Bench'),
    # A bush grows by its left end: its kids come up from a little further off.
    'flower_bench': dict(solid=[-168, -92, 168, 6], drop=[-185, -200, 185, 80], clip='decoration_sitting', seats=[(-98, -44), (98, -44)], up=146, name='Flower bench'),
    'bird_bath': dict(solid=[-88, -30, 88, 14], drop=[-150, -250, 150, 60], clip='decoration_splash', water=30, seats=[(0, -116)], up=92, name='Bird bath'),
    'picnic_blanket': dict(solid=[-172, -168, 172, 6], drop=[-185, -200, 185, 80], clip='decoration_sitting', seats=[(-98, -40), (98, -40)], up=125, name='Picnic blanket'),
    'shallow_pond': dict(solid=[-198, -196, 194, 2], drop=[-215, -240, 215, 70], clip='decoration_splash', water=32, seats=[(-98, -63), (98, -63)], up=125, name='Little pond'),
    'sitting_log': dict(solid=[-160, -70, 160, 8], drop=[-175, -200, 175, 80], clip='decoration_sitting', seats=[(-98, -62), (98, -62)], up=125, name='Fallen log'),
    'swing': dict(solid=[-196, -20, 196, 12], drop=[-190, -290, 190, 60], clip='decoration_sitting', seats=[(0, -40)], up=125, name='Swing'),
}
# The shop's and the friends' pieces (D-130): a drawing each about its own ground, and how it stands.
import glob
decor_data = json.load(open('../data/decorations_v1.json', encoding='utf-8-sig'))['pieces']
drawn = {os.path.basename(f)[:-4]: open(f, encoding='utf-8-sig').read() for f in sorted(glob.glob('../src/decor/*.svg'))}
assert set(drawn) == set(decor_data), set(drawn) ^ set(decor_data)
for name, svg in drawn.items():
    d = decor_data[name]
    inner = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)
    assert not re.search(r'<(?!/?(?:path|rect|ellipse|circle|line|g)\b)', inner), name
    DEFS[name] = re.sub(r'\s*\n\s*', '', inner)
    x, y, w, h = d['shadow']
    under[name] = [['shade', r3((w / 32, 0, 0, h / 32, x, y)), None, 1.0]]
    l, t, r, b = d['solid']
    seats = [tuple(s) for s in d['seats']]
    wet = 'water' in d
    # Only what can be sat on takes a kid that is dropped there: over its seats, and a little round it.
    SEATS[name] = dict(solid=[l, t, r, b], drop=[l - 17, min(s[1] for s in seats) - 150, r + 17, 70] if seats else [0, 0, 0, 0],
                       clip='decoration_splash' if wet else 'decoration_sitting', seats=seats, up=125 if len(seats) > 1 else 92, name=d['name'], **({'water': d['water']} if wet else {}))
# The weather (D-130): one drawing of each thing that falls, drifts or shines, moved by the game.
# And the visitors, one drawing of each pose.
for f in sorted(glob.glob('../src/weather/*.svg')) + sorted(glob.glob('../src/visitors/*.svg')):
    name = ('weather_' if 'weather' in f else 'visitor_') + os.path.basename(f)[:-4]
    inner = re.search(r'<svg[^>]*>(.*)</svg>', open(f, encoding='utf-8-sig').read(), re.S).group(1)
    assert not re.search(r'<(?!/?(?:path|rect|ellipse|circle|line|g)\b)', inner), name
    DEFS[name] = re.sub(r'\s*\n\s*', '', inner)
swing = next(q for q in objects if q['kind'] == 'swing')
swing['solid'] = []
# Saves count decorations by place in this list: the six of the map before keep theirs.
ORDER = ['bench', 'shallow_pond', 'sitting_log', 'bird_bath', 'flower_bench', 'picnic_blanket']
decorations = [next(d for d in decorations if d['definition'] == n) for n in ORDER] + [dict(definition='swing', x=swing['x'], y=swing['y'], scale=1)]
# Plots in the order they are bought: the first beside the cottage door.
plots = [next(q for q in plots if (q['x'], q['y']) == at) for at in ((1854, 2744), (856, 2726), (856, 2135), (2404, 1769))]
# Fields too: the nearest to the cottage first.
fields = [next(q for q in fields if q['food'] == f) for f in ('berries', 'mushroom', 'corn', 'carrot')]
outlet = [1536, 2560]

FOOT = (42, 44)  # half the width and the depth of the strip a kid stands on
solids = [[q['x'] + b[0], q['y'] + b[1], q['x'] + b[2], q['y'] + b[3]] for q in objects for b in q['solid']]
solids.append([garden['x'] - 228, garden['y'] - 118, garden['x'] + 228, garden['y'] + 8])
# The edge of the wood: nobody wanders off behind the outer trees.
solids += [[0, 0, 3072, 372], [0, 0, 170, 5376], [0, 5205, 3072, 5376]]
# The brook, in slices, open where the bridge crosses it.
import numpy as np
bx, by = 2083, 4117
ROW = 16
curve = np.array(ns['water'])
brook = []
for top in range(0, 5376, ROW):
    # Where the water and its bank lie on this row, as spans.
    xs = np.arange(0, 3072, 8) + 4
    near = np.abs(curve[:, 1] - top - ROW / 2) < 150
    if not near.any():
        continue
    d = np.hypot(xs[:, None] - curve[near, 0], top + ROW / 2 - curve[near, 1]).min(1) < 142
    if by - 240 < top < by + 240:
        d &= np.abs(xs - bx) > 104
    on = np.flatnonzero(np.diff(np.concatenate([[0], d.astype(int), [0]])))
    for l, r in zip(on[::2], on[1::2]):
        last = next((q for q in brook if q[3] == top and abs(q[0] - l * 8) <= 8 and abs(q[2] - r * 8) <= 8 and q[3] - q[1] < 64), None)
        if last:
            last[3], last[0], last[2] = top + ROW, min(last[0], l * 8), max(last[2], r * 8)
        else:
            brook.append([int(l) * 8, top, int(r) * 8, top + ROW])
solids += brook
rails = [[bx + side * 119 - 14, by - 236, bx + side * 119 + 14, by + 236] for side in (-1, 1)]
solids += rails
# A field's four kids stand 98 either side, 210 and 20 behind its ground (artRules.ts `mapFarm`). The largest
# kid reaches 98 to a side, 177 up and 14 down: passing kids keep that much away from them (D-039).
FARM = [-252, -401, 252, 127]
bays = [[q['x'] + FARM[0], q['y'] + FARM[1], q['x'] + FARM[2], q['y'] + FARM[3]] for q in fields]
tubs = [[q['x'] - 164 * q['scale'], q['y'] - 142 * q['scale'], q['x'] + 164 * q['scale'], q['y'] + 14] for q in plots]
seats = [[d['x'] + SEATS[d['definition']]['solid'][i] + 0 if i % 2 == 0 else d['y'] + SEATS[d['definition']]['solid'][i] for i in range(4)] for d in decorations]

# Pockets a kid could be put in but never walk out of are closed: flood the open ground from the door.
CELL = 24
nx, ny = 3072 // CELL, 5376 // CELL


def grid(boxes):
    shut = np.zeros((ny, nx), bool)
    cx, cy = (np.arange(nx) + .5) * CELL, (np.arange(ny) + .5) * CELL
    for l, t, r, b in boxes:
        shut |= np.outer((cy > t) & (cy - FOOT[1] < b), (cx > l - FOOT[0]) & (cx < r + FOOT[0]))
    return shut


from scipy.ndimage import label
# With everything bought in place, so buying a field never shuts a kid in either.
shut = grid(solids + bays + tubs + seats)
areas, _ = label(~shut)
home = areas[outlet[1] // CELL, outlet[0] // CELL]
assert home
pocket = ~shut & (areas != home)
closed = []
todo = pocket.copy()
for j in range(ny):
    for i in range(nx):
        if not todo[j, i]:
            continue
        w = 1
        while i + w < nx and todo[j, i + w]:
            w += 1
        h = 1
        while j + h < ny and todo[j + h, i:i + w].all():
            h += 1
        todo[j:j + h, i:i + w] = False
        closed.append([i * CELL, j * CELL - FOOT[1] / 2, (i + w) * CELL, (j + h) * CELL - FOOT[1] / 2])
assert not (~grid(solids + closed + bays + tubs + seats) & (areas != home)).any()
walk = (areas == home).sum() / (nx * ny)
print(f'kids can walk {walk:.0%} of the map with everything bought; {len(closed)} pockets closed;', len(solids), 'things in the way')
play = dict(outlet=outlet, cottage=[-228, -118, 228, 8], camera=[1536, 2688], seats=SEATS, closed=[[round(v) for v in b] for b in closed],
            edges=[[round(v) for v in b] for b in [[0, 0, 3072, 372], [0, 0, 170, 5376], [0, 5205, 3072, 5376]] + brook + rails],
            bay=[-262, -262, 262, 7], farm=FARM, tub=[-164, -142, 164, 13])

used = {q[0] for ob in objects for q in ob['parts']} | {f[0] for f in flat + glints + lilies} | {'shade'}
keep = used | set(drawn) | {n for n in DEFS if re.fullmatch(r'flower_\w{6}', n) is None and not n.startswith(('stem_', 'tuft_', 'bush_', 'tree_', 'fir', 'line_', 'fence_', 'rush', 'lily', 'rock', 'part'))}
# Drawn at the zoom the map opens at, a world unit is under one pixel of the screen; the things
# looked at up close keep every pixel, the woods and hedges a little less.
SCALE = [(('tree', 'fir', 'bush'), .8), (('shade',), 1), (('disc',), 1), (('ripe_glow',), .5),
         # One flat colour; drawn at .9 at most; wide planks, without a fine line in them.
         # Drawn at nearly twice their size.
         (('plant_',), 1.9), (('mark_', 'crumb'), 1.25),
         (('cottage_inside',), .25), (('field',), .9), (('bridge',), .8)]

parts = {}
for n in sorted(keep):
    k = next((s for names, s in SCALE if n.startswith(names)), 1)
    parts[n] = dict(svg=expand(DEFS[n]), scale=k)

defs = re.search(r'<defs>.*?</defs>', ns['svg'](1, 1, ''), re.S).group(0)
json.dump(dict(defs=defs, parts=parts), open('parts.json', 'w', encoding='utf8', newline='\n'), indent=0)
open('base.svg', 'w', encoding='utf8', newline='\n').write(base_svg)
layout = dict(play=play, glints=glints, lilies=lilies, world=[3072, 5376], garden=garden, fields=fields, plots=plots, decorations=decorations, water=water, bridge=dict(x=2083, y=4117, half=[126, 250]),
              section=section, shadows=shadows, under=under, sunk=sum(id(f) in sunk for f in flat), flat=flat, objects=sorted(objects, key=lambda q: q['y']))
json.dump(layout, open('layout.json', 'w', encoding='utf8', newline='\n'), separators=(',', ':'))
print(len(parts), 'parts;', len(flat), 'marks on the ground;', len(shadows), 'shadows;', len(objects), 'things,', sum(len(q['parts']) for q in objects), 'pieces in them')
from collections import Counter
print(Counter(q['kind'] for q in objects)); print(Counter(re.sub(r'_.*', '', f[0]) for f in flat)); print('left on the ground:', Counter(c.tag for c in base))
print(sorted(parts))
