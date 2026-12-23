# Art audit of all 99 kids (2026-12-22)

Codex's audit for ART-AUDIT (D-109), on `gpt-6.3-astra`, as delivered. It judges the costumes as they were at `3678235`; the redraws follow its batches, and `TASKS.md` says which are done. Claude's additions:

- The counts and the order check out: 99 rows as in `kids.json`, and 78 kids in the queue, each once.
- `npm run art:kids -- --all`, which Codex's sandbox could not run then, reports 54 problems. Every kid it names is already in the queue.
- One fault the audit missed: on the squat Water Kid the body's outline shows outside the hood as a second line. Fix it with Water, in batch 3.
- Umbrella's fault was in its habit and was fixed in #128. It needs no redraw.
- The motion findings below were written before #128's fixes.

## 1. PRETZEL — REDRAW, first priority

**The owner's criticism is justified. I drew this costume, and its construction is wrong.** At large size it resembles a broken infinity sign crossed by a breadstick. At game size it resembles a percentage sign or a pair of scissors.

### `art/src/kids/kid_pretzel_front_pretzel.svg`

There are four SVG paths, representing just two independent strokes.

| Stroke | Existing construction | Problem |
|---|---|---|
| 1 | Black outline, width 18. Begins at `M121 65`, curves through the left loop to `80 42`, then to `121 37`. | The lower end of the left loop terminates near the middle of the drawing. There is no continuous lower sweep connecting the two lobes. |
| 1, continued | `L142 66` | A straight descending diagonal replaces the curved transition through a pretzel knot. |
| 1, continued | `C157 83 178 71 171 59` | The right lobe is much smaller and substantially lower than the left. It looks like a separate little loop. |
| 1, continued | `C162 46 148 55 139 65` | The stroke doubles back into the preceding diagonal. Its endpoint practically collides with it, producing a pinched junction with no intelligible weave. |
| 2 | Honey-coloured stroke, width 10, repeating the entire first path. | Preserves the broken construction. The resulting four-pixel outline is also relatively thin for the main identifying shape. |
| 3 | Black outline, width 18, `M107 65 L150 31`. | **This is the most conspicuous offending line.** A completely separate straight stick crosses the left loop and central diagonal, then stops in open space above the right loop. Its lower end is painted over the left loop. |
| 4 | Honey-coloured stroke, width 10, repeating stroke 3. | Makes the disconnected stick look deliberately raised above everything else. There is no corresponding return into the dough. |

The overlay creates an apparent crossing, but following the dough with a finger cannot produce a pretzel. There is no convincing lower bow, central twist or pair of tucked ends.

### `art/src/kids/kid_pretzel_front_ribbon.svg`

The little cream bow at `M113 196` is unrelated to the hat's construction. Its asymmetric angular halves look like a tiny fish or broken bow tie in grey. It adds another knot-like shape to an already confusing character.

The rig attaches the pretzel to `head_top` and the ribbon to `torso`. The principal defect is in the drawing itself. Changing either attachment would leave it intact.

### My redraw

A **single broad, soft pretzel** worn across the crown.

- Two generous rounded upper lobes of comparable weight.
- A continuous curved lower belly.
- Two dough ends crossing once in the centre and visibly tucking into the lower curve.
- An intentional foreground bridge at the crossing, with the underlying contour interrupted correctly.
- Three clearly separated openings that survive the 55 px grey test.
- Honey fill and a substantial rounded ink outline.
- No ribbon, dangling ends, salt specks or additional costume pieces.

I would start with a silhouette approximately 145–155 source pixels wide, fitting its lower portion over the crown while preserving face clearance. The first acceptance test is whether somebody can identify the pretzel in grey without seeing its name.

---

## 2. Complete roster audit

I inspected the owner's 22 sketches, all ten overview sheets, all 198 individual colour and grey captures, and the active costume and wild-body drawings at large size. I also examined the SVG geometry and the attachment data.

The owner's Cook sketch is particularly useful here. A simple hat and a pan communicate the entire character. Several of my older designs instead rely on two or three unrelated miniature symbols. That is the main reason for the high redraw count.

### Reading the table

- **KEEP** — the existing design communicates its identity and has no material defect I found.
- **FIX** — retain the design and correct a component, attachment or movement.
- **REDRAW** — replace the visual construction or identifying silhouette.
- **S** means Special, numerical tier 5. **R** means Rare, numerical tier 6, following D-082.
- Component filenames are abbreviated relative to the row ID. For example, `front_pan` on Chef means `art/src/kids/kid_chef_front_pan.svg`, and `back_hose` on Firefighter means `art/src/kids/kid_firefighter_back_hose.svg`. The corresponding PNG has the same basename under `assets/sprites/kids/`.
- Wild filenames are given without their common `kid_body_wild` prefix and `_stand.svg` suffix. For example, `wild/marblerun` means `art/src/kids/wild/kid_body_wildmarblerun_stand.svg`.
- Grip and clearance findings include independent measurements described in section 4. They are provisional where the official checker could make a borderline distinction.

The rows follow `src/content/kids.json` exactly.

| ID | Tier | Verdict | What it reads as | Problem and component | Proposed design or correction |
|---|---:|---|---|---|---|
| plain | 1 | KEEP | Potato Kid | Shared bodies are clean, with no leftover head stem. | — |
| fire | 1 | KEEP | Fire | `back_flame` and `front_crest` make a recognizable group of flame tips in grey. | — |
| water | 1 | FIX | Water-drop hood | `front_hood` curves too closely around the wide face during glances. | Widen the inner opening locally and retain the pointed drop silhouette. |
| snow | 1 | KEEP | Winter clothing | `front_beanie` and `front_scarf` closely match the owner's Snow sketches. | — |
| wind | 1 | REDRAW | Bent sock or wrapped sweet | `front_windsock` is a closed segmented tube lying horizontally on the head. No clear direction or source of wind. | A long scarf swept sideways into one unmistakable curling gust. |
| stone | 1 | REDRAW | Flat hat or thin book | `front_pebble` is an extremely shallow bevelled slab. Its long interior stripe reinforces the book reading. | A broad irregular boulder with two substantial facets and a low uneven crown. |
| chef | 2 | FIX | Chef | `front_pan` barely contacts the resting arm and loses convincing contact during its habit. The hat works. | Thicken and reposition the pan grip, keeping the owner's simple toque-and-pan idea. |
| firefighter | 2 | FIX | Firefighter | `front_nozzle` approaches the wide right eye in seated and wave poses. The compressed nozzle and `back_hose` also form a dark knot. | Lower the nozzle tip and simplify its connection to the hose. |
| snowman | 2 | KEEP | Snowman | `back_snowball` is actually the top hat. The contrasting lower snowball and buttons communicate the character. | — |
| steam | 2 | FIX | Two steam wisps | `front_vapour` sinks two thick, outlined squiggles into the head. In grey they approach the appearance of antennae or double stems. | Lift and soften the two wisps into asymmetrical rising curls, clearly separate from the scalp. |
| sprout | 2 | FIX | Seedling | `front_leaves` includes a dark central stalk running down the head to `(126,75)`. It recreates the unwanted head tick. | Bring the leaves together directly at the crown and remove the projecting stalk below them. |
| sail | 2 | REDRAW | Pennant flag | `back_sail` is a little horizontal flag. `front_rope` looks like a belt with a stray hooked tail. | One large, billowing triangular sail on a short mast behind the body, with a clear boom. |
| blizzard | 2 | REDRAW | Starburst and belt | `front_snowflake` is a compact spiky sun in grey. `front_muffler` is a short horizontal strip. | A broad windblown scarf carrying a large, open six-armed snowflake. |
| builder | 2 | FIX | Worker carrying a book | `front_brick` is an upright slab with one division, resembling a book or a chocolate bar. The belt supports the intended reading. | Replace the slab with two staggered masonry bricks sharing a clear grip. |
| forge | 2 | FIX | Anvil or flat iron | `front_anvil` has an extremely shallow waist and base. `front_apron` contributes a tiny diamond at the feet. | Deepen the anvil's waist and feet, enlarge the apron and remove its little diamond. |
| kite | 2 | FIX | Kite | `back_kite` ends at a bow behind the head. `front_spool` has no connecting string and weak contact during the squat wave and habit. | Keep the diamond, connect its bridle to the spool with one coherent line, and strengthen the spool grip. |
| hero | 3 | REDRAW | Medal winner | Most of `back_cape` is hidden, leaving two unexplained triangles at the feet. `front_medal` crowds the crooked face on squat seated poses. | A broad, asymmetric superhero cape flying out from one shoulder, secured with a simple clasp. |
| sundae | 3 | KEEP | Cherry-topped dessert | `back_bowl`, `front_rim` and `front_cherry` form a coherent dessert silhouette. | — |
| gardener | 3 | FIX | Gardener | `front_apron` comes close to the crooked smirk when seated. `front_trowel` loses the arm during the digging habit. | Lower the apron top and pivot the trowel around a thicker hand grip. |
| raincloud | 3 | KEEP | Rain cloud | `back_cloud` and `front_drop` are a small but legible weather symbol. The falling drops are explicable. | — |
| glassblower | 3 | REDRAW | Goggles and a spoon | `front_pipe` ends in a solid oval that reads as a spoon or lollipop. `front_goggles` alone cannot establish the profession. | A long blowpipe ending in a large, visibly hollow glass bubble with one curved reflection. |
| baker | 3 | REDRAW | Someone carrying a sliver of bread | `front_paddle` and the tiny `front_apron` form a narrow broken stripe across the lower body. The loaf disappears. | A broad scored loaf resting on a clearly gripped baker's peel. |
| tea | 3 | REDRAW | Small mug and paper scrap | `front_tag` sits on the head independently of `front_cup`. The torso-attached cup can miss the arm. | A generous teacup with one tea-bag string running over its rim to a large hanging tag. |
| cocoa | 3 | FIX | Mug | `front_marshmallow` looks like a tiny top hat. The torso-mounted `front_mug` loses the squat waving arm. | Seat a rounded marshmallow in the mug rim and make the handle meet the moving arm. |
| flower | 3 | KEEP | Flower | `front_blossom` and paired leaves in `front_collar` read cleanly without colour. | — |
| cactus | 3 | KEEP | Potted cactus | The branching `front_pads` and broad `front_pot` make a coherent plant. | — |
| mushroom | 3 | REDRAW | Beret and apron | `front_cap` is a small crescent. `front_bib` is a disconnected trapezoid. Little mushroom identity survives. | One wide overhanging mushroom cap with a curved underside and two large spots. |
| potter | 3 | FIX | Potter with jug | `front_jug` loses sufficient contact on the round and bean high waves. `front_apron` is little more than a dash. | Enlarge the jug's neck and handle at the grip and give the apron a useful silhouette. |
| crystal | 3 | FIX | Jagged crown | `front_cluster` has a single zigzag perimeter and light stripes. It resembles a crown when grey. | Give the tallest shard a distinct faceted point and separate the two smaller crystal bases. |
| blacksmith | 3 | FIX | Blacksmith | `front_hammer` misses the squat arm in both wave poses. Its head also needs a tall-face clearance check. | Add a substantial wrapped grip, adjust the handle angle and retain the large hammer. |
| lighthouse | 3 | REDRAW | Traffic cone with a camera | `front_beacon` has a tiny sideways triangle and `front_bib` repeats the tower stripes separately on the stomach. | A continuous tapered striped tower costume ending in a strong lantern room and one broad beam. |
| captain | 3 | REDRAW | Small cap and cog | `front_wheel` is too small to distinguish from a gear and approaches the bean wide eye on the high wave. `front_cap` lacks a naval profile. | A broad peaked captain's cap with a clearly recognizable ship's wheel below the face. |
| whistle | 3 | REDRAW | Two exhaust pipes and a button | `front_pipes` depicts two chimneys. `front_valve` is a divided circle. Neither resembles a whistle. | A large pea whistle with a round chamber, short rectangular mouthpiece and hanging loop. |
| pinwheel | 3 | REDRAW | Tiny propeller and diagonal stick | `front_pinwheel` combines blades and stick. `front_sash` looks like a second broken shaft with a dangling triangle. | A large four-fold paper pinwheel, with separate rotating blades and a fixed gripped stick. Remove the sash. |
| lantern | 4 | REDRAW | Tiny lantern hat and sparkle | `back_glow` is nearly entirely hidden. `front_star` crowds the seated crooked face and competes with `front_cap`. | One large arched lantern frame around the upper body, with a loop handle and clear side rails. |
| picnic | 4 | REDRAW | Bandana and handbag | Each of `front_hat`, `front_bib` and `front_basket` is small. The checked bib crowds the seated crooked face. | A broad picnic basket around the lower body with one big checked cloth folded over its rim. |
| greenhouse | 4 | REDRAW | Small roof and tray | `front_roof` and `front_tray` are far apart. The tiny shoots disappear, leaving a generic house hat. | A full-width glasshouse roof with connected side framing and a prominent leafy planter. |
| bouquet | 4 | REDRAW | Flowers floating above a cone | The fine, pale stems in `front_flowers` disappear. The cone misses the squat waving arm and the flowers approach the seated bean eye. `front_wrap` is an unrelated scrap. | A large fan of three simple blooms visibly gathered into one dark-edged paper wrapper, held at its waist. |
| bonsai | 4 | REDRAW | Two floating green clouds | `front_tree` has an almost invisible pale trunk. `front_tray` sits at the feet with no visual relationship to it. | A thick crooked trunk rising directly from a shallow pot into one broad, stepped canopy. |
| terrarium | 4 | REDRAW | Tiny bell jar and badge | `front_jar` already contains a whole miniature scene. `front_mushroom` repeats it separately at belt level. | A large glass cloche framing the kid, with a connected moss base and one bold mushroom beside it. |
| teapot | 4 | FIX | Teapot with a missing handle | `back_handle` is almost completely swallowed by the body, leaving a small unexplained hook. `front_lid` and `front_spout` work. | Raise and open the handle outside the silhouette and enlarge the existing lid slightly. |
| cookie | 4 | FIX | Bitten biscuit or Pac-Man shape | The angular bite in `front_cookie` resembles an open mouth, and `front_pocket` adds a tiny disconnected patch. | Enlarge the biscuit, cut two rounded bite scallops and remove the redundant pocket. |
| pretzel | 4 | REDRAW | Broken infinity sign and stick | `front_pretzel` has a false crossing and disconnected diagonal. `front_ribbon` is another unexplained knot. | A broad, continuous three-opening pretzel with one correctly tucked crossing. |
| soup | 4 | REDRAW | Mug with a hooked wire | `front_pot` resembles Cocoa's mug. `front_ladle` has a pale handle that misses the arm in many poses and a bowl perched beside the pot. | A wide soup bowl across the lower body with a dark-edged ladle visibly dipping into it and held at the side. |
| snowglobe | 4 | REDRAW | Small bubble and separate stand | `back_globe` already has a base. `front_pedestal` supplies another, at the kid's feet. The duplicated structure makes no sense. | One large snow globe surrounding the body, seated directly on one pedestal with simple snow inside. |
| ice_sculptor | 4 | REDRAW | Hourglass or irregular tool | `front_ice` fuses a narrow waisted block and diagonal tool into an ambiguous shape. `front_holster` adds a tiny T-mark. | A substantial faceted ice block with a visibly separate chisel touching one chipped corner. |
| weather_vane | 4 | REDRAW | Direction arrow | `front_arrow` is a generic horizontal arrow with a short post. `front_compass` is too small to establish the object. | A large rooster-shaped vane balanced on a clear horizontal arrow and short mounting post. |
| balloon | 4 | REDRAW | Balloon behind the head and a box | The ropes in `back_balloon` disappear into the body, far from `front_basket`. The envelope is too small for a hot-air balloon. | A broad, lobed balloon envelope above the crown with two visible suspension lines reaching the basket. |
| steamboat | 4 | REDRAW | Chimney hat and toy boat | `front_funnel` and `front_hull` form two separate boats in effect. The torso-mounted model appears to float beside the foot. | A large paddle-steamer hull worn across the lower body with a bold side wheel and connected smokestack. |
| lifeguard | 4 | REDRAW | Ring and small sausage | `front_buoy` is a thin vertical oval, while `front_float` reads as an unrelated capsule. | One oversized, round segmented rescue buoy carried visibly against the lower body. |
| kiln | 4 | REDRAW | Brick arch and square token | `front_arch` looks like a bridge or doorway. `front_tile` misses the resting arm and contributes no firing cue. | A broad brick kiln arch with a dark firebox and one pot silhouette inside. |
| aurora | 4 | REDRAW | Purple hair or a single wing | `back_curtain` is a compact, one-sided tuft. `front_pendant` is a nearly invisible rectangle. There is no readable sky phenomenon in grey. | A wide, flowing curtain of two nested wave bands rising behind the kid, with a distinct descending edge. |
| bee | 4 | KEEP | Bee | `back_wing_left`, `back_wing_right`, `front_band` and `front_feelers` work as one immediately understandable costume. | — |
| sleepy | 4 | KEEP | Sleepy kid | `front_cap` and `front_pillow` clearly communicate sleep. The pillow is convincingly tucked under the arm. | — |
| umbrella | 4 | FIX | Umbrella | The static `front_handle` and `front_canopy` connect. During the twirl, the canopy narrows away from the squat shaft, particularly at habit frames 10 and 14. | Keep the design. Pivot the narrowing canopy around its shaft connection and strengthen the hand contact during the turn. |
| festival | 5 | REDRAW | Three triangles and a tiny cup | `front_bunting` resembles a little crown. `front_drum` is below the arm and showed no grip in my pose checks. | A large festival drum worn across the lower body with a bold zigzag rim and two attached pennants. |
| observatory | 5 | REDRAW | Tiny dome and tripod | `front_dome` is a bump. `front_telescope` is carried independently of it and misses the squat waving arm. | A broad observatory dome with a large angled telescope emerging through its open slit. |
| botanical_garden | 5 | REDRAW | Fence or window and tiny flowerpot | `back_trellis` is mostly bare grid. `front_tray` does not meet the arm in my pose checks. | A large arched garden trellis with one climbing vine and prominent leaves growing from its base. |
| moon_garden | 5 | REDRAW | Crescent moon and table lamp | `front_crescent` conveys moon, but there is no garden. `front_lamp` has a disappearing support and misses the hand. | A large crescent cradling a flowering vine, with the flowers visibly rooted in the lower horn. |
| patisserie | 5 | REDRAW | Stepped pyramid and pen | `front_cake` is a stack of little rectangles. `front_bag` looks like a pen and loses hand contact. | A broad, scalloped layer cake with a clearly visible icing swirl and one fruit on top. |
| winter_market | 5 | REDRAW | Cloud trim and belt buckle | `front_awning` lacks a stall or supporting structure. `front_apron` is a tiny outlined rectangle. | A snow-capped market stall canopy with two visible posts and a broad counter below the face. |
| harbor | 5 | REDRAW | Anchor | `back_posts` are mostly hidden. `front_anchor` approaches the wide eye, has weak squat high-wave contact and reaches the round body's right limit. | A broad dock with two substantial mooring posts and one anchor hanging from a post, safely outside the face. |
| sky_fair | 5 | REDRAW | Tiny mechanical wheel | `back_wheel` combines its stand, spokes, rim and cabins. Cabins merge into a cluster of boxes. `front_ticket` resembles a stray patch. | A large Ferris wheel with an open rim, simple cabins and a separate fixed A-frame. |
| rescue_station | 5 | REDRAW | Ladder and torch | `back_stretcher` is literally two hooked rails and rungs, so it reads as a ladder. `front_torch` misses the arm repeatedly. No station is visible. | A large rescue hut with a pitched roof, open supporting posts and an unmistakable mounted life ring. |
| sculpture_park | 5 | REDRAW | Snail shell on a hat | `front_spiral` already includes a stand. `front_plinth` duplicates it below. The spiral cannot rotate independently. | A broad open spiral sculpture on a single fixed pedestal, with the spiral isolated as its own rotating part. |
| windmill | 5 | REDRAW | Windmill and loose sack | `back_sails` contains both tower and rotor. The sails are small and `front_grain` misses the arm in my pose checks. | A larger tapered mill tower with four broad independently rotating sails. Remove the sack. |
| mosaic | 5 | REDRAW | Stacked bricks or block puzzle | `front_tiles` makes an unexplained stepped L. `front_apron` repeats a generic rectangular grid. | A broad mosaic sunburst assembled from a few large irregular tiles with clear contrasting grout. |
| wizard | 5 | KEEP | Wizard | `front_hat` provides the strong silhouette, and the star wand's pommel gives `front_wand` a credible grip. | — |
| rainbow | R | REDRAW | Rainbow-coloured cloud or striped bun | `wild/rainbow` is a scalloped puff cut into horizontal stripes. Losing colour removes the rainbow identity. | A broad rainbow arch with nested curved bands and two rounded cloud ends, keeping the face on an uninterrupted central area. |
| blimp | R | REDRAW | Fish | `wild/blimp` is an oval with a single fish-tail outline. The short upper seam barely distinguishes it from a fish. | A longer airship envelope with distinct upper and lower stabilizers, a strong longitudinal seam and a small underside fin. |
| spool | R | FIX | Reel or cylindrical container | `wild/spool` has a triangular loose thread at the bottom left. The empty centre reads as a canister. | Turn the triangular stroke into a single curling thread emerging from a wound band near the lower flange. |
| paper_fan | R | REDRAW | Shell or pleated loaf | `wild/paperfan` has a broad flat base. The upper pleats stop independently instead of converging into a hinge. | A broad folding fan with a pinched lower pivot, graduated zigzag edge and ribs aimed at the pivot. |
| jelly | R | KEEP | Moulded jelly | `wild/jelly` has an immediately readable fluted dome and wobbly scalloped bottom. | — |
| cushion | R | FIX | Pillow or creature with ears | `wild/cushion` has four oversized rounded projections. The upper pair can read as ears. | Shorten the corners into triangular fabric points and add one restrained edge seam. |
| seashell | R | REDRAW | Teapot | `wild/seashell` has a stepped lid, projecting spout-like side and little foot. It does not match its own scallop-shell concept. | A genuine fan-shaped scallop shell with five large rounded lobes tapering into a narrow hinge. |
| flying_saucer | R | KEEP | UFO | `wild/flyingsaucer` cleanly separates its dome and wide saucer rim. | — |
| ring_planet | R | FIX | Planet with two side loops | In `wild/ringplanet` the complete ring is behind the globe. The two exposed fragments can resemble ears, and the ring has no foreground continuation. | Carry the near half of the ring visibly across the lower globe, well below the smirk. |
| wind_up_key | R | REDRAW | Butterfly or bow on a stick | `wild/windupkey` has pointed interior holes and a plain rectangular shaft. The intended mechanical socket is missing. | Two round open winding loops on a short stepped shaft with a recognizable socket end. |
| star | R | KEEP | Star | `wild/star` has a strong five-point silhouette, clear face and controlled single highlight. | — |
| gift | S | KEEP | Wrapped present | `wild/gift` has a simple rounded parcel and attached bow. It survives grey well. | — |
| origami | S | REDRAW | Jagged crown or torn paper | `wild/origami` has arbitrary points and three short internal strokes. The intended paper crane cannot be reconstructed from the folds. | A folded paper crane with a long folded neck, a clear raised wing and one trailing triangular tail. |
| puzzle | S | KEEP | Jigsaw piece | `wild/puzzle` has clear projecting tabs and a negative socket. | — |
| rubber_duck | S | REDRAW | Bird-shaped blob | `wild/rubberduck` has an enormous upright rear projection, a tiny forward wedge and no distinct head-to-body transition. | A recognizably floating rubber-duck silhouette with round head, stepped back, small raised tail and flat waterline. Preserve the shared face. |
| handbell | S | KEEP | Bell | `wild/handbell` has a clear handle, domed body and flared skirt. | — |
| fossil | S | REDRAW | Clock or stopwatch | `wild/fossil` places evenly spaced ticks around a stone disc. Several ticks intersect the upper curl, which reads as an odd clock hand. | An irregular stone enclosing one large ammonite spiral with a few connected shell ribs. |
| pocket_watch | S | FIX | Watch with a mug handle | `wild/pocketwatch` has a side curve attached at its upper end and stopping just short of the case below. The chain reads as a broken handle. | Replace the side curve with a closed winding bow attached to the crown. Preserve the dial. |
| accordion | S | KEEP | Accordion | `wild/accordion` combines a stepped bellows outline and separate key bank. The silhouette survives grey. | — |
| storybook | S | FIX | Open book with eyebrows | The two symmetrical curved page marks in `wild/storybook` sit above the eyes and risk becoming expressive brows. | Remove the paired arcs and use a single turned page corner or lower page-edge line. |
| yo_yo | S | FIX | Two discs with a hair curl | `wild/yoyo` starts its curling string at the top of the front disc. It resembles a head stem and does not emerge from the axle. | Route one loop of string visibly from the gap between the discs, exiting at the side. |
| acorn | S | KEEP | Acorn | `wild/acorn` has a clear cap, scalloped rim and tapering nut. Its integrated cap stalk is part of the object silhouette. | — |
| postcard | S | KEEP | Postcard | The tilted card, stamp and short address line in `wild/postcard` form a coherent minimal design. | — |
| music_box | S | REDRAW | Coffee grinder or winding drum | `wild/musicbox` relies on a tiny lid note and side crank. The cylindrical body and crank dominate in grey. | An open hinged music box with a prominent winding key and a large, clearly attached musical ornament. |
| magic_slate | S | FIX | Framed screen with two floating brackets | `wild/magicslate` has two disconnected side arcs. They resemble loose parentheses or ears. | Join both handles to the housing or remove them, and make the existing erase slider wider. |
| marble_run | S | REDRAW | Screen between two bent rails | `wild/marblerun` has two disconnected track paths. The lower rail floats independently and there is no continuous route for the ball. | A single descending S-shaped marble chute with a connected turnaround, large marble and visible receiving cup. |
| toy_train | S | REDRAW | Box on wheels | `wild/toytrain` has a rectangular body, two small roof projections and three identical wheels. The rear open outline resembles a stray bracket. | A clear toy locomotive with a tall cab, projecting boiler, flared chimney and two wheel sizes. |
| puppet_theatre | S | REDRAW | Curtain or decorative wrapper | `wild/puppettheatre` is closed fabric with a scalloped bottom. The paired valance arcs resemble brows. No puppet or stage is clear. | A recognizable little theatre with a proscenium arch, tied-back curtains and one simple hanging puppet silhouette. |
| toy_castle | S | KEEP | Castle | `wild/toycastle` has a strong asymmetric battlement silhouette with restrained masonry details. | — |
| paper_town | S | FIX | Folded map with peaks | `wild/papertown` has useful roof shapes, but the isolated inner chevrons and vertical segments do not clearly establish houses. | Keep the folded outline and replace the loose marks with connected roof folds and two small outer-panel windows. |
| treasure_chest | S | REDRAW | Loaf of bread | `wild/treasurechest` has an uninterrupted domed silhouette and broken strap fragments. It lacks a lid seam, latch or convincing join between lid and box. | A broad arched treasure chest with a continuous low lid seam, aligned side bands and one large central lock below the face. |

**Row count checked — 99 unique IDs, in JSON order.**

---

## 3. Redraw and correction order

The queue combines ART-AUDIT, COSTUME-READ, LEGACY-ART and COSTUME-SPLIT. A kid receives all its required work in the same batch.

Each batch contains at most eight kids. The first two prioritize broken construction and disconnected objects. The next batches address face and grip problems, major name mismatches and weak silhouettes.

| Batch | Kids, in working order | Priority |
|---|---|---|
| **1** | pretzel, marble_run, magic_slate, umbrella, bouquet, botanical_garden, festival, rescue_station | Broken construction, floating components and visibly unheld props |
| **2** | moon_garden, windmill, soup, kiln, patisserie, harbor, observatory, kite | Attachment failures, disappearing supports and incomplete objects |
| **3** | water, firefighter, gardener, blacksmith, chef, potter, captain, hero | Face clearance, arm contact and important familiar characters |
| **4** | pinwheel, sky_fair, sculpture_park, whistle, seashell, origami, treasure_chest, blimp | Rotating components and severe name mismatches |
| **5** | aurora, mosaic, winter_market, bonsai, ice_sculptor, steamboat, snowglobe, terrarium | Weak high-tier designs with misleading silhouettes |
| **6** | lantern, picnic, greenhouse, balloon, weather_vane, lifeguard, teapot, cookie | Remaining tier 4 readability work |
| **7** | sail, glassblower, tea, lighthouse, mushroom, baker, stone, wind | Earlier-tier identity and construction problems |
| **8** | fossil, music_box, puppet_theatre, paper_fan, wind_up_key, toy_train, rubber_duck, rainbow | Wild designs whose grey silhouette communicates the wrong object |
| **9** | blizzard, forge, builder, crystal, cocoa, sprout, steam, yo_yo | Smaller silhouette, grip and head-stroke corrections |
| **10** | storybook, cushion, spool, pocket_watch, ring_planet, paper_town | Remaining facial ambiguity, stray marks and object construction fixes |

### COSTUME-SPLIT requirements

These are included in the batches above.

| Kid | Existing combined drawing | Fixed component | Independently rotating component |
|---|---|---|---|
| windmill | `kid_windmill_back_sails.svg` | Tower and roof | Four sails and hub |
| pinwheel | `kid_pinwheel_front_pinwheel.svg` | Stick and grip | Folded paper blades and centre pin |
| sky_fair | `kid_sky_fair_back_wheel.svg` | A-frame and axle support | Wheel, spokes and simplified cabins |
| sculpture_park | `kid_sculpture_park_front_spiral.svg` | Pedestal and mounting point | Spiral sculpture |

Each rotor needs its pivot at its actual centre of rotation. Its support must remain stationary throughout the habit. The rotating silhouette must fit the motion envelope through the entire turn.

### Additional motion correction

**Umbrella needs a fix despite passing the static construction review.**

In `art/motion/habits.mjs`, the canopy narrows to approximately 78% of its width while the handle turns independently. On the squat body, my transformed-pixel check found zero overlap between the two parts at zero-based frames 10 and 14 of `habit_umbrella`, and inadequate overlap at frame 15.

This is a particularly important D-098 regression because the owner previously identified exactly this kind of separation.

The current checker tests the umbrella's joined parts across body poses. Its motion checks address bounds, marks and face coverage. I recommend extending the existing joined-part and grip tests through habit frames as well.

---

## 4. Counts and audit coverage

### Verdict totals

| Tier | KEEP | FIX | REDRAW | Total |
|---|---:|---:|---:|---:|
| 1 | 3 | 1 | 2 | 6 |
| 2 | 1 | 7 | 2 | 10 |
| 3 | 4 | 5 | 9 | 18 |
| 4 | 2 | 3 | 16 | 21 |
| 5, ordinary | 1 | 0 | 12 | 13 |
| Rare | 3 | 3 | 5 | 11 |
| Special | 7 | 5 | 8 | 20 |
| **Total** | **21** | **24** | **54** | **99** |

- **21 KEEP** — 21.2%
- **24 FIX** — 24.2%
- **54 REDRAW** — 54.5%
- **78 unique kids scheduled across ten batches.** I checked the queue for duplicate and missing IDs.

Of the 34 ordinary tier 4 and 5 kids, 28 need a new design, three need corrections and three can stay. Bee, Sleepy and Wizard are the strongest existing examples of how the upper tiers should communicate their identity.

### What I opened

| Material | Coverage |
|---|---:|
| Owner's reference sketches | 22 / 22 |
| Engine overview sheets | 10 / 10 |
| Individual colour captures | 99 / 99 |
| Individual grey captures | 99 / 99 |
| Active large PNG drawings, including the four shared standing bodies | 172 / 172 |
| Corresponding SVG sources | 172 / 172 |
| Roster entries and active rig definitions | 99 / 99 |

I used the wild-body definitions for Specials and Rares. Their superseded costume entries in the ordinary rig are inactive and were excluded from the verdicts.

### LEGACY-ART verification limitation

`node scripts/check-kids.mjs --all` could not complete in this sandbox.

The checkout lacks its own `@playwright/test` installation. I located the already-installed dependency in the ChatGPT worktree and retried without modifying either worktree. Playwright then failed with `EPERM` while attempting to create its temporary browser-artifacts directory.

I therefore performed independent, read-only checks using the exported PNG alpha masks, `assets/data/trim.json`, SVG geometry, arm paths and rig transforms. These covered all four ordinary bodies and their 11 body poses. I also checked the hand-prop habits and selected multipart joins.

The independent checks identified the following important groups.

| Finding | Affected kids |
|---|---|
| Inadequate right-hand contact in ordinary poses | chef, kite, potter, blacksmith, bouquet, soup, kiln, festival, observatory, botanical_garden, moon_garden, patisserie, harbor, rescue_station, windmill |
| Face clearance risks | water, firefighter, hero, gardener, captain, lantern, picnic, bouquet, harbor |
| Additional apparent grip problems on torso-mounted objects | tea, cocoa, soup, steamboat |
| Additional movement-related findings | chef, kite, gardener, umbrella |
| Disconnected internal drawing geometry | magic_slate, marble_run |

These groups overlap and are already incorporated into the verdicts and batch order.

I could not certify the official legacy problem count, exact subpixel bounds violations or every animation frame visually. The independent measurements are useful evidence for prioritization, but the official `--all` report remains outstanding. Any additional confirmed bounds failures should be incorporated into the affected kid's scheduled batch.

### Final artistic assessment

The most serious weakness in my earlier work was treating an object's identifying details as sufficient even when the object itself was poorly constructed. A little roof does not establish a greenhouse. A crescent and a lamp do not establish a moon garden. Two disconnected rails do not establish a marble run.

For the redraws, I would apply the owner's sketches as the standard throughout. Every identifying shape should be traceable, every visible line should have a purpose, and the character should communicate its name before colour, animation or a Dex label helps it.

**Audit complete. No files changed, no artwork drawn, and no commits or pull requests created.**
