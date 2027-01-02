/**
 * Insel Adventure - English texts of the things in data/.
 *
 * The keys are those of the data files; tests/catalogs.test.js finds one that is
 * missing on either side. Another language is a file like this one with its own key
 * in Languages. {name}, {count}, {fuel}, ... are filled in when the text is shown.
 *
 * items: verb: what the prompt says for taking it; desc: in the inventory; useText, makeText:
 *   the button there with some at hand and without; got: note after picking one up;
 *   eaten: note after a meal, or why it is refused; amount: name in a list of costs.
 * tools: made: line in the logbook, only for those that open up something new.
 * recipes: desc: in the building book; title, menu: entry in the choice menu (E);
 *   made: line in the logbook; start, queued, finished: notes; tooFew: instead of
 *   finished when it is not enough for what it leads to; material, need, extra,
 *   what it takes; fuelNeed: the sentence when there is no fuel.
 * buildings: one: with its article, for sentences; built: line in the logbook; finished,
 *   finishedAgain, finishedInland: note for the first, for more, away from the sea.
 * places (and items a recipe only borrows): missing: why it cannot be made here;
 *   need: the same in the building book; wait: what a job in work is waiting for.
 * work: what is said when a recipe has no words of its own.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const languages = InselAdventure.Languages || (InselAdventure.Languages = {});

    languages.en = {
        items: {
            coconut: {
                label: "Coconut", plural: "Coconuts", verb: "collect",
                eaten: "You ate a coconut. Tastes like vacation.",
                desc: "Eat it to ease hunger and thirst. Can be stored in a cabinet."
            },
            apple: {
                label: "Apple", plural: "Apples", verb: "pick", eaten: "You ate an apple. Crisp and sweet!",
                desc: "From an apple tree. Eat it to ease hunger and a little thirst — or plant it in a hole to grow a tree of your own. Can be stored in a cabinet."
            },
            berry: {
                label: "Berries", plural: "Berries", verb: "pick", eaten: "You ate some berries. Sweet!",
                desc: "Eat them to ease hunger. Can be stored in a cabinet."
            },
            wood: { label: "Wood", plural: "Wood", verb: "collect", desc: "Material for tools and buildings. Can be stored in a cabinet." },
            stone: { label: "Stone", plural: "Stones", verb: "collect", desc: "Material for tools and buildings. Can be stored in a cabinet." },
            fish: {
                label: "Fish", plural: "Fish", verb: "catch", eaten: "You ate a fish. Fresh from the sea!", got: "+1 Fish — freshly caught!",
                desc: "Freshly caught. Eat it to ease hunger — the best place to cast is where you can see fish in the water, or wade in and use the net. At a campfire you can grill it or fry it in a pan. The smokehouse turns it into extra-filling smoked fish. Can be stored in a cabinet."
            },
            crab: {
                label: "Crab", plural: "Crabs", verb: "pick up", eaten: "You ate a crab. Crunchy and good.",
                desc: "Caught on the beach or in the shallows. Eat it to ease hunger — grilled or fried at a campfire it is more filling, and the smokehouse turns it into extra-filling smoked crab. Can be stored in a cabinet.",
                got: "+1 Crab. Watch out for the claws!"
            },
            starfish: {
                label: "Starfish", plural: "Starfish", verb: "pick up", got: "+1 Starfish picked up.",
                desc: "Found on the beach or while diving along the seabed. A pretty find — can be stored in a cabinet."
            },
            shell: {
                label: "Shell", plural: "Shells", verb: "pick up", got: "+1 Shell picked up.",
                desc: "A small shell from the beach or the seabed. A collectible — can be stored in a cabinet."
            },
            porcini: {
                label: "Porcini", plural: "Porcini", verb: "pick",
                eaten: "You ate a porcini. Fresh from the forest and tasty.",
                desc: "Picked deep in the forest. Eat it to ease hunger. Can be stored in a cabinet."
            },
            chanterelle: {
                label: "Chanterelle", plural: "Chanterelles", verb: "pick",
                eaten: "You ate a chanterelle. Fresh from the forest and tasty.",
                desc: "Picked deep in the forest. Eat it to ease hunger. Can be stored in a cabinet."
            },
            parasol: {
                label: "Parasol mushroom", plural: "Parasol mushrooms", verb: "pick",
                eaten: "You ate a parasol mushroom. Fresh from the forest and tasty.",
                desc: "Picked deep in the forest. Eat it to ease hunger. Can be stored in a cabinet."
            },
            russula: {
                label: "Russula", plural: "Russulas", verb: "pick",
                eaten: "You ate a russula. Fresh from the forest and tasty.",
                desc: "Picked deep in the forest. Eat it to ease hunger. Can be stored in a cabinet."
            },
            flyAgaric: {
                label: "Fly agaric", plural: "Fly agarics", verb: "pick", useText: "Don't eat — poisonous!",
                eaten: "You'd better not eat the fly agaric — it's poisonous!",
                desc: "Poisonous! The fly agaric is not food — just a pretty, dangerous find from deep in the forest. Can be stored in a cabinet."
            },
            daisy: {
                label: "Daisy", plural: "Daisies", verb: "pick",
                desc: "Picked in a flower meadow. A pretty find — can be stored in a cabinet."
            },
            poppy: {
                label: "Poppy", plural: "Poppies", verb: "pick",
                desc: "Picked in a flower meadow. A pretty find — can be stored in a cabinet."
            },
            cornflower: {
                label: "Cornflower", plural: "Cornflowers", verb: "pick",
                desc: "Picked in a flower meadow. A pretty find — can be stored in a cabinet."
            },
            buttercup: {
                label: "Buttercup", plural: "Buttercups", verb: "pick",
                desc: "Picked in a flower meadow. A pretty find — can be stored in a cabinet."
            },
            lavender: {
                label: "Lavender", plural: "Lavender", verb: "pick",
                desc: "Picked in a flower meadow. A pretty find — can be stored in a cabinet."
            },
            clover: {
                label: "Clover blossom", plural: "Clover blossoms", verb: "pick",
                desc: "Picked in a flower meadow. A pretty find — can be stored in a cabinet."
            },
            birchBark: {
                label: "Birch bark", plural: "Birch bark", verb: "cut",
                desc: "Cut from a living birch. In a clay pot over a campfire it turns into birch glue. Can be stored in a cabinet."
            },
            clay: {
                label: "Clay", plural: "Clay", verb: "dig up",
                desc: "Found while digging, most often in damp soil near a river or lake. Shape 3 clay into a clay pot, or fire it into bricks in the furnace. Can be stored in a cabinet."
            },
            clayPot: {
                label: "Clay pot", plural: "Clay pots", verb: "make", need: "Clay pot needed (3 clay)", wait: "waiting for the clay pot",
                desc: "A working pot for making birch glue at a campfire — not for drinking, and it isn't used up. Can be stored in a cabinet.",
                missing: "{name} takes a clay pot (3 clay, key B)."
            },
            birchGlue: {
                label: "Birch glue", plural: "Birch glue", verb: "make",
                desc: "Rendered from birch bark in a clay pot over a campfire — combine it with wood to make torches (key B, Supplies). Can be stored in a cabinet."
            },
            torch: {
                label: "Torch", plural: "Torches", verb: "make", useText: "Light (T)", makeText: "Make",
                desc: "Made from 1 birch glue and 1 wood (makes 2). Light it with T — each torch burns for five minutes and is used up. Can be stored in a cabinet."
            },
            reed: {
                label: "Reed", plural: "Reeds", verb: "cut",
                desc: "Cut with a knife on the banks of lakes and rivers. A building material: bind 6 reeds into a mat. Can be stored in a cabinet."
            },
            sleepMat: {
                label: "Mat", plural: "Mats", verb: "roll up", useText: "Lay out", makeText: "Make",
                desc: "A rolled-up reed mat. Lay it out, sleep on it and take it with you again. Can be stored in a cabinet."
            },
            branch: {
                label: "Branch", plural: "Branches", verb: "cut off",
                desc: "A branch from a living tree (machete, key Q) or from grass. Material for the bow, spear, sickle, trowel, machete and arrows. Can be stored in a cabinet."
            },
            grassTuft: {
                label: "Grass tuft", plural: "Grass tufts", verb: "cut",
                desc: "Cut from grass with the sickle (9) or machete (Q). Fletching for arrows and material for the bow. Can be stored in a cabinet."
            },
            arrow: {
                label: "Arrow", plural: "Arrows", verb: "make", makeText: "Make arrows",
                desc: "An arrow for the bow (key 7, hold E to aim in first person, release to shoot). 1 branch, 1 stone and 1 grass tuft make 3 arrows. Can be stored in a cabinet."
            },
            meat: {
                label: "Raw meat", plural: "Raw meat", verb: "butcher", amount: "raw meat",
                eaten: "You ate raw meat. Hearty and good — but it would be better cooked!",
                desc: "Raw meat from hunting with bow or spear, cut from your kill with the knife. A campfire turns it into a roast, the smokehouse into extra-filling smoked meat. Eat it to ease hunger. Can be stored in a cabinet."
            },
            coal: {
                label: "Coal", plural: "Coal", verb: "mine",
                desc: "A rare bonus material from rocks and rock faces. Black coal — fuel for the furnace and forge. Can be stored in a cabinet."
            },
            quartz: {
                label: "Quartz crystal", plural: "Quartz crystals", verb: "mine",
                desc: "A rare bonus material from rocks and rock faces. A clear quartz crystal. Can be stored in a cabinet."
            },
            ironOre: {
                label: "Iron ore", plural: "Iron ore", verb: "mine",
                desc: "A rare bonus material from rocks and rock faces. Rust-red iron ore. Can be stored in a cabinet."
            },
            copperOre: {
                label: "Copper ore", plural: "Copper ore", verb: "mine",
                desc: "A rare bonus material from rocks and rock faces. Copper ore with green veins. Can be stored in a cabinet."
            },
            sulfur: {
                label: "Sulfur", plural: "Sulfur", verb: "mine",
                desc: "A rare bonus material from rocks and rock faces. Yellow sulfur that smells of rotten eggs. Can be stored in a cabinet."
            },
            goldNugget: {
                label: "Gold nugget", plural: "Gold nuggets", verb: "mine",
                desc: "A very rare bonus material from rocks and rock faces. A real gold nugget! Can be stored in a cabinet."
            },
            brick: {
                label: "Brick", plural: "Bricks", verb: "fire", makeText: "Fire bricks",
                desc: "Fired from clay in the furnace (2 clay + 1 wood, charcoal or coal = 2 bricks, 3 with charcoal). Building material for stone foundations and walls (key B, Build). Can be stored in a cabinet."
            },
            charcoal: {
                label: "Charcoal", plural: "Charcoal", verb: "burn", makeText: "Make charcoal",
                desc: "Wood charred in the charcoal kiln (3 wood = 2 charcoal). A hot fuel: it gives you one extra brick in the furnace and smelts ore in the forge. Can be stored in a cabinet."
            },
            ironBar: {
                label: "Iron bar", plural: "Iron bars", verb: "smelt", makeText: "To the forge",
                desc: "Smelted from 2 iron ore in the forge. Together with a copper bar you can forge it into 4 metal parts. Can be stored in a cabinet."
            },
            copperBar: {
                label: "Copper bar", plural: "Copper bars", verb: "smelt", makeText: "To the forge",
                desc: "Smelted from 2 copper ore in the forge. Together with an iron bar you can forge it into 4 metal parts. Can be stored in a cabinet."
            },
            metalParts: {
                label: "Metal part", plural: "Metal parts", verb: "forge", makeText: "To the forge",
                desc: "Forged from iron and copper bars on the forge's anvil (makes 4). Fittings for doors, floors and stone stairs (key B, Build). Can be stored in a cabinet."
            },
            grain: {
                label: "Grain", plural: "Grain", verb: "harvest",
                desc: "From wild grain in the meadows, from your own field or from old clay jars. Till a field with the hoe, then sow: 1 grain grows into {yield}. 3 grain make 1 flour for bread. Can be stored in a cabinet."
            },
            smokedFish: {
                label: "Smoked fish", plural: "Smoked fish", verb: "smoke",
                eaten: "You ate smoked fish. Far more filling than raw!",
                desc: "Smoked over wood or charcoal in the smokehouse. Far more filling than raw fish, and it keeps in the cabinet. Eat it to ease hunger."
            },
            smokedMeat: {
                label: "Smoked meat", plural: "Smoked meat", verb: "smoke",
                eaten: "You ate smoked meat. Far more filling than raw!",
                desc: "Smoked over wood or charcoal in the smokehouse. Far more filling than raw meat, and it keeps in the cabinet. Eat it to ease hunger."
            },
            smokedCrab: {
                label: "Smoked crab", plural: "Smoked crabs", verb: "smoke",
                eaten: "You ate a smoked crab. Far more filling than raw!",
                desc: "Smoked over wood or charcoal in the smokehouse. Far more filling than raw crab, and it keeps in the cabinet. Eat it to ease hunger."
            },
            flour: {
                label: "Flour", plural: "Flour", verb: "grind",
                desc: "Ground from 3 grain (key B, Supplies). Bake 2 flour into bread at a campfire. Can be stored in a cabinet."
            },
            bread: {
                label: "Bread", plural: "Bread", verb: "bake",
                eaten: "You ate some bread. Freshly baked and really filling!",
                desc: "Baked at a campfire. Really filling. Can be stored in a cabinet."
            },
            roast: {
                label: "Roast", plural: "Roasts", verb: "cook", eaten: "You ate a roast. That gives you strength!",
                desc: "Grilled on a stick over the campfire. Far more filling than raw, and it gives you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            pear: {
                label: "Pear", plural: "Pears", verb: "pick", eaten: "You ate a pear. Soft and juicy!",
                desc: "From a pear tree. Eat it to ease hunger and a little thirst — or plant it in a hole to grow a tree of your own. Can be stored in a cabinet."
            },
            plum: {
                label: "Plum", plural: "Plums", verb: "pick", eaten: "You ate a plum. Sweet and juicy!",
                desc: "From a plum tree. Eat it to ease hunger and a little thirst — or plant it in a hole to grow a tree of your own. Can be stored in a cabinet."
            },
            cherry: {
                label: "Cherry", plural: "Cherries", verb: "pick",
                eaten: "You ate some cherries. And spat out the pits!",
                desc: "From a cherry tree. Eat it to ease hunger and a little thirst — or plant it in a hole to grow a tree of your own. Can be stored in a cabinet."
            },
            orange: {
                label: "Orange", plural: "Oranges", verb: "pick",
                eaten: "You ate an orange. So juicy, it quenches your thirst too!",
                desc: "From an orange tree. Eat it to ease hunger and a little thirst — or plant it in a hole to grow a tree of your own. Can be stored in a cabinet."
            },
            walnut: {
                label: "Walnut", plural: "Walnuts", verb: "pick",
                eaten: "You cracked and ate a walnut. That gives you strength!",
                desc: "From a walnut tree. Eat it to ease hunger — or plant it in a hole to grow a tree of your own. Can be stored in a cabinet."
            },
            chestnut: {
                label: "Chestnut", plural: "Chestnuts", verb: "pick",
                eaten: "You ate a chestnut. Mealy and filling!",
                desc: "From a chestnut tree. Eat it to ease hunger — or plant it in a hole to grow a tree of your own. Can be stored in a cabinet."
            },
            hazelnut: {
                label: "Hazelnut", plural: "Hazelnuts", verb: "pick",
                eaten: "You cracked and ate a hazelnut. Crunchy!",
                desc: "From a hazel bush. Eat it to ease hunger — or plant it in a hole to grow a bush of your own. Can be stored in a cabinet."
            },
            fishTrap: {
                label: "Fish trap", plural: "Fish traps", verb: "set", useText: "Set in shallow water", makeText: "Make",
                desc: "A trap woven from branches and reeds. Set it in the shallows of the sea, a river or a lake — it catches fish all by itself (and crabs in the sea), and a float and pole mark the spot. Empty it with F, repair it or pack it up again with E. Can be stored in a cabinet."
            },
            salt: {
                label: "Salt", plural: "Salt", verb: "boil", makeText: "Salt fish / meat",
                desc: "Boiled down from seawater in the salt pan. 1 salt cures 2 fish or 2 raw meat — salted, they are far more filling than raw and keep in the cabinet. Can be stored in a cabinet."
            },
            saltedFish: {
                label: "Salted fish", plural: "Salted fish", verb: "salt",
                eaten: "You ate salted fish. Filling and long-lasting — but it makes you thirsty!",
                desc: "Preserved with salt. Far more filling than raw fish, and it keeps in the cabinet — but it makes you thirsty. Eat it to ease hunger."
            },
            saltedMeat: {
                label: "Salted meat", plural: "Salted meat", verb: "salt",
                eaten: "You ate salted meat. Hearty and filling — but it makes you thirsty!",
                desc: "Preserved with salt. Far more filling than raw meat, and it keeps in the cabinet — but it makes you thirsty. Eat it to ease hunger."
            },
            frog: {
                label: "Frog", plural: "Frogs", verb: "catch",
                eaten: "You ate frog legs. Tender, but there's not much on them.",
                desc: "Caught with the net on a quiet bank where water lilies grow. Frog legs ease hunger a little, and more when grilled or fried at a campfire. Can be stored in a cabinet."
            },
            worm: {
                label: "Earthworm", plural: "Earthworms", verb: "dig up",
                desc: "Dug up in a meadow with the shovel (or the trowel). Fishing bait: it goes on the hook automatically when you cast, and the fish that bites eats it. Without an earthworm no fish will bite — so dig in a meadow first, then fish from the bank and reel in with a left click when you get a bite. Can be stored in a cabinet."
            },
            butterfly: {
                label: "Butterfly", plural: "Butterflies", verb: "catch", useText: "Release",
                desc: "Caught with the net in a flower meadow — easiest while it sits on a blossom. A collectible, not food: you can release it from the inventory and watch it flutter away. Can be stored in a cabinet."
            },
            pan: {
                label: "Frying pan", plural: "Frying pans", verb: "forge", makeText: "To the forge", need: "Frying pan needed (forge)", wait: "waiting for the frying pan",
                desc: "An iron frying pan. At a campfire (E) you can fry fish, meat, crabs and frog legs in it, always two at a time, or cook an island skillet from fish, meat and porcini. More filling than grilling on a stick. The pan is never used up; make a new one in the forge from 1 iron bar and 1 branch.",
                missing: "You need a frying pan for this (1 iron bar and 1 branch, in the forge)."
            },
            grilledFish: {
                label: "Grilled fish", plural: "Grilled fish", verb: "grill", eaten: "You ate grilled fish. Nice and smoky!",
                desc: "Grilled on a stick over the campfire. Far more filling than raw, and it gives you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            grilledCrab: {
                label: "Grilled crab", plural: "Grilled crabs", verb: "grill",
                eaten: "You ate a grilled crab. A real treat!",
                desc: "Grilled on a stick over the campfire. Far more filling than raw, and it gives you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            grilledFrog: {
                label: "Grilled frog legs", plural: "Grilled frog legs", verb: "grill",
                eaten: "You ate grilled frog legs. Tastes almost like chicken!",
                desc: "Grilled on a stick over the campfire. Far more filling than raw, and they give you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            panFish: {
                label: "Fried fish", plural: "Fried fish", verb: "fry",
                eaten: "You ate fried fish. Crispy outside, tender inside!",
                desc: "Made in a pan at the campfire. Far more filling than raw, and it gives you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            panMeat: {
                label: "Steak", plural: "Steaks", verb: "fry",
                eaten: "You ate a steak. Now that gives you strength!",
                desc: "Made in a pan at the campfire. Far more filling than raw, and it gives you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            panCrab: {
                label: "Fried crab", plural: "Fried crabs", verb: "fry", eaten: "You ate a fried crab. Delicious!",
                desc: "Made in a pan at the campfire. Far more filling than raw, and it gives you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            panFrog: {
                label: "Fried frog legs", plural: "Fried frog legs", verb: "fry",
                eaten: "You ate fried frog legs. Tender and crispy!",
                desc: "Made in a pan at the campfire. Far more filling than raw, and they give you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            islandPan: {
                label: "Island skillet", plural: "Island skillets", verb: "cook",
                eaten: "You ate an island skillet. The best meal on the island!",
                desc: "Made in a pan at the campfire. Far more filling than raw food, and it gives you strength (Hunger +{hunger}). Can be stored in a cabinet."
            },
            rope: {
                label: "Rope", plural: "Ropes", verb: "twist", makeText: "Make",
                desc: "Twisted from 4 grass tufts or 3 reeds. Climb into a treetop and tie it there with G: the rope gets you up fast and down even faster. Also used for ladders and wells. Can be stored in a cabinet."
            },
            ladder: {
                label: "Ladder", plural: "Ladders", verb: "build", useText: "Lean against", makeText: "Make",
                desc: "A good five meters long. Lean it against a tree or rock face to climb twice as fast, safely and with hardly any effort. If the rock is higher, add the next ladder at the top with G. Press E at the foot to take it with you again. Can be stored in a cabinet."
            }
        },
        tools: {
            axe: {
                label: "Axe",
                desc: "Fell trees and gather wood",
                take: "Equip the axe",
                fellTake: "<b>1</b> — equip the axe, then cut down the {label}",
                fell: "Cut down",
                fellPrompt: "<b>E</b> — {label}: cut down ({blows} {blows|blow|blows} to go)",
                fellDesc: "With the axe, {blows} {blows|blow|blows} to go.",
                cutTake: "<b>1</b> — equip the axe, then cut up the fallen trunk",
                cut: "Cut up",
                cutPrompt: "<b>E</b> — chop up {label} ({left} {left|piece|pieces} left; saw <b>6</b> gives more wood)"
            },
            shovel: {
                label: "Shovel",
                desc: "Dig holes, plant apples and dig up earthworms in meadows as fishing bait",
                nextMode: "{told} Switch with G or X: {name}."
            },
            hammer: {
                label: "Hammer",
                desc: "Needed for a bed, a cabinet, a well and your own house; smashes large rocks",
                buildMore: "Hammer equipped. Choose parts with G or X.",
                take: "Equip the hammer",
                breakTake: "<b>3</b> — equip the hammer, then smash the rock",
                breakPile: "<b>E</b> — smash the pile of stones with the hammer",
                breakRock: "<b>E</b> — smash the rock with the hammer ({blows} {blows|blow|blows} to go, 1–3 stones each)",
                breakFace: "Break stone and rare finds out of the rock face with the hammer. Cracks stay, worn-out spots recover over days."
            },
            rod: {
                label: "Fishing rod", made: "Fishing rod made",
                desc: "Aim from the bank to cast (hold the left click and let go), wait, and reel in with a left click when you get a bite — an earthworm goes on the hook automatically, and without bait no fish will bite. Dig up earthworms in meadows with the shovel; where you can see fish, they bite much more often",
                aim: "Cast",
                loose: "Cast",
                flight: "The white dots show where the float will fly. If the ring is red, there is no deep water there. Let go — cast · <b>Esc</b> — lower the rod",
                tired: "Your arms are trembling — you lower the rod. Get some rest (key X)."
            },
            knife: {
                label: "Knife", made: "Knife made",
                desc: "Cut reeds on the bank and birch bark from living birches (key 5, then left click)",
                take: "Take the knife",
                reedTake: "<b>5</b> — take the knife and cut reeds",
                reedPrompt: "<b>E</b> — cut reeds",
                reedDesc: "With the knife. Building material, for a mat for example.",
                grassPrompt: "<b>E</b> — cut the grass with the knife (gives grass tufts, clears the way)"
            },
            saw: {
                label: "Saw",
                desc: "Saw fallen trunks into pieces (key 6, then left click): more wood per piece and less tiring than the axe",
                take: "Equip the saw",
                cutTake: "<b>6</b> — equip the saw (or the axe <b>1</b>), then cut up the fallen trunk",
                cut: "Saw",
                cutPrompt: "<b>E</b> — saw up {label} ({left} {left|piece|pieces} left)"
            },
            bow: {
                label: "Bow",
                desc: "Shoot arrows (key 7, then left click): aim by looking, the arrow flies in an arc",
                aim: "Aim",
                holdPrompt: "Hold <b>E</b> — draw the bow: the camera moves to the side, white dots show where the arrow will hit (arrows: {arrows}). Release to shoot.",
                loose: "Shoot",
                flight: "The white dots show the flight path, the ring where it lands. Let go — shoot the arrow (arrows: {arrows}) · <b>Esc</b> — lower the bow",
                tired: "Your arms are trembling — you lower the bow. Get some rest (key X).",
                empty: "No arrows left. Make arrows from 1 branch, 1 stone and 1 grass tuft (key B, Supplies) — that gives you 3."
            },
            spear: {
                label: "Spear",
                desc: "Thrust or throw it to hunt (key 8, then left click): deer, wild boars and iguanas. Sneak up crouched (C) — a hit on an unsuspecting animal does more damage. Pick the spear up again and butcher your kill with the knife",
                aim: "Throw the spear",
                holdPrompt: "Hold <b>E</b> — throw the spear (pick it up again afterward). The camera moves to the side, white dots show where it will hit; release to throw.",
                holdAt: "Hold <b>E</b> — throw the spear: {animal}, {meters} m. The camera moves to the side, white dots show where it will hit; release to throw.",
                loose: "Throw",
                flight: "The white dots show the flight path, the ring where it lands. Let go — throw the spear · <b>Esc</b> — lower the spear",
                tired: "Your arms are trembling — you lower the spear. Get some rest (key X).",
                thrust: "Thrust",
                thrustPrompt: "<b>E</b> — thrust with the spear",
                stuck: "The spear is stuck — walk over and pick it up again with F.",
                pickUp: "Pick up the spear",
                pickUpPrompt: "<b>F</b> — pick up the spear again",
                pickedUp: "Spear picked up again.",
                stillOut: "Your spear is still stuck out there — pick it up first."
            },
            sickle: {
                label: "Sickle",
                desc: "Cut reeds and grass quickly (key 9, then left click): more yield, less stamina",
                take: "Take the sickle",
                reedTake: "<b>9</b> — take the sickle and cut reeds",
                reedPrompt: "<b>E</b> — cut reeds with the sickle (yields more)",
                reedDesc: "With the sickle: more reeds and a grass tuft as well.",
                reedMore: "+{got} reeds and +1 grass tuft — the sickle cuts faster and yields more.",
                grassPrompt: "<b>E</b> — cut the grass with the sickle (gives grass tufts, clears the way)",
                reapTake: "<b>E</b> — take the sickle and harvest the grain"
            },
            trowel: {
                label: "Trowel",
                desc: "Dig small holes to search for clay and collect it (key Q or inventory): takes little stamina, but is no substitute for a large hole or a well",
                digPrompt: "<b>E</b> — dig a little with the trowel (look for clay, little stamina; big holes only with the shovel <b>2</b>)"
            },
            machete: {
                label: "Machete",
                desc: "Clear grass and cut branches from living trees (key Q or inventory) without felling the tree",
                grassPrompt: "<b>E</b> — cut the grass with the machete (gives grass tufts, clears the way)",
                prunePrompt: "<b>E</b> — {label}: cut off branches with the machete (cuts left: {pruneN}, the tree stays standing)",
                pruneDesc: "Cut off branches with the machete without felling the tree (cuts left: {pruneN})."
            },
            bandsaw: {
                label: "Band saw",
                desc: "The only tool that can fell the huge, ancient giant trees — the axe and the ordinary saw can't get through the thick trunk. On a fallen trunk it yields the most wood (key Q or inventory)",
                take: "Equip the band saw",
                fellTake: "<b>Q</b> — equip the band saw, then cut down the {label}",
                fell: "Cut down with the band saw",
                fellPrompt: "<b>E</b> — {label}: cut down with the band saw (passes left: {blows}, takes a lot of stamina)",
                fellDesc: "This ancient giant is too thick for axe, saw and machete — only the band saw gets through, pass by pass.",
                cutTake: "<b>Q</b> — equip the band saw, then cut up the fallen trunk",
                cut: "Saw",
                cutPrompt: "<b>E</b> — saw up {label} with the band saw ({left} {left|piece|pieces} left)"
            },
            hoe: {
                label: "Hoe",
                desc: "Till a meadow into a field and sow grain (key Q or inventory, then left click)"
            },
            scythe: {
                label: "Scythe",
                desc: "Harvest ripe grain and mow grass (key Q or inventory, then left click)",
                take: "Take the scythe",
                reapTake: "<b>E</b> — take the scythe and harvest the grain",
                grassPrompt: "<b>E</b> — cut the grass with the scythe (gives grass tufts, clears the way)"
            },
            net: {
                label: "Net",
                desc: "Catch frogs on quiet river banks and lakeshores, and butterflies in flower meadows, and in shallow water fish, too (key Q or inventory, then left click). Sneak up crouched (C), or the frogs will jump into the water",
                take: "Take the net"
            },
            pickaxe: {
                label: "Pickaxe",
                desc: "Knocks ore out of veins, clears rubble and breaks rocks twice as fast as the hammer (key Q or inventory, then left click)",
                take: "Equip the pickaxe",
                breakTake: "<b>Q</b> — equip the pickaxe, then smash the rock",
                breakPile: "<b>E</b> — smash the pile of stones with the pickaxe",
                breakRock: "<b>E</b> — smash the rock with the pickaxe ({blows} {blows|blow|blows} to go, 1–3 stones each)",
                breakFace: "Break stone and rare finds out of the rock face with the pickaxe. Cracks stay, worn-out spots recover over days.",
                clearFall: "<b>E</b> — clear the rubble with the pickaxe ({left} {left|blow|blows} to go)"
            }
        },
        recipes: {
            rope: {
                label: "Rope", made: "Rope twisted",
                desc: "Twisted from 4 grass tufts or 3 reeds. Tied up in a treetop, it gets you back up there quickly; also used for ladders and wells",
                finished: "Rope finished! Tie it up in a treetop (G once you're there) or build with it."
            },
            ladder: {
                label: "Ladder", made: "Ladder built",
                desc: "A good five meters long. Lean it against a tree or rock face (G once you're there) to climb twice as fast, safely and with hardly any effort. On high rock you can stack several. You can take it down again and carry it with you",
                finished: "Ladder finished! Go to a tree or rock face and lean it there with E."
            },
            clayPot: {
                label: "Clay pot", made: "Clay pot shaped",
                desc: "A working pot made of clay — for making birch glue at a campfire, not for drinking",
                finished: "Clay pot finished! Now you can make birch glue at a campfire."
            },
            birchGlue: {
                label: "Birch glue", made: "Birch glue rendered", title: "Make birch glue",
                desc: "Rendered from birch bark in a clay pot over a campfire",
                missing: "Birch glue is made at a campfire — go to a fire.",
                menu: "Render 2 birch bark in the clay pot over the fire.",
                material: "You need 2 birch bark from a birch (knife, key 5).",
                start: "Birch glue is rendering in the clay pot over the fire … Stay near the fire.",
                finished: "Birch glue finished! You keep the clay pot."
            },
            torch: {
                label: "Torch", made: "Torches made",
                desc: "Makes 2 torches: a wooden stick with a head of birch glue. Light one with T, each burns for five minutes",
                need: "You need 1 birch glue and 1 wood",
                start: "Making torches — 2 from 1 birch glue and 1 wood …",
                queued: "Torches queued — 2 from 1 birch glue and 1 wood.",
                finished: "{count} torches finished! Light one with T — each burns for five minutes."
            },
            arrow: {
                label: "Arrows", made: "Arrows made",
                desc: "Makes 3 arrows: a branch with a stone tip and a grass tuft as fletching. For the bow (key 7)",
                start: "Making arrows … Progress is on the left, above the tool belt.", queued: "Arrows queued — up after the current piece.",
                finished: "{count} arrows finished! With the bow (key 7), hold E: the camera moves to the side, white dots show where the arrow will hit, release to shoot."
            },
            brick: {
                label: "Bricks", made: "Bricks fired", title: "Fire bricks",
                desc: "Makes 2 bricks: fire 2 clay with 1 wood, 1 charcoal or 1 coal in the furnace — you have to stand at the furnace. Charcoal burns hotter and makes 3 bricks. Building material for stone foundations and walls (Parts, key B)",
                menu: "Fire 2 clay with {fuel} in the furnace to make {count} bricks.",
                material: "You need 2 clay (dig near a river or lake).",
                start: "Bricks are firing in the furnace — 2 clay and {fuel} make {count}. Stay near the furnace.",
                queued: "Bricks queued — 2 clay and {fuel} make {count}.",
                finished: "{count} bricks finished! Building material for stone foundations and walls (key B, Build)."
            },
            charcoal: {
                label: "Charcoal", made: "Charcoal burned", title: "Burn charcoal", material: "You need 3 wood.",
                desc: "Makes 2 charcoal: let 3 wood char slowly in the charcoal kiln — you have to stay nearby. A hot fuel for the furnace and forge",
                menu: "Char 3 wood in the kiln to make {count} charcoal.",
                start: "Wood is charring in the kiln — 3 wood make {count} charcoal. Stay near the kiln, it takes a while.",
                finished: "{count} charcoal finished! A hot fuel for the furnace and forge."
            },
            ironBar: {
                label: "Iron bar", made: "Iron bar smelted", title: "Smelt iron bar", fuelNeed: "You need {fuel} for this — wood does not get hot enough.",
                desc: "Smelt 2 iron ore with 1 charcoal or 1 coal in the forge — you have to stand at the forge. Wood alone doesn't burn hot enough",
                start: "Iron bar is being smelted in the forge … Stay near the forge.",
                finished: "Iron bar finished! Forge it into metal parts together with a copper bar."
            },
            copperBar: {
                label: "Copper bar", made: "Copper bar smelted", title: "Smelt copper bar", fuelNeed: "You need {fuel} for this — wood does not get hot enough.",
                desc: "Smelt 2 copper ore with 1 charcoal or 1 coal in the forge — you have to stand at the forge",
                start: "Copper bar is being smelted in the forge … Stay near the forge.",
                finished: "Copper bar finished! Forge it into metal parts together with an iron bar."
            },
            metalParts: {
                label: "Metal parts", made: "Metal parts forged", title: "Forge metal parts",
                desc: "Makes 4 metal parts: forge 1 iron bar and 1 copper bar into fittings on the forge's anvil. For doors, floors and stone stairs (Parts, key B)",
                start: "Metal parts are being forged on the anvil — 1 iron bar and 1 copper bar make {count}.",
                finished: "{count} metal parts finished! For doors, floors and stone stairs (key B, Build)."
            },
            smokedFish: {
                label: "Smoked fish", made: "Fish smoked", title: "Smoke fish", fuelNeed: "You need {fuel} for the smoke.",
                desc: "Makes 2 smoked fish: hang 2 raw fish in the smokehouse with 1 wood or 1 charcoal — you have to stay nearby. Smoked fish is far more filling than raw and keeps in the cabinet",
                start: "{name} is hanging in the smoke — 2 raw pieces with {fuel} make {count} smoked ones. Stay near the smokehouse, it takes a while.",
                finished: "{count}× {name} finished! Far more filling than raw — eat it with key I or store it in the cabinet for later."
            },
            smokedMeat: {
                label: "Smoked meat", made: "Meat smoked", title: "Smoke meat", fuelNeed: "You need {fuel} for the smoke.",
                desc: "Makes 2 smoked meat: hang 2 raw meat in the smokehouse with 1 wood or 1 charcoal — you have to stay nearby. Smoked meat is far more filling than raw and keeps in the cabinet",
                start: "{name} is hanging in the smoke — 2 raw pieces with {fuel} make {count} smoked ones. Stay near the smokehouse, it takes a while.",
                finished: "{count}× {name} finished! Far more filling than raw — eat it with key I or store it in the cabinet for later."
            },
            smokedCrab: {
                label: "Smoked crab", made: "Crab smoked", title: "Smoke crab", fuelNeed: "You need {fuel} for the smoke.",
                desc: "Makes 2 smoked crabs: hang 2 raw crabs in the smokehouse with 1 wood or 1 charcoal — you have to stay nearby. Smoked crab is far more filling than raw and keeps in the cabinet",
                start: "{name} is hanging in the smoke — 2 raw pieces with {fuel} make {count} smoked ones. Stay near the smokehouse, it takes a while.",
                finished: "{count}× {name} finished! Far more filling than raw — eat it with key I or store it in the cabinet for later."
            },
            fishTrap: {
                label: "Fish trap", made: "Fish trap woven",
                desc: "A trap woven from branches and reeds, with a float and pole. Set it in the shallows of the sea, a river or a lake (from the inventory, or with an empty hand and E) — it catches fish all by itself, and crabs in the sea, until you empty it with F. After a few hauls it wears out and can be repaired with 2 reeds and 1 branch (key E at the trap)",
                start: "Weaving the fish trap from branches and reeds … Set it in shallow water afterwards.",
                finished: "Fish trap finished! Set it in the shallows of the sea, a river or a lake (inventory, or empty hand and E) — it then catches fish all by itself."
            },
            salt: {
                label: "Salt", made: "Salt boiled", title: "Boil salt", fuelNeed: "You need {fuel} to boil it down.", extra: "plus seawater",
                desc: "Makes 2 salt: boil down seawater in the salt pan with 1 wood or 1 charcoal — the pan has to stand close to the sea, and you have to stay nearby. Salt preserves fish and meat and makes them more filling",
                menu: "Boil down seawater in the pan with {fuel} to make {count} salt.",
                start: "Seawater is boiling down in the pan — stay nearby while it turns to salt (makes {count}).",
                finished: "{count} salt finished! Use it to salt fish and meat (key B, Supplies) — long-lasting and filling."
            },
            saltedFish: {
                label: "Salted fish", made: "Fish salted", title: "Salt fish",
                desc: "Makes 2 salted fish: rub 2 raw fish with 1 salt. Far more filling than raw fish, keeps in the cabinet — but makes you thirsty",
                start: "{name}: rubbing in the salt — makes {count} that will keep.",
                finished: "{count}× {name} finished! Far more filling than raw — eat it with key I or store it in the cabinet for later."
            },
            saltedMeat: {
                label: "Salted meat", made: "Meat salted", title: "Salt meat",
                desc: "Makes 2 salted meat: rub 2 raw meat with 1 salt. Far more filling than raw meat, keeps in the cabinet — but makes you thirsty",
                start: "{name}: rubbing in the salt — makes {count} that will keep.",
                finished: "{count}× {name} finished! Far more filling than raw — eat it with key I or store it in the cabinet for later."
            },
            flour: {
                label: "Flour", made: "Flour ground",
                desc: "Grain ground between two stones — for baking bread (key B, Supplies)",
                start: "Grinding grain into flour between two stones …",
                finished: "Flour finished! Now you can bake bread at a campfire.",
                tooFew: "Flour finished. You need 2 for bread."
            },
            roast: {
                label: "Roast", title: "Roast meat on a stick", made: "Meat roasted",
                desc: "Raw meat from the hunt, roasted at a campfire. Really filling and gives you strength; can be stored in a cabinet",
                start: "{name} is cooking over the fire … Stay nearby.",
                finished: "{name} finished! Eat it warm (key I) or store it in the cabinet."
            },
            grilledFish: {
                label: "Grilled fish", title: "Grill fish on a stick", made: "Fish grilled",
                desc: "1 fish, grilled on a stick over the campfire. More filling than raw",
                start: "{name} is cooking over the fire … Stay nearby.",
                finished: "{name} finished! Eat it warm (key I) or store it in the cabinet."
            },
            grilledCrab: {
                label: "Grilled crab", title: "Grill crab on a stick", made: "Crab grilled",
                desc: "1 crab, grilled on a stick over the campfire. More filling than raw",
                start: "{name} is cooking over the fire … Stay nearby.",
                finished: "{name} finished! Eat it warm (key I) or store it in the cabinet."
            },
            grilledFrog: {
                label: "Grilled frog legs", title: "Grill frog legs on a stick", made: "Frog legs grilled",
                desc: "1 frog, grilled on a stick over the campfire. More filling than raw",
                start: "{name} are cooking over the fire … Stay nearby.",
                finished: "{name} finished! Eat them warm (key I) or store them in the cabinet."
            },
            pan: {
                label: "Frying pan", made: "Frying pan forged", title: "Forge frying pan",
                desc: "An iron frying pan with a wooden handle, made in the forge. Use it to fry and cook at a campfire; it is never used up",
                finished: "Frying pan finished! Use it at a campfire to fry fish, meat, crabs and frog legs."
            },
            panFish: {
                label: "Fried fish", title: "Fry fish in the pan", made: "Fish fried in the pan",
                desc: "Makes 2 fried fish: 2 fish, fried crisp in the pan at a campfire. More filling than grilled",
                start: "{name} is sizzling in the pan … Stay nearby.",
                finished: "{count}× {name} finished! Eat it warm (key I) or store it in the cabinet."
            },
            panMeat: {
                label: "Steak", title: "Fry steak in the pan", made: "Steak fried",
                desc: "Makes 2 steaks: 2 raw meat, fried in the pan at a campfire. More filling than a roast on a stick",
                start: "{name} is sizzling in the pan … Stay nearby.",
                finished: "{count}× {name} finished! Eat it warm (key I) or store it in the cabinet."
            },
            panCrab: {
                label: "Fried crab", title: "Fry crab in the pan", made: "Crab fried in the pan",
                desc: "Makes 2 fried crabs in the pan at a campfire. More filling than grilled",
                start: "{name} is sizzling in the pan … Stay nearby.",
                finished: "{count}× {name} finished! Eat it warm (key I) or store it in the cabinet."
            },
            panFrog: {
                label: "Fried frog legs", title: "Fry frog legs in the pan", made: "Frog legs fried in the pan",
                desc: "Makes 2 servings: the legs of 2 frogs, fried in the pan at a campfire. More filling than grilled",
                start: "{name} are sizzling in the pan … Stay nearby.",
                finished: "{count}× {name} finished! Eat them warm (key I) or store them in the cabinet."
            },
            islandPan: {
                label: "Island skillet", title: "Cook island skillet", made: "Island skillet cooked",
                desc: "Makes 2 servings: fish, meat and porcini cooked together in the pan at a campfire. The best meal on the island",
                start: "{name} is sizzling in the pan … Stay nearby.",
                finished: "{count}× {name} finished! Eat it warm (key I) or store it in the cabinet."
            },
            bread: {
                prompt: "<b>E</b> — bake bread at the campfire (2 flour)",
                label: "Bread", made: "Bread baked", title: "Bake bread", menu: "From 2 flour, over the fire.",
                desc: "Baked at a campfire. Really filling, and it keeps in the cabinet",
                missing: "Bread is baked at a campfire — go to a fire.",
                material: "You need 2 flour (3 grain each — key B, Supplies).",
                start: "Bread is baking over the fire … Stay nearby.",
                finished: "Bread finished! It's really filling."
            }
        },
        buildings: {
            fire: {
                label: "Campfire", one: "a campfire", built: "First campfire built",
                desc: "Keeps you warm at night — works anywhere on the island",
                finished: "The campfire is burning! Stay close to it at night.",
                finishedAgain: "Another campfire! Now you can make it through the night far from the beach, too."
            },
            mat: {
                label: "Reed mat", one: "a reed mat", built: "Reed mat bound",
                desc: "A sleeping mat bound from reeds. Roll it up and take it with you — cut reeds with the knife along lakes and rivers",
                finished: "Your mat is ready. With E you sleep on it, or roll it up and take it along.",
                prompt: "<b>E</b> — sleep on the mat: how long do you want to sleep?",
                sleep: "Sleep on the mat",
                sleeping: "You are sleeping on the mat.",
                sitting: "You are sitting on the mat and recovering.",
                wake: "Don't worry: you will wake up on your mat — your things, buildings and discovered places are still there.",
                pack: "Roll up mat",
                packHint: "Puts the mat in your inventory. You can lay it out again somewhere else.",
                packed: "Mat rolled up and packed. Lay it out from the inventory (key I).",
                laidOut: "Mat rolled out. You can sleep here.",
                noRoom: "There is no room for the mat here — find a clear, level spot on land."
            },
            bed: {
                label: "Bed", one: "a bed", built: "Bed built", desc: "Sleep comfortably and recover well",
                finished: "Your bed is ready! You'll sleep especially well here.",
                prompt: "<b>E</b> — sleep in bed: how long do you want to sleep?",
                sleep: "Sleep",
                sleeping: "You are sleeping in bed.",
                sitting: "You are sitting on the bed and recovering quickly.",
                wake: "Don't worry: you will wake up in your bed — your things, buildings and discovered places are still there."
            },
            chest: {
                label: "Chest", one: "a chest", built: "Chest built",
                desc: "A simple wooden chest with a lid — store supplies (12 slots), no hammer needed",
                finished: "Your chest is ready! Open it with key E to store supplies.",
                open: "Open chest",
                close: "Close chest",
                openPrompt: "<b>E</b> — open the chest ({used}/{slots} slots used)",
                isOpen: "The chest is open — <b>E</b> or <b>Esc</b> closes it again.",
                full: "The chest is full — there is no slot left for {label}.",
                none: "There are no {label} in the chest.",
                noTool: "{label}: not in the chest.",
                put: "Put {moved} × {label} into the chest.",
                taken: "Took {moved} × {label} out of the chest.",
                toolPut: "{label} put into the chest — no longer on your belt.",
                toolTaken: "{label} taken out of the chest — back on your belt.",
                used: "{used} of {slots} slots used.",
                allUsed: "{used} of {slots} slots used — the chest is full!",
                count: "In the chest: {stored} · With you: {carried}",
                toolOnBelt: "In the chest: {stored} · On your belt: yes",
                toolNotOnBelt: "In the chest: {stored} · On your belt: no",
                emptyFirst: "Empty the chest first."
            },
            cabinet: {
                label: "Cabinet", one: "a cabinet", built: "Cabinet built",
                desc: "A wooden cabinet with doors and shelves — store supplies (24 slots)",
                finished: "Your cabinet is ready! Walk up and open it with key E to store supplies.",
                open: "Open cabinet",
                close: "Close cabinet",
                openPrompt: "<b>E</b> — open the cabinet ({used}/{slots} slots used)",
                isOpen: "The cabinet is open — <b>E</b> or <b>Esc</b> closes it again.",
                full: "The cabinet is full — there is no slot left for {label}.",
                none: "There are no {label} in the cabinet.",
                noTool: "{label}: not in the cabinet.",
                put: "Put {moved} × {label} into the cabinet.",
                taken: "Took {moved} × {label} out of the cabinet.",
                toolPut: "{label} put into the cabinet — no longer on your belt.",
                toolTaken: "{label} taken out of the cabinet — back on your belt.",
                used: "{used} of {slots} slots used.",
                allUsed: "{used} of {slots} slots used — the cabinet is full!",
                count: "In the cabinet: {stored} · With you: {carried}",
                toolOnBelt: "In the cabinet: {stored} · On your belt: yes",
                toolNotOnBelt: "In the cabinet: {stored} · On your belt: no",
                emptyFirst: "Empty the cabinet first."
            },
            fishTrap: {
                label: "Fish trap",
                lay: "Set the fish trap",
                layHint: "Set it here in the shallows — from then on it catches by itself. A float and a pole mark the spot.",
                layShort: "Set the trap",
                layPrompt: "<b>E</b> — set the fish trap here in the shallows. It then catches fish by itself.",
                layPromptFish: "<b>E</b> — set the fish trap here in the shallows. You can see fish there — a good spot!",
                layPromptSea: "<b>E</b> — set the fish trap here in the shallows. In the sea it catches fish and crabs.",
                noneLeft: "You have no fish trap with you — weave one from 4 branches and 4 reeds (key B, Supplies).",
                tooClose: "There is already a trap here — set this one a bit farther away.",
                notHere: "A fish trap belongs in the shallows: stand on the shore of the sea, a river or a lake and look at the water, about knee- to waist-deep.",
                laid: "Fish trap set. It catches fish by itself — a float and a pole mark the spot, empty it later with F.",
                laidFish: "Fish trap set — you can see fish here, so it should pay off. A float and a pole mark the spot; empty it later with F.",
                laidSea: "Fish trap set in the sea. It catches fish and crabs by itself — a float and a pole mark the spot, empty it later with F.",
                empty: "Empty the trap",
                emptyPrompt: "<b>F</b> — empty the fish trap ({count} {count|catch|catches} inside) · Once it is empty you can repair it or pack it up",
                waitingPrompt: "Fish trap: still empty, it goes on fishing. <b>E</b> — repair or pack up",
                wornPrompt: "Fish trap: the wickerwork is worn out and catches nothing more. <b>E</b> — repair with 2 reeds and 1 branch or pack up",
                worn: "The trap is worn out and won't catch anything more — repair it with 2 reeds and 1 branch (key E).",
                stillEmpty: "The trap is still empty. Give it a few hours — it fills best overnight.",
                emptied: "Trap emptied: {list}.",
                fish: "+{fish} {fish|fish|fish}",
                crab: "+{crab} {crab|crab|crabs}",
                wornNow: "The wickerwork is worn out now — repair the trap with 2 reeds and 1 branch (key E), or it won't catch anything more.",
                wearing: "The wickerwork is wearing thin (times it can still be emptied: {durability}) — repair it with 2 reeds and 1 branch (key E).",
                goesOn: "It goes right on fishing.",
                repair: "Repair the fish trap",
                repairFine: "The wickerwork is still in good shape.",
                repairHint: "Renew the wickerwork with 2 reeds and 1 branch (times it can still be emptied: {durability}).",
                stillGood: "The trap is still in good shape.",
                repairNeeds: "To repair it you need 2 reeds and 1 branch.",
                repaired: "Trap repaired — the wickerwork holds again.",
                pack: "Pack up the fish trap",
                packHint: "Pull out the trap along with its catch and take it with you.",
                packWornHint: "Pull out the worn trap; the branches can still be used.",
                packed: "Fish trap packed up again.",
                packedCatch: "You took the catch along, too.",
                packedWorn: "Worn-out trap taken out — the branches are still useful (+2 branches).",
                packedWornCatch: "There was a catch inside, too."
            },
            hut: {
                label: "Hut", one: "a hut", built: "Hut built",
                desc: "Big enough to walk in and sleep",
                finished: "Your hut is ready! Go inside and get a good night's sleep.",
                finishedAgain: "Another hut! Your network of outposts is growing.",
                prompt: "<b>E</b> — sleep in the hut: how long do you want to sleep?",
                sleep: "Sleep",
                sleeping: "You are sleeping in the hut.",
                wake: "Don't worry: you will wake up by your hut — your things, buildings and discovered places are still there.",
                onMap: "My hut"
            },
            house: {
                label: "House", one: "a house", built: "House built",
                desc: "A proper house with windows, a chimney and a porch",
                finished: "Your house is ready! Go in through the door — it's warm and safe inside.",
                finishedAgain: "Another house! The island is starting to feel like home.",
                prompt: "<b>E</b> — sleep in the house: how long do you want to sleep?",
                sleep: "Sleep",
                sleeping: "You are sleeping in the house.",
                wake: "Don't worry: you will wake up in your house — your things, buildings and discovered places are still there.",
                onMap: "My house"
            },
            well: {
                label: "Well", one: "a well", built: "Well built",
                desc: "A stone well with a bucket on a rope and fresh water — drink and fill your drinking vessel",
                finished: "Your well is ready! Here you can drink and fill your drinking vessel at any time.",
                drunk: "Fresh well water — your thirst is quenched."
            },
            hole: {
                drunk: "You drink from the water hole. Your thirst is quenched.",
                nearlyEmpty: "The water hole is almost empty — it slowly refills."
            },
            furnace: {
                label: "Furnace", one: "a furnace", built: "Furnace built",
                desc: "A furnace of stone and clay: fire clay into bricks with wood, charcoal or coal (press E at the furnace). Bricks are the material for stone foundations and walls",
                finished: "Your furnace is ready! Press E here to fire bricks from 2 clay and 1 wood, 1 charcoal or 1 coal.",
                use: "Fire bricks",
                ready: "<b>E</b> — fire bricks at the furnace (2 clay + 1 wood = 2 bricks)",
                readyCharcoal: "<b>E</b> — fire bricks at the furnace (2 clay + 1 charcoal = 3 bricks)",
                readyCoal: "<b>E</b> — fire bricks at the furnace (2 clay + 1 coal = 2 bricks)",
                need: "<b>E</b> — fire bricks at the furnace — for this you need 2 clay (dig near water)",
                needFuel: "<b>E</b> — fire bricks at the furnace — for this you need 1 wood, 1 charcoal or 1 coal as fuel",
                stillHot: "The furnace is still glowing."
            },
            kiln: {
                label: "Charcoal kiln", one: "a charcoal kiln", built: "Charcoal kiln built",
                desc: "A kiln of wood, earth and stone: wood slowly chars into charcoal inside (press E at the kiln) — a hot fuel for the furnace and forge",
                finished: "Your charcoal kiln is ready! Press E here to char 3 wood into 2 charcoal.",
                use: "Make charcoal",
                ready: "<b>E</b> — make charcoal at the kiln (3 wood = 2 charcoal, takes a while)",
                need: "<b>E</b> — make charcoal at the kiln — for this you need 3 wood",
                stillHot: "The kiln is still smoking."
            },
            forge: {
                label: "Forge", one: "a forge", built: "Forge built",
                desc: "A forge of stone, wood and clay with hearth, bellows and anvil: smelt iron ore and copper ore into bars with charcoal or coal, and forge metal parts (press E at the forge)",
                finished: "Your forge is ready! Press E here to smelt ore into bars and forge metal parts.",
                use: "Open the forge",
                ready: "<b>E</b> — smelt ore and forge metal parts at the forge (recipes in the Supplies menu)",
                stillHot: "The hearth is still glowing."
            },
            smokehouse: {
                label: "Smokehouse", one: "a smokehouse", built: "Smokehouse built",
                desc: "A smoking chamber of stone, wood and clay with a hearth below and hanging poles above: wood or charcoal smoke turns raw fish, meat and crabs into long-lasting, extra-filling supplies (press E at the smokehouse)",
                finished: "Your smokehouse is ready! Press E here to hang fish, meat and crabs in the smoke — smoked, they are far more filling and keep in the cabinet.",
                use: "Open the smokehouse",
                ready: "<b>E</b> — smoke fish, meat and crabs at the smokehouse (recipes in the Supplies menu)",
                stillHot: "The chimney is still smoking."
            },
            saltPan: {
                label: "Salt pan", one: "a salt pan", built: "Salt pan built",
                desc: "A shallow pan of stone and clay over its own hearth: build it close to the sea and boil seawater down to salt with wood or charcoal (press E at the pan). Salt preserves fish and meat",
                finished: "Your salt pan is ready! Press E here to boil seawater down to salt with wood or charcoal.",
                finishedInland: "Your salt pan is ready — but there's no seawater here. You can only boil salt close to the sea; build another pan there.",
                use: "Boil salt",
                ready: "<b>E</b> — boil salt at the salt pan (seawater + 1 wood = 2 salt)",
                readyCharcoal: "<b>E</b> — boil salt at the salt pan (seawater + 1 charcoal = 2 salt)",
                need: "<b>E</b> — boil salt at the salt pan — for this you need 1 wood or 1 charcoal",
                needSea: "<b>E</b> — boil salt at the salt pan — there is no seawater here, the pan has to stand close to the sea",
                stillHot: "The pan is still steaming.",
                alsoHere: "Here you can also cure fish and meat"
            }
        },
        wilds: {
            reed: {
                cut: "Cut reeds",
                needsTool: "To cut reeds you need a knife (1 wood, 1 stone — key B).",
                needsToolHint: "Reeds: to cut them you need a knife (key <b>B</b>)",
                short: "+{got} {got|reed|reeds} — you need {need} for {one} (you have {have}).",
                enough: "+{got} {got|reed|reeds} ({have}) — enough for {one}, key B."
            },
            grain: {
                name: "Grain",
                sowPrompt: "<b>E</b> — sow grain (you have {have})",
                sown: "Sown. You can harvest in about {decimal} days.",
                growsDays: "The grain is growing — ripe in about {decimal} days.",
                growsHours: "The grain is growing — ripe in {left} {left|hour|hours}.",
                ripe: "Ripe grain",
                reapPrompt: "<b>E</b> — harvest grain",
                needsTool: "To harvest it you need a scythe (3 wood, 2 stone — key B).",
                needsToolHint: "Ripe grain: to harvest it you need a scythe (key <b>B</b>)",
                got: "+{got} grain",
                gotWild: "+{got} grain — with the hoe (key Q or inventory) you can start a field of your own."
            },
            grass: {
                got: "+{got} grass {got|tuft|tufts} — the way through the grass is clear. It grows back in a few days.",
                gotBranch: "+{got} grass {got|tuft|tufts} and +1 branch — the way through the grass is clear. It grows back in a few days.",
                noRunning: "You can't run in grass. Cut yourself a path with the sickle (9) or machete (Q)."
            },
            oak: { name: "Oak" },
            redoak: { name: "Red oak" },
            beech: { name: "Beech" },
            hornbeam: { name: "Hornbeam" },
            linden: { name: "Linden" },
            maple: { name: "Maple" },
            fieldmaple: { name: "Field maple" },
            ash: { name: "Ash" },
            elm: { name: "Elm" },
            plane: { name: "Plane tree" },
            robinia: { name: "Black locust" },
            whitewillow: { name: "White willow" },
            rowan: { name: "Rowan" },
            umbrella: { name: "Umbrella tree" },
            poplar: { name: "Poplar" },
            storeys: { name: "Tiered tree" },
            blossom: { name: "Blossom tree" },
            birch: { name: "Birch" },
            willow: { name: "Weeping willow" },
            bare: { name: "Dead tree" },
            spruce: { name: "Spruce" },
            fir: { name: "Fir" },
            larch: { name: "Larch" },
            spire: { name: "Spire spruce" },
            scots: { name: "Scots pine" },
            mountainpine: { name: "Mountain pine" },
            stonepine: { name: "Stone pine" },
            boulder: {
                name: "Rock",
                smash: "Smash",
                needsTool: "Equip the hammer (key 3), then you can smash big rocks.",
                got: "+{gained} stone (rock: {blows} {blows|blow|blows} to go)",
                gotAll: "+{gained} stone — the rock is smashed to pieces!",
                gotToo: "Plus +{gained} stone from the rock."
            },
            rock: {
                name: "Rock",
                smash: "Smash",
                needsTool: "Equip the hammer (key 3), then you can smash big rocks.",
                got: "+{gained} stone (rock: {blows} {blows|blow|blows} to go)",
                gotAll: "+{gained} stone — the rock is smashed to pieces!",
                gotToo: "Plus +{gained} stone from the rock."
            },
            mossyTrunk: { name: "Old trunk" },
            rootedTrunk: { name: "Old trunk" },
            bareTrunk: { name: "Old trunk" },
            freshTrunk: { name: "Old trunk" },
            palmTrunk: { name: "Old palm trunk" },
            coconutPalm: {
                name: "Palm",
                pick: "Pick coconuts",
                none: "No ripe nuts",
                promptRipe: "<b>E</b>: Pick coconuts ({left} ripe) · <b>S</b>: Climb down · <b>G</b>: Options",
                promptNone: "<b>E</b>: No ripe coconuts · <b>S</b>: Climb down · <b>G</b>: Options",
                promptClimb: "<b>W</b>: Climb to the crown · <b>E</b>: Pick coconuts (only in the crown) · <b>S</b>: Climb down · <b>G</b>: Options",
                toastNone: "No ripe coconuts on this palm — they grow back in two days.",
                toastClimb: "Climb on up to the coconuts in the crown.",
                menuRipe: "You are at the coconuts. {left} ripe {left|coconut is|coconuts are} still hanging in the crown.",
                menuNone: "You are in the crown, but there are no ripe coconuts left here.",
                menuClimb: "Climb up to the coconuts with W or the joystick.",
                chooseRipe: "Pick a ripe coconut ({left} ripe left).",
                chooseNone: "No ripe coconuts — they grow back in two days.",
                chooseClimb: "Only up in the crown, where the coconuts are."
            },
            appleTree: {
                pick: "Pick apples",
                none: "No apples left",
                promptRipe: "<b>E</b>: Pick apples ({left} still up here, all at once) · <b>S</b>: Climb down · <b>G</b>: Options",
                promptNone: "<b>E</b>: No apples left on this tree · <b>S</b>: Climb down · <b>G</b>: Options",
                promptClimb: "<b>W</b>: Climb to the crown · <b>E</b>: Pick apples (only at the very top, in the crown) · <b>S</b>: Climb down · <b>G</b>: Options",
                toastNone: "No apples left on this tree — they grow back over the next few days.",
                toastClimb: "Climb all the way up into the crown, then pick all the remaining apples with E.",
                menuRipe: "You are at the very top of the crown. {left} {left|apple is|apples are} still hanging here.",
                menuNone: "You are in the crown, but there are no apples left here.",
                menuClimb: "Climb all the way up into the crown with W or the joystick.",
                chooseRipe: "Pick all {left} remaining apples at once.",
                chooseNone: "No apples left — they grow back over the next few days.",
                chooseClimb: "Only at the very top of the crown, where the apples are."
            }
        },
        animals: {
            iguana: { label: "Iguana", wounded: "Hit! The iguana flees, wounded." },
            boar: { label: "Wild boar", wounded: "Hit! The wild boar flees, wounded." },
            monkey: { label: "Monkey" },
            deer: { label: "Deer", wounded: "Hit! The deer flees, wounded." },
            macaw: { label: "Macaw" },
            diplodocus: {
                label: "Diplodocus", shies: "The diplodocus shies and lumbers off with the herd.",
                seen: "A diplodocus among the light trees! Peaceful but shy — crouch (C) and move slowly to get closer."
            },
            horse: {
                label: "Wild horse", shies: "The horse shies and gallops off with the herd.",
                seen: "Wild horses in the meadow! They are very shy — crouch (C) and move slowly to get closer, or they will gallop away."
            },
            shark: { label: "Shark" },
            manta: { label: "Manta ray" },
            turtle: { label: "Sea turtle" },
            fish: {
                label: "Fish", shot: "+1 fish hit!", catch: "Catch the fish",
                needNet: "Fish: you can catch it with a net (key <b>B</b>)",
                netTake: "<b>E</b> — take the net and catch the fish",
                netPrompt: "<b>E</b> — catch the fish with the net",
                missed: "Missed — the fish was faster. Wait until the school swims calmly again.",
                caught: "+1 fish caught with the net!"
            },
            crab: { label: "Crab" },
            butterfly: {
                label: "Butterfly", catch: "Catch the butterfly",
                needNet: "Butterfly: to catch it you need a net (key <b>B</b>)",
                netTake: "<b>E</b> — take the net and catch the butterfly",
                netPrompt: "<b>E</b> — catch the butterfly with the net",
                netResting: "<b>E</b> — catch the butterfly with the net, it is sitting on a flower",
                missed: "Missed — the butterfly was faster. Wait until it settles on a flower.",
                caught: "+1 butterfly caught! ({count} in your collection)",
                released: "You let a butterfly go — it flutters away. ({count} left in your collection)"
            },
            frog: {
                label: "Frog", catch: "Catch the frog",
                needNet: "Frog: to catch it you need a net (key <b>B</b>)",
                netTake: "<b>E</b> — take the net and catch the frog",
                netSwitch: "<b>Q</b> — choose the net and catch the frog",
                netPrompt: "<b>E</b> — catch the frog with the net",
                missed: "Missed — the frog was faster. Sneak up on it crouched (C).",
                caught: "+1 frog caught!"
            },
            songbird: { label: "Songbird" }
        },
        pieces: {
            foundation: {
                label: "Foundation",
                desc: "Every building starts with this. Posts even out uneven ground."
            },
            wall: {
                label: "Wall",
                desc: "Stands on the edge of a foundation or floor and carries the story above."
            },
            window: {
                label: "Window wall",
                desc: "A wall with a view, carries as much as a wall."
            },
            doorway: {
                label: "Door frame",
                desc: "A way through, carries as much as a wall. A door fits into it."
            },
            door: {
                label: "Door",
                desc: "Goes into a door frame. Open and close it with E."
            },
            halfwall: {
                label: "Half wall",
                desc: "A railing for terraces and stairwells. Carries nothing."
            },
            floor: {
                label: "Floor / ceiling",
                desc: "Rests on walls: ceiling below, floor for the next story."
            },
            stairs: {
                label: "Stairs",
                desc: "Lead up one story. The square above must stay open."
            },
            steps: {
                label: "Steps",
                desc: "From the ground up to the edge of a foundation."
            },
            roof: {
                label: "Roof",
                desc: "Sloping roof on walls. Rows one behind the other keep rising."
            },
            corner: {
                label: "Roof corner",
                desc: "Joins two sides of a roof above a corner of the house."
            },
            gable: {
                label: "Gable",
                desc: "Closes the open side under a roof."
            }
        },
        gear: {
            ladder: {
                climb: "Climb the ladder",
                put: "The ladder is leaning against the tree. Climb it with E.",
                taken: "Ladder taken down.",
                gone: "The tree is gone — you have your ladder back.",
                lean: "Lean ladder",
                fits: "Against the trunk on this side. You climb twice as fast and hardly get tired.",
                noHold: "The ladder finds no hold here — try another side.",
                fitsRock: "You then go up safely and quickly instead of scaling the rock. If the rock is higher, add the next ladder at the top.",
                noHoldRock: "The ladder finds no hold here — try a little to the side.",
                take: "Take ladder down",
                takeDesc: "You take it back with you.",
                takeMany: "You take all {count} ladders back with you.",
                putRock: "The ladder is leaning against the rock. Climb it safely with E.",
                takenMany: "{count} ladders taken down.",
                up: "Climb up the ladder",
                down: "Climb down the ladder",
                upPrompt: "<b>E</b> — climb up the ladder",
                downPrompt: "<b>E</b> — climb down the ladder",
                title: "On the ladder",
                toEdge: "It reaches up to the edge.",
                rockGoesOn: "The ladder ends here, but the rock goes on.",
                tooShort: "It ends before the rock does.",
                add: "Add another ladder",
                onlyTop: "Only at the very top of the ladder.",
                stacks: "It will stand on top of this one (you have {count}).",
                stackNoHold: "It finds no hold here.",
                needOne: "You need another ladder for this (3 wood, 4 branches, 2 ropes).",
                added: "The next ladder is in place. Keep going up with W.",
                slideDesc: "Down the rails, all the way to the ground.",
                stay: "Stay on the ladder.",
                ridePrompt: "<b>W</b>/<b>S</b> — up and down the ladder · <b>E</b> — slide down",
                endPrompt: "The ladder ends here. <b>G</b> — add another ladder or climb on · <b>S</b> — down"
            },
            rope: {
                climb: "Climb the rope",
                put: "The rope hangs down to the ground. Slide down with G, and from now on climbing up is much faster.",
                taken: "Rope untied.",
                gone: "The tree is gone — you have your rope back.",
                tie: "Tie rope",
                tieDesc: "It then hangs down to the ground: quick to climb up and even quicker to slide down.",
                need: "You need a rope for this (4 grass tufts or 3 reeds, key B, Supplies).",
                onlyCrown: "Only up in the crown.",
                untie: "Untie rope",
                untieDesc: "You take the rope back and climb down the trunk.",
                onlyKnot: "Only up in the crown, at the knot.",
                slideDesc: "Glide down the rope quickly. To climb down slowly, use S or push the joystick down."
            }
        },
        fixtures: {
            sungate: {
                name: "The Gate of the Three Suns",
                missing: "Three round hollows, each the size of a plate. You have {found} of {all} sun discs.",
                opens: "The discs click into place. With a grinding sound, the gate sinks into the ground!"
            },
            firegate: {
                name: "The Gate of Fire",
                bowls: {
                    snake: "Fire bowl of the snake",
                    bird: "Fire bowl of the bird",
                    jaguar: "Fire bowl of the jaguar"
                },
                shut: "A sun made of flames, three animals below it. The gate doesn't budge. Three fire bowls stand in the hall, all of them cold.",
                noFire: "There is still some old coal here. To light it you need fire in your hand (key T).",
                lit: "The fire blazes up and burns on steadily.",
                wrong: "A cold draft, and all the fires go out. The order is wrong. Perhaps a picture up in the shrine tells you more.",
                wrongKnown: "A cold draft, and all the fires go out. The order is wrong. Take another look at the picture tablet of the three animals in the logbook.",
                opens: "All three fires are burning. The ground trembles, and the gate sinks. Behind it, a red glow!"
            },
            minefall: {
                name: "Collapsed tunnel",
                takePick: "The tunnel has collapsed here. Take the pickaxe in hand (key Q or inventory) and clear the way.",
                noPick: "The tunnel has collapsed here. With a pickaxe you could get through. Maybe there is still one in the settlement's forge.",
                progress: "+1 stone — {left} {left|blow|blows} to go, then the tunnel is clear.",
                opens: "The last boulder rolls away. The tunnel is clear, and cold air drifts out!"
            },
            lorry: {
                enter: "<b>E</b> — get into the mine cart",
                sitting: "You are sitting in the mine cart. Forward and backward make it roll, E gets you out."
            }
        },
        goals: {
            food: {
                text: "Gather food (coconuts, apples and berries)"
            },
            timber: {
                text: "Gather wood and stone — the axe (key 1) cuts down trees, the hammer (key 3) smashes rocks in the boulder fields"
            },
            campfire: {
                text: "Build a campfire (5 wood, 3 stone)"
            },
            planting: {
                text: "Dig a hole with the shovel (key 2) and plant a fruit"
            },
            vessel: {
                text: "Make a drinking vessel from a coconut (key B)"
            },
            glue: {
                text: "Make birch glue: a knife (key B) for birch bark, clay from digging near a river or lake, shape a clay pot, render the glue at the campfire"
            },
            torch: {
                text: "Make torches from birch glue and wood (1 birch glue + 1 wood = 2 torches, key B, Supplies) and light one with T"
            },
            bread: {
                text: "Harvest grain with the scythe, grind flour (key B, Supplies) and bake a bread at the campfire"
            },
            seafood: {
                text: "Catch a fish with the fishing rod (4 wood, key B) or gather a crab, a starfish and a shell on the beach — dive with C"
            },
            forage: {
                text: "Pick flowers in the meadow or mushrooms deep in the forest — beware of the poisonous fly agaric"
            },
            well: {
                text: "Dig a well (12 stone, 1 rope, needs hammer and shovel)"
            },
            bricks: {
                text: "Build a furnace (10 stone, 2 clay, needs a hammer) and fire bricks from clay with wood, charcoal or coal — building material for stone foundations and walls"
            },
            metal: {
                text: "Build a charcoal kiln and a forge: make charcoal from wood, then smelt iron ore and copper ore into bars and forge metal parts"
            },
            smoking: {
                text: "Build a smokehouse (6 stone, 6 wood, 3 clay, needs a hammer) and smoke fish, meat or crabs over wood or charcoal — smoked food is much more filling and keeps in the cabinet as a supply"
            },
            salting: {
                text: "Weave a fish trap (4 branches, 4 reeds — key B, Supplies), set it in the shallows and empty it later with F; build a salt pan near the sea (6 stone, 4 clay, 2 wood) and boil salt to cure fish and meat"
            },
            field: {
                text: "Start a field: choose the hoe with Q, till with a left click, sow grain and harvest it with the scythe (Q) when it is ripe"
            },
            house: {
                text: "Build your own house from parts: foundation, walls and a roof (needs a hammer, key B, Parts)"
            },
            night: {
                text: "Survive the night — sleep in the bed or on the mat, ideally under your own roof",
                kicker: "Survived the first night",
                title: "You <span class=\"accent\">made it!</span>",
                story: "Fire, a roof over your head, a full belly — and the island is so big that you are far from having seen it all. You are no longer a castaway, you are an islander. Maybe a ship will come one day. Maybe you will simply stay.",
                missing: {
                    campfire: "You survived the night! Now build a campfire.",
                    house: "You survived the night! Now build a house with a roof."
                }
            },
            ore: {
                text: "Mine a steep rock face with the hammer (3) — now and then you find coal, ores or even gold"
            },
            hunt: {
                text: "Sneak up crouched (C) and hunt a deer, a wild boar or an iguana with the spear (8) or bow (7); butcher it with the knife and roast the meat at the campfire"
            },
            dish: {
                text: "Grill a catch on a stick at the campfire or fry it in the pan — fish, meat and a porcini make the island skillet"
            },
            sights: {
                text: "Explore the island: lake, mountains, volcano, lighthouse …"
            },
            story: {
                text: "Find out what happened here: look for finds in caves, ruins and abandoned places"
            }
        },
        milestones: {
            ownHouse: {
                text: "Built a house of your own"
            },
            fishTrap: {
                text: "Set out a fish trap"
            },
            night: {
                text: "Survived the first night"
            },
            horses: {
                text: "Saw wild horses"
            },
            diplodocus: {
                text: "Saw a diplodocus"
            },
            appleShake: {
                text: "Shook an apple tree"
            },
            appleCrown: {
                text: "Picked apples in the crown"
            },
            frog: {
                text: "Caught the first frog"
            },
            hunt: {
                text: "First successful hunt"
            },
            giant: {
                text: "Felled a giant tree with the band saw"
            }
        },
        relics: {
            hook: {
                title: "Shell fishhook",
                text: "Finely ground from a large shell. Whoever lived up here in the cliff fetched their food from the sea far below."
            },
            figure: {
                title: "Clay figure",
                text: "A small figure with outstretched arms and a sun on its chest. The potter's thumbprint can still be seen in the clay."
            },
            voyage: {
                title: "Mural of the great voyage",
                text: "Boats full of people, the sun above them. The boats are not sailing to the island but away from it. Why did the People of the Sun leave?"
            },
            knots: {
                title: "Knotted cords",
                text: "Colorful cords with hundreds of knots: this is how the People of the Sun counted and told their stories. At the end hangs a cord with no knots at all."
            },
            jar: {
                title: "Sealed jar",
                text: "Inside the jar lie charred kernels of corn. Three discs and a door are scratched into the seal."
            },
            disc1: {
                title: "Sun disc of the morning",
                text: "A heavy golden disc with a rising sun. There are notches along the rim, as if it were made to fit exactly into a round hollow."
            },
            lost: {
                title: "Note from a lost man",
                text: "“Torch is out. I hear water dripping and I count my steps. Whoever finds this: the treasure is real. The temple opens only with all three discs. — J. Brandt, carpenter of the Morgenstern”"
            },
            disc2: {
                title: "Sun disc of noon",
                text: "On this disc the sun stands at its highest. It lay on the grave of someone who must have been very important."
            },
            mountain: {
                title: "Mural of the fire mountain",
                text: "The mountain spits fire, a red river runs down, and the people raise their arms. Beside them a boat is waiting. So that is what happened."
            },
            bowl: {
                title: "Offering bowl",
                text: "By the water beneath the earth they laid down flowers and fruit. Seeds still cling to the bowl."
            },
            minebook: {
                title: "Mine journal",
                text: "“March 14, 1792. Again nothing but barren rock. Captain Harms wants to dig deeper, the men want to go home. At night the timbers creak. Brandt says the mountain does not like us.”"
            },
            lamp: {
                title: "Miner's lamp",
                text: "A brass oil lamp, engraved with the letters J. B. and the ship “Morgenstern”. The wick is dry."
            },
            warning: {
                title: "Warning sign at the tunnel",
                text: "“KEEP OUT! Rear passage collapsed on May 2, 1792. God have mercy on them.”"
            },
            calendar: {
                title: "Picture column of the three suns",
                text: "Three suns side by side: one rising, one high in the sky, one setting. Below them a gate. Morning, noon, evening – together they open it."
            },
            mask: {
                title: "Golden mask of the Sun King",
                text: "It lay behind the gate all this time. Inside, in picture signs, it says: “We go across the sea when the mountain speaks. Whoever comes after us shall honor the island.”"
            },
            disc3: {
                title: "Sun disc of the evening",
                text: "A sun setting over the sea. Up here they waited every evening until the light was gone."
            },
            spear: {
                title: "Volcanic glass blade",
                text: "Black, smooth and sharper than any knife. The guard must have forgotten it when they all set out."
            },
            diary: {
                title: "The fishermen's diary",
                text: "“The nets stay empty, and in the reef the sharks are drawing ever tighter circles. Tomorrow we all sail to our relatives on the next island. Grandmother is saying farewell to the stilts.”"
            },
            toy: {
                title: "Toy boat",
                text: "A small outrigger boat, carved from a single piece. On the bow is a laughing face."
            },
            logbook: {
                title: "Logbook of the Morgenstern",
                text: "“November 9, 1791. Gale from the southwest, the rudder is broken. Ahead a high cliff with windows in it. Windows! God help us. — Harms, Captain”"
            },
            bell: {
                title: "Ship's bell",
                text: "Tarnished green, but it still rings. Around the rim it says: “MORGENSTERN – HAMBURG 1784”."
            },
            pickaxe: {
                title: "Pickaxe",
                text: "The blacksmith had just sharpened it and then left it behind. It gets you at ore veins and through rubble: take it in your hand (key Q or inventory) and strike with a left click."
            },
            carbide: {
                title: "Carbide lamp",
                text: "A brass miner's lamp, with a full can of carbide next to it. It shines brighter than any torch and never burns out. Light it with T."
            },
            payroll: {
                title: "Payroll of the St. Barbara mine",
                text: "“1889: 12 men. 1893: 41 men. 1896: 38 men, 4 of them without wages, being deceased.” The last page is empty except for one line: “All paid off. October 3, 1897.”"
            },
            mineplan: {
                title: "Mine plan",
                text: "A drawing of the tunnels: on the left the pony stable and the flooded level, on the right the workings. Behind the collapse in the main tunnel someone wrote in red pencil: “Silver cave – do not report!”"
            },
            letter: {
                title: "Letter to Theres",
                text: "“Dear Theres, the ship won't come until fall. We drilled into an old hole, and in it lay boards with German writing on them, a hundred years old! One of them was called Brandt. The foreman says we should keep our mouths shut. Yours, Josef”"
            },
            harmonica: {
                title: "Harmonica",
                text: "Dented, but two notes still work. Someone has scratched into the cover: “Sundays, for everyone”."
            },
            doll: {
                title: "Rag doll",
                text: "Sewn from conveyor belt and cleaning rags. So children lived here too."
            },
            graves: {
                title: "Four crosses on the slope",
                text: "“Here rest Anton, Josef, Mirko and little Luis. Farewell, miners, the mountain has kept them. September 19, 1897.”"
            },
            ponies: {
                title: "Names in the pony stable",
                text: "Above the mangers, “Lotte” and “Max” are written in chalk. Below them a stroke for every shift. The last entry under Lotte reads: “Allowed back out to the meadow.”"
            },
            silver: {
                title: "The mine foreman's diary",
                text: "“Behind the main tunnel the mountain is hollow. Crystals as tall as a man, and on the wall a sun, far older than anything of ours. When we touched it, the mountain shook. I blasted the passage shut myself. Whoever reads this: leave it in peace.”"
            },
            beasts: {
                title: "Picture tablet of the three animals",
                text: "Three animals, from left to right. First the snake wakes the embers in the earth. Then the bird calls the wind. Last of all the jaguar opens its eyes, and the mountain opens its heart."
            },
            mirror: {
                title: "Volcanic glass mirror",
                text: "Black and smooth as a lake at night. The priests used it to watch the smoke above the crater without turning around to face the mountain. That was considered rude."
            },
            sandals: {
                title: "Two sandals",
                text: "Set neatly side by side, next to the sleeping bench. Whoever lived here ran off barefoot."
            },
            tally: {
                title: "Cord of the quiet days",
                text: "One knot for every day the mountain slept. Thousands of them, always evenly spaced. The last three were tied in haste, and the very last was never pulled tight."
            },
            spring: {
                title: "Bench by the warm spring",
                text: "Hands are carved into the stone, large ones and very small ones. Here they washed and warmed themselves before they went to the fire."
            },
            heart: {
                title: "Heart of the fire mountain",
                text: "A stone of volcanic glass with embers still alive inside. It is warm, but it does not burn you. As long as you carry it, you no longer freeze at night."
            },
            farewell: {
                title: "Tablet of the last priestess",
                text: "A woman stands alone before the mountain, the boats already small on the horizon. Below her are three signs: “I will stay. I will sing to him. Sail while he is listening.”"
            },
            wayman: {
                title: "The stone waymarker",
                text: "The figure stretches out its arm and points a finger into the distance. Footprints are carved into the base, one behind the other. Whoever follows it will surely come to a temple."
            },
            bighead: {
                title: "The sleeping giant",
                text: "A head, larger than a person, half sunk into the earth. On its brow it wears the sun. The roots hold it fast, as if the forest wanted to keep it."
            },
            sunstone: {
                title: "The sunstone",
                text: "Twelve notches run around the round stone, one for each month. Rainwater stands in the hollow at its center, and at noon the sun is mirrored in it."
            },
            fallenking: {
                title: "The toppled king",
                text: "The feet still stand on the base, the rest lies among the leaves. There are chisel marks at the ankles. The statue did not fall over; someone brought it down."
            },
            earthsnake: {
                title: "The snake beneath the earth",
                text: "It rises out of the ground and dives back in. An old clay flower is stuck between its teeth. It seems the People of the Sun brought it gifts."
            },
            albatros: {
                title: "Nameboard of the Albatros",
                text: "Someone set the board up so that it can be seen from the sea. Out there the ship lies capsized on the rocks. The wind still sings in its masts."
            },
            campnote: {
                title: "Note in the camp",
                text: "“May 12, 1903. Waited three nights, no sail. There are four of us, and we are walking north along the coast to the lighthouse. Whoever comes after us: take what you need. — Lene Petersen, cook”"
            },
            lifeboat: {
                title: "Lifeboat number 2",
                text: "Keel up, with a hole in the hull. Four strokes are scratched on the inside, and after them a single word: “All.”"
            },
            balloon: {
                title: "The basket of the Aurora",
                text: "It sways on its ropes, the little burner cold. The oak caught the balloon like a hand. A blanket still hangs from the basket, and inside there is a note: “Please do not feed.”"
            },
            flightlog: {
                title: "Ida Wolff's flight log",
                text: "“August 3, 1902. From above, the island is beautiful: in the west a cliff full of windows, in the north a lighthouse, and by the volcano a face looks out of the mountain! Then came the gust. I am down in one piece, the balloon is not. Still, I would not have missed that view.”"
            },
            "s-cliff": {
                title: "Storage jar"
            },
            "s-mine": {
                title: "Toolbox"
            },
            "s-pool": {
                title: "Old jar"
            },
            "s-crack": {
                title: "A treasure hunter's chest"
            },
            "s-ship": {
                title: "Chest in the hold"
            },
            "s-deck": {
                title: "The carpenter's chest"
            },
            "s-village": {
                title: "The fishermen's storage jar"
            },
            "s-fort": {
                title: "The guards' jar"
            },
            "s-smith": {
                title: "The engineer's chest"
            },
            "s-miner": {
                title: "Provisions chest"
            },
            "s-powder": {
                title: "Chest in the powder house"
            },
            "s-stope": {
                title: "The hewers' chest"
            },
            "s-deep": {
                title: "Chest in the deep chamber"
            },
            "s-shrine": {
                title: "Jar of offerings"
            },
            "s-priest": {
                title: "The priests' storage jar"
            },
            "s-ember": {
                title: "Jar of yellow powder"
            },
            "s-fire": {
                title: "Chest behind the fire"
            },
            "s-hut": {
                title: "Jar in the forest ruin"
            },
            "s-pillar": {
                title: "Jar between the columns"
            },
            "s-galley": {
                title: "The cook's chest"
            },
            "s-carpenter": {
                title: "The ship's carpenter's chest"
            },
            "s-cargo": {
                title: "Cargo crate"
            },
            "s-lamps": {
                title: "Crate from the hold"
            },
            "s-tide1": {
                title: "Washed-up crate"
            },
            "s-tide2": {
                title: "Washed-up crate"
            },
            "s-pilot": {
                title: "The balloonist's travel trunk"
            },
            "s-ballast": {
                title: "Toolbox of the Aurora"
            }
        },
        places: {
            fire: {
                wait: "waiting at the campfire",
                missing: "{name} can only be made at a campfire — go to a fire.",
                need: "Only at a campfire — go to a fire"
            },
            furnace: {
                wait: "waiting at the furnace",
                missing: "Bricks are fired in a furnace — go to one (to build: key B, Supplies, 10 stones and 2 clay).",
                need: "Only at a furnace — go to one"
            },
            kiln: {
                wait: "waiting at the charcoal kiln",
                missing: "Charcoal is made in a charcoal kiln — go to one (to build: key B, Supplies, 8 wood, 4 stones and 2 clay).",
                need: "Only at a charcoal kiln — go to one"
            },
            forge: {
                wait: "waiting at the forge",
                missing: "This only works in a forge — go to one (to build: key B, Supplies, 8 stones, 6 wood and 4 clay).",
                need: "Only at a forge — go to one"
            },
            smokehouse: {
                wait: "waiting at the smokehouse",
                missing: "Smoking only works in a smokehouse — go to one (to build: key B, Supplies, 6 stones, 6 wood and 3 clay).",
                need: "Only at a smokehouse — go to one"
            },
            saltPan: {
                wait: "waiting at the salt pan",
                missing: "Salt is boiled in a salt pan — go to one (to build: key B, Supplies, 6 stones, 4 clay and 2 wood, close to the sea).",
                need: "Only at a salt pan — go to one"
            },
            sea: {
                wait: "waiting for seawater",
                missing: "Salt takes seawater — this pan is too far from the sea. Build a salt pan close to the coast.",
                need: "Seawater needed — the pan has to stand close to the sea"
            }
        },
        work: {
            start: "{name} is being made … Progress is on the left, above the tool belt.",
            queued: "{name} queued — up after the current piece.",
            missing: "Not enough material — {name}: {cost}.",
            fuelMissing: "You need fuel for this: {fuel}."
        },
        decimal: ".",
        smallNames: true,
        locale: "en-GB",
        ui: {
            actionMenu: {
                missingMaterialsCost: "You are missing materials: {cost}.",
                shakeTree: "Shake the tree",
                shakeTrunkFewApples: "Shake the trunk: a few apples fall down, fewer each time. You will never get them all from the ground ({left} still up there). Costs a little stamina.",
                applesLeftLeftThey: "Apples left: {left}. They hang too tight to be shaken down — pick those up in the crown.",
                noApplesLeftUp: "No apples left up there — they grow back over the next few days.",
                tooExhausted: "You are too exhausted for that.",
                upTrunkIntoCrown: "Up the trunk into the crown, then pick all the remaining apples with E. Costs stamina.",
                upTrunkIntoCrownCosts: "Up the trunk into the crown. Costs stamina.",
                cutBirchBark: "Cut birch bark",
                needKnife1Wood: "For this you need a knife (1 wood, 1 stone — key B).",
                birchHasBeenStripped: "This birch has been stripped — the bark grows back in a few days.",
                peelOffStripBark: "Peel off a strip of bark with the knife ({strips} {strips|strip|strips} left). Costs stamina.",
                needAxeKey: "For this you need an axe (key B).",
                ancientGiantTooThickAxe: "This ancient giant is too thick for axe, saw and machete. Make a band saw (3 wood, 2 branches, 2 iron ore).",
                chooseHowLongNext: "Choose how long in the next step.",
                listYieldServingsHunger: "{list} for {yield} servings · Hunger +{hunger}.",
                listHungerHunger: "{list} · Hunger +{hunger}.",
                safeAlmostEffortless: "Safe and almost effortless.",
                climbVines: "Climb the vines",
                climbRockFace: "Climb the rock face",
                vinesHoldWellAlso: "The vines hold well. It also works by itself: just push against the wall.",
                gripSmootherSlowerClimb: "Here: {grip}. The smoother it is, the slower you climb and the sooner you slip. It also works by itself: just push against the wall.",
                openUpCollapsedTunnel: "Open up the collapsed tunnel with the pickaxe.",
                breakOreOutVein: "Break ore out of the vein with the pickaxe.",
                takeTool: "Take the {tool}",
                noOtherMode: "Only what can do several kinds of work can be switched: the shovel and the hammer.",
                nothingChooseRightNow: "There is nothing to choose from here right now.",
                campfire: "At the campfire",
                chooseAction: "Choose an action",
                whatWouldLikeDo: "What would you like to do?",
                cancel: "Cancel",
                noneTheseAfterAll: "None of these after all.",
                fillPit: "Fill in the pit",
                needShovel: "For this you need a shovel.",
                tooExhaustedFillGet: "You are too exhausted to fill it in — get some rest.",
                fillShovelCarefulWater: "Fill it in with the shovel. Careful: the water hole and its water will be gone — a patch of brown earth remains. Costs stamina.",
                fillShovelPatchBrown: "Fill it in with the shovel. A patch of brown earth remains where the hole was. Costs stamina.",
                waterHole: "Water hole",
                waterLevelDecimalMost: "Water level: {decimal} of {most} sips. It slowly refills — a well gives more.",
                drink: "Drink",
                almostEmptyWaitUntil: "Almost empty — wait until it refills.",
                notThirsty: "You are not thirsty.",
                takeSipFreshWater: "Take a sip of fresh water.",
                fillDrinkingVessel: "Fill the drinking vessel",
                dontHaveDrinkingVessel: "You don't have a drinking vessel yet (made from 1 coconut, key B).",
                drinkingVesselAlreadyFull: "Your drinking vessel is already full (3/3).",
                fillVesselMuchWater: "Fill the vessel with as much water as there is.",
                hole: "Hole",
                depthLevelDepthMost: "Depth: level {depth} of {most}. What would you like to do with the hole?",
                plantFruitFillHole: "Plant a fruit and fill in the hole",
                noneFirstGatherApples: "None on you — first gather apples, other fruit or nuts from a tree.",
                noneFirstPickBerries: "None on you — first pick berries from a bush.",
                noneFirstGatherCoconuts: "None on you — first gather coconuts under a palm.",
                palmOnlyGrowsBeach: "A palm only grows on the beach, not here.",
                growsIntoOwnTree: "Grows into your own {treeLabel}: bears {plural} after {days} days.",
                growsIntoBerryBush: "Grows into a berry bush: berries after 2 days.",
                growsIntoPalmBeach: "Grows into a palm on the beach: coconuts after 6 days.",
                plantLabelPlantFill: "{plantLabel}: plant and fill in the hole (you have {count})",
                digWater: "Dig for water",
                beachWaterTurnsSalty: "On the beach the water turns salty and undrinkable.",
                dampDeepSoilGood: "Damp, deep soil — good chances of groundwater.",
                groundMightYieldWater: "The ground might yield water.",
                dryHighGroundPoor: "Dry or high ground — poor chances.",
                tooExhaustedDigGet: "You are too exhausted to dig — get some rest.",
                hintCostsStamina: "{hint} Costs stamina.",
                leaveWaterHole: "Leave the water hole as it is.",
                leaveHole: "Leave the hole as it is."
            },
            appleHarvest: {
                appleTree: "Your apple tree",
                applesLeftLeftThey: "Apples left: {left}. They hang too tight — climb up and pick them in the crown with E.",
                noApplesLeftTree: "No apples left on this tree — they grow back over the next few days.",
                exhaustedRestSitDown: "You are exhausted. Rest or sit down (key X).",
                noAppleFallsRest: "No apple falls — the rest hang too tight. Climb up and pick them in the crown with E.",
                countCountDownPick: "{count} {count|apple falls|apples fall} down — pick {count|it|them} up from the ground.",
                remainingRestHangToo: "The remaining {rest} hang too tight to be shaken down; you have to climb up for those.",
                applesStillHangingUp: "Apples still hanging up there: {rest}.",
                countApplesPickedAll: "+{count} apples — picked all that were left in the crown! They grow back over the next few days."
            },
            buildMenu: {
                plusFuel: "plus {fuel}",
                tools: "Tools",
                whatHaveHangsBelt: "What you have hangs on your belt. Make replacements here.",
                parts: "Parts",
                piecePieceEverythingSnaps: "Piece by piece: everything snaps to the first foundation.",
                furniture: "Furniture",
                pickSpotOutsideAfterward: "You pick the spot outside afterward.",
                supplies: "Supplies",
                fireFurnacesEverythingMade: "Fire, furnaces and everything made with them.",
                hand: "in hand",
                belt: "on your belt",
                progress: "in progress",
                craftTimeSecondsWork: "{craftTime} seconds of work",
                alreadyHand: "Already in hand",
                takeHand: "Take in hand",
                progress2: "In progress",
                make: "Make",
                drinkingVessel: "Drinking vessel",
                water3Sips: "{water} of 3 sips",
                madeCoconutFillRiver: "Made from a coconut. Fill it at a river, lake or well and drink from it on the go (key R).",
                noToolsNeeded: "no tools needed",
                vesselCraftTimeSeconds: "{vesselCraftTime} seconds of work",
                fillDrink: "Fill or drink",
                fuelNeededFuel: "Fuel needed: {fuel}",
                cost: "or {cost}",
                queuedQueue: "{queued}× in the queue",
                haveHave: "you have {have}",
                underConstruction: "under construction",
                builtBuilt: "built {built}×",
                buildTimeSecondsBuild: "{buildTime} seconds to build",
                toolsNeededList: "Tools needed: {list}",
                chooseSpot: "Choose a spot",
                timeSecondsBuild: "{time} seconds to build",
                outsideLookPlaceWhere: "Outside, look at the place where it should go. Green fits, red doesn't.",
                haveHave2: "have {have}"
            },
            buildNotice: {
                buildNumberGetFull: "Build {number} · {getFullYear}-{two2}-{two} {two3}:{two4}"
            },
            buildPlacing: {
                alreadyBuildingLabelLarge: "Already building: {label}. Large structures go up one at a time — wait until the site is finished, or cancel it on the left.",
                toolCost: "{tool} ({cost})",
                oneStillNeedList: "For {one} you still need: {list}. Make the tools in the “Tools” tab.",
                stillMissingMaterialsLabel: "You are still missing materials for {label} ({cost}).",
                oneLongSideBed: "One long side of the bed must stay clear so you can get out.",
                notEnoughRoomFloor: "There is not enough room on the floor here. A bed needs two squares.",
                wontWorkFindMore: "That won't work here — find a more level spot on land, with no cliff face or trees in the way.",
                constructionStartedLabelBuild: "Construction started: {label} ({buildTime} seconds). See the progress on the left above the tool belt — you can cancel it there too."
            },
            buildingGrid: {
                branchesReeds: "Branches and reeds",
                branches: "Branches",
                planks: "Planks",
                stoneBrick: "Stone and brick",
                stone: "Stone",
                somethingAlreadyStanding: "Something is already standing here.",
                needsFoundationFirst: "Needs a foundation first.",
                needsFoundationFloorUnderneath: "Needs a foundation or a floor underneath.",
                needsLoadBearingWall: "Needs a load-bearing wall underneath, at most one square away.",
                doorNeedsDoorFrame: "A door needs a door frame.",
                gableBelongsUnderOpen: "A gable belongs under the open side of a roof.",
                stepsLeadUpFoundation: "Steps lead up to a foundation from outside.",
                squareAboveStairsMust: "The square above the stairs must stay open.",
                alreadyCeilingAboveStairs: "There is already a ceiling above the stairs.",
                alreadyStepsWay: "There are already steps in the way here.",
                cantGoAnyHigher: "It can't go any higher.",
                groundHigherThanFoundation: "The ground here is higher than your foundation.",
                tooSteepFoundation: "Too steep for a foundation.",
                dropTooDeep: "The drop is too deep here.",
                waterTooDeep: "The water is too deep here."
            },
            buildingMode: {
                standingWay: "You are standing in the way.",
                tooCloseOtherBuilding: "Too close to your other building."
            },
            climbing: {
                vines: "vines",
                mossCracks: "moss and cracks",
                rockGoodGrip: "rock with good grip",
                smoothRock: "smooth rock",
                mirrorSmoothRock: "mirror-smooth rock"
            },
            core: {
                spring: "Spring",
                summer: "Summer",
                fall: "Fall",
                winter: "Winter",
                sleep: { evening: "Until evening", morning: "Until morning", noon: "Until noon", hours3: "3 hours", hours8: "8 hours", hours12: "12 hours" },
                planted: {
                    apple: { fruit: "Apple", tree: "Apple tree", own: "Your apple tree" },
                    pear: { fruit: "Pear", tree: "Pear tree", own: "Your pear tree" },
                    plum: { fruit: "Plum", tree: "Plum tree", own: "Your plum tree" },
                    cherry: { fruit: "Cherry", tree: "Cherry tree", own: "Your cherry tree" },
                    orange: { fruit: "Orange", tree: "Orange tree", own: "Your orange tree" },
                    walnut: { fruit: "Walnut", tree: "Walnut tree", own: "Your walnut tree" },
                    chestnut: { fruit: "Chestnut", tree: "Chestnut tree", own: "Your chestnut tree" },
                    hazelnut: { fruit: "Hazelnut", tree: "Hazel bush", own: "Your hazel bush" },
                    berry: { fruit: "Berries", tree: "Berry bush", own: "Your berry bush" },
                    coconut: { fruit: "Coconut", tree: "Palm", own: "Your palm" }
                },
                dayDaySeason: "Day {day} · {season}",
                all: "All",
                food: "Food",
                materials: "Materials",
                tools: "Tools",
                buildingMaterials: "Building materials",
                other: "Other"
            },
            crafting: {
                drinkingVessel: "Drinking vessel",
                labelAlreadyQueueLeft: "{label} is already in the queue on the left.",
                missingMaterialsLabelCosts: "You are missing materials: {label} costs {cost}.",
                labelQueuedWillMade: "{label} queued — it will be made after the current piece.",
                labelMakingSeeProgress: "{label} in the making … See the progress on the left above the tool belt.",
                drinkingVesselAlreadyQueue: "The drinking vessel is already in the queue on the left.",
                drinkingVesselNeed1: "For the drinking vessel you need 1 coconut — no tools at all.",
                drinkingVesselQueuedWill: "Drinking vessel queued — it will be made after the current piece.",
                makingDrinkingVesselSee: "Making a drinking vessel … See the progress on the left above the tool belt.",
                craftJobLabelCanceled: "{craftJobLabel} canceled — materials returned.",
                drinkingVesselFinishedFill: "Drinking vessel finished! Fill it at a river, lake or well (key R).",
                labelFinishedWillEquipped: "{label} finished! It will be equipped once you are on land. {desc}.",
                labelFinishedEquippedDesc: "{label} finished and equipped! {desc}.",
                constructionCanceledLabelMaterials: "Construction canceled: {label} — materials returned.",
                queue: "<span>Queue</span>",
                cancelCraftJobLabel: "Cancel {craftJobLabel}",
                cancelMaterialsReturned: "Cancel (materials returned)",
                buildingSite: "Building site",
                remainLeft: "{remain} s left",
                buildingSiteReadyRemain: "Building site · ready in {remain} s",
                cancelConstructionLabel: "Cancel construction: {label}",
                cancelConstructionMaterialsReturned: "Cancel construction (materials returned)"
            },
            dialogDesk: {
                webGpuInTest: "WebGPU is new and still being tested. Switching saves and reloads the game.",
                roomWillClose: "This closes your room.",
                automatic: "Automatic",
                low: "Low",
                medium: "Medium",
                high: "High",
                buildCraft: "Build & craft",
                inventory: "Inventory",
                logbook: "Logbook",
                railKeyKey: "{rail} (key {key})",
                activeRightNowQuality: "Active right now: {quality} (adjusted automatically).",
                activeRightNowQualityFixed: "Active right now: {quality} (fixed).",
                webGpuDoesNot: "WebGPU does not work in this browser or on this device.",
                pressKey: "Press a key …",
                labelKeyLabel2: "{label}: key {key}. Tap, then press the new key.",
                nowPressNewKey: "Now press the new key for “{label}” (Esc cancels).",
                quitGameSavesFirst: "“Quit game” saves first and takes you back to the start menu. Restart deletes your saved game and asks you before it does.",
                startMenuRestartDeletes: "You are in the start menu. Restart deletes your saved game and asks you before it does.",
                graphicsQualityQualityCurrently: "Graphics quality: {quality} (currently {quality2}).",
                graphicsQualityQuality: "Graphics quality: {quality}.",
                debugModeMapNow: "Debug mode on: the map now shows the “Place” field, the coordinates at the mouse and all places and ruins, even those not yet discovered (written in red); F12 jumps to the cross.",
                debugModeOffPlace: "Debug mode off: the “Place” field, the coordinates and the undiscovered places are hidden again, and F12 belongs to the browser.",
                loadingIslandWebGpu: "Loading the island with WebGPU …",
                loadingIslandWebGl: "Loading the island with WebGL …",
                keyChangeCanceledNothing: "Key change canceled, nothing changed.",
                keyReservedEscEnter: "This key is reserved (Esc, Enter, numbers and F keys can't be used). Nothing changed.",
                labelNowLabel2: "“{label}” is now on {key}.",
                labelGotOldKey: "“{label}” got the old key {key} instead.",
                asleepWakeUpFirst: "You are asleep — wake up first, then quit.",
                gameSaved: "✓ Game saved",
                allKeysBackTheir: "All keys are back to their defaults."
            },
            drinking: {
                drink: {
                    caveLake: "<b>E</b> — drink from the cave lake",
                    well: "<b>E</b> — drink from the well",
                    seep: "<b>E</b> — drink from the water hole",
                    water: "<b>E</b> — drink from the water",
                    trench: "<b>E</b> — drink from the trench",
                    river: "<b>E</b> — drink from the river",
                    lake: "<b>E</b> — drink from the lake"
                },
                fill: {
                    caveLake: "<b>E</b> — fill the drinking vessel from the cave lake",
                    well: "<b>E</b> — fill the drinking vessel from the well",
                    seep: "<b>E</b> — fill the drinking vessel from the water hole",
                    water: "<b>E</b> — fill the drinking vessel from the water",
                    trench: "<b>E</b> — fill the drinking vessel from the trench",
                    river: "<b>E</b> — fill the drinking vessel from the river",
                    lake: "<b>E</b> — fill the drinking vessel from the lake"
                },
                cantDrinkSaltWater: "You can't drink salt water. Look for a river, lake or well.",
                notThirsty: "You are not thirsty.",
                drinkCoolFreshWater: "You drink cool fresh water. Your thirst is quenched.",
                dontHaveDrinkingVessel: "You don't have a drinking vessel yet. Make one from 1 coconut (key B).",
                drinkingVesselAlreadyFull: "Your drinking vessel is already full (3/3).",
                drinkingVesselFilledWater: "Drinking vessel filled ({water}/3 sips). Drink from it on the go with key R.",
                drinkingVesselEmptyFill: "Your drinking vessel is empty. Fill it at a river, lake or well (key R).",
                sipDrinkingVesselWater: "A sip from the drinking vessel. {water}/3 left.",
                drinkingVesselNeed1: "For the drinking vessel you need 1 coconut — no tools at all."
            },
            felledTrees: {
                barkBirchBark: "{bark}× birch bark",
                labelFelledStillToo: "{label} felled — still too young for wood.",
                labelFelledPlusList: "{label} felled, plus {list}! The trunk is on the ground: cut it into {segs} pieces with the saw (key 6, more wood) or the axe (key 1).",
                labelFelledTrunkGround: "{label} felled! The trunk is on the ground: cut it into {segs} pieces with the saw (key 6, more wood) or the axe (key 1).",
                labelBlowsBlowsGo: "{label}: {blows} {blows|blow|blows} to go …",
                lightningStrikeHitLabel: "Lightning strike! Hit: {label}.",
                stormHasBlownDown: "The storm has blown down a tree: {label}.",
                exhaustedRestSitDown: "You are exhausted. Rest or sit down (key X).",
                gainedWoodLabelLeft: "+{gained} wood — {label}: {left} {left|piece|pieces} of trunk left.",
                gainedWoodExtraLabel: "+{gained} wood and {extra} — {label} is all cut up. The stump and bits of branches stay behind.",
                gainedWoodLabelAll: "+{gained} wood — {label} is all cut up. The stump and bits of branches stay behind.",
                gainedWoodLabelAllCut: "+{gained} wood — {label} is all cut up."
            },
            fieldWork: {
                exhaustedRestSitDown: "You are exhausted. Rest or sit down (key X).",
                harvest: "Harvest",
                sow: "Sow",
                field: "Field",
                tilledSowNeedGrain: "Tilled. To sow you need grain — from wild grain or old clay jars.",
                till: "Till",
                tillSoil: "<b>E</b> — till the soil",
                noSoil: "There is no soil here.",
                tooSteepField: "It is too steep for a field here.",
                nothingGrowsGroundJust: "Nothing grows here — the ground is just ash and lava rock.",
                noGrainGrowsLook: "No grain grows here — look for a meadow.",
                cantTendAnyMore: "You can't tend any more fields.",
                tilledPressNowSow: "Tilled. Press E now to sow a grain.",
                tilledFindGrainWild: "Tilled. You find grain in the wild grain on the meadow and in old clay jars.",
                mudSlowGoing: "Mud! It's slow going here, and jumps stay low.",
                mireSinkPastKnees: "Mire! You sink in past your knees. Stand still and you sink deeper — jumping hardly works here any more.",
                bogGroundGivingWay: "A bog! The ground is giving way and holds your feet fast — you can't jump here. Keep moving or find a way around it."
            },
            findsAndTorch: {
                findCountTotal: "Find {count}/{total}",
                titleFoundList: "{title}: found {list}.",
                findsCountTotal: "Finds {count}/{total}",
                nothingFoundYetOld: "Nothing found yet. Old things lie in caves, ruins and abandoned places.",
                lampGoesOutWater: "The lamp goes out in water.",
                noTorchBurnsWater: "No torch burns in water.",
                haveNoTorchMake: "You have no torch with you. Make torches from 1 birch glue and 1 wood (key B, Supplies) — that gives you 2.",
                lampWentOutWater: "Your lamp went out in the water.",
                torchWentOutWater: "Your torch went out in the water.",
                torchHasBurnedDown: "Your torch has burned down.",
                pitchDarkPressLight: "It is pitch-dark here. Press T to light the carbide lamp.",
                pitchDarkPressLightOne: "It is pitch-dark here. Press T to light one of your torches (you have {torch}).",
                pitchDarkHaveNo: "It is pitch-dark here and you have no torch with you. You make torches from 1 birch glue and 1 wood (key B, Supplies)."
            },
            fishing: {
                justMissedAnimalDarted: "Just missed — the animal darted away. Try again!",
                findNothingBottomSearching: "You find nothing on the bottom here. Searching pays off more where you can see shells or starfish.",
                noFishBitesWithout: "No fish bites without bait. Dig for earthworms in a meadow with the shovel.",
                noDeepWaterThere: "The float can't lie there: it has to fall into deep water. Stand on the bank and aim further out.",
                lineCastButNo: "Line cast, but no fish bites without bait. Dig for earthworms in a meadow with the shovel.",
                lineCastEarthwormHook: "Line cast, earthworm on the hook — there are fish in the water!",
                lineCastEarthwormHookQuiet: "Line cast, earthworm on the hook. Quiet water here …",
                lineReeledNothingEarthworm: "Line reeled in — nothing on it, the earthworm is still on the hook. Cast where you can see fish.",
                lineReeledNothingNo: "Line reeled in — nothing on it. {NO_BAIT}",
                lineReeled: "Line reeled in.",
                biteFloatDancingQuick: "A bite! The float is dancing — quick, reel it in with a left click!",
                tooLateFishGone: "Too late — the fish is gone and so is the earthworm ({worms} left). Wait for the next bite or cast again.",
                tooLateFishGoneLast: "Too late — the fish is gone and so is your last earthworm. {NO_BAIT}"
            },
            forestStreaming: {
                burningTree: "Burning tree"
            },
            game: {
                quality: { low: "low", medium: "medium", high: "high" },
                wakeBeach: "Don't worry: you will wake up on the starting beach — your things, buildings and discovered places are still there.",
                errorMsg: "Error: {msg}",
                unknownError: "unknown",
                free: "free",
                shapingLand: "Shaping the land …",
                coastMountainsRivers: "Coast, mountains and rivers …",
                seaLakesWaterfalls: "Sea, lakes and waterfalls …",
                treesGrowing: "Trees are growing …",
                plantingForest: "Planting the forest …",
                rocksStones: "Rocks and stones …",
                meadowsFlowersTallGrass: "Meadows, flowers and grass …",
                wrecksSpecialPlaces: "Wrecks and special places …",
                handingOutSupplies: "Handing out supplies …",
                shoresReedsRockArches: "Shores, reeds and rock arches …",
                finishingIsland: "Finishing the island …",
                treeWayCutDown: "A tree is in the way. Cut it down first.",
                noRoom: "There is no room here.",
                somethingWay: "Something is in the way here.",
                somethingStillLyingPick: "Something is still lying here. Pick it up first.",
                tooCloseBoatWreck: "Too close to the boat wreck.",
                tooCloseAnotherBuilding: "Too close to another building.",
                furnitureWay: "There is furniture in the way here.",
                pitWay: "There is a pit in the way here.",
                tooCloseOldStonework: "Too close to old stonework.",
                animalsMoving: "Animals are moving in …",
                handLandHandStays: "Hand — on land your hand stays empty.",
                labelWillEquippedAgain: "{label} will be equipped again on land — in the water your hand stays empty.",
                handNoToolEquipped: "Hand — no tool equipped.",
                labelEquipped: "{label} equipped.",
                lineReeledWaterHand: "Line reeled in — in the water your hand stays empty.",
                day: "Day",
                gathered: "Gathered",
                eaten: "Eaten",
                places: "Places",
                finds: "Finds",
                playTime: "Play time",
                over: "It's over",
                wasSadly: "That was it, <span class=\"accent\">sadly</span>",
                redCross: "To the red cross",
                whereHaveBeenTeleported: "{where}: you have been teleported — and you are swimming.",
                whereHaveBeenTeleported2: "{where}: you have been teleported.",
                welcomeBackSavedGame: "Welcome back! Your saved game is loaded — day {day} on the island.",
                welcomeTestingHaveAll: "Welcome! For testing you have all the tools on your belt (axe 1, shovel 2, hammer 3, fishing rod 4, knife 5, saw 6, bow 7, spear 8, sickle 9; trowel, machete, band saw, hoe and scythe with Q) and 5 of each common item in your inventory (key I). Rare finds you have to discover first. Press M for the island map and L for your logbook.",
                savedGameLoaded: "✓ Saved game loaded",
                goodMorningDayDay: "Good morning! Day {day} on the island.",
                gettingDarkStayNear: "It is getting dark. Stay near a fire — or build yourself another one right away.",
                gettingDarkStillHave: "It is getting dark — and you still have no campfire! Quick, gather wood and stone.",
                discoveredNameFoundLandmarks: "Discovered: {name}! ({foundLandmarks}/{count}) — added to your logbook (L).",
                lavaGlowingHotMove: "The lava is glowing hot! Move away or you will get burned.",
                starvingEatSomethingQuick: "You are starving! Eat something, quick!",
                dyingThirstDrinkRiver: "You are dying of thirst! Drink at a river, lake or well!",
                getUpAgainCant: "You get up again — you can't recover like this.",
                lavaGotStayFew: "The lava got you. Stay a few steps away from its edge — even its heat hurts, and stepping in is deadly.",
                heatLavaWasToo: "The heat of the lava was too much. Move away in time when the edge of the screen glows orange.",
                fallWasTooDeep: "The fall was too deep. At cliffs, look for a path or a ramp instead of jumping.",
                hungerGotBetterNext: "Hunger got the better of you. Next time, gather enough coconuts and berries right at the start — and eat in time.",
                thirstGotBetterDrink: "Thirst got the better of you. Drink from rivers, lakes or your well — and take a full drinking vessel with you.",
                ranOutAirUnderwater: "You ran out of air underwater. Surface in time with Space.",
                coldNightGotCampfire: "The cold night got you. A campfire keeps you warm, and under a roof you sleep safely until morning.",
                loadingSavedGame: "Loading your saved game …",
                shadows: "Shadows",
                shadowsBeforeComparison: "Shadows as before (comparison)",
                treesPlantsRocks: "Trees, plants and rocks",
                grass: "Grass",
                water: "Water",
                postProcessing: "Post-processing",
                treesOnly: "trees only",
                woodBeams: "Beams of light in the woods",
                smoothedEdges: "Smoothing of edges",
                thirdPixels: "a third of the pixels",
                upscalingButAllPixels: "Upscaling, but with all pixels (comparison)",
                skippingHiddenTreesComparison: "Sorting out what is not seen (comparison)",
                callsDrawCallsDecimal: "{calls} draw calls, {decimal} million triangles",
                listPixelsUpscaledWidth: "{list} pixels, upscaled to {width} × {height}, quality: {quality}",
                placePxPzText: "Place {px} / {pz} · height {py} m, {textContent}",
                webGpuRoomTrees: "WebGPU, room for trees and rocks: {treeRoom}",
                usedUsedWithoutGroups: "{used} % used, {without} groups without room",
                lightAfterEnd: "Last time only up to {percent} % …",
                preparingGraphics: "Preparing the graphics …",
                graphicsLost: "Graphics lost, back in a moment …",
                ready: "Ready!"
            },
            padMenu: {
                choose: "Choose",
                setWaypoint: "Set waypoint",
                deleteWaypoint: "Delete waypoint",
                jumpThere: "Jump there",
                back: "Back",
                page: "Page",
                tab: "Tab",
                scroll: "Scroll",
                zoom: "Zoom",
                moveMap: "Move the map"
            },
            fourButtons: {
                group: "Action buttons",
                jump: "Jump",
                getUp: "Get up",
                duck: "Crouch",
                lieDown: "Lie down",
                rise: "Surface",
                dive: "Dive",
                deeper: "Deeper",
                slide: "Slide",
                lower: "Lower",
                turn: "Turn",
                otherPart: "Other part",
                done: "Done",
                cancel: "Cancel",
                torch: "Torch",
                torchCount: "Torch ×{count}",
                lamp: "Lamp",
                putOut: "Put out",
                eat: "Eat",
                sitDown: "Sit down",
                choice: "Options",
                interact: "Interact",
                parts: "Parts",
                more: "More actions",
                back: "Back"
            },
            gathering: {
                exhaustedRestSitDown: "You are exhausted. Rest or sit down (key X).",
                cantDig: "You can't dig here.",
                plusClayClay: "Plus +{clay} clay.",
                allWithoutBigHole: "And all that without a big hole.",
                foundClayClayClay: "Found clay! +{clay} clay — with the trowel, no big hole needed.",
                dugUp1Grass: "Dug up +1 grass tuft.",
                justDirtProperHole: "Just dirt. For a proper hole or a well you need the big shovel (key 2).",
                goodNowWoodStone: "Good! Now wood and stone for the campfire — trees with the axe (1), rocks in the boulder fields with the hammer (3).",
                haveNothingEatGather: "You have nothing to eat. Gather coconuts, fruit, nuts or berries — or catch a fish!",
                completelyFull: "You are completely full.",
                makeNet: "Make a net",
                n1LabelPickedPoisonous: "+1 {label} picked — poisonous, don't eat it!",
                n1LabelPicked: "+1 {label} picked."
            },
            huntingActions: {
                exhaustedRestSitDown: "You are exhausted. Rest or sit down (key X).",
                butcherName: "Butcher {name}",
                butcherName2: "<b>E</b> — butcher the {name}",
                nameButcherNeedKnife: "{name}: to butcher it you need a knife (key <b>B</b>)",
                butcherNeedKnife1: "To butcher it you need a knife (1 wood, 1 stone — key B).",
                meatRawMeatRoast: "+{meat} raw meat — roast it at the campfire or smoke it in the smokehouse.",
                animalDownPressButcher: "{animal} down. Press E to butcher it.",
                animalDownNeedKnife: "{animal} down. You need a knife to butcher it (key B).",
                hitAnimalFleesOne: "Hit! The animal flees — one more hit would do it.",
                noLoot: "The animal is dead, but there is nothing to take from it.",
                namesBroughtDownList: "{names} brought down: +{list}.",
                missedAnimalAlreadyGone: "Missed — the animal is already gone.",
                arrowPickedUpAgain: "Arrow picked up again (arrows with you: {arrows}).",
                arrowStuckTreeGet: "The arrow is stuck in the tree — get it back with F.",
                arrowBouncesOffRock: "The arrow bounces off the rock and lies there — get it back with F.",
                arrowSinksIntoWater: "The arrow sinks into the water."
            },
            prompt: {
                verbItem: "{verb} {item}",
                press: "<b>F</b> — {action}",
                close: "Close",
                getOut: "Get out",
                rollGetOut: "<b>W</b> / <b>S</b> — roll · <b>E</b> — get out",
                standUp: "Stand up",
                standUpStaminaRecovers: "<b>X</b> — stand up (stamina recovers fastest while sitting)",
                slide: "Slide",
                canCatchBreathCrown: "You can catch your breath in the crown. <b>E</b> — slide down · <b>G</b> — choices",
                climbAroundTrunkSlide: "<b>W</b>/<b>S</b> — climb, <b>A</b>/<b>D</b> — around the trunk, <b>E</b> — slide down · <b>G</b> — choices",
                letGo: "Let go",
                climbSidewaysLetGo: "<b>W</b>/<b>S</b> — climb, <b>A</b>/<b>D</b> — sideways, <b>E</b> — let go",
                get: "Get in",
                light: "Light",
                view: "View",
                open: "Open",
                take: "Take",
                lightTitle: "<b>E</b> — light: {title}",
                lookTitle: "<b>E</b> — look at: {title}",
                openTitle: "<b>F</b> — open: {title}",
                takeTitle: "<b>F</b> — take: {title}",
                closeDoor: "Close the door",
                openDoor: "Open the door",
                closeDoor2: "<b>E</b> — close the door",
                openDoor2: "<b>E</b> — open the door",
                climbDown: "Climb down",
                climbUp: "Climb up",
                climbDown2: "Climb down",
                climb: "Climb",
                climbDownVines: "<b>E</b> — climb down the vines",
                pushAgainstWallPress: "<b>Push against the wall</b> or press <b>E</b> — climb up the vines",
                smashStonePile: "Smash the stone pile",
                pickUpArrow: "Pick up the arrow",
                pickUpArrowAgain: "<b>F</b> — pick up the arrow again",
                clearRubble: "Clear the rubble",
                mineVein: "Mine the vein",
                mineRock: "Mine the rock",
                breakLabelOutVein: "<b>E</b> — break {label} out of the vein (almost empty, recovers in a few days)",
                breakLabelOutVein2: "<b>E</b> — break {label} out of the vein",
                mineRockSpotExhausted: "<b>E</b> — mine the rock (this spot is exhausted and takes a few days to recover)",
                mineRockStoneRare: "<b>E</b> — mine the rock: stone and rare finds from the rock face",
                sleep: "Sleep",
                buildingPart: "Building part",
                partUpgradeTearDown: "<b>E</b> — {part}: upgrade or tear down · <b>3</b> — keep building",
                pickUpApple: "Pick up the apple",
                pickUpApple2: "<b>F</b> — pick up the apple",
                shakeTree: "Shake the tree",
                shakeAppleTreeOwn: "<b>E</b> — shake your apple tree ({ownLeft} {ownLeft|apple|apples} still up there, a few will fall)",
                climbUp2: "Climb up",
                applesLeftOwnLeft: "Apples left: {ownLeft}. They hang too tight to be shaken down — <b>E</b> — climb up and pick them all",
                chooseAction: "Choose an action",
                appleTree: "Your apple tree",
                appleTreeHasNo: "Your apple tree has no apples right now — they grow back over the next few days.",
                appleTreeHasNoApples: "Your apple tree has no apples right now. Picked apples grow back over the next few days.",
                pickPlural: "Pick {plural}",
                pickPlural2: "<b>E</b> — pick {plural}",
                waterHoleChooseAction: "<b>E</b> — water hole: choose an action",
                holeChooseAction: "<b>E</b> — hole: choose an action",
                reelNow: "Reel in now!",
                biteQuickReel: "<b>E</b> — a bite! Quick, reel it in!",
                reel: "Reel in",
                castingLine: "Casting the line …",
                noFishBitesWithout: "No fish bites without bait — dig for earthworms in a meadow with the shovel. <b>E</b> reels in the line.",
                fishFloatNibblingEarthworm: "Fish are at the float, nibbling at the earthworm — wait until it dances, then reel in with <b>E</b>.",
                quietWaterAroundFloat: "Quiet water around the float, earthworm on the hook. <b>E</b> reels in the line — you get more bites where you can see fish.",
                catchFish: "Catch the fish",
                pickUp: "Pick up",
                catchSeaLabel: "<b>F</b> — catch {seaLabel}",
                pickUpSeaLabel: "<b>F</b> — pick up {seaLabel}",
                pick: "Pick",
                pickForageLabelPoisonous: "<b>F</b> — pick {forageLabel} (poisonous — do not eat!)",
                pickForageLabel: "<b>F</b> — pick {forageLabel}",
                searchBottom: "Search the bottom",
                searchBottomShellsStarfish: "<b>E</b> — search the bottom. Shells, starfish and crabs you can see are almost certain finds, otherwise you rarely find anything. <b>Space</b> — surface.",
                ownLabelGrowingWill: "{ownLabel} is growing and will bear its first {plural} in {days} {days|day|days}.",
                shakeAppleTreeHanging: "<b>E</b> — shake the apple tree ({hangingLeft} {hangingLeft|apple|apples} still up there, a few will fall)",
                applesLeftHangingLeft: "Apples left: {hangingLeft}. They hang too tight to be shaken down — <b>E</b> — climb up and pick them all",
                applesTooTight: "Apples left: {left}. They hang too tight to be shaken down — you can only pick them up in the crown.",
                cutOffBranches: "Cut off branches",
                labelHasBeenPruned: "{label} has been pruned — the branches grow back in a few days.",
                treeHasBeenPruned: "This tree has been pruned. The branches grow back in a few days.",
                cutBark: "Cut bark",
                labelCutBirchBark: "<b>E</b> — {label}: cut birch bark ({strips} {strips|strip|strips} left)",
                labelHasBeenStripped: "{label} has been stripped — the bark grows back in a few days.",
                birchHasBeenStripped: "This birch has been stripped. The bark grows back in a few days.",
                labelAncientGiantFar: "{label} is an ancient giant — far too thick for the {tool}. Only the band saw gets through (<b>Q</b> to switch). <b>E</b> for details.",
                labelClimbTitle: "<b>E</b> — {label}: {climbTitle}",
                labelChooseAction: "<b>E</b> — {label}: choose an action",
                makeAxe: "Make an axe",
                treeNeedAxeKey: "For this tree you need an axe (key <b>B</b>).",
                ownLabelHasNo: "{ownLabel} has no apples right now — they grow back over the next few days. Shaking brings a few down; up in the crown you pick all the rest.",
                ownLabelWillBear: "{ownLabel} will bear {plural} again in 2 days.",
                ownLabelWillBearPlural: "{ownLabel} will bear {plural} again tomorrow.",
                cook: "Cook",
                grillCookCampfire: "<b>E</b> — grill and cook at the campfire",
                campfireTitle: "<b>E</b> — at the campfire: {title}",
                birchGlue: "Birch glue",
                makeBirchGlueCampfire: "<b>E</b> — make birch glue at the campfire (2 birch bark in the clay pot)",
                makeBirchGlueCampfireNeed: "<b>E</b> — make birch glue at the campfire — for this you need a clay pot made of 3 clay",
                makeBirchGlueCampfireNeed2: "<b>E</b> — make birch glue at the campfire — for this you need 2 birch bark",
                castFishingRodBut: "Hold <b>E</b> — cast the fishing rod: white dots show where the float will land, let go to cast. But no fish bites without bait: first dig for earthworms in a meadow with the shovel.",
                castFishingRodEarthworm: "Hold <b>E</b> — cast the fishing rod (earthworm as bait, you have {worms}). Let go to cast. There are fish in the water — a good spot!",
                castFishingRodEarthwormBait: "Hold <b>E</b> — cast the fishing rod (earthworm as bait, you have {worms}). Let go to cast. No fish in sight — they bite less often here.",
                fillVessel: "Fill the vessel",
                drink: "Drink",
                fillDrinkingVessel: "<b>R</b> — fill the drinking vessel",
                pushAgainstWallPressClimb: "<b>Push against the wall</b> or press <b>E</b> — climb the rock face ({grip}, danger of falling!)",
                drink2: "<b>E</b> — drink",
                holdDiveSearchBottom: "Hold <b>C</b> — dive and search the bottom for shells, starfish and crabs. <b>Space</b> — surface.",
                holdDiveWatchAir: "Hold C to dive. Watch your air!",
                digLittle: "Dig a little",
                dig: "Dig",
                digHoleDigTrench: "<b>E</b> — dig a hole · <b>G</b> — dig a trench",
                makeKnife: "Make a knife",
                cutGrass: "Cut grass",
                chooseHere: "<b>E</b> — choose an action",
                action: "Action",
                leftClick: "Left click"
            },
            inventoryPanel: {
                keyIdx: "Key {idx}",
                keySwitchThroughInventory: "Key Q (switch through) or inventory",
                handKey0: "Hand · key 0",
                withoutToolGatherPick: "Without a tool: gather, pick and handle everything.",
                handRightNow: "In your hand right now.",
                tapPutToolAway: "Tap to put the tool away.",
                cabinetChestTakeOut: "It is in a cabinet or chest — take it out there and it is back on your belt.",
                notMadeYetCost: "Not made yet: {cost}.",
                putAwayWaterBack: "Put away in the water, back in your hand on land.",
                tapEquip: "Tap to equip.",
                labelDontHaveYet: "{label}: you don't have this yet — make the tool in the build menu ({cost}).",
                titleText: "{title} — {text}",
                newDiscoveryLabelNow: "New discovery: {label}! From now on in your inventory (key I) and in your logbook.",
                rareFind1Label: "Rare find: +1 {label} (you have {inv}).",
                standFrontTreeRock: "For this, stand in front of a tree or a rock face that has no ladder against it yet.",
                drinkingVessel: "Drinking vessel",
                waterWater3Sips: "Water: {water}/3 sips. Fill it at a river, lake or well and drink from it on the go (key R).",
                notMadeYetTakes: "Not made yet. Takes 1 coconut and no tools at all.",
                drinkFill: "Drink / fill",
                make: "Make",
                descEquippedRightNow: "{desc} — equipped right now.",
                descPutAwayWater: "{desc} — put away in the water, will be equipped again on land.",
                descToolBelt: "{desc} — on your tool belt.",
                descCabinetChestNot: "{desc} — it is in a cabinet or chest and not on your belt. Take it out there and you have it with you again.",
                descNotMadeYet: "{desc} — not made yet. Cost: {cost}.",
                equipped: "Equipped",
                equip: "Equip",
                cabinetChest: "In the cabinet / chest",
                eat: "Eat"
            },
            logbookPanel: {
                next: "Next",
                allDone: "All done",
                tasksDone: "{doneCount} of {count} tasks done.",
                dayDaySeasonDone: "Day {day} · {season} — {doneCount} of {count} tasks done. The next task is in bold.",
                place: "Place",
                find: "Find",
                recipe: "Recipe",
                milestone: "Milestone",
                placesFoundLandmarksCount: "Places: {foundLandmarks}/{count} · Finds: {count2}/{total}. Everything you discover, find, make and achieve is recorded here.",
                nothingRecordedYetDiscover: "Nothing recorded yet. Discover places, turn up finds, make recipes — it all ends up here with day and season.",
                countNoteLimitCharacters: "{count} / {NOTE_LIMIT} characters"
            },
            minimap: {
                myHouse: "My house",
                planted: "Planted",
                campfire: "Campfire",
                well: "Well",
                workshop: "Workshop",
                sleepingPlace: "Sleeping place",
                supplies: "Supplies",
                fishTrap: "Fish trap",
                liveInsideSafeWeather: "You live here. Inside you are safe from the weather and the night.",
                campfireCookingRoastingWarmth: "Your campfire for cooking, roasting and warmth.",
                wellFillDrinkingVessel: "Your well. You fill your drinking vessel here.",
                oneWorkshopsMakeThings: "One of your workshops. You make things here.",
                sleepingPlaceRestSleep: "Your sleeping place. You rest and sleep here.",
                suppliesSafelyStowedAway: "Your supplies, safely stowed away.",
                fishTrapCheckWhether: "Your fish trap. Check whether anything has gone in.",
                plantedSomethingNeedsTime: "You planted something here. It needs time to grow.",
                pitWaterDug: "A pit with water that you dug.",
                myMark: "My mark",
                startingBeach: "Starting beach",
                whereCameAshore: "This is where you came ashore.",
                notDiscoveredYetPlace: "Not discovered yet · {placeText}.",
                clickMoveTargetTap: "Click: move the target · Tap a mark: what is there · Tap the cross: remove it · M: close",
                clickSetTargetTap: "Click: set a target · Tap a mark: what is there · Mouse wheel or two fingers: zoom in · M: close",
                redCrossMyTarget: "Red cross: my target, {distance} meters to go",
                islandMapClickSet: "Island map: click to set a waypoint, M or ✕ closes it",
                enlargeIslandMap: "Enlarge the island map",
                awayAway: "({away} m away)",
                waypointRemoved: "Waypoint removed.",
                waypointSetDistAway: "Waypoint set — {dist} m away. The arrow at the top shows the direction.",
                waypointReached: "Waypoint reached"
            },
            debug: {
                help: "Debug: /debug weather=sunny|fair|overcast|fog|drizzle|rain|storm|natural, /debug time=8:30, /debug day, /debug night, /debug give=arrow:20",
                given: "Debug: +{count} {item}"
            },
            multiplayer: {
                chatNeedsRoom: "Chat is for multiplayer: host a game at the top right or join with a room code, then Enter opens the chat line.",
                host: "Host",
                guest: "Guest",
                roomCodeCountMax: "Room {code} · {count}/{MAX_PLAYERS} players",
                guestNameCountMax: "Guest of {name} · {count}/{MAX_PLAYERS} players",
                noGameFoundRoom: "No game found with this room code. Is the host's game still running, and is the code correct?",
                roomCodeAlreadyTaken: "This room code is already taken — trying a new one …",
                matchmakingServiceCantReached: "The matchmaking service can't be reached right now. Check your internet connection and try again.",
                browserDoesNotSupport: "This browser does not support peer-to-peer connections (WebRTC).",
                connectionFailedTypePlease: "Connection failed ({type}). Please try again.",
                connectionFailedPleaseTry: "Connection failed. Please try again.",
                multiplayerLibraryCouldNot: "The multiplayer library could not be loaded. Please reload the page.",
                player: "Player",
                currentlyGuestGameDisconnect: "You are currently a guest in a game. Disconnect first.",
                openingRoom: "Opening the room …",
                matchmakingServiceNotResponding: "The matchmaking service is not responding. Check your internet connection and try again.",
                hostingGameGiveRoom: "You are hosting the game. Give the room code to your fellow players — they join through “Multiplayer”.",
                roomCodeOpenWaiting: "Room {code} is open. Waiting for players …",
                multiplayerRunningRoomCode: "Multiplayer is running: room code {code}",
                lostConnectionMatchmakingService: "Lost the connection to the matchmaking service — new players can't join right now. Trying to reconnect …",
                nameHasJoined: "{name} has joined.",
                nameHasJoinedGame: "{name} has joined your game.",
                nameHasLeftGame: "{name} has left the game.",
                currentlyHostingGameDisconnect: "You are currently hosting a game. Disconnect first.",
                notValidRoomCode: "That is not a valid room code. It looks like this: INSEL-7K3P.",
                connectingRoomCode: "Connecting to room {code} …",
                hostNotRespondingTheir: "The host is not responding. Is their game still running? Please try again.",
                gameAlreadyFull4: "This game is already full (4 players).",
                hostHasEndedGame: "The host has ended the game.",
                hostHasEndedGameDisconnect: "The host has ended the game. Disconnect to return to your own saved game.",
                connectionLostAttemptReconnects: "Connection lost — attempt {reconnects} of 5 …",
                connectionHostWasLost: "The connection to the host was lost. Disconnect to return to your own saved game.",
                lostConnectionHost: "Lost the connection to the host.",
                hostStillPlayingOlder: "The host is still playing an older version with a different island. Both of you should reload the page.",
                loadingHostsIsland: "Loading the host's island …",
                buildingHostsIsland: "Building the host's island …",
                nameGameOwnSaved: "You are in {name}'s game. Your own saved game stays untouched.",
                connectedRoomCode: "Connected to room {code}.",
                multiplayerHostsIsland: "Multiplayer: you are on the host's island.",
                disconnect: "Disconnect",
                multiplayerEndedPlayAlone: "Multiplayer ended. You play on alone, and your saved game is kept.",
                multiplayerEnded: "Multiplayer ended.",
                reallyDisconnectBackSaved: "Really disconnect? Back to your saved game",
                buildingIsland: "Building your island …",
                roomCodeCodeCopied: "Room code {code} copied — just send it to your fellow players.",
                roomCodeCodePlease: "Room code: {code} — please pass it on by hand."
            },
            partBuilding: {
                missingMaterialCosts: "You are missing materials: {part} costs {cost}.",
                placingKeys: "<b>E</b> build · <b>R</b> rotate · <b>B</b> other part · <b>Esc</b> done",
                needFirmFootingBuild: "You need firm footing to build.",
                doesntFitMoveLittle: "It doesn't fit here. Move on a little or turn around.",
                dontHaveEnoughMaterial: "You don't have enough material.",
                build: "Build",
                buildSomethingElseStop: "<b>E</b> build here · <b>B</b> something else · <b>Esc</b> stop",
                building: "building …",
                lookFreeSpotBuilding: "Look at a free spot on your building.",
                partDoesntFitAnywhere: "This part doesn't fit anywhere here. Look at the edge of your building.",
                materialLabelDesc: "Material: {label}. {desc}",
                upgradeLabel: "Upgrade: {label}",
                costsCost: "Costs {cost}.",
                notEnoughMaterialCosts: "Not enough material. Costs {cost}.",
                partFinished: "{part} finished.",
                tearDown: "Tear down",
                notYetHoldingUp: "Not yet: it is holding up {load}. Tear that down first.",
                notYetClearAway: "Not yet: clear away the furniture first.",
                getCostBack: "You get {cost} back.",
                labelTornDownCost: "{label} torn down: {cost} back.",
                dismantleLabel: "Dismantle {label}",
                getHalfWoodBack: "You get half of the wood back.",
                keepBuilding: "Keep building",
                choosePart: "Choose a part.",
                cancel: "Cancel",
                leaveEverything: "Leave everything as it is."
            },
            claude: {
                changed: "{who} has changed something in your world",
                undone: "{who} has undone the last change",
                here: "{who} is here",
                hereMany: "{who} are here",
                playing: "{who} is playing",
                jump: "{who} takes you there",
                jumpTo: "{who} takes you to “{name}”"
            },
            perfMeter: {
                wholeFrameCommaMs: "Whole frame: {comma} ms (processor: {comma2} ms)",
                partSaves: "{name}: {saves} ms (processor {cpu})",
                timeSavedLeavingOut: "Time saved by leaving this out:",
                measure: "Measure (P)",
                everything: "everything",
                measuringProgress: "Measuring: {progress}%",
                pleaseStandStill: "Please stand still.",
                meanFpsLongestFrame: "{mean} FPS, longest frame {comma} ms",
                processorGameCommaMs: "Processor: game {comma} ms, drawing {comma2} ms"
            },
            pitWork: {
                treeStumpWay: "There is a tree stump in the way.",
                fallenTreeWay: "There is a fallen tree in the way.",
                treeWay: "There is a tree in the way.",
                buildingWay: "There is a building in the way.",
                rockWay: "There is a rock in the way.",
                alreadyHole: "There is already a hole here.",
                digRightPatchBrown: "Dig right on the patch of brown earth if you want to replace it.",
                buildingStands: "Your building stands here.",
                field: "Your field is here.",
                alreadyTrench: "There is already a trench here.",
                looseHeap: "The earth is heaped up here. Clear it away with “Dig a trench” first.",
                plantedHere: "Something is planted here.",
                pitJoins: "The pit is now part of the trench.",
                pitJoinsWater: "The pit is now part of the trench, and the water hole is gone.",
                pitLevel: "Pit filled up. The ground is level again.",
                pitLevelWater: "Pit filled up, and the water hole is gone. The ground is level again.",
                cannotMakeFieldWater: "You cannot make a field in the water.",
                cantDigWater: "You can't dig in the water.",
                groundTooWetField: "The ground is too wet for a field here.",
                groundTooWetDig: "The ground is too wet to dig here.",
                tooSteepField: "It is too steep for a field here.",
                groundTooSteepDig: "The ground is too steep to dig here.",
                tooCloseWaterLook: "Too close to the water — look for dry earth.",
                swampEveryHoleFills: "In the swamp every hole fills up at once — look for firm ground.",
                cantDigUnderBridge: "You can't dig under the bridge.",
                digHole: "Dig a hole",
                shovelDigHole: "Shovel: dig a hole.",
                digTrench: "Dig a trench",
                shovelDigTrenchWater: "Shovel: dig a trench. Water flows in from the river or lake.",
                pileUpEarth: "Pile up earth",
                shovelPileUpEarth: "Shovel: pile up earth. Fills pits and trenches and dams the river.",
                cantPileUpEarth: "You can't pile up earth under the bridge.",
                waterTooDeepDam: "The water is too deep for a dam here.",
                canOnlyPileUp: "You can only pile up earth in a pit, a trench or the river.",
                cantMoveAnyMore: "You can't move any more earth. Undo a trench or a dam first.",
                damWontGetAny: "The dam won't get any higher here. Keep piling up next to it.",
                noSoil: "There is no soil here.",
                cantDigWaterDeep: "The water is too deep to dig here.",
                cantDigAnyMore: "You can't dig any more trenches. Fill one in first.",
                notBelowSea: "You can't dig deeper than the sea. From here a stream runs into it by itself.",
                cantGoAnyDeeper: "You can't go any deeper here. Dig a little farther along.",
                oldStonesGround: "There are old stones in the ground here.",
                somethingLyingGrowingWay: "Something is lying or growing in the way here.",
                rillRuns: "A rill runs out and soon seeps away. Dig wider and deeper to let more water through.",
                waterBreaksThroughFinds: "The water breaks through and finds a new course!",
                damHoldsOldRiverbed: "The dam holds. The old riverbed runs dry.",
                riverBacksUpTrickles: "The river backs up and trickles over the dam. Dig a trench upstream to divert it.",
                everythingAlreadyFilled: "Everything is already filled in here.",
                keepDiggingBitBit: "Keep digging bit by bit. Where the trench meets a river or lake and lies lower than the water, it fills up. The wider and deeper it is, the more water comes through.",
                name: "<b>G</b> — {name}",
                name2: "<b>E</b> — {name}",
                foundEarthworm1Earthworm: "Found an earthworm! +1 earthworm as fishing bait (you have {worms}).",
                foundSomeEarthwormsCount: "Found some earthworms! +{count} earthworms as fishing bait (you have {worms}).",
                exhaustedTakeRestSit: "You are exhausted. Take a rest or sit down (key X).",
                plusClayClay: "Plus +{clay} clay.",
                foundClayClayClay: "Found clay! +{clay} clay — shape 3 clay into a clay pot (key B).",
                nothingGrowsGroundJust: "Nothing grows here — the ground is just ash and lava rock.",
                palmsOnlyGrowBeach: "Palms only grow on the beach — the coconut wouldn't sprout here.",
                haveNoFruitPlant: "You have no fruit with you to plant.",
                berriesPlantedCoveredEarth: "Berries planted and covered with earth! In 2 days the bush will bear berries.",
                coconutPlantedCoveredEarth: "Coconut planted and covered with earth! In 6 days the palm will bear coconuts.",
                plantLabelPlantedCovered: "{plantLabel} planted and covered with earth! First a small {treeLabel} grows, and after {days} days it bears {plural}.",
                needShovelDig: "You need a shovel to dig.",
                waterHoleSlowlyFilling: "Water! The hole is slowly filling up — you can drink here and fill your drinking vessel. A well gives more.",
                waterHoleSaltyUndrinkable: "The water in this hole is salty and undrinkable. Find a spot farther from the sea.",
                stillDryCanTry: "Still dry. You can try once more or plant a fruit.",
                noWaterYetHole: "No water yet — the hole is deeper now. You can keep digging or plant a fruit.",
                needShovelFill: "You need a shovel to fill it in.",
                cantFillPit: "You can't fill in this pit.",
                pitFilledWaterHole: "Pit filled in — the water hole is gone. A patch of brown earth remains where it was.",
                pitFilledPatchBrown: "Pit filled in. A patch of brown earth remains where the hole was.",
                harvestPluralOwnTree: "+{harvest} {plural} from your own {treeLabel}! It will bear again tomorrow.",
                harvestPluralBushWill: "+{harvest} {plural} from your bush! It will bear again tomorrow.",
                harvestPluralPalmWill: "+{harvest} {plural} from your palm! It will bear again in 2 days."
            },
            playerClimbing: {
                tree: "Tree",
                wallSteepUnbrokenBut: "The wall is steep and unbroken — but you are too exhausted for it. Rest first.",
                climbUp: "Climb up",
                climbUpRock: "Climb on up the rock",
                vinesWillHold: "From here on, the vines will hold you.",
                dangerousBareRockAny: "Dangerous: on bare rock any hold can break off.",
                slideDown: "Slide down",
                cancel: "Cancel",
                tooExhaustedRestFirst: "You are too exhausted for this. Rest first.",
                vinesHoldWellUp: "The vines hold well — up with W, sideways with A and D, down with S.",
                mossCracksGiveGood: "Moss and cracks give a good hold, but one can still break.",
                rockGoodGripCareful: "Rock with good grip. Careful: any hold can break, even more easily when you are tired or in the rain.",
                carefulNameClimbingSlow: "Careful, {name}: climbing is slow and you slip easily. Moss, cracks or vines hold better.",
                whatWouldLikeDo: "What would you like to do?",
                slideDownTrunkPurpose: "Slide down the trunk on purpose. To climb down slowly, use S or push the joystick down.",
                stayUpDoNone: "Stay up here and do none of this.",
                fellHeightMeterDrop: "You fell! A {height} meter drop — that hurt.",
                armsGiveOutFall: "Your arms give out — you fall!",
                slipOffSmoothRock: "You slip off the smooth rock — you fall!",
                holdBreaksOffFall: "The hold breaks off — you fall!",
                cantGetAnyHigher: "You can't get any higher here. Move sideways with A or D."
            },
            playerDownhill: {
                tooFastSlopeSlow: "Too fast for this slope! Slow down or you will slip.",
                slippedSlidingDownSlope: "You slipped! You are sliding down the slope.",
                fellTumblingDownSlope: "You fell! You are tumbling down the slope.",
                fellDownSteepSlope: "You fell down a steep slope. Go slowly there, and never run downhill when it is steep."
            },
            playerInput: {
                labelDontHaveOne: "{label}: you don't have one yet — craft it with key B ({cost}).",
                waterTooDeep: "The water is too deep for that here.",
                ceilingTooLowStand: "The ceiling is too low to stand up here.",
                feetStuckSoftGround: "Your feet are stuck — you can't jump here. Keep walking until the ground firms up.",
                backIslandLife: "Back to island life!",
                typeTwoNumbersExample: "Type two numbers, for example 979 / −183.",
                placeText: "To {placeText}"
            },
            playerMovement: {
                tooHotCantGet: "Too hot! You can't get any closer to the lava.",
                tooExhaustedPullYourself: "You are too exhausted to pull yourself up.",
                exhaustedCantRunTake: "You are exhausted and can't run. Take a rest or sit down (key X).",
                tooSteepWalkPress: "Too steep to walk. Press against the wall to grab hold and climb — but it is easy to slip on smooth rock.",
                galeForceGustsWalking: "Gale-force gusts! Walking into the wind slows you down. In the forest and under a roof you are sheltered.",
                hardFallHurtYourself: "Hard fall! You hurt yourself — cliffs are dangerous.",
                runningOutAirSurface: "You are running out of air! Surface, quickly!"
            },
            restartDialog: {
                guestCantRestartOwn: "As a guest you can't restart — your own saved game stays as it is. Disconnect in the multiplayer dialog to go back.",
                cantRestartMultiplayerEnd: "You can't restart in multiplayer. End the multiplayer game in the multiplayer dialog first.",
                buildingNewIsland: "Building a new island …",
                resettingEverything: "Resetting everything …",
                ready: "Ready!",
                freshStartCoconutAlready: "A fresh start. The coconut is already waiting — and your axe is on your belt.",
                savedGameDeleted: "Saved game deleted"
            },
            resting: {
                cantSitDownWater: "You can't sit down in the water.",
                tooSteepSitDown: "It is too steep to sit down here. Find a flatter spot.",
                sitDownRestGet: "You sit down and rest. Get up with key X."
            },
            rockWork: {
                veinNearlyEmptyFew: "This vein is nearly empty. In a few days the mountain will lay something bare again.",
                n1StoneJustBarren: "+1 stone — just barren rock, keep striking.",
                onlySplintersKeepStriking: "Only splinters, keep striking.",
                exhaustedTakeRestSit: "You are exhausted. Take a rest or sit down (key X).",
                plusStoneStoneRock: "Plus +{stone} stone from the rock face.",
                stoneStoneSpotWorn: "+{stone} {stone|stone|stones}. This spot is worn out. The cracks show it: there is hardly anything left here until the rock recovers in a few days. Look for another rock face.",
                spotWornOutCracks: "This spot is worn out. The cracks show it: there is hardly anything left here until the rock recovers in a few days. Look for another rock face.",
                stoneStoneRockMined: "+{stone} stone — rock mined. The cracks in the face are getting deeper.",
                labelAlreadyPrunedBranches: "{label} is already pruned — the branches grow back in a few days.",
                branchesBranchesCutLabel: "+{branches} {branches|branch|branches} cut from {label} without felling it — possible {left} more {left|time|times}.",
                branchesBranchesCutLabelWithout: "+{branches} {branches|branch|branches} cut from {label} without felling it — it is pruned now, the branches will grow back."
            },
            saveGame: {
                browserCantSaveGame: "Your browser can't save the game right now – its storage is full or blocked.",
                saved: "✓ Saved",
                savedGameComesNewer: "Your saved game comes from a newer version of the game. Reload the page to continue it. It is kept safe even if you start over here.",
                savedGameDamagedCant: "Your saved game is damaged and can't be loaded. A copy is kept, and you start over.",
                savedGameCouldNot: "Your saved game could not be loaded. It is kept safe and can be restored as soon as a new version of the game is out.",
                startOver: "Start over",
                oldSavedGameNo: "Your old saved game no longer fits the island – you start over. More under “News”.",
                letsGo: "Let's go!",
                continue: "Continue",
                savedDateTime: "saved on {date} at {time}",
                savedGameDayDay: "Saved game: day {day}"
            },
            settings: {
                walkForward: "Walk forward",
                movement: "Movement",
                walkBackward: "Walk backward",
                walkLeft: "Walk left",
                walkRight: "Walk right",
                jumpSurface: "Jump / surface",
                run: "Run",
                crouchDive: "Crouch / dive",
                lieDownCrawl: "Lie down / crawl",
                firstPersonThirdPerson: "First-person / third-person view",
                actionGatherBuildSleep: "Action (fell, build, sleep …)",
                actions: "Actions",
                optionsMenu: "Switch what the tool does",
                collect: "Collect (pick up, gather …)",
                drinkFillVesselRotate: "Drink / fill vessel / rotate part",
                lightPutOutTorch: "Light / put out torch",
                sitDownStandUp: "Sit down / stand up",
                switchTool: "Switch tool",
                buildCraft: "Build & Craft",
                menus: "Menus",
                inventory: "Inventory",
                logbook: "Logbook",
                islandMap: "Island map",
                text: "—",
                space: "Space",
                leftShift: "Left Shift",
                rightShift: "Right Shift",
                leftCtrl: "Left Ctrl",
                rightCtrl: "Right Ctrl",
                backspace: "Backspace",
                del: "Del",
                ins: "Ins",
                home: "Home",
                end: "End",
                page: "Page ↑",
                page2: "Page ↓",
                numSlice: "Num {slice}"
            },
            sleeping: {
                hhMmMin: "{hh} h {mm} min",
                hhHh: "{hh} {hh|hour|hours}",
                mmMin: "{mm} min",
                howLongWouldLike: "How long would you like to sleep?",
                dayDaySeasonClock: "It is day {day} · {season}, {clock}.",
                wakeUpDayWake: "Wake up: day {wakeDay} · {season}, {clock} · Sleep for {duration}",
                cancel: "Cancel",
                dontSleepAfterAll: "Don't sleep after all.",
                goodMorningSleptDuration: "Good morning! You slept for {duration} and wake up: day {day} · {season}, {clock}.",
                sleptDurationWakeUp: "You slept for {duration} and wake up: day {day} · {season}, {clock}."
            },
            softGround: {
                mud: "Mud",
                mire: "Mire",
                bog: "Bog",
                gravel: "Gravel"
            },
            storagePanel: {
                haveNoLabelStore: "You have no {label} with you to store.",
                labelNotBelt: "{label}: not on your belt.",
                labelAlreadyBelt: "{label}: already on your belt.",
                all: "All",
                storeAllPlural: "Store: all {plural}",
                takeOutAllPlural: "Take out: all {plural}",
                storeAmountPlural: "Store: {amount} {plural}",
                takeOutAmountPlural: "Take out: {amount} {plural}",
                store: "Store",
                takeOut: "Take out"
            },
            treePlanting: {
                giantSpruce: "Giant spruce",
                giantTree: "Giant tree"
            },
            treeSpecies: {
                sapling: "Young {name}",
                saplingMasc: "Young {name}",
                huge: "Old {name}",
                hugeMasc: "Old {name}",
                ancient: "Ancient {name}",
                ancientMasc: "Ancient {name}"
            },
            treeWork: {
                needKnifeBirchBark: "You need a knife for birch bark (1 wood, 1 stone — key B).",
                exhaustedTakeRestSit: "You are exhausted. Take a rest or sit down (key X).",
                labelAlreadyStrippedBark: "{label} is already stripped — the bark grows back in a few days.",
                n1BirchBarkBirch: "+1 birch bark — this birch has {left} more {left|strip|strips}.",
                n1BirchBarkBirchStripped: "+1 birch bark — this birch is stripped now, the bark will grow back.",
                labelAncientGiantTrunk: "{label} is an ancient giant — the trunk is far too thick for an axe, an ordinary saw or a machete. Only the band saw gets through (cycle with key Q or use the inventory; craft it from 3 wood, 2 branches and 2 iron ore, key B).",
                labelFallingGiantTrunk: "{label} is falling! The giant trunk is down — cut it up piece by piece; the band saw gives the most wood.",
                bandSawEatsWay: "The band saw eats its way through the giant trunk — passes left: {blows}.",
                bandSawEatsWayThrough: "The band saw eats its way through the giant trunk — the notch is getting deeper, passes left: {blows}."
            },
            weather: {
                clear: "Clear",
                partlyCloudy: "Partly cloudy",
                overcast: "Overcast",
                fog: "Fog",
                drizzle: "Drizzle",
                rain: "Rain",
                thunderstorm: "Thunderstorm",
                blizzard: "Blizzard",
                snowfall: "Snowfall"
            },
            compass: {
                north: "N",
                east: "E",
                south: "S",
                west: "W"
            },
            signs: {
                morgenstern: "MORGENSTERN",
                albatros: "ALBATROS",
                aurora: "AURORA"
            },
            mineSigns: {
                name: "SANKT BARBARA",
                office: "MINE OFFICE",
                entrance: "ST. BARBARA MINE"
            },
            page: {
                chatHistory: "Chat history",
                chatMessage: "Chat message",
                openChat: "Open chat",
                language: "Language",
                languageAuto: "Automatic",
                languageNote: "“Automatic” uses the language of your browser. Switching saves and reloads the game.",
                menuBar: "Menu bar",
                openSettings: "Open settings",
                map: "Map",
                settings: "Settings",
                air: "Air",
                enlargeIslandMap: "Enlarge island map",
                legend: "Legend",
                closeMap: "Close map",
                deleteWaypoint: "Delete waypoint",
                place: "Place",
                go: "Go",
                menus: "Menus",
                buildCraftKey: "Build and craft (key B)",
                buildAmpCraft: "Build &amp; Craft (B)",
                inventoryKey: "Inventory (key I)",
                inventory: "Inventory (I)",
                openLogbookKey: "Open logbook (key L)",
                logbook: "Logbook (L)",
                toolBelt: "Tool belt",
                inventory2: "Inventory",
                inventoryCategories: "Inventory categories",
                closeInventory: "Close inventory",
                conditionHealthHungerThirst: "Your condition: health, hunger, thirst and stamina",
                health: "Health",
                hunger: "Hunger",
                thirst: "Thirst",
                stamina: "Stamina",
                logbook2: "Logbook",
                closeLogbook: "Close logbook",
                logbookChapters: "Logbook chapters",
                tasks: "Tasks",
                discoveries: "Discoveries",
                notes: "Notes",
                ownNotesExampleWhere: "Your own notes — for example, where you built or found what. They are saved automatically with your game.",
                notes2: "Your notes",
                write: "Write here …",
                closeEsc: "Close with L, Esc or the ✕.",
                continue: "Continue",
                hole: "Hole",
                closeMenu: "Close menu",
                chooseTappingNumberKey: "Choose by tapping or with a number key. Close with E, Esc or the ✕.",
                controls: "Controls",
                buildCraft: "Build and craft",
                buildCategories: "Build categories",
                buildCraft2: "Build & Craft",
                closeBuildMenu: "Close build menu",
                material: "Material",
                cabinet: "Cabinet",
                closeCabinet: "Close cabinet",
                eachSlotHoldsUp: "Each slot holds up to 20 of one kind. Crafted items and rare finds appear here once you have had one. Tools and your drinking vessel stay with you.",
                kind: "Kind",
                store: "Store",
                takeOut: "Take out",
                closeEscContentsSaved: "Close with E, Esc or the ✕. The contents are saved automatically.",
                buildingIsland: "Building the island",
                stranded: "Stranded",
                inselAdventure: "Insel <br><span class=\"accent\">Adventure</span>",
                washedAshore: "washed ashore here",
                buildingIsland2: "Building the island …",
                progressBuildingIsland: "Progress of building the island",
                name: "Your name:",
                matthias: "e.g. Matthias",
                startMenu: "Start menu",
                letsGo: "Let's go!",
                playTogether: "Play together",
                news: "News",
                restoreKeptSavedGame: "Restore the kept saved game",
                gameSavedAutomaticallyWill: "Your game is saved automatically. In the game, Esc opens settings, controls and help; on a phone it is the gear at the top right.",
                startOver: "Start over",
                helpControls2: "Help and controls",
                closeHelp: "Close help",
                movingLookingAround: "Moving and looking around",
                walkAroundArrowKeys: "[W A S D|move] walk around (arrow keys work too)",
                sameButStayWhere: "[Left click] = use the tool: fell, dig, hammer, cut, fish; hold it to repeat the work; with bow, spear and fishing rod you aim for as long as you hold, and let go to shoot, throw or cast. With an empty hand it does the same as [E|interact] · drag the [mouse] = look around, mouse wheel = camera distance · [V|view] or zooming all the way in = see through the character's eyes, again or zooming out = back to the view from behind · [Middle click] = capture the mouse and look around without holding a button, again or [Esc] releases it. When you play with the mouse, a small white dot in the middle of the screen shows what you aim at",
                leftStickWalkRight: "[Gamepad] left stick = walk, the camera turns along in curves, and pulled back the figure runs towards you; right stick = look around, and the camera follows by itself again only three seconds after you let go; [A] = jump and surface, [B] = interact and collect; when there are several things to do here, a choice opens, [X] = switch what the tool does (shovel, hammer), [Y] = crouch and dive; while building, climbing and aiming their meaning changes, the bottom right always shows what they do right now. [Press the left stick] = sit down, eat and torch, all on the same four buttons; [B] leads back. [LT] = run and swim faster for as long as you hold it, [RT] = use the tool; with bow, spear and fishing rod hold it to aim and let go to shoot, throw or cast, [LB/RB] = switch tool, press the right stick = switch view, [Select/View] = map open and shut. In every menu a bright frame goes from button to button with the left stick or the directional pad: [A] = choose, [B] = back, [LB/RB] = next page, [LT/RT] = next tab, right stick = scroll the text; on a slider left and right change the value. On the map both sticks move the island under the red dot in the middle: [A] = set the waypoint there, [X] = delete the waypoint, [LT/RT] = zoom",
                keysGamepadTouchTarget: "With keys, gamepad or touch, the target in front of you is selected automatically and subtly highlighted; the controls you used last decide whether the dot or the highlight applies",
                runCostsStaminaJump: "[Shift|sprint] run (costs stamina) · [␣|jump] jump; when walking you land on stones, stumps and logs, when running you leap over them. In front of a ledge, a wall or a large rock (up to just under three meters) you grab the edge as you jump and pull yourself up. In mud and mire, jumps stay as low as the ground makes you slow; in a bog your feet are stuck and jumping does not work at all",
                crouchSneakLieDown: "[C|crouch] crouch and sneak · [H|prone] lie down and crawl · press again or [␣|jump] = stand up. When you crouch, animals notice you much later, and later still in grass and on your belly — that is how you get close to deer, wild boars and iguanas",
                waterHoldDiveSurface: "In the water: hold [C|crouch] = dive · [␣|jump] = surface (watch your air!)",
                steepUnbrokenRockFace: "On a steep, unbroken rock face you grab hold by yourself when you press against it (or with [E|interact]): [W]/[S] climb, [A]/[D] sideways, [E|interact] let go. Vines, moss and cracks hold well; smooth rock is slow, costs more stamina and you slip easily — even more so when tired or in the rain. A low ledge is still a matter of jumping: jump in front of it and you pull yourself up by the edge",
                climbTrunkTopPalm: "[W S|climb] climb a trunk; at the top of a palm [E|interact] picks the coconuts, at the top of an apple tree all the apples still hanging there — [E|interact] never makes you slide down; you go down on purpose with [S] or the options [G|choice]",
                treeLeanLadderAgainst: "[E|interact] at a tree: lean a ladder against it or take it down again (3 wood, 4 branches, 2 ropes) — you climb twice as fast with it. This works on rock faces too: if it doesn't reach the edge, add the next one at its top end with [G|choice]. Up in the crown, [G|choice] ties a rope (4 grass tufts or 3 reeds): with it you can get up and down quickly at any time",
                appleTreeShakeTrunk: "[E|interact] at an apple tree: shake the trunk from the choice, and a few apples drop for you to pick up off the ground with [F|collect]. You can do this several times, with fewer falling each time — you never get them all from the ground, as the rest hang too tight. For those, climb up, which is in the choice of [E|interact], too, and pick all the remaining apples at the top with [E|interact]. Every apple tree bears 10 to 20 apples, and picked ones grow back over the next few days — on an apple tree you planted yourself, too",
                anotherFruitNutTree: "[F|collect] at another fruit or nut tree (pear, plum, cherry, orange, walnut, chestnut, hazelnut): pick the fruit — only the fruit disappears, the tree stays. You can eat every kind, store it and plant it in a pit",
                chooseHandAxeShovel: "[0–9] choose hand / axe / shovel / hammer / fishing rod / knife / saw / bow / spear / sickle; [Q|toolCycle] cycles through all tools and so also reaches the trowel, machete, band saw, hoe, scythe and net (or tap them in the inventory) — when you swim or dive, the tool is put away automatically and equipped again on land. [Left click], [E|interact] and [F|collect] only work in a sector in front of you, as far as the tool in your hand reaches — if there is no valid target in it, the tool swings at thin air, never at something behind you",
                actions: "Actions",
                gatherFellDigOpen: "The tool, interacting and collecting are separate: [Left click] uses the tool in your hand (fell, dig, smash rocks, mow, fish); [F|collect] only picks up what lies around — wood, stone, coconuts and berries on the ground, mushrooms, flowers and herbs, shells, starfish, crabs and fish at the shore, fallen apples, arrows and the spear taken back, finds and relics taken along, and emptying the fish trap. [E|interact] interacts with what is there: doors / climb / drink / cook / open a cabinet or chest (you can also store tools and weapons there and take them out again — while stored they are not on your belt) / sleep. When there are several things to do, at a tree for example, a choice opens; when there is nothing, [E|interact] uses the tool, too; at a hole, E opens the options menu (plant a fruit and cover it, dig for water or fill in the pit). Holding [Left click], [E|interact] or [F|collect] (the tool button or B on a phone, RT or B on a gamepad) repeats the work — sawing, chopping, hammering, gathering — as long as a suitable target is within reach and your stamina lasts; letting go, switching tools or a dialog ends the repeating",
                shoreFishingRodCast: "[Left click] on the shore with the fishing rod: hold to aim, let go to cast, and reel in with one click when a fish bites — you need earthworms as bait for this, which you dig up in a meadow with the shovel; a worm goes on the hook automatically, the fish nibble at it and the float wobbles, and when one bites it dances and you reel in with a left click; without bait no fish will bite; on the beach you pick up a shell, starfish or crab with [F|collect], and pick flowers and mushrooms; on calm shores with water lilies: catch frogs with the net (sneak up crouched), and fish in shallow water, too, without any bait, and in flower meadows catch butterflies with the net (easiest when they sit on a blossom; set them free again in the inventory); with a knife at a birch: cut birch bark; with [E|interact] at the campfire: grill fish, meat, crabs and frogs on a stick or fry them two at a time in the pan (pan: 1 iron bar + 1 branch at the forge), make birch glue; at the furnace: fire bricks (2 clay + 1 wood, 1 charcoal or 1 coal = 2 bricks, 3 with charcoal); at the charcoal kiln: make charcoal (3 wood = 2 charcoal); at the forge: smelt ore into bars and forge metal parts; at the smokehouse: smoke fish, meat and crabs; at the salt pan: boil salt; with an empty hand in shallow water: set a fish trap, at the trap you empty the catch with [F|collect]; at the campfire with 2 flour: bake bread",
                trunkGroundFelledBlown: "[Left click] at a trunk on the ground (felled, blown over or old deadwood): cut it up piece by piece with the saw (6) or axe (1) — each piece gives wood and the trunk gets visibly shorter; the saw gives more wood per piece",
                hammer3StonesStone: "[Left click] with the hammer (3) at stones, stone piles and large rocks: smash them and get stone; at a steep rock face: mine rock — stone and rare bonus materials (coal, quartz, ores, sulfur, very rarely gold). Cracks stay in the face; a worn-out spot gives hardly anything more and recovers over several days. Smashed rocks also yield such finds now and then",
                holdBow7Spear: "Hold [Left click] with the bow (7), spear (8) or fishing rod (4): the camera moves to the side over your shoulder, and white dots show the flight path, with a ring where arrow, spear or float will land; with the rod it is red where there is no deep water. Aim with the mouse, arrow keys, gamepad (right stick, RT draws) or a finger — up/down raises and lowers the shot —, and let go to shoot, throw or cast; the camera stays for two more seconds so that you see where the shot lands: the longer you hold, the faster and flatter it flies. [Esc] or the right mouse button lowers the weapon without a shot; you can't aim in the water, while climbing or lying down. Arrows stick in the ground and in trees and can be picked up again with [F|collect] (arrows are made from a branch, a stone and a grass tuft, key B). With the spear you stab at an animal that is very close instead of throwing; after a throw, pick it up again with [F|collect]. Deer, wild boars and iguanas stay on the ground as game: butcher them with [E|interact] (knife needed) to get raw meat — the campfire turns it into a roast, the smokehouse into smoked meat. A hit does more damage to unsuspecting animals, so sneak up crouched ([C|crouch]). You can hit fish in the water, too",
                sickle9CutReeds: "[Left click] with the sickle (9): cut reeds and grass quickly. Grass slows you down until you clear it with a sickle or machete. With the machete ([Q|toolCycle]) at a tree: cut off branches without felling it. With the trowel ([Q|toolCycle]): dig small and look for clay — a large hole and a well need the shovel (2)",
                veryLargeAncientGiant: "The very large, ancient giant trees are too thick for an axe, an ordinary saw or a machete — only the <b>band saw</b> (cycle with [Q|toolCycle], craft it from 3 wood, 2 branches and 2 iron ore) fells them, pass by pass with a visible notch. It also gets the most wood out of a giant trunk on the ground.",
                optionsMenuWhenMore: "[G|choice] switch what the tool does: the shovel between digging a hole, digging a trench and piling up earth (the dots on the belt show which one is on), the hammer opens the parts. Up on a tree or a ladder [G|choice] opens the options",
                collectAndEat: "[F|collect] collect (see above); eating happens in the inventory ([I|inventory]), or on a phone and gamepad with “Eat” among the more actions",
                drinkFillDrinkingVessel: "[R|drink] drink / fill drinking vessel",
                lightPutOutCrafted: "[T|torch] light / put out a crafted torch (uses up 1 torch, burns for five minutes; 1 birch glue + 1 wood = 2 torches, key B, Supplies)",
                sitDownStandUp: "[X|rest] sit down / stand up",
                matBedSleepEven: "[E|interact] at a mat or bed = sleep, even during the day; choose how long in the “How long would you like to sleep?” dialog (number key or click, Esc cancels)",
                menusMap: "Menus and map",
                openCloseInventoryTabs: "[I|inventory] open / close the inventory, with tabs: All, Food, Materials, Tools, Building materials, Other. Rare finds only appear once you have found them for the first time",
                buildCraftIconLeft: "[B|build] build & craft (or the icon on the left); number keys 1–7 build in the menu",
                chooseHoeTillsField: "[Q|toolCycle] choose the hoe: [Left click] tills a field, [E|interact] sows a grain; [Q|toolCycle] choose the scythe: harvest ripe grain and mow grass. You find grain in wild cereals and old clay jars",
                hammerChoosePartsPlaces: "[G|choice] with the hammer: choose parts; [Left click] places the part, [G|choice] or [R|drink] rotates it, [Esc] ends building; [Left click] on a finished part: upgrade it or tear it down",
                openCloseLogbookTasks: "[L|logbook] open / close the logbook: tasks with progress, discoveries and your own notes, which are saved with your game",
                enlargeCloseIslandMap: "[M|map] enlarge / close the island map; clicking on the large map sets a waypoint (clicking again moves it, the marker or “Delete waypoint” removes it) — at the top an arrow and the distance in meters show the way to the waypoint. Only in debug mode (settings), [F12] takes you straight to the red cross for testing, at ground level (in deep water you swim there); without a cross nothing happens. The top left then also shows the “Place” field, where two numbers such as 979 / −183 and the button beside it take you straight there; when you set a waypoint, its numbers are already in it. The mouse shows the coordinates of the spot below it, and all places and ruins that can be found are on the map, the undiscovered ones written in red with a label and coordinates",
                performanceDisplayOffThen: "[Shift + P] performance display on / off, [P] then measures what takes the most time",
                openCloseHelp: "[?] open / close this help",
                settingsTopRightGraphics: "[⚙] settings (at the bottom right on a phone): graphics quality, debug mode, key bindings, restart and quit game (saves and returns to the start menu)",
                closeOpenMenu: "[Esc] close the open menu; with none open it brings up the settings",
                touchControls: "Touch controls",
                bottomLeftWalkAround: "[Joystick] bottom left = walk around; pull your finger beyond its rim and you run and swim faster, and the rim shines",
                acrossScreenLookAround: "[Swipe] across the screen = look around",
                tapBottomChooseHand: "Tap the [tool belt] at the bottom = it opens; swipe left or right and tap hand / tool; in the water the tool is put away and equipped again on land",
                tapTwiceChooseParts: "With the hammer in your hand [X] = choose parts; then “Build”, “Rotate” and “Done” on the right",
                buildInventoryLogbookTasks: "[Leather buttons] on the left, on a phone beside the map: build, inventory, logbook (tasks, discoveries, notes)",
                rightActionAlsoCast: "[Large button on the right] = use the tool that is shown on it; holding it repeats the work, with bow, spear and fishing rod you aim for as long as you hold, and shoot, throw or cast when you let go. [Four buttons beside it], the same as on a gamepad: [A] = jump, [B] = interact and collect what lies around; when there are several things to do, the choice stands on the buttons, [X] = switch what the tool does (shovel, hammer), [Y] = crouch, once more = lie down; in the water [Y] dives and [A] surfaces. While building, climbing and aiming their meaning changes, it is always written there; what is not possible right now is pale. [Button with the dots] = sit down, eat and torch, all on the same four buttons; [B] leads back. At the top of a palm [B] picks coconuts, at an apple tree [B] shakes the trunk from below and picks all the remaining apples at the top, [Y] slides down the palm",
                tapViewLargeTapping: "Tap the [map] = view it large; tapping on the large map sets a waypoint, tapping the marker or “Delete waypoint” removes it, only in debug mode (settings) the button beside the “Place” field takes you straight there for testing, ✕ closes the map; the arrow and the distance in meters at the top show the way",
                topRightHelpGear: "[?] = this help; you also find it behind the round button with the question mark at the edge of every dialog, on a phone for example after a tap on the gear at the top right",
                goodKnow: "Good to know",
                testingStartAllTools: "For testing, you start with all tools on your belt (axe, shovel, hammer, fishing rod, knife, saw, bow, spear, sickle, trowel, machete, band saw, hoe and scythe), a full drinking vessel and 5 of each known item in your inventory — rare bonus materials, meat, bricks, charcoal, bars and metal parts you have to find or make first; until then they don't show up in the inventory at all. Fell trees for wood, then cut the trunk on the ground into pieces with a saw or axe.",
                watchHungerThirstStamina: "Watch your hunger, thirst and stamina: you can run as long as your stamina lasts, but when you are hungry or thirsty it runs out twice as fast. Drink at rivers, lakes, wells and water holes, rest, and sit down to recover.",
                birchesWhiteBarkGrow: "Birches with white bark grow in groves along damp forest edges: with a knife (1 wood, 1 stone) you cut birch bark. You find clay by digging in damp earth near the water; shape it into a clay pot and render birch glue in it at the campfire.",
                buildFurnace10Stone: "Build a furnace from 10 stone and 2 clay (hammer needed, key B, Supplies). In it, E fires bricks from 2 clay and 1 wood, 1 charcoal or 1 coal (makes 2, or 3 with charcoal) — the building material for stone foundations and walls among the parts. The furnace glows while firing and stays hot for a while.",
                charcoalKiln8Wood: "In the charcoal kiln (8 wood, 4 stone, 2 clay) wood slowly turns into charcoal — the kiln smokes as it does. At the forge (8 stone, 6 wood, 4 clay) you use charcoal or coal to smelt iron ore and copper ore into bars, and on the anvil you forge metal parts for doors, floors and stone stairs. Wood alone doesn't get hot enough for smelting.",
                buildSmokehouse6Stone: "Build a smokehouse from 6 stone, 6 wood and 3 clay (hammer needed, key B, Supplies). In its smoke chamber, E hangs 2 raw fish, 2 raw meat or 2 raw crabs at a time in the smoke over 1 wood or 1 charcoal — stay close until it is done. Smoked food is much more filling than raw and can be stored in the cabinet as a supply. While it smokes, smoke rises from the chimney and the fireplace glows.",
                weaveFishTrap4: "Weave a fish trap from 4 branches and 4 reeds (key B, Supplies) and set it in the shallow water of the sea, a river or a lake — from the inventory, or with an empty hand and E while looking at the water. It catches fish by itself, and in the sea crabs too, best of all where you see fish; a float and a pole mark the spot, on the map as well. Empty it with F; with E you repair the weave (2 reeds, 1 branch) or pack it up again. After being emptied a few times it is worn out and catches nothing until you repair it.",
                buildSaltPan6: "Build a salt pan from 6 stone, 4 clay and 2 wood (hammer needed, key B, Supplies) — close to the sea, because it boils seawater: with E you boil it down over 1 wood or 1 charcoal to get 2 salt; stay close until it is done. 1 salt cures 2 fish or 2 raw meat; salted food is much more filling than raw and keeps as a supply in the cabinet, but it makes you thirsty.",
                grind3GrainInto: "Grind 3 grain into flour (key B, Supplies); at the campfire, bake a loaf of bread from 2 flour — stay close until it is done. Bread is really filling and can be stored in the cabinet as a supply.",
                palmsOnlyGrowBeach: "Palms only grow on the beach, and coconuts lie right beneath them. Mushrooms only grow in dense forest — the red fly agaric is poisonous!",
                springSummerFallWinter: "Spring, summer, fall and winter last 15 game days each, and day 1 is in spring. The season is shown at the top next to the day. In late spring, summer and early fall the nights are warm and do you no harm; otherwise you need a campfire or a roof at night. Rain is fairly rare, fall is often foggy, and winter brings the most rain — snow falls only up on the mountain peak.",
                gameSavedAutomatically: "Your game is saved automatically.",
                multiplayerEnterNameStart: "<b>Multiplayer:</b> Enter your name in the start menu; it is saved on this device and shown above your head in multiplayer so the others can recognize you — in single player it isn't shown. Each player also gets their own clothing color, which looks the same to everyone. Under “Multiplayer” at the top right you host a game and get a room code (e.g. INSEL-7K3P) to give to your fellow players — they join with the code, up to 4 players. The connection runs directly between the browsers (WebRTC), without a server of its own. The host's world applies to everyone; as a guest, your own saved game is not overwritten. Everyone sees felled trees, gathered things and buildings. Chat works like in an MMO: <b>Enter</b> opens the text line above the tool belt, Enter again sends the message to everyone, Esc cancels — the last messages stay above it for a while and then fade out. On a phone, the “Chat” button above the belt opens the same line, and the multiplayer dialog keeps the longer history. If the host closes the game, the session ends for everyone.",
                closeSettings: "Close settings",
                graphics: "Graphics",
                automaticAdaptsQualityDevice: "“Automatic” adapts the quality to your device and the frame rate. A fixed level stays as you choose it; if it is too much for your device, only the resolution drops a little.",
                graphicsQuality: "Graphics quality",
                automatic: "Automatic",
                low: "Low",
                medium: "Medium",
                high: "High",
                graphicsTechnology: "Graphics technology",
                debugMode: "Debug mode",
                general: "General",
                softDistance: "Soft distance",
                softDistanceNote: "What lies some hundred metres away is drawn a little softer, as seen through haze. Distant trees and crags shimmer less; near things stay sharp. Off means everything equally sharp, and the distance may shimmer.",
                groundDetail: "Ground detail",
                groundDetailNote: "Fine grain, dry and damp patches and more relief in the light on meadows, soil and stone. Switch it on and off to compare; it costs practically no performance, as it runs in the existing shader.",
                mouseSpeed: "Mouse speed",
                mouseSpeedNote: "How far the mouse turns the view. Slow movements turn it more finely, fast ones farther.",
                rockDetail: "Rock detail",
                rockDetailNote: "Worn edges, more relief and moss on the upper edges of crags and stones, so straight cut lines read as weathered rock. The rock texture is already applied from three directions (triplanar), with no stretching at the edges. Switch it on and off to compare.",
                testingOnlyDebugMode: "For testing only: in debug mode the large map shows the “Place” field at the top left with the numbers of your waypoint and a button that takes you there, the mouse shows the coordinates of the spot below it, all places and ruins that can be found are on the map (the undiscovered ones written in red, with a label and coordinates), and [F12] jumps straight to the red cross. If a helper such as Claude or Flauschi is running on this computer in the folder of the game, it can then also look on and play along; a sign at the bottom left shows its name when it is there. Without debug mode none of this is visible and F12 remains your browser's key. In debug mode you also never die: damage still hurts, but health never reaches zero. And Enter opens the chat line in single player too, where /debug weather=sunny and /debug time=8:30 set weather and time (/debug day, /debug night and /debug help work as well).",
                off: "Off",
                on: "On",
                keyBindings: "Key bindings",
                tapKeyThenPress: "Tap a key and then press the new one. If it is already taken, the two actions swap keys. The arrow keys always work, and the numbers 0–9 always choose tools. Esc cancels.",
                resetKeysDefault: "Reset keys to default",
                game: "Game",
                restart: "↻ Restart",
                quitGame: "Quit game",
                quitGameSavesFirst: "“Quit game” saves first and takes you back to the start menu. Restart deletes the saved game and asks you beforehand.",
                made: "You made it",
                made2: "You <span class=\"accent\">made it!</span>",
                continue2: "Continue",
                restart2: "Restart",
                reallyRestart: "Really <span class=\"accent\">restart?</span>",
                currentSavedGameWill: "Your current saved game will be deleted and you start again on the first beach. Cancel leaves your game unchanged.",
                cancel: "Cancel",
                yesRestart: "Yes, restart",
                onePlayerStartsGame: "One player starts the game and shares the room code, the others use it to join — up to 4 players on the same island. The connection runs directly between your browsers, with no server of its own. The host decides the world, time and weather; the host's saved game is the shared one. As a guest, your own saved game stays untouched.",
                hostGame: "Host game",
                getRoomCodeFellow: "You get a room code for your fellow players.",
                roomCodeInsel7: "Room code, e.g. INSEL-7K3P",
                join: "Join",
                roomCode: "Your room code",
                copyCode: "Copy code",
                messageEveryone: "Message to everyone …",
                send: "Send",
                disconnect: "Disconnect",
                newVersionReload: "New version — <b>reload</b>"
            },
            sights: {
                names: {
                    lake: "the great lake",
                    peak: "the mountain summit",
                    circle: "the stone circle",
                    lighthouse: "the lighthouse on the north coast",
                    giantTree: "the giant tree",
                    sunTemple: "the Sun Temple",
                    secondWreck: "the second wreck in the northwest",
                    volcano: "the volcano with its crater",
                    cave: "a hidden cave",
                    cave1: "a forgotten grave",
                    cave2: "the cave lake",
                    mine: "the old mine",
                    cliffCave2: "the caves in the great cliff",
                    settlement: "the St. Barbara mining settlement",
                    firesite: "the Fire Temple at the volcano",
                    firetemple: "the Hall of Embers",
                    colliery: "the deep chamber of St. Barbara",
                    village: "the abandoned fishing village",
                    fortress: "the mountain fortress",
                    ship: "the wreck of the Morgenstern",
                    capsized: "the wreck of the Albatros",
                    flotsam: "the flotsam of the Albatros",
                    balloon: "the crashed balloon",
                    rock1: "Vine Rock",
                    rock2: "Parrot Rock",
                    rock3: "Sky Stone",
                    arch1: "the Rock Gate",
                    arch2: "the Wind Arch",
                    arch3: "the Stone Eye",
                    arch4: "the Eagle Arch",
                    arch5: "the Cloud Gate",
                    arch6: "the Moon Arch",
                    arch7: "the Dragon Gate",
                    arch8: "the Echo Arch",
                    arch9: "the Sky Gate",
                    arch10: "the Giant Arch"
                },
                titles: {
                    lake: "Great lake",
                    peak: "Mountain summit",
                    circle: "Stone circle",
                    lighthouse: "Lighthouse",
                    giantTree: "Giant tree",
                    sunTemple: "Sun Temple",
                    secondWreck: "Second wreck",
                    volcano: "Volcano",
                    cave: "Hidden cave",
                    cave1: "Forgotten grave",
                    cave2: "Cave lake",
                    mine: "Old mine",
                    cliffCave2: "Cliff caves",
                    settlement: "St. Barbara settlement",
                    firesite: "Fire Temple",
                    firetemple: "Hall of Embers",
                    colliery: "Deep chamber of St. Barbara",
                    village: "Abandoned fishing village",
                    fortress: "Mountain fortress",
                    ship: "Wreck of the Morgenstern",
                    capsized: "Wreck of the Albatros",
                    flotsam: "Flotsam of the Albatros",
                    balloon: "Crashed balloon",
                    rock1: "Vine Rock",
                    rock2: "Parrot Rock",
                    rock3: "Sky Stone",
                    arch1: "Rock Gate",
                    arch2: "Wind Arch",
                    arch3: "Stone Eye",
                    arch4: "Eagle Arch",
                    arch5: "Cloud Gate",
                    arch6: "Moon Arch",
                    arch7: "Dragon Gate",
                    arch8: "Echo Arch",
                    arch9: "Sky Gate",
                    arch10: "Giant Arch"
                },
                tips: {
                    lake: "The great lake. Fresh water to drink and fish to catch.",
                    rock: "A tall rock. From the top you look far across the island.",
                    circle: "A circle of standing stones. Nobody knows who built it.",
                    lighthouse: "An old lighthouse on the north coast. It once warned ships of the rocks.",
                    giantTree: "An ancient, enormous tree. Only the band saw gets through its trunk.",
                    temple: "Ruins of an old temple. There are still finds among the stones.",
                    wreck: "A stranded ship. There are useful things in and around the wreck.",
                    volcano: "The volcano and its crater. From up here you can see almost the whole island.",
                    cave: "A cave in the rock. Bring a torch, it is dark inside.",
                    grave: "A forgotten grave. The dead were given gifts to take along.",
                    caveLake: "A quiet lake deep inside the cave.",
                    mine: "An old mine with rails and carts. Ore still glitters deep inside.",
                    settlement: "Huts, forge and headframe of the St. Barbara mine. Nobody has lived here since 1897.",
                    fireTemple: "A stone face in the slope of the volcano. Its mouth leads into the mountain.",
                    embers: "Two lakes of lava deep below the volcano.",
                    crystals: "A cave full of crystals behind the collapsed tunnel.",
                    village: "An abandoned fishing village. You will find old things in the huts.",
                    fortress: "An old mountain fortress with a gate and walls. Finds are waiting inside.",
                    capsized: "The capsized ship lies far out at sea against a lonely rock.",
                    flotsam: "Debris, crates and the survivors' camp. The ship lies out on the rock.",
                    balloon: "A hot-air balloon hangs in an old oak. Its baggage lies below.",
                    arch: "An arch of rock, shaped by wind and weather."
                }
            },
            logbook: {
                vessel: "Made a drinking vessel",
                itemFound: "Discovered: {item}"
            },
            downhill: {
                fatal: {
                    rock: "You tumbled down the slope and hit a rock. Better walk down steep slopes slowly.",
                    log: "You tumbled down the slope and hit a tree trunk. Better walk down steep slopes slowly.",
                    building: "You tumbled down the slope and hit an obstacle. Better walk down steep slopes slowly.",
                    tree: "You tumbled down the slope and hit a tree. Better walk down steep slopes slowly."
                },
                crash: {
                    rock: "You hit a rock!",
                    log: "You hit a tree trunk!",
                    building: "You hit an obstacle!",
                    tree: "You hit a tree!"
                }
            }
        }
    };
})(typeof window !== "undefined" ? window : globalThis);
