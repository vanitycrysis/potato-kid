# The next phase: reasons to come back

The owner asked for this plan and for the work to start on 2026-12-26 (D-130, D-131). The garden stays the heart of the game. Everything here either gives a player something to do in it, or something to bring home to it.

**What each part is for:** wishes bring a player back today, friendship over weeks, the garden of their own over months, and trails are the side activity that feeds all three.

## The steps

Each step is its own set of pull requests and ends with a build for the owner. Numbers are starting values, to be tuned with the simulator and by playing.

| | Step | Done when |
|---|---|---|
| 1 | **Wishes and clues** | There is nearly always a wish to grant, and a clue leads a player to a recipe without giving it away |
| 2 | **Friendship** | Every kind of kid has hearts that fill, survive a fusion, and unlock something at each heart |
| 3 | **A garden of your own** | The player buys decorations, places and moves them, and kids use them |
| 4 | **Surprises** | Something is different on most days: rain, a visitor, a kid of the weather |
| 5 | **Trails, the trial** | One trail, 12 kids, five enemies. **The owner plays it and says whether it is fun.** Nothing more of it is built before that |
| 6 | **Trails, in full** | Every kid has an ability, several trails, and rewards found nowhere else |

A garden of your own moved ahead of surprises: trails and visitors need decorations to give.

Beside these, whenever Claude has room: smoothness on the S26 Ultra (the hitch about 13 seconds after the start, the outlines), and the pacing of the first two weeks.

### 1. Wishes and clues

- **A wish** is a small request from one kid on the map, shown by a bubble over it, on its page and in Field notes. Up to three are open; a new one comes about every hour, also while the player is away. They start after the first fusion.
- **What a kid wishes for** fits who it is, and is always possible with what the player has: its favourite food (once there is a field or a bite of it), a seat on one of the decorations, a seat beside a certain other kid, or a name.
- **Nothing is lost by not granting one.** No timer, no sad kid. If the kid leaves the map, another of its kind takes the wish over; without one it goes, and a new one comes.
- **The reward is a clue** to a recipe the player has not found, whose parents they have both met. The first clue shows one parent and a riddle. The second shows three kids, one of which is the other parent. The player still makes the discovery. With no clue left to give, it is a Potatoken.
- A clue about the wishing kid's own recipes comes first.

### 2. Friendship

- Hearts belong to the **kind** of kid, not to one kid, so fusing or planting never costs any.
- They fill from wishes, favourite food, seats and names. Five hearts for each kind.
- Hearts unlock, in order: a line about it, a doodle it drew for the player (Astra's idea, in place of a second habit: 98 small drawings, no new poses), a short story, a keepsake for the garden, a golden frame in the Dex.
- Hearts are also what makes a kind stronger on trails.

### 3. A garden of your own

- The player buys decorations with Materials, places them where there is room, and moves them. The seven there now can be moved too. **Built** (OWN-GARDEN), with twelve in the shop; how it works is in `GAME.md`.
- Each kind's keepsake, from its fourth heart, follows in batches (KEEPSAKES).
- Some are only found: from friendship, visitors and trails.
- The trophy map (D-064) belongs here, later.

### 4. Surprises

- **Weather** that changes the light and what kids do: built (D-133), how it works is in `GAME.md`. **A visitor** at the flower arch with a small trade, a favour or a letter: built (D-134). **A kind of kid** that comes only in some weather: six of them, built (D-135). Each is a pull request of its own.
- Never a streak, never a loss for staying away (D-080).

### 5 and 6. Trails

An idle battler (owner, D-131), as a side activity.

The trial, Bramble Lane, is built (D-137; `GAME.md`, "The trail"). The owner played it: it is fun, and there is to be more of it, with a reason to walk it again (D-138).

- **A team of four** walks a trail and fights by itself, also while the app is closed. What it finds piles up until the player collects it. Enemies are bugs and foods in the same doodle style.
- **Watching is worth it:** each kid's ability charges, and the player taps to use it at the right moment, or leaves it to the kids.
- **Every kid has an ability of its own**, built from shared parts (hit, shield, heal, slow, stun, boost) with its own twist, name and animation. Specials and Rares have ones that bend the rules.
- **Recipes are team moves:** two kids whose recipe the player has found can attack together.
- **Friendship is the level.** Abilities and team moves count for more than tier, so a Fire Kid stays useful. A simulator plays thousands of battles to check it: no team of four may win everywhere.
- **No kid is lost or hurt.** A beaten one flops over, naps and comes home.
- **Worth it:** trails give what the garden can't. Decorations and keepsakes from each place, seeds that better a plot's chance of a Special or Rare, clues, friends who come to visit, and later kids found only there. Each trail shows what waits at its end. Materials are few, so that trails never become the way to earn: a stop done again gives one, some 130 an hour, where twelve plain kids earn 216.

**Step 6, in this order.** Each is a pull request of its own, and the game can be played after each.

1. **Room for the art: done.** A decoration's picture is loaded only while it stands in the garden. The textures stood at 62.1 of 72 MiB then, and more decorations and keepsakes cost nothing unless they are larger than those that may stand now. With Toast Hill, whose sheet is the largest, it is 70.2: a fourth trail has to bring its sheet under 8 MiB.
2. **Two more trails on paper.** Astra designs the second and third place: the look, who waits there, one twist of its own for each (so that another team is wanted there), the finds, and the pages of the Notebook when there are several trails. The owner sees the pictures before anything is built. **Done, and approved** (D-139, `art/review/trails-2/`): Lily Steps, a millpond where a bubble protects the nearest opponent, and Toast Hill, a picnic cloth whose squares heat up two at a time.
3. **The engine for several trails: done.** One team walks at a time; a switch waits until the stop they are at is done. A trail opens when the one before it is walked to its end; each keeps its own place, tries, finds and bag. A place can do something of its own by the fight's clock: a bubble, or hot squares.
4. **Tricks for more kids**, in waves of about twelve, with the trail each wave is good at. The simulator checks every wave: no team wins everywhere, and no kid is of no use anywhere. **The first twelve are in** (Watermelon, Sail, Dandelion, Whistle, Steam and Yo-Yo with Lily Steps; Quilt, Tea, Sprout, Builder, Picnic and Pocket Watch with Toast Hill). Seven tricks of the first twelve are stronger than they were, since those kids were rarely worth taking; Bramble Lane is a little easier for it.
5. **The second trail, then the third.** A trial run of the design's first numbers (four hundred teams, two hearts, taps at the right moment) found both easier than Bramble Lane: 92 and 82 of a hundred teams get to the end, there 57. So Lily Steps' opponents have about 1.25 times the design's energy and hit up to 1.45 times as hard, which keeps a fight under half a minute: 61 of a hundred teams reach its end, and 65 now reach that of Bramble Lane. Nobody does by looking on. Toast Hill's have 0.95 to 1.38 times the design's energy, and hit a little harder, hot squares too (26 instead of 22). With all twenty-four friends to choose from, 73, 54 and 61 of a hundred teams reach the three ends. **Both are in the game.**
6. **Kids found only on a trail**, one or two for each, as the last find of its end. **Done for both new trails:** Lily Pad Kid and Toast Kid. There is one of each, so no plot takes them.

## After that

A closed test with players who have never seen the game (icon, start screen, version numbers, moving a save to a new phone, a problem report, a privacy page). A personal Google Play account made after 13 November 2023 must first have at least 12 testers for 14 days in a row ([Google's rule](https://support.google.com/googleplay/android-developer/answer/14151465), read on 2026-12-26). Then the rewarded ad (D-102), and more kids in waves: 98 are enough for now, not in general (D-130).

Not planned: daily streaks, and starting over for a bonus ("prestige").
