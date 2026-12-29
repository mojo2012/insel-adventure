"use strict";
/* One animal alone in an open world, for the tests of what animals do. */
const core = "core.js", IA = /** @type {any} */ (require("../assets/js/" + core));
const { Animals, AnimalAbilities } = IA;
const collision = "collision.js";
if (!IA.CollisionGrid) {
    require("../assets/js/" + collision);
}

/** @param {number} seed @returns {() => number} */
function random(seed) {
    let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * @param {string} kind @param {{ seed?: number, home?: { x: number, z: number }, drink?: any, player?: any, passable?: any, depth?: any, solids?: any, bodies?: any }} [o]
 * @returns {any} the animal; live(dt) lets it act and says whether it took fright just then
 */
function alive(kind, o = {}) {
    const home = o.home || { x: 0, z: 0 }, player = o.player || { x: 500, z: 0, speed: 0 };
    const game = { player, passable: o.passable || (() => true), depth: o.depth || (() => 20), ground: () => 0, solids: o.solids, bodies: o.bodies, drinkSpot: () => o.drink || { x: 10, z: 0, face: 0 } };
    const herd = { key: "test", home, anchor: home, random: random(3), game, list: [] };
    for (const ability of Animals.get(kind).abilities) {
        if (ability.founds) {
            ability.founds(herd);
        }
    }
    const animal = new (Animals.get(kind))({ game }, { x: home.x, z: home.z, herd });
    let alarm = false;
    animal.on("alarm", () => {
        alarm = true;
    });
    for (const ability of animal.abilities) {
        if (ability.born) {
            ability.born({ i: 0, n: 1, random: random(o.seed || 7) });
        }
    }
    animal.live = (/** @type {number} */ dt) => {
        alarm = false; for (const ability of animal.abilities) {
            if (ability.act) {
                ability.act(dt, 0);
            }
        } return alarm;
    };
    animal.player = player;
    return animal;
}
/** The kinds with this ability. @param {any} Skill @returns {string[]} */
const kindsWith = (Skill) => Animals.able(Skill).map((/** @type {any} */ one) => one.kind);

/** Herds without a picture. @param {any} [more] */
function island(more) {
    IA.AnimalModels = { create: () => ({ build() {}, make: () => {
        const v = (y = 0) => ({ x: 0, y, z: 0.1, set() {}, length: () => 0.3 });
        return { root: { visible: false, position: v(), rotation: v() }, body: { position: v() }, bones: Array.from({ length: 18 }, () => ({ position: v(), rotation: v() })), rest: Array.from({ length: 18 }, () => v(-0.3)),
            look() {}, mesh: { skeleton: { dispose() {} } } };
    } }) };
    const file = "wildlife.js";
    if (!IA.Wildlife) {
        require("../assets/js/" + file);
    }
    const THREE = { Group: class {
        add() {} remove() {}
    } };
    return IA.Wildlife.create(THREE, Object.assign({
        ground: () => 14, depth: () => 0, passable: () => true, homes: [], quality: "low", missing: () => 0,
        spot: () => ({ height: 14, slope: 0.12, shore: 180, forest: 0.5, water: false, river: 999, moisture: 0.1 })
    }, more));
}

module.exports = { alive, island, kindsWith, Animals, Abilities: AnimalAbilities, random };
