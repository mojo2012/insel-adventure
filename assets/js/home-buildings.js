/**
 * Insel Adventure - what is built, seen from the player: which ground is under the feet,
 * the walls of a house, what is near for making things, and a table of all kinds.
 * The things themselves are in entities/.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(_THREE, game) {
        const {
            shoreDistance, bankedGroundH, wrecks, raisedFloorAt, stoneFloorAt,
            places, S
        } = game;
        const House = InselAdventure.Abilities.House;

        /** The house the player is in, or null. */
        function playerInHut() {
            return House.around(game.entities);
        }
        /** @param {number} x @param {number} z @param {number} y */
        function hutGroundAt(x, z, y) {
            return House.groundAt(game.entities, x, z, y);
        }
        /** @param {number} x @param {number} z */
        function collideHutWalls(x, z) {
            return House.pushOut(game.entities, x, z);
        }
        /* What the player's feet stand on: ground, pits and their heaps, house floors
           and the sand inside a stranded boat. */
        function standingHeight(x, z, y) {
            let h = bankedGroundH(x, z);
            const inside = y == null ? null : places.floorAt(x, z, y);
            /* A cave floor lies below the terrain, a deck above it. */
            if (inside !== null && (inside > h || places.caveAt(x, z, y))) {
                return inside;
            }
            const rockTop = y == null ? null : raisedFloorAt(x, z, y);
            if (rockTop !== null) {
                return Math.max(h, rockTop);
            }
            game.entities.with(InselAdventure.Abilities.Hollow).forEach(function (/** @type {any} */ e) {
                h += e.get(InselAdventure.Abilities.Hollow).heightAt(x - e.x, z - e.z);
            });
            wrecks.forEach(function (w) {
                h = Math.max(h, w.floorAt(x, z));
            });
            const stone = y == null ? null : stoneFloorAt(x, z, y);
            return Math.max(h, hutGroundAt(x, z, y), stone === null ? h : stone);
        }
        /** Close enough to the sea to fetch seawater for the salt pan. */
        function nearSea() {
            return shoreDistance(S.px, S.pz) < 32;
        }
        /** Where the player stands, for recipes that need a workplace. */
        function craftContext() {
            return Object.assign({ inv: S.inv, nearFire: !!game.crafting.nearCampfire(), nearSea: nearSea() }, InselAdventure.Abilities.Workshop.context(game.entities));
        }

        /* Everything that can be built, the classes of entities/. at: { x, z, rot, y },
           y only for furniture on a floor. model: made, but not standing there yet (also
           the preview of a site); build: puts it up; list: all that stand. */
        const /** @type {Record<string, any>} */ KINDS = {};
        InselAdventure.Entities.all().forEach(function (/** @type {any} */ Kind) {
            KINDS[Kind.id] = { model: function (at) {
                return game.entities.make(Kind.id, at);
            }, build: function (at) {
                return game.entities.place(Kind.id, at);
            }, list: function () {
                return game.entities.of(Kind.id);
            } };
        });
        return {
            KINDS, playerInHut, hutGroundAt, standingHeight, collideHutWalls,
            nearSea, craftContext
        };
    }

    InselAdventure.HomeBuildings = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.HomeBuildings;
    }
})(typeof window !== "undefined" ? window : globalThis);
