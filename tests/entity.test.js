"use strict";
/* Things and what they can do (entity.js), and what a wrong entry of a modder says. */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

/** @param {string} file @returns {any} */
const asset = (file) => require(path.join(__dirname, "..", "assets", file));
const { fields: f, Ability, Entity, Entities, EntityWorld } = asset("js/entity.js");

const log = /** @type {string[]} */ ([]);
const Box = /** @type {any} */ (class Box extends Ability {
    static fields = { size: f.number(1, 20), lid: f.optional(f.flag(), true), at: f.optional(f.group({ side: f.oneOf(["left", "right"]) })) };
    /** @type {string[]} */
    inside = [];
    shaped() {
        log.push("shaped");
    }
    placed() {
        log.push("placed"); this.entity.on("broken", (/** @type {string} */ how) => log.push(how + ", " + this.inside.length + " falls out"));
    }
    removed() {
        log.push("removed");
    }
    actions() {
        return [{ title: "open" }];
    }
});
const Glow = /** @type {any} */ (class Glow extends Ability {});
class Crate extends Entity {
    static id = "crate";
    static model = "crate";
    static saveAs = "crates";
    static abilities = [new Box({ size: 12 }), new Glow()];
}
Entities.add(Crate);

const world = () => new EntityWorld({
    shape: (/** @type {any} */ e) => {
        e.group = {};
    }, show: () => log.push("shown"), hide: () => log.push("hidden")
});

test("a thing gets its own abilities, but the numbers are there once", () => {
    const w = world(), a = w.place("crate", { x: 1, z: 2, rot: 0.5 }), b = w.place("crate", { x: 4, z: 2, y: 3 });
    a.get(Box).inside.push("wood");
    assert.deepEqual([a.kind, a.get(Box).inside.length, b.get(Box).inside.length], ["crate", 1, 0]);
    assert.equal(a.get(Box).settings, b.get(Box).settings);
    assert.deepEqual(a.get(Box).settings, { size: 12, lid: true });
    assert.ok(Object.isFrozen(a.get(Box).settings));
    assert.equal(a.get(Box).entity, a);
    assert.ok(a.has(Glow) && !a.has(class Other extends Ability {}));
    assert.deepEqual([w.of("crate").length, w.with(Glow).length, w.all().length, a.actions().length], [2, 2, 2, 1]);
});

test("a thing is shaped, shown, placed and goes away again, once", () => {
    const w = world();
    log.length = 0;
    w.make("crate", { x: 0, z: 0 });
    assert.deepEqual([log.splice(0), w.all().length], [["shaped"], 0]);
    const e = w.place("crate", { x: 0, z: 0 });
    assert.deepEqual(log.splice(0), ["shaped", "shown", "placed"]);
    assert.ok(w.holds(e) && w.remove(e) && !w.remove(e) && !w.holds(e));
    assert.deepEqual(log.splice(0), ["removed", "hidden"]);
    w.place("crate", { x: 0, z: 0 }); w.place("crate", { x: 0, z: 0 });
    w.reset();
    assert.equal(w.all().length, 0);
    assert.throws(() => w.place("chair", { x: 0, z: 0 }), /no thing "chair"/);
});

test("abilities hear of each other through events of their thing", () => {
    const w = world(), a = w.place("crate", { x: 0, z: 0 }), b = w.place("crate", { x: 9, z: 0 });
    a.get(Box).inside.push("wood", "stone");
    log.length = 0;
    a.emit("broken", "axe"); b.emit("opened");
    assert.deepEqual(log, ["axe, 2 falls out"]);
});

test("things are saved as short lists, and damaged entries are not read", () => {
    const w = world();
    w.place("crate", { x: 1.23456, z: 2, rot: 1.23456 }); w.place("crate", { x: 3, z: 4, rot: 0, y: 5.678 });
    assert.deepEqual(w.save().crates, [[1.23, 2, 1.235], [3, 4, 0, 5.68]]);
    assert.deepEqual(EntityWorld.read(Crate, [3, 4, 0, 5.68]), { x: 3, z: 4, rot: 0, y: 5.68, saved: [] });
    assert.deepEqual(EntityWorld.read(Crate, [3, 4, "x"]), { x: 3, z: 4, rot: 0, y: undefined, saved: [] });
    assert.equal(EntityWorld.read(Crate, [3, 4, 99])?.rot, 20);
    for (const bad of [null, 5, [], [1], ["a", 2]]) {
        assert.equal(EntityWorld.read(Crate, bad), null);
    }
});

test("an ability with a state of its own is saved, loaded, merged and kept up to date", () => {
    const Heat = /** @type {any} */ (class Heat extends Ability {
        static fresh = 0;
        warm = 0;
        save() {
            return this.warm;
        }
        load(/** @type {any} */ saved) {
            this.warm = saved > 0 ? saved : 0;
        }
        merge(/** @type {any} */ saved) {
            this.warm = Math.max(this.warm, saved || 0);
        }
        update(/** @type {number} */ dt) {
            this.warm = Math.max(0, this.warm - dt);
        }
    });
    class Oven extends Entity {
        static id = "oven"; static model = "oven"; static saveAs = "ovens"; static abilities = [new Glow(), new Heat()];
    }
    Entities.add(Oven);
    const w = world(), a = w.place("oven", { x: 1, z: 2 }), b = w.place("oven", EntityWorld.read(Oven, [3, 4, 0, 9, 1.5]));
    a.merge([5]);
    w.update(2);
    assert.deepEqual(w.save().ovens, [[1, 2, 0, 3], [3, 4, 0, 7, 1.5]]);
    assert.deepEqual([b.y, Entities.savers(Oven).length], [1.5, 1]);
    class Half extends Entity {
        static id = "half"; static model = "half"; static abilities = [new /** @type {any} */ (class Forgets extends Ability {
            save() {
                return 1;
            }
        })()];
    }
    assert.throws(() => Entities.add(Half), /Ability Forgets needs both, save\(\) and static fresh/);
});

test("a wrong thing says what is wrong with it", () => {
    /** @param {any} about @param {RegExp} message */
    const refuses = (about, message) => {
        class Wrong extends Entity {
            static id = "wrong"; static model = "wrong";
        }
        Object.assign(Wrong, about);
        assert.throws(() => Entities.add(Wrong), message);
        assert.equal(Entities.get("wrong"), null);
    };
    refuses({ abilities: [new Box({ size: 40 })] }, /^Error: Thing "wrong": Box\.size has to be a number from 1 to 20, but is 40\.$/);
    refuses({ abilities: [new Box({})] }, /Box\.size has to be a number from 1 to 20, but is missing/);
    refuses({ abilities: [new Box({ sise: 4 })] }, /Box has no field "sise"\. There are: size, lid, at/);
    refuses({ abilities: [new Box({ size: 4, at: { side: "top" } })] }, /Box\.at\.side has to be one of left, right, but is "top"/);
    refuses({ abilities: [new Box({ size: NaN })] }, /Box\.size/);
    refuses({ abilities: [new Glow({ size: 4 })] }, /Glow has no field "size"\. There are none/);
    refuses({ abilities: [new Glow(), new Glow()] }, /has the ability Glow twice/);
    refuses({ abilities: [Glow] }, /has to be a list of abilities/);
    refuses({ abilitys: [] }, /has no field "abilitys"/);
    refuses({ id: "a thing" }, /id has to be a short name/);
    refuses({ id: "crate" }, /"crate" is there twice/);
    refuses({ model: "" }, /model has to be the name of a file/);
    refuses({ saveAs: "crates" }, /is saved as "crates", like "crate"/);
    refuses({ foot: { reach: 1 } }, /foot\.deeper has to be 0 to 3 metres/);
    assert.throws(() => Entities.add(/** @type {any} */ (class {})), /extends Entity/);
});

test("kinds of fields", () => {
    /** @param {any} field @param {any} good @param {any[]} bad */
    const takes = (field, good, bad) => {
        assert.deepEqual(field.take(good, "x"), good);
        for (const value of bad) {
            assert.throws(() => field.take(value, "x"), JSON.stringify(value));
        }
    };
    takes(f.items(), { wood: 3, stone: 0 }, [null, { wood: 1.5 }, { wood: -1 }, 4]);
    takes(f.size(3), [0.5, 2], [[1], [0, 1], [1, 4], 2]);
    takes(f.list({ side: f.oneOf(["left"]) }), [{ side: "left" }], [[], {}, [{ side: "top" }], [{}]]);
    takes(f.text(), "a", ["", 3, null]);
    takes(f.flag(), false, [0, "true", null]);
    takes(f.metres(0.5, 10), 0.5, [0.4, 11, "3", null]);
});
