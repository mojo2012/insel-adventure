# Insel Adventure

A 3D browser survival game built with [Three.js](https://threejs.org/).
You are stranded on a procedural island with steep cliffs, deep
gorges, high plateaus, dense forests and giant trees. Gather coconuts,
fruit, nuts, berries, wood and stone, fell trees with your axe, plant your
own fruit trees and berry bushes (palms only on the beach), build anything from a sleeping mat to a proper house,
a storage cabinet and a stone well, smash large boulders with your
hammer, and survive the night. For testing you start with every tool
on your belt and five of every stackable item, and stone is plentiful: whole stone fields
(Steinfelder) of scree, medium rocks, gatherable stone piles and
hammer-smashable boulders lie at cliff feet, on mountain slopes, along
river banks and gorges and on rocky coasts. The forest is organically varied:
saplings, half-grown trees, mature trees and occasional huge old
veterans grow in natural groves, and butterflies stay in their flower
meadows instead of following you around. Small fish swim in the sea,
crabs scuttle along the beach, and starfish and shells wait in the
sand and on the seabed: craft a fishing rod, cast where you can see
fish, or dive down and search the bottom yourself.

Watch your health, hunger, thirst and stamina. Hunger and thirst sink slowly and
strength lasts long; both are set in one place (`SurvivalSystem.NEED` and
`EFFORT` in `core.js`). Running depends on stamina alone; who is hungry or thirsty
loses stamina twice as fast at everything (`weak` in `data/needs.js`). Drink directly from
rivers, lakes, wells and seep pits you dug yourself (seawater does not help — the game only says
so when you actually try to drink or fill your vessel in the sea,
never just for approaching, wading, swimming or diving), carry water in a
drinking vessel made from a coconut, and rest or lie down to recover
your stamina after long walks. Tall rock formations of stacked, fissured sandstone blocks - some
jutting out over the ones below, with strata ledges, moss, lichen and
scree at the foot - overgrown with vines can be climbed safely as long as your stamina lasts. Pushing
straight at a steep, continuous rock wall starts the climb by itself
(E works too; W/S climb, A/D move sideways, E lets go), while a low
ledge stays a matter of jumping and pulling yourself up by its edge.
How well a wall holds depends on its surface: vines, moss and cracks
hold well, smooth rock is climbed slowly, tires the arms faster and
lets go far more often — more often still when you are tired or in
the rain — and the fall hurts with its height.
Trails, ramps, saddles, fords and log bridges are the safer way.
Up in the mountains natural rock arches stand among the cliffs, each with a
foot at a rock face, never out in a meadow; you can walk through below, and each counts as a place to discover.
E acts only inside a 120-degree sector in front of you; with no valid
target in it the tool swings into empty air, never behind you.
The drawing of the sector is switched off for now (`ActionSector.DRAWN`).
Whenever a tool is in hand, that sector shows on the ground as a
barely-there, round-cornered hint (near-invisible fill, a narrow
outline ribbon following the terrain). The reach is the tool's own -
a few metres for blades and digging tools, the cast for the rod, far
for the bow. The sector is greenish while a valid target or context
for the tool is inside it (a tree for the axe, water for the rod, game
for bow and spear, diggable ground for the shovel, stones, stone piles
and rock faces for the hammer) and reddish while there is none. There
is no focus ring: steering with the mouse shows a small white
translucent dot in the middle of the picture and the aim decides the
target, while keys, a gamepad or touch autofocus the object nearest
the sector's centre line and mark it with a small quiet ground dot.
The last input used decides which of the two applies. Empty hand,
dialogs, swimming, diving, climbing and resting hide the sector. The
camera starts 6.7 m behind the player and comes as close as 4 m
(`CameraDistance` in core.js); a saved distance is kept. Standing
still and looking around turns the figure after the camera, feet
stepping one at a time (`footwork` in player-animation.js).
At a tree the hand decides what E does: the axe fells it, the empty hand
climbs it, any other tool opens a menu to choose from. G opens the choice
wherever more than one action is possible. In the crown you can catch your
breath; on most trees E slides back down. On a palm E never slides: below
the crown it only says to climb on, and at the coconuts it harvests the
ripe (brown) nuts one by one, up to four, or reports that none are ripe
while you stay up there; they grow back after two days and the picked
state is saved. Coming down a palm is deliberate: S (or the joystick
down) climbs down slowly, and G or the touch "Hinunterrutschen" button
slides down on purpose.
Every apple tree carries 10 to 20 visible apples (planted ones 16, at
their original size). E at the trunk shakes the tree: the crown sways
and a few apples fall, bounce and roll over the ground, where they are
picked up one by one. Shaking can be repeated, but fewer apples fall
every time and never all of them — a reserve hangs too firm to shake
loose. For those, climb the tree with the empty hand (or G) and press
E quite at the top of the crown: that picks every apple still hanging
at once, and like on a palm E never slides you down; descending stays
deliberate with S, G or the touch button. Planted apple trees follow
the same rules and can be climbed once they are grown. Which apples
are missing on which tree, and the fallen apples on the ground, are
saved; picked apples grow back one after another over the following
days.
Apple trees are one of eight fruit and nut trees: pear, plum, cherry,
orange, walnut, chestnut and hazelnut grow in groves where the ground
suits them, each with its own shape, and their fruit hangs on the leaf
sprays of the crown. E at the trunk picks the fruit of those kinds
(only the fruit disappears); every kind can be eaten, stored in the
cabinet and planted in a pit, where it grows into its own tree.
Sleeping works by day and night at a mat, bed, hut or house: E opens
"Wie lange möchtest du schlafen?" with "Bis zum Abend" (19:00), "Bis zum
Morgen" (07:00), "Bis zum Mittag" (12:00), 3, 8 or 12 hours, each showing
its wake day, season, wake time and duration (number keys or click on
desktop, tap on touch, Esc/cancel leaves everything unchanged). Clock
targets mean their next occurrence at least fifteen minutes away, so
after midnight "Bis zum Morgen" wakes the same day. Time, weather,
hunger, thirst, stamina and health advance together, as do plant, tree,
bark, palm-nut, forage and sea-find regrowth, seep refill, gathered-node
timers, crafting/build timers and the torch; then the game autosaves.
Sleeping hungry, thirsty or cold recovers far less and never kills or
fully heals by itself. The HUD clock shows the season beside the day
("Tag 3 · Frühling · 11:28 · Leicht bewölkt"): spring, summer, autumn
and winter last fifteen game days each, day 1 starts in spring, and day 61
is spring again. Nights stay warm from late spring through summer into
early autumn, so they never chill the player then; the weather is mostly
fine, autumn brings fog, winter is the wettest season, and snow falls
only on the mountain peak where snow already lies.
Old trunks lie in the forest and under the palms, some overgrown with moss,
some still with withering leaves. A thunderstorm brings down trees and palms
around the player, by wind or by lightning; three blows of the axe cut such a
tree up for its wood. It never falls onto the player or a building, and it
grows back like a felled one.

> Note: the in-game UI is in German and English. It follows the language of
> the browser until one is chosen in the settings; `?lang=de` or `?lang=en`
> opens the game in one language. Code, comments and documentation are in English.

## The island

There is one island, the same for everybody: coast radius 1980, about 10
minutes on foot from coast to coast. Its files are in `assets/islands/home/`.

## Dialogs

Only one dialog is ever open: every opener calls `closeOtherDialogs(name)` and
`dialogsChanged()` (`DIALOGS` in `dialog-desk.js`). Dialogs use the classes
`dlg`, `dlgHead` (title and close button in a row of their own) and `dlgBody`
(the part that scrolls). Running craft jobs move into the build panel while it
is open; `body[data-dialog]` lets the HUD step aside.

Inventory, building, logbook, map, settings, help and an open cabinet are the
pages of one leather dialog: each is a `.dlg.wide` (the map: `#minimap.expanded`)
in the same place, and the round buttons at its left edge (`#caseTabs`,
`dialog-case.js`) open the others without closing it. Their list, with drawing
and key, is `pages` in `assets/js/data/display.js`. The keys of the pages work
inside the dialog as well. With a gamepad a frame goes from button to button in
every menu (`pad-menu.js`, rules in `data/pad-menu.js`): it takes whatever buttons
there are, so a new menu only needs its selector in that table.
On the start screen only settings and help are there. Choices, finds, start menu,
restart and end are small windows of the same leather (`.case`).

The look is in `assets/css/case.css`: sizes as `--caseW`, `--caseH`, `--tab`,
colours of writing as `--ink`, `--soft`, `--line`, `--red`, which mean something
else on paper. Paper, map and loading screen are in `assets/css/fieldbook.css`.
Leather, papers and planks are pictures in `assets/ui`, made by
`tools/bake-paper.py`; the fonts are embedded in `assets/css/fonts.css`
because Firefox refuses font files when the page is opened from disk (licenses
in `FONT-LICENSES.txt` next to it).

The display during the game follows the same look (`assets/css/hud.css`):
vitals, clock, hints and buttons are slips of paper, the bars are
hatched with coloured pencils, the tools hang on a leather belt. Sizes and
places stay in `index.html`.

Before the start screen, a loading screen with a progress bar covers the
whole page while the island is generated; the bar advances at the real
generation steps (terrain, forest, places, wildlife, save game), and the
menu — name entry and start button, both active — only appears
once the island is ready and the first picture is drawn. Restarting
shows the same loading screen. Step label, bar and percent sit in
fixed-height rows and one fixed-width column, so a longer label or
the handwriting swapping in never pushes the bar down or changes its
width; the label may write past the bar, whose width is the fixed
container's in every viewport.

The start screen stays slim: title, name, continue/start, multiplayer and
a collapsible "Neuigkeiten" (news) button. The news — change summaries,
newest first, from `assets/js/data/news.js` — stay hidden until the button
opens them; the page then scrolls; only a discarded old save keeps one short
line outside the list, pointing into it. The full controls list lives in the help dialog
("Hilfe und Steuerung"), opened from the settings. The help is grouped into cards per topic — moving, actions, menus,
touch, and notes — with the key in its own column and long explanations
spanning the full width; the key chips follow the player's own bindings.
or the `?` key; `Esc`, the ✕ or tapping outside closes it, and movement and
shortcuts stay inert while it is open.

## Save game and restart

Progress is saved automatically in the browser's **localStorage** under
the exact key **`insel-adventure-save-v1`** (save format version 11). Games from the
normal island go on, those from an island of another size are thrown away once,
on loading; the start screen shows one short line about it and the full
note sits in the "Neuigkeiten" list.
Raise the version again whenever a change moves the generated world.
Player settings — graphics
quality, key bindings and the debug mode from the settings — persist separately under
`insel-adventure-settings-v1`, so restarting the game keeps them. The save
contains position, view direction, vitals, inventory, tools, day/time,
buildings (including each cabinet's contents), planting holes, felled
trees, damaged/depleted boulders, the hand-crafting queue, an active
construction site with its progress, depleted resource nodes,
discovered landmarks, relics found, the burning torch and picked sea/forage finds with their regrowth
times. Older saves migrate: new inventory fields (fish, crab,
starfish, shell, mushroom and flower varieties) start at zero and
misplaced coconut/wood nodes relocate to their proper habitat (see
below) without losing their depleted state.

**`Esc`** opens the settings when no other dialog is open (otherwise it closes that one);
touch screens have a gear button at the top right instead, the start screen an entry of its own. They hold
graphics quality (automatic, or pinned low/medium/high — applied at once
and remembered), the debug mode (off by default; only with it do the test
helpers on the large map appear — the „Ort“ field top left, filled in
with the waypoint, the coordinates at the mouse, and every findable place and ruin,
the still-undiscovered ones written in red with a tooltip that says so and
gives their coordinates — and only then does F12 teleport to
the red cross instead of belonging to the browser), key rebinding for every action (click a key, press the
new one; a taken key swaps the two actions, Esc cancels, and a reset
restores the defaults; arrow keys always move and digits always pick
tools), the help, **„Neu starten“** (restart) and **„Spiel beenden“**
(quit), which saves first and returns to the start menu — in multiplayer
it leaves the room first. Restart always asks for confirmation first.
Cancelling leaves the running game completely untouched; confirming
deletes the save and starts fresh at the starting beach.

## Multiplayer (prototype)

Co-op for 2-4 players (host plus up to three guests; a fifth join is
rejected) works peer-to-peer over WebRTC via PeerJS — no own server.
The host opens **„Multiplayer“**, gets a short room code (`INSEL-XXXX`)
and shares it; guests join with that code. Only the free public PeerJS
broker introduces the peers (PeerJS 1.5.5 is vendored locally in
`assets/js/peerjs.min.js`, MIT); game traffic flows directly between
the browsers. The host is authoritative for world, time, weather and
season. Guests receive the host's world as a save snapshot, spawn
beside the host, keep their own inventory and tools, and never write
the host's world into their own save — leaving returns to their own
island. The player name is entered in the start menu, stored locally
(`insel-adventure-player-name`), and shown above the head in
multiplayer only; each player also gets a random garment tint
(clothing only, not skin or hair) that is the same for every peer.
Player position, facing, speed, tool, stance, action and bow aim (draw
power and pitch, plus each loosed arrow's flight) sync at 15 Hz
with interpolation; world changes (felled trees, gathered nodes,
built structures, holes, modular bases, damaged rocks, picked sea and
forage finds) travel as additive deltas derived from the save format,
best-effort. Chat works like in an MMO: Enter opens a text line above
the tool belt, Enter again sends to everyone and closes it, Esc
cancels, and the last messages stand above the line for a while
before fading out (arrow keys recall your own sent messages; touch
devices get a Chat button above the belt instead of the Enter key).
The multiplayer dialog keeps the longer history, and Esc closes that
dialog like every other, wherever the focus sits. If the host closes
the game the session ends for everyone; guests retry the connection a
few times after a dropout. Cabinet and chest contents, tools
included, travel with the world delta and replace the local copy of
the same storage (the host broadcasts the merged world back), so a
tool put away by one player is there for everyone. Known prototype
limits: crafting queues, animals and respawn timing are not shared, and
strict NAT setups may fail without a TURN relay. Protocol logic lives
in `assets/js/multiplayer.js` with tests in `tests/multiplayer.test.js`.

## Places to explore

On the west coast a cliff of up to 45 m drops into the sea. A ledge half way
up leads to five caves where people once lived, with windows to the sea.
Three more caves are hidden inland (a crack, a grave, a cave with a lake) and
a mine was left in the hills. They stay dark without a torch (T).

Above ground stand the temple of the sun (a stepped pyramid of solid,
filled tiers whose inner chamber opens once all three sun discs are found),
a mountain fortress of
fitted stone, an abandoned fishing village with stilt huts and piers, and the
wreck of the "Morgenstern" off the cliff, which can be climbed over its
fallen mast and dived into through the hole in its side.

Old stone paths still lead to the temple, the fortress and the stone circle.
Close to the ruins the paving is nearly whole, further out flags are cracked
or gone, until only a few stones show in the grass. The paving is always level
and bedded in the ground, which is banked up on hillsides; slopes are climbed
by steps. In the mountains snow covers part of the stones. Carved waymarks
stand (or lie) beside the way.

Deer, wild boars, monkeys, iguanas and macaws live on land; reef sharks, mantas
and turtles in the sea. Wild horse herds graze only on open meadows near a
river - bay, black, chestnut, grey, white, pinto, palomino and buckskin, often
with a foal. They are very shy: they watch from far off and gallop away with a
whinny and hoofbeats long before you reach them (crouching slowly gets you
closest), and now and then the herd trots to the bank and drinks with lowered
heads. Horses are not game; a hit only sends them galloping off. All animals
are peaceful: land animals look up and run when you come close, sharks may
circle a swimmer but never bite. Deer, boars and
iguanas can be hunted with the spear (key `8`, thrust or throw) or the bow
(key `7`): holding `E` (or the left mouse button, the touch action button
or the gamepad's right trigger) draws the bow or winds up the spear throw
while the camera stays behind the figure. A white line shows the flight
path with gravity drop and a ring marks where the arrow or spear will
land; a small ring in the middle of the picture fills with the draw
power. Mouse, touch drag, arrow keys and the right stick aim (up/down
raises and lowers the shot); letting go looses it exactly along the line,
`Esc`, right mouse button or a tool switch lowers the weapon without
spending anything. A longer hold flies faster and flatter; holding costs
stamina and eventually sways (the line sways with it). The spear still
thrusts in melee when game stands close in front. Arrows stick in ground, trunks and rocks
and are picked back up with `E`; in water they sink. While aiming one
walks slowly and cannot sprint, swim, climb or lie down. In multiplayer
the draw/wind-up pose and the loosed arrow or thrown spear are shown to the other players. A hit
counts more while the animal has not noticed anybody, so
crouching (`C`) or crawling (`V`) up on it pays — low also means slower,
quieter, smaller below beams and steadier in storm gusts. The body stays
lying there and is butchered with the knife (`E`) into raw meat, which
roasts at a campfire or smokes in the smokehouse; a herd needs three days
to recover. Finds tell
what happened; the inventory lists them and shows their text again. Finds
that `Stays` (`assets/js/relics/`) are looked at, all others are taken along.

## Terrain, forest and trees

The island is painted, in grey pictures in `assets/islands/home/`, north is up:

- `ground.png`: the ground, 16 bit, one point every 6.68 m. Every grey is a centimetre, the sea level
  is 10000. The program has to keep 16 bit (GIMP, Krita, Blender).
- `forest.png`: how dense the forest is, 8 bit, one point every 12 m. Black is none, white as dense
  as it gets. The single trees of `planting.js` stand there besides.
- `tall-grass.png`: how dense the fields of tall grass are, 8 bit, the same points as the ground.
  In the shade of a forest and on bare ground none grows all the same.
- `soil.png`: what lies on the ground, in colours, 8 bit, the same points: red is sand and stones (sand by the sea,
  gravel and earth further up), green grass, blue gravel, black bare earth. Mixed colours are a bit of each.
  Where a beach is gravel, many loose stones lie on it by themselves (`shingle.js`); the larger ones are in `planting.js`.
- `wet.png`: soft ground one sinks into, in the same way: red mud, green morass, blue bog, black none.
- `snow.png`: where snow lies, 8 bit. Steep ground is bare rock whatever is painted.

After painting run `node tools/island-maps.js`; the commit hook does it too. Rivers and lakes
follow the ground: `island.js` only says how high the sea stands and where the springs are, and the water takes the
lowest way from there, fills hollows to lakes and ends in the sea (`water-ways.js`). To move a river, paint another
trench; if it runs elsewhere, a bank is too low somewhere. Coast, bridges, fords, trails and sights do not move along,
they are lines and points in metres in `island.js`, places in `spots.js`, trees and stones in `planting.js`. All three
may be changed by hand. A new place is an entry in `places` of `data/world.js` with a spot in `spots.js`; the ground
it stands on has to be painted.

- **Relief and water:** mountains with branching valleys, cliff bands, plateaus and the volcano, a coast with bays,
  headlands and cliffs. Rock strata colouring marks steep
  faces, and the island map shows relief and cliff shading with the
  rivers as flat blue ribbons of downstream-growing width - no shadow
  or offset edge. Fords and bridges keep rivers crossable. One water
  model serves terrain, rendering, fish and swimming: a lake or river
  only holds water where the ground lies below its surface, so dry
  bank inside a lake disc is dry land (depth zero), fish stay in real
  water, and the player only swims chest-deep and leaves the swim
  pose promptly at the shore. River ribbons stay channel-width,
  settle onto lake level at inflows (with lip boulders and reeds at
  waterfall mouths) and leave at lake level
  at outflows. Mountain and volcano slopes are coloured by altitude,
  slope, aspect and moisture - alpine grass, moss, lichen, scree
  tongues, soil in gullies and strata - with patchy shrubs, embedded
  outcrops, scree and small pines on ledges.
- **Crags** (`crags.js`): rock breaks through the mountain sides in bands along
  the slope - broken faces with cracks, ledges, niches and overhangs, split
  pillars and tilted slabs on ridges, more of it the steeper the ground. Dwarf
  pines and shrubs hold on to the ledges, blocks that broke off lie at the
  foot, pines and leafy trees grow beside. The rock is solid: one bumps into
  it, stands on it and shelters below an overhang. It leaves trails, rivers,
  lakes, caves and landmarks free, and gives way to buildings in older saves.
- **Trenches** (`trenches.js`): with the shovel in hand `2` switches between
  digging a hole, digging a trench and heaping earth up. A trench is real
  ground, up to 1.8 m deep: one walks through it, and grass goes. The earth
  lies beside it as a wall of up to 0.42 m, to the right of the digger, or to the
  left where something is in the way; none is left where both sides are taken.
  Filling the trench in uses the wall up, and a stroke on the wall clears it
  away. It never counts as a dam for a river. Where the trench
  meets a river or lake and lies lower than the water, it fills up bit by bit,
  never above its lowest bank; filled in, it cuts the water off and the rest
  drains away. One can drink from it, and fields within 4 m of the water grow
  half as fast again. Trenches are saved and
  shared with other players. One can also dig in shallow water, so on in a trench that has just
  been flooded; only where one would have to swim it is too deep. Not on the beach, on steep ground, under bridges
  or where something stands or lies. Pits and trenches belong together (numbers in
  `data/trenches.js`, `pits`): a trench dug into a pit takes it in, as deep as it
  was, and earth heaped on a pit fills it until nothing is left to see. Wherever
  the ground under a pit or a patch of loose earth changes, they go; where
  something is planted nobody digs or heaps. No pit is dug into heaped earth.
- **Diverting rivers** (`river-courses.js`): a trench that leads from a river
  or lake to lower ground lets the water out, only through that opening and
  only as wide as it was dug. Width times depth at its narrowest is the amount
  of water, and that decides how deep the new course is, how far it runs over
  untouched land before it seeps away and how much the old river gets lower: a
  single stroke gives a rill, an arm of the river needs a real channel (numbers
  in `data/trenches.js`, `stream`). It runs down the lowest way,
  falls over steps, goes around rocks, old places and buildings, and ends in another river, a lake,
  the sea, or seeps away in a hollow; the old river gets lower. Past the trench the ground stays as it
  is, with its grass and trees: the water lies on it, and stands deeper where
  the land rises again. Earth heaped
  up from bank to bank makes a dam: alone, the water backs up and runs over
  it; with a trench above it, the old bed falls dry down to the next
  tributary. Dig the dam away or fill the trench in, and the river comes back.
  New courses can be drunk from, fished in and swum in, water fields, and
  appear on the map. Only the dug and heaped earth is saved and shared; the
  courses follow from it.
- **Gravel, mud, morass and bog** (`soft-ground.js`): gravel lies on river
  and lake banks and on stretches of the beach; mud on damp banks, in hollows
  and around the morass; morass on still banks and in wet hollows of the
  forest; bog on a few open, level uplands. Trails, the start, landmarks and
  buildings stay firm. In mud, morass and bog the feet sink in (up to about
  0.15, 0.45 and 0.65 m; deeper when standing still, less when lying, mud
  more after rain), walking is slower and tiring, sprinting impossible and
  jumping follows the pace the ground still allows: a low hop in mud, a
  weaker one in morass, and none at all in the bog once the feet have sunk
  in (so no grabbing a ledge or pulling up onto a stone from there either;
  the border zone and firm ground keep their jump). It is ground, not
  water: nobody swims or drowns there. Marsh
  marigold, rush, butterbur, horsetail and reeds grow in mud and morass,
  cotton grass, heather and peat moss in the bog. Only the surface differs:
  heights, trees and saves are as before. The map shows morass, bog and gravel.
- **Forest density:** trees keep a realistic distance, which grows with
  their height (`TreeSpacingRules`): about 5.5 m to the nearest neighbour
  in a grown forest, less between young trees. Candidate spots lie on a
  fine grid; the taller tree claims its ground and smaller ones too close
  to it do not grow. Core forest ends up at roughly 150 trees per hectare,
  about **145,000 streamed forest trees** on the normal island (about
  38,000 / 280,000 / 460,000 on Klein / Groß / Riesig). Only chunks near
  the camera are generated; detailed registered trees with branches and
  fruit grow among them and follow the same distances.
- **Felling:** a felled tree breaks off its stump, tips over away from the
  player and stays on the ground with its crown until it regrows after
  three game days. Trunk and stump are solid, are stored in the save game,
  and are cleared away where something is built.
- **Tree size:** normal trees are **2×** their previous size. Giant
  trees are **2×** the previous giants again — about 10× an old normal
  tree and about 5× a new normal tree. Felling hits and wood yield
  were raised to match.
- **Tree ages:** normal forest trees are no longer uniform. A
  continuous age distribution (about 16% saplings, 26% half-grown,
  48% mature, 8% large, 1% huge veterans and a rare ancient class)
  is clustered by grove noise, with saplings favouring clearings and
  forest edges. Height, trunk thickness, crown width and branch
  count follow the age class; collision, felling hits, wood yield
  and stump size scale with the tree (tiny saplings give little or
  no wood). Fruit keeps its size, and palms stay at
  realistic beach height.
- **Ancient giants:** a few broadleaf trees and pines ("Uralter
  Baum", "Uralte Fichte") grow to about twice the previous maximum
  height — streamed ancients reach roughly 55 m (broadleaf) and
  65 m (pine) against old maxima near 29 m and 35 m, detailed
  ancients more — towering over the forest edge with massive trunks,
  broad multi-mass crowns and a wide clearing around them. They are
  rare (well under 1% of trees), stand in suitable forest away from
  the beach band, take many axe hits and yield a lot of wood, and
  fall, lie and regrow like any other tree. The landmark giant
  trees and the bespoke Riesenbaum remain the tallest landmarks.
- **Beaches** have long stretches of stones, mostly on headlands and below steep
  slopes, with sandy bays between them: about 4,000 rocks in the surf and on the
  beach, 23,000 stones for the hammer and countless loose ones.
- **Sea rocks:** stacks, arches, reefs and big beach rocks
  (`sea-rocks.js`) stand along the coast and far out at sea, with foam
  where they meet the water. Rocks within reach are solid. The sea knows
  its depth: turquoise shallows, breakers and a wash line on the sand.
- **Butterflies** belong to fixed flower-meadow habitats derived from
  the flower distribution. They flutter between flowers and rest
  there by day; leaving a meadow leaves them behind, and dense forest,
  beach and cliffs have no butterfly escort. The landing net catches
  them too: `E` with the net in hand claps it over a butterfly in
  reach (easiest while it rests on a flower; a miss startles the
  others nearby). Caught butterflies are a collection item — hidden
  in the inventory until the first catch, storable in a cabinet, not
  food — and the inventory detail releases one again, fluttering off
  where you stand. The meadow fills up again by streaming.
- **Distant islands:** the landmasses on the horizon are real coarse
  terrain, not silhouettes — five main islands (a tall cliff-bound
  mountain island, a dry ochre ridge island, a lush twin-peak island
  with a bay, a low meadow island and an old volcano) plus rocky
  satellite islets and sea stacks, a file each (`assets/models/horizon`). Each has its own irregular coastline
  with bays and headlands, beach or cliff shores with a foam line at
  the waterline, ridges, peaks and drainage gullies, forest canopy
  masses, meadow and dry patches, and grey/brown/ochre rock with strata
  and moss. An island is two draw calls and takes
  the same atmosphere haze and day/night light as the home island, so
  nearer islands keep their contrast while farther ones fade naturally
  into the horizon.

## Sea life, fishing and diving

Everything at the shore is life-size and clearly smaller than a
coconut: fish are 12–30 cm long, crabs 8–16 cm across the shell,
starfish 8–15 cm and shells 3–9 cm. Fish swim in schools (plus
singles) in the sea, lakes and deep river stretches, a few schools
stay in the shallows where one can wade (`shallows` in
`data/sea-life.js`), with tail
undulation, banking turns, depth variation and fleeing from the
player; they stay below the surface and out of the terrain. Crabs
walk sideways on eight animated legs along the beach and in the
shallows, pause, and scuttle away with raised claws when approached.
Starfish (orange, red, purple and gold variants with bumpy arms) and
shells (spiral and ridged bivalve variants) lie on sandy beaches,
rocky shores and the shallow seabed. On the beach a simple context
action ("Aufnehmen", key `E`) picks up shells, starfish and crabs.
Fish and crabs are food; starfish and shells are collectibles. All
four fit in a cabinet, and collected finds respawn over a few game
hours (persisted in the autosave).

The **fishing rod** ("Angel", 4 wood, tool-belt key `4`) is crafted
like the other tools and held with line guides, reel, line, bobber
and hook. Standing at a shore, rock or wreck edge facing water, the
tool is aimed like bow and spear: held, white dots show where the bobber
will land (the ring is red where the water is not deep enough), and letting
go casts it out along them, with splash and ripples.
Fish only bite on bait: digging with the shovel (or the trowel) in a
meadow sometimes turns up **earthworms** ("Regenwürmer", hidden in the
inventory until first found, storable in a cabinet), one hangs on the
hook by itself when you cast, and the fish that bites eats it.
Without a worm nothing bites, and the cast, the prompt and reeling in
all say so and where to dig. With bait the fish nibble first - the
bobber dips and wiggles in little tugs - and the bite chance per
waiting window depends on the fish actually visible near the bobber:
a visible school makes a bite much more likely, while empty-looking
water keeps a small, non-zero chance, so it pays to cast where fish
are showing. When the bobber dances, reel in quickly with `E` to land
the fish; reeling in early cancels and keeps the worm, a fish that
escapes takes it, and a caught fish scatters the nearby school for a
while. There is no percentage display, only subtle feedback about
the water.

Entering deep water automatically stows the equipped tool (axe,
shovel, hammer, rod or knife) back on the belt: the hand is empty,
the belt shows the hand, no tool action is available while swimming
or diving, and a cast rod is reeled in. The tool is never lost - it
is re-equipped when you wade back out, respawn on land, or load
ashore. Deliberately selecting another tool (or the bare hand) while
in the water only changes what will be equipped on land. The stowed
tool is part of the autosave, so loading a save made while swimming
keeps the hand empty until you reach land.

While swimming you can **dive**: hold `C` (or Ctrl, or the touch
"Tauchen" button) to go under and `Space` ("Auftauchen") to rise.
The camera follows underwater, where light nets play over rippled sand,
eelgrass and kelp (mud and pondweed in lakes and river pools), with rays and
bubbles; a breath meter (about 30 seconds) drains while your head is
under, warns when it runs low, and forces you up — staying under on
empty breath costs health. Underwater, the context action searches
the seabed: a starfish, shell, crab or fish visibly within reach is
collected with high probability, while searching bare seabed only
rarely turns up a hidden shell or starfish.

## Coconuts, wood, mushrooms and flowers

Gatherables grow where they belong. **Palms grow only near the
beach**: every palm stands in the low coastal band 3–75 m inland
from the sea shoreline and at most 7 m above sea level, in groves
along suitable beaches and leaning over the sand — never inland
among the broadleaf and pine forest, never on meadows, mountains,
the volcano, or lake and river shores deep inland (only a river
mouth inside the coastal band counts). The band is measured in
metres from the eroded coastline with its bays and headlands, so it
is the same width everywhere, and the broadleaf/pine
forest (detailed and streamed alike) starts behind it, so the
groves are not mixed into the forest at the beach either; high
cliff coasts keep their forest. Where an older island had a palm
inland, a local tree grows in its place instead, so forest density
does not collapse, and a felled inland palm from an old save never
regrows inland. Fallen **coconuts lie only directly under palm
crowns** (within the crown drip radius, a few metres from the
trunk) — never randomly on meadows or beaches away from palms. **Loose wood** lies beside standing trees on the forest
floor, weighted strongly by forest density, not in the middle of a
meadow. Both rules also apply to respawns and to nodes from older
save games, which relocate under palms / beside trees on load while
keeping their collected state and node indices.

**Mushrooms** grow only in dense forest — shaded, moist forest floor
with roots, moss and deadwood, never on meadows, beaches or
clearings. There are five life-size varieties (about 5–20 cm):
Steinpilz (porcini), Pfifferling (chanterelle), Parasol and
Täubling (russula) are edible and restore hunger, while the
unmistakable red **Fliegenpilz (fly agaric) is poisonous**: it can
be picked and stored, but it is never food and the inventory warns
about it. **Flowers** — Gänseblümchen, Mohnblume, Kornblume,
Hahnenfuß, Lavendel and Kleeblüte — grow in the meadow patches and
can be picked ("Pflücken", key `E`) like the mushrooms; picked
clumps disappear and regrow after a few game hours, persisted in
the autosave. Decorative short grass stays scenery, and butterflies keep
their meadow habitats whether flowers are picked or not.

**Fields of tall grass** cover open, gentle country, most of them near rivers
and lakes. Standing grass halves the walking speed and nobody can sprint in
it; a mown path is free. With the knife in hand, `E` mows a narrow swath, the
sickle (`9`) and the machete (via `Q`) wider ones that also yield grass
tufts; it grows back over four days and is kept in the save (optional field
`tallGrass`). Tools that mow have the ability `CutsGrass` (radius of a
stroke, stamina, yield); `tallGrass.cut()` returns the square metres that were cut.

## Stone and stone fields

Stone is deliberately abundant. On top of the original scattered
stone piles and boulders, geological stone fields are generated with
their own seeded RNG and appended after the original world generation,
so boulder ids and resource-node indices in older save games stay
valid. Each field is an elongated scree apron (biased downhill) mixing
small scree, medium rocks, several gatherable stone piles and
hammer-smashable boulders; field centres are scored by slope, height,
coastal and riverbank proximity, dryness and geology noise bands, so
they cluster at cliff feet, on mountain slopes, along river banks and
dry gorges and on rocky coasts instead of sprinkling evenly. Extra
lone boulders and stone piles follow the same rocky weighting between
the fields, and one field always lies inland from the starting beach.
Flower meadows, trails, the spawn beach and landmark clearings stay
clear, and every new collider keeps a corridor on the trails so
routes through cliff country remain traversable. Scree and medium
rocks are instanced in the chunk batcher; boulder groups are
distance-culled. Gathered piles and damaged/depleted boulders persist
in the autosave as before. On the normal island this adds 52 stone
fields with about 345 extra smashable boulders, roughly 1,030 extra
gatherable stone piles and about 3,850 scree/medium rocks on top of
the original stone — around three times as many boulders and stone
piles in total.
Both banks of every river and tributary are dressed along their whole
meandering course as well: extra reed clumps in the shallows and on the
wet bank edge where the water is calm (cuttable, regrowing like the
others), scree and medium rocks at the waterline, and hammer-smashable
boulders and gatherable stone piles on the dry bank above, more of them
where the reach is steep. Cluster noise leaves open stretches to drink,
fish and swim, and fords, log bridges, trails, the spawn and landmark
clearings stay free; the new clumps, boulders and piles are appended
after the original generation with their own seeded RNG, so the numbers
in older save games stay valid.

All visible stone shares one PBR-style rock surface, its fine structure from a
photo scan: boulders, medium rocks, scree, gatherable piles, stone
fields, cliffs, the stone circle, ruins, well, campfire ring and building
foundations. Multi-scale mineral grain, quartz veins and flecks, mica,
brown/ochre/rust staining, sedimentary strata, fractured blocks, cracks,
pale chipped edges and dark damp crevices are generated into albedo/height
and moss/lichen/slope maps at boot and sampled triplanar in world space, so
sculpted rocks need no UVs and cliffs match the boulders without stretching.
Per-stone seed tints keep neighbours from looking cloned while instancing is
preserved. Patchy moss follows an island environment map (moisture, forest
shade, river/lake/shore wetness, dry exposure) plus orientation, altitude,
base and crevices — forest and gorge rocks grow moss, exposed coastal and
high rocks stay mostly bare with sparse pale or ochre lichen. Roughness
varies with the surface, so damp crevices and wet bases keep a subtle sheen
while dry stone stays matte; texture resolution, anisotropy and shader
detail scale with the graphics quality tier.

At the foot of the mountains lies the great mine "Sankt Barbara" with the
abandoned settlement of its miners. A lorry can be ridden on its rails (`E`
in and out, forward and back to roll). The pickaxe, found in the smithy or
crafted from 2 wood and 2 metal parts, cuts ore out of the veins underground,
clears the fall of rock in the main gallery and breaks boulders twice as fast
as the hammer. The carbide lamp from the office takes the place of torches
(`T`) and never burns down.

In the western flank of the volcano a stone face marks the temple of fire.
Its mouth leads down to a hall with three fire bowls; lit in the order the
picture in the shrine above shows (with a torch or the lamp in hand), they
open the gate to the hall of lava. The heart of the fire mountain found there
keeps the night cold away for good. Lava is dangerous to be near, in the
crater, along its streams and in that hall alike: the screen frame glows
orange as with night cold, the heat costs health the closer one stands,
and touching the lava itself is death.

Single remains of the people of the sun stand in the woods: pillars, statues,
altars, gates and carved stones. The figures with an outstretched arm point to
the nearest temple.

Rare bonus materials hide in the rock: every successful hammer hit
on a boulder or on a mined rock face has about an 8% chance to also
yield one piece of a rare material, weighted by rarity - coal
(Kohle), quartz crystal (Quarzkristall), iron ore (Eisenerz),
copper ore (Kupfererz), sulfur (Schwefel) and, very rarely, a gold
nugget (Goldklumpen). The find is announced in German and entered
in the logbook; the item only appears in the inventory and cabinet
after its first find (discovery visibility, persisted in the
autosave and migrated from carried/stored counts). The test
starting kit never grants rare materials, hunted meat, bricks, charcoal,
bars or metal parts, so they
stay undiscovered until earned.

Rock faces can be mined directly: with the hammer equipped and
facing a sufficiently steep exposed mountain or cliff wall within
reach, `E` ("Felsen abbauen", also the touch action button) strikes
the wall for the usual 1-3 stone plus the same rare-material
chance. The terrain never deforms; instead crack marks appear at
the hit spot, deepening and branching with repeated hits, with
dust and chip feedback. Cracks persist in the autosave (bounded,
nearby spots merge) and survive reloads and streaming. After six
hits a spot is exhausted: it yields at most one stone and a much
reduced rare chance until it regenerates over game days (one hit
worth per day), so moving to another rock face pays off; the game
says so in German. Mining is refused on gentle slopes, through
buildings, caves, ruins and wrecks, on decks and vine rocks, and
while swimming or climbing; where a wall is also climbable, `G`
offers both actions.

## How to run

No build step and no dependencies to install. Open `index.html`
directly in a browser, or serve the folder with any static file
server, for example:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

A device with WebGL support is required. It runs on desktop and mobile.

### Build number

The small line at the bottom left shows the build number (count of commits)
and the time of the commit. A running game asks the server every few minutes
and offers to reload when it finds a higher number. A Git hook writes both into `assets/js/build-info.js` with every
commit; a merge keeps the higher of the two numbers. Enable it once per clone, otherwise your commits keep the old number:

```bash
git config core.hooksPath .githooks
```

## Tools and crafting

Test starting kit: you start with every tool on your belt (axe `1`,
shovel `2`, hammer `3`, fishing rod `4`, knife `5`, saw `6`, bow
`7`, spear `8`, sickle `9`, trowel, machete, bandsaw, hoe, scythe, net and pickaxe via `Q` cycling, the
inventory or tapping the belt), a full drinking vessel, and five of
every known stackable item (food, wood/stone, sea and forage finds,
birch bark, clay, clay pot, birch glue, reeds, sleep mat, torches,
branches, grass tufts, arrows). Rare bonus materials and hunted
meat are excluded so they remain undiscovered. Older save games are
migrated exactly once per kit (the `starterKit` and `expansionKit`
flags in the save): missing tools and the vessel are granted and
known items are topped up to at least five, never reducing larger
counts and never repeating on reload; materials reserved for a
queued tool or vessel craft are refunded.
Crafting replacements stays possible. The recipes below stay known
from the start (build menu, key `B`):

A felled or storm-fallen tree, and old deadwood, lie as a trunk that
is worked segment by segment with the axe or the saw (`E`): every
cut removes one visible segment (the trunk, its branches and its
collision capsule shorten; the crown goes first) and yields wood,
until only the stump remains. Holding `E` (the touch action button,
gamepad `B`) repeats work such as sawing, chopping, hammering and
gathering while a valid target of the same kind stays in reach with
the same tool; releasing, switching tools, opening a dialog or
walking stops it, and a denied repeat (exhausted, target gone)
latches off until the next press. The bow's hold-draw is unchanged. Segment count and yield scale with
tree size and species, and every tree and palm yields three times
the wood it used to (the saw and bandsaw bonus counts threefold
too: three and six extra wood per segment); the saw costs less
stamina than the axe. Remaining segments persist in the autosave
and across chunk streaming; the tree regrows after three days as
before, so the wood is finite.

| Item | Cost | Use |
| --- | --- | --- |
| Axe | 3 wood, 2 stone | Fell trees for wood |
| Shovel | 2 wood, 3 stone | Dig holes, or trenches after pressing `2` again (see **Trenches**). At a hole the action key opens a menu: put a fruit in and cover it (any tree fruit or nut grows into its own tree and bears after 3 to 6 days, berry bush after 2, palm on the beach after 6), dig deeper for groundwater — a small seep (max. 3 sips, slow refill) where the site is low and moist; beach seeps are salty, high dry ground usually stays dry — or fill the pit in again with the shovel ("Grube zuschütten", also for a seep, whose water is then lost). Digging is blocked where the pit footprint would overlap a stump, a lying trunk or deadwood, a standing trunk, a building, a rock or another pit, with the reason shown ("Hier ist ein Baumstumpf im Weg."); only re-digging right on a brown filled-in patch is allowed and replaces it. A pit from an old save that overlaps a stump becomes the brown patch on load. A filled-in pit leaves a permanent brown patch of loose earth with clods where it was: saved like a pit, no grass grows through it, and digging there again replaces the patch with a new pit. Planted pits can never be filled in |
| Hammer | 4 wood, 3 stone | Required for complex builds (bed, cabinet, well, building pieces); smashes large boulders (random 1–3 stone per hit, finite material by size) |
| Drinking vessel | 1 coconut, no tools | Fill at rivers, lakes, wells or seep pits (3 sips), drink on the go |
| Fishing rod (Angel) | 4 wood | Tool-belt key `4`; hold the tool button on a shore to aim (white dots, ring where the bobber lands), release to cast, with an earthworm as bait (dig meadows with the shovel), reel in with `E` when the bobber dances — without bait nothing bites, visible fish near the bobber raise the bite chance |
| Saw (Säge) | 1 wood, 2 stone | Tool-belt key `6`; cut lying trunks (felled, storm-fallen, deadwood) into segments, three extra wood per segment over the axe and less stamina |
| Knife (Messer) | 1 wood, 1 stone | Tool-belt key `5`; cut reeds along lakes and rivers (2 per clump, grows back after three days, a building material) and birch bark from living birches (white trunks with black marks, in groves on moist forest edges and near rivers and lakes). A birch gives a few strips depending on its age, the stripped patch shows on the trunk and regrows over three days; felling a birch yields only the bark still on it |
| Clay (Lehm) | found while digging | Digging a new pit or deepening one can turn up clay, most often in moist low ground near a river or lake, rarely on dry, steep or salty beach ground |
| Clay pot (Tongefäß) | 3 clay | Work vessel for rendering birch glue at a campfire — not a drinking vessel, and never consumed by it |
| Rope (Seil) | 4 grass tufts or 3 reeds | Tied into the crown of a tree (climb up, `G`): from then on that tree is climbed quickly by the rope and left even faster. Untied in the crown; also needed for the ladder and the well |
| Ladder (Leiter) | 3 wood, 4 branches, 2 ropes | A good five metres long. `G` at a tree leans it on your side of the trunk or takes it down again; twice as fast as bare hands, hardly any stamina, and one can rest on it. Above it the climb goes on by rope or trunk. It also leans on rock faces, where nobody slips off a ladder; at its upper end `G` sets the next one on top, up to the edge. If the tree falls, ladder and rope come back to you |
| Birch glue (Birkenkleber) | 2 birch bark + clay pot, at a campfire | Material rendered from bark in the clay pot over the fire; the job only progresses while you stay near the fire with the pot, and the build menu says what is missing (fire, pot or bark) |
| Bow (Bogen) | 3 branches, 2 reeds | Tool-belt key `7`; hold `E` to draw and aim from behind the figure — a white line shows the flight path and landing point — release to loose the arrow along it, `Esc` lowers the bow. Arrows can hit wildlife (it flees; deer and boar take two hits) and visible fish in the water, stick in ground and trees and are picked back up; hunted animals yield meat (Fleisch, food) |
| Spear (Speer) | 2 branches, 1 stone | Tool-belt key `8`; `E` thrusts at nearby wildlife; otherwise holding `E` winds up the throw with a white flight-path line and landing ring, releasing throws along it - it sticks where it lands and is picked up again with `E` (persisted) |
| Sickle (Sichel) | 1 branch, 2 stone | Tool-belt key `9`; cuts reeds faster with better yield (+1 reed, +1 grass tuft) and cuts tall grass |
| Trowel (Handschaufel) | 1 branch, 1 stone | Via `Q`/inventory/belt; small digging for clay and forage at low stamina - it cannot replace the shovel for pits and wells |
| Machete | 1 branch, 3 stone | Via `Q`/inventory/belt; cuts a path through tall grass (grass tufts, sometimes a branch) and prunes branches off living trees (6 branches, limited per tree, crown visibly thins, regrows over days, persisted) without felling them |
| Branches (Äste) | pruned / tall grass | Material for bow, spear, sickle, trowel, machete and arrows |
| Grass tufts (Grasbüschel) | sickle/machete, tall grass | Arrow fletching material |
| Arrows (Pfeile) | 1 branch + 1 stone + 1 grass tuft, yields 3 | Ammunition for the bow |
| Hoe (Hacke) | 2 wood, 2 stone | Via `Q`/inventory/belt; `E` tills a meadow cell into a field, `E` again sows one grain. Wild grain grows in meadow patches and grain also lies in old jars; a sown cell ripens over days and yields more grain than was sown. Fields, growth and wild-grain regrowth persist in the save; older saves receive hoe, scythe and grain once via the farming kit |
| Scythe (Sense) | 3 wood, 2 stone | Via `Q`/inventory/belt; `E` harvests ripe grain over a wide sweep (several cells at once, the sickle takes fewer) and mows tall grass wider than sickle or machete |
| Landing net (Kescher) | 2 branches, 3 grass tufts | Via `Q`/inventory/belt; `E` claps it over a frog, a butterfly or a fish within 2.6 m. Fish are caught from the bank or wading, down to 1 m under the surface and without bait; every stroke drives the school off for a moment, and while swimming the net is put away like every tool. Frogs live where water lilies float: calm, shallow fresh water near the bank of slow lowland rivers and lakes. They hop, swim and croak at dusk, notice whoever walks or runs up to them and dive away; crouching (`C`) gets close enough. A caught frog is food and comes back after a day; a caught butterfly joins the collection in the inventory and can be released there |
| Grain (Körner) | wild grain, fields, old jars | Seed for tilled fields (one grain per cell, several back at harvest); storable in a cabinet. Grind 3 grain into flour anywhere; bake bread from 2 flour at a campfire (hunger +45), storable in a cabinet |
| Bandsaw (Bandsäge) | 3 wood, 2 branches, 2 iron ore | Via `Q`/inventory/belt; the only tool that fells ancient giant trees (see below) and the most efficient on lying trunks (+6 wood per segment, least stamina) |
| Bricks (Ziegel) | 2 clay + 1 wood, charcoal or coal, at a furnace, yields 2 (3 with charcoal) | Fired in the Schmelzofen (wood is used before charcoal and rare coal); the job only progresses while you stay near the furnace, which glows while firing and stays hot for a while. Building material for stone-tier foundations and walls; hidden in the inventory until first fired, storable in a cabinet |
| Charcoal (Holzkohle) | 3 wood, at a kiln, yields 2 | Carbonised slowly in the Köhlerei under a smoking earth mound; the hot fuel for furnace (one extra brick) and forge. Hidden until first made, storable in a cabinet |
| Iron bar (Eisenbarren) / copper bar (Kupferbarren) | 2 iron ore / 2 copper ore + 1 charcoal or coal, at a forge | Smelted in the Schmiede; wood alone is not hot enough, so charcoal or mined coal is required and rare ores stay rare. Hidden until first smelted |
| Metal parts (Metallteile) | 1 iron bar + 1 copper bar, at a forge, yields 4 | Forged at the anvil; fittings for stone-tier doors, floors and stairs in modular building. Hidden until first forged |
| Grilled food (Grillfisch, Braten, Gegrillter Krebs, Gegrillte Froschschenkel) | 1 raw piece, at a campfire | Turns on a stick over the fire and browns while the job runs; progresses only near the fire. Hunger: fish 48 (raw 36), meat 56 (42), crab 34 (24), frog 26 (16). Storable in a cabinet |
| Pan (Pfanne) | 1 iron bar + 1 branch, at a forge | Never used up. Every player starts with one, older saves get one once |
| Pan dishes (Bratfisch, Steak, Gebratener Krebs, Gebratene Froschschenkel) | 2 raw pieces + pan, at a campfire, yields 2 | Fried in the pan at the edge of the fire. Hunger: fish 55, meat 65, crab 40, frog 32 |
| Island pan (Inselpfanne) | 1 fish, 1 meat, 1 porcini + pan, at a campfire, yields 2 | Hunger 80, the best meal on the island |
| Smoked fish / meat / crab (Geräucherter Fisch / Geräuchertes Fleisch / Geräucherter Krebs) | 2 raw fish, meat or crab + 1 wood or charcoal, at a smokehouse, yields 2 | Hung in the Räucherkammer over wood or charcoal smoke; the job only progresses while you stay near the smokehouse, which smokes and glows while working. Smoked food restores far more hunger than the same piece raw (fish 58 instead of 36, meat 68 instead of 42, crab 42 instead of 24) and keeps as a reserve in a cabinet; hidden in the inventory until first smoked |
| Fish trap (Fischreuse) | 4 branches, 4 reeds | Woven basket with funnel mouth, stake and red-and-white buoy. Lay it in shallow sea, river or lake water (inventory action, empty hand + `E` facing the water, or `G`); it then fishes passively over game time - faster where fish are visible, sea traps also catch crab - up to 4 pieces, sleeping included. `E` empties it, `G` repairs the weave (2 reeds, 1 branch) or packs it back up; every emptying and every day soaking wears it, and a worn-out trap catches nothing until repaired. Traps, catch and wear persist in the save and show on the map |
| Salt (Salz) | seawater + 1 wood or charcoal, at a salt pan near the sea, yields 2 | Boiled down in the Salzsiedepfanne; the job only progresses while you stay near the pan and the sea, which steams and glows while boiling. Hidden until first boiled, storable in a cabinet |
| Salted fish / meat (Gesalzener Fisch / Gesalzenes Fleisch) | 2 raw fish or meat + 1 salt, yields 2 | Rubbed with salt anywhere (supplies tab, or `G` at the salt pan). Far more filling than raw (fish 52 instead of 36, meat 62 instead of 42) and keeps as a cabinet reserve, but makes you thirsty; hidden until first salted |
| Torch (Fackel) | 1 birch glue + 1 wood, yields 2 | Crafted ahead of time in the supplies tab (queueable like the other small recipes, storable in a cabinet); `T` lights one crafted torch and consumes it, it burns for five minutes and goes out in water or while sleeping. With none carried, `T` and the dark hint say how to make more instead of burning a piece of wood directly |

Tall-grass patches grow on open meadows: walking through them is
slowed to about half speed (the game says why), until a sickle, machete or scythe cuts a path through the patch, yielding grass tufts (and
sometimes a branch with the machete). The scythe mows the widest swath. Cut patches stay short for
three game days, then regrow; the cut state persists in the
autosave. Branches are their own stackable material, pruned from
living trees with the machete a limited number of times per tree.

Ancient giant trees - the rare ~55 m deciduous and ~65 m pine
class and the landmark giants - cannot be felled with the axe, the
normal saw or the machete: trying gives a clear German message
that the trunk is far too thick and the bandsaw is required, with
no damage and no stamina spent. Only the bandsaw (via `Q`,
inventory or belt tap; crafted from 3 wood, 2 branches and 2 iron
ore, and part of the test starting kit with a one-time migration)
cuts through, pass by pass with a longer animation, heavy stamina
cost, sawdust and a visible notch deepening in the trunk. The
giant then falls normally, leaving stump and lying trunk whose
segments yield scaled wood, most efficiently with the bandsaw.
Normal trees stay axe-fellable as before.

## Building

| Building | Cost | Notes |
| --- | --- | --- |
| Campfire | 5 wood, 3 stone | Warmth at night; layered shader flames with a white-yellow core, orange tongues and deep red edges lean with the weather wind over a glowing ember bed with charred log ends, sparks and smoke drift downwind |
| Reed mat (Schilfmatte) | 6 reeds | Sleep/rest by day or night, with a choice of sleep duration. `G` rolls it up into the inventory, from where it can be laid out again or stored in a cabinet |
| Bed | 10 wood | Hammer required; best rest |
| Chest (Kiste) | 6 wood | No hammer needed; like the cabinet, but small: 12 compartments, its own contents, a lid that opens with `E`, tools and weapons included. Outdoors or on a floor |
| Cabinet (Schrank) | 12 wood | Hammer required; storage with 24 compartments (up to 20 per stack), each cabinet has its own contents. Tools and weapons can be stored too: each takes a whole compartment, leaves the tool belt (and the hand) and returns to the belt when taken out; a spare stays stored while the same tool is already on the belt, and crafting a replacement while one is stored is allowed. The belt slot and the inventory entry say where a stored tool lies |
| Well | 12 stone, 1 rope | Hammer and shovel required; drink and fill your vessel without limit (a dug seep holds only a few sips) |
| Furnace (Schmelzofen) | 10 stone, 2 clay | Hammer required; stone dome with clay-lined mouth and chimney. `E` at the furnace fires bricks (2 clay + 1 wood, charcoal or coal = 2 bricks, 3 with charcoal); it glows and warms while hot, and its remaining heat persists in the save |
| Charcoal kiln (Köhlerei) | 8 wood, 4 stone, 2 clay | Hammer required; earth mound over a wood stack with stone ring and smoke hole. `E` carbonises 3 wood into 2 charcoal over time, with rising smoke and glowing vents; heat persists in the save |
| Forge (Schmiede) | 8 stone, 6 wood, 4 clay | Hammer required; stone hearth with hood and chimney, bellows that pump while hot, anvil on a stump and quench barrel. `E` opens the supplies recipes: smelt iron/copper ore with charcoal or coal into bars and forge metal parts; heat persists in the save |
| Smokehouse (Räucherofen) | 6 stone, 6 wood, 3 clay | Hammer required; stone firebox under a slatted wooden smoking chamber with pitched roof, chimney and fish, meat and crab hanging from a rod in the open front. `E` opens the supplies recipes: smoke 2 raw fish, meat or crab with 1 wood or charcoal into 2 smoked pieces, far more filling than raw and storable in a cabinet; smoke rises and the firebox glows while smoking, heat persists in the save |

| Salt pan (Salzsiedepfanne) | 6 stone, 4 clay, 2 wood | Hammer required; wide clay-lined pan with brine surface and salt crust over its own stone firebox, bucket and log pile beside it. Build it near the sea: `E` boils seawater with 1 wood or charcoal into 2 salt (inland there is no seawater and the recipe says so); steam rises and the firebox glows while boiling, heat persists in the save |

Building placement rejects cliff faces, water and trees in the
footprint; building clears streamed forest from the plot.

## Modular building

Houses are put together piece by piece; the ready-made hut and house are gone
from the menu, those in older saves stay usable. A building with a roof keeps
warm at night, counts for the goal, shows on the map, and is where one wakes
after fainting if it is the nearest place. Press `3` twice (or tap the hammer twice, or open the tab "Bauen"
in the build menu), choose material and piece, look at the spot and place it
with `E`. The preview is green where the piece fits and red where it does
not, with the reason below it. The set of pieces, their rules, texts and
models are the game's own.

| Piece | Branches and reed | Boards | Stone and bricks | Rule |
| --- | --- | --- | --- | --- |
| Fundament | 3 wood | 4 wood, 1 stone | 5 stone, 2 bricks | First piece of a base, then edge to edge |
| Wand / Fensterwand, Türrahmen | 2 wood | 3 wood | 2 stone, 2 bricks / 1 wood, 1 stone, 2 bricks | On the edge of a foundation or floor, or on a wall below; they bear |
| Tür | 1 wood, 1 reed | 3 wood | 2 wood, 1 metal part | In a door frame; `E` opens and closes it |
| Halbe Wand | 1 wood | 2 wood | 2 stone | Parapet, bears nothing |
| Boden | 2 wood | 3 wood | 2 wood, 1 stone, 1 metal part | On a bearing wall, or one cell away from such a floor |
| Treppe | 3 wood | 4 wood | 3 stone, 1 metal part | On a floor, with an opening above |
| Stufen | 2 wood | 3 wood | 3 stone | Outside, from the ground to a foundation |
| Dach, Dachecke | 1 wood, 2 reed | 3 wood | 2 wood, 2 clay | Like a floor; slopes rise towards the ridge |
| Giebel | 1 wood, 1 reed | 2 wood | 1 wood, 1 clay | Closes the side of a roof |

- The first foundation sets position, height and direction of the grid (cells
  of 3 m, storeys of 3 m, up to five levels). Posts, boards or masonry close
  the gap to uneven ground, up to a drop of 3 m; steeper ground, deep water,
  trees, rocks and other buildings refuse it.
- With the hammer in hand, `E` on a finished piece opens its menu: upgrade to
  the next material (its price less half of the old piece) or demolish (half
  of the material comes back). A piece that still carries something cannot be
  removed; the menu names what rests on it.
- Pieces are paid for when they are finished, after a few hammer strokes.
- A roof or floor above keeps the rain off and shelters sleep. Mat, bed and
  cabinet can stand on foundations and floors, on every storey.
- Saved in the optional field `bases`; furniture on a floor carries its height
  as an additional last entry. Saves without them load as before.

## Crafting queue and construction

Hand crafting works Factorio-style: small items (tools and the
drinking vessel) can be queued one after another and are produced
sequentially, with a progress bar and queue on the left, clearly
above the slim tool belt.
Materials are reserved when an item is queued and refunded when it
is cancelled. Tools are unique on the belt, so an owned or queued
tool cannot be queued again. Completing a job refreshes the progress
panel at once, so the last job never leaves a stale bar behind (a
rope apparently stuck at 97 % / noch 1 s); a job waiting for its
workplace keeps saying so in the progress line, not only when the
panel is rebuilt.

Large placed builds cannot be queued: only one construction site at
a time. Its real shape is shown transparent, already while choosing
the spot (red where it cannot stand); it gets more solid with
progress and becomes usable when complete; starting another large
build meanwhile is blocked, and cancelling refunds the materials.
Queue, progress and the active site are part of the autosave.

## Interface

Health, stamina and (in the water) air are bars side by side at the top left, without numbers
or paper behind them; hunger and thirst are round tokens below (`.need`), whose pencil line shows
what is left (`--level`, set in `game-hud.js`). The numbers are in the inventory.

The HUD follows a Factorio-style layout, and its panels never
overlap: vitals, clock, minimap, the multiplayer room/chat
panel, the icon rail, messages and the crafting progress stack in
flow in a left column (`#hudLeft` in `index.html`), so whatever grows
- chat lines, a longer craft queue -
pushes the panels below it or scrolls inside its own slot. On wide
screens the small map is a round one in a leather ring at the top right (north on top,
the four directions and a red arrow to the waypoint on the ring, a light cone for the
camera) with the clock below it, build, inventory and logbook stand beside the map as on a phone, the centre messages (warning,
toast, save note) use fixed slots with reserved heights
between the column and the map, and the prompt stands
right of the column above the tool belt; under 900 px wide they join
the column instead. Phones always show the landscape picture, turned when held upright (`landscape.js`), and
one block for both lays it out like the desktop: the map at the top right with
build, inventory, logbook and gear (there is no Esc) beside it, below them the room/chat panel, and the crafting progress
under the vitals. For the right thumb there are the four buttons A, B, X and Y (`four-buttons.js`), the same as on a
gamepad, for which they show on every screen. All are round leather (`button.webp`, drawings: `LeatherIcons` in `tool-icons.js`). FPS and build
info stack in the bottom-left corner, and the tool belt is capped so
it never grows under them. While the leather dialog is
open, the HUD goes and only messages stay on its lower edge. The slim bar at the bottom
shows only your hand and tools (keys `0`-`9`, `Q` cycles on to the
trowel and machete; the belt scrolls so the equipped tool stays
visible on narrow screens); food and resources live in the
inventory (key `I`), a Factorio-style grid with category tabs -
Alle (all), Nahrung (food), Materialien (materials), Werkzeuge
(tools), Baustoffe (building materials), Sonstiges (other) - with
icons, counts, empty slots and per-item actions (eat, equip,
drink/fill, craft). Items lie on chips of paper as on the tool belt and keep their
real colours. Items never found yet (rare bonus materials,
hunted meat) have no slot at all until their first find, then stay
visible even at zero count; the same discovery rule applies to the
cabinet panel. The icon rail
opens the build menu (`B`), the inventory (`I`) and
opens the logbook ("Logbuch", `L`). There is no permanent side task
list any more: the logbook is a page of the dialog with three tabs -
"Aufgaben" (current and completed objectives with progress),
"Entdeckungen" (discovered places, finds, recipes and milestones,
each with the game day and season it happened on; entries an older
save had already earned are backfilled without a day) and "Notizen"
(the player's own editable notes). Notes and discoveries persist in
the autosave; objective progress is derived from the game state, so
migrating an old save (which only stored the old panel's visibility)
loses nothing. `L`, `Esc` or the close button leave the logbook, it
is one dialog at a time like the others, and typing in the notes
never triggers game shortcuts or movement.
The build menu has category tabs: Werkzeuge (tools), Bauen
(pieces of houses), Möbel (furniture) and Versorgung (supplies). The left page
lists what there is, the right page shows the chosen entry: what it needs,
what of it is there, how long it takes. For fire, mat, chest and the like the
book then closes and a ghost in the world shows the place; `E` or the button
builds it there, `Esc` stops. Clickable
shortcut buttons are shown on touch devices only; on desktop the keys are
listed in the help behind the `?` button. A discreet FPS counter in the
bottom-left corner (below the touch joystick, clear of the tool belt)
shows the frame rate averaged over half-second windows.

## Controls

| Input | Action |
| --- | --- |
| W A S D / arrow keys | Move |
| Drag mouse | Look around |
| Middle mouse button | Capture the mouse to look around without holding a button; again or Esc releases it. Dialogs release it while they are open |
| Left click | Uses the tool in the hand (`S.toolAction`), from where the player stands: fell, dig, smash, mine, cut, mow, till, cast and reel in, place a part; with an empty hand it does what E does. Held it repeats the work, dragging looks around instead. Bow and spear: a click draws and looses, holding aims |
| Mouse wheel | Camera distance (starts at 6.7 m, nearest 4 m); all the way in: first-person view |
| Gamepad | Left stick move as seen from the camera, which turns along in curves (pulled back, the figure runs towards it); right stick look (goes before the turning along, which returns 3 s after the last use), A jump, B interact and collect in one (E and F), X changes what the tool does (G), Y crouch; what they do in the water, climbing, building and aiming stands in `data/four-buttons.js`. On a phone a choice (a tree, a pit, a bed, a piece of the base) stands on A, X and Y instead of in its panel, B leaves it and the dots turn its pages; with a gamepad it is the leather panel. The left stick pressed puts sit down, eat and torch on the same four; Select (View) opens and closes the map; LT run while held, RT use the tool (bow, spear and rod: hold to aim, let go to loose), LB/RB cycle tools; autofocuses like keys and touch. In menus: left stick or cross go from button to button, A chooses, B leads back, LB/RB pages, LT/RT tabs, right stick scrolls; on the map both sticks move it under the red dot in the middle, A sets the waypoint there, X deletes it, LT/RT zoom, Y jumps to the waypoint (debug mode); text fields and key bindings need a keyboard |
| E | Interact with what is there (`S.nearAction`; collecting is F, see below), stepping up to it: drink, open doors, cabinet or chest, climb, shake an apple tree, sleep (at a mat, bed, hut or house it opens the sleep-duration dialog, by day or night), cook, craft at furnace, kiln, forge, smokehouse and salt pan, sow, butcher, lay a fish trap in shallow water with an empty hand, search the seabed while diving; on a palm it harvests coconuts in the crown and never slides down. One thing to do is done at once, more open a choice (number keys choose, Esc leaves): at a tree climb, shake, lean a ladder, take the axe; at a dug hole the pit menu. Where the world offers nothing, E uses the tool, so that one can play without a mouse; at the water line and net go before drinking (`PlayerActions.yieldsTo`) |
| G | Changes what the tool does: the shovel goes on from hole to trench to heap of earth (dots on the belt), the hammer opens the parts; while placing it turns the part. Up on a tree, rope or ladder it opens the choice: harvesting (palms), deliberately sliding down, the next ladder, tying or untying a rope. A tool says so itself with `modes()` and `again()` in `tool.js` |
| S / arrow down (while climbing) | Climb down slowly; on a palm this, G, or the touch descend button is the way down, never E |
| F | Collect, apart from interacting: pick up what lies around — ground wood, stone, coconuts and berries, mushrooms, flowers and herbs, shells, starfish, crabs and fish at the shore, fallen apples, arrows and the spear taken back, finds and relics taken along, and empty a fish trap that caught something. E and the left mouse button never collect, F never interacts; both keys are rebindable in the settings. Eating happens in the inventory, or with "Eat" among the more actions of touch and gamepad |
| T | Light or put out a crafted torch (consumes 1 torch from the inventory, burns five minutes; torches are made from 1 birch glue + 1 wood = 2 torches) |
| R | Drink from / fill the coconut vessel |
| X | Lie down / stand up (fast stamina recovery) |
| B | Build & crafting menu (tabs: Werkzeuge, Bauen, Möbel, Versorgung) |
| 3 (hammer already in hand) | Choose a building piece; then `E` places it, `R` turns it, `B` chooses another, Esc ends placing |
| I | Inventory grid (open/close; Esc also closes) |
| L | Open/close the logbook (Aufgaben / Entdeckungen / Notizen; Esc also closes) |
| 0 / 1 / 2 / 3 / 4 / 5 / 6 / 7 / 8 / 9 | Hand (no tool) / equip axe / shovel / hammer / fishing rod / knife / saw / bow / spear / sickle; trowel, machete, bandsaw, hoe, scythe, net and pickaxe via `Q`, inventory or belt tap |
| C | Crouch and sneak on land (again or Space stands up); hold to dive while swimming (Space rises; watch your breath) |
| V | Look through the eyes of the figure and back; zooming all the way in does the same. Happens by itself in huts, caves and where rock leaves the camera no room |
| H | Lie down and crawl (again or Space stands up); animals notice a low player much later, tall grass hides them further |
| Q | Cycle owned tools (reaches trowel, machete, bandsaw, hoe, scythe, net and pickaxe) |
| 1–9 (in build menu) | Choose an entry of the list; E or Enter builds it |
| M | Island map, drawn in ink: coast, slopes, trees, rivers and the places found so far (wheel or pinch zoom, dragging moves it; click/tap sets or moves the single waypoint, tapping the marker or "Wegpunkt löschen" clears it, ✕/M/Esc closes without a stray tap closing it). The waypoint persists in the autosave, shows as a pin on the map, and the HUD shows a direction arrow relative to the camera heading plus the distance in metres, with an arrived state within 8 m |
| ? | Help dialog with all controls (also in the settings; Esc closes) |
| Shift | Sprint (uses stamina) |
| Space | Jump; at walking pace you land on stones, stumps and lying trunks up to about 1.2 m, a sprint carries you across; in front of a ledge (up to about 2.9 m) you grab its edge and pull yourself up |

On touch devices: virtual joystick (bottom left) to move, pulled beyond its rim to run (`joystick` in `data/display.js`), swipe to look
around, tap the tool belt (folded up to the tool in the hand) to open it, swipe along it and tap hand/tools, use the icon rail beside the map
for building, inventory and the plan panel, and the on-screen shortcut
buttons (right) for jumping, the context action (which also collects), the choice and crouching;
while swimming, extra "Tauchen"/"Auftauchen" buttons dive and rise, and
while a building piece is chosen, "Bauen", "Drehen", "Anderes Teil" and
"Fertig" take their place; while climbing a trunk a "Hinunterrutschen" button (plus "Auswahl")
appears, so the context action on a palm stays "Kokosnüsse ernten".
Crafting progress sits on the left above the joystick and tool belt.

## Architecture

### Principles

Every change has to keep to these three rules.

1. **Everything is localized, always.** Whatever the player reads is in both
   `assets/js/lang/de.js` and `en.js` from the first commit on: names, messages, buttons,
   signs, notes, and the news with their `en` text. Texts are whole sentences with
   placeholders, never put together from pieces in the code, and no text is written into
   the code or a model file.
2. **What can be seen is a file, not code.** Models, scenes and their parts are glTF files
   (`.glb`) that Blender opens and writes: single objects in `assets/models/`, places in
   `assets/scenes/`. A new object starts as such a file. The code may only shape
   what depends on its surroundings (ground, cliffs, rivers) and
   effects such as fire, smoke, rain and water.
3. **The game stays easy to mod: engine and content are kept apart.** The engine knows how
   things work, the content says what there is. Content is `assets/js/data/`, `assets/js/lang/`,
   `assets/js/entities/`, `assets/js/pieces/`, `assets/js/tools/`, `assets/js/items/`,
   `assets/js/animals/`, `assets/js/wilds/`, `assets/js/sites/`, `assets/js/fixtures/`, `assets/js/goals/`, `assets/js/relics/`,
   `assets/models/` and `assets/scenes/`, and each can be maintained without the engine, also by
   hand with a text editor or Blender. So numbers, names and lists belong in the
   data tables and not in the code; the engine asks for properties of a thing and does
   not check for a certain id; formats are plain, and explained at the head of the
   table or in the README of the folder; tests name the wrong entry when a table has a mistake.
   A thing in the world is a class (`Entity`) with a list of what it can do (`Ability`); it is
   checked when the game loads, and what is wrong with it is said by thing, field and value.

Not all of the code is there yet; what is missing is in `TODO.md` under "Code structure and
tests" and "World and objects as data". Code that breaks a rule is moved over when it is
worked on, and new code does not add to it.

### Parts

Logic and presentation are separated; domain code has no DOM or
Three.js dependency and can be tested in Node.

- `index.html` — markup, styles and HUD shell; its texts are
  named by `data-text` attributes and come from `lang/`
- `assets/js/data/` — numbers and lists as plain tables; what the fields mean is explained at the
  top of each file. `items.js` is only the order in the inventory, in the building book and for eating
- `assets/js/items/` — everything that can be carried and stacked, one class each, several to a file:
  `fruit.js`, `mushrooms.js`, `flowers.js`, `catch.js`, `materials.js`, `ores.js`, `crafted.js`, `smelted.js`,
  `grain.js`, `preserved.js`, `dishes.js`. What it is made of is there, too. A new item needs such a class, its
  texts under `items.<id>` (and `recipes.<id>`) in every language and an icon in `inventory-panel.js`; a new
  file also a line in `index.html` and `catalogs.js`
- `assets/js/wilds/` — what grows and lies on the island by itself and can be gathered: `mushrooms.js`, `flowers.js`,
  `shore.js` (shells, starfish), `piles.js` (coconuts, berries, wood, stones), `stands.js` (reeds, grain, grass) and the trees: `trees-leafy.js`, `trees-conifers.js`, `trees-palms.js`, `trees-fruit.js`, rocks and ore: `stones.js`, old trunks: `trunks.js`. One class each: its models, how often it is
  met, how large it gets, which item it gives and when there is another. A new one is such a class at the end of its file; the item it gives is one of `items/`
- `assets/js/wild.js` — `Wild`, an `Entity` of which there are too many to make one each, and what they can do:
  `GrowsInWoods`, `GrowsInMeadows` (both a `Patch`, strewn by `forage.js`), `LiesAtShore` (by `sea-life.js`), `Gives`.
  How a wood, a meadow or a beach has to be and how many of all kinds are there is in `data/finds.js`
- `assets/js/abilities/piles.js` — what piles can do: how one is laid (`FallenFruit`, `BerryBush`, `Branches`,
  `LooseStones`, each a `Pile`), `Shatters` under the hammer, `Burns` in the lava. Laid by `resource-nodes.js` where the
  list of the island says
- `assets/js/abilities/stands.js` — what stands close together and is cut: `InClumps` (reeds; `reeds.js` remembers
  what is cut), `OnFields` and `GrowsWild` (grain; `farming.js`), `CoversMeadows` (grass, one height for the whole
  island; `tall-grass.js`). A class holds the rules of a kind, how much it gives and when it is back; no plant is ever
  made one by one. More kinds share the places by `share`; an item with `Seed({ grows })` is what a crop is sown with.
  What the game says about them is under `wilds.<id>` in `lang/`; the sentences of knife and sickle still speak of reeds
- `assets/js/abilities/trees.js` — what trees can do. How one is built: `Broadleaf` and `Conifer` (the forest; each with one
  or more forms, colours and what they like and shun), `PalmShape`, `OrchardShape`, all of them a `TreeShape`, and `WholeTree`
  (a file with whole trees instead of parts put together).
  Where: `OnBeach`, `OnSavanna`. What it gives: `Timber`, `Peels` (bark), `BearsFruit`, `HangsFruit`, `Shaken`, `PickedInCrown`.
  A tree is a plain entry with the `kind` of its class; `treeCan(tree, Peels)` asks for what it can do, and no file asks
  whether it is a birch. A new kind of the forest takes places from the others: they become another kind, but no tree moves
- `assets/js/abilities/stones.js` — `Boulder` (stands alone), `LooseRock` (all the smaller ones), `Crumbles` (blows by size,
  pieces of each blow), `Vein` (ore in the wall of a mine). Classes in `wilds/stones.js`; which item comes out says `Gives`.
  A scene marks a vein by its item (`vein: "coal"`); the kind that gives this item is taken
- `assets/js/abilities/trunks.js` — trunks that fell long ago: `LiesInWoods`, `LiesUnderPalms`, `OldTrunk` (size, wood, its
  name in save games), `WitheredCrown`. Classes in `wilds/trunks.js`, placed and drawn by `deadwood.js`
- `assets/js/item.js` — `Item`, an `Entity` of which only the number is known, and what items can do:
  `Recipe` (cost, fuel, place, yield), `Food`, `Poisonous`, `Gathered`, `Rare`, `Secret`, `Counts`, `Bait`, `Seed`,
  `Lasting`, `InBook`, and one button in the inventory: `GivesLight`, `LaysOut`, `LaysInWater`, `LeansOn`, `FliesOff`.
  The game never asks for the earthworm, but `Items.carried(S, Bait)`: what one has that can be put on the hook
- `assets/js/entities/` — the things in the world, one class per file: `mat.js`, `bed.js`,
  `chest.js`, `cabinet.js`, `campfire.js`, `well.js`, `fish-trap.js`,
  `hut.js`, `house.js` and the workshops `furnace.js`, `kiln.js`, `forge.js`, `smokehouse.js`, `salt-pan.js`,
  and `hole.js`, what the shovel digs.
  A class says its name, its model and what it can do with which numbers. A new thing
  needs such a file (also in `index.html` and `catalogs.js`), a model and its texts under
  `buildings.<id>` in every language. So far everything that is built; the others follow (`TODO.md`)
- `assets/js/pieces/` — the same for the pieces of a base: `foundation.js`, `wall.js`, `window.js`,
  `doorway.js`, `door.js`, `half-wall.js`, `floor.js`, `stairs.js`, `steps.js`, `roof.js`, `roof-corner.js`, `gable.js`.
  A new piece needs such a file (also in `index.html` and `catalogs.js`), a model in all three
  materials and its texts under `pieces.<id>`. Its `number` is its name in the save game and must never change
- `assets/js/piece.js` — `Piece`, an `Entity` that stands on the grid of a base, the measures of
  that grid, and what pieces can do. Where one belongs and what holds it is one of the slots
  `Founds`, `OnWalls`, `OnDeck`, `OnEdge`, `UnderRoof`, `InFrame`, `ToEdge`; the others are `PartPlan`,
  `Bears`, `Deck`, `Frame`, `EitherWay`, `Posts`, `Blocks`, `Footing`, `Rises`, `Flight`, `Slopes`, `FillsGable`, `Swings`
- `assets/js/tools/` — the same for the tools and weapons: `axe.js`, `shovel.js`, `hammer.js`, `rod.js`,
  `knife.js`, `saw.js`, `bow.js`, `spear.js`, `sickle.js`, `trowel.js`, `machete.js`, `bandsaw.js`, `hoe.js`, `scythe.js`,
  `net.js`, `pickaxe.js`. Their order in `index.html` and `catalogs.js` is the order of the belt. A new tool needs such
  a file, a model in `assets/models/tools`, the objects `hold-<id>` and `stow-<id>` in the file of the figure, an icon in
  `tool-icons.js` and its texts under `tools.<id>`
- `assets/js/tool.js` — `Tool`, an `Entity` for the hand, and what tools can do: `Craft` (what it costs), `Fells`,
  `CutsLogs`, `Prunes`, `TakesBark`, `Breaks`, `Mines`, `Builds`, `Digs`, `DigsLittle`, `Tills`, `Reaps`, `CutsGrass`,
  `CutsReed`, `Nets`, `Butchers`, `CastsLine`, `Shoots`, `Throws`. The game never asks for the axe, but
  `Tools.held(S, Fells)`: what is in the hand that fells trees; `Tools.choose` also looks on the belt
- `assets/js/animals/` — the same for the animals: `iguana.js`, `boar.js`, `monkey.js`, `deer.js`, `horse.js`,
  `macaw.js`, `shark.js`, `manta.js`, `turtle.js`. How many live together, where, how fast and shy they are, how they
  call, how much they endure. A new animal needs such a file (also in `index.html` and `catalogs.js`), a model with
  bones in `assets/models/animals` and its texts under `animals.<id>`. On land the order counts: the first that fits
  a spot is asked first. The `mark` of one with places of its own is its name in the save game and must never change
- `assets/js/animal.js` — `Animal`, an `Entity` that belongs to a herd, and what animals can do: `Herd`, `Family`,
  `Coats`, `LivesOnLand`, `LivesInSea`, `LivesOverWoods`, `LivesOnMeadows`, `Voice`, `Hooves`, `Noted`, `Health`, `Meat`,
  `LeavesCarcass`, `ShiesAway`. In `abilities/`: `bodies.js` (`SolidBody`: its shape in parts with heights;
  it goes through no tree, animal or player, and the player not through it), `roams.js` (`Roams`: grazes, wanders, looks up, flees; `Drinks`;
  `MovesOn`), `swims.js` (`Swims`, `Undulates`, `BeatsWings`, `Paddles`), `circles.js` (`Circles`: birds over the trees)
  and `walks.js` (`Walks`: legs, head and tail). One ability decides, others read what the animal does and move its bones
- `assets/js/abilities/swarms.js` — small animals that come in swarms (`fish.js`, `crab.js`, `butterfly.js`, `frog.js`,
  `songbird.js` in `animals/`): `Schools`, `Scuttles`, `Flutters`, `Hops`, `Overhead`, and how one catches them: `Netted`,
  `Grabbed`. They are plain entries of a list; `sea-life.js`, `butterfly-meadows.js`, `pond-life.js` and `songbirds.js`
  move and draw them by the numbers of their class, several kinds of each if there are
- `assets/js/abilities.js` — `Abilities`: what things can do, each once for all of them:
  `BuildPlan`, `Placement`, `Solid`, `LiesFlat`, `Heap`, `SmallerIndoors`, `Opens`, `Container`,
  `Fire`, `WaterSource`, `SleepingPlace`, `Portable`, `Dismantle`, `MapSign`.
  `static fields` says which numbers an ability takes, with unit and range.
  A larger one has its own file in `assets/js/abilities/`: `catches-fish.js` (`CatchesFish`),
  `house.js` (`House`), `workshop.js` (`Workshop`: something is made here),
  `hearth.js` (`Hearth`: hot while one works and a while after; drawn by `hearth-model.js`),
  `hollow.js` (`Hollow`: dug in stages, open, planted or filled in again; `Seep`: a `WaterSource`
  that runs dry and refills) and `growth.js` (`Growth`: a planted fruit, its age, stages and harvest).
  A thing whose file holds only parts says `static loose = true`; its abilities put it together.
  One with an old line of its own in the save game has its own `entry()` and `static read()`
- `assets/js/entity.js` — `Entity`, `Ability` and the kinds of `fields`; `Entities`: all
  kinds of things, checked; `EntityWorld`: all that stand in the world, with placing,
  removing, starting over and the lists for the save game. An ability with a state of its own
  (what is in a chest) has `static fresh`, `save()` and `load()`, for multiplayer `merge()`;
  `update(dt)` runs for every picture. Abilities talk through the
  events of their thing. `tests/entity.test.js` shows it all
- `assets/js/lang/de.js`, `lang/en.js` — everything the player reads: names and
  descriptions of these things under the same keys, and the texts of the UI by
  section (`ui`). Always whole sentences with placeholders: `{name}` is filled
  in, `{n|blow|blows}` chooses the word for one or many. Another language is
  another file like these
- `assets/js/texts.js` — `Texts`: chooses the language (address, settings,
  browser, then English), loads its file, fills the page, and gives out texts
  with `phrase("section.key", { name: value })`; `sentences`, `hints` and
  `listed` join whole texts. `tests/languages.test.js` finds missing, unused
  and untranslated texts, and texts written into the code
- `assets/js/catalogs.js` — `Catalogs`: data and texts put together, which is
  what the rest of the game asks. `tests/catalogs.test.js` finds typing errors,
  such as a recipe with a material that does not exist or a missing text
- `assets/js/data/world.js` — what there is on the island, as plain JSON: sights, places, rock arches, crags and
  the islands on the horizon. Its head explains the fields
- `assets/js/data/news.js` — the "Neuigkeiten" of the start screen in both languages, newest
  first; add one at the top for every change worth telling the player about
- `assets/js/data/caves.js`, `meadow.js` — the same for the shape of caves, mines
  and halls, and
  for flowers, ferns and water plants. `tests/data.test.js` checks them
- `assets/js/data/planting.js` — where a palm can grow, and how much grass and stones a place usually has
- `assets/islands/home/planting.js` — the island itself: one line for every tree, bush, stone, reed, pile and
  crag, with place, size and a seed for all that is random about it. Lines may be changed, added
  and taken away by hand; its head explains them. The dense forest in between grows by itself
- `assets/js/data/finds.js` — mushrooms, flowers and
  trunks that fell long ago, shells and starfish: how many, how large and where
- `assets/js/data/animals.js` — the animals of the island: who is always there, how the map is
  divided among them, where flower meadows and water lilies are
- `assets/js/data/hunting.js` — how bow, spear and rod are drawn and fly (their own numbers are in `tools/`)
- `assets/js/data/ranged.js` — aiming them: how far up and down, arrow keys, colours of the ring
- `assets/js/data/fishing.js` — rod, fish trap, worms for bait and diving for finds
- `assets/js/data/light.js` — the look of the light: colours of the finished picture, haze towards the sun, light under trees and through leaves
- `assets/js/data/weather.js` — kinds of weather, what follows what in every season, fog, wetness, snow, wind and lightning
- `assets/js/data/sea-life.js` — how schools of fish and crabs move, and where shells and starfish can lie
- `assets/js/data/forestry.js` — age and size of trees, blows, wood and bark, and the fruit that is planted
- `assets/js/data/digging.js` — pits, groundwater, clay and rock faces
- `assets/js/data/felling.js` — how trees fall and lie, storms that bring them down, cutting them up
- `assets/js/data/trenches.js` — trenches, dams and the walls beside them, and how water runs in them
- `assets/js/data/balloon.js` — how the wind drags the balloon in the oak and swings its basket
- `assets/js/data/movement.js` — how the figure walks, runs, jumps, falls, swims, dives, crouches and slides downhill
- `assets/js/data/shore.js` — rocks in the surf and on the beach, and the loose stones between them
- `assets/js/data/climbing.js` — climbing on rock, vines and trunks, slipping, falling off, pulling oneself over an edge
- `assets/js/data/soft-ground.js` — how deep one sinks into mud, morass and bog and what that does to walking and jumping
- `assets/js/data/camera.js` — the camera behind the figure, over the shoulder while aiming and through its eyes
- `assets/js/data/small-animals.js` — how butterflies fly and flee, how frogs hop, croak and dive
- `assets/js/data/needs.js` — length of the day and nights, hunger, thirst, stamina, cold, heat and sleep
- `assets/js/habitat.js` — `Habitat`: chooses what grows at a place by what each kind likes
- `assets/models/` — objects as glTF files (`.glb`) for Blender and other editors;
  the README there says how to change one and which names the game knows
- `assets/scenes/` — what stands in the caves, mines, temples, ruins, village, ships and
  at the balloon, one glTF file each; finds, obstacles, signs and paintings are objects with a property, see the README there
- `assets/js/place-scenes.js` — `PlaceScenes`: such a file as one mesh per material,
  with its obstacles, finds and paintings
- `assets/js/model-packing.js` — `ModelPacking`: glTF files made small for the download
  and back again
- `assets/js/whole-trees.js` — `WholeTrees`: trees that one file holds as a whole, with bark, foot and leaves of their own
  (birches): their shapes for near, further away and far, their materials, and the line of the trunk for axe and climbing.
  `tools/models/birch.py` makes the file of the birches from the pack of its author
- `assets/js/far-shapes.js` — `FarShapes`: the simpler shape of a model for the distance,
  from the shape key `far` in its file. `tools/models/far.js` writes the keys
  (`simplify.js` moves the corners together, `glb-file.js` reads and writes the file)
- `assets/js/model-store.js` — `ModelStore`: these files as Three.js objects, with
  collider and moving parts. `assets/gltf-loader.min.js` is the loader of Three.js,
  bundled from `tools/models/loader-entry.js`
- `assets/js/core.js` — domain core: `GameConfig` (the measures of
  the island, forest density, tree and giant-tree scale), `Inventory`, `ToolBelt`, `TimeSystem`,
  `SurvivalSystem`, `GameState`, `SeededRandom`, `MathUtils`
- `assets/js/mesh-tools.js` — `MeshTools`: what the model modules share.
  Vertex arrays to `BufferGeometry`, merging coloured parts,
  turning a distance field into a surface
- `assets/js/terrain-model.js` — `TerrainModel` and `RiverSystem`:
  the island from its files: height grid with triangle-exact grounding
  queries, rivers and lakes, distances to coast and trails, forest
  density and safe-position lookup for old saves
- `assets/js/island-maps.js` — `IslandMaps`: packs and unpacks the pictures, greys to metres or shares
- `assets/js/island-coast.js` — `IslandCoast`: reads the coast from `assets/islands/home/island.js`
- `assets/js/water-ways.js` — `WaterWays`: where the water of the springs runs over the ground, rivers and lakes
- `assets/js/plant-cover.js` — `PlantCover`: how dense forest and tall grass are, from the pictures
- `assets/islands/home/*.png`, `maps.js` — ground, forest and tall grass of the island, and the same as the page loads it
- `assets/islands/home/spots.js` — where the places of the island stand
- `assets/js/tree-species.js` — `TreeSpecies`: the forms of all
  `Broadleaf` and `Conifer` classes with name and colour, and which one grows at a place: weeping and
  white willow, poplar and plane on banks, ash and elm in the floodplain, oak,
  hornbeam and lime in the lowland, beech, maple and rowan in the hills, black
  locust and field maple on dry soil, spruce, fir, larch, Scots and mountain pine
- `assets/js/fruit-trees.js` — `FruitTrees`: apple, pear, plum, cherry, orange,
  walnut, chestnut and hazelnut (`wilds/trees-fruit.js`): which one grows at a place and
  on which twigs of the crown the fruit hangs
- `assets/js/terrain-places.js` — `TerrainPlaces`: the places of `data/world.js` on their
  spots from `spots.js`, and what has to stay free for them and for the ledge of the great cliff
- `assets/js/site-clearing.js` — `SiteClearing`: takes trees, stones and
  gatherables off places that came to the island late, after planting, so
  that all others keep their numbers
- `assets/js/mine-plan.js` — `MinePlan.Rails`: the line a lorry follows
- `assets/js/mine-cart.js` — `MineCart`: riding the lorry
- `assets/js/balloon.js` — `Balloon`: the hot-air balloon "Aurora" caught in an
  old oak: lets the wind at the cloth and the basket of its scene file
- `assets/js/temple-plan.js` — `TemplePlan`: rules of the temple in the
  volcano: heat of the lava
- `assets/js/fire-temple.js` — `FireTemple`: lava, sparks and the flames in the bowls
- `assets/js/interiors.js` — `CaveField` (caves as distance fields: walls,
  floor, daylight, collision) and `SolidBoxes` (floors, stairs and walls of
  buildings), free of DOM and Three.js
- `assets/js/site.js` — `Site`: the places of the island (caves, mines, temples, the village, wrecks), one class per kind in
  `assets/js/sites/`. Abilities: `Stands` (under the open sky) or `Hollow` (a cave of `data/caves.js`), `ManyForms`, `OnMap`
  (sign, explanation, and how near one finds it), `Walled`, `OldRoads`, `FillsWater`, `BreaksWaves`, `Railway`,
  `LavaHall`, `HangsInTree`. Where a place lies is an entry of `places` in `data/world.js`, what stands there is
  `assets/scenes/<id>.glb`, its names are under `ui.sights` in `lang/`
- `assets/js/abilities/site-room.js` — what a place keeps free around it: `BareFace`, `Yard`,
  `KeepsFree`, `FreeByForm`, `OpenSea`
- `assets/js/fixture.js` — `Fixture`: what moves in the places (the gates, the fall of rock in the mine, the lorry), one class
  each in `assets/js/fixtures/`. What bars the way has two abilities: how it is opened (`TakesKeys`, `ClearedWithPick`,
  `OpenedByFires`) and what it does then (`Sinks`, `Vanishes`); it is marked in the scene file of its place (custom property
  `until` with the id). The lorry has `RollsOnRails` and `Ridden`. What they say is under `fixtures.<id>` in `lang/`
- `assets/js/goal.js` — `Goal`: the tasks in the logbook, one class each in `assets/js/goals/`; their abilities say what
  fulfils them (`Gathered`, `Carries`, `Stands` for something built that can do this, `HasMade`, `SeesAll` ...), one of
  them is enough. The goal with `WinsAtDawn` is the aim of the game and says which goals it `needs`. `Milestone`: what the
  logbook notes once, when it `Happens` (`logbook.happened("treeShaken")`) or an animal names it. Texts under
  `goals.<id>` and `milestones.<id>` in `lang/`
- `assets/js/relic.js` — `Relic`: what there is to find in the old places, one class each in `assets/js/relics/`, one file for
  every part of the story. Abilities: `Tells` (a card with a piece of the story), `Stays` (only looked at), `Holds` (supplies),
  `IsTool`, `OpensGate`, `Warms`, `Shines` (a lamp that never burns out), `KnowsFires`. Title and story are under `relics.<id>`
  in `lang/`. Where it lies is marked in the scene file of the place (custom property `find` with the id)
- `assets/js/relics.js` — `RelicLog`: which finds the player has taken and which gates are open; `log.can(Warms)` asks for
  what was found that can do something
- `assets/js/animal-models.js`, `wildlife.js` — coats and bones for the bodies in
  `assets/models/animals`; herds that come and go around the player
- `assets/js/old-paths.js` — `OldPaths`: finds the old stone paths over
  walkable ground and decides which stones are left; no DOM, no Three.js
- `assets/js/old-paths-model.js` — `OldPathsModel`: builds their stones piece
  by piece as the player comes near
- `assets/js/place-parts.js`, `places.js` — building parts
  (materials, hewn stone, reliefs, paintings), the furnished places and
  the rock face of the cliff (`assets/scenes/cliff.glb`). The ground shader leaves cave mouths open
  (`uDoors` in `ground-cover.js`)
- `assets/js/building-grid.js` — `BuildingGrid`: modular building without DOM
  or Three.js: free slots, what one looks at, support, the boxes one walks on, saving. It asks the pieces (`piece.js`)
- `assets/js/building-models.js` — `BuildingModels`: the look of the pieces in
  three materials, from files (`assets/models/building`); roofs, gables, skirting and
  steps are cut and repeated to fit; every base is merged into one mesh per material, doors apart
- `assets/js/build-ghost.js` — `BuildGhost`: a building to see through, for
  choosing its spot and while it is being built
- `assets/js/building-mode.js` — `BuildingMode`: all bases in the world, the
  preview, the piece one looks at. Its boxes go into `places.boxes`, so
  movement, camera, animals and shelter need no special case
- `assets/js/save-repository.js` — `SaveGameRepository`: localStorage
  persistence under `insel-adventure-save-v1`, versioned with migration
- `assets/js/place-names.js` — `PlaceNames`: in a saved game trees, stones, piles and sights are named by where they stand,
  not by the number they have in the running game, so one tree more on the island does not mix up the others
- `assets/js/player-model.js` — `PlayerModel`: the player character from
  `assets/models/figure`, with the pictures of its skin and clothes in the file, and the hand tools. Made from the
  Microsoft Rocketbox avatars, see the `LICENSE.md` next to it
- `assets/js/player-animation.js` — `PlayerAnimation`: movement (and turning on the spot, `footwork`) of the
  figure. Computes a pose per frame (gait by speed, jump, swimming, sitting,
  work movements), solves legs and working arms from where feet and hands
  have to be, and fades between activities. `ACTIONS` holds duration and
  moment of impact; `beginAction` in `work-moves.js` walks the player to the
  target and applies the effect at that moment
- `assets/js/weather.js` — `WeatherModel`: clouds, rain, wind, fog and
  thunderstorms as a pure function of the game hour, so saves hold no
  weather, with seasonal odds (fine days dominate, summer driest, autumn
  fog, winter wettest); `PrecipitationRules` turns rain into snow only
  up where snow already lies on the peak, never in the lowland or on
  the bare volcano; `WindRules` holds what gusts do on foot (pace,
  shelter, and the shove, which on a slope keeps only its contour and
  downhill share, so nobody is blown uphill); `Weather` draws rain,
  snow, splashes, rings on water and lightning. Light, sky and wet
  surfaces react in `atmosphere.js`
- `assets/js/atmosphere.js` — `Atmosphere`: light over the day, sky with
  clouds, haze, color grading and post-processing (ambient occlusion, sun
  shafts, bloom). Quality starts by device and steps down when frames stay
  slow; `?graphics=low`, `medium` or `high` pins it. Also draws the view under
  water: light nets, the surface from below, fading colors
- `assets/js/view-culling.js` — `ViewCulling`: tests blocks of trees, plants and
  rocks against the picture with a box around the instances they really hold,
  instead of the wide sphere Three.js uses.
- `assets/js/draw-order.js` — `DrawOrder`: draws near things before far ones and
  the crags after the ground that hides most of them, so fewer pixels are
  shaded twice.
- `assets/js/sun-shadow.js` — `SunShadow`: the shadow map of the sun, with the
  player drawn enlarged in a corner of it. What
  stands still is drawn in four shares, one per picture, into a second map;
  every picture copies the finished one and adds only what moves
- `assets/js/wood-beams.js` — `WoodBeams`: beams of sunlight between the trunks
  of a wood, looked up in the shadow map of the sun; how they look is in
  `assets/js/data/light.js`
- `assets/js/webgpu-start.js` — `WebGpu`: chooses WebGL or WebGPU from the
  settings or `?renderer=webgl|webgpu`, and changes over by loading the page
  again (being built, see `docs/webgpu.md`)
- `assets/js/glsl-nodes.js` — `GlslNodes`: reads our GLSL and makes Three.js
  nodes of it, so each shader is written only once
- `assets/js/webgpu-materials.js` — `WebGpuMaterials`: the classic materials and
  their `onBeforeCompile` pieces on WebGPU
- `assets/js/webgpu-steady.js` — `WebGpuSteady`: no hitches there while new
  things come into view: instanced meshes share shaders, new ones compile aside
- `assets/js/webgpu-culling.js` — `WebGpuCulling`: a compute pass leaves out
  trees that are outside the picture, too far away or hidden
- `assets/js/webgpu-shadow.js` — `WebGpuShadow`: the sun shadow there, with the
  same shares as `sun-shadow.js`
- `assets/js/perf-meter.js` — `PerfMeter`: with Shift + P or `?perf=1` a plate shows
  processor time, draw calls and triangles; key P leaves out shadows, grass,
  trees, water and so on in turn and lists what each of them costs
- `assets/js/build-notice.js` — `BuildNotice`: build number and time at the
  bottom left, asks the server for a newer build.
- `assets/js/paper-map.js` — `PaperMap`: draws the island in ink from the
  terrain (coast lines, hachures, trees, signs), a few milliseconds per
  picture; `MapView` says which part is shown, `MapSheet` keeps a finished
  drawing until the view changes
- `assets/js/changelog.js` — `Changelog`: shows the entries of `data/news.js`
  behind the collapsible button on the start screen
- `assets/js/claude-link.js` — `ClaudeLink`: in the debug mode the line to Claude on
  the same computer (`docs/claude-link.md`), and notes of errors and of what made a thing
- `assets/js/claude-tools.js` — `ClaudeTools`: what Claude can see and do in the running game
- `assets/js/world-edits.js` — `WorldEdits`: changes to a game from outside, live, with
  a copy from before each one; what was taken away for good (`cleared` in the save)
- `tools/claude-link.js` — the MCP server on the other end of that line
- `assets/js/settings.js` — `GameSettings`: the rebindable actions with
  their labels and defaults, reserved keys, conflict swapping and
  repair of stored settings (domain, no DOM); `dialog-desk.js` shows them
  under `insel-adventure-settings-v1` and draws the settings menu
- `assets/js/stance.js` — `Stance`: upright, crouched (C) and lying (V); pace,
  body height, noise and hold in the wind follow from it. Poses are in
  `player-animation.js`
- `assets/js/hunting.js` — `Hunt`: flight of a weapon, which animal is meant, and the
  recovery of herds, by the numbers of `data/hunting.js`
- `assets/js/bow-aim.js` — `BowAim`: how whatever is aimed flies: power curve,
  stamina and sway of holding it, direction and gravity drop
- `assets/js/farming.js` — `Farm`: tilled cells, sowing, ripening, wild grain;
  `Farming` draws furrows and stalks around the player. A tool harvests with the
  ability `Reaps`
- `assets/js/terrain-tiles.js` — `TerrainTiles`: fewer triangles for distant
  ground, without gaps between the levels
- `assets/js/frame-governor.js` — `FrameGovernor`: draws at most about three
  million pixels and keeps the game at 60 frames
  per second by drawing fewer pixels when frames take too long, and only then
  by a lower quality level
- `assets/js/upscale.js` — `Upscale`: enlarges the finished picture along its
  edges and sharpens it. On low and medium the island is drawn with about 40 %
  fewer pixels than the screen has, on high only when the screen has more than
  three million or the machine is too slow;
  the fewer pixels, the more it sharpens, and the less the distance is softened;
  HUD and text always have full resolution
- `assets/js/nature-models.js` — `NatureModels`: crowns and pines from
  leaf and needle cards, palms with single leaflets, flat distant stand-ins photographed from them at
  boot, sculpted rocks, and the bark, foliage and procedural PBR-style rock
  textures (mineral albedo/height plus moss/lichen/slope masks); cliffs and
  all built stone use the same triplanar rock shader, driven by an
  island environment map from `rock-environment.js`.
  Trees blend per pixel between their near, mid and far models (`TREE_LOD_RANGES`), so no
  tree switches at once
- `assets/js/wreck-model.js` — `WreckModel`: where one bumps into the stranded
  boats and stands in them (they are drawn from `assets/scenes/wreck1.glb`), and
  the builder of beams and poles for what is still drawn by code
- `assets/js/collision.js` — `CollisionGrid`: solid circles and capsules
  (rocks, trunks, every plank wall of the stranded boats) and soft bushes
  that slow the player down and only have a solid core. Stones, stumps and
  trunks have an upper side to stand on
- `assets/js/pit-model.js` — `PitModel`: dug pits as real hollows with
  heap, clods and roots, made of the ground they are dug in (sand, gravel
  or soil), deepened stages, the soil mound over a planted
  fruit, the seep water surface and the flat brown loose-earth patch a
  filled-in pit leaves behind; the terrain shader leaves out the ground
  inside open pits. Where one can dig, what can be
  planted and where ground water is lives in `core.js` (`PitRules`), the rest in `entities/hole.js`
- `assets/js/cooking-model.js` — `CookingModel`: spit, pan and food over the
  campfire while cooking (rules: `CookRules` in `core.js`)
- `assets/js/campfire-model.js` — `CampfireModel`: the campfire's fire -
  crossed shader flame planes with rising noise tongues, ember bed,
  coals, heat glow, sparks and smoke, all leaning and drifting with
  the weather wind
- `assets/js/photo-scans.js`, `assets/js/photo-textures.js` — `PhotoScans`:
  scans of meadow, forest floor, sand, pebbles, mud, rock, soil, bark, wood,
  clay, thatch, iron and cloth, and cut-out leaves, reed blades, blossoms, fir
  twigs and fern fronds (polyhaven.com, CC0), packed into a script
  so the game still runs straight from disk. `LeafStamps` tints the leaves, from
  which `nature-models.js` puts together its sprays; `Surfaces` dresses built
  things whose materials name their kind (`clad` in `game-app.js`). Baked by
  `tools/bake-photo-textures.py`; without them the painted textures are used
- `assets/js/menu-view.js` — `MenuView`: finds a free view of the saved spot for
  the main menu, above the ground, not behind rocks and with no tree in the way
  of its swing
- `assets/js/ground-cover.js` — `GroundCover`: the terrain surface (meadow,
  forest floor, sand, gravel), grass blades streamed around the player, and
  the reeds
- `assets/js/volcano-ground.js` — `VolcanoGround`: the bare ground of the volcano,
  lava gravel, red slag, ash, rills and sulfur, one more piece of the ground
  shader; its colours and measures are in `assets/js/data/volcano-ground.js`
- `assets/js/capsule.js` — `Capsule`: the body of the player as an upright
  capsule against drawn triangles: where it touches, what it stands on, the
  ceiling above it and the nearest free place. Crags are solid through it
- `assets/js/camera-room.js` — `CameraRoom`: a ball of free space around the
  camera, so that the picture never cuts a stone open and looks through it
- `assets/js/climb-holds.js` — `ClimbHolds`: where every hand and foot holds on
  while climbing, found on the drawn stone with rays, kept while the body moves
  past, and how close the hips and the chest keep to the rock. Only the look;
  the figure bends arms and legs to it (inverse kinematics in
  `player-animation.js`) (no DOM, no Three.js)
- `assets/js/ledge-pull.js` — `LedgePull`: finds the edge of a ledge in front of
  somebody who jumps and moves the body over it, also for climbers who reach
  the edge of their wall (no DOM, no Three.js)
- `assets/js/climb-feel.js` — `ClimbFeel`: what those hands and feet feel around a
  climber: drawn stone, rungs and edges. The own player and every other one has a
  `Feeler`; the multiplayer messages say only what is climbed
- `assets/js/climb-way.js` — `LimbWay`: the way up a whole tree between its thick limbs: whoever climbs goes around them
- `assets/js/climbing.js` — `ClimbRules` (speed, stamina, grip and the
  risk of slipping on smooth or mossy rock, when pushing at a wall
  starts the climb, fall damage), `SlopeSurface`, the rock faces of
  the terrain, and `TreeSurface`, the trunks (domain, no DOM)
- `assets/js/rock-face.js` — `RockFace`: a crag or slope as hands and feet feel
  it, with walls, ledges and overhangs; whether the climb leads anywhere at all
  and where the hands reach an edge (domain, no DOM)
- `assets/js/hold-action.js` — `HoldAction`: holding the action button repeats
  the work until target, tool or stamina are gone
- `assets/js/action-sector.js` — `ActionSector`: which target in front of the
  player an action means
- `assets/js/apple-trees.js` — `AppleCrop`: how many apples hang on a tree,
  shaking, ripening again
- `assets/js/tooltips.js` — `Tooltips`: names of the buttons on hover and long
  press
- `assets/js/tree-gear.js` — `Gear`, an `Entity` put up to climb by, with the abilities `Leans`
  (ladder: on trunks and rocks) and `Hangs` (rope: from a crown), and `Gears`, the list of its
  kinds (`entities/ladder.js`, `entities/rope.js`; texts under `gear.<id>`). `GearBook` holds what
  is put up on which tree (saved and shared, the latest change wins), `LadderWay` strings ladders on
  a rock together. Puts them together from the pieces in `assets/models/parts`
- `assets/js/reeds.js` — `ReedBeds`: which reed clumps were cut and when they
  have grown back
- `assets/js/tall-grass.js` — `TallGrass`: where tall grass was cut, how far it
  has grown back (domain, no DOM); tools cut it with `CutsGrass`; `ground-cover.js`
  draws the blades
- `assets/js/tracks.js` — `Tracks`: boot prints in snow and mud that fade after
  a few minutes, sooner in rain; for all players of a room, never saved
- `assets/js/soil.js` — `Soil`: how much grass, sand, stones and snow there are, from the pictures
- `assets/js/soft-ground.js` — `SoftGround`: where gravel, mud, morass and bog
  lie, kept per point of the terrain grid for shader, plants, map and walking;
  `Footing`: sinking in, pace and jump; what grows there is in `data/meadow.js` (domain, no DOM)
- `assets/js/palm-nuts.js` — `PalmNuts`: which palms were picked and when
  their coconuts are ripe again (domain, no DOM)
- `assets/js/river-surface.js` — `RiverSurface`: how the water lies in the
  finished channels: level from bank to bank, never above the lower bank,
  backed up behind sills, dropping from pool to pool where it is steep and
  ending in lake or sea. Mesh, swimming, drinking and bridges read it.
- `assets/js/waterfall.js` — `WaterCourse`: how the river gets from one level
  to the next. Pure plan (`plan`, `particles`): flat water up to an uneven lip,
  steps between stones, and at cliffs columns of water that fly in a parabola
  and slide on where they hit the rock; also stones, wet rock, foam behind
  stones, sills over pits and the sun hours of every stretch. `create` makes
  the meshes: one per 180 m of river, one instanced draw call of drops and
  mist per group of falls, all moved in the shaders. Fewer particles at lower
  quality and with distance, slower with reduced motion.
- `assets/js/trenches.js` — `Trenches`: ground dug away in small cells, and
  the water that finds its way in; also the wall beside it, earth heaped up and what of it
  belongs to a river. `Trenches.view` draws them.
- `assets/js/river-courses.js` — `RiverCourses`: finds dams and ways out of
  rivers and lakes, searches the lowest way down, lays the water over the land and cuts
  the old rivers into wet and dry pieces (`solve`), and lets the water run on
  (`flow`, `settle`). `RiverCourses.view` draws the pieces with `waterfall.js`.
- `assets/js/water-material.js` — `WaterMaterial`: the one shader of sea,
  lakes, rivers, wells and falling water. The depth under each pixel comes
  from the terrain grid (clear shallows, soft shore), ripples and foam lace
  from one small tiling texture made at start; `coverOf` says where the sea
  gives way to a river above it, so that both blend at the mouth
- `assets/js/log-bridge.js` — `LogBridge`: finds the shortest crossing at a
  ford, bank to bank; deck height for walking, passing below and the mesh all
  come from it (domain, no DOM); `LogBridgeMesh` builds the timber
  from one log (`assets/models/parts`)
- `assets/js/deadwood.js` — `DeadwoodRules`: where old trunks lie, derived from
  the place alone, so nothing is saved; `StormRules`: when and which way a
  storm fells a tree (both domain, no DOM); `Deadwood` draws the old trunks
- `assets/js/felling-litter.js` — `LitterRules`: boughs, fronds, leaves and
  chips a tree leaves behind when its trunk is cut up, and how they wither
  (domain, no DOM); `FellingLitter` draws them. Derived from the tree, so
  nothing is saved
- `assets/js/crags.js` — `Crags`: `read` takes the shapes from their files
  (`assets/models/nature/crag-*`, one object for every block; mesh, collision, floor and
  ledges come from the blocks), `plan` finds the places, `CragField` answers what stands
  where (both domain, no DOM). Farther away one uneven skin over all blocks is drawn, the
  object `far` of the file (`tools/models/crag-skin.js`). After moving blocks in Blender,
  `tools/models/crag-settle.js` sets those down that hang loose in the air
- `assets/js/vine-rocks.js` — tall rocks overgrown with vines (shapes in
  `assets/models/nature/vine-rock-*`, places in `data/world.js`): `TowerRock` measures the
  shape once, and collision, ground, climbing and the vines (pieces in `parts/ivy`) follow it
- `assets/js/rock-arches.js` — `RockArch`: natural arches in the mountains to walk
  through (shapes in `assets/models/nature`, places in `data/world.js`); collision, camera and
  the ground on top come from the shape of the file
- `assets/js/mesh-solid.js` — `MeshSolid`: how far a point is from the surface of a shape, inside or
  outside, measured once on a grid (no Three.js)
- `assets/js/sea-rocks.js` — `SeaRocks`: places the rocks in and by the
  sea (shapes in `assets/models/nature`); own random sequence, instanced in sectors
- `assets/js/shingle.js` — `Shingle`: the loose stones on the beach around the player, many on gravel, few on sand
- `assets/js/distant-islands.js` — `DistantIslands`: the islands on the horizon from
  `assets/models/horizon`, land and woods in one draw call, the foam in another; places in `data/world.js`
- `assets/js/pond-life.js` — `PondLife`: where water lilies and frogs live, how
  frogs hop, flee and are caught with the net, and their models
- `assets/js/songbirds.js` — `Songbirds`: small birds circling over the player by day
- `assets/js/sea-life.js` — `SeaLife`: life-size fish schools, crabs,
  starfish and shells (instanced/pooled, habitat-streamed around the
  player), visible-fish scoring for fishing, beach/underwater pickups
  and collected-find respawn state; pure chance/size rules live in
  `core.js` (`SeaLifeRules`)
- `assets/js/forage.js` — `Forage`: what is a `Patch` (mushrooms, flowers) as deterministic
  streamed cells with regrowth state
- `assets/js/hearth-model.js` — `HearthModel`: glow, flames, smoke and light of a hot
  workshop and what moves on it
- `assets/js/home-buildings.js` — `HomeBuildings`: what is built, seen from
  the player: the ground under the feet, the walls of a house, what is near for making
  things, and a table of all kinds
- `assets/js/crafting.js` — `Crafting`: the queue of hand crafting, building
  sites and cooking
- `assets/js/build-menu.js` — `BuildMenu`: the build and craft menu (B): the list
  and the details of the chosen entry
- `assets/js/minimap.js` — `Minimap`: the small and the large map (drawn by
  paper-map.js), their marks, zooming and the waypoint
- `assets/js/hunting-actions.js` — `HuntingActions`: what flies from bow and
  spear, game and its meat
- `assets/js/ranged.js` — `Ranged`: hold to aim, white dots, let go, for every tool
  with an ability of the kind `Aimed` (tool.js): bow, spear and fishing rod. Another
  one extends `Aimed` and says in `loosed()` what happens
- `assets/js/apple-harvest.js` — `AppleHarvest`: apples on wild and planted
  trees: showing, shaking, picking and the ones lying in the grass
- `assets/js/fishing.js` — `Fishing`: fishing with the rod and searching the sea
  floor
- `assets/js/felled-trees.js` — `FelledTrees`: felled and fallen trees, their
  logs, storms that bring trees down, big rocks and bark
- `assets/js/pit-work.js` — `PitWork`: the shovel: pits, planting, wells of
  ground water, trenches, dams and what is harvested from a planted pit. The holes themselves
  are things (`entities/hole.js`); trenches and fields are ground, kept as cells of a grid
- `assets/js/planted-models.js` — `PlantedModels`: the tree, palm or bush that grows from a
  planted fruit, put together from the parts of the wild ones
- `assets/js/action-menu.js` — `ActionMenu`: the choice menu (G) and the pit
  menu: everything that can be done at this spot
- `assets/js/save-game.js` — `SaveGame`: what a save game holds: collecting it
  from the running game and putting it back. Where it is kept is up to
  save-repository.js
- `assets/js/smooth-look.js` — `SmoothLook`: the view follows mouse and finger softly, so that
  slow movements aslant are a line and no staircase, and a slow mouse turns it more finely; fast ones stay direct (`mouse` in `data/camera.js`)
- `assets/js/chase-camera.js` — `ChaseCamera`: with the gamepad the camera turns along in curves and
  comes behind a figure that stands; the right stick goes first, and for a while after (`chase` in `data/camera.js`)
- `assets/js/pad-menu.js` — `PadMenu`: every menu with a gamepad, a frame that goes
  from button to button (`data/pad-menu.js`)
- `assets/js/player-input.js` — `PlayerInput`: keyboard, mouse, touch and
  gamepad, looking around, crouching and jumping, and the buttons of the page
- `assets/js/four-buttons.js` — `FourButtons`: A, B, X and Y on the screen and on the
  gamepad: which command stands on them right now (`data/four-buttons.js`) and what it does
- `assets/js/interaction-prompt.js` — `InteractionPrompt`: what E does right
  now: finds what the player means and shows the prompt, the button and the
  marker for it. ActionMenu carries it out
- `assets/js/player-climbing.js` — `PlayerClimbing`: climbing: rock faces
  (grabbed by pushing at them), trees, ladders and ropes, with their
  menus, the climb itself, letting go and falling
- `assets/js/multiplayer-session.js` — `MultiplayerSession`: a running
  multiplayer game: hosting and joining by room code, the other players in the
  world, chat, and what is sent and taken over. The rules without a browser are
  in multiplayer.js
- `assets/js/island-ground.js` — `IslandGround`: the ground of the island: mesh,
  colours, cover, tiles and holes cut into it
- `assets/js/island-water.js` — `IslandWater`: the surfaces of sea, lakes and
  rivers
- `assets/js/tree-shapes.js` — `TreeShapes`: textures and geometry of trunks,
  limbs, crowns, fruit and bushes
- `assets/js/planter.js` — `Planter`: plants what is in the list of the island. Whoever builds a thing teaches
  how (`teach`), `sow` plants the list
- `assets/js/instancing.js` — `Instancing`: everything drawn many times: parts
  with their levels of detail, the batcher that draws them in chunks, and the
  grid of colliders that belongs to them
- `assets/js/forest-streaming.js` — `ForestStreaming`: the dense forest, grown
  and dropped chunk by chunk around the player
- `assets/js/tree-planting.js` — `TreePlanting`: the detailed trees and bushes: how
  each is built, and their registry
- `assets/js/stone-planting.js` — `StonePlanting`: large boulders
- `assets/js/tree-ghosts.js` — `TreeGhosts`: draws boughs and leaves in front
  of the player truly see-through, after everything else
- `assets/js/tree-fading.js` — `TreeFading`: wind in leaves and grass, and trees
  that fade when they hide the player
- `assets/js/meadow.js` — `Meadow`: flowers, grass and tall grass around the
  player
- `assets/js/butterfly-meadows.js` — `ButterflyMeadows`: butterflies and the
  flower meadows they live in
- `assets/js/volcano-lava.js` — `VolcanoLava`: the lava lake that fills the
  crater up to its lowest rim, the stream that spills over there and runs down
  into the forest, and a second one from a vent in the north flank to the sea;
  also where nothing grows, how hot it is to stand beside it, and whether feet
  touch the drawn surface itself, shore pockets and wavering stream edges
  included (`LavaPlan` has no DOM and no Three.js)
- `assets/js/lava-look.js`, `assets/js/lava-textures.js` — `LavaLook`: how lava
  looks, on the volcano and in the temple of fire: dark plates of crust with
  folds like rope, glowing cracks between them, more and finer ones where it is
  hot, creeping faster in the middle of a stream (colours and speeds:
  `assets/js/data/lava-look.js`). The pattern is baked by `tools/bake-lava.py`
  from cracks and a rock scan (polyhaven.com, CC0)
- `assets/js/lava-contact.js` — `LavaContact`: bubbles in the lava, burning and
  smoking plants beside the streams, steam where lava meets water or rain
  (`LavaTouch` finds the places, without DOM and Three.js)
- `assets/js/landmarks.js` — `Landmarks`: wrecks, lighthouse, stone circle and
  the volcano with its smoke
- `assets/js/resource-nodes.js` — `ResourceNodes`: what lies about to be
  gathered
- `assets/js/river-scenery.js` — `RiverScenery`: river beds, courses, log
  bridges and falls, and the floors above the ground
- `assets/js/shore-planting.js` — `ShorePlanting`: soft ground, and no bush or reed
  in deep water
- `assets/js/crag-scenery.js` — `CragScenery`: crags on the mountains, and
  what cannot be dug
- `assets/js/aim-view.js` — `AimView`: where the player aims: control mode,
  centre dot, marker and action sector
- `assets/js/game-sound.js` — `GameSound`: all sounds, made in the browser
- `assets/js/tool-icons.js` — `ToolIcons`: the ink drawings of tools and weapons.
- `assets/js/inventory-panel.js` — `InventoryPanel`: icons, tool belt and the
  inventory
- `assets/js/dialog-case.js` — `DialogCase`: the round buttons at the edge of the
  leather dialog, and changing between its pages by key and gamepad
- `assets/js/dialog-desk.js` — `DialogDesk`: one dialog at a time: which are
  open, help, settings and back to the menu
- `assets/js/logbook-panel.js` — `LogbookPanel`: the logbook with its
  discoveries, and the icon rail
- `assets/js/game-hud.js` — `GameHud`: messages, tasks, bars and
  counters
- `assets/js/part-building.js` — `PartBuilding`: building piece by piece with
  the hammer, and choosing the place of a building
- `assets/js/rock-work.js` — `RockWork`: mining rock faces, and cutting branches
- `assets/js/gathering.js` — `Gathering`: picking up, collecting, eating, frogs
  and digging with the trowel
- `assets/js/torch-flame.js` — `TorchFlame`: the flame of the torch, with halo
  and sparks; it trails behind the hand and leans with the wind
- `assets/js/finds-and-torch.js` — `FindsAndTorch`: found relics with their
  cards, and the torch
- `assets/js/build-placing.js` — `BuildPlacing`: where a building may stand
- `assets/js/work-moves.js` — `WorkMoves`: the movements of work: begin, hit,
  repeat while E is held
- `assets/js/storage-panel.js` — `StoragePanel`: the panel of everything that is a
  `Container`
- `assets/js/field-work.js` — `FieldWork`: reeds, tall grass, fields and grain,
  and soft ground under the feet
- `assets/js/tree-work.js` — `TreeWork`: chopping, sawing, bark, regrowth and
  the sleeping mat
- `assets/js/player-actions.js` — `PlayerActions`: what E does, one line per kind
  of prompt (`ACTIONS`) and per tool with nothing in front (`TOOL_USES`).
- `assets/js/sleeping.js` — `Sleeping`: where and how long to sleep, and what
  the world does meanwhile
- `assets/js/restart-dialog.js` — `RestartDialog`: the question before a new
  game
- `assets/js/weather-sky.js` — `WeatherSky`: weather, light and sky of the
  moment
- `assets/js/drinking.js` — `Drinking`: swimming or wading, and drinking from
  water and vessel
- `assets/js/resting.js` — `Resting`: sitting down, lying down, resting and
  getting up on the free side of a bed
- `assets/js/world-motion.js` — `WorldMotion`: what moves by itself: bushes,
  shaken trees, flames, flags, doors, regrowth
- `assets/js/player-movement.js` — `PlayerMovement`: walking, sprinting,
  swimming, slopes, wind and landing
- `assets/js/downhill.js` — `Downhill`: the rules of steep ways down: braking,
  losing balance, sliding, tumbling, grip and hardness of every ground
- `assets/js/player-downhill.js` — `PlayerDownhill`: these rules applied to the
  player; `S.skid` says what the body does and nobody steers until it is null
- `assets/js/player-view.js` — `PlayerView`: the animated figure and the camera. Through its own eyes the
  head lies on the layer `SunShadow.SHADOW_ONLY`: the picture leaves it out, the shadow does not. The camera of
  a mirror has to switch that layer on (`camera.layers.enable`), then the figure has its head there as well
- `assets/js/load-guard.js` — `LoadGuard`: notices at the next start that a phone ended the game while it was loading
  (too little memory, no error), says at which percent, and then it loads the light edition
- `assets/js/light-edition.js` — `LightEdition`: what phones load: `models-light.js` and `scenes-light.js` (every shape
  with the key `far` is that simpler shape, pictures of 512 pixels), `photo-textures-light.js`, read entry by entry while
  the file arrives. `data/memory.js` says how large pictures and the shadow map are and how near cave walls are built.
  Whoever picks medium or high graphics on a phone gets the whole game after a reload; `?light=1` and `?light=0` pin it.
  The files are written by `tools/models/pack.js` (`light.js`) together with the whole ones; the small pictures by
  `tools/light-pictures.py`, to be run after a picture in a model or a photo scan has changed
- `assets/js/graphics-start.js` — `GraphicsStart`: on a phone everything gets to the graphics card in small portions behind
  the loading screen, and again should the browser take the card away (context lost) and give it back
- `assets/js/loading-screen.js` — `LoadingScreen`: the bar that moves with the real steps
- `assets/js/rock-environment.js` — `RockEnvironment`: where rocks are damp, shaded or bare
- `assets/js/ground-finish.js` — `GroundFinish`: last colours of the ground after planting
- `assets/js/island-animals.js` — `IslandAnimals`: homes, voices and ways of the animals here
- `assets/js/particle-bursts.js` — `ParticleBursts`: puffs of chips, earth and leaves
- `assets/js/day-and-needs.js` — `DayAndNeeds`: time, discoveries, hunger, thirst, cold and heat
  while playing, and the warnings about them
- `assets/js/round-end.js` — `RoundEnd`: winning, dying and waking up again
- `assets/js/teleport.js` — `Teleport`: to another place at once, for testing
- `assets/js/build-preview.js` — `BuildPreview`: the chosen building as a ghost
- `assets/js/scene-view.js` — `SceneView`: draws the picture without what a cave hides, and
  feeds the plate of `PerfMeter`
- `assets/js/diagnostics.js` — `Diagnostics`: counts of trees, stones and finds for the console
- `assets/js/game-app.js` — the order in which the island is built, the wiring
  of all parts, starting over, the main loop.
  The parts from `debug-commands.js` on are split off from it: each is a
  `create(game)` that lists at its top what it needs. A variable the game
  reassigns is handed over as `get`/`set` and used as `game.name`;
  `tests/wiring.test.js` checks that every name exists on both sides
- `assets/three.webgpu.min.js` — the same with the WebGPU renderer, only
  loaded when WebGPU is chosen
- `assets/three.min.js` — bundled Three.js (MIT-licensed,
  © Three.js Authors), the only dependency

Every push runs four checks (`.github/workflows/checks.yml`); run them before
you push. The game itself needs neither npm nor a build:

```bash
(cd tests && node --test *.test.js)
```

```bash
npx eslint@9.39.5 .
```

It also keeps the format: four spaces as in `.editorconfig`, and every block in braces
on lines of its own. `npx eslint@9.39.5 --fix .` puts that right by itself.
There is no `var`: `const` wherever it can be, `let` for what changes. In `game-app.js` the parts
that others already ask for while the island is being built stand together at the top as `let`.

```bash
npx -p typescript@6.0.3 tsc -p .
```

```bash
npx -p typescript@6.0.3 tsc -p tests
```

```bash
npx -p typescript@6.0.3 node tools/types.js
```

The type check reads the plain JavaScript of the game, the tests and the tools, and is as strict
as TypeScript gets (`tsconfig.json`; `tests/tsconfig.json` for what runs in Node.js). Two rules are
not reached everywhere yet: every parameter has a type, and what a list or table gives may
be missing. `tools/types.js` therefore counts such places in every file against `tools/types.json`:
no file may get more, a new file starts with none, and `--save` writes down when there are fewer.

```bash
npx -p eslint@9.39.5 node tools/numbers.js
```

Numbers need a name: one in the middle of a formula says neither what it is nor how to change it. What
the game is like stands in `assets/js/data/`, the rest in named constants. `tools/numbers.js` counts the
bare ones in every file against `tools/numbers.json` in the same way (0, 1, 2 and a half are free, and shaders).

```bash
node tools/smoke.js
```

```bash
node tools/smoke-multiplayer.js
```

```bash
node tools/smoke-claude.js
```

The last three start the real game in a browser: one plays a little, saves, reloads
and fails on any error, another lets two games play together, the third goes
through everything Claude can do in the game (`docs/claude-link.md`). They need
`npm install --no-save playwright` once.

All scripts are classic scripts (no modules, no build step). A runtime
summary is available in the browser console and as
`window.InselAdventure.diagnostics` (crossing time,
registered/estimated/visible tree counts, density, stone-field,
boulder and stone-node counts, sea-life and forage counts, a
placement proof (coconuts under palms, wood beside trees / in
meadows) and the save key).

## License

MIT — see `LICENSE`. The figure of the player is made from the Microsoft Rocketbox avatars (MIT,
Copyright (c) 2020 Microsoft, see `assets/models/figure/LICENSE.md`). The birches are made from the "Five Birch Trees
Pack (Lowpoly + LODs)" by LOLIPOP (sketchfab.com/lolipop_1707, CC BY 4.0, see `assets/models/nature/LICENSE-birch.md`).
