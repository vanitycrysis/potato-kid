# The game as built

What Potato Kid is today, system by system, with the numbers that ship. This is the current state. The owner's original concept is `docs/archive/design-doc.md`; why each thing is the way it is, is in `docs/DECISIONS.md` (the D-numbers below).

All numbers live in `src/content/balance.json` unless a file is named.

## The loop

Potato kids wander a garden map. The player picks one up and drops it on another. If the two are a recipe, both are consumed and a new, higher-tier kid is born, and its entry is added to the Potato-Dex. The aim is to fill the Dex (D-003). There are no timers to wait out on buildings and nothing to buy with real money (D-019).

The pace is slow on purpose (D-052): the Garden makes one kid every 20 minutes, so a visit is a few fusions, some tending, and a look around.

## Kids

- **105 kids, 62 recipes** (`src/content/kids.json`, `recipes.json`): 74 ordinary kids in tiers 1 to 5, six of them kids of the weather (below), 20 **Special** kids, one of them found only on a trail (the place of Accordion is open: D-123) and 11 **Rare** kids (D-066, D-072, D-082, D-104). The long-term target is about 500 (D-046).
- **Six tier 1 kids** come from the Garden: Potato, Fire, Water, Snow, Wind, Stone, weighted 30/16/16/16/12/10.
- **Recipes are hidden** until found. A recipe's result is always a higher tier than both parents. Nothing in the game hints at an unfound recipe (D-033).
- **Specials and Rares** come only from planting. No recipe uses or makes them. They are "wild": the kid is the object (a music box, a blimp) with the face on it (D-072, D-073).
- **Looks:** each kid is born with one of four bodies, four faces and three sizes (0.9, 1, 1.1). This is cosmetic and saved (D-037).
- **Personality:** every type has a description, likes, hates, hobbies, a favourite food and a hated food (D-058, `art/data/personality_v1.json`).
- **Kids never overlap** (D-039, D-043). Each has a box; the sim keeps boxes apart. A held kid floats over the others (D-083).

## The map

- One scrolling garden, 3072 × 5376 world units, about 2.8 phone screens each way (D-076). Drag to pan, pinch to zoom from 0.5× to 2× of the fitted view (D-071).
- It is **Applebrook** (D-125): apple trees, flower beds, paths and a brook with a bridge. On it: the cottage (the Garden, where kids are born: they come out of its door, and it grows with its level), up to four planting tubs, up to four food fields, the player's decorations (a new garden has seven kids can use: two benches, a bird bath, a picnic blanket, a pond, a log and a swing; D-090), and scenery kids walk around. A tree, or whatever else stands in front of a kid, fades while the kid is behind it.
- The world carries on while the app is closed: on return kids are somewhere else (D-053).

## What the player does

| Action | How | Rules |
|---|---|---|
| Fuse | Drag a kid onto another | Releasing over a kid tries the pair, touching or not (D-051). While held over a partner, the partner is marked and a window shows the recipe if it is known (D-083) |
| Plant | Drag a kid onto a plot, or tap a plot and pick | 3 to 5 kids make one sprout in 30 minutes. The sprout is a tier 1 kid, or a Special (10 to 20 %) or a Rare (5 to 10 %), better with more and happier kids (D-061). A ripe plot glows and waits for a tap (D-088). Kids can be taken back out; a growing plot can be cancelled (D-074) |
| Farm | Drag a kid onto a field, or tap the field and pick | A field grows one chosen food. Each kid on it makes a bite an hour, two of its favourite. Up to four kids a field. Food goes to the pantry (D-069) |
| Feed | Tap a kid, feed it from the pantry | Happy for 20 minutes at ×1.5 income, or 60 minutes at ×2 on its favourite. A hated food is refused (D-056, D-079) |
| Name | Tap a kid | 50 Materials; the name shows under the kid (a setting hides names, D-091) and ends when the kid fuses or is planted (D-057) |
| Decorate | Notebook, Decorations: buy, place, move, put away | See "A garden of the player's own" |
| Sit a kid down | Drop a kid on a decoration with a seat | It sits or splashes for a while and is a little happy (×1.25 for 10 minutes). Wandering kids use them on their own too (D-090) |

## Wishes and clues

- After the first recipe is found, a kid now and then has a **wish** (D-130): its favourite food, a seat on a decoration, a seat beside a certain other kid, or a name. Only what the player can do with what they have. Up to three at once, a new one every hour, also while away. The numbers are in `balance.wishes`.
- The player sees it in a bubble over the kid (a tap opens the kid), on the kid's page, and in the Notebook under Wishes and clues, which keeps every clue.
- A wish never runs out. If its kid leaves the map, another of its type takes it over, else a new wish comes at once.
- Granting one gives a **clue** to an unfound recipe whose parents the player has both met: first a riddle and one parent, then three kids of which one is the other parent. Up to three riddles are open before a clue goes further with one. With no clue left it gives 1 Potatoken. Rules: `src/sim/wishes.ts`.

## Friendship

- Each **kind** of kid has five hearts (D-130). They belong to the kind, not to one kid, so fusing, planting or farming never costs any, and a heart is never lost.
- Points come from its favourite food (3), another food (1), a seat on a decoration (1), a name (2) and a granted wish (5). Food, seats and names each count again for a kind after an hour, here or away; a wish always counts.
- The hearts take 5, 15, 35, 70 and 120 points in all: about a week of care for one kind. The numbers are in `balance.friendship`, the rules in `src/sim/friendship.ts`.
- Each heart gives something: a line only a friend is told, a doodle the kid drew, a short story, a keepsake for the garden, and a golden frame round its picture in the Dex. The next gift is named, never shown. A keepsake is a decoration of the player's (below); until Codex has drawn it, the page only names it.
- They show on a kid's page and on its kind's page in the Dex, and small on the Dex's tiles. The words are in `art/data/friendship_v1.json`; none of them may hint at a recipe.

## A garden of the player's own

- **Decorations** are the player's to buy, place, move and put away (D-130), the seven a new garden starts with too. Twelve are for sale, from a daisy pot for 6 Materials to a rose pavilion for 2592; the same one can be bought again. A kind's **keepsake** comes with its fourth heart and is never sold.
- Up to 40 stand in the garden at once. What is put away is kept, and costs nothing to place again. Nothing is ever sold back or lost.
- **By hand:** a piece picked in the book, or tapped on the map while decorating, is dragged by the finger. Its outline on the ground is whole where it may stand and dashed where it may not, and the note at the bottom says why not. A purchase is paid when it is let go on free ground, not before. The last change can be taken back.
- **Where it may stand:** clear of the plots and fields (bought or not), the brook, the cottage's way out, the scenery and the other pieces, with room for a kid to walk round and up to every seat. Kids on the new ground step aside; one that sat on the piece hops off.
- Kids use what has a seat, wish for it, and earn hearts by it, wherever it stands. The numbers are in `balance.decorations`, the rules in `src/sim/decor.ts`.

## Economy

- **Materials** come from kids standing on the map: `0.005 × 2^(tier − 1)` a second each, more when happy (D-020). They pay for buildings, plots, fields, decorations, names and Compendium respawns.
- **Potatokens** start at 3. One for each new recipe, and 2 to 20 at Dex milestones (5, 10, 16, 25, 36, 44, 52, 64, 75, 87, 98 and all 105 kids; a save already past a new one is paid it on loading). They buy an instant Garden spawn (1) or a Compendium respawn. There is no repeatable source yet: the owner plans a rewarded ad for 10 (D-102, not built).
- **Buildings** (Materials, no timers):

| Building | Does | Levels | Price |
|---|---|---|---|
| Garden | Each level multiplies the spawn interval by 0.903 | 1 to 10 | 20 × 2.9^level |
| Capacity | 12 kids on the map, +4 a level | 1 to 10 | 25 × 2.9^level |
| Bias | Weights the Garden toward one chosen tier 1 kid | 0 to 8 | 100 × 2.2^level |
| Compendium | Bring back any discovered ordinary kid: 800 × 2^(tier − 1) Materials, or Potatokens | 0 to 1 | 1000 |

- **Plots:** the first is free; the others cost 1000, 5000 and 25 000. **Fields:** 300, 3000, 15 000 and 60 000.

## The weather

- The garden has a sky of its own (D-133): **clear** for about half of the time, a **breeze**, **rain**, **mist**, and now and then a **rainbow** after the rain or a night of **falling stars**. A sky lasts some hours, and passes into the next while the player watches.
- It is seen on the ground, in the wind and in the windows, which light up when it is dark. Kids keep their own colours. In the rain and under the bow a kid finds a puddle now and then and jumps in it.
- Every sky but the clear one helps what grows a little: 4 to 10 % faster in the plots, the fields or both. None ever slows anything, and every fortnight holds the same hours of each, so staying away costs nothing.
- "Welcome back" says what the sky is doing, in one line. A Rare that is met brings its own night, whatever the weather. Under reduced motion the weather is there and stands still.

## The kids of the weather

- Six ordinary kids come out only in their own weather (D-135): **Watermelon Kid** when it is clear, **Dandelion** in a breeze, **Raincoat** in the rain, **Flashlight** in the mist, **Paintbox** under a rainbow, **Quilt** on a night of falling stars. No recipe makes them, and the Garden's timer, the plots and the Spawn bias never bring them.
- They begin with the first recipe. Each spell of a kid's weather may bring it, and the third one does for certain; a rainbow and a night of stars bring theirs the first time. A kind the player knows comes again now and then, where there is room.
- **None can be missed.** They come while the player is away, too. With the garden full, a kind that comes for the first time waits in the cottage's door for as long as it takes, and walks out when a place opens. A tap on it opens the Garden, where Arrivals says who waits; "Welcome back" says it too.
- Once met, it stays whatever the weather, its page in the Dex says when it comes out, and the Compendium can call it back like any other.

## Visitors

- Now and then somebody calls at the flower arch (D-134): **Pip** the hedgehog, **Dell** the beaver, **Moss** the frog, **Dot** the rabbit or **Folio** the snail. One at a time: the first some hours after the first recipe, the next one and a half to three days after the last has gone. Only somebody the player can help comes, and everybody has a turn before anybody comes again.
- A tap opens a loose note: hello, then what it asks. Pip gives a berry pincushion for some apple, Dell a log engine for some Materials, Moss a pond chime for a kid on a bench, Dot a jam lantern for a kid fed with apple. Folio reads a granted wish and leaves a clue; the wish is not used up.
- **An offer never runs out.** Later leaves it as it was, Pass sends the guest on and costs nothing, and it can bring the same again. After its business it stays ten minutes and walks off.
- Its gift is put away in Decorations, "From Pip", and can stand in the garden. "Welcome back" says who waits and finds them; so does Map view.

## The trails (D-137, D-139)

- **Trails** is a page of the Notebook once the player knows four kinds that can walk: Potato, Fire, Water, Snow, Wind, Stone, Chef, Firefighter, Snowman, Kite, Rubber Duck and Jelly, Watermelon, Sail, Dandelion, Whistle, Steam and Yo-Yo, and Quilt, Tea, Sprout, Builder, Picnic and Pocket Watch. It shows every trail. **Bramble Lane** is open from the start, **Lily Steps** once Bramble Lane has been walked to its end, and **Toast Hill** after that. Each has a page of its own with its twelve stops, what lies there and its bag. Friends are chosen by kind; every kid stays in the garden.
- **Four friends** walk from stop to stop and take on whoever is there: Cobb jumps on everybody, Tuck hides in its shell, the three Pipkins bounce, Pollen pours for its friends, Pepper throws at one friend, Big Crumble jumps twice. They do it by themselves, also while the game is closed.
- **On Lily Steps** they ride lily pads. Skim skips onto the friend in front, Dart throws a drop at the one at the back, Drip pours for its friends, Pleat jumps on everybody, and Admiral, a banana split, throws a scoop and splashes all four. Every eleven seconds a **bubble** closes round the nearest opponent for six: it takes the hits meant for it, up to 68. Aim past it, or send it to the back.
- **One team walks at a time.** Four can be picked for another trail; they set off when the stop the others are at is done, won or lost, and until then it can be taken back. Each trail keeps its next stop, its tries and its bag.
- **On Toast Hill** they cross a picnic cloth. Crumb throws a slice at the friend at the back, Curl bounces into the one in front, Maple pours for its friends, Buzz swoops over everybody, and Stack, three pancakes, bumps the one in front and lands on all four. Every six seconds **two squares grow hot**: two seconds later they puff, and whoever stands there loses 26. The first and third friend take turns with the second and fourth. No trick stops the squares, but a shield covers.
- **Lily Pad Kid** and **Toast Kid**, both Specials, wait at the ends of Lily Steps and Toast Hill. Each is found once, the first time a team gets there. No seed and no recipe brings them, no plot takes them, and with a full garden they wait in the bag.
- **Watching:** each friend's trick charges. A lit one works as the finger comes down, and a press up to 0.7 s too early counts; left alone the friends use it themselves, 3 s later. A warning says what is coming and how long there is, and what helps if a friend has it: the game plays the next moments out with that trick and says it only if it does help.
- **Team moves:** two friends whose recipe has been found move together once at each stop, after both have used a trick.
- **Hearts** make a friend stronger. When all four nap they wake up and try again; after two tries they start over from the first stop.
- **The bag** keeps what they find until it is taken home: food, Materials, a clue, lucky seeds, and decorations that are found nowhere else: ten of Bramble Lane's twelve stops have one of their own and nine each of Lily Steps' and Toast Hill's, the others a clue, a lucky seed and the kid at the end. One the player has not got lies at its stop until they come by, also for a save that passed there before it did.
- **A stop done again always gives one small thing** (D-138): a Material; every twelfth stop a bite instead, each food in turn; every 144th (about an hour) a kid of tier 1 the player knows, each fourth time of tier 2. The kid waits in the bag, three at most, and comes out of the cottage when the bag is taken home. With a full garden it stays in the bag. The page shows how near the next bite, kid and lucky seed are.
- **Walking makes friends:** every 144 stops each of the four kinds gets a friendship point. A kid whose kind can walk may wish to; the wish comes true when its kind is among the four as a stop is done. If that was while the player was away, the friendship counts from that stop on, and the thanks and the clue come as they are back.
- The numbers are in `src/content/trail.json`. `node scripts/trail.mjs` plays every team (a spread of 500, if there are more) through every stop of every trail.

## Away from the game

Time away is credited in full, however long (D-080): Materials, Garden spawns up to capacity, plots ripening, fields growing, happiness wearing off, kids wandering. Nothing fuses while away (D-018). A "Welcome back" summary shows after 60 seconds or more (D-049).

## Screens

A DOM overlay over the Pixi map (D-022), in the notebook look with Patrick Hand:

- **HUD:** Materials, Potatokens, kids on the map out of capacity. Icons, not buttons (D-077).
- **Tray:** Garden (find it, spawn now), the Potato-Dex, the Notebook (Trails, Capacity, Spawn bias, Compendium, Map view, Settings).
- **Sheets:** each building, the plots, the fields and pantry, the Dex, a kid's card (personality, feeding, naming), the offline summary, Settings.
- **Lessons:** a short first-run introduction, then one short lesson when each mechanic first matters (D-086). Settings replays them.
- **New-kid popup:** a kid the player has never seen arrives with a large popup, its wave and one of ten lines (D-087).

## How kids move (motion v1, D-105)

Kids waddle, breathe, look about, sit, sleep with z's, and greet a kid resting nearby with a fast arm wiggle. Picked up, they dangle; put down, they squash with a puff of dust. In a fusion the two parents hop together into a puff and the child stretches up out of it. Every kid has a habit of its own that it does now and then (D-099). Marks such as z's and dust show only when zoomed in enough (D-100). Their outlines gently redraw themselves seven times a second (line boil, D-112). Reduced motion keeps kids and outlines still. See `docs/ART.md`.

## Where the project stands

Gates 1 to 3 are approved. Gate 4 (the MVP) has been back to the owner four times; all four rounds of feedback are built. See `docs/HANDOFF.md` for what is open.
