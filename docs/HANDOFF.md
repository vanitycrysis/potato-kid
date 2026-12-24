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
| #137 ART-AUDIT | Batch 6 | open on 2026-12-24 |
| #138 PREVIEW | Captures wait until every kid is drawn | open on 2026-12-24 |

New tools: `npm run art:kids` checks in every clip frame, on every body, that held props stay on the arm and joined parts stay joined. The motion captures show every frame with its event effects.

## What to do next

1. **ART-AUDIT redraws**: finish batch 6, then 7 to 10, batch by batch (`ART_AUDIT.md`, section 3). Codex draws in `../potato-kid-chatgpt` on `chatgpt/redraw-<n>`; Claude captures every drawing and frame, reviews, and opens the pull request. Keep a before and after sheet for the owner.
2. **Gate 4.** Give the owner a build from the latest `main` run (`potato-kid-debug-apk`, `potato-kid-web`) for the S26 Ultra. Ask them to look at: the waddle and idle; a fusion; pick up and put down; habits (zoom in to see marks); whether marks at the opening zoom make the map busy (D-100, `marksMinZoom`); whether outlines shimmer when zoomed out (D-103).
3. **Ask the owner** O-005 (the ad network for D-102) and O-006 (the Dex icon's ticks).
4. **Engineering whenever Codex is busy or limited** (D-111; `WORKFLOW.md`, "Long runs"; `TASKS.md`): LINE-BOIL, SPLIT-GAME, SPLIT-SCENE, FRAME-ALLOC, DEBUG-HOOKS, DEX-MILESTONES.

## Things worth knowing

- **Codex's usage limit.** One evening of two reviews, the audit and 42 habit fixes used it up (2026-12-22, reset about four hours later). Its edits stay in the worktree when it is cut off: commit them, run the checks, and give it the rest later. Ask for work item by item, so that an interruption leaves nothing half done.
- **Look at what a mark becomes at game size.** Correctly placed marks still read wrong: icing as droppings, steam as a stray hair, black crumbs as flies. No check finds that; opening the frames does.
- **A piped test run hides its exit code.** Read the pass count (14 of 99 captures once failed behind an exit code of 0).
- A costume must fit the lifetime box in every pose, so its large shape goes on the head or behind the body; hand props are small. More in `ART.md`, "Limits that shape a costume".
- With the motion margin, kid boxes are about 5 % wider: stand test crowds on the clear patch of the map (`TESTING.md`).

## Housekeeping

- Worktrees beside the repo: `potato-kid-claude`, `potato-kid-chatgpt` (Codex, `--write` tasks), `potato-kid-review-82`, `-83`, `-84` (reviews; no `node_modules`), `potato-kid-docs2` (documentation), `potato-kid-work2` (merged, free). The others are from earlier rounds and can be removed.
- `.review/` is untracked scratch output from the captures.
- Branch protection on `main`: required check `ci`, branch must be up to date, admins included.
