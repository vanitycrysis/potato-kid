# Architecture

How the code is laid out and how the parts talk. This is the current state; the original plan is `docs/archive/ENGINEERING_PLAN.md`.

## Stack

TypeScript (strict), PixiJS v8 for the map, a DOM overlay for the UI, Vite to build, Capacitor for Android, Vitest for unit tests, Playwright for end-to-end tests and for rasterising art (D-014).

## The shape of it

```
            commands                      events
  UI (DOM) ─────────▶  Game (sim, 10 Hz) ─────────▶  MapScene (Pixi, every frame)
     ▲                     │      ▲                        │
     │ reads state         │      │ reconcile(now)         │ draws kids from the rig,
     └─────────────────────┘      │                        │ interpolated between steps
                         SaveManager / Lifecycle
```

- **The sim is pure.** `Game.step(commands, dt)` advances the world by a fixed 0.1 s and returns events. It knows nothing of Pixi or the DOM, uses seeded random streams, and is the same code the balance simulator runs.
- **The scene draws.** `MapScene.frame(dt)` runs every animation frame: it steps the sim as often as time requires, interpolates kid positions between steps, and draws. It also owns input on the map (drag, tap, pinch, pan).
- **The UI is DOM.** It reads the game's state each frame and sends commands. UI touches never start a map drag (D-022).
- **Time away** is one call: `Game.reconcile(now)` credits everything since `accountedUntil` in closed form, with no fusions (D-018, D-028, D-080).

## Folders

| Folder | What is in it |
|---|---|
| `src/sim/` | The simulation: `game.ts` (the `Game` class: commands, the step, spawning, fusion, purchases, offline catch-up; it owns the state), `planting.ts`, `farming.ts`, `feeding.ts`, `wishes.ts` and `friendship.ts` (their rules, working on the game's state through `context.ts`), `world.ts` (kids, activities, wandering), `space.ts` (the no-overlap rules), `decor.ts` (the player's decorations: where each may stand, buying, moving, taking back), `visits.ts` (kids on them), `weather.ts` (which sky is over the garden at any moment, and what it adds), `puddles.ts` (kids that jump in them), `visitors.ts` (who calls at the arch, and its business), `offlineWander.ts`, `names.ts`, `rng.ts`, and the balance simulator (`balance.ts`, `balance-cli.ts`) |
| `src/trail/` | The friends' trail (D-137): `battle.ts` (one fight, pure, ten ticks a second), `trails.ts` (the walk from stop to stop, the bags, going over to another trail, time away), `play.ts` (a player who taps, for the simulator), `types.ts`. What is seen of it is `src/render/trailView.ts` with its scenery (`layers.ts`: layers that pass at different speeds; `lane.ts`: Bramble Lane, from the map's own parts; `place.ts`: any other trail, as `trail_places_v1.json` composes it; `cloth.ts`: Toast Hill's checked cloth, drawn in code since its squares light up), and `src/ui/trail*.ts` |
| `src/content/` | Game data and its rules: `kids.json`, `recipes.json`, `balance.json`, `validate.ts` (the content contract, run at boot and in tests), `artData.ts` (loads the art sidecars from `assets/data/`), `artRules.ts` (turns art data into what the sim needs: boxes, rest timings, obstacles, the motion overlay) |
| `src/render/` | The map: `scene.ts` (`MapScene`: what a press means, the held kid, the frame loop, fusion ghosts), `mapCamera.ts` (what is on screen: fit, zoom, panning, pinching), `dropTargets.ts` (where a held kid can be let go: each plot and each field), `rigView.ts` (one kid drawn from the rig), `presentation.ts` (which clip a kid shows), `art.ts` (texture loading by type), and the map: `sheet.ts` (its one sheet of parts), `ground.ts` (lawn, paths, brook and everything flat, in a few draws), `scenery.ts` (what stands among the kids: it bends in the wind and fades over a kid behind it), `breeze.ts` (the wind, as formulas over time), `mapView.ts` (those together, with the cottage, the lantern and the butterflies), `birds.ts` and `birdsView.ts` (the robins: when each comes, stays and flees, and how it is drawn), `robin/` (Astra's drawing and motion of them, as delivered), `weatherMarks.ts` and `weatherView.ts` (rain, leaves, mist, lights and stars as formulas of time, and how they are drawn), `washed.ts` (the sky's wash on what stands), `windows.ts` (the lit windows), `visitorView.ts` (a visitor walking in, waiting and leaving), and views for plots (`seedling.ts`: what grows in one), fields, decorations (`decorating.ts`: the player's hand on them) and rares |
| `src/ui/` | The DOM overlay: `hud.ts` (the frame, the HUD, wiring), `sheet.ts` (the modal shell), one file per sheet or widget (`buildings`, `gardenPlots`, `fields`, `dex`, `kidCard`, `newKidPopup`, `lessons*`, `tutorial`, `settings`, `offline`, …), `portrait.ts` and `animatedPortrait.ts` (kids drawn in the DOM) |
| `src/save/` | Saving: `manager.ts` (two alternating slots, protected slots on failure), `record.ts` (the record format, checksum, state validation; `SAVE_SCHEMA`), `migrations.ts`, `settings.ts` (player settings, apart from the save), `storage.ts` |
| `src/platform/` | `lifecycle.ts` (one coordinator for browser and native pause and resume), `back.ts` (Android Back) |
| `src/audio/` | `player.ts` (Web Audio runtime), `cues.ts` (which sound a step gets) |
| `src/main.ts` | Boot: loads the save, the art and the fonts, builds the scene and the HUD, starts the loop, and installs the test hooks (`src/testHooks.ts`) |
| `art/` | Art sources (`art/src/**/*.svg`), authored data (`art/data/*.json`), motion scripts (`art/motion/*.mjs`), review material. See `docs/ART.md` |
| `assets/` | What the app loads: exported PNGs and SVGs, the copied sidecars (`assets/data/`), audio, the font. Generated by `npm run art:export`; committed |
| `scripts/` | `export-art.mjs`, `build-map.mjs`, `check-kids.mjs`, `build-motion.mjs`, `balance.mjs`, audio build scripts, `android-res.py` |
| `tests/e2e/` | End-to-end specs, one file per area. See `docs/TESTING.md` |
| `tests/preview/` | Review captures through the engine. Not part of CI |
| `android/` | The Capacitor Android project |

## Things worth knowing before changing code

- **Kids are drawn from data.** `art/data/kid_rig_v2.json` (bodies, faces, costumes, Codex's clips) with `kid_activity_v1.json` (decoration frames) and `kid_motion_v1.json` (Claude's motion) laid over it. `artData.ts` exports `kidRig` (for DOM portraits) and `mapRig` (for the map and the sim, with motion and the grown boxes). Wild kids come from `kid_wild_v1.json`.
- **A kid's box comes from the art**, never from the save: `Game.restore` recomputes every box on load and moves a kid that no longer fits (`src/sim/game.ts`).
- **Activities** (`src/sim/world.ts`): `walk`, `pause`, `look`, `wave`, `habit`, `sit`, `sleep`, `visit`. The sim picks them; `ClipPicker` maps each to a clip. Adding one means: the type, `record.ts` validation, a save schema bump with a migration, `ClipPicker`, and the rest weights in `artRules.ambientFrom`.
- **Saves:** bump `SAVE_SCHEMA` and add a migration for any change to what is saved, even one an old save needs no change for (an older build must refuse a newer save). Unreadable storage is never treated as empty (D-029).
- **Random streams:** `rng` (game outcomes), `spawnRng` (what the Garden makes), `wishRng` (wishes and clues), `cosmetic` (looks, rests). Keep cosmetic choices on the cosmetic stream so they never change outcomes.
- **Test hooks:** with `?debug=1` the app exposes `window.__PK__` (add a kid, pose it, give Materials, skip time). They are in `src/testHooks.ts`. **A release build has none of this** (`npm run build:release`; the APK and the Pages site use it): `__TEST_HOOKS__` is false there, the parameters are ignored, and the build fails if the hooks are still in the bundle. The tests run against `npm run build`. `?calm=1` stops wandering and starting kids.
- **The map** (D-125) is `art/data/applebrook_v1.json` and one sheet of parts, both made by `npm run map:build` (`docs/ART.md`). Everything that stands is in the kids' layer, sorted by the y of its ground, so a kid walks behind a tree and in front of it. Each thing is one small mesh of the sheet (100 corners at most), which Pixi draws together with its neighbours and the kids; its corners are moved on the CPU, and only while it is on the screen.
- **Scenery stops a kid's feet, not its body** (`FOOT` in `src/sim/space.ts`): a kid may stand close behind a tree, which then fades. Kids still keep their whole boxes clear of each other. There are a few hundred obstacles, so they are looked up by cell.
- **Kids come out of the cottage's door.** Only the picture walks (`arrive` in `scene.ts`): in the game a new kid is at its place at once, so nothing about fusing or saving depends on it.
- **The weather is worked out, not simulated** (D-133, `src/sim/weather.ts`): the save holds a seed and an offset, and the sky of any moment follows from them and the clock. An absence of a year costs as much as one of an hour. It draws from no random stream of the game. A test's garden is clear unless it asks: `?sky=rain`, or `?sky=own` for the save's own.
- **Visitors** (D-134, `src/sim/visitors.ts`) have a random stream of their own, so a visit shifts no other roll, and their waits run on the garden's clock, so an absence and playing bring the same guests. A guest is an obstacle on the map while it stands; its walk is only a picture. A test's garden has none unless it asks: `?visitors=1` and `debugVisitor`.
- **The kids of the weather** (D-135, `src/sim/weatherKids.ts`) roll no dice of the save's: a spell's luck is worked out from the seed and the spell, so the same kids come however often the game is opened. A return walks from one spell to the next only while one could still bring somebody.
- **The trail** (D-137) draws no dice at all: a fight follows from the team, its hearts and the taps. So a save holds only the fight's hearts and taps and plays it again up to where it was, and time away remembers how each stop goes instead of playing it anew. While it is watched, `MapScene.frame` draws the lane in the garden's place; the garden's steps go on, and its popups, lessons and summaries wait. A test puts the friends anywhere with `debugTrail`. The trails (D-139) share the friends, team moves and rules in `trail.json`; each has its own stops and opponents, and may have a `place`: something it does by the fight's clock, which nothing slows or stops. `state.trail` is the trail they are on; `rest` holds what the others keep, `next` who goes over to which once the stop is done with. What helps against a warning is not a table of rules: `Battle.ahead` plays the next moments out on a copy, with and without a friend's trick.
- **Reduced motion** holds the wind, the water and the line boil still.
- **Line boil** (D-112, `src/render/boil.ts`): each kid drawing is a small mesh (`ink.ts`) whose corners swap between three prepared shapes, seven times a second. Nothing is drawn twice, and the scenery keeps still outlines. A new part of a kid is an `InkSprite` too.
- **Texture budget:** decoded textures stay under 72 MiB (D-137), the trails' sheets included (`assets/trail/`: one for all, 2 MiB, and one for each, up to 8), of which only two are loaded, and only while a trail is watched. Costume textures load when a type first appears and are released after it leaves (`TextureStore`); so does a decoration's picture (`assets/maps/decor/`), while it stands in the garden, is in the hand or is drawn for the book, so that the number of decorations costs nothing. A wild kid's extra body frames (D-123) share a store of 3 MiB (`POSE_BYTES`) and come and go within it; without them the kid shows its stand. `src/render/budget.test.ts` checks the worst case: a full map and full fields, every kid a different type, and the pose store full.
- **The largest file** is `src/render/scene.ts` (about 1,500 lines, 1,870 before SPLIT-SCENE), then `src/sim/game.ts` (about 1,440). Both were split under D-101. What a press means (a tap, a drag, the ground) stays in the scene, because it needs the kids, the plots and the fields at once.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck and build to `dist/` |
| `npm run build:release` | The same without the test hooks: what players get |
| `npm test` | Unit tests |
| `npm run e2e` | Build, then the end-to-end suite |
| `npm run lint`, `npm run typecheck` | As named |
| `npm run balance` | The balance simulator (slow: minutes) |
| `npm run android` | Build and sync the Android project |
| `npm run map:build`, `art:export`, `art:check`, `art:kids`, `motion:build`, `motion:check` | See `docs/ART.md` |
