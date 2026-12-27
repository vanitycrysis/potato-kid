# The UI: a map

Every screen and widget, the file that implements it, and where its detailed specification is. The UI is a DOM overlay over the Pixi map (D-022), designed by Codex and implemented by Claude.

## How it looks: Field notes (D-126)

Every menu is a bound field book, or a loose note on the garden. The owner approved the pictures in MOCKUPS-1. The sections of GUI_MVP.md below still say what each screen does and says; where they describe its look, this wins.

| Part | Where |
|---|---|
| Astra's drawing code for the approved screens | `art/field-notes/` (`framea.py` and `palettea.py` first) |
| Its drawings as game files | `python -X utf8 art/field-notes/compile.py` writes `art/src/ui/*.svg`; `npm run art:export` takes them to `assets/ui/` |
| Colours | `art/data/ui_v2.json`, on screen as `--ui-<name>` (`applyTokens` in `hud.ts`) |
| Look | `book.css`, after `hud.css` and `sheets.css`, which hold the layout |
| Motion | `motion.ts`: Astra's curves, played by the browser itself, so at 120 Hz too. The fence (`fence.ts`), a new kid (`newKidShow.ts`), night over the garden for a Rare (`src/render/night.ts`) |
| The Dex's pages | `page-turn.js` is Astra's: it prints a page and curls it round the rings in WebGL. `bookTurn.ts` joins it to the game: the real page changes at once and has the tap and the focus; a copy of the old one, or of the one that comes back, turns over it for 350 ms and is gone. Pictures are embedded ahead (`keepPictures`), so a tap costs about 15 ms on a computer. No turn under reduced motion, in a tight or page layout, or without WebGL 2: the page changes at once |

A book page is the ordinary sheet; `look: 'panel'` makes it a loose note as tall as its words (Welcome back, Dex milestone). `look: 'note'` is a visitor's: at the foot of the screen, with the garden undimmed and the guest in full view over it.

Astra drew for a phone 412 px wide. `book.css` has narrower layouts at 400 px (360 and 390 px phones) and at 350 px (320 px); the new-kid notes shrink as a whole, with buttons that stay 44 px. `tests/e2e/narrow-phones.spec.ts` opens the main pages at 320, 360 and 390 px and fails on a word split over two lines or hanging over the edge: add a new page to its list.

The detailed specification is `docs/archive/GUI_MVP.md` (259 KB). It was written in rounds, so later sections amend earlier ones. Code comments cite it as "GUI_MVP §n". Use this page to find the section that is current.

## Which sections of GUI_MVP.md are current

| Section | Topic | State |
|---|---|---|
| §1, §2 | Visual tokens; viewport, layers, the modal sheet | Current |
| §3 | HUD and navigation | **Superseded** by §19 and then §23 (number display rules in §3 still hold) |
| §4, §5, §6 | Garden and Capacity sheets; Bias; Compendium | Current |
| §7 | Potato-Dex, portraits | Current, with §16.4 (segments) |
| §8 | Offline summary | Current, with §26 (no cap line) and §27.5 (arrivals before the summary) |
| §9, §10, §11 | Feedback cards; save banners and read-only; Settings | Current |
| §13 | Send home | **Superseded** by planting (§15). Its hold-and-release gesture is planting's |
| §14 | Gate-4 interaction contract | Current where §§15 to 27 do not amend it |
| §15 | Planting | Current, **amended** by §20 to §21 (taking kids out, cancelling) and §27.6 (a ripe plot waits for a tap) |
| §16 | Rare kids, sparkle, profiles, Dex | Current (§16.4: Dex segments), with §27.7 (the sparkle moves) |
| §17 | Foods and feeding | §17.1 and §17.2 (buying food) **superseded** by §22 (farming and the pantry); happiness rules current |
| §18 | Kid card, personality, naming | Current |
| §19 | Layout: more world | Current for layout rules; the HUD's look is §23 |
| §20 | Zoom and the map | Current (the map is now half the area, D-076) |
| §21 | Taking kids out, cancelling | Current |
| §22 | Food fields and pantry | Current |
| §23 | Icon HUD and tray | Current |
| §24 | First-run tutorial | **Superseded** by §27.1 to §27.3 (introduction and lessons) |
| §25 | Held hover, partner mark, recipe window | Current |
| §26 | Special and Rare badges, offline copy | Current |
| §27 | Lessons, new-kid popup, ripe plots, sparkle, nicknames | Current |

## Screens and files

| What the player sees | File (`src/ui/`) | Spec |
|---|---|---|
| The frame, the HUD (Materials, Potatokens, kids and capacity), the tray, wiring of everything below | `hud.ts`, `hud.css` | §19, §23 |
| How each icon names itself (tap a stat for its name) | `nameBubble.ts` | §23.2 |
| The modal sheet shell: one sheet at a time, focus, Back, scrim | `sheet.ts` | §2 |
| A visitor: its name on the map, the note, its words (D-134) | `visitorNote.ts`, `visitorWords.ts` | `docs/GAME.md`, "Visitors" |
| A kid of the weather: who waits on the step, when it comes out (D-135) | `stepWaiting.ts`, `weatherWords.ts` | `docs/GAME.md`, "The kids of the weather" |
| Garden sheet: who is on the map, the next arrival, Spawn now, the plots | `arrivals.ts`, `gardenPlots.ts` | §4, §15, §19.2, §21 |
| Planting: the popup while a kid is held over a plot or a field, and only then (D-129); one kid into a plot by tapping; success notes | `homeOverlay.ts`, `plotRoute.ts`, `plantingNotes.ts` | §15, §21 |
| Notebook: Wishes and clues, Decorations, Trails, Capacity, Spawn bias, Compendium, Map view, Settings | `notebook.ts`, `buildings.ts` | §4 to §6, §23.3 |
| Food fields, their kids and the pantry | `fields.ts` | §22 |
| Potato-Dex: Kids (Ordinary, Specials, Rares), Recipes, Compendium tab; a kid's detail and its live copies | `dex.ts`, `dexHome.ts`, `kidsOnMap.ts` | §7, §16.4, §15.6 |
| Kid card: the kid performing its animations, a tap for the next (D-129); personality, feeding from the pantry, naming | `kidCard.ts`, `actingPortrait.ts` | §17, §18, §22.6 |
| The recipe window while a kid is held over a partner | `recipePreview.ts` | §25 |
| Feedback cards (a new recipe, Potatokens, refusals) | `feedback.ts` | §9 |
| Wishes: the bubble over a kid on the map | `wishBubbles.ts` | D-130 |
| Wishes and clues, a page of the Notebook; a wish on its kid's page; the note when one comes true | `wishesPage.ts`, `wishCards.ts`, `kidCard.ts`, `hud.ts` (`wishNote`), `wishes.css` | D-130; words in `art/data/wishes_v1.json` |
| Friendship: the hearts on a kid's page, in the Dex and over the garden; a story's page; the golden frame | `friendship.ts`, `storyPage.ts`, `kidCard.ts`, `dex.ts`, `hud.ts` (`heartNote`), `wishBubbles.ts` (`heart`), `friendship.css` | D-130; words in `art/data/friendship_v1.json` |
| Decorations, a page of the Notebook: All, Put away, Shop, Keepsakes; and the note at the bottom while decorating | `decorationsPage.ts`, `catalogue.ts` (what it lists, its order and words), `decoratingNote.ts`, `decorations.css`; the hand on the map is `src/render/decorating.ts` | D-130 |
| Trails, pages of the Notebook: the lane, Choose four, Team moves, the bag; and what stands over the lane while it is watched | `trailPages.ts`, `trailWatch.ts`, `trailWords.ts` (what it says when), `trail.css`; the lane itself is `src/render/trailView.ts` | D-137; words in `art/data/trail_v1.json` |
| Nicknames under kids on the map | `nameplates.ts` | §27.7 |
| New-kid popup: a photo for an ordinary kid, a sunburst for a Special, nightfall for a Rare | `newKidPopup.ts`, `newKidShow.ts`, `animatedPortrait.ts` | §27.4, §27.5 |
| Dex milestone: the kids it took, and what it paid | `milestone.ts` | §9, its look D-126 |
| The first-run introduction, lessons and their replay | `tutorial.ts`, `lessons.ts`, `lessonNotes.ts`, `lessonsSheet.ts` | §27.1 to §27.3 |
| Offline summary | `offline.ts` | §8 |
| Settings (audio on or off, music and sound volumes, nicknames on the map, replaying the lessons) | `settings.ts` | §11 |
| Kid portraits in the DOM | `portrait.ts` | §7 "Portrait contract" |
| Number and time display | `format.ts` | §3 "Number display" |

On the map itself (Pixi, `src/render/`): plots (`plotsView.ts`), fields (`fieldsView.ts`), decorations (`decorationsView.ts`), the robins (`birdsView.ts`), the rare sparkle and the Happy sun (`rareView.ts`), the planting and field targets (`dropTargets.ts`, one target's rules in `homeTarget.ts`), kids (`rigView.ts`).

## Rules that hold everywhere

- One modal sheet at a time; the world's input pauses under it.
- Hit targets are at least 44 CSS px. Labels are 18 px, dense text at least 16.
- Nothing shown to the player hints at an unfound recipe: an undiscovered kid or recipe is a seed packet with no tier or name (D-033). The one exception is a clue the player earned with a wish (D-130): it shows only kids they have met, never the result.
- A heart that fills is said once too: on the kid's page if that is open, on the note of the wish that filled it, or else in a short note of its own, which opens the kind in the Dex; a heart rises over the kid where there is room.
- A wish come true is said once: on the kid's page if that is open, else in a note over the garden, which stays at least 8 s and then until the player goes on.
- "Special" and "Rare" are shown by name, never as a tier number (D-082).
- Reduced motion is honoured: clips show their still frame, effects and marks are off.
- Save trouble shows a persistent banner; a save from a newer version makes the game read-only (D-029, §10).
