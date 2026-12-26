"""Astra's planting plots A, "little sprouts", and the seed's growth (MOCKUPS-2, approved by the
owner in D-128). From `plot-art/build.py` and `scene.js` of the approved study, unchanged: the raked
soil of an empty tub, the sprout that marks one kid, the pile of earth it stands in, the pieces the
growing plant is put together from, and a crumb of earth. `compile.py` runs this after `draw.py`."""

# The rake sweeps around the inner wall. Each furrow is a pair of tapered
# crescents. Leave a few broken stretches where the soil has fallen back in.
raked = e(-1, -79, 140, 43, 'af7955')
for curve in (
    'M-115 -88 C-89 -113 32 -119 86 -101 C24 -113 -77 -107 -115 -88Z',
    'M-75 -86 C-36 -101 86 -100 119 -82 C59 -96 -29 -94 -75 -86Z',
    'M-120 -80 C-91 -65 -22 -62 53 -70 C3 -59 -96 -60 -120 -80Z',
    'M-90 -62 C-25 -45 65 -48 120 -73 C77 -44 -36 -42 -90 -62Z',
):
    raked += g(p(curve, 'cb9164', None), y=2.4, o=.62)
    raked += g(p(curve, '925b41', None), o=.56)

# Open ends disappear behind the soft pile turned up as each marker lands.
heap = p('M-18 2 Q-10 -4 -5 -3 Q2 -8 9 -3 Q14 -3 18 2 Q2 7 -18 2Z', 'bc8056', None)
heap += p('M-15 1 Q-10 -5 -4 -4 Q3 -8 12 -2 Q4 -4 -1 -1 Q-8 -2 -15 1Z', 'd79c69', None)
stalk = p('M-2.7 0 Q-2 -6 -3 -12 H2 Q4 -8 2.7 0', '90bd54', '464638', 3)
leaves = [
    p('M0 0 C-9 1 -20 0 -21 -10 C-22 -19 -4 -16 0 0Z', 'c5dc66', '464638', 3.6),
    p('M0 0 C-1 -13 17 -25 21 -17 C26 -8 14 2 0 0Z', '8fc75e', '464638', 3.6),
]

# The growing plant's leaves and its flower, in the order they open, each as `sprout` and `crown`
# draw it; the stem is drawn by the game, since it bends.
plant = [leaf('a1cf57'), leaf('86bf63'), leaf('b5da60'), leaf('76b666'), flower('fff1d5')]
crumb = e(0, 0, 6, 4.5, 'ffda85', '75432b', 2)
