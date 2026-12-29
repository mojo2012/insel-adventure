"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const AppleCrop = require("../assets/js/apple-trees.js");
require("../assets/js/core.js");
const Climbing = require("../assets/js/climbing.js");

test("every apple tree carries 10 to 20 apples", () => {
    assert.equal(AppleCrop.MIN, 10);
    assert.equal(AppleCrop.MAX, 20);
    assert.equal(AppleCrop.capacity(3), 10);
    assert.equal(AppleCrop.capacity(13), 13);
    assert.equal(AppleCrop.capacity(19), 19);
    assert.equal(AppleCrop.capacity(99), 20);
    assert.equal(AppleCrop.PLANTED, 16);
    assert.equal(AppleCrop.reserve(13), 5);
    assert.equal(AppleCrop.reserve(16), 6);
    assert.equal(AppleCrop.reserve(19), 7);
});

test("shaking drops a diminishing few and never all of them", () => {
    for (const count of [10, 13, 16, 19, 20]) {
        for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
            const crop = new AppleCrop();
            const now = 100;
            let shakes = 0, lastDrop = Infinity;
            while (crop.left(7, count, now) > AppleCrop.reserve(count)) {
                const fell = crop.shake(7, count, now, roll);
                assert.ok(fell.length >= 1 && fell.length <= 4,
                    "a few fall: " + fell.length);
                assert.ok(fell.length <= lastDrop, "never more than last time");
                lastDrop = fell.length;
                shakes++;
                assert.ok(crop.left(7, count, now) >= AppleCrop.reserve(count),
                    "the reserve stays hanging");
                assert.ok(shakes < 30, "shaking must run out");
            }
            assert.ok(shakes >= 2, "shaking can be repeated");
            assert.equal(crop.left(7, count, now), AppleCrop.reserve(count));
            assert.deepEqual(crop.shake(7, count, now, roll), [],
                "the rest hangs too firm for shaking");
            assert.equal(crop.left(7, count, now), AppleCrop.reserve(count),
                "never all of them from the ground");
        }
    }
});

test("the lowest apples fall first when an order is given", () => {
    const crop = new AppleCrop();
    const ordered = [3, 1, 9, 0, 2, 4, 5, 6, 7, 8, 10, 11, 12];
    const fell = crop.shake(4, 13, 0, 0.999, ordered);
    assert.deepEqual(fell, ordered.slice(0, fell.length));
    assert.equal(crop.present(4, 13, 0).length, 13 - fell.length);
});

test("E at the top of the crown harvests every remaining apple", () => {
    const rules = Climbing.ClimbRules;
    assert.equal(rules.treeAction("apple", false, 12), "climb");
    assert.equal(rules.treeAction("apple", true, 12), "harvest");
    assert.equal(rules.treeAction("apple", true, 0), "none");
    assert.equal(rules.treeAction("palm", true, 2), "harvest");
    assert.equal(rules.treeAction(true, true, 2), "harvest");
    assert.equal(rules.treeAction("oak", true, 2), "slide");

    const crop = new AppleCrop();
    crop.shake(9, 16, 50, 0.5);
    crop.shake(9, 16, 50, 0.5);
    const hanging = crop.left(9, 16, 50);
    assert.ok(hanging >= AppleCrop.reserve(16));
    const picked = crop.takeAll(9, 16, 50);
    assert.equal(picked.length, hanging, "all remaining, reserve included");
    assert.equal(crop.left(9, 16, 50), 0);
    assert.deepEqual(crop.takeAll(9, 16, 50), []);

    const full = new AppleCrop();
    assert.equal(full.takeAll(1, 19, 0).length, 19);
});

test("picked apples grow back one after another over days", () => {
    const crop = new AppleCrop();
    crop.takeAll(3, 13, 200);
    assert.equal(crop.left(3, 13, 200 + AppleCrop.REGROW_HOURS - 0.1), 0);
    assert.equal(crop.left(3, 13, 200 + AppleCrop.REGROW_HOURS), 1);
    assert.equal(crop.left(3, 13,
        200 + AppleCrop.REGROW_HOURS + AppleCrop.STAGGER_HOURS), 2);
    const fullAt = 200 + AppleCrop.REGROW_HOURS + 12 * AppleCrop.STAGGER_HOURS;
    assert.equal(crop.left(3, 13, fullAt), 13);
    assert.equal(crop.missing.size, 0, "nothing left to remember");
    assert.equal(crop.left(4, 13, 200), 13, "other trees are untouched");
});

test("the crop of every tree survives saving, broken entries do not", () => {
    const crop = new AppleCrop(), copy = new AppleCrop();
    crop.shake(11, 19, 300, 0.5);
    crop.takeAll("p12.3,-45.6", AppleCrop.PLANTED, 300);
    copy.restore(JSON.parse(JSON.stringify(crop.serialize())), 300);
    assert.equal(copy.left(11, 19, 300), crop.left(11, 19, 300));
    assert.deepEqual(copy.present(11, 19, 300), crop.present(11, 19, 300));
    assert.equal(copy.left("p12.3,-45.6", AppleCrop.PLANTED, 300), 0);

    copy.restore([
        null, ["x", 0, 400], [-1, 0, 400], [5, 20, 400], [5, -1, 400],
        [5, 1, "y"], [5, 2, 300], [5, 3, 1e9], [6, 1, 400, 1, 410], [7]
    ], 300);
    assert.equal(copy.left(5, 13, 300), 13, "broken pairs are dropped");
    assert.equal(copy.left(6, 13, 300), 12, "duplicates count once");
    copy.restore(undefined, 300);
    assert.equal(copy.missing.size, 0);
});

test("shaking, falling apples and crown harvest are wired into the game", () => {
    const app = require("./app-source.js").appSource;
    const html = require("./page-source.js").html;
    assert.ok(html.includes('<script src="assets/js/apple-trees.js"></script>'));
    // Wild trees keep their 13-19 apples and their original size; the
    // planted tree hangs the crop module's count.
    assert.ok(app.includes("var count = 13 + Math.floor(rng() * 7);"));
    assert.ok(app.includes("IA.AppleCrop.PLANTED"));
    // Among the fruit trees, the apple kind keeps its own crop count and
    // tree type, so shaking and crown harvest apply to it alone.
    assert.ok(app.includes('kind === "apple" ? count'));
    assert.ok(app.includes('registerTree(kind === "apple" ? "apple" : "fruit"'));
    assert.ok(require("node:fs").readFileSync(require("node:path").join(__dirname, "../assets/js/planted-models.js"), "utf8").includes("hangPlantedApples("));
    // Ground interact shakes, fallen apples bounce, roll and are picked up.
    assert.ok(app.includes("function shakeAppleTree("));
    assert.ok(app.includes("spawnFallenApple("));
    assert.ok(app.includes("function updateFallenApples("));
    assert.ok(app.includes("updateFallenApples(dt);"));
    assert.ok(app.includes('"Apfel aufheben"'));
    // The apple branch in interact() comes before the generic slide.
    const appleBranch = app.search(/climb\.tree\.type === "apple"\) \{\s*harvestTreeApples\(\)/);
    const slideToggle = app.indexOf("climb.slide = !climb.slide");
    assert.ok(appleBranch > 0 && slideToggle > appleBranch);
    assert.ok(/treeAction\(\s*"apple", climb\.surface\.atCrown/.test(app));
    assert.ok(app.includes("pickAllApples(c.tree)"));
    assert.ok(app.includes("function plantedClimbSpot("));
    // Per-tree crop and fallen apples persist in the save.
    assert.ok(app.includes("appleCrop: appleCrop.serialize()"));
    assert.ok(app.includes("fallenApples: serializeFallenApples()"));
    assert.ok(app.includes("appleCrop.restore("));
    assert.ok(app.includes("restoreFallenApples("));
    // Help explains the mechanic in standard German.
    assert.ok(html.includes("den Stamm schütteln"));
    assert.ok(html.includes("alle bekommst du vom Boden nie"));
    assert.ok(html.includes("Jeder Apfelbaum trägt 10 bis 20 Äpfel"));
    assert.ok(html.includes("gepflanzten Apfelbaum"));
});
