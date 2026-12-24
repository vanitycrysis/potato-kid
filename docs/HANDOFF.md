# Handoff (2026-12-24)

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
| #137 ART-AUDIT | Batch 6: eight kids, art accepted | open, see below |
| #138 PREVIEW | Captures wait until every kid is drawn | open, see below |
| #139 LONG-RUNS | How long sessions work (D-111), and this page | open, see below |

New tools: `npm run art:kids` checks in every clip frame, on every body, that held props stay on the arm and joined parts stay joined. The motion captures show every frame with its event effects.

## Where it stopped (2026-12-24, 15:25)

The owner stopped the session to start a fresh one. **No Codex job and no background task is running.** Codex's short limit ended at 15:24. Every worktree is clean and every branch is pushed.

**First, in this order** (Codex reviews one at a time, in `../potato-kid-review-83`):

1. **#139 LONG-RUNS** (`claude/long-runs`): Codex code review, CI, merge. The owner asked for exactly this.
2. **#137 batch 6** (`claude/redraw-6`): the art is accepted. Two test commits of Claude's need Codex's code review: review the branch against `db6ac2b`, the last commit before them. Both tests failed only on CI's slow, four-core runner; the pull request explains them. Then rebase on `main`, update its row in `TASKS.md` and this page, wait for CI, merge, and fetch the build for the owner.
3. **#138 PREVIEW** (`claude/preview-wait`): Codex review, bring the notes up to date, merge.
4. **Batch 7, first half:** Lighthouse, Stone, Mushroom, Tea, plus two touch-ups from batch 6 (Lifeguard's outline by the foot on bean; Teapot's spout, which reads as an arm). The branch `chatgpt/redraw-7` is ready in `../potato-kid-chatgpt` and nothing is drawn. Start Codex with the finished prompt `.review/kit/batch-7a-prompt.md`.
5. **Batch 7, second half:** Sail, Baker, Glassblower, Wind. From the blind test of the roughs (`.review/kit/sheet.png`, `colour.png`, `key.md`, `claude-blind-readings.md`):
   - **Sail:** number 19, the kid as one sail over a hull. Named at once, and different from Steamboat.
   - **Baker:** number 17, the loaf on its peel, but without the toque, which says Chef. A flat cap or a tied cloth.
   - **Glassblower:** number 04 was closest (a bubble over a flame); 09 and 15 read as a banjo and a spoon. The pipe must stay clear of the smirk.
   - **Wind:** none was good enough (05 a propeller, 11 a ninja, 20 a teacup). New roughs first.

## What to do next

1. **ART-AUDIT**, batches 8 to 10 after that (`ART_AUDIT.md`, section 3): 30 kids are left, batch 7 included. Work as in `WORKFLOW.md`, "One art batch". `../potato-kid-review-84` has its `node_modules` and is ready for the `art-reviewer`.
2. **Engineering whenever Codex is busy or limited** (D-111). DEX-MILESTONES is next: nothing is started. Then LINE-BOIL, which the owner likes, and FRAME-ALLOC, DEBUG-HOOKS, SPLIT-GAME, SPLIT-SCENE.
3. **Gate 4** and the open questions are in `TASKS.md`, "With the owner".

## The kit

`potato-kid-claude/.review/kit/` is not tracked and exists on this machine only: batch 7's prompt, an example of a fix-round prompt and of findings, the roughs, and `before-after-sheets.py <batch> <kids,comma> <capture folders under .review, newest first>`, which writes the owner's sheet and the habit strips into `art/review/`. The "before" captures of all 99 kids are in `.review/audit/`. Commit Codex's files with `git -c user.name=ChatGPT -c user.email=noreply@openai.com`.

## Things worth knowing

- **Codex's usage limit.** One evening of two reviews, the audit and 42 habit fixes used it up (2026-12-22, reset about four hours later). Its edits stay in the worktree when it is cut off: commit them, run the checks, and give it the rest later. Ask for work item by item, so that an interruption leaves nothing half done.
- **Look at what a mark becomes at game size.** Correctly placed marks still read wrong: icing as droppings, steam as a stray hair, black crumbs as flies. No check finds that; opening the frames does.
- **CI's runners are slow and have four cores.** A test must not hope to catch a pose that lasts one clip frame (hold it with `debugPose`), nor assume that all of a costume's files load at once: Pixi loads one per core. To reproduce here, set `hardwareConcurrency` to 4 in an init script.
- **Recurring faults in Codex's drawings:** black clots where the body's outline runs beside an opening's edge; a curve on the belly that reads as a second mouth; patches held by nothing; parts that read as extra legs; steps where two parts join. The full list of lessons is in the kit's prompt.
- **What works for rare kids:** the kid is the thing (the mill, the statue) or stands in it (the jar, the hamper), instead of wearing a small model of it.
- **A piped test run hides its exit code.** Read the pass count (14 of 99 captures once failed behind an exit code of 0).
- A costume must fit the lifetime box in every pose, so its large shape goes on the head or behind the body; hand props are small. More in `ART.md`, "Limits that shape a costume".
- With the motion margin, kid boxes are about 5 % wider: stand test crowds on the clear patch of the map (`TESTING.md`).

## Housekeeping

- Worktrees beside the repo: `potato-kid-claude`, `potato-kid-chatgpt` (Codex, `--write` tasks), `potato-kid-review-82`, `-83`, `-84` (reviews; no `node_modules`), `potato-kid-docs2` (documentation), `potato-kid-work2` (merged, free). The others are from earlier rounds and can be removed.
- Builds for the owner are kept in `potato-kid-builds`, beside the worktrees; the newest is `potato-kid-2026-12-24-b.apk` (39 kids). The signing key's folder is `potato-kid-signing`, in the same place (D-110).
- `.review/` is untracked scratch output from the captures.
- Branch protection on `main`: required check `ci`, branch must be up to date, admins included.
