"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { CabinetStorage, Catalogs, Entities, EntityWorld, Abilities } = /** @type {any} */ (require("../assets/js/core.js"));
const MP = require("../assets/js/multiplayer.js");
const app = require("./app-source.js").appSource;

test("the chest is cheaper than the cabinet and needs no hammer", () => {
    const { chest, cabinet } = Catalogs.buildings;
    assert.ok(chest.cost.wood < cabinet.cost.wood);
    assert.ok(!chest.tools && cabinet.tools.includes("hammer"));
    assert.ok(Catalogs.buildOrder.includes("chest"));
});

test("a chest holds 12 stacks, a cabinet still 24, nothing gets lost", () => {
    const inv = { wood: 1000 };
    const chest = new CabinetStorage(null, CabinetStorage.CHEST_SLOTS);
    assert.equal(chest.deposit(inv, "wood", 1000), 240);
    assert.equal(inv.wood, 760);
    assert.equal(chest.freeSlots(), 0);
    assert.equal(chest.deposit(inv, "stone", 1), 0);
    assert.equal(chest.withdraw(inv, "wood", 40), 40);
    assert.equal(chest.contents.wood + inv.wood, 1000);
    assert.equal(new CabinetStorage().deposit({ wood: 1000 }, "wood", 1000), 480);
});

test("a full chest and a full cabinet survive saving", () => {
    const chest = new CabinetStorage({ wood: 240 }, CabinetStorage.CHEST_SLOTS);
    assert.deepEqual(new CabinetStorage(chest.serialize(), CabinetStorage.CHEST_SLOTS).contents, chest.contents);
    assert.equal(new CabinetStorage({ wood: 9999 }, CabinetStorage.CHEST_SLOTS).contents.wood, 240);
    assert.equal(new CabinetStorage({ wood: 480 }).contents.wood, 480);
    assert.ok(MP.WORLD_KEYS.includes("chests"));
    assert.match(app, /\bchest: '<svg/);
});

const { Container, Dismantle, Opens } = Abilities;
/** A world without pictures; colliders and boxes as lists. */
function furnished() {
    const lists = /** @type {{ round: any[], boxes: any[], saved: any[] }} */ ({ round: [], boxes: [], saved: [] });
    const drop = (/** @type {any[]} */ list, /** @type {any} */ one) => list.splice(list.indexOf(one), 1);
    const world = new EntityWorld({
        S: { inv: { wood: 0 } }, ICONS: {}, sfx: { build() {} }, refreshHUD() {}, saveGame: () => lists.saved.push(1),
        collisionGrid: { add: (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => {
            const c = { x, z, r }; lists.round.push(c); return c;
        }, remove: (/** @type {any} */ c) => drop(lists.round, c) },
        boxes: { add: (/** @type {any} */ box) => {
            lists.boxes.push(box); return box;
        }, remove: (/** @type {any} */ box) => drop(lists.boxes, box) },
        shape(/** @type {any} */ e) {
            const parts = /** @type {any} */ ({});
            const scale = { x: 1, y: 1, z: 1, set(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) {
                Object.assign(scale, { x, y, z });
            } };
            e.group = { scale }; e.body = { radius: 1, hx: 1, hz: 0.5, height: 2 };
            e.part = (/** @type {string} */ name) => parts[name] = parts[name] || { rotation: { x: 0, y: 0, z: 0 } };
        },
        show() {}, hide() {}
    });
    return { world, lists };
}

test("chest and cabinet are saved as before, contents after the turn and the floor last", () => {
    const { world } = furnished(), Chest = Entities.get("chest");
    world.place("chest", EntityWorld.read(Chest, [1, 2, 0.5, { stone: 3 }]));
    world.place("cabinet", EntityWorld.read(Entities.get("cabinet"), [5, 2, 0, { bow: 1, wood: 50 }, 3.2]));
    const { chests, cabinets } = world.save();
    assert.deepEqual([chests[0].slice(0, 3), chests[0].length, chests[0][3].stone], [[1, 2, 0.5], 4, 3]);
    assert.deepEqual([cabinets[0][3].bow, cabinets[0][4]], [1, 3.2]);
    assert.equal(cabinets[0][3].wood, 50);
    /* Damaged or missing contents are an empty chest. */
    for (const contents of [undefined, null, 5, "x"]) {
        assert.equal(world.place("chest", EntityWorld.read(Chest, [1, 2, 0, contents])).get(Container).storage.usedSlots(), 0);
    }
});

test("in multiplayer the received contents replace the own ones, tools included", () => {
    const { world } = furnished(), a = world.place("chest", { x: 0, z: 0, saved: [{ bow: 1 }] }), b = world.place("chest", { x: 9, z: 0, saved: [{ wood: 4 }] });
    a.merge([{ wood: 2 }]); b.merge([null]); b.merge([]);
    assert.deepEqual([a, b].map((e) => [e.get(Container).storage.contents.bow, e.get(Container).storage.contents.wood]), [[0, 2], [0, 4]]);
});

test("one bumps into a circle in the open and into a box on a floor, where the cabinet is lower", () => {
    const { world, lists } = furnished();
    const open = world.place("cabinet", { x: 0, z: 0 }), inside = world.place("cabinet", { x: 5, z: 0, y: 3 });
    assert.deepEqual(lists.round, [{ x: 0, z: 0, r: 1 }]);
    assert.deepEqual([lists.boxes.length, lists.boxes[0].hx, lists.boxes[0].y0, lists.boxes[0].y1], [1, 0.85, 3, 4.4]);
    world.remove(open); world.remove(inside);
    assert.deepEqual([lists.round, lists.boxes], [[], []]);
});

test("the lid opens with the chest and shuts again", () => {
    const { world } = furnished(), chest = world.place("chest", { x: 0, z: 0 }), lid = chest.part("lid").rotation;
    const seconds = (/** @type {number} */ n) => {
        for (let i = 0; i < n * 30; i++) {
            world.update(1 / 30);
        }
    };
    seconds(1);
    assert.equal(lid.x, 0);
    chest.emit("opened"); seconds(2);
    assert.ok(Math.abs(lid.x - chest.get(Opens).settings.parts[0].angle) < 0.02);
    chest.emit("closed"); seconds(2);
    assert.ok(Math.abs(lid.x) < 0.02);
});

test("only an empty chest is dismantled, and only from the floor it stands on", () => {
    const { world, lists } = furnished(), chest = world.place("chest", { x: 0, z: 0, y: 3, saved: [{ wood: 1 }] });
    assert.deepEqual(chest.actions(), []);
    const [full] = chest.actions("floor");
    assert.deepEqual([full.enabled, full.desc], [false, Catalogs.buildings.chest.emptyFirst]);
    full.run();
    assert.ok(world.holds(chest));
    chest.get(Container).load();
    const [empty] = chest.actions("floor");
    assert.ok(empty.enabled);
    empty.run(); empty.run();
    assert.deepEqual([world.holds(chest), world.game.S.inv.wood, lists.saved.length], [false, 3, 1]);
    assert.ok(Entities.settings("bed", Dismantle) && !Entities.settings("mat", Dismantle));
});
