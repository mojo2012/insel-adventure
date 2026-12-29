"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { DrinkRules } = require("../assets/js/core.js");

/* A dry beach by default; each test flips only what it exercises. */
function ctx(values) {
    return Object.assign({
        fresh: false, salt: false, swimming: false, diving: false,
        resting: false, vesselOwned: true, vesselWater: 0, thirst: 50
    }, values);
}

test("approaching, wading, swimming and diving never offer the seawater hint", () => {
    // On the beach, then wading: only a neutral drink action may appear.
    assert.strictEqual(DrinkRules.contextAction(ctx()), null);
    assert.strictEqual(DrinkRules.contextAction(ctx({ salt: true })), "saltDrink");
    // Swimming and diving keep their own actions (dive / search seabed).
    assert.strictEqual(
        DrinkRules.contextAction(ctx({ salt: true, swimming: true })), null);
    assert.strictEqual(
        DrinkRules.contextAction(ctx({ salt: true, swimming: true, diving: true })),
        null);
    // Even with great thirst the proximity prompt stays neutral.
    assert.strictEqual(
        DrinkRules.contextAction(ctx({ salt: true, thirst: 5 })), "saltDrink");
});

test("the proximity prompt can never produce the hint, for any context", () => {
    for (const fresh of [false, true]) {
        for (const salt of [false, true]) {
            for (const swimming of [false, true]) {
                for (const diving of [false, true]) {
                    for (const vesselOwned of [false, true]) {
                        for (const vesselWater of [0, 1, 3]) {
                            for (const thirst of [0, 50, 100]) {
                                const action = DrinkRules.contextAction(ctx({
                                    fresh, salt, swimming, diving, vesselOwned, vesselWater, thirst
                                }));
                                assert.ok([null, "drink", "fill", "saltDrink"].includes(action),
                                    `unexpected context action ${action}`);
                            }
                        }
                    }
                }
            }
        }
    }
});

test("freshwater prompt at river, lake and well is unchanged", () => {
    assert.strictEqual(DrinkRules.contextAction(ctx({ fresh: true })), "drink");
    assert.strictEqual(
        DrinkRules.contextAction(ctx({ fresh: true, thirst: 100, vesselWater: 1 })),
        "fill");
    // Not thirsty and no vessel to fill: still the plain drink action.
    assert.strictEqual(
        DrinkRules.contextAction(ctx({
            fresh: true, thirst: 100, vesselOwned: false
        })), "drink");
    // River mouth: fresh water wins over the surrounding sea.
    assert.strictEqual(
        DrinkRules.contextAction(ctx({ fresh: true, salt: true })), "drink");
});

test("explicit vessel attempt at sea with an empty vessel gives the hint", () => {
    assert.strictEqual(DrinkRules.vesselOutcome(ctx({ salt: true })), "saltWater");
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ salt: true, swimming: true })), "saltWater");
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ salt: true, swimming: true, diving: true })),
        "saltWater");
});

test("vessel attempt elsewhere keeps the old behaviour", () => {
    // Stored fresh water is drunk even while standing in the sea.
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ salt: true, vesselWater: 2 })),
        "drinkVessel");
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ salt: true, vesselWater: 3 })),
        "drinkVessel");
    // Fill at fresh water, including at a river mouth.
    assert.strictEqual(DrinkRules.vesselOutcome(ctx({ fresh: true })), "fill");
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ fresh: true, salt: true })), "fill");
    // Full vessel at fresh water: drink from it instead.
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ fresh: true, vesselWater: 3 })),
        "drinkVessel");
    // Empty vessel on land: the plain empty-vessel message path.
    assert.strictEqual(DrinkRules.vesselOutcome(ctx()), "drinkVessel");
    // No vessel yet: the attempt stays a crafting attempt, even at sea.
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ salt: true, vesselOwned: false })),
        "craftVessel");
    // Resting: drink stored water or stand up, never the seawater hint.
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ salt: true, resting: true })), "standUp");
    assert.strictEqual(
        DrinkRules.vesselOutcome(ctx({ salt: true, resting: true, vesselWater: 1 })),
        "drinkVessel");
});

test("the hint outcome requires an explicit empty-vessel attempt in salt water", () => {
    for (const fresh of [false, true]) {
        for (const salt of [false, true]) {
            for (const swimming of [false, true]) {
                for (const diving of [false, true]) {
                    for (const resting of [false, true]) {
                        for (const vesselOwned of [false, true]) {
                            for (const vesselWater of [0, 1, 3]) {
                                const outcome = DrinkRules.vesselOutcome(ctx({
                                    fresh, salt, swimming, diving, resting, vesselOwned, vesselWater
                                }));
                                if (outcome === "saltWater") {
                                    assert.ok(salt && !fresh && !resting && vesselOwned && vesselWater === 0,
                                        `saltWater for ${JSON.stringify({ fresh, salt, swimming, diving, resting, vesselOwned, vesselWater })}`);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
});

test("walking into the sea and back shows no hint without an attempt", () => {
    const walk = [
        ctx(),                                            // beach
        ctx({ salt: true }),                              // wading in
        ctx({ salt: true, swimming: true }),              // swimming
        ctx({ salt: true, swimming: true, diving: true }),// diving
        ctx({ salt: true, swimming: true }),              // surfacing
        ctx({ salt: true }),                              // wading out
        ctx()                                             // beach again
    ];
    assert.deepStrictEqual(walk.map((c) => DrinkRules.contextAction(c)),
        [null, "saltDrink", null, null, null, "saltDrink", null]);
});
