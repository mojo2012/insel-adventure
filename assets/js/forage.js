/**
 * Insel Adventure - pickable mushrooms and flowers.
 *
 * Deterministic cell streaming like the finds at the shore: every kind that is a Patch
 * (wild.js, classes in wilds/) grows where its ability says, mushrooms in dense forest,
 * flowers where the decorative ones of the meadow are. Each is one instance to be picked;
 * it disappears and grows again after a few game hours, persisted through
 * serializeCollected(). Decorative grass and the remaining meadow flowers stay scenery,
 * and butterflies keep their meadow habitats either way.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, opts) {
        var scene = opts.scene;
        var groundH = opts.groundH;
        var forestMaskAt = opts.forestMaskAt;
        var flowerHabitatAt = opts.flowerHabitatAt;
        var moisture = opts.moisture;
        var slopeAt = opts.slopeAt;
        var inLake = opts.inLake;
        var riverInfo = opts.riverInfo;
        var coastDist = opts.coastDist;
        var FINDS = InselAdventure.GameData.finds, Wilds = InselAdventure.Wilds, { Patch, Gives, between } = InselAdventure.WildAbilities;

        var root = new THREE.Group();
        scene.add(root);
        var nowHours = 0;
        var collected = {};      // find id -> regrow time (abs. game hours)
        var CELL = FINDS.square;
        var cellCache = {};
        var activeFinds = [];
        var findsDirty = true;
        var lastCellKey = "";

        var MOST = 90;           // of one model around the player
        var material = new THREE.MeshLambertMaterial({
            vertexColors: true, side: THREE.DoubleSide
        });
        var /** @type {Record<string, any>} */ meshes = {};
        /** All kinds of one place: { Place: the class of their ability, kinds }. @type {{ Place: any, kinds: { kind: string, ability: any }[] }[]} */
        var patches = [];
        Wilds.able(Patch).forEach(function (/** @type {any} */ one) {
            var Place = one.ability.constructor, patch = patches.find(function (p) {
                return p.Place === Place;
            });
            if (!patch) {
                patches.push(patch = { Place: Place, kinds: [] });
            }
            patch.kinds.push(one);
            Wilds.get(one.kind).models.forEach(function (/** @type {string} */ model) {
                if (meshes[model]) {
                    return;
                }
                var mesh = meshes[model] = new THREE.InstancedMesh(opts.models.shape(model), material, MOST);
                mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                mesh.receiveShadow = true;
                mesh.count = 0;
                root.add(mesh);
            });
        });

        /** What a kind that grows may ask about a place, each measured only when it is asked. @param {number} x @param {number} z */
        function spotAt(x, z) {
            return {
                get height() {
                    return groundH(x, z);
                }, get coast() {
                    return coastDist(x, z);
                }, get lake() {
                    return !!inLake(x, z);
                },
                get river() {
                    var ri = riverInfo(x, z); return ri && !ri.dry ? ri.dist : Infinity;
                },
                get forest() {
                    return forestMaskAt(x, z);
                }, get moisture() {
                    return moisture(x, z);
                }, get slope() {
                    return slopeAt(x, z);
                },
                get meadow() {
                    return flowerHabitatAt(x, z);
                }
            };
        }
        /** @param {any} one */
        function shareOf(one) {
            return one.ability.settings.share;
        }
        /** @param {number} cx @param {number} cz @returns {any[]} */
        function generateCell(cx, cz) {
            var key = cx + "," + cz;
            if (cellCache[key]) {
                return cellCache[key];
            }
            var /** @type {any[]} */ items = [];
            var seed = (cx * 2246822519) ^ (cz * 3266489917) ^ 0x2f6e;
            var lrnd = InselAdventure.SeededRandom.source(seed);
            var room = patches.map(function (patch) {
                return patch.Place.place.most;
            });
            for (var i = 0; i < 30 && room.some(Boolean); i++) {
                var x = cx * CELL + lrnd() * CELL, z = cz * CELL + lrnd() * CELL, spot = spotAt(x, z);
                for (var k = 0; k < patches.length; k++) {
                    var Place = patches[k].Place;
                    if (!room[k] || !Place.suits(spot, opts.H) || !(lrnd() < Place.place.chance)) {
                        continue;
                    }
                    var one = Wilds.pick(patches[k].kinds, shareOf, lrnd()), looks = Wilds.get(one.kind).models;
                    items.push({
                        id: Place.mark + cx + "," + cz + "," + i, kind: one.kind, place: Place.name,
                        model: looks.length > 1 ? looks[Math.floor(lrnd() * looks.length)] : looks[0],
                        x: x, z: z, y: groundH(x, z),
                        rot: lrnd() * Math.PI * 2,
                        size: between(one.ability.settings.size, lrnd())
                    });
                    room[k]--;
                    break;
                }
            }
            cellCache[key] = items;
            return items;
        }

        var _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
        var _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
        function refreshFinds(px, pz) {
            var cellX = Math.floor(px / CELL), cellZ = Math.floor(pz / CELL);
            var key = cellX + "," + cellZ;
            if (!findsDirty && key === lastCellKey) {
                return;
            }
            lastCellKey = key;
            findsDirty = false;
            activeFinds = [];
            for (var gx = cellX - 2; gx <= cellX + 2; gx++) {
                for (var gz = cellZ - 2; gz <= cellZ + 2; gz++) {
                    generateCell(gx, gz).forEach(function (item) {
                        if (!opts.builtOver || !opts.builtOver(item.x, item.z)) {
                            activeFinds.push(item);
                        }
                    });
                }
            }
            var /** @type {Record<string, number>} */ counts = {};
            activeFinds.forEach(function (item) {
                item.available = !(collected[item.id] > nowHours);
                if (!item.available) {
                    return;
                }
                var slot = counts[item.model] || 0;
                counts[item.model] = slot + 1;
                var mesh = meshes[item.model];
                if (slot >= MOST) {
                    return;
                }
                _e.set(0, item.rot, 0);
                _q.setFromEuler(_e);
                _v.set(item.x, item.y - 0.02, item.z);
                _s.setScalar(item.size);
                _m.compose(_v, _q, _s);
                mesh.setMatrixAt(slot, _m);
            });
            Object.keys(meshes).forEach(function (model) {
                meshes[model].count = Math.min(counts[model] || 0, MOST);
                meshes[model].instanceMatrix.needsUpdate = true;
                meshes[model].computeBoundingSphere();
            });
        }

        function update(_dt, _t, player) {
            var anyExpired = false;
            Object.keys(collected).forEach(function (id) {
                if (collected[id] <= nowHours) {
                    delete collected[id];
                    anyExpired = true;
                }
            });
            if (anyExpired) {
                findsDirty = true;
            }
            refreshFinds(player.x, player.z);
        }
        function nearestPickup(px, pz, rangeM) {
            var best = null, bestD = rangeM;
            activeFinds.forEach(function (item) {
                if (!item.available) {
                    return;
                }
                var d = Math.hypot(item.x - px, item.z - pz);
                if (d >= bestD) {
                    return;
                }
                var gives = Wilds.settings(item.kind, Gives);
                if (!gives) {
                    return;
                }
                bestD = d;
                best = {
                    type: gives.item, item: item,
                    x: item.x, y: item.y, z: item.z, dist: d
                };
            });
            return best;
        }
        function collect(pickup, absHours) {
            if (!pickup || !pickup.item) {
                return null;
            }
            collected[pickup.item.id] = absHours + Wilds.settings(pickup.item.kind, Gives).backHours;
            pickup.item.available = false;
            findsDirty = true;
            refreshFinds(pickup.x, pickup.z);
            return pickup.type;
        }
        function serializeCollected() {
            return Object.keys(collected)
                .filter(function (id) {
                    return collected[id] > nowHours;
                })
                .slice(0, 500)
                .map(function (id) {
                    return [id, Math.round(collected[id] * 10) / 10];
                });
        }
        function restoreCollected(list, absHours) {
            collected = {};
            nowHours = absHours || 0;
            if (Array.isArray(list)) {
                list.slice(0, 500).forEach(function (entry) {
                    if (Array.isArray(entry) && typeof entry[0] === "string" &&
              isFinite(entry[1]) && entry[1] > nowHours) {
                        collected[entry[0]] = Math.min(entry[1], nowHours + 72);
                    }
                });
            }
            findsDirty = true;
        }
        function reset() {
            collected = {};
            findsDirty = true;
        }
        /** How many can be picked around the player, by the ability that says where they grow. */
        function counts() {
            var /** @type {Record<string, number>} */ out = { collected: Object.keys(collected).length };
            patches.forEach(function (patch) {
                out[patch.Place.name] = 0;
            });
            activeFinds.forEach(function (item) {
                if (item.available) {
                    out[item.place]++;
                }
            });
            return out;
        }

        return {
            update: update,
            /** Something was built or torn down on the ground. */
            refresh: function () {
                findsDirty = true;
            },
            setNowHours: function (h) {
                nowHours = h;
            },
            nearestPickup: nearestPickup,
            collect: collect,
            serializeCollected: serializeCollected,
            restoreCollected: restoreCollected,
            reset: reset,
            counts: counts,
            finds: function () {
                return activeFinds;
            }
        };
    }

    InselAdventure.Forage = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
