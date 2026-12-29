/**
 * Insel Adventure - data: in which order items are shown and eaten.
 *
 * The items themselves are classes in assets/js/items/, with what they cost and what they are
 * good for. One that is missing in a list here comes last in it; food that is not in eatOrder
 * is eaten last.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const data = InselAdventure.GameData || (InselAdventure.GameData = {});

    /* The inventory. */
    data.itemOrder = [
        "coconut", "apple", "berry", "wood", "stone", "fish", "crab", "starfish", "shell", "porcini", "chanterelle", "parasol",
        "russula", "flyAgaric", "daisy", "poppy", "cornflower", "buttercup", "lavender", "clover", "birchBark", "clay", "clayPot",
        "birchGlue", "torch", "reed", "sleepMat", "branch", "grassTuft", "arrow", "meat", "coal", "quartz", "ironOre", "copperOre",
        "sulfur", "goldNugget", "brick", "charcoal", "ironBar", "copperBar", "metalParts", "grain", "smokedFish", "smokedMeat",
        "smokedCrab", "flour", "bread", "roast", "pear", "plum", "cherry", "orange", "walnut", "chestnut", "hazelnut", "fishTrap",
        "salt", "saltedFish", "saltedMeat", "frog", "worm", "butterfly", "pan", "grilledFish", "grilledCrab", "grilledFrog", "panFish",
        "panMeat", "panCrab", "panFrog", "islandPan", "rope", "ladder"
    ];

    /* What is made, in the building book. */
    data.recipeOrder = [
        "rope", "ladder", "clayPot", "birchGlue", "torch", "arrow", "brick", "charcoal", "ironBar", "copperBar", "metalParts",
        "smokedFish", "smokedMeat", "smokedCrab", "fishTrap", "salt", "saltedFish", "saltedMeat", "flour", "roast", "grilledFish",
        "grilledCrab", "grilledFrog", "pan", "panFish", "panMeat", "panCrab", "panFrog", "islandPan", "bread"
    ];

    /* What is eaten first when no food is chosen. */
    data.eatOrder = [
        "smokedMeat", "saltedMeat", "islandPan", "panMeat", "roast", "panFish", "grilledFish", "panCrab", "grilledCrab", "panFrog",
        "grilledFrog", "smokedFish", "saltedFish", "smokedCrab", "meat", "fish", "coconut", "crab", "porcini", "parasol", "chanterelle",
        "russula", "apple", "pear", "plum", "cherry", "orange", "walnut", "chestnut", "hazelnut", "berry", "bread", "frog"
    ];

    /* The drinking vessel is no item: there is one, and it knows how full it is. craftTime: seconds. */
    data.vessel = { cost: { coconut: 1 }, craftTime: 2.5 };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = data;
    }
})(typeof window !== "undefined" ? window : globalThis);
