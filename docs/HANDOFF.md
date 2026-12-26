# Handoff (2026-12-25)

For the next session. **To start:** read `CLAUDE.md`, `docs/README.md` (the reading order), then this page.

Claude codes on Opus 5.6 and reviews the art. Codex runs on `gpt-6.3-astra`, reviews the code and draws the art and animation (D-106, D-107). The November handoff, written on Fable 5.2, is `archive/HANDOFF_2026-11-12.md`.

## What was done from 2026-12-22 to 24

| Pull request | What | State |
|---|---|---|
| #128 MOTION-V1 | The animation engine, the shared clips and a habit for all 99 kids. Astra's reviews led to: 42 habits and 6 shared clips reworked; a fusion that leaves every face clear; parents that wait for a child still loading; a dangle that starts from rest | merged |
| #129 PREVIEWS-OUT | 1,814 old review captures out of the tree (about 418 MB). The mock-ups `ui_v2.json` cites moved to `art/review/` | merged |
| #130 DOCS and MODELS | This documentation, D-106 to D-109, the audit (`ART_AUDIT.md`) | merged |
| #133 SIGNING | One fixed key for test builds, so each installs over the last (D-110) | merged |
| #131, #132, #134, #135, #136 ART-AUDIT | Batches 1 to 5: 39 kids redrawn or corrected. Before and after sheets in `art/review/redraws/` | merged |
| #137 ART-AUDIT | Batch 6: eight kids (47 done). Two motion tests no longer depend on the runner's speed | merged |
| #138 PREVIEW | Captures wait until every kid is drawn, so a slow machine no longer photographs an empty map | merged |
| #139 LONG-RUNS | How long sessions work (D-111) | merged |
| #140 DEX-MILESTONES | Milestones at 75, 87 and all 99 kids; a save already past one is paid it on loading | merged |
| #141 LINE-BOIL | The kids' outlines gently redraw themselves, with the motion study's numbers (D-112) | merged |
| #143 ART-AUDIT touch-up | Teapot's spout is green and starts behind the body, so it no longer reads as an arm. Lifeguard's touch-up failed its review and is dropped | merged |
| #142 TEMPLATE-RULE | The template rule and what follows from it (D-113 to D-117); `npm run art:sketches` | merged |
| FRAME-ALLOC | The kid loop reuses its memory: 27 KB a frame with 44 kids, before 193 KB | merged |
| DEBUG-HOOKS | Release builds (APK, Pages) leave out the test hooks: `npm run build:release` | merged |
| SPLIT-GAME | Planting, farming and feeding have modules of their own, out of `game.ts` | merged |
| SPLIT-SCENE | The camera and the drop targets have modules of their own, out of `scene.ts` | merged |
| WILD-SKETCHES | `npm run art:sketches` draws wild kids too; D-118 to D-120 | merged |
| BUSY-TESTS | Two unit tests no longer fail on a busy computer | merged |
| ART-AUDIT | Batch 8: eight wild kids redrawn (55 done). Before and after in `art/review/redraws/batch-8.png` | merged |
| ART-AUDIT | Batch 7: Baker, Lighthouse, Glassblower, Stone, Tea, Wind, Mushroom and Sail under the template rule (63 done). `art/review/redraws/batch-7.png` | merged |
| ART-AUDIT | Batch 10: Storybook, Cushion, Spool, Pocket Watch, Ring Planet and Paper Town, one faulty detail corrected each (69 done). `art/review/redraws/batch-10.png` | merged |
| ART-AUDIT | Batch 9: Blizzard, Cocoa, Crystal, Forge, Sprout, Yo-Yo, Builder and Steam. The list is finished (77 done). `art/review/redraws/batch-9.png` | merged |
| SLEEP-Z | The sleeping "z" marks rise from behind the kid, and under any kid standing close behind it | merged |
| TEMPLATE-REDRAW | First half: Water, Lifeguard, Lantern, Greenhouse, Picnic, Snowglobe, Terrarium, Soup and Teapot as the plain kid wearing or holding its thing. `art/review/redraws/template-1.png` | merged |
| EYE-EDGE | No glance pushes an eye into the outline: `art:kids` checks it, and `lookMin` in the rig holds back the wide face on the bean body | merged |
| TEMPLATE-REDRAW | Second half: Botanical Garden, Harbor, Ice Sculptor, Rescue Station, Sculpture Park, Sky Fair, Steamboat, Windmill and Winter Market. `art/review/redraws/template-2.png` | merged |
| TEMPLATE-REDRAW | The last three, which were on no list: Snowman (hat and buttons, no snow body), Sundae (a glass in the hand) and Festival (a drum on the head, a beater in the hand). `art/review/redraws/template-3.png` | merged |
| RESTORE-21 | The owner prefers the old versions: all 21 kids of TEMPLATE-REDRAW are back as at 8779965, with Snowman's snowy hat and Sculpture Park's blue bird kept. The template rule is wider, and approved kids are guarded by `npm run art:kids` (D-113, D-121) | merged |
| STAR-LINE | Star without the line on its forehead (owner, D-122) | merged |
| ACCORDION-OUT | Accordion Kid is out of the game; a save's Accordions become other specials and keep their names (schema 15, D-123). The roster is 98. Wild kids may have more body frames, with a layer over the face | merged |
| RICH-KIDS | The owner's 12 designs for high-tier kids, with new habits; Paper Town folds up like paper (D-122, D-123) | merged |

New tools: `npm run art:kids` checks in every clip frame, on every body, that held props stay on the arm and joined parts stay joined. The motion captures show every frame with its event effects.

## Resume here (the owner restarted the computer, 2026-12-25, night)

Everything was stopped on purpose. Nothing runs any more: no dev server, no Codex job, no reviewer.

**1. Applebrook, PR #165** (`claude/applebrook`, `../potato-kid-work2`): first priority. Both reviews of ea81258 (Codex's third, the art reviewer's second) are answered in the commit after it. Texts: `.review/codex/applebrook-review-3.txt` in `potato-kid-claude`, and `../potato-kid-review-84/.review/applebrook-r2/findings.md`.
- Fixed and seen in photographs: the roof's sprout and the swing's ropes fade over a face; a newborn fits the small door and grows as it steps out; past the map's edges only lawn, no paths (`applebrook_lawn`); corn no longer reaches a rear worker's face.
- Fixed, not photographed: a butterfly fades over a face; the dark inside the cottage is hidden while the door is shut; a ripe sign's cover follows its size at every zoom (unit test); nobody is still on the way out after coming back to the game (new browser test).
- CI's failure in e2e (1) was a slow test of our own ("a kid in front of the cottage"), rewritten to wait in the page.
- Passed: types, lint, unit tests (all 501, then the render ones again with one more). **Not run: any browser test since these fixes.** The run was stopped before a result.
- Next: `npm run -s build`, then the browser tests in parts, `npm run art:check`; post both reviews on the PR with the answers; a fresh `art-reviewer` and `/codex:review` of the fixes; notes and PR body current; green CI on the last head; merge; a new signed build in `../potato-kid-builds` and tell the owner. Until they approve the mock-ups the map has no birds and plain Empty and Filling plots.
- Photographs: `node .review/fix.mjs [doorsmall sprout rope corn wide door edges faces …]` in `../potato-kid-work2`, with `npx vite --port 5199 --strictPort` running there.

**2. Page turn, last fix (Astra)**: cancelled about a minute in, so run it again: `task --write --resume-last` with `.review/kit/mockups-2-page-fix3.md` (in `potato-kid-claude`), `--cwd ../potato-kid-chatgpt`. The case: Back from a kid, then a second tap while the page still turns, makes the footer's ribbons flicker. Everything else in round 3 was accepted. The reviewer's findings: `../potato-kid-review-84/.review/page-turn-r3/check/findings.md`; a safe copy of round 3: `.review/mockups-2/page-turn-r3/` in `potato-kid-claude`.

**3. Waiting for the owner**: the page turn's video; birds and bending motion; plots A (little sprouts) or B (seed markers, Astra's advice). None of these goes in before they answer.

**4. FIELD-NOTES** (`claude/field-notes`, `potato-kid-claude`): work in progress, committed and pushed, no PR yet. Only the types were checked; unit and browser tests still expect the old menus.
- Close to the approved screens: Notebook, Settings, Garden, Dex, a kid's detail, kid page, feeding. Not looked at yet: `.review/n2.png` (name, pantry, recipes, Compendium) and `.review/n3.png` (Garden, Capacity, rate, bias).
- Small faults: the food in Likes and Hates is underlined; check the HUD's icon size against the approved picture; hide the bookmarks on a kid's detail page; "Plot n · Locked" wraps (16 px, a 22 px lock); the Notebook's flower lacks its tape; check Capacity's height.
- Still to do: Compendium list and locked page, field page, choosing food, pickers, plot detail, kids on map, plot route, icon guide, toast and banner cards, welcome back, lessons, tutorial, name bubble, new-kid popups (new, special, rare), milestone; the live motion of `.review/mockups-2/page-turn/motion-ui.md`; `UI_PALETTE_KEYS` in `src/content/artRules.ts`; the tests; `UI.md`; then art review, Codex review, PR.
- The exact targets: `../potato-kid-sketches/art/field-notes/` (`screens.py`, `seconda.py`, `second.py`, `framea.py`), pictures in `../potato-kid-sketches/.review/mockups-1/ui/a/`. Photographs: `node .review/menus.mjs [names|all] [out]` with `npx vite --port 5210 --strictPort`.

`.review/` folders are not tracked: they are on this computer only, keep them.

## Where it stands (2026-12-25, evening)

**In this order** (Codex reviews one at a time, in `../potato-kid-review-83`):

1. **APPLEBROOK** (branch `claude/applebrook`, in `../potato-kid-work2`), then **FIELD-NOTES** (D-125, D-126): the owner chose map A and UI A. The map is built and in review. With 48 kids on a computer slowed four times a frame takes 6.4 ms, the old map 8.5 ms in the same test; how it runs on the S26 Ultra is still to be seen. The approved pictures and their sources are in `../potato-kid-sketches/.review/mockups-1/` (not tracked: keep them). Beside it **MOCKUPS-2**: birds, plots, bending motion and the page turn go to the owner before they go in. The owner has the page turn's video since the evening of 2026-12-25. Once approved: birds and plot markers into `src/render/plotsView.ts` and a view of their own, the numbers of `motion-a.mjs` into `src/render/breeze.ts`.
2. **Accordion's place** (D-123, `NEW-SPECIAL`): the owner will say which kid takes it. All 98 kids are drawn and on the permanent check, on one sheet in `art/review/all-kids.png`. **Never replace a kid the owner approved without asking** (D-121).
3. **LINE-BOIL** is in: the owner looks at it on the S26 Ultra, for the effect and the frame rate. Its numbers are at the top of `src/render/boil.ts`.

## What to do next

1. **New or changed art**: work as in `WORKFLOW.md`, "One art batch". `.review/kit/merge-art.py`, run in the worktree, settles the usual conflicts when `main` is merged into an art branch. `../potato-kid-review-84` has its `node_modules` and is ready for the `art-reviewer`.
2. **Engineering whenever Codex is busy or limited** (D-111). The D-101 list is done but for SHIMMER, which waits for a look on the S26 Ultra.
3. **Gate 4** and the open questions are in `TASKS.md`, "With the owner".

## The kit

`potato-kid-claude/.review/kit/` is not tracked and exists on this machine only: the prompt for the batch 7 sketches, an example of a fix-round prompt and of findings, and `before-after-sheets.py <batch> <kids,comma> <capture folders under .review, newest first>`, which writes the owner's sheet and the habit strips into `art/review/`; `merge-art.py`; and `all-kids.mjs`, which draws every kid on one sheet (`art/review/all-kids.png`). The "before" captures of all 99 kids are in `.review/audit/`. Commit Codex's files with `git -c user.name=ChatGPT -c user.email=noreply@openai.com`.

## Things worth knowing

- **Codex's usage limit.** One evening of two reviews, the audit and 42 habit fixes used it up (2026-12-22, reset about four hours later). Its edits stay in the worktree when it is cut off: commit them, run the checks, and give it the rest later. Ask for work item by item, so that an interruption leaves nothing half done.
- **Look at what a mark becomes at game size.** Correctly placed marks still read wrong: icing as droppings, steam as a stray hair, black crumbs as flies. No check finds that; opening the frames does.
- **CI's runners are slow and have four cores.** A test must not hope to catch a pose that lasts one clip frame (hold it with `debugPose`), nor assume that all of a costume's files load at once: Pixi loads one per core. To reproduce here, set `hardwareConcurrency` to 4 in an init script.
- **Recurring faults in Codex's drawings:** black clots where the body's outline runs beside an opening's edge; a curve on the belly that reads as a second mouth; patches held by nothing; parts that read as extra legs; steps where two parts join. The full list of lessons is in the kit's prompt.
- **The template rule (D-113) goes into every prompt to Astra,** word for word. That includes the owner's addition of 2026-12-25: a kid may sit inside or behind an object. Claude had read the first wording too strictly and replaced 21 kids the owner liked (D-120, D-121). Claude's earlier advice, "the kid is the thing", was wrong for ordinary kids.
- **When a hand prop misses the arm in a wave, move the whole prop first** (its pivot in `kid_rig_v2.json`), before stretching or shrinking a part of it. Tea's handle grew into a saucepan's before that was tried; a small grid of pivots and scales run through `npm run art:kids -- --types tea` found the place in a minute.
- **Leave a sketch that reads alone.** In batches 7 and 8 the corrections asked for between sketch and build made four good designs worse (Lighthouse's beam, Tea's cup, Wind-up Key, Puppet Theatre), and each went back to its sketch. Ask only for real faults, and show the sketch beside the built kid in every review.
- **A piped test run hides its exit code.** Read the pass count (14 of 99 captures once failed behind an exit code of 0).
- A costume must fit the lifetime box in every pose, so its large shape goes on the head or behind the body; hand props are small. More in `ART.md`, "Limits that shape a costume".
- With the motion margin, kid boxes are about 5 % wider: stand test crowds on the clear patch of the map (`TESTING.md`).

## Housekeeping

- Worktrees beside the repo: `potato-kid-claude`, `potato-kid-chatgpt` (Codex, `--write` tasks), `potato-kid-review-82`, `-83`, `-84` (reviews; no `node_modules`), `potato-kid-docs2` (documentation), `potato-kid-work2` (merged, free). The others are from earlier rounds and can be removed.
- Builds for the owner are kept in `potato-kid-builds`, beside the worktrees; the newest is `potato-kid-2026-12-25-e.apk` (the owner's 12 designs, Accordion out). The signing key's folder is `potato-kid-signing`, in the same place (D-110).
- `.review/` is untracked scratch output from the captures.
- Branch protection on `main`: required check `ci`, branch must be up to date, admins included.
