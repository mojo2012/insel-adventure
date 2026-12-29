/**
 * Insel Adventure - weather.
 *
 * WeatherModel derives the weather from the clock alone: the same hour of a
 * game always has the same weather, so nothing has to be saved. It is pure
 * and runs without Three.js. The seasons (fifteen days each, day 1 in
 * spring) steer the odds: fine days are the rule, summer is driest with
 * the odd thunderstorm, autumn brings fog, and winter is the wettest
 * season -- but even then it rains rather than snows; snow only falls
 * up where snow already lies, on the mountain peak. create() draws rain,
 * snow, splashes, rings on water and lightning around the camera; light,
 * clouds and wet surfaces are the business of atmosphere.js, which gets
 * the same state.
 */
(function (global) {
    "use strict";

    /** @type {GameParts} */
    const InselAdventure = global.InselAdventure || (global.InselAdventure = {});
    const phrase = (InselAdventure.phrase ? InselAdventure : require("./texts.js")).phrase;
    const MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

    /** @param {number} n @param {number} seed */
    function hash(n, seed) {
        let h = Math.imul(n ^ (seed * 374761393), 668265263) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    if (typeof require === "function" && !(InselAdventure.GameData && InselAdventure.GameData.weather)) {
        require("./data/weather.js");
    }
    const WEATHER = InselAdventure.GameData.weather, { seasons: SEASONS, lasts: BLOCK, change: CHANGE, wet: WET, wind: WIND, view: VIEW, lightning: LIGHTNING } = WEATHER;
    const DAY = 24;
    /** @type {Record<string, any>} */
    const KINDS = {};
    for (const [kind, set] of Object.entries(WEATHER.kinds)) {
        KINDS[kind] = { ...set, label: phrase(set.label) };
    }

    /** Season index (0 spring .. 3 winter) of an absolute game hour. @param {number} hours */
    function seasonOf(hours) {
        return Math.floor(Math.floor(Math.max(0, hours) / DAY) / WEATHER.seasonDays) % SEASONS.length;
    }
    /** Somewhere in [from, to]. @param {[number, number]} range @param {number} [share] */
    function within([from, to], share = Math.random()) {
        return from + share * (to - from);
    }

    class WeatherModel {
        /** @param {number} [seed] */
        constructor(seed) {
            this.seed = seed == null ? 7 : seed;
            this.kinds = WEATHER.first.slice();
        }
        /** @param {number} block @returns {string} */
        kindOf(block) {
            while (this.kinds.length <= block) {
                const i = this.kinds.length, r = hash(i, this.seed);
                const season = SEASONS[seasonOf(i * BLOCK)], list = season.next[this.kinds[i - 1]];
                let kind = list[Math.floor(r * list.length)];
                const hour = i * BLOCK % DAY;
                if (KINDS[kind].rain === 0) {
                    const fog = season.fog[hour] || this.kinds[i - 1] === "mist" && season.lingers[hour] || 0;
                    if (fog && hash(i, this.seed + 5) < fog) {
                        kind = "mist";
                    }
                }
                this.kinds.push(kind);
            }
            return this.kinds[Math.max(0, block)];
        }
        /** Weather without wetness at an absolute game hour. @param {number} hours */
        sky(hours) {
            const block = Math.max(0, Math.floor(hours / BLOCK)), into = hours - block * BLOCK;
            const now = this.kindOf(block), before = this.kindOf(Math.max(0, block - 1));
            const a = KINDS[before], b = KINDS[now];
            const /** @type {Record<string, any>} */ out = { kind: now, label: b.label, season: seasonOf(hours) };
            /* Clouds come before the rain and leave after it. */
            const [early, late, clearing] = [CHANGE.early, CHANGE.late, CHANGE.clearing].map(([from, to]) => smooth(from, to, into)), rising = b.rain > a.rain;
            out.cloud = mix(a.cloud, b.cloud, rising ? early : clearing);
            out.rain = mix(a.rain, b.rain, rising ? late : early);
            out.wind = mix(a.wind, b.wind, early);
            out.fog = mix(a.fog, b.fog, late);
            out.storm = mix(a.storm, b.storm, late);
            /* Showers come and go a little. */
            out.rain *= 0.82 + 0.18 * Math.sin(hours * 9.1 + 2 * Math.sin(hours * 3.7));
            return out;
        }
        /** A weather that has been going on for hours and does not change. @param {string} kind @param {number} hours */
        static still(kind, hours) {
            return Object.assign({ kind: kind, season: seasonOf(hours), wet: KINDS[kind].rain ? 1 : 0 }, KINDS[kind]);
        }
        /** @param {number} hours */
        at(hours) {
            const out = this.sky(hours);
            let wet = 0;
            const step = WET.every;
            /* Ground gets wet within minutes and needs about two hours to dry. */
            for (let h = hours - WET.back; h < hours - step / 2; h += step) {
                const rain = h < 0 ? 0 : this.sky(h).rain;
                wet = rain > WET.from ? Math.min(1, wet + rain * step * WET.soaks) : Math.max(0, wet - step * WET.dries);
            }
            out.wet = clamp(wet, 0, 1);
            return out;
        }
    }

    /**
     * Rain or snow? Precipitation falls as rain everywhere except up on
     * the mountain peak, where snow already lies on the ground (the
     * ground colour turns white between authored heights 150 and 190,
     * see island-ground.js). The volcano summit is just as high but bare
     * ash, so it keeps its rain.
     */
    class PrecipitationRules {
    /**
     * Share of the precipitation that is snow, 0..1. height is the
     * ground height under the player, heightScale the island's height
     * scale; volcano is { distance, radius } from the volcano centre
     * or null.
     */
        static snowShare(height, heightScale, volcano) {
            const scale = heightScale || 1, { height: [from, to], ash } = WEATHER.snow;
            let share = smooth(from * scale, to * scale, height);
            if (share && volcano) {
                share *= smooth(volcano.radius * ash[0], volcano.radius * ash[1], volcano.distance);
            }
            return share;
        }
        /** Label for the HUD once the snow share is known. */
        static label(weather) {
            const from = WEATHER.snowfall;
            if (weather.rain > from.rain && weather.snow > from.snow) {
                return weather.storm > from.storm ? phrase("weather.blizzard") : phrase("weather.snowfall");
            }
            return weather.label;
        }
    }

    /** What a gale does to someone on foot. Directions are unit vectors { x, z }. */
    class WindRules {
    /** Gusts of a thunderstorm, 0..1: swelling, breaking off, with lulls between. */
        static gust(weather, seconds) {
            const storm = smooth(WIND.storm[0], WIND.storm[1], weather.storm);
            if (!storm) {
                return 0;
            }
            const swell = 0.5 + 0.5 * Math.sin(seconds * 0.55 + 2.1 * Math.sin(seconds * 0.17));
            const flutter = WIND.flutter * Math.sin(seconds * 2.3 + Math.sin(seconds * 1.1));
            return storm * clamp(smooth(WIND.swell[0], WIND.swell[1], swell) + flutter * swell, 0, 1);
        }
        /** Share of the wind that reaches someone; woods: 0 open .. 1 dense forest. */
        static exposure(place) {
            if (place.inside || place.diving) {
                return 0;
            }
            return (1 - WIND.woods * clamp(place.woods, 0, 1)) * (place.swimming ? WIND.swimming : 1);
        }
        /** Factor of the walking speed; along: -1 against the wind .. 1 with it. */
        static pace(force, along) {
            return 1 + force * along * (along < 0 ? WIND.pace.against : WIND.pace.with);
        }
        /** Metres per second the wind shoves; standing firm only a strong gust does. */
        static drift(force, walking) {
            return walking ? WIND.drift.walking * force : WIND.drift.standing * smooth(WIND.drift.from, 1, force);
        }
        /**
         * Displacement of one gust shove: `way` metres along the unit wind
         * direction, but never uphill. The component along the terrain
         * gradient (pointing uphill) is projected out, so on a slope only
         * the part along the contour or downhill remains; a gust blowing
         * straight up the hill moves nobody, however gentle the slope.
         * Without a gradient (flat floor, water) the full shove applies.
         */
        static shove(way, wind, gradient) {
            const x = wind.x * way, z = wind.z * way;
            if (!gradient) {
                return { x: x, z: z };
            }
            const slope = Math.hypot(gradient.x, gradient.z);
            if (!slope) {
                return { x: x, z: z };
            }
            const upX = gradient.x / slope, upZ = gradient.z / slope;
            const uphill = x * upX + z * upZ;
            if (uphill <= 0) {
                return { x: x, z: z };
            }
            return { x: x - upX * uphill, z: z - upZ * uphill };
        }
    }

    /* ---------- Presentation ---------- */
    /**
     * options: quality, ground(x, z), water(x, z) surface height, flash(k),
     * thunder(delay, strength). Returns { group, update }.
     */
    function create(THREE, options) {
        /** @param {Record<string, number>} counts */
        const many = (counts) => counts[options.quality] || counts.medium;
        const DROPS = many(VIEW.drops), [BOX, HEIGHT] = VIEW.box, group = new THREE.Group();
        const uniforms = {
            uTime: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uWind: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() },
            uCenter: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color(1, 1, 1) },
            /* Roof overhead: middle x/z, half width and depth; sin, cos, eaves. */
            uPixel: { value: 0.001 },   // half a pixel at one metre distance
            uRoof: { value: new THREE.Vector4(0, 0, 0, 0) }, uRoofTurn: { value: new THREE.Vector3(0, 1, 0) }
        };

        /* Rain: a box of falling streaks that travels with the camera. */
        const quad = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(DROPS * 4);
        let i;
        quad.instanceCount = DROPS;
        quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
        quad.setIndex([0, 1, 2, 0, 2, 3]);
        for (i = 0; i < DROPS * 4; i++) {
            seeds[i] = hash(i, 91);
        }
        quad.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
        const rain = new THREE.Mesh(quad, new THREE.ShaderMaterial({
            uniforms: uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
            vertexShader: [
                "attribute vec4 aSeed; uniform float uTime, uRain; uniform vec2 uWind, uDrift; uniform vec3 uCenter; uniform vec4 uRoof; uniform vec3 uRoofTurn; uniform float uPixel;",
                "varying float vAlpha; varying float vAcross;",
                "void main() {",
                "  float speed = 8.5 + aSeed.w * 3.0;",
                "  vec3 fall = vec3(uWind.x, -speed, uWind.y);",
                "  vec3 size = vec3(" + BOX.toFixed(1) + ", " + HEIGHT.toFixed(1) + ", " + BOX.toFixed(1) + ");",
                "  vec3 p = aSeed.xyz * size + vec3(uDrift.x, -speed * uTime, uDrift.y);",
                "  p = mod(p - uCenter + size * 0.5, size) - size * 0.5 + uCenter;",
                "  vec3 dir = normalize(fall), look = p - cameraPosition;",
                "  float dist = length(look);",
                "  vec3 side = normalize(cross(dir, look / dist));",
                "  /* Never thinner than a hair on the screen, but fainter instead. */",
                "  float width = max(0.0016, dist * uPixel);",
                "  vec3 world = p + dir * position.y * speed * 0.042 + side * position.x * width;",
                "  vAlpha = step(aSeed.w * 0.93 + 0.02, uRain) * (0.0016 / width * 0.6 + 0.4) * smoothstep(0.5, 1.6, dist) * (1.0 - smoothstep(11.0, 17.5, dist)) * smoothstep(0.0, 0.3, position.y + 0.15);",
                "  vec2 r = p.xz - uRoof.xy;",
                "  r = vec2(r.x * uRoofTurn.y - r.y * uRoofTurn.x, r.x * uRoofTurn.x + r.y * uRoofTurn.y);",
                "  if (uRoof.z > 0.0 && abs(r.x) < uRoof.z && abs(r.y) < uRoof.w && p.y < uRoofTurn.z) vAlpha = 0.0;",
                "  vAcross = position.x;",
                "  gl_Position = vAlpha > 0.001 ? projectionMatrix * viewMatrix * vec4(world, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);",
                "}"].join("\n"),
            fragmentShader: [
                "uniform vec3 uLight; varying float vAlpha; varying float vAcross;",
                "void main() {",
                "  gl_FragColor = vec4(uLight, vAlpha * 0.62 * (1.0 - vAcross * vAcross));",
                "#include <tonemapping_fragment>",
                "#include <colorspace_fragment>",
                "}"].join("\n")
        }));
        rain.frustumCulled = false; rain.renderOrder = 8;
        group.add(rain);

        /* Snow: soft flakes drifting down, only up where snow already lies
           (state.snow, see PrecipitationRules). Same travelling box. */
        const FLAKES = many(VIEW.flakes);
        const flakeQuad = new THREE.InstancedBufferGeometry(), flakeSeeds = new Float32Array(FLAKES * 4);
        flakeQuad.instanceCount = FLAKES;
        flakeQuad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
        flakeQuad.setIndex([0, 1, 2, 0, 2, 3]);
        for (i = 0; i < FLAKES * 4; i++) {
            flakeSeeds[i] = hash(i, 137);
        }
        flakeQuad.setAttribute("aSeed", new THREE.InstancedBufferAttribute(flakeSeeds, 4));
        const snow = new THREE.Mesh(flakeQuad, new THREE.ShaderMaterial({
            uniforms: uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
            vertexShader: [
                "attribute vec4 aSeed; uniform float uTime, uSnow; uniform vec2 uWind; uniform vec3 uCenter; uniform vec4 uRoof; uniform vec3 uRoofTurn; uniform float uPixel;",
                "varying float vAlpha; varying vec2 vUv;",
                "void main() {",
                "  float speed = 1.1 + aSeed.w * 1.4;",
                "  vec3 size = vec3(" + BOX.toFixed(1) + ", " + HEIGHT.toFixed(1) + ", " + BOX.toFixed(1) + ");",
                "  vec3 sway = vec3(sin(uTime * (0.6 + aSeed.w * 0.7) + aSeed.x * 43.0) * 0.7, 0.0, cos(uTime * 0.5 + aSeed.y * 39.0) * 0.7);",
                "  vec3 p = aSeed.xyz * size + sway + vec3(uWind.x * 0.35 * uTime, -speed * uTime, uWind.y * 0.35 * uTime);",
                "  p = mod(p - uCenter + size * 0.5, size) - size * 0.5 + uCenter;",
                "  vec3 look = p - cameraPosition;",
                "  float dist = length(look);",
                "  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), look / dist));",
                "  float flake = max(0.02 + aSeed.z * 0.025, dist * uPixel * 1.6);",
                "  vec3 world = p + (right * position.x + vec3(0.0, position.y - 0.5, 0.0) * 2.0) * flake;",
                "  vUv = vec2(position.x, position.y * 2.0 - 1.0);",
                "  vAlpha = step(aSeed.w * 0.93 + 0.02, uSnow) * smoothstep(0.4, 1.4, dist) * (1.0 - smoothstep(10.0, 16.5, dist)) * 0.9;",
                "  vec2 r = p.xz - uRoof.xy;",
                "  r = vec2(r.x * uRoofTurn.y - r.y * uRoofTurn.x, r.x * uRoofTurn.x + r.y * uRoofTurn.y);",
                "  if (uRoof.z > 0.0 && abs(r.x) < uRoof.z && abs(r.y) < uRoof.w && p.y < uRoofTurn.z) vAlpha = 0.0;",
                "  gl_Position = vAlpha > 0.001 ? projectionMatrix * viewMatrix * vec4(world, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);",
                "}"].join("\n"),
            fragmentShader: [
                "uniform vec3 uLight; varying float vAlpha; varying vec2 vUv;",
                "void main() {",
                "  float a = vAlpha * smoothstep(1.0, 0.2, length(vUv));",
                "  if (a < 0.01) discard;",
                "  gl_FragColor = vec4(mix(uLight, vec3(1.0), 0.55), a);",
                "#include <tonemapping_fragment>",
                "#include <colorspace_fragment>",
                "}"].join("\n")
        }));
        snow.frustumCulled = false; snow.renderOrder = 8;
        group.add(snow);

        /* Drops bursting on the ground (kind 0) and rings on water (kind 1). */
        const HITS = many(VIEW.hits), hits = [];
        const card = new THREE.InstancedBufferGeometry();
        card.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
        card.setIndex([0, 1, 2, 0, 2, 3]);
        const place = new THREE.InstancedBufferAttribute(new Float32Array(HITS * 4), 4), look = new THREE.InstancedBufferAttribute(new Float32Array(HITS * 2), 2);
        place.setUsage(THREE.DynamicDrawUsage); look.setUsage(THREE.DynamicDrawUsage);
        card.setAttribute("aPlace", place); card.setAttribute("aLook", look);
        card.instanceCount = HITS;
        for (i = 0; i < HITS; i++) {
            hits.push({ age: Math.random(), life: VIEW.splash.lasts });
        }
        const splash = new THREE.Mesh(card, new THREE.ShaderMaterial({
            uniforms: uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
            vertexShader: [
                "attribute vec4 aPlace; attribute vec2 aLook; varying vec2 vUv; varying float vAge; varying float vRing;",
                "void main() {",
                "  vUv = position.xy; vAge = aPlace.w; vRing = aLook.x;",
                "  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - aPlace.xyz));",
                "  float grow = aLook.y * (0.35 + 0.65 * sqrt(vAge));",
                "  vec3 p = aPlace.xyz + (vRing > 0.5 ? vec3(position.x, 0.02, position.y * 2.0 - 1.0) * grow : (right * position.x + vec3(0.0, position.y * 0.9, 0.0)) * grow);",
                "  gl_Position = vAge < 1.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);",
                "}"].join("\n"),
            fragmentShader: [
                "uniform vec3 uLight; varying vec2 vUv; varying float vAge; varying float vRing;",
                "void main() {",
                "  float a;",
                "  if (vRing > 0.5) {",
                "    float r = length(vec2(vUv.x, vUv.y * 2.0 - 1.0));",
                "    a = smoothstep(0.16, 0.0, abs(r - 0.82)) * (1.0 - vAge) * 0.38;",
                "  } else {",
                "    /* Little crown: droplets thrown up and out along arcs. */",
                "    a = 0.0;",
                "    for (int i = 0; i < 5; i++) {",
                "      float side = (float(i) - 2.0) * 0.42, high = 0.85 - abs(side) * 0.45;",
                "      vec2 at = vec2(side * vAge, 0.08 + high * 4.0 * vAge * (1.0 - vAge) * 0.8);",
                "      a = max(a, smoothstep(0.17, 0.04, length((vUv - at) * vec2(1.0, 0.9))));",
                "    }",
                "    a *= (1.0 - vAge) * 0.62;",
                "  }",
                "  if (a < 0.01) discard;",
                "  gl_FragColor = vec4(uLight, a);",
                "#include <tonemapping_fragment>",
                "#include <colorspace_fragment>",
                "}"].join("\n")
        }));
        splash.frustumCulled = false; splash.renderOrder = 7;
        group.add(splash);

        /* Lightning: a forked channel far away, rebuilt for every stroke. */
        const bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
            color: new THREE.Color(5, 5.6, 7), transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
        }));
        bolt.frustumCulled = false; bolt.visible = false;
        group.add(bolt);
        const flash = { t: 9, next: 6, power: 0 }, right = new THREE.Vector3(), tmp = new THREE.Vector3();
        /** Lightning somewhere, or at a given spot { x, z }. */
        function strike(camera, target) {
            let a = Math.random() * 6.283, d = within(Math.random() < LIGHTNING.close ? LIGHTNING.away : LIGHTNING.far);
            const pos = [], idx = [];
            if (Math.random() < LIGHTNING.seen) {
                /* Most strokes are seen: somewhere in front of the camera. */
                camera.getWorldDirection(tmp);
                a = Math.atan2(tmp.z, tmp.x) + (Math.random() - 0.5) * LIGHTNING.aside;
            }
            let x = camera.position.x + Math.cos(a) * d, z = camera.position.z + Math.sin(a) * d;
            let joint = LIGHTNING.joint;   // metres between two bends; finer when it strikes close by
            if (target) {
                joint = LIGHTNING.aimed;
                x = target.x; z = target.z;
                a = Math.atan2(z - camera.position.z, x - camera.position.x);
                d = Math.max(20, Math.hypot(x - camera.position.x, z - camera.position.z));
            }
            right.set(-Math.sin(a), 0, Math.cos(a));
            function branch(s, y, end, width, depth) {
                const steps = Math.max(4, Math.round((y - end) / joint)), dy = (y - end) / steps, lean = (Math.random() - 0.5) * 0.6;
                /* The main stroke is pulled back a little at every joint, so that it
                   wanders on its way but ends at its spot. */
                const home = depth === 2 && target;
                for (let k = 0; k <= steps; k++) {
                    const w = width * (1 - 0.55 * k / steps), n = pos.length / 3;
                    pos.push(x + right.x * (s - w), y, z + right.z * (s - w), x + right.x * (s + w), y, z + right.z * (s + w));
                    if (k < steps) {
                        idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
                    }
                    if (depth && k > 2 && k < steps - 2 && Math.random() < 0.16 * joint / LIGHTNING.joint) {
                        branch(s, y, y - (y - end) * (0.2 + Math.random() * 0.35), w * 0.45, depth - 1);
                    }
                    s += ((Math.random() - 0.5) * 34 + (home ? 0 : lean * 14)) * joint / LIGHTNING.joint; y -= dy;
                    if (home) {
                        s -= s / Math.max(1, steps - k);
                    }
                }
            }
            branch(0, LIGHTNING.high, Math.max(0, options.ground(x, z)), Math.max(0.12, 0.0016 * d), 2);
            bolt.geometry.dispose();
            bolt.geometry = new THREE.BufferGeometry();
            bolt.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
            bolt.geometry.setIndex(idx);
            flash.t = 0; flash.power = 1.15 - d / 2600;
            if (options.thunder) {
                options.thunder(d / LIGHTNING.sound, flash.power);
            }
        }

        const center = uniforms.uCenter.value;
        let clock = 0;
        return {
            group: group, uniforms: uniforms, strike: strike,
            /** Brightness of the current flash, 0..1. */
            flash: 0,
            /** hut: { x, z, w, d, rot, top } above the player or null. */
            update: function (dt, state, camera, light, hut) {
                const k = state.rain, snowShare = state.snow || 0;
                clock += dt;
                uniforms.uTime.value = clock % 4000;
                /* state.rain is the precipitation amount; state.snow says how
                   much of it falls as snow up on the peak instead of rain. */
                uniforms.uRain.value = k * (1 - snowShare);
                uniforms.uSnow.value = k * snowShare;
                const blow = state.wind + (state.gust || 0) * VIEW.blow.gust, drift = uniforms.uDrift.value;
                const { east, south } = VIEW.blow;
                uniforms.uWind.value.set(east[0] + blow * east[1], south[0] + blow * south[1]);
                /* Summed up, so that the drops do not jump when the wind changes. */
                drift.addScaledVector(uniforms.uWind.value, dt);
                drift.set(drift.x % BOX, drift.y % BOX);
                uniforms.uLight.value.copy(light);
                center.copy(camera.position);
                uniforms.uPixel.value = 0.75 * Math.tan(camera.fov * Math.PI / 360) / (options.height ? options.height() : 800) * 1.2;
                if (hut) {
                    uniforms.uRoof.value.set(hut.x, hut.z, hut.w, hut.d);
                    uniforms.uRoofTurn.value.set(Math.sin(hut.rot), Math.cos(hut.rot), hut.top);
                } else {
                    uniforms.uRoof.value.z = 0;
                }
                rain.visible = splash.visible = k * (1 - snowShare) > 0.02;
                snow.visible = k * snowShare > 0.02;
                if (splash.visible) {
                    for (let i = 0; i < HITS; i++) {
                        const h = hits[i];
                        h.age += dt / h.life;
                        if (h.age >= 1 && i < HITS * Math.min(1, 0.25 + k)) {
                            /* Denser close to the camera's view, sparse further out. */
                            camera.getWorldDirection(tmp);
                            const a = Math.atan2(tmp.z, tmp.x) + (Math.random() - 0.5) * 2.4, r = within(VIEW.away, Math.pow(Math.random(), 0.8));
                            const x = camera.position.x + Math.cos(a) * r, z = camera.position.z + Math.sin(a) * r;
                            const y = options.ground(x, z), w = options.water(x, z), ring = w > y + 0.03, hit = ring ? VIEW.ring : VIEW.splash;
                            h.age = Math.random() * 0.15; h.life = hit.lasts;
                            if (hut && Math.abs((x - hut.x) * Math.cos(hut.rot) - (z - hut.z) * Math.sin(hut.rot)) < hut.w &&
                  Math.abs((x - hut.x) * Math.sin(hut.rot) + (z - hut.z) * Math.cos(hut.rot)) < hut.d) {
                                h.age = 1;
                            }
                            place.setXYZ(i, x, ring ? w : y, z);
                            look.setXY(i, ring ? 1 : 0, within(hit.size));
                        }
                        place.setW(i, Math.min(h.age, 1));
                    }
                    place.needsUpdate = look.needsUpdate = true;
                }
                /* Thunderstorm: a stroke every few seconds, flickering. */
                flash.t += dt;
                if (state.storm > LIGHTNING.storm) {
                    flash.next -= dt;
                    if (flash.next <= 0) {
                        flash.next = within(LIGHTNING.every); strike(camera);
                    }
                }
                const f = flash.t, glow = f > 0.6 ? 0 : Math.exp(-f * 9) + (f > 0.11 ? 0.8 * Math.exp(-(f - 0.11) * 11) : 0) + (f > 0.24 ? 0.4 * Math.exp(-(f - 0.24) * 12) : 0);
                this.flash = clamp(glow, 0, 1) * flash.power;
                bolt.visible = f < 0.45;
                bolt.material.opacity = clamp(glow, 0, 1);
            }
        };
    }

    WeatherModel.KINDS = KINDS;
    InselAdventure.WeatherModel = WeatherModel;
    InselAdventure.WindRules = WindRules;
    InselAdventure.PrecipitationRules = PrecipitationRules;
    InselAdventure.Weather = { create: create, KINDS: KINDS };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { WeatherModel: WeatherModel, WindRules: WindRules, PrecipitationRules: PrecipitationRules, KINDS: KINDS };
    }
})(typeof window !== "undefined" ? window : globalThis);
