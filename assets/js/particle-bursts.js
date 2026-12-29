/**
 * Insel Adventure - small puffs of particles: wood chips, earth, leaves, drops.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});

    function create(THREE, game) {
        const {
            clamp, scene, groundH
        } = game;

        const bursts = [];
        function chipBurst(x, y, z, color, n, spread, up) {
            const pos = new Float32Array(n * 3), vel = [];
            for (let i = 0; i < n; i++) {
                pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
                vel.push([(Math.random() - 0.5) * spread, Math.random() * up,
                    (Math.random() - 0.5) * spread]);
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
            const pts = new THREE.Points(geo, new THREE.PointsMaterial({
                color: color, size: 0.16, transparent: true, opacity: 0.95, depthWrite: false }));
            pts.renderOrder = 5;
            pts.frustumCulled = false;
            scene.add(pts);
            bursts.push({ pts: pts, vel: vel, life: 0.85 });
        }
        function updateBursts(dt) {
            for (let i = bursts.length - 1; i >= 0; i--) {
                const b = bursts[i];
                b.life -= dt;
                const pos = b.pts.geometry.attributes.position;
                for (let k = 0; k < pos.count; k++) {
                    b.vel[k][1] -= 9.5 * dt;
                    pos.setXYZ(k,
                        pos.getX(k) + b.vel[k][0] * dt,
                        Math.max(pos.getY(k) + b.vel[k][1] * dt, groundH(pos.getX(k), pos.getZ(k)) + 0.05),
                        pos.getZ(k) + b.vel[k][2] * dt);
                }
                pos.needsUpdate = true;
                b.pts.material.opacity = clamp(b.life / 0.85, 0, 1) * 0.95;
                if (b.life <= 0) {
                    scene.remove(b.pts);
                    b.pts.geometry.dispose();
                    b.pts.material.dispose();
                    bursts.splice(i, 1);
                }
            }
        }

        /** Is this thing in the scene one of the puffs? */
        function isBurst(o) {
            return bursts.some(function (b) {
                return b.pts === o;
            });
        }
        return {
            chipBurst, updateBursts, isBurst
        };
    }

    InselAdventure.ParticleBursts = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
