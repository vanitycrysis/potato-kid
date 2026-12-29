# Handoff (2026-12-29)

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
| #165 APPLEBROOK | The new garden map, from repeatable pieces: crops for all 12 foods, seven decorations, a cottage kids come out of (D-125, D-127). Save schema 16 | merged |
| #166 FIELD-NOTES | All menus as a field notebook (D-126) | merged |
| #167 PAGE-TURN | The Dex's pages turn round the rings and behind the cover (D-126, D-128) | merged |
| #168 MAP-LIFE | Robins, plots A (little sprouts), and kids, swing, splash and crops that bend (D-128) | merged |

New tools: `npm run art:kids` checks in every clip frame, on every body, that held props stay on the arm and joined parts stay joined. The motion captures show every frame with its event effects.

## Resume here

**1. Everything the owner approved on 2026-12-26 is in the game** (D-128): Field notes (#166), the page turn (#167), the robins, plots A and the bending motion (#168). Their notes, word for word: `.review/kit/owner-notes-mockups-2.md`. 

**The owner is playing it** and sends notes as they go. The first three are built (D-129, PLAY-NOTES-1): no fade when a kid is put on a decoration, the popup only over a plot, a kid that performs on its page. **The next phase has begun** (D-130, D-131): `ROADMAP.md` is the plan. Step 1, WISHES, is merged (#171, #172). Step 2, FRIENDSHIP, is merged (#173). Step 3, OWN-GARDEN, is merged (#174). Step 4, SURPRISES, is merged: the weather (#175), the visitors (#176) and the six kids of the weather (#177), with the 98 keepsakes beside it (#178). **Step 5, the trial of the trails, is merged** (#179, TRAILS-TRIAL, D-137; Astra's design is in `../potato-kid-chatgpt/.review/mockups-5/trails/`). The owner plays it next and says whether it is fun: **nothing more of trails before that.** Astra's design of step 4 is in `../potato-kid-chatgpt/.review/mockups-4/surprises/`; the drawings are on `chatgpt/surprises`.

**2. The owner has played the trial** (build `potato-kid-2026-12-27-b.apk`, `main` at 82490e1e): it is fun, and their notes are D-138 (word for word in `.review/kit/owner-notes-2026-12-27.md`). PLAY-NOTES-2 (the lost taps, the page turn) is merged (#181). TRAIL-AGAIN and TRAIL-FINDS are merged (#182): every stop done again gives something small, eight stops have a find of their own, walking counts toward hearts, a kid may wish to walk. The owner has the build with all of it, `potato-kid-2026-12-27-c.apk` (`main` at 3769340c). The textures stand at 62.1 of 72 MiB with the trail open, since decorations are loaded only while they stand in the garden (`ROADMAP.md`, step 6.1). **The owner approved the next two trails as drawn** (D-139; the pictures and Astra's notes are in `art/review/trails-2/`). The engine holds several trails now (`src/trail/trails.ts`; in `src/content/trail.json` each is an entry of `trails`), and **both are in the game**: Lily Steps (#186) and Toast Hill (#187), each with five opponents, six more walkers, nine finds and a Special found only there (Lily Pad Kid, Toast Kid; 106 kids now), and the Notebook's pages for several trails. Toast Hill's cloth and its hot squares are drawn in code (`src/render/cloth.ts`). The owner's build with all of it is `potato-kid-2026-12-27-d.apk` (`main` at f4029c10). **Next: their notes on the two trails.** Step 6 of `ROADMAP.md` is otherwise done but for the tricks of more kids. The owner will check on their phone whether the trick buttons feel instant (from build `-c` on). Still open: the S26 Ultra's smoothness. **It is not the approval of the MVP**: gate 4 stays open.

**The owner has played build `-d`** (2026-12-29): fun, with two notes (D-140; word for word in `.review/kit/owner-notes-2026-12-29.md`). STUCK-KIDS, kids left drawn after fusing unseen, is fixed (#189). BLACKSMITH is redrawn (#190): behind an anvil, a hammer in its hand (`art/review/redraws/blacksmith.png`). **The owner has the build with both,** `potato-kid-2026-12-29-a.apk` (`main` at 343879bb). **Next: their notes on it.** They have not yet said how the trick buttons feel, how hard the two new trails are, or how smoothly Toast Hill runs.

The review captures (`review.spec`, `motion.spec`) show the kids on plain paper now (CAPTURE-GROUND): on Applebrook, bushes had covered some of the frames.

For a blind reading of sketches, a subagent of Claude's is not blind: it is started with the project's notes. A Codex task without `--write`, in an empty folder that holds only the grey sheet, is.

`.review/soak.spec.ts` (not tracked; `npx playwright test -c .review/soak.config.ts` after `npm run build`) plays at random for 40 seconds, four times side by side, and looks for drawings left without a kid.

**3. Remarks, not started:**

- The widest big kids lean less at work than Astra drew, so that they never touch the kid beside them (`leanWithin`, Codex's review of #168).
- Field notes: a hard edge where a scrolled page is cut, sideways phones, the page height that jumps from Notebook to Capacity.

`.review/` folders are not tracked: they are on this computer only, keep them.

## Where it stands (2026-12-26)

**In this order** (Codex reviews one at a time, in `../potato-kid-review-83`):

1. **The owner's look at the build** (above). With 48 kids on a computer slowed four times a frame takes 7.5 ms at the opening view and 9.8 ms zoomed out. The approved pictures and their sources are in `../potato-kid-sketches/.review/mockups-1/` and `.review/mockups-2/` (not tracked: keep them).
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
- **CI's runners are slow and have four cores.** A test must not hope to catch a pose that lasts one clip frame (hold it with `debugPose`), nor assume that all of a costume's files load at once: Pixi loads one per core. To reproduce here, set `hardwareConcurrency` to 4 in an init script. With several pages drawn in software at once the game runs at about five frames a second, and a Playwright click takes several of them: a button that is lit only for a moment is found and pressed in one `page.evaluate` or `waitForFunction` (`trails.spec.ts`). The slowest runner drew one frame a second, and a frame moves the game by a quarter of a second at most: start a test just before what it waits for (`nearEnd` there), rather than wait longer.
- **Recurring faults in Codex's drawings:** black clots where the body's outline runs beside an opening's edge; a curve on the belly that reads as a second mouth; patches held by nothing; parts that read as extra legs; steps where two parts join. The full list of lessons is in the kit's prompt.
- **The template rule (D-113) goes into every prompt to Astra,** word for word. That includes the owner's addition of 2026-12-25: a kid may sit inside or behind an object. Claude had read the first wording too strictly and replaced 21 kids the owner liked (D-120, D-121). Claude's earlier advice, "the kid is the thing", was wrong for ordinary kids.
- **When a hand prop misses the arm in a wave, move the whole prop first** (its pivot in `kid_rig_v2.json`), before stretching or shrinking a part of it. Tea's handle grew into a saucepan's before that was tried; a small grid of pivots and scales run through `npm run art:kids -- --types tea` found the place in a minute.
- **Leave a sketch that reads alone.** In batches 7 and 8 the corrections asked for between sketch and build made four good designs worse (Lighthouse's beam, Tea's cup, Wind-up Key, Puppet Theatre), and each went back to its sketch. Ask only for real faults, and show the sketch beside the built kid in every review.
- **A piped test run hides its exit code.** Read the pass count (14 of 99 captures once failed behind an exit code of 0).
- A costume must fit the lifetime box in every pose, so its large shape goes on the head or behind the body; hand props are small. More in `ART.md`, "Limits that shape a costume".
- With the motion margin, kid boxes are about 5 % wider: stand test crowds on the clear patch of the map (`TESTING.md`).

## Housekeeping

- Worktrees beside the repo: `potato-kid-claude`, `potato-kid-chatgpt` (Codex, `--write` tasks), `potato-kid-review-82`, `-83`, `-84` (reviews; no `node_modules`), `potato-kid-docs2` (documentation), `potato-kid-work2` (merged, free). The others are from earlier rounds and can be removed.
- Builds for the owner are kept in `potato-kid-builds`, beside the worktrees; the newest is `potato-kid-2026-12-29-a.apk`. It is CI's `potato-kid-debug-apk` from `main`, a release build: compare it with `npm run build:release`, not with `npm run build`. Stop a preview server in a worktree before `npm ci` there, or it fails half way. The signing key's folder is `potato-kid-signing`, in the same place (D-110).
- `.review/` is untracked scratch output from the captures.
- Branch protection on `main`: required check `ci`, branch must be up to date, admins included.
