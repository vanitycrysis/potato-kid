"""Applebrook field crops. Import crop8 for SVG fragments, run for the two proofs."""
from pathlib import Path


HERE = Path(__file__).resolve().parent
MAP = HERE.parent / 'mockups-1' / 'map'


def _applebrook():
    # As in plot-art/build.py, load the successive rounds in a private namespace.
    # Resolve the map's relative paths without changing the caller's cwd or argv.
    lib = {'__name__': 'applebrook', '_map': MAP}
    script = (MAP / 'draw.py').read_text(encoding='utf-8-sig')
    script = script.replace("A=sys.argv[1]=='a'", "A=True")
    script = script.replace("root=Path('../../..')", "root=_map.parents[2]")
    exec(script.replace("Path('round", "(_map/'round"), lib)
    return lib


_map = _applebrook()
p, e, r, dot, line, g, leaf = (_map[k] for k in 'p e r dot line g leaf'.split())
I, D, W, J, V = (_map[k] for k in 'IDWJV')
LIME = 'b7d465'


def _toast(young):
    # A sheaf of wheat leaves. The middle blade opens around the slice.
    blades = p('M0 0 Q-36 -5 -46 -40 Q-12 -37 0 0Z', V, I, 4)
    blades += p('M0 0 Q6 -42 43 -51 Q36 -10 0 0Z', '97c454', I, 4)
    if young:
        shoot = p('M0 0 Q-21 -34 -5 -66 Q11 -43 0 0Z', LIME, I, 4)
        return g(shoot + blades, k=.78)
    toast = p('M-27 -17 L-28 -49 C-49 -62 -29 -91 0 -80 '
              'C25 -90 48 -66 28 -50 L27 -13 Q26 -6 18 -6 H-15 Q-26 -8 -27 -17Z',
              'd98942', D, 4.6)
    toast += p('M-20 -12 L-21 -54 C-38 -64 -21 -81 0 -72 '
               'C20 -81 37 -63 21 -54 L20 -12Z', 'ffe29b', None)
    toast += g(r(-12, -9, 24, 18, 4, 'ffcc4d', 'c88839', 3)
               + line('M-7 -4 H2', W, 3.5), -1, -46, 1, -12)
    return blades + g(toast, 0, 0, 1, -5) + p(
        'M0 1 Q-23 3 -39 -22 Q-12 -23 0 1Z M0 1 Q11 -20 35 -17 Q23 3 0 1Z',
        LIME, I, 3.8)


def _jam(young):
    if young:
        leaves = g(leaf('94bf56'), 0, -1, -1, -8, .9) + g(leaf(LIME), 2, 0, 1, 13, .93)
        bud = line('M0 -2 Q-4 -24 4 -39', I, 5) + g(_map['flower'](), 4, -38, .96)
        return bud + g(leaves, k=.82)
    # A clear shoulder and a thick base show through either side of the preserve.
    jar = p('M-22 -67 V-57 Q-31 -53 -31 -43 L-32 -14 Q-32 -3 -22 -3 '
            'Q1 0 23 -3 Q32 -4 32 -14 L31 -43 Q31 -53 22 -57 V-67Z', 'd3e4df', D, 4.5)
    jar += p('M-26 -46 Q-12 -51 2 -47 T26 -46 L27 -15 Q27 -9 20 -9 '
             'Q0 -6 -20 -9 Q-27 -9 -27 -15Z', 'bf3650', None)
    jar += line('M-21 -47 Q-23 -43 -23 -36', W, 4)
    jar += r(-28, -77, 56, 16, 5, 'f6b548', D, 4.5)
    jar += line('M-19 -71 H-7', W, 3.5)
    jar += r(-16, -42, 33, 27, 6, W, D, 3)
    jar += dot(5, -29, 6, 'e94750') + dot(-4, -25, 6, 'bf3650')
    jar += p('M2 -33 Q-8 -30 -10 -39 Q0 -41 2 -33Z', J, None)
    leaves = p('M0 0 Q-42 -1 -48 -35 Q-18 -39 0 0Z', V, I, 4)
    leaves += p('M-4 0 Q4 -37 48 -31 Q43 6 -4 0Z', 'a3c864', I, 4)
    return leaves + g(jar, 0, -3, .92, 0, .97) + g(leaf(LIME), 1, 1, -1, -12, .66)


def _apple(young):
    # The orchard apple has a little notch at each end and a left-facing leaf.
    if young:
        stem = 'M0 -1 Q-6 -23 8 -56'
        return (line(stem, I, 9) + line(stem, 'b47c53', 3)
                + g(leaf(LIME), -1, -22, .8, 12, .71)
                + g(leaf(V), 3, -41, -.87, -10, .76))
    base = p('M4 -2 Q-22 -32 -44 -16 Q-29 6 4 -2Z', LIME, I, 4)
    base += p('M0 -2 Q14 -37 46 -15 Q25 8 0 -2Z', V, I, 4)
    fruit = p('M-1 -59 C-39 -78 -48 -27 -22 -9 Q-13 -2 -2 -7 '
              'Q12 -1 21 -10 C47 -35 36 -78 -1 -59Z', 'f55b41', D, 4.6)
    return (base + g(fruit, y=-3) + line('M-2 -59 Q-2 -73 9 -81', D, 6)
            + g(leaf('97c653'), 1, -74, -.72, -20, .58)
            + line('M-24 -43 Q-24 -52 -16 -54', W, 6))


def _pickle(young):
    vine = 'M0 0 C-22 -8 -13 -29 -21 -46 C-37 -79 -59 -38 -39 -39 Q-32 -40 -36 -47'
    stem = line(vine, I, 7) + line(vine, LIME, 2.5)
    if young:
        return g(stem + g(leaf(V), -14, -27, .99, 12)
                 + g(leaf(LIME), -6, -7, -.8, -15, .67), 4, 0, .84)
    stem = g(stem, y=-8)
    branch = 'M-16 -34 Q-12 -66 23 -66'
    stem += line(branch, I, 8) + line(branch, V, 3)
    stem += g(leaf(LIME), -11, -51, .63, -30, .63)
    fruit = p('M7 -57 C12 -77 44 -70 41 -46 C38 -22 5 -6 -20 -6 '
              'C-43 -5 -48 -36 -27 -39 Q2 -41 7 -57Z', '85bc45', I, 4.6)
    fruit += line('M16 -54 Q19 -61 26 -59', 'def392', 5)
    fruit += line('M-27 -26 l4 -1 M-12 -21 l4 -2 M2 -35 l3 -2 M21 -35 l2 -3', '49763d', 4.5)
    return stem + fruit + g(leaf(V), -11, 0, 1.15, 13, .76)


def _cheese(young):
    leaves = p('M2 0 Q-35 3 -45 -24 Q-13 -26 2 0Z', LIME, I, 4)
    if young:
        spear = p('M0 0 Q-14 -29 26 -55 Q39 -12 0 0Z', V, I, 4)
        return g(spear + line('M1 -2 Q7 -20 17 -29', J, 3) + leaves, 4, 0, .88)
    # A hole intersects the rind, breaking the rising edge of the wedge.
    wedge = p('M-39 -43 Q0 -42 38 -38 L36 -10 Q34 -4 27 -5 L-37 -13Z', 'ffbf44', D, 4.5)
    wedge += p('M-39 -43 L-15 -57 C-9 -45 6 -53 1 -66 L19 -76 '
               'Q35 -63 38 -38 Q0 -42 -39 -43Z', 'ffe67e', D, 4.5)
    wedge += e(15, -53, 8, 5, 'da9139')
    wedge += dot(-19, -31, 5.5, 'c67832') + dot(-2, -22, 4, 'c67832') + dot(18, -24, 8, 'c67832')
    return (p('M-6 0 Q3 -41 46 -33 Q40 4 -6 0Z', V, I, 4)
            + g(wedge, 0, -3, .95) + leaves)


def _soup(young):
    leaves = p('M0 0 C-43 7 -57 -26 -36 -27 Q-16 -28 0 0Z', '99c55b', I, 4)
    leaves += p('M0 0 C6 -28 42 -45 43 -25 Q46 0 0 0Z', LIME, I, 4)
    if young:
        sprig = p('M0 -3 L-6 -26 C-23 -43 -9 -63 4 -52 Q17 -42 2 -27Z', V, I, 4)
        return g(sprig + leaves, k=.81)
    foot = r(-18, -15, 36, 13, 5, 'f5cb90', D, 4)
    bowl = p('M-42 -44 C-40 3 38 5 42 -44Z', W, D, 4.5)
    rim = e(0, -44, 42, 14, W, D, 4.5) + e(0, -42, 35, 9, 'f78335')
    spoon = p('M8 -44 L27 -75 C34 -86 46 -74 36 -66 L17 -43', 'bad6d4', I, 4)
    spoon += p('M4 -45 Q11 -47 21 -42 L19 -38 H4Z', 'f78335', None)
    return (leaves + foot + bowl + rim + spoon + line('M31 -72 l2 -2', W, 3)
            + e(-15, -43, 6, 3, J) + dot(-2, -39, 3.5, 'ffdc78'))


def _cocoa(young):
    # Long, hanging cacao leaves under a cup of drinking chocolate.
    leaves = p('M0 -8 Q-23 -40 -45 -7 Q-19 7 0 -8Z', V, I, 4)
    leaves += p('M0 -8 Q17 -34 41 -6 Q20 9 0 -8Z', '94bf56', I, 4)
    if young:
        stem = 'M0 -1 Q-2 -23 4 -39'
        return (line(stem, I, 8) + line(stem, V, 3)
                + g(leaves, 2, -29, .85, 6)
                + g(leaf(LIME), 3, -37, .64, -12, .59))
    handle = 'M15 -52 C53 -64 51 -17 17 -23'
    mug = p('M-37 -60 L-34 -15 Q-33 -4 -8 -4 Q17 -4 18 -15 L20 -60Z', 'efb777', D, 4.5)
    mug += line('M-28 -42 L-27 -31', W, 4)
    rim = e(-8.5, -60, 28.5, 12, W, D, 4) + e(-8.5, -58, 23, 8, '77402e')
    marshmallow = r(-7, -6, 14, 12, 3, W, D, 2.5)
    cup = (line(handle, D, 15) + line(handle, 'efb777', 7) + mug + rim
           + g(marshmallow, -16, -60, 1, -13) + g(marshmallow, 0, -64, .84, 15))
    return g(leaves, k=1.06, h=1.12) + g(cup, 2, -4)


def _cracker(young):
    frill = p('M0 0 C-26 4 -47 -10 -37 -19 C-54 -39 -24 -46 -18 -32 '
              'C-5 -38 0 -16 0 0Z', V, I, 4)
    if young:
        frill += line('M-3 -2 Q-11 -15 -24 -20', J, 3)
        return g(frill + g(frill.replace(V, LIME), k=-1, t=9, h=.9), k=.8)
    leaves = g(frill, k=1.13, h=1.04) + g(frill.replace(V, LIME), k=-1.07, t=6, h=.94)
    edge = 'q7 -8 15 0' * 4
    biscuit = p(f'M-30 -30 {edge} ' + 'q8 7 0 15' * 4 + 'q-7 8 -15 0' * 4
                + 'q-8 -7 0 -15' * 4 + 'Z', 'f5be59', D, 4.3)
    biscuit += r(-24, -24, 48, 48, 6, 'ffda83', None)
    for x in (-15, 0, 15):
        for y in (-15, 0, 15):
            biscuit += dot(x, y, 3.2, 'a26032')
    return leaves + g(biscuit, 0, -43, 1, 9)


_plants = dict(toast=_toast, berry_jam=_jam, apple=_apple, pickle=_pickle,
               cheese=_cheese, soup=_soup, cocoa=_cocoa, cracker=_cracker)


def crop8(food, young=False):
    """SVG in map units. The root is at (0, 0), above ground is negative y."""
    return _plants[food](young)


def _proofs():
    import subprocess
    from tempfile import TemporaryDirectory
    from PIL import Image, ImageOps

    foods = ('berries', 'berry_jam', 'apple', 'corn', 'pickle', 'toast',
             'carrot', 'cheese', 'cracker', 'mushroom', 'soup', 'cocoa')
    original = _map['crop']

    def crop(food, young=False):
        return crop8(food, young) if food in _plants else original(food, young)

    # field() calls harvestRows(), including the open spot for a worker.
    _map['crop'] = crop
    svg, field, soil, text, paper = (_map[k] for k in ('svg', 'field', 'soil', 'text', 'paper'))

    def row(ids, states, spacing, seed):
        width = len(ids) * spacing / 2
        s = soil(width, seed)
        for i, (food, young) in enumerate(zip(ids, states)):
            x = (i + .5) * spacing - width
            s += e(x, 5, 38, 8, '915133') + g(crop(food, young), x, 3)
        return s

    def heading(w, h, title):
        return (r(0, 0, w, h, 0, paper, None)
                + text(35, 58, title, 47, I, 'start')
                + text(w-35, 55, 'Full   /   young', 32, J, 'end'))

    large = heading(1440, 1660, 'Applebrook   /   Food crops')
    fields = heading(2088, 1240, 'Applebrook   /   Food fields')
    for i, food in enumerate(foods):
        name = food.replace('_', ' ').capitalize()
        x, y = 240 + i % 3 * 480, 285 + i // 3 * 270
        large += g(row([food, food], [False, True], 119, 40+i%2), x, y, 1.78)
        large += text(x, y+88, name, 34)
        x, y = 348 + i % 3 * 696, 276 + i // 3 * 287
        for young in (False, True):
            fields += g(field(food, young=young), x + (167 if young else -167), y, .60)
        fields += text(x, y+58, name, 37)

    large += line('M35 1200 H1405', 'e8d6ab', 3)
    large += text(36, 1246, '55 px   /   Full and young', 33, I, 'start')
    for j in range(4):
        y = 1325 + j*97
        large += text(118, y, 'Young' if j%2 else 'Full', 25, D, 'end')
        for i in range(4):
            large += g(row(foods[3*i:3*i+3], [j%2 == 1]*3, 176, 40+j%2),
                       308+i*313, y, .55)

    with TemporaryDirectory(dir=HERE) as tmp:
        paths = []
        for key, art in [('crops', svg(1440, 1660, large, True)),
                         ('fields', svg(2088, 1240, fields, True))]:
            path = Path(tmp) / (key+'.svg')
            path.write_text(art, encoding='utf8')
            paths.append(path)
        subprocess.run(['node', MAP / 'render.mjs', *paths], check=True)
        for path in paths:
            sheet = Image.open(path.with_suffix('.png')).convert('RGB')
            if path.stem == 'crops':
                grey = ImageOps.grayscale(sheet.crop((0, 1442, 1440, 1660)))
                sheet.paste(grey, (0, 1442))
            sheet.save(HERE / (path.stem+'.png'))


if __name__ == '__main__':
    _proofs()
