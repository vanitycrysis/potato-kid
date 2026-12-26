"""Turns Astra's drawing of the Field notes menus (D-126) into the game's interface art.

studio.py and the files it loads are Astra's own code for the menus the owner approved, unchanged.
This runs them and writes each icon, badge and fitting of the book as one SVG into art/src/ui/;
`npm run art:export` checks and copies them. What is plain boxes and lines (covers, pages,
buttons) is drawn by the style sheets instead, with Astra's numbers and colours.

Python and Pillow are needed only here, never by the game or CI.
Usage: python -X utf8 compile.py
"""
import re, sys
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parent.parent
out = root / 'art/src/ui'

src = (here / 'studio.py').read_text(encoding='utf-8-sig')
for old, new in (("root=Path('../../..')", f'root=Path({str(root)!r})'), ("out=Path(D);out.mkdir(exist_ok=True)", 'out=None'), ("Path(f+'.py')", f'(Path({str(here)!r})/(f+".py"))')):
    assert src.count(old) == 1, old
    src = src.replace(old, new)
sys.argv = ['studio.py', 'a']
ns = {'__name__': 'field_notes'}
exec(compile(src, 'studio.py', 'exec'), ns)
g, glyph = ns['g'], ns['glyph']


def tidy(art):
    """The same drawing without the groups that change nothing."""
    art = re.sub(r' opacity="1(\.0)?"', '', art).replace(' scale(1 1)', '').replace(' rotate(0)', '')
    art = art.replace('translate(0 0) ', '').replace(' transform="translate(0 0)"', '')
    return re.sub(r'\n\s*', '', art)


def write(name, art, box):
    x, y, w, h = box
    needed = ''.join(q for q in re.findall(r'<(?:linearGradient|pattern) .*?</(?:linearGradient|pattern)>', ns['defs'], re.S) if f'url(#{re.search(chr(34) + "?id=" + chr(34) + "([^" + chr(34) + "]+)", q).group(1)})' in art)
    defs = f'<defs>{needed}</defs>' if needed else ''
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}" width="{w}" height="{h}" stroke-linecap="round" stroke-linejoin="round">{defs}{tidy(art)}</svg>\n'
    assert '<text' not in svg, name  # a picture has no font of its own
    (out / f'{name}.svg').write_text(svg, encoding='utf-8', newline='\n')


def outlined(art):
    """Letters as outlines: a picture can't use the page's font."""
    from fontTools.ttLib import TTFont
    from fontTools.pens.svgPathPen import SVGPathPen
    font = TTFont(root / 'assets/fonts/patrick-hand/PatrickHand-Regular.ttf')
    glyphs, cmap, em = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm

    def path(m):
        at = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        k = float(at['font-size']) / em
        width = sum(glyphs[cmap[ord(c)]].width for c in m.group(2)) * k
        x = float(at['x']) - {'middle': width / 2, 'end': width}.get(at['text-anchor'], 0)
        s = ''
        for c in m.group(2):
            pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:g}')
            glyphs[cmap[ord(c)]].draw(pen)
            s += f'<path transform="translate({x:.2f} {at["y"]}) scale({k:.5f} {-k:.5f})" d="{pen.getCommands()}" fill="{at["fill"]}" stroke="{at["stroke"]}" stroke-width="{float(at["stroke-width"]) / k:.0f}"/>'
            x += glyphs[cmap[ord(c)]].width * k
        return s
    return re.sub(r'<text ([^>]*)>([^<]*)</text>', path, art)


# The game's name for an icon, where it isn't Astra's.
ICONS = {n: n for n in ('materials potatokens kids garden capacity bias compendium dex settings audio_on audio_off unknown timer close discovery spawn lock check warning none fields pantry happy '
                        'notebook map guide search back next pen plot music').split()}
ICONS |= {'r3_garden': 'garden', 'r3_dex': 'dex', 'r3_notebook': 'notebook', 'rare_sparkle': 'sparkle'}
ICONS |= {f'food_{f}': f for f in 'apple berries berry_jam carrot cheese cocoa corn cracker mushroom pickle soup toast'.split()}
ICONS |= {f'variant_{v}': v for v in 'comet echo mini orbit petal prism rainbow ribbon ripple zigzag'.split()}
for name, a in ICONS.items():
    write(f'icon_{name}', outlined(glyph(a)), (-2, -2, 52, 52))

# A tier's pennant, without the word beside it.
for tier in range(1, 6):
    write(f'badge_tier_{tier}', outlined(ns['badge'](0, 0, tier, True)), (-16, -14, 32, 30))
write('badge_special', glyph('ribbon'), (-2, -2, 52, 52))
write('badge_rare', glyph('prism'), (-2, -2, 52, 52))

# The book: one ring with its hole (66 px apart), the paper's grain, and what is stuck on the pages.
ring = ns['dot'](24, 14, 4.5, '6f573f', ns['L'], 1) + ns['r'](0, 11, 26, 6, 'url(#metal)', 3, ns['I'], 1.4) + ns['l']('M4 13h16', ns['P'], 1)
write('ui_book_ring', ring, (-1, 0, 32, 66))
write('ui_book_grain', ns['r'](0, 0, 412, 900, 'url(#grain)'), (0, 0, 412, 900))
write('ui_book_flower', ns['pressed'](0, 0, 1), (-30, -102, 64, 108))
write('ui_book_tape', ns['tape'](0, 0, 62, -4), (-34, -11, 68, 22))
# What a card shows: a plot's box as it stands, and the Capacity page's fence.
box = ns['sh']('M-46 1L-40 23Q0 41 40 23L46 1Z', 'd99a68') + ns['ln']('M-32 10L-29 24M-13 13L-12 28M12 13L11 28M31 10L28 24', ns['M'], 1.8) + ns['e'](0, 1, 46, 15, 'ffd5a0', ns['I'], 2.3) + ns['e'](0, 3, 39, 10, '916047', ns['I'], 2)
rakes = ns['ln']('M-29 0Q0 -5 29 0M-34 4Q0 -1 34 4M-28 8Q0 4 28 8', 'b9855f', 1.3)
write('ui_plot_empty', box + rakes, (-50, -46, 100, 84))
write('ui_plot_filling', box + rakes + ns['spr'](-5, 3, .4), (-50, -46, 100, 84))
write('ui_plot_growing', ns['plotArt'](0, 0, 1, False), (-50, -46, 100, 84))
write('ui_plot_ready', ns['plotArt'](0, 0), (-50, -46, 100, 84))
for done in (False, True):
    art = ns['vignette'](0, 0, 1, 'done' if done else 'after')
    # The kids on it are the game's own, drawn live.
    art = re.sub(r'<g[^>]*id="resident\d+".*', '</g>', art, flags=re.S)
    write('ui_fence_full' if done else 'ui_fence', art, (-150, -82, 300, 140))
# A new kid's note, by itself, with the Special's and the Rare's trimmings. The words on a ribbon
# are the page's own, over it.
wordless = lambda art: re.sub(r'<text [^>]*>[^<]*</text>', '', art)
card_, stamp, tape_ = ns['card'], ns['inkstamp'], ns['tape']
write('ui_new_stamp', outlined(stamp(0, 0, 1, -9)), (-50, -32, 100, 64))
write('ui_new_card', outlined(g(card_(-54, -30, 108, 60, ns['W'], 3) + stamp(0, 0) + tape_(-12, -31, 54, -2), 0, 0, 1, -5)), (-64, -46, 128, 88))
write('ui_ribbon_special', wordless(ns['ribbon'](0, 0, ' ', ns['C'])), (-152, -40, 304, 76))
write('ui_ribbon_rare', wordless(ns['ribbon'](0, 0, ' ', ns['Y'])), (-152, -40, 304, 76))
write('ui_branch', ns['branch'](0, 0), (-104, -160, 112, 166))
write('ui_rays_special', ns['rays'](0, 0, 138, 'fff5c9'), (-140, -140, 280, 280))
write('ui_rays_rare', ns['rays'](0, 0, 150, 'fceaa4'), (-152, -152, 304, 304))
write('ui_receipt', ns['receipt'](1, 1, 318, 274), (0, 0, 320, 282))
write('ui_spark_yellow', ns['shine'](0, 0, 1, ns['Y']), (-14, -16, 28, 32))
write('ui_spark_white', ns['shine'](0, 0, 1, ns['W']), (-14, -16, 28, 32))
write('ui_petal_white', ns['petal'](0, 0, 1), (-16, -16, 32, 32))
write('ui_petal_yellow', ns['petal'](0, 0, 1, ns['Y']), (-16, -16, 32, 32))
print(len(ICONS) + 7 + 4 + 6 + 12, 'pictures')
