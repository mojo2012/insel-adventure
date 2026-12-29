/**
 * Insel Adventure - the look of a hearth (ability Hearth): glowing parts, flames, smoke and
 * light on a model of a workshop, and what moves on it while it is hot.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    /* Three tongues of a fire of size 1: x, y, z of the middle, radius, height, colour. */
    const FLAMES = [[0, 0.425, 0, 0.34, 0.85, 0xf59a23], [-0.22, 0.32, 0.05, 0.22, 0.6, 0xff7a1e], [0.22, 0.35, 0.02, 0.24, 0.66, 0xffd23e]];
    /** Shape and look of each tongue, the same for all hearths. @type {any[] | null} */
    let tongues = null;

    /** @param {any} THREE */
    function flames(THREE) {
        const group = new THREE.Group();
        tongues = tongues || FLAMES.map(function (f) {
            return [new THREE.ConeGeometry(f[3], f[4], 9), new THREE.MeshStandardMaterial({ color: f[5], roughness: 1, emissive: f[5], emissiveIntensity: 1.6, transparent: true, opacity: 0.9 })];
        });
        tongues.forEach(function (tongue, i) {
            const cone = new THREE.Mesh(tongue[0], tongue[1]), f = /** @type {number[]} */ (FLAMES[i]);
            cone.position.set(f[0], f[1], f[2]);
            group.add(cone);
        });
        return group;
    }
    /** @param {any} THREE @param {any} smoke settings of the hearth */
    function clouds(THREE, smoke) {
        const group = new THREE.Group(), shape = new THREE.SphereGeometry(smoke.size, 10, 8);
        for (let i = 0; i < smoke.count; i++) {
            group.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: smoke.color, roughness: 1, transparent: true, opacity: smoke.dense })));
        }
        return group;
    }

    /**
     * @param {any} THREE @param {any} entity the thing with its model @param {any} settings of its ability Hearth
     * @returns {{ light: any, glowing: any[], flames: any, smoke: any, update: (time: number, hot: boolean, seen: boolean, bright: number) => void }}
     */
    function create(THREE, entity, settings) {
    /** Something that only shows while it is hot, on a part of the model, if there is one. @param {string} part @param {any} thing */
        function hang(part, thing) {
            const at = entity.part(part);
            if (!at) {
                return null;
            }
            thing.visible = false;
            at.add(thing);
            return thing;
        }
        const burning = hang("fire", flames(THREE)), smoke = settings.smoke ? hang("smoke", clouds(THREE, settings.smoke)) : null;
        if (burning) {
            burning.scale.setScalar(entity.part("fire").userData.size || 1);
        }
        const light = new THREE.PointLight(0xff8c3a, 0, settings.light.range, 1.7);
        (entity.part("light") || entity.group).add(light);
        /* Each one glows for itself. */
        const glowing = settings.glow.map(function (/** @type {any} */ row) {
            let /** @type {any} */ own = null;
            const part = entity.part(row.part);
            if (!part) {
                throw new Error("Thing \"" + entity.kind + "\": the model has no part \"" + row.part + "\" to glow.");
            }
            part.traverse(function (/** @type {any} */ o) {
                if (o.isMesh) {
                    own = o.material = own || o.material.clone();
                }
            });
            return { material: own, hot: row.hot, cold: row.cold };
        });
        const bellows = entity.part("bellows"), hanging = entity.part("hanging"), x = entity.x, z = entity.z;

        return {
            light: light, glowing: glowing, flames: burning, smoke: smoke,
            /** time: seconds; seen: hot and close enough for flames and smoke; bright: strength of the light. */
            update: function (time, hot, seen, bright) {
                const flicker = 0.82 + 0.18 * Math.sin(time * 11 + x) * Math.sin(time * 7.3 + z);
                glowing.forEach(function (/** @type {any} */ part) {
                    part.material.emissiveIntensity = hot ? part.hot * flicker : part.cold;
                });
                light.intensity = bright * flicker;
                if (burning) {
                    burning.visible = seen;
                    burning.scale.y = burning.scale.x * flicker;
                }
                if (bellows) {
                    bellows.scale.y = seen ? 1 + 0.28 * Math.sin(time * 3.4) : 1;
                }
                if (hanging) {
                    hanging.rotation.z = seen ? 0.03 * Math.sin(time * 1.7 + x) : 0;
                }
                if (!smoke) {
                    return;
                }
                smoke.visible = seen;
                if (seen) {
                    smoke.children.forEach(function (/** @type {any} */ cloud, /** @type {number} */ i) {
                        const phase = (time * 0.16 + i / settings.smoke.count) % 1, scale = 0.7 + phase * 1.7, drift = settings.smoke.drift * phase;
                        cloud.position.set(Math.sin(phase * 5 + x) * drift, phase * settings.smoke.rise, Math.cos(phase * 4 + z) * drift * 0.85);
                        cloud.scale.set(scale, scale * 0.8, scale);
                        cloud.material.opacity = settings.smoke.dense * (1 - phase);
                    });
                }
            }
        };
    }

    InselAdventure.HearthModel = { create: create };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = InselAdventure.HearthModel;
    }
})(typeof window !== "undefined" ? window : globalThis);
