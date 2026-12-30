/**
 * Insel Adventure - what lies about to be gathered.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(game) {
        const {
            groundH, groundBaseY, qEuler, addInstance, writeEntry, LEAF_COLS, ROCK_COLS, pick, treeRegistry, fruitTrees, partOf
        } = game;
        /** @type {import("./planter.js")} */ const planter = game.planter;

        /* ================= Resource nodes ================= */
        const ITEMS = InselAdventure.Catalogs.items;
        const Wilds = InselAdventure.Wilds, { Pile, OnBeach, treeCan } = InselAdventure.WildAbilities;
        const nodes = [], nodeCells = {};
        /* What a pile needs to lay itself out; entries go to the node that is being made. */
        let /** @type {any[]} */ laid = [];
        const laying = {
            random: function () {
                return game.rng();
            }, height: groundH, base: groundBaseY,
            leaf: function () {
                return pick(LEAF_COLS);
            }, rock: function () {
                return pick(ROCK_COLS);
            },
            add: function (model, at, turned, size, colour, gone) {
                const ref = { stays: gone === false, entry: null };
                laid.push(ref);
                return addInstance(partOf(model), at[0], at[1], at[2], qEuler(turned[0], turned[1], turned[2]), size[0], size[1], size[2], colour, ref);
            }
        };
        planter.teach("pile", function ({ x, z }, type) {
            const pile = Wilds.ability(type, Pile);
            laid = [];
            pile.lay(laying, x, z, Wilds.get(type).models);
            const cell = Math.floor(x / 4) + "," + Math.floor(z / 4);
            (nodeCells[cell] = nodeCells[cell] || []).push(x, z);
            nodes.push({ type: type, x: x, z: z, refs: laid, hand: pile.settings.hand, marker: pile.settings.marker, available: true, timer: 0 });
        }, ["x", "z", "seed"]);
        /** Is this spot covered by a pile of things to gather? */
        function nodeCovers(x, z) {
            for (let gx = Math.floor((x - 0.8) / 4); gx <= Math.floor((x + 0.8) / 4); gx++) {
                for (let gz = Math.floor((z - 0.8) / 4); gz <= Math.floor((z + 0.8) / 4); gz++) {
                    const cell = nodeCells[gx + "," + gz];
                    for (let i = 0; cell && i < cell.length; i += 2) {
                        if (Math.hypot(cell[i] - x, cell[i + 1] - z) < 0.75) {
                            return true;
                        }
                    }
                }
            }
            return false;
        }
        function setNodeScale(node, factor) {
            node.refs.forEach(function (ref) {
                if (ref.entry && ref.entry.mesh) {
                    writeEntry(ref.entry, factor);
                }
            });
        }
        /** Gathered: only what stays there is still seen, for so many seconds. */
        function emptyNode(node, seconds) {
            node.available = false;
            node.timer = seconds;
            node.refs.forEach(function (ref) {
                if (!ref.stays && ref.entry && ref.entry.mesh) {
                    writeEntry(ref.entry, 0.0001);
                }
            });
        }
        const palmTrees = treeRegistry.filter(function (t) {
            return treeCan(t, OnBeach) && !t.removed;
        });
        planter.sow();
        /* Every fruit tree is a node: picking removes only the fruit. An apple
           tree is shaken instead, and which apples still hang on it lives in
           the AppleCrop state, not in the node timer. */
        fruitTrees.forEach(function (t) {
            nodes.push({
                type: t.tree.fruit, x: t.x, z: t.z, tree: t.tree,
                refs: t.entries.map(function (e) {
                    return { stays: false, entry: e };
                }),
                hand: 1.75, marker: 0.72, available: true, timer: 0
            });
        });

        return {
            ITEMS, nodes, nodeCells, nodeCovers, setNodeScale, emptyNode, palmTrees
        };
    }

    InselAdventure.ResourceNodes = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.ResourceNodes;
    }
})(typeof window !== "undefined" ? window : globalThis);
