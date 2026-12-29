# Art and animation

How Potato Kid's kid art and animation work today: the rules, the rig, the tools and the review. This is the current state. The history (who delivered what, round by round) is in `docs/archive/` and `docs/DECISIONS.md`.

Since 2026-12-22 Codex draws the art and Claude reviews it (D-107, replacing D-096). Art drawn by either stays unless a decision changes it.

## The rules a drawing must meet

| Rule | What it means | Decision |
|---|---|---|
| **The template rule** | Every ordinary kid is the plain kid below with something added: same potato body, same stubby arms, same stubby legs, same face. It wears or holds the thing, or sits inside or behind it, even if that hides its arms or legs. The face never changes, and the kid never becomes the object. Only specials and rares are exempt | D-113, D-121 |
| **Approved kids stay** | A kid the owner approved is never replaced or redrawn without asking the owner first. New kids need no approval. The approved ones are listed in `art/kid_checks.json` (`approved`) with a fingerprint, and `npm run art:kids` fails if one changes. The 21 kids of D-121 are approved as they are, whatever another rule here says | D-121, D-119 |
| The face is fixed | Two dot eyes and the small smirk, with blink and asleep states. Nothing else on a kid may read as a facial feature: no brows, nose, cheeks, teeth, ears. A stroke near the eyes reads as a brow, and two arcs with a curl between them read as a face, so check marks and effects for this too | D-045 |
| The face is clear | Nothing in front covers or crowds the eyes or smirk, on any of the four faces, in any pose | D-045 |
| A potato kid of its thing | Not just the thing. Ask what a kid of tea wears or does: it holds its cup with the tea bag over the rim, rather than carrying a teapot on its head | D-116 |
| No stem | No stroke on top of the head. One exception: Mushroom's cap stands on a tiny mushroom stem, which is part of the mushroom | D-097, D-115 |
| Props are held | A prop in a hand overlaps the arm stroke in every pose. Parts of one object connect in every pose. An arm that moves really moves: it never just gets thicker | D-098 |
| Kids never overlap | A kid's drawings stay inside its lifetime box (plus the motion margin) in every pose and every frame of the clips it lives in. At work in a field it leans past that box, but never past its own half of the way to the next pad: the engine works that out from its drawings, so the widest kids lean less (`leanWithin`) | D-043, D-105 |
| No recipe hints | Art and writing never hint at a recipe the player has not found | D-033 |
| It reads small | A kid is judged at about 55 CSS px, in colour and in grey. One large shape reads; small props do not | D-044 |

`npm run art:kids` checks the measurable ones. The review checks the rest.

The plain kid, as the game draws it: four bodies across, four faces down. Take an ordinary kid's costume away, and one of these must be left.

![The plain kid on its four bodies with its four faces](../art/review/plain-kid.png)

## Style

- **Line:** ink `#1a1a1a`, round caps and joins. 7.5 px for bodies and main shapes, 6 for smaller parts, 4 to 5 for details.
- **Body:** cream `#fff1d5`.
- **Palette:** muted notebook colours: `#d8b576` honey, `#d19871` clay, `#809ba9` slate, `#d79a8c` rose, `#a5b58a` sage, `#d3e4e8` ice, `#bd655b` brick, `#bbb2cc` lilac, `#efd6a0` butter, `#ece6f1` pale, `#96bbc0` water. World `#f4efe2`, scenery ink `#686b55`.
- **Canvas:** 256 × 256 px per drawing, 8 px clear at every edge, transparent. A kid stands on the ground point (128, 224) and is drawn 180 world units wide.
- **Font in the UI:** Patrick Hand.

## The rig

`art/data/kid_rig_v2.json` is the rig. A kid on the map is layers, bottom to top: shadow, back costume parts, body, face, front costume parts.

- **Four bodies:** round, tall, squat, bean. Each has frames: `stand`, `step_left`, `step_right`, `sit`, `settle`, `held`, `wave_high`, `wave_low` (in the rig), and `farm_left`, `farm_right`, `splash_out` (`kid_activity_v1.json`).
- **Four faces:** classic, wide, crooked, dreamy, each `open`, `blink`, `asleep`. The wide face's eyes are at x 74 and 182 on the round body: keep front parts well clear of them.
- **A costume** is a list of components. Each has a drawing, a layer (`back` or `front`), an attachment point (`head_top`, `torso`, `hand_right`, `face_centre`), the pivot on its canvas that sits on that point, and a scale per body (`fitByBody`). Draw on the round body's stand frame: head top (128, 55), torso (128, 166), right hand (199, 172).
- **Wild kids** (the specials and the rares, `kid_wild_v1.json`) are one drawing of their own, `stand`, with the shared face placed on it. No costume.
  - A habit may show **more body frames** (D-123). They go in the type's `frames` beside `stand`, and a pose names one with `body: 'fold_1'`. A frame has `asset` (drawn under the face), and may have `front` (drawn over the face, on the same canvas: folded paper that covers it) and `face: false` (no face shows). The face itself always sits at the type's anchor at its own size, so a drawn frame can hide it but never distort it. Shared clips keep the stand.

### Limits that shape a costume

- **The lifetime box.** Round `[16, 12, 240, 236]`, tall `[24, 8, 232, 236]`, squat `[8, 26, 248, 236]`, bean `[12, 14, 244, 236]` (left, top, right, bottom on the canvas). Everything a kid ever shows must be inside. A hat can rise about 43 px above the round head; a hand prop can reach about 37 px right of the hand.
- **Only the right hand holds props.** In the wave the left hand's attachment swings 25 px; the right one rises 10. All 45 hand props in the roster are right-hand.
- **The waving arm is somewhere else.** In `wave_high` and `wave_low` the arm strokes sit outside the body, up to 40 px from where they rest. A thin prop needs something at its grip (the Wizard's pommel) to stay on the arm in both.
- **The torso squashes.** Seated attachments scale the torso to 0.7 high, so anything on `torso` flattens when the kid sits. Wings, and anything that must keep its shape, go on `head_top`.
- **Two parts of one object** on different attachments drift apart between poses. Draw the covering part later in the list so it hides the join (the Umbrella's canopy is drawn after its shaft, which slides under it).

## Tools

| Command | What it does |
|---|---|
| `npm run art:export` | Rasterises sprites, copies UI SVGs and `art/src/doodles/doodle_<id>.svg` unchanged to `assets/ui/` and `assets/doodles/`, copies sidecars including `doodles_v1.json` to `assets/data/`, and checks the asset contract. Each friendship doodle uses 1–5 ordered pen paths on a 96 × 48 canvas. Run it after any art change |
| `npm run map:build` | The garden map (D-125). `art/applebrook/` has Astra's drawing code (`draw.py`, `round2.py` and so on) and `compile.py`, which runs it and splits the picture into parts, places, shadows and what is solid (`python -X utf8 compile.py` there, writing `parts.json` and `layout.json`). `map:build` then draws the parts onto one sheet in `assets/maps/applebrook/` and writes `applebrook_v1.json`. The map before it is in `art/history/map-v5/` |
| `npm run art:check` | The contract only, writing nothing |
| `npm run art:kids` | Every kid listed in `art/kid_checks.json`, on every body in every pose: bounds, grip, joined parts, covered tips, face clearance. And for every kid in the roster, in every frame of its clips: its drawings inside box plus margin, no mark across a face, no costume part moved onto a face, every moved hand prop still on the arm, joined parts still joined, no glance that pushes an eye or the smirk into the body's outline. A kid the owner approved must be exactly as approved. Every kid is listed; a new one is added with its art |
| `npm run art:sketches -- <folder>` | A sheet of costume sketches (D-113). The folder holds only the costume pieces and `ideas.json`; the script puts them on the game's own body and face, beside the plain kid. `grey.png` has numbers only, for the blind reading; `colour.png` has the names. A wild kid's sketch is its whole body; the script adds the game's face and shows today's kid beside it. It refuses a body for an ordinary kid |
| `npm run motion:build` | Bakes `art/motion/*.mjs` into `art/data/kid_motion_v1.json`. Run `art:export` after it |
| `npm run motion:check` | Fails if the baked file is out of date |
| `PK_REVIEW=<ids> npx playwright test -c playwright.preview.config.ts review.spec` | Captures those kids through the engine, every body with every face, colour and grey, into `.review/` |
| `PK_MOTION=<clips> [PK_TYPE=<id>] [PK_BODY=<body>] [PK_FACE=<face>] npx playwright test -c playwright.preview.config.ts motion.spec` | Captures every frame of those clips through the engine, twenty to a sheet, with the event effects that play over them. `habit:<id>` shows a kid's own habit |

Build first (`npm run build`): the preview captures run against `dist/`. They draw only the kids, on plain paper: no scenery, birds or weather. The debug hook behind `motion.spec` is `window.__PK__.debugPose(kidId, clip, seconds)`.

The checker is a floor under the review, not the review. It cannot judge whether a grip convinces, how a costume reads, or whether a motion reads as what it is meant to be.

## Adding a decoration

1. Draw it as `art/src/decor/<id>.svg` about its own ground: (0, 0) is the middle of its front edge, up is negative, one unit is one unit of the map. Only `path`, `rect`, `ellipse`, `circle`, `line` and `g`; no shadow in the drawing.
2. Add its row to `art/data/decorations_v1.json`: `name`, `shadow` (x, y, half width, half height), `solid` (the ground kids can't walk on), `seats` (the ground point of each sitting kid), and `water` if it splashes. A keepsake is called `keepsake_<kid>`.
3. With a seat, it also needs `art/src/ui/icon_<id>.svg` for the wish bubble and lines under `lines.seat` in `art/data/wishes_v1.json`.
4. `python -X utf8 art/applebrook/compile.py`, `npm run map:build`, `npm run art:export`. It becomes a picture of its own, `assets/maps/decor/decor_<id>.png`. What is for sale has a price in `balance.decorations.shop`; the tests in `artRules.test.ts` name whatever is missing.

## The trail's drawings

`art/src/trail/` holds the opponents (`foe_<id>_rest`, `_tell`, `_hit`, `_beaten`, feet on y = 0, a kid is about 150 units high beside them) (`_tell_jump` for one that does two things), the marks (`mark_<name>`) and the parts of a place (`scene_<first word of the trail>_<name>`, in the lane's units: the phone is 412 across, a friend 68). They must not look like kids. `npm run map:build` packs the marks and the trick icons (`art/src/ui/icon_trick_<kid>.svg`) into one sheet and each trail's opponents and parts into another (`assets/trail/`). What the game doesn't name yet in `trail.json` stays out.

`art/data/trail_places_v1.json` composes a place: layers from the back to the front, each with its speed, its bands of colour and its things, which repeat after `round` units. `stand` is what everybody stands on and floats along with, `own` who stands on something else, a thing's `spin` the seconds of one turn, `file` where the friends stand if not where they always do, and `cloth` a checked cloth over the ground, under the last layer (its rows, how its squares widen, its colours). `scripts/build-map.mjs` keeps each part as sharp as the largest size it has there. Bramble Lane is composed in `src/render/lane.ts` from the map's own parts. `art/src/ui/banner_<trail>.svg` (332 x 95) is its picture in the Notebook.

## Adding a kid

1. Draw its components in `art/src/kids/` as `kid_<id>_<back|front>_<part>.svg` (a wild kid: `art/src/kids/wild/kid_body_wild<id>_stand.svg`).
2. Add its costume to `kid_rig_v2.json` (or its type to `kid_wild_v1.json`, with face anchor, face scale and lifetime bounds).
3. Add it to `src/content/kids.json`, its recipe to `src/content/recipes.json` (the result's tier must exceed both parents'), and its personality to `art/data/personality_v1.json` (description 117 to 137 graphemes).
4. Add it to `art/kid_checks.json` and run `npm run art:export` and `npm run art:kids`.
5. Write its habit (below) and run `npm run motion:build`.
6. Capture it (`review.spec`, `motion.spec`), look at every sheet, then hand it to Claude for an art review.

## Animation (motion v1, D-105)

Animation is authored data. Nothing is animated in engine code, with one exception: the line boil (D-112, `src/render/boil.ts`), a filter that makes every kid's lines shift a little seven times a second. It needs nothing from a drawing. Review sheets are captured with it off.

- A clip is written in `art/motion/` as a function of time that returns a pose. `bake` samples it at 12 frames a second into a frame list. `scripts/build-motion.mjs` writes all of them to `kid_motion_v1.json`.
- The map lays that file over the rig (`mapRig` in `src/content/artData.ts`): a clip of the same name replaces Codex's. The Dex, cards and the new-kid popup keep `kidRig`, Codex's frame-swap clips.
- A frame can set: the body frame, the face state, the rig's offset, rotation, scale and opacity (about the ground point, or about a height with `pivotY`), a face offset, each costume part's offset, rotation and scale (about its attachment point, or `about: 'centre'` for the middle of its drawing), and marks.

| File | Holds |
|---|---|
| `art/motion/lib.mjs` | `bake`, `keys` (keyframes with eases), `steps`, `sin` |
| `art/motion/core.mjs` | The clips every kid shares: `idle`, `walk`, `look_around`, `sit_down`, `seated`, `sleep`, `wake`, `wave`, `pick_up`, `held`, `drop`, `spawn`, `fusion_parent`, `fusion_child`; and `MARGIN` |
| `art/motion/placement.mjs` | Where a mark belongs: a point on a moving costume part (`onPart`) or wild body (`project`), so an effect starts at the thing it comes from |
| `art/motion/habit-kit.mjs` | Helpers for habits: `fly` (a mark that travels and fades), `hop`, `stretch`, `shake`, `flutter`, anchors |
| `art/motion/habits*.mjs` | One habit per kid, by tier; `habits-wild.mjs` for specials and rares |

### The margin

Motion carries a kid a little outside its lifetime box, so every box grows by `MARGIN` (6 px left and right, 12 above, 4 below, in source px). The clips a kid lives in must stay inside box plus margin, and `npm run art:kids` checks every kid's real drawings in every frame. The short event clips (`spawn`, `pick_up`, `held`, `drop`, the fusion clips) may pass it for a moment.

Where a face sits very close to the outline, the body's `lookMin` in `kid_rig_v2.json` holds back how far it may move left and up (today only the wide face on the bean body). The engine, the Dex portraits and `art:kids` all keep to it, so a habit needs no weaker glance for that one pair.

### Marks (D-100)

Marks are small drawings (`art/src/fx/fx_mark_*.svg`: z, dust, spark, star, note, drop, tick, steam, leaf, snow, bubble, flame, ring) shown with a frame. They show only at the zoom the map opens at or closer (`marksMinZoom`), and never under reduced motion. Place a mark from an attachment (`anchor: 'head_top'`), so it sits right on every body shape. A mark with `behind: true` is drawn behind its own kid, and under any kid standing close behind that one, so it can rise past them without crossing a face.

A mark in front of a kid must never cross its face. The torso's attachment point is only about 30 px below the smirk, so a mark placed "above the torso" lands on the face: place steam and sparks beside the prop they come from (the Tea Kid's cup is 84 px to the right of the torso point), or draw the mark `behind`.

### Habits (D-099)

Every kid has one: two or three seconds, a small wind-up, one clear action, a settle. It moves the kid's own costume parts, the body and a few marks; the face only blinks or sleeps. A wild kid's habit is whole-body motion and marks, and its own extra body frames where a part has to move or fold. The sim picks a habit as one of a resting kid's activities.

Hand props have little room to move. Turned toward the body they cross the face (the wide face's eye is 17 px from the hand's column); turned away they leave the box. Small turns, lifts and bobs work; a tall prop (the Glassblower's pipe, the Bouquet) mostly rises and falls. The Blacksmith's hammer comes down on the near edge of its anvil, which stands out past the body: that is how far a hand prop can strike. To spin, a part must turn about its own middle (`about: 'centre'`), and its drawing must be the spinning thing alone.

A part that spins is its own component: Sky Fair's wheel, Steamboat's paddle wheel, Windmill's sails, the Pinwheel. Something that turns to face another way needs a drawing per view: Sculpture Park's dove has three, one shown at a time and the others folded away (scale 0). A part that rides on another hand prop is listed as `mounted` in `art/kid_checks.json`, with the `joined` pairs that lead to the part in the hand.

## Review

1. **Codex** checks its own drawings large and at game size, on all four bodies and in every pose, and every animation frame by frame. `npm run art:kids` must pass.
2. **Claude** reviews the art critically, through a fresh `art-reviewer` subagent each round (`docs/WORKFLOW.md`, "Long runs"): it opens the rendered sheets and checks for loose props, stray lines, objects whose construction makes no sense, kids that do not read as their name (D-098, D-109), and ordinary kids that are no longer the potato kid, or whose face changed (D-113). Codex fixes and Claude reviews again until it is clean. The reviews go on the pull request.
3. **The owner** does not approve designs one by one any more (D-119). They can look at the before and after sheets in `art/review/`.

A prompt that worked is in the history of PR #127: name the decisions to judge against, quote the template rule (D-113) word for word, list the files, say what changed since the last round, and ask for a verdict per kid.

## Known gaps

- `docs/ART_AUDIT.md`: the audit that led to the redraw of 77 kids in ten batches. Finished on 2026-12-24.
- Outline shimmer when zoomed out: see `docs/RENDERING.md`.
