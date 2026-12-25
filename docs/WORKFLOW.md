# How we work

The working arrangement, the review loop and the commands. The roles and the owner's gates are set in `docs/PROJECT_BRIEF.md`; this is the practice.

## Who does what

- **The owner** talks only to Claude, decides at the gates, and settles anything Claude and Codex cannot.
- **Claude** owns engineering, on Opus 5.6 (D-106), and reviews Codex's art and audio.
- **Codex** fills the ChatGPT role (D-027), always on `gpt-6.3-astra` at high reasoning effort (D-106). It reviews every Claude pull request and owns the art, animation drawing, design and audio (D-107).
- **Full access, no permission questions:** Claude acts and reports. It stops only at an owner gate or a real design choice.

## The loop for a change

1. `git pull` on `main`. Branch as `claude/<name>`.
2. Do the work. Run `npm run typecheck`, `npm run lint`, `npm test`, and the end-to-end suite (`npm run e2e`). For art or motion: `npm run art:export`, `npm run art:kids`, `npm run motion:check`.
3. **Mutation-check every new test:** break the code it guards and confirm the test fails. A test that passes without its fix tests nothing.
4. Commit, push, open a pull request.
5. **Codex reviews it** (below). Post the review on the pull request verbatim, labelled as Codex's, and answer each finding. Fix, push, review again, until a round is clean. Expect several rounds on a large change: most find real things.
6. **Merge only on a clean Codex round and a green `ci` check:** `gh pr merge <n> --merge --subject "Merge PR #<n>: <NAME>, <summary> (reviewed by Codex)"`. `main` is protected: `ci` is required and the branch must contain the current `main`, so rebase and push again if `main` moved (`git push --force-with-lease`, allowed on `claude/` branches only, D-093).
7. **Before merging,** the same pull request must bring `docs/TASKS.md` and `docs/HANDOFF.md` up to date (D-111): what this change finishes, and what comes next. Do it in the last push, so CI runs once.

Disagreements with Codex go on the pull request. If one round does not settle one, bring both positions to the owner.

## Long runs

How the work keeps going for hours without the owner, and without one conversation holding everything (D-111).

**Who does what in a run**

| Role | Does | Does not |
|---|---|---|
| Main session (coordinator) | Picks the next task, starts Codex jobs, reads short reports, decides, commits, merges, keeps the notes current | Open whole capture sets, paste long logs or full Codex output into the conversation |
| `art-reviewer` subagent (`.claude/agents/`) | One review round: captures, opens every sheet, writes `findings.md`, returns a short verdict | Edit art, commit, or review the same batch twice |
| Other subagents, when useful | Noisy or separate work: a long test investigation, an engineering task in its own worktree | Small jobs the coordinator can do in a few steps |

**One art batch**

1. **Roughs first.** Codex sketches two or three static ideas per kid as costume pieces only, and `npm run art:sketches` puts them on the game's real body and face (D-113): numbered in grey for the blind reading, named in colour. Someone who has not seen the names writes down what each one looks like, and only then opens the colour sheet. Build what was named at once; sketch the rest again. (Codex asked for this on 2026-12-24. The first sheet, for batch 7, caught Glassblower as a banjo and Wind as a teacup before anything was animated.) Three or four hard kids make a batch.
2. Write Codex's prompt to a file, with the template rule (D-113) quoted in it and the order to pass it, with `art/review/plain-kid.png`, to any subagent that draws (D-114), and start the job in the background, with its output sent to a file under `.review/`.
3. When it ends, read the end of the output, commit Codex's files, and start an `art-reviewer` in a review worktree (`npm ci` there first if it has no `node_modules`). Two capture runs at once need a port each (`PK_PREVIEW_PORT=4184`); the default is 4174.
4. Give `findings.md` to Codex for the next round. **Build from the sketch's own SVG files, unchanged**, and only find their place on each body: Sky Fair's wheel lost its look when it was redrawn to meet extra remarks, and got it back when the sketch's files were used as they were. Start a new `art-reviewer` on the result. Repeat until every kid is accepted. After three rounds on the same kid, accept it or put it to the owner under "With the owner", and go on.
5. Make the before and after sheet, look at that one sheet yourself, update the notes, open or update the pull request, and merge when CI is green.

**While Codex works, or is out of usage:** do the next engineering task that is `todo` and not blocked, in a worktree that neither Codex nor a reviewer is using (`npm ci` there first if it has no `node_modules`). Its Codex review waits in line for the next free slot. When Codex reports a usage limit: commit what it left as work in progress, write the reset time in `docs/HANDOFF.md`, set a wake-up for just after it, and continue with engineering. Tell the owner, but do not wait for an answer.

**If the conversation is lost or restarted,** nothing should be missing: `docs/HANDOFF.md`, `docs/TASKS.md`, the open pull requests and `.review/` are enough to continue. If they are not, the notes are too old: fix that first. Between large pieces of work (all the redraws done, a gate passed) a fresh session is the cheaper way to go on.

## Running Codex

The Codex plugin's companion script does both jobs. Run it with `run_in_background`; a review takes 5 to 15 minutes.

```
COMPANION="C:/Users/Adria/.claude/plugins/cache/openai-codex/codex/1.0.6/scripts/codex-companion.mjs"
```

**A code review** of a branch, in a review worktree (`../potato-kid-review-82`, `-83`, `-84`):

```
cd ../potato-kid-review-82 && git fetch origin && git checkout --detach origin/<branch>
node "$COMPANION" review --wait --model gpt-6.3-astra --cwd "C:/Users/Adria/potato-kid-review-82" --base origin/main --scope branch
```

**A task** (an art review, or work for Codex to do): write the prompt to a file, then

```
node "$COMPANION" task --model gpt-6.3-astra --effort high --cwd "<worktree>" --prompt-file <file>
```

- Add `--write` when Codex is to change files. It then works in `C:\Users\Adria\potato-kid-chatgpt` on a `chatgpt/` branch. Its sandbox has no git and no network: Claude commits its files unchanged with `git -c user.name=ChatGPT -c user.email=noreply@openai.com commit` and pushes.
- Without `--write` it is read-only: use that for art reviews, in a review worktree checked out at the branch.
- Include the task's `docs/TASKS.md` entry in the prompt, and for a second round say what changed since the first.
- Codex cannot see pull request replies. If a finding is settled by an explanation, put the explanation where the next review will read it (a code comment, the docs).
- "At capacity" errors: retry with the same model. A usage-limit error: tell the owner at once.
- The review worktrees have no `node_modules`, so Codex reads and reasons; it cannot run the tests there.

If a session ends abruptly, unposted Codex results are in `~/.claude/plugins/data/codex-openai-codex/state/<worktree>/jobs/*.json`.

## Reviewing art

See `docs/ART.md`, "Review". In short: Codex checks its own work and `npm run art:kids` must pass, then a fresh `art-reviewer` subagent reviews every drawing and frame for Claude ("Long runs", above). The owner does not approve designs any more (D-119); the before and after sheets are there to look at.

## Builds for the owner

Every test build carries the same signature (D-110), so it installs over the last one and keeps the save. If CI says the signing secret is missing, set `ANDROID_TEST_KEYSTORE` (the `.p12` in base64) and `ANDROID_TEST_KEYSTORE_PASSWORD` again from the owner's `potato-kid-signing` folder. Never make a new key: the owner would have to uninstall.

Builds are CI artifacts (D-060): on the `main` run, `potato-kid-web` (the web build) and `potato-kid-debug-apk`. At a gate, give the owner a short summary: what was done, what was decided, what is open, and what is needed from them.

## The balance simulator

`npm run balance [seeds]` plays the real sim with a scripted bot: the first hour, a casual player (10 minutes every 3 hours for 14 days) and a daily player (30 minutes a day for 14 days). Three seeds take about 7 minutes; run it in the background.

- `PK_BALANCE='{"planting":{...}}'` merges over `balance.json` one level deep, to try numbers side by side.
- Never edit `src/` or run mutation tests while it runs: its worker processes load `src/` as they start.

## Worktrees and housekeeping

- `potato-kid-claude`: Claude's checkout (end-to-end tests on port 4173).
- `potato-kid-chatgpt`: Codex's checkout for `--write` tasks.
- `potato-kid-review-82`, `-83`, `-84`: detached checkouts for reviews.
- Other `potato-kid-*` folders beside the repo are old worktrees and gate captures; they can be removed.
- `gh` sometimes returns HTTP 503 or a GraphQL error: retry after a few seconds.

## Shell pitfalls on this machine (Windows, Git Bash)

- Long heredocs with apostrophes or backslashes get mangled. Write multi-line scripts and patches with the Write tool to the session scratchpad and run the file.
- Open files in Python with `newline=''`, or LF becomes CRLF.
- Do not chain `git commit` after a test run through a pipe: a piped `grep` succeeds even when the tests fail. Read the result, then commit.
- A failing `tsc` makes `npm run build` fail and leaves a stale `dist/`: read the build output before trusting an end-to-end run.
