/**
 * Insel Adventure - crowns of trees for further away.
 *
 * Whoever walks towards a tree must not see it change. So a crown turns into the simpler
 * one little by little, by the shape key "far" of its file: most of its leaves shrink
 * away, the others grow. When it has got there, the same shape is drawn without what has
 * shrunk to nothing. Far away it is flat, with photographs of that shape from the very
 * sides its planes show.
 */
(function (global) {
    "use strict";
    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    const MARGIN = 1.03;   // air around a crown on its photograph
    const VIEWS = 4;       // photographs beside each other: three sides and from above

    /**
     * Takes the shape key "far" of a crown (assets/models/README.md) as the attribute aFar:
     * how far each corner moves, and how much brighter it gets. Three.js itself would
     * bend every crown of a mesh alike.
     * @param {any} THREE @param {any} geometry
     */
    function takeKey(THREE, geometry) {
        const key = geometry.morphAttributes.position && geometry.morphAttributes.position[0];
        geometry.morphAttributes = {};
        if (!key) {
            throw new Error("a crown without the shape key far, see tools/models/far.js");
        }
        const light = (geometry.userData.farLight || 1) - 1, values = new Float32Array(key.count * 4);
        for (let i = 0; i < key.count; i++) {
            values.set([key.getX(i), key.getY(i), key.getZ(i), light], i * 4);
        }
        geometry.setAttribute("aFar", new THREE.BufferAttribute(values, 4));
        return geometry;
    }
    /**
     * The crown as it is when the key is reached, without the leaves that have shrunk to nothing.
     * @param {any} THREE @param {any} geometry
     */
    function reached(THREE, geometry) {
        const from = geometry.attributes, far = from.aFar, index = geometry.index, made = new THREE.BufferGeometry();
        /** @type {{ position: number[], normal: number[], uv: number[], color: number[] }} */
        const to = { position: [], normal: [], uv: [], color: [] };
        /** @type {Map<number, number>} */
        const known = new Map();
        /** @type {number[]} */
        const corners = [];
        function at(/** @type {number} */ c) {
            return new THREE.Vector3(from.position.getX(c) + far.getX(c), from.position.getY(c) + far.getY(c), from.position.getZ(c) + far.getZ(c));
        }
        function corner(/** @type {number} */ c) {
            let number = known.get(c);
            if (number != null) {
                return number;
            }
            const p = at(c), light = 1 + far.getW(c);
            known.set(c, number = known.size);
            to.position.push(p.x, p.y, p.z);
            to.normal.push(from.normal.getX(c), from.normal.getY(c), from.normal.getZ(c));
            to.uv.push(from.uv.getX(c), from.uv.getY(c));
            to.color.push(from.color.getX(c) * light, from.color.getY(c) * light, from.color.getZ(c) * light);
            return number;
        }
        for (let i = 0; i < index.count; i += 3) {
            const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2), p = at(a), q = at(b), r = at(c);
            if (q.sub(p).cross(r.sub(p)).length() < 1e-5) {
                continue;
            }
            corners.push(corner(a), corner(b), corner(c));
        }
        Object.entries(to).forEach(function (list) {
            made.setAttribute(list[0], new THREE.Float32BufferAttribute(list[1], list[0] === "uv" ? 2 : 3));
        });
        made.setIndex(corners);
        return made;
    }

    /** How far a crown reaches: { wide, low, high }.  @param {any} geometry */
    function frameOf(geometry) {
        const p = geometry.attributes.position;
        let wide = 0, low = Infinity, high = -Infinity;
        for (let i = 0; i < p.count; i++) {
            wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
            low = Math.min(low, p.getY(i)); high = Math.max(high, p.getY(i));
        }
        const mid = (low + high) / 2, half = (high - low) / 2 * MARGIN;
        return { wide: wide * MARGIN, low: mid - half, high: mid + half };
    }
    /**
     * Three upright planes and one that lies, with their photographs side by side.
     * level: how high up the lying one is (0-1); round: light falls on it as on a ball.
     * @param {any} THREE @param {any} geometry @param {number} level @param {boolean} round
     */
    function standIn(THREE, geometry, level, round) {
        const f = frameOf(geometry), mid = (f.low + f.high) / 2, made = new THREE.BufferGeometry();
        /** @type {{ position: number[], normal: number[], uv: number[] }} */
        const to = { position: [], normal: [], uv: [] };
        /** @type {number[]} */
        const index = [];
        /** @type {[number, number][]} */
        const around = [[0, 0], [1, 0], [1, 1], [0, 1]];
        /** One plane; at(u, v) is where that point of its photograph lies, light(point) where the light finds it. */
        function plane(/** @type {number} */ view, /** @type {(u: number, v: number) => [number, number, number]} */ at, /** @type {(x: number, y: number, z: number) => number[]} */ light) {
            const first = to.position.length / 3;
            around.forEach(function (corner) {
                const p = at(corner[0], corner[1]);
                to.position.push(p[0], p[1], p[2]);
                light(p[0], p[1], p[2]).forEach(function (n) {
                    to.normal.push(n);
                });
                to.uv.push((view + corner[0]) / VIEWS, corner[1]);
            });
            index.push(first, first + 1, first + 2, first, first + 2, first + 3);
        }
        [0, 1, 2].forEach(function (view) {
            const c = Math.cos(view / 3 * Math.PI) * f.wide, s = Math.sin(view / 3 * Math.PI) * f.wide;
            plane(view, function (u, v) {
                return [c * (u * 2 - 1), f.low + (f.high - f.low) * v, s * (u * 2 - 1)];
            },
            function (x, y, z) {
                return [x, round ? y - mid + 0.35 : 0.75, z];
            });
        });
        plane(3, function (u, v) {
            return [(u * 2 - 1) * f.wide, f.low + (f.high - f.low) * level, (1 - v * 2) * f.wide];
        },
        function (x, _y, z) {
            return [x / f.wide * 0.4, 1, z / f.wide * 0.4];
        });
        Object.entries(to).forEach(function (list) {
            made.setAttribute(list[0], new THREE.Float32BufferAttribute(list[1], list[0] === "uv" ? 2 : 3));
        });
        made.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(to.position.length).fill(1), 3));
        made.setIndex(index);
        return made;
    }
    /** The crown four times beside each other, turned as standIn() shows it, and the camera for that. more: other shapes of the same tree, each with its material. @param {any} THREE @param {any} geometry @param {any} material @param {[any, any][]} [more] */
    function sitting(THREE, geometry, material, more) {
        const f = frameOf(geometry), scene = new THREE.Group(), tall = f.high - f.low, mid = (f.low + f.high) / 2;
        for (let i = 0; i < VIEWS; i++) {
            const place = new THREE.Group(), mesh = new THREE.Mesh(geometry, material);
            (more || []).forEach(function (other) {
                mesh.add(new THREE.Mesh(other[0], other[1]));
            });
            place.position.x = (i * 2 + 1) * f.wide;
            if (i < 3) {
                mesh.rotation.y = i / 3 * Math.PI;
            } else {
                mesh.rotation.x = Math.PI / 2; place.scale.y = tall / 2 / f.wide; place.position.y = mid;
            }
            place.add(mesh);
            scene.add(place);
        }
        const camera = new THREE.OrthographicCamera(0, VIEWS * 2 * f.wide, f.high, f.low, 0.1, 20);
        camera.position.set(0, 0, 10);
        return { scene: scene, camera: camera, views: VIEWS };
    }

    InselAdventure.CrownLevels = { takeKey: takeKey, reached: reached, frameOf: frameOf, standIn: standIn, sitting: sitting };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.CrownLevels;
    }
})(typeof window !== "undefined" ? window : globalThis);
