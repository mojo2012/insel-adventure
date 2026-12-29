/**
 * Insel Adventure - where rocks are damp, shaded or bare, as a picture of the whole island.
 *
 * Baked once over the terrain: R moisture, G forest shade, B river/lake/shore wetness, A dry
 * exposure (coast, volcano, high dry ground). Moss and lichen in nature-models.js read this,
 * so gorge and forest rocks grow moss while exposed coastal and high rocks stay mostly bare.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const clamp = InselAdventure.MathUtils.clamp, smooth = InselAdventure.MathUtils.smooth;

    function texture(THREE, terrain, size) {
        const config = terrain.config, volcano = terrain.volcano;
        const data = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const wx = (x / (size - 1) - 0.5) * terrain.terrainSize;
                const wz = (y / (size - 1) - 0.5) * terrain.terrainSize;
                const h = terrain.groundHeightAt(wx, wz);
                const d = terrain.coastDistance(wx, wz);
                const moist = terrain.moistureAt(wx, wz);
                const slope = terrain.slopeAt(wx, wz);
                const volcanoDist = Math.hypot(wx - volcano.x, wz - volcano.z);

                const forest = smooth(2.2, 6, h) * (1 - smooth(config.height(112), config.height(155), h)) *
          Math.max(smooth(-0.65, 0.30, moist),
              clamp(smooth(config.height(48), config.height(82), h) + (wz < config.distance(-650) ? 0.35 : 0), 0, 1)) *
          (1 - smooth(0.62, 1.12, slope)) *
          (1 - smooth(0.94, 0.995, d)) *
          smooth(volcano.r * 0.58, volcano.r * 1.02, volcanoDist);

                let wet = 0;
                const ri = terrain.riverInfo(wx, wz);
                if (ri) {
                    wet = Math.max(wet, Math.exp(-Math.max(0, ri.dist - config.distance(18)) / config.distance(58)) *
            (ri.dry ? 0.45 : 1));
                }
                terrain.lakes.forEach(function (lake) {
                    const lakeDist = Math.hypot(wx - lake.x, wz - lake.z) - lake.r * 0.72;
                    wet = Math.max(wet, Math.exp(-Math.max(0, lakeDist) / config.distance(70)));
                });
                wet = Math.max(wet, smooth(0.90, 0.985, d) * (1 - smooth(2, 7, h)) * 0.8);

                const exposure = clamp(
                    smooth(0.88, 0.99, d) * 0.55 +
          smooth(volcano.r * 1.02, volcano.r * 0.58, volcanoDist) * 0.9 +
          smooth(config.height(82), config.height(135), h) * 0.55 +
          smooth(-0.15, -0.75, moist) * 0.35, 0, 1);

                const i = (y * size + x) * 4;
                data[i] = 255 * clamp((moist + 0.62) / 1.24, 0, 1);
                data[i + 1] = 255 * clamp(forest, 0, 1);
                data[i + 2] = 255 * clamp(wet, 0, 1);
                data[i + 3] = 255 * exposure;
            }
        }
        const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
        texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        return texture;
    }

    InselAdventure.RockEnvironment = { texture: texture };
})(typeof window !== "undefined" ? window : globalThis);
