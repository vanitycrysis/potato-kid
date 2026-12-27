# Rendering notes

Not to be confused with **line boil** (D-108), the deliberate, wanted redraw of the outlines. This page is about an unwanted texture fault.

## Outline shimmer when zoomed out: the plan (D-103)

The owner's direction: change nothing until the animation work has been seen on the device. This is the plan to use if kids' outlines shimmer or crawl when the map is zoomed out.

### Why it could happen

- A kid's drawing is 256 px wide and is shown 180 world units wide. The map fits 1080 world units to the screen's width, so on a 412 CSS px phone a kid's canvas is about 69 CSS px at the zoom the map opens at, and about 34 at the furthest zoom (`ZOOM_MIN` 0.5).
- The renderer draws at `min(devicePixelRatio, 2)` (`src/main.ts`), so those are 137 and 69 device px. At the furthest zoom the 7.5 px outline is sampled at about a quarter of its drawn size.
- Kid textures have no mipmaps (Codex's ROSTER-SCALE choice, to save texture memory; the budget is 56 MiB now, D-132). The map's sheet has them. Shrinking a texture below half size without mipmaps skips texels, and a thin dark line on a pale fill is where that shows: the line flickers as the kid moves by fractions of a pixel.
- Antialiasing is off (`antialias: false`). That only affects geometry edges, not textures, so it is not part of this.

This is an inference from the settings. Nobody has seen it on the device yet.

### How to tell

1. On the Galaxy S26 Ultra, zoom all the way out and watch walking kids against the pale ground.
2. If the outlines crawl, confirm the cause with a build that turns mipmaps on for kid textures only (step 1 below behind a `?mip=1` query flag) and compare the two side by side.

### Fixes, cheapest first

| # | Fix | Cost | Notes |
|---|---|---|---|
| 1 | **Mipmaps on kid textures.** In `TextureStore` (`src/render/art.ts`), set `autoGenerateMipmaps` on each kid texture's source and use trilinear filtering | About a third more memory for those textures. The budget test (`src/render/budget.test.ts`) must be updated with the factor and must still pass (48 MiB, D-127) | The standard fix. WebGL 2 allows mipmaps on textures of any size |
| 2 | **Half-size textures when zoomed out.** Export a 128 px set of the kid art and swap to it below a zoom threshold | About a quarter more memory, and a second export family in `scripts/export-art.mjs` | Use if fix 1 breaks the memory budget. The 128 px set is filtered once, well, at export |
| 3 | **Raise the resolution cap** from 2 to 3 on devices that have it | Up to 2.25 times the pixels to fill every frame | Helps at the opening zoom, not at the furthest one. Only with a frame-rate measurement |
| 4 | **Stop zooming out so far.** Raise `ZOOM_MIN` | None | A design change: the owner's call |

Motion v1 already helps a little: poses change 12 times a second, not every frame, so a resting kid's outline holds still between poses.

### What not to do

- Do not thicken the outline in the art for the far zoom. It would change the style at every zoom.
- Do not turn on `antialias`: it costs fill rate and does not touch texture sampling.

## The robins (D-128)

Astra's robins are drawn by code, pose by pose (`src/render/robin/`), so each one in sight is drawn on its own small canvas every frame and goes to the graphics chip as a small texture. That costs about 0.2 ms a robin on a computer at full speed, and nothing for one out of sight or away. Things to keep:

- **Room:** each canvas is just as large as its robin's whole scene needs, at the sharpness of a phone's nearest zoom. All four take 0.63 MiB together, which the budget test counts (`BIRD_BYTES`). A new pose that reaches further needs a larger box, or it is cut off.
- **Faces:** what of a robin hides a kid's face is read from its drawn pixels, wings and all. A robin that is away has a cover without width, so no kid is checked against it (that alone was half of what the robins cost).
- A robin comes from past the edge of the screen and leaves over it. Where nobody looks, it is simply there or gone.

With 48 kids on a computer slowed four times, MAP-LIFE makes a frame 0.2 ms longer in the opening view (7.5 ms) and 0.9 ms zoomed out (9.8 ms). The frame of about 55 ms seen some 13 seconds after the start was Pixi making its shader for larger graphics when the first kid got into the water; `warmGraphics` in `scene.ts` makes it while the game loads.

## The weather (D-133)

A sky is a wash over the ground (`WeatherView`), the same wash on whatever stands on the map (`washed.ts`), and small marks from one pool of sprites. Things to keep:

- **Kids are never washed** and nothing of the weather is drawn over a face. What stands in the kids' layer is mixed with the wash in the shader that draws it, exactly as the ground is: a tint can only darken, so trees kept their full colours in the mist and pale things turned bright blue at night. `washAll` marks everything in that layer but the kids and what is labelled `LIT`, so a new thing in it takes the wash by itself. It must be marked before it is first drawn.
- **A clear day has no wash, and must have none.** It is the garden as the owner approved it, and then neither the wash over the screen nor its shader runs. At 5% it cost a third more per frame in software rendering, as CI has it.
- **`roundPixels` means "washed" in this game.** It is the one flag Pixi hands its batch shader for each sprite. Never set it to round. `installWash` also takes hold of how Pixi makes its batchers, which an upgrade of Pixi may change: `weather.spec.ts` measures the colours and says so.
- **Banks, half the rain and falling stars pass over the map** (`above`). A bank slips under it wherever a kid is, a streak keeps off kids, and a star chooses a way that passes none.
- **Marks are formulas of time in cells of the world** (`scatter`), not particles: only those in view are drawn. Zooming out fades some of each cell away, so that a view holds about as many at every zoom; none ever moves for it.
- A Rare's night (`night.ts`) takes the weather's place while it is down.

With 46 kids on a computer slowed six times, rain, the dearest sky, adds about 1.7 ms of script to a frame of 9.6; the others next to nothing. The frame rate stays at 60.
