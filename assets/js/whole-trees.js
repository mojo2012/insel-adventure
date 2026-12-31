/**
 * Insel Adventure - trees that a file holds as a whole, with their own pictures.
 *
 * Most trees are put together from one trunk, limbs and balls of leaves. A kind with the
 * ability WholeTree has a file with a few whole trees, one unit high, standing on y = 0. Of
 * tree number n there are the objects trunk-n, foot-n (its lowest part, with a picture of its
 * own), limbs-n and leaves-n, and for further away trunk-n-less, limbs-n-less and
 * leaves-n-less. Far away the leaves and limbs are a photograph (crown-levels.js). All parts
 * of a tree stand in the same place with the same size, but stay apart: only the trunk is
 * felled and climbed. See assets/models/README.md.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const LINE = 4, X = 1, Z = 2, RADIUS = 3;   // numbers of a point in the property "line" of a trunk: height, x, z, radius
    const DIGITS = 4;   // of a height in a shader
    const LYING = 0.68;   // how high up the lying plane of the photograph is
    const LIGHT = 0.72;   // of the photograph, measured against the leaves, which shade each other
    const LIMBS = 0.6;   // of the limbs on it, that are in the shade of the leaves
    const SHARP = 8;   // anisotropy of the pictures
    const RELIEF = 1.4;   // of the bark, taken from how bright it is
    const REPEATS = 22;   // of the bark up a felled trunk

    /**
     * What a point of the line of a trunk says at a height (0-1); which: 1 x, 2 z, 3 radius.
     * @param {number[]} line @param {number} y @param {number} which @returns {number}
     */
    function along(line, y, which) {
        const at = function (/** @type {number} */ i) {
            return line[i] ?? 0;
        };
        let i = 0;
        while (i + LINE * 2 < line.length && at(i + LINE) < y) {
            i += LINE;
        }
        const low = at(i), high = at(i + LINE), share = Math.min(1, Math.max(0, (y - low) / (high - low || 1)));
        return at(i + which) + (at(i + LINE + which) - at(i + which)) * share;
    }

    /** Two shapes as one; aFoot is 1 where the second is. @param {any} THREE @param {any} trunk @param {any} foot */
    function footed(THREE, trunk, foot) {
        const made = InselAdventure.MeshTools.mergeParts(THREE, [{ geo: trunk }, { geo: foot }]), first = trunk.attributes.position.count;
        made.deleteAttribute("color");
        made.setAttribute("aFoot", new THREE.Float32BufferAttribute(Float32Array.from({ length: made.attributes.position.count }, function (_, i) {
            return i < first ? 0 : 1;
        }), 1));
        return made;
    }
    /** The plain trunk has one shape for both: below the bark v is less than 0. @param {any} THREE @param {any} geometry */
    function split(THREE, geometry) {
        const made = geometry.clone(), uv = made.attributes.uv;
        made.setAttribute("aFoot", new THREE.Float32BufferAttribute(Float32Array.from({ length: uv.count }, function (_, i) {
            return uv.getY(i) < 0 ? 1 : 0;
        }), 1));
        return made;
    }
    /** How far the leaves reach from the trunk. @param {any} geometry */
    function reachOf(geometry) {
        return InselAdventure.CrownLevels.frameOf(geometry).wide;
    }

    /**
     * Bark with the picture of the foot on its lowest part.
     * @param {any} material @param {any} foot @param {number} cut 0: aFoot says where it is; else a felled piece, whose v is its height: up to there
     */
    function withFoot(material, foot, cut) {
        const before = material.customProgramCacheKey;
        material.onBeforeCompile = function (/** @type {any} */ shader) {
            shader.uniforms.uFoot = { value: foot };
            shader.vertexShader = (cut ? "" : "attribute float aFoot;\n") + shader.vertexShader
                .replace("#include <common>", "#include <common>\nvarying float vFoot;\nvarying vec2 vFootUv;")
                .replace("#include <uv_vertex>", "#include <uv_vertex>\n" + (cut
                    ? "vFoot = (" + cut.toFixed(DIGITS) + " - uv.y) * 200.0;\nvFootUv = vec2(uv.x, uv.y / " + cut.toFixed(DIGITS) + ");"
                    : "vFoot = aFoot;\nvFootUv = uv;"));
            shader.fragmentShader = shader.fragmentShader
                .replace("#include <common>", "#include <common>\nuniform sampler2D uFoot;\nvarying float vFoot;\nvarying vec2 vFootUv;")
                .replace("#include <map_fragment>", [
                    "vec4 barkHere = texture2D(map, vMapUv), footHere = texture2D(uFoot, vFootUv);",
                    "diffuseColor.rgb *= mix(barkHere.rgb, footHere.rgb, clamp(vFoot, 0.0, 1.0));"].join("\n"));
        };
        material.customProgramCacheKey = function () {
            return before.call(material) + "+foot" + cut;
        };
        return material;
    }

    /**
     * The trees of a file: { trees: [{ line, foot, reach, trunk, trunkLess, limbs, limbsLess, leaves, leavesLess, flat, photograph }],
     * boughs: [{ limb, leaves }] that lie about when one is cut up, along z and one unit long,
     * and what makes their materials }. nature gives the light of leaves and takes photographs.
     * @param {any} THREE @param {{ file: (name: string) => any }} models @param {string} file
     * @param {{ leaves: (map: any, flat?: boolean) => any, photograph: (sit: (...materials: any[]) => any, maps: any[]) => any }} nature
     * @param {number[]} wood colour of the bark against that of the leaves: on the photograph both are tinted alike
     */
    function read(THREE, models, file, nature, wood) {
        const Levels = InselAdventure.CrownLevels, root = models.file(file);
        function part(/** @type {string} */ name) {
            const found = root.getObjectByName(name);
            if (!found) {
                throw new Error(file + " has no object " + name);
            }
            return found;
        }
        function picture(/** @type {string} */ name) {
            const map = part(name).material.map;
            if (map) {   // none outside the browser
                map.anisotropy = SHARP;
            }
            return map;
        }
        const bark = picture("trunk-1"), foot = picture("foot-1"), atlas = picture("leaves-1");
        /** @type {any[]} */
        const trees = [];
        for (let n = 1; root.getObjectByName("trunk-" + n); n++) {
            const trunk = part("trunk-" + n), low = part("foot-" + n).geometry, less = part("leaves-" + n + "-less").geometry, limbs = part("limbs-" + n + "-less").geometry;
            const line = trunk.userData.line;
            if (!Array.isArray(line) || line.length < LINE * 2 || line.length % LINE) {
                throw new Error(file + ": trunk-" + n + " needs the property line, four numbers for every ring");
            }
            low.computeBoundingBox();
            const flat = Levels.standIn(THREE, less, LYING, true);
            flat.attributes.color.array.fill(LIGHT);
            const shown = limbs.clone(), paint = shown.attributes.color, most = Math.max.apply(null, wood) / LIMBS;
            for (let i = 0; i < paint.count; i++) {
                paint.setXYZ(i, paint.getX(i) * (wood[0] ?? 1) / most, paint.getY(i) * (wood[1] ?? 1) / most, paint.getZ(i) * (wood[2] ?? 1) / most);
            }
            trees.push({
                line: line, foot: low.boundingBox.max.y, reach: reachOf(part("leaves-" + n).geometry),
                trunk: footed(THREE, trunk.geometry, low), trunkLess: split(THREE, part("trunk-" + n + "-less").geometry),
                limbs: part("limbs-" + n).geometry, limbsLess: limbs, leaves: part("leaves-" + n).geometry, leavesLess: less, flat: flat,
                photograph: nature.photograph(function (/** @type {any} */ leaf, /** @type {any} */ branch) {
                    return Levels.sitting(THREE, less, leaf, [[shown, branch]]);
                }, [atlas, bark])
            });
        }
        /** @type {any[]} */
        const boughs = [];
        for (let n = 1; root.getObjectByName("bough-" + n); n++) {
            boughs.push({ limb: part("bough-" + n).geometry, leaves: part("twigs-" + n).geometry });
        }
        return {
            trees: trees, boughs: boughs,
            /** Of a trunk; cut: height of its foot when it is a felled piece. */
            barkMaterial: function (/** @type {boolean} */ near, /** @type {number} */ cut) {
                let map = bark;
                if (cut) {
                    map = bark.clone(); map.repeat.set(1, REPEATS);
                }
                return withFoot(new THREE.MeshLambertMaterial(near ? { map: map, bumpMap: map, bumpScale: RELIEF } : { map: map }), foot, cut || 0);
            },
            limbMaterial: function () {
                return new THREE.MeshLambertMaterial({ map: bark, vertexColors: true });
            },
            leafMaterial: function () {
                return nature.leaves(atlas);
            },
            flatMaterial: function (/** @type {any} */ tree) {
                return nature.leaves(tree.photograph, true);
            }
        };
    }

    InselAdventure.WholeTrees = { read: read, along: along, X: X, Z: Z, RADIUS: RADIUS };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.WholeTrees;
    }
})(typeof window !== "undefined" ? window : globalThis);
