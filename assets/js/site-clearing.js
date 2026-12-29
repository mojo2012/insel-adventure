/**
 * Insel Adventure - clears the ground for places that came to the island late.
 *
 * Saved games know trees, stones and gatherables by the number they got when
 * they were planted. So everything is planted as if a late site (see
 * terrain-places.js) were not there, and only then taken away: numbers and
 * random draws of all the others stay as they were. Runs once, before the
 * instances are turned into meshes.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /**
     * game: { places, treeRegistry, treeGrid, nodes, boulders, crags,
     * batcher, parts, colliders: [grids], ground(x, z) }.
     * Returns how much was taken away and the grid points of the ground that
     * have a new height.
     */
    function clear(game) {
        const places = game.places, count = { trees: 0, nodes: 0, things: 0, crags: 0, boulders: 0 };
        function taken(x, z, margin) {
            return places.late(x, z, margin);
        }

        game.treeRegistry.forEach(function (tree) {
            if (tree.removed || !taken(tree.x, tree.z, 2 + (tree.collider ? tree.collider.r : 0.3))) {
                return;
            }
            tree.removed = true;
            game.batcher.drop(tree.entries.filter(Boolean));
            count.trees++;
        });
        Object.keys(game.treeGrid).forEach(function (key) {
            game.treeGrid[key] = game.treeGrid[key].filter(function (tree) {
                return !tree.removed;
            });
        });

        game.nodes.forEach(function (node) {
            if (!taken(node.x, node.z, 1) && !(node.tree && node.tree.removed)) {
                return;
            }
            node.gone = true; node.available = false;
            game.batcher.drop(node.refs.map(function (ref) {
                return ref.entry;
            }).filter(Boolean));
            count.nodes++;
        });

        game.crags.crags.forEach(function (crag) {
            if (crag.gone || !taken(crag.x, crag.z, crag.reach * 0.75)) {
                return;
            }
            crag.gone = true;
            if (crag.entry) {
                crag.entry.dropped = true;
            }
            /* What grows on its ledges would hang in the air. */
            game.batcher.drop(crag.grown || []);
            count.crags++;
        });

        game.boulders.forEach(function (b) {
            if (!taken(b.x, b.z, b.s)) {
                return;
            }
            /* The number stays, the stone is gone for good. */
            b.hitsLeft = b.maxHits = 0;
            if (b.group) {
                b.group.visible = false;
            }
            count.boulders++;
        });

        game.batcher.pending(game.parts).forEach(function (entry) {
            if (entry.dropped || !taken(entry.x, entry.z, Math.min(3, Math.max(entry.sx, entry.sz) * 0.6))) {
                return;
            }
            entry.dropped = true;
            count.things++;
        });

        game.colliders.forEach(function (grid) {
            grid.colliders.filter(function (c) {
                return taken(c.x, c.z, Math.min(3, c.r || 0));
            }).forEach(function (c) {
                grid.remove(c);
            });
        });
        /* What still stands around the sites moves with the ground. */
        const kept = game.batcher.pending(game.parts).filter(function (entry) {
            return !entry.dropped && places.nearLate(entry.x, entry.z);
        });
        const before = kept.map(function (entry) {
            return game.ground(entry.x, entry.z);
        });
        count.points = places.open();
        kept.forEach(function (entry, i) {
            const by = game.ground(entry.x, entry.z) - before[i];
            if (Math.abs(by) < 0.01) {
                return;
            }
            entry.y += by;
            if (entry.collider) {
                entry.collider.sunk = (entry.collider.sunk || 0) - by;
            }
            if (entry.hammerRock) {
                entry.hammerRock.y0 += by;
            }
        });
        return count;
    }

    InselAdventure.SiteClearing = { clear: clear };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.SiteClearing;
    }
})(typeof window !== "undefined" ? window : globalThis);
