# Task board

What is open, who owns it, and what "done" means. Status: `todo` · `doing` · `review` · `blocked` · `later`. Pull request review is not owner approval.

The board up to the fourth gate-4 round, with every pull request number, is `archive/TASKS_2026-10.md`.

## With the owner

| ID | Task | Status | Done when |
|---|---|---|---|
| GATE-4 | Approve the MVP. Four rounds of feedback are built (D-050 to D-095). The build of 2026-12-25 carries everything since: all redraws, motion v1, the line boil | **with the owner** | Explicit approval before polish |
| O-005 | Rewarded ad (D-102): which ad network, and a daily limit? | **open question** | The owner answers |
| O-006 | The Dex icon's potato has two ticks on top. Remove them, as the stem was (D-097)? | **open question** | The owner answers |
| O-007 | Three favourite and three least favourite kids, one sentence each on why (Codex's own request, 2026-12-24). All are on one sheet, `art/review/all-kids.png` | **asked** | The owner answers; it guides the kids still to draw |
| O-008 | The phone: is the save in the old app worth keeping? Moving to the fixed key takes one uninstall. And is `potato-kid-signing` backed up? | **asked** | The owner answers |

## Open work

| ID | Owner | Task | Status | Done when |
|---|---|---|---|---|
| ART-AUDIT | Codex (art) / Claude (review) | D-109: redraw what `ART_AUDIT.md` lists, in its batches of up to eight, worst first. It takes in COSTUME-READ, COSTUME-SPLIT and LEGACY-ART below, so no kid is redrawn twice | **done**: all ten batches, 77 kids (#131, #132, #134 to #137, #150 to #152, and batch 9's own pull request; Teapot's spout corrected in #143).  | Every listed kid redrawn or corrected; each batch passes `npm run art:kids` and Claude's review; the owner sees before and after |
| LINE-BOIL | Claude | D-108, built as D-112 (#141): one displacement filter over the kids, still under reduced motion | **with the owner**: a look on the device | The owner likes it on the device, and the frame rate holds there (on a PC: no difference) |
| SLEEP-Z | Codex (animation) / Claude (engine, review) | The sleeping "z" marks were drawn over tall and wide headgear. They rise from behind the kid now, clear of its costume, and the scene draws them under any kid standing close behind (`src/render/marksDepth.ts`) | **done** | No "z" crosses a hat, a prop or any kid's face, and none shows as half a letter; art review and Codex's code review pass |
| TEMPLATE-REDRAW | Codex (art) / Claude (review) | D-120: 21 ordinary kids redrawn under the first wording of the template rule (#155, #157, #158) | **undone by the owner** (D-121): the 21 are back as they were at 8779965, in the pull request RESTORE-21. Kept: Snowman's snowy hat and Sculpture Park's light blue bird | The 21 match 8779965 but for those two details; they are on the `approved` list |
| RICH-KIDS | Codex (art) / Claude (engine, review) | D-122, D-123: the owner chose 12 designs of 27 (`art/review/sketches/rich-kids.png`). Built as sketched, each with a new habit and fitting text; Paper Town folds itself up along its creases, topples over and pops back up (`art/review/motion/habit-paper_town-paper_town-round.png`) | **done** | Each passes `npm run art:kids` and the art review in every frame, and is on the `approved` list; the owner has a new build |
| TEXTURE-ROOM | Claude | Room for wild kids' extra body frames (D-123). They have a store of their own of 3 MiB: loaded when a kid of the type appears or starts its habit, and the ones wanted longest ago make room, never one that is showing (Codex's review of #162: farming kids keep their art loaded too, so the earlier count was short) | **done** | Worst case 31.46 of 32 MiB, with a full map of 48 kids, 16 in the fields, all different, and the pose store full; a kid without its frames stands (`src/render/budget.test.ts`, `art.test.ts`) |
| ACCORDION-OUT | Claude | D-123: Accordion Kid leaves the game; saves swap it for another special (schema 15). With it, WILD-FRAMES: more body frames for wild kids | **done** | It is in no Dex, plot or milestone; a save with one everywhere it can be loads, and keeps names; Codex's code review |
| APPLEBROOK | Claude (engine) / Codex (art) | D-125: the garden map from the owner's chosen mockup, built from repeatable pieces. In the game: the map, fields with their own crop for each of the 12 foods, plots, seven decorations (the swing is new), the cottage whose door kids come out of. Until the owner has seen MOCKUPS-2 it has no birds, and Empty and Filling show plain soil with small leaves for the added kids | **done** (#165); **with the owner**: a look on the S26 Ultra | Looks like the mockup beside it; old saves load with every kid, plot, field and decoration in a sensible place; whatever is drawn over a kid's eyes or mouth fades, and nothing else; the texture budget holds; smooth on the S26 Ultra |
| MOCKUPS-2 | Codex (art) / Claude (review) / owner (choice) | D-125, D-126 (second round after the first review): birds, plots without holes, motion that bends, and the page turn as a 60 fps video. Sources in `.review/mockups-2/` of `../potato-kid-sketches` (map) and `../potato-kid-chatgpt` (page turn); for the owner in `potato-kid-claude/.review/mockups-2/` | **approved by the owner** (D-128) with four changes, which Astra is making | A fresh reviewer has checked the four changes against the owner's notes |
| MAP-LIFE | Claude (engine) / Codex (art) | D-128: Astra's robins, the bending motion and plots A (little sprouts) in the game's map | **next**, when the robins are redrawn | Beside the approved videos it looks the same; a robin never covers a kid's face; the frame time and the texture budget hold; still under reduced motion |
| PAGE-TURN | Claude (engine) / Codex (art) | D-126, D-128: `src/ui/page-turn.js` turns the Dex's pages, live, round the rings and behind the cover | **done**, but for a look on the S26 Ultra | As the approved video; a tap never waits (`page-turn.spec.ts`); off under reduced motion; smooth on the S26 Ultra |
| FIELD-NOTES | Claude (engine) / Codex (art) | D-126: all menus in the look of UI A, animations live | **done** (#166); the page turn is PAGE-TURN | Every screen beside its mockup; every function of today reachable; at least 44 px targets; reduced motion |
| NEW-SPECIAL | Codex (art) / owner (idea) | D-123: a kid for Accordion's place, the twentieth special. Raise the last Dex milestone to the new full roster with it | later (the owner will say) | It is in the game |
| COSTUME-READ | Codex (art) / Claude (review) | D-101: redraw tier 4 and 5 costumes around one large shape so rarer kids read at game size. Today most are a small cap and a hand prop | **done** with ART-AUDIT | Each redrawn costume passes `npm run art:kids` and Claude's art review; a side-by-side sheet at 55 px for the owner |
| COSTUME-SPLIT | Codex (art) / Claude (review) | Split four one-piece costumes so their wheels can spin: Sky Fair's wheel, Windmill's sails, Pinwheel, Sculpture Park's spiral (`docs/ART.md`, "Habits"). Then give them spinning habits | **done**: Sky Fair's wheel, Steamboat's paddle wheel, Windmill's sails and the Pinwheel turn; Sculpture Park has a dove that turns, instead of a spiral | Each is two components; habits updated; checks and review pass |
| LEGACY-ART | Codex (art) / Claude (review) | `npm run art:kids -- --all` reports about fifty problems in costumes drawn before D-098 (props off the waving arm on the squat body, faces crowded on the wide face, a pixel or two outside the box) | **done**: the report is empty for all 99 kids, and all are listed | The report is empty, and those kids move into `art/kid_checks.json` |
| REWARDED-AD | Claude | D-102: watch an ad for 10 Potatokens | **blocked** on O-005 | An ad SDK in the Android build, the reward in the sim and save, a limit if the owner wants one |
| SHIMMER | Claude | D-103: outline shimmer when zoomed out | **waiting** on a device look | `docs/RENDERING.md`: check on the S26 Ultra; if it shows, mipmaps on kid textures within the 32 MiB budget |
| SPLIT-GAME | Claude | D-101: planting, farming and feeding moved out of `src/sim/game.ts` (1,850 lines, now 1,440) into `planting.ts`, `farming.ts` and `feeding.ts` | **done** | No behaviour change: old and new rules played side by side with the same random commands (12 runs of 6,000 steps, saves and time away included) gave the same events and the same state |
| SPLIT-SCENE | Claude | D-101: map input moved out of `src/render/scene.ts` (1,870 lines, now 1,500): fit, zoom, pan and pinch into `mapCamera.ts`, the Garden's and the fields' drop targets into `dropTargets.ts` | **done** | No behaviour change: the whole browser suite passes; both modules have unit tests that need no browser |
| BUSY-TESTS | Claude | Two unit tests failed now and then while other jobs ran: one timed its work with a stopwatch, one needs over a second of the five it was given | **done** | The first counts the spots tried (15,283; 45,750 with the old fault), the second has 30 s |
| EYE-EDGE | Claude | Two reviews found a glance that pushed an eye into the body's outline. `npm run art:kids` measures it now in every clip, on every body and face; all twelve cases were the wide face on the bean body, which the rig's `lookMin` holds back | **done** | No clip brings an eye or the smirk within 2 px of the outline; Codex's code review |
| FRAME-ALLOC | Claude | D-101: `MapScene.frame` built a map, a set and an object per kid every frame. It reuses them now, as do each kid's clip pick, effects and defaults | **done** | With 44 kids a frame allocates 27 KB, before 193 KB; most of what is left is the name labels and PixiJS. On a PC without a frame limit: 1595 fps, before 863 |
| DEBUG-HOOKS | Claude | The `?debug=1` hooks shipped in the release bundle. They are in `src/testHooks.ts` now, and `npm run build:release` leaves them and the test parameters out; the APK and Pages use it | **done** | A release build that still carries the hooks fails; the end-to-end suite runs against `npm run build`, which has them |
| MOTION-SIZE | Claude | The baked motion file adds about 630 KB to the bundle before compression | later | Only if the APK size or load time shows it |
| TROPHY-MAP | Both | D-064: a second map to display special kids, bought at an absurd price | later (after gate 4) | — |
| EXPEDITIONS | — | D-065: sending kids out to gather | parked (owner idea) | — |

## Notes for the owner's polish pass (not tasks yet)

- Seashell Kid reads closer to a teapot at game size.
- The picnic blanket's bottom-edge marks read a little like legs.
- The farm and map paths are quite rectilinear.
- The kid card's line for a decoration's happiness ("From a decoration: no planting bonus.") is Claude's wording.
