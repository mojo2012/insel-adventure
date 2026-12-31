/**
 * Insel Adventure - textures and geometry of trunks, limbs, crowns, fruit and bushes.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            lerp, nature, models
        } = game;

        /* ================= Trees: textures and geometry =================
           Bark, leaves, needles and fronds are procedurally painted; the shapes are files (assets/models/nature). All parts are unit geometries and instanced; canopies sit exactly on trunk ends. */
        const treeTex = {
            bark: nature.bark.map,
            palmBark: nature.palmBark.map
        };

        /* Average normals at identical positions so seams have no visible edge. */
        function smoothNormals(geo) {
            geo.computeVertexNormals();
            const pos = geo.attributes.position, nor = geo.attributes.normal;
            const map = {};
            let i, key;
            for (i = 0; i < pos.count; i++) {
                key = Math.round(pos.getX(i) * 1e4) + "," + Math.round(pos.getY(i) * 1e4) + "," + Math.round(pos.getZ(i) * 1e4);
                (map[key] = map[key] || []).push(i);
            }
            Object.keys(map).forEach(function (k) {
                const list = map[k];
                if (list.length < 2) {
                    return;
                }
                let x = 0, y = 0, z = 0;
                list.forEach(function (j) {
                    x += nor.getX(j); y += nor.getY(j); z += nor.getZ(j);
                });
                const l = Math.hypot(x, y, z) || 1;
                list.forEach(function (j) {
                    nor.setXYZ(j, x / l, y / l, z / l);
                });
            });
            nor.needsUpdate = true;
            return geo;
        }
        /* Trunk shapes: radii at tip and base, root flare, sideways bend of the tip,
           ribs; properties of the trunk in its file. The numbers are for what is cut from a
           trunk or climbs it. Unit height, base at y = 0. */
        const TRUNK_SHAPES = {}, files = {
            trunk: "tree-trunk", pineTrunk: "pine-trunk", palmTrunk: "palm-trunk",
            branch: "tree-limb"
        };
        function shape(name) {
            return models.shape("nature/" + name);
        }
        /** Without the colours, which bark does not need. */
        function wood(name) {
            const geometry = shape(name); geometry.deleteAttribute("color"); return geometry;
        }
        /* Trunks of whole trees (whole-trees.js) have a line instead: where they are and how thick at every height. */
        const { WholeTree } = InselAdventure.WildAbilities, { along, X, Z, RADIUS } = InselAdventure.WholeTrees, NEAR_FOOT = 0.1, NEAR_TOP = 0.9;
        /** The whole trees of every kind that has them: { its name: see WholeTrees.read }. @type {Record<string, any>} */
        const whole = {};
        InselAdventure.Wilds.able(WholeTree).forEach(function (/** @type {any} */ one) {
            const about = one.ability.settings, leaf = InselAdventure.TreeSpecies.LEAFY.find(function (/** @type {any} */ form) {
                    return form.kind === one.kind;
                }).leaf[0], bark = new THREE.Color(about.bark[0]).toArray();
            const made = whole[one.kind] = InselAdventure.WholeTrees.read(THREE, models, about.file, nature, bark.map(function (/** @type {number} */ v, /** @type {number} */ i) {
                return v / leaf[i];
            }));
            made.trees.forEach(function (/** @type {any} */ tree, /** @type {number} */ i) {
                TRUNK_SHAPES[WholeTree.parts(one.kind, i).trunk] = { line: tree.line, climbs: about.climbs, ridge: 0, base: along(tree.line, NEAR_FOOT, RADIUS), top: along(tree.line, NEAR_TOP, RADIUS) };
            });
        });
        /** How a tree of this form is drawn as a whole: { trunk, limb, crown: its parts, about: the numbers of the ability }, or null. @param {any} form */
        function wholeOf(form) {
            const set = form && whole[form.kind];
            return set ? Object.assign({ about: InselAdventure.Wilds.settings(form.kind, WholeTree) }, WholeTree.parts(form.kind, form.number % set.trees.length)) : null;
        }
        const wooden = {};
        Object.keys(files).forEach(function (part) {
            wooden[part] = /Trunk|^trunk/.test(part) ? wood(files[part]) : shape(files[part]);
            TRUNK_SHAPES[part] = wooden[part].userData;
        });
        /* A trunk does not end where the crown sits on it: it runs out to a point
           inside, this much of its height further up. Without it a climber looks
           into an open tube, and a dead tree ends like a pipe. */
        const TIP = 0.14, CHEST = 1.1;   // CHEST: metres
        /* On a slope the ground falls away below the foot, so a trunk goes on
           underground, by this much of its height. */
        const FOOT = 0.35;
        /* Sideways offset of the trunk axis. Palms lean out low and then grow
           upright; other trunks curve toward the tip. */
        function trunkBend(shape, y) {
            if (y < 0) {
                return 0;
            }
            if (shape.line) {
                return along(shape.line, y, X);
            }
            /* The last bit is gnarled. */
            if (y > 1) {
                return shape.bend * y * y + shape.top * 1.1 * Math.sin((y - 1) / TIP * 4);
            }
            return shape.bend * (shape.palm ? y * (1.75 - 0.75 * y) : y * y);
        }
        /** The same to the other side; only trunks with a line have that. @param {any} shape @param {number} y */
        function trunkAside(shape, y) {
            return shape.line ? along(shape.line, y, Z) : 0;
        }
        /* Trunk/branch between two heights (fractions of the whole). A felled tree's
           stump and trunk are pieces of exactly the shape that stood there.
           rings: their number, or their heights (0..1) from the bottom up. */
        function trunkPiece(shape, y0, y1, radial, rings) {
            const segs = rings.length ? rings.length - 1 : rings;
            const g = new THREE.CylinderGeometry(1, 1, 1, radial, segs, true);
            g.translate(0, 0.5, 0);
            const p = g.attributes.position, uv = g.attributes.uv;
            for (let i = 0; i < p.count; i++) {
                const x = p.getX(i), at = p.getY(i), y = lerp(y0, y1, rings.length ? rings[Math.round(at * segs)] : at), z = p.getZ(i), ang = Math.atan2(z, x);
                let f = trunkRadius(shape, y) + (shape.line ? 0 : y > 1 ? trunkRadius(shape, y) : lerp(shape.base, shape.top, Math.max(0, y))) *
          (shape.ridge * Math.sin(ang * 5 + y * 3.1) + shape.ridge * 0.6 * Math.sin(ang * 9 - y * 5.3));
                /* Roots run out from the foot in uneven ridges. */
                if (shape.roots) {
                    const low = Math.pow(Math.max(0, 1 - Math.max(0, y) / 0.16), 2.4);
                    f += shape.base * shape.roots * low * (Math.pow(0.5 + 0.5 * Math.sin(ang * 4 + 1.3), 2) + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(ang * 3 - 0.8), 3) - 0.25);
                }
                p.setXYZ(i, x * f + trunkBend(shape, y), y, z * f + trunkAside(shape, y));
                uv.setY(i, y > 1 ? 2 - y : Math.abs(y));
            }
            return smoothNormals(g);
        }
        function trunkRadius(/** @type {any} */ shape, /** @type {number} */ y) {
            if (y < 0) {
                y = 0;
            }
            if (shape.line) {
                return along(shape.line, y, RADIUS);
            }
            if (y > 1) {
                return shape.top * Math.max(0.06, 1 - Math.pow((y - 1) / TIP, 0.8));
            }
            return lerp(shape.base, shape.top, y) *
        (1 + shape.flare * Math.pow(Math.max(0, 1 - y * (shape.palm ? 9 : 3)), 2.2));
        }
        /**
         * A trunk where it stands: middle and radius at a height y, a share of its own; high: metres.
         * @param {string} part @param {any} matrix
         */
        function placedTrunk(part, matrix) {
            const form = TRUNK_SHAPES[part], size = new THREE.Vector3().setFromMatrixScale(matrix), at = new THREE.Vector3();
            return {
                form: form, high: size.y,
                radius: function (/** @type {number} */ y) {
                    return trunkRadius(form, y) * size.x;
                },
                axis: function (/** @type {number} */ y) {
                    return at.set(trunkBend(form, y), y, trunkAside(form, y)).applyMatrix4(matrix);
                }
            };
        }
        /** Radius at the height of the chest of a tree drawn as a whole, for one that is so high. @param {any} own from wholeOf @param {number} high */
        function wholeRadius(own, high) {
            return trunkRadius(TRUNK_SHAPES[own.trunk], CHEST / high) * high;
        }
        /** Width scale of a limb leaving a trunk at a height (0..1): never thicker
            than the wood it grows from, or its open end would stick out of it. */
        function limbWidth(trunk, trunkWide, at, wanted) {
            const foot = TRUNK_SHAPES[trunk], arm = TRUNK_SHAPES.branch;
            return Math.min(wanted, 0.62 * lerp(foot.base, foot.top, at) * trunkWide / trunkRadius(arm, 0));
        }
        /** Lower end of a felled trunk, with what is underground. */
        function stumpPiece(shape, cut, radial, rings) {
            const from = FOOT / (FOOT + cut), at = [0];
            for (let i = 0; i <= rings; i++) {
                at.push(lerp(from, 1, i / rings));
            }
            return trunkPiece(shape, -FOOT, cut, radial, at);
        }
        /** Loose earth around the foot of a tree on a slope: a flat, uneven mound of
            radius 1 whose edge frays out (vertex alpha, see PitModel.soil). */
        function makeMoundGeo() {
            const rings = [0, 0.35, 0.6, 0.8, 0.92, 1.06], around = 20, pos = [], uv = [], col = [], index = [];
            rings.forEach(function (r, j) {
                for (let i = 0; i <= around; i++) {
                    const a = i / around * 6.28318, wide = r * (1 + 0.10 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5 + 4)), x = Math.cos(a) * wide, z = Math.sin(a) * wide;
                    const lump = 0.03 * Math.sin(x * 7 + 1) * Math.sin(z * 6 + 2), tone = 0.85 + 4 * lump;
                    pos.push(x, 0.15 * Math.pow(Math.max(0, 1 - r * r), 0.8) + lump * (1 - r) - (r > 1 ? 0.06 : 0), z);
                    uv.push(x * 1.6, z * 1.6);
                    col.push(0.30 * tone, 0.225 * tone, 0.145 * tone, r > 1 ? 0 : r > 0.9 ? 1 : 6);   // the soil picture itself is full of holes, only the edge may show them
                    if (j && i) {
                        const b = j * (around + 1) + i, c = b - around - 1; index.push(c - 1, c, b - 1, c, b, b - 1);
                    }
                }
            });
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
            g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
            g.setIndex(index);
            return smoothNormals(g);
        }
        /** Where the mound of a trunk of this width scale lies, or null on
            gentle ground. most: lies on any ground, but no wider than this. */
        function moundAt(ground, x, z, trunkWide, most) {
            const r = Math.min(Math.max(0.6, trunkWide * 0.95), most || Infinity), e = r * 0.7;
            const dx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), dz = (ground(x, z + e) - ground(x, z - e)) / (2 * e);
            let slope = Math.hypot(dx, dz);
            if (slope < 0.3 && !most) {
                return null;
            }
            if (slope < 0.001) {
                slope = 1;
            }   // level: straight up
            /* Earth creeps downhill. */
            const mx = x - dx / slope * r * 0.2, mz = z - dz / slope * r * 0.2;
            return { x: mx, y: ground(mx, mz), z: mz, r: r,
                q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dx, 1, -dz).normalize()) };
        }
        function simpler(/** @type {string} */ part) {
            return InselAdventure.FarShapes.of(THREE, wooden[part]);
        }
        const treeGeo = {
            // Trunks are about 20% slimmer than the previous build, with a much
            // smaller root flare so the base no longer looks bulky. Every tree
            // kind (streamed, detailed, palm, apple, planted, giant, falling)
            // shares these geometries, so all of them slim down together while
            // heights, crown size and crown anchoring stay unchanged.
            trunk: wooden.trunk,
            pineTrunk: wooden.pineTrunk,
            palmTrunk: wooden.palmTrunk,
            mound: makeMoundGeo(),
            roots: wood("tree-roots"),
            branch: wooden.branch,
            canopyWillow: nature.geo.canopyWillow,
            canopy: nature.geo.canopy,
            canopyBig: nature.geo.canopyBig,
            // Crowns for further away, see crown-levels.js.
            canopyMid: nature.geo.canopyMid,
            canopyFar: nature.geo.canopyFar,
            canopyBigMid: nature.geo.canopyBigMid,
            canopyBigFar: nature.geo.canopyBigFar,
            canopyWillowMid: nature.geo.canopyWillowMid,
            canopyWillowFar: nature.geo.canopyWillowFar,
            pineMid: nature.geo.pineMid,
            pineFar: nature.geo.pineFar,
            shrubMid: nature.geo.shrubMid,
            shrubFar: nature.geo.shrubFar,
            pine: nature.geo.pine,
            // What they look like further away, from their files.
            trunkFar: simpler("trunk"),
            pineTrunkFar: simpler("pineTrunk"),
            palmTrunkFar: simpler("palmTrunk"),
            branchFar: simpler("branch"),
            shrub: nature.geo.shrub,
            frondMid: nature.geo.frondMid,
            frondFar: nature.geo.frondFar,
            frond: nature.geo.frond,
            palmHeart: nature.geo.palmHeart,
            /* The fallen branch of the wood piles lies along x. */
            log: models.shape("nature/branch")
        };
        ["coconut", "berry"].concat(InselAdventure.FruitTrees.NAMES).forEach(function (kind) {
            treeGeo[kind] = models.shape("food/" + kind);
        });

        return {
            treeTex, TRUNK_SHAPES, whole, wholeOf, trunkBend, trunkAside, trunkPiece, trunkRadius, placedTrunk, wholeRadius, limbWidth, stumpPiece, moundAt, treeGeo
        };
    }

    InselAdventure.TreeShapes = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.TreeShapes;
    }
})(typeof window !== "undefined" ? window : globalThis);
