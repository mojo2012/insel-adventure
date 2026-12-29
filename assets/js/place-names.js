/**
 * Insel Adventure - what stands on the island is named by its place in a saved game.
 *
 * While the game runs, a tree, stone or pile is known by its number, the order it was planted in. One tree
 * more or less on the island would shift all numbers after it, and a saved game would fell the wrong
 * trees. So write() puts names in their place just before a game is saved, and read() turns them
 * into the numbers of today's island. A name is where the thing stands, "-529.7,1200.4" in metres; a second one at
 * the very same spot gets "#2". What is no longer there is left out.
 *
 * Between players and in a snapshot there are only numbers: they are on the same island. No DOM and no Three.js in here.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /** @typedef {{ x: number, z: number }} Spot */
    /** @typedef {"trees" | "boulders" | "rocks" | "nodes" | "reeds"} ListName */

    /** Lists of a saved game whose entries start with such a number, and what it counts. */
    const /** @type {Record<string, ListName>} */ ENTRIES = { felled: "trees", palmNuts: "trees", appleCrop: "trees", boulders: "boulders", rocks: "rocks", nodes: "nodes", reeds: "reeds" };
    /** Keys of single trees, as felledKey() of felled-trees.js makes them: "r" and the number. Others, of the streamed forest and planted trees, are places already. */
    const TREE = /^r(\d+)$/, NAMED = /^r(-?\d.*)$/;
    /** Lists whose entries start with such a key, and tables that are sorted by it. */
    const KEYED = ["bark", "treeGear"], TABLES = ["pruneCuts"];
    /** What was taken away for good (world-edits.js). */
    const /** @type {ListName[]} */ CLEARED = ["trees", "boulders", "nodes"];

    /** Saved games from before this version have numbers of an island that was planted differently: they mean nothing now. */
    const NAMED_SINCE = 12;

    /** @param {number} x @param {number} z in tenths of a metre */
    function nameAt(x, z) {
        return x / 10 + "," + z / 10;
    }

    class PlaceNames {
        /** @param {Record<ListName, Spot[]>} lists everything in the order it was planted @param {{ id: string }[]} sights */
        constructor(lists, sights) {
            this.lists = lists; this.sights = sights;
            /** @type {Partial<Record<ListName, { names: string[], numbers: Map<string, number> }>>} */
            this.tables = {};
        }
        /** Made when it is needed first, and anew when more was planted. @param {ListName} list */
        table(list) {
            const things = this.lists[list], known = this.tables[list];
            if (known && known.names.length === things.length) {
                return known;
            }
            const /** @type {Map<string, number>} */ numbers = new Map();
            const names = things.map(function (thing, number) {
                const spot = nameAt(Math.round(thing.x * 10), Math.round(thing.z * 10));
                let name = spot;
                for (let i = 2; numbers.has(name); i++) {
                    name = spot + "#" + i;
                }
                numbers.set(name, number);
                return name;
            });
            return (this.tables[list] = { names: names, numbers: numbers });
        }
        /** @param {ListName} list @param {any} number @returns {string | undefined} */
        name(list, number) {
            return this.table(list).names[number];
        }
        /** The number of today, or undefined when nothing stands there. A tenth of a metre beside it is the same place. @param {ListName} list @param {any} name @returns {number | undefined} */
        number(list, name) {
            const { numbers } = this.table(list), exact = numbers.get(name);
            if (exact !== undefined || typeof name !== "string") {
                return exact;
            }
            const spot = name.split(","), x = Math.round(parseFloat(spot[0] || "") * 10), z = Math.round(parseFloat(spot[1] || "") * 10);
            for (let i = 0; i < 9; i++) {
                const near = numbers.get(nameAt(x + i % 3 - 1, z + Math.floor(i / 3) - 1));
                if (near !== undefined) {
                    return near;
                }
            }
            return undefined;
        }

        /** The data of a running game as it is saved. @param {any} data @returns {any} */
        write(data) {
            const found = data.landmarks;
            return Object.assign(this.turned(data, (list, number) => typeof number === "number" ? this.name(list, number) : number, TREE), {
                byPlace: true,
                landmarks: this.sights.filter(function (_sight, i) {
                    return found && found[i];
                }).map(function (sight) {
                    return sight.id;
                })
            });
        }
        /** A saved game with the numbers of this island. Snapshots, and games from before there were names, have them already. @param {any} data @returns {any} */
        read(data) {
            if (!data.byPlace) {
                return data.v < NAMED_SINCE ? this.turned(data, () => undefined, TREE) : data;
            }
            const found = Array.isArray(data.landmarks) ? data.landmarks : [];
            const out = Object.assign(this.turned(data, (list, name) => /^p/.test(name) ? name : this.number(list, name), NAMED), {
                landmarks: this.sights.map(function (sight) {
                    return found.includes(sight.id) ? 1 : 0;
                })
            });
            delete out.byPlace;
            return out;
        }
        /**
         * A copy with every number or name turned into the other; what turns into undefined is left out.
         * @param {any} data @param {(list: ListName, id: any) => string | number | undefined} turn @param {RegExp} tree how the key of a single tree looks
         */
        turned(data, turn, tree) {
            const out = Object.assign({}, data);
            /** @param {any} key @returns {any} */
            function key(key) {
                const one = typeof key === "string" && tree.exec(key);
                if (!one) {
                    return key;
                }
                const id = turn("trees", tree === TREE ? Number(one[1]) : one[1]);
                return id === undefined ? undefined : "r" + id;
            }
            /** @param {any} list @param {(id: any) => any} of */
            function entries(list, of) {
                return !Array.isArray(list) ? list : list.filter(Array.isArray).map(function (/** @type {any[]} */ entry) {
                    return [of(entry[0])].concat(entry.slice(1));
                }).filter(function (/** @type {any[]} */ entry) {
                    return entry[0] !== undefined;
                });
            }
            Object.entries(ENTRIES).forEach(function ([name, list]) {
                out[name] = entries(data[name], (id) => turn(list, id));
            });
            KEYED.forEach(function (name) {
                out[name] = entries(data[name], key);
            });
            TABLES.forEach(function (name) {
                if (data[name] && typeof data[name] === "object") {
                    out[name] = Object.fromEntries(entries(Object.entries(data[name]), key));
                }
            });
            if (data.cleared && typeof data.cleared === "object") {
                out.cleared = Object.assign({}, data.cleared);
                CLEARED.forEach(function (list) {
                    if (Array.isArray(data.cleared[list])) {
                        out.cleared[list] = data.cleared[list].map((/** @type {any} */ id) => turn(list, id)).filter(function (/** @type {any} */ id) {
                            return id !== undefined;
                        });
                    }
                });
            }
            return out;
        }
    }

    InselAdventure.PlaceNames = PlaceNames;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = PlaceNames;
    }
})(typeof window !== "undefined" ? window : globalThis);
