/**
 * Insel Adventure - distant islands on the horizon.
 *
 * Every island is a file (assets/models/horizon), where it lies is in data/world.js: its
 * land and woods are drawn in one go, the foam along its shore in another. The ordinary
 * material takes haze, sun and night like the home island: nearer islands keep their
 * contrast, farther ones fade into the horizon on their own.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const MeshTools = InselAdventure.MeshTools;
    const GRAIN = 115;   // metres of land under one picture of the grain

    /** Tileable grain in several sizes, so that slopes keep some texture at a distance. */
    function grainTexture(THREE) {
        const tools = InselAdventure.NatureModels.textureTools, size = 256, data = new Uint8Array(size * size * 4), r = tools.randomSource(61);
        for (let i = 0; i < size * size; i++) {
            const u = (i % size) / size, v = Math.floor(i / size) / size, speck = r();
            const light = 204 + 64 * tools.tileFbm(u, v, 6, 6, 3, 17) + (speck > 0.93 ? 30 : speck < 0.06 ? -38 : 0), warm = (tools.tileFbm(u, v, 5, 5, 1, 71) - 0.5) * 14;
            [light + warm, light, light - warm, 255].forEach(function (value, k) {
                data[i * 4 + k] = Math.max(0, Math.min(255, value));
            });
        }
        return tools.dataTexture(THREE, data, size, size, true, 4);
    }

    /** The land as one shape: slopes are smooth, woods come without directions and are flat pieces. */
    function landOf(THREE, root) {
    /** @type {any[]} */
        const parts = [];
        root.traverse(function (o) {
            if (!o.isMesh || o.material.userData.surface === "surf") {
                return;
            }
            let geo = o.geometry;
            if (!geo.attributes.normal) {
                geo = geo.toNonIndexed(); geo.computeVertexNormals();
            }
            parts.push({ geo: geo, matrix: o.matrixWorld });
        });
        const land = MeshTools.mergeParts(THREE, parts), at = land.attributes.position, uv = land.attributes.uv;
        for (let i = 0; i < at.count; i++) {
            uv.setXY(i, at.getX(i) / GRAIN, at.getZ(i) / GRAIN);
        }
        return land;
    }

    /** options: { places: [{ model, x, z }], models (ModelStore) } */
    function create(THREE, options) {
        const group = new THREE.Group();
        let triangles = 0;
        const landMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, map: grainTexture(THREE), roughness: 1, metalness: 0, envMapIntensity: 0.15 });
        const foamMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.52, depthWrite: false });
        options.places.forEach(function (place) {
            const root = options.models.file(place.model), meshes = [new THREE.Mesh(landOf(THREE, root), landMaterial)];
            root.traverse(function (o) {
                if (!o.isMesh || o.material.userData.surface !== "surf") {
                    return;
                }
                const foam = new THREE.Mesh(o.geometry, foamMaterial);
                foam.renderOrder = 3; /* above the sea surface */
                meshes.push(foam);
            });
            /* Meshes for each island: those behind the camera are not drawn. */
            meshes.forEach(function (mesh) {
                mesh.position.set(place.x, 0, place.z);
                triangles += mesh.geometry.index.count / 3;
                group.add(mesh);
            });
        });
        group.userData = { islandCount: options.places.length, triangles: triangles };
        return group;
    }

    InselAdventure.DistantIslands = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
