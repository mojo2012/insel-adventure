/**
 * Insel Adventure - bodies of the animals.
 *
 * The bodies are files (assets/models/animals): one skin over a small skeleton, metres,
 * looking along +Z, feet at y = 0. Here is what every animal gets of its own: bones, size,
 * coat. Shape and material of a kind are shared. How they move is in abilities/.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const tools = InselAdventure.NatureModels.textureTools;

    const FAR = 35;   // metres; from there the simpler shape in the file differs by less than a pixel

    /* ---------- Coat ---------- */
    function coatTexture(THREE, seed, stretch, contrast) {
        const n = 128, data = new Uint8Array(n * n * 4);
        for (let y = 0; y < n; y++) {
            for (let x = 0; x < n; x++) {
                const v = tools.tileFbm(x / n, y / n, stretch ? 14 : 18, stretch ? 48 : 18, 3, seed), i = (y * n + x) * 4;
                data[i] = data[i + 1] = data[i + 2] = 255 * Math.max(0, Math.min(1, 1 - contrast + contrast * 2 * (v - 0.25))); data[i + 3] = 255;
            }
        }
        const t = tools.dataTexture(THREE, data, n, n, false);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        return t;
    }

    /* ---------- Library ---------- */
    /** options: models, low (graphics). Returns { build(file), make(file, variant) }, file: its model, "animals/deer". */
    function create(THREE, options) {
        const low = options.low, built = {}, bumps = {};
        const bump = { fur: function () {
            return coatTexture(THREE, 71, true, 0.55);
        }, scales: function () {
            return coatTexture(THREE, 73, false, 0.6);
        } };
        /* Mirrored light of the sky: little in fur, much in a wet eye. */
        const SHEEN = { fur: 0.4, scales: 0.4, skin: 0.6, eye: 1.6 };

        function finish(material) {
            const surface = material.userData.surface;
            if (SHEEN[material.name]) {
                material.envMapIntensity = SHEEN[material.name];
            }
            if (!bump[surface]) {
                return;
            }
            material.bumpMap = bumps[surface] = bumps[surface] || bump[surface]();
            material.bumpScale = material.userData.bump;
        }
        function build(file) {
            if (built[file]) {
                return built[file];
            }
            /** @type {any} */
            const made = built[file] = { coats: {} };
            options.models.file(file).traverse(function (o) {
                if (o.isSkinnedMesh) {
                    made.geometry = o.geometry; made.material = o.material; made.order = o.skeleton.bones.map(function (b) {
                        return b.name;
                    }); made.first = o.skeleton.bones[0];
                }
                if (o.isMesh) {
                    finish(o.material); o.castShadow = o.name === "antlers";
                }
            });
            const simpler = InselAdventure.FarShapes.of(THREE, made.geometry);
            if (low) {
                made.geometry = simpler;
            }
            made.geometry.computeBoundingSphere();
            made.far = { geometry: simpler, coats: {} };
            return made;
        }
        /** The body in another coat: colours of its own (_COLOR_<coat> in the file), all else shared. */
        function coatGeometry(b, coat) {
            const color = b.geometry.attributes["_color_" + coat];
            if (!b.coats[coat]) {
                const g = b.coats[coat] = new THREE.BufferGeometry();
                g.setIndex(b.geometry.index);
                Object.keys(b.geometry.attributes).forEach(function (name) {
                    if (!/^_color_/.test(name)) {
                        g.setAttribute(name, b.geometry.attributes[name]);
                    }
                });
                if (color) {
                    g.setAttribute("color", color);
                }
            }
            return b.coats[coat];
        }
        return {
            build: build,
            /** variant: { size, male, coat } */
            make: function (file, variant) {
                const b = build(file), root = new THREE.Group(), body = new THREE.Group(), first = b.first.clone(true);
                const bones = b.order.map(function (name) {
                    return first.getObjectByName(name);
                });
                const near = coatGeometry(b, variant.coat), far = coatGeometry(b.far, variant.coat);
                const mesh = new THREE.SkinnedMesh(near, b.material), antlers = first.getObjectByName("antlers");
                mesh.add(first); mesh.bind(new THREE.Skeleton(bones));
                mesh.castShadow = true; mesh.receiveShadow = !low;
                /* Room for every pose, so that nothing vanishes at the edge of the picture. */
                mesh.boundingSphere = b.geometry.boundingSphere.clone(); mesh.boundingSphere.radius *= 1.9;
                if (antlers && !variant.male) {
                    antlers.removeFromParent();
                }
                body.add(mesh); root.add(body); root.scale.setScalar(variant.size || 1);
                return { root: root, body: body, bones: bones, mesh: mesh, rest: bones.map(function (q) {
                    return q.position.clone();
                }),
                /** Takes the simpler shape when it is that many metres away. */
                look: function (/** @type {number} */ d) {
                    mesh.geometry = d > FAR ? far : near;
                } };
            }
        };
    }

    InselAdventure.AnimalModels = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
