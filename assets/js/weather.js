/**
 * Insel Adventure - weather.
 *
 * WeatherModel derives the weather from the clock alone: the same hour of a
 * game always has the same weather, so nothing has to be saved. It is pure
 * and runs without Three.js. create() draws rain, splashes, rings on water
 * and lightning around the camera; light, clouds and wet surfaces are the
 * business of atmosphere.js, which gets the same state.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var MathUtils = InselAdventure.MathUtils, clamp = MathUtils.clamp, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  function hash(n, seed) {
    var h = Math.imul(n ^ (seed * 374761393), 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* cloud: cover of the sky; rain and fog: 0..1; wind: 0.15 breeze, 1 gale. */
  var KINDS = {
    clear:    { cloud: 0.00, rain: 0.00, wind: 0.18, fog: 0.00, storm: 0, label: "Heiter" },
    fair:     { cloud: 0.25, rain: 0.00, wind: 0.30, fog: 0.00, storm: 0, label: "Leicht bewölkt" },
    overcast: { cloud: 0.85, rain: 0.00, wind: 0.42, fog: 0.15, storm: 0, label: "Bedeckt" },
    mist:     { cloud: 0.55, rain: 0.00, wind: 0.08, fog: 1.00, storm: 0, label: "Nebel" },
    drizzle:  { cloud: 0.90, rain: 0.30, wind: 0.35, fog: 0.35, storm: 0, label: "Nieselregen" },
    rain:     { cloud: 1.00, rain: 0.70, wind: 0.55, fog: 0.40, storm: 0, label: "Regen" },
    storm:    { cloud: 1.00, rain: 1.00, wind: 1.00, fog: 0.45, storm: 1, label: "Gewitter" }
  };
  /* What may follow what, so that a storm never comes out of a blue sky. */
  var NEXT = {
    clear: ["clear", "fair", "fair", "fair"],
    fair: ["clear", "clear", "fair", "overcast", "overcast"],
    overcast: ["fair", "drizzle", "rain", "rain", "storm"],
    mist: ["clear", "fair"],
    drizzle: ["fair", "overcast", "rain"],
    rain: ["drizzle", "overcast", "fair", "storm"],
    storm: ["rain", "drizzle", "fair"]
  };
  var BLOCK = 3, CHANGE = 0.7;   // hours a weather lasts, hours a change takes

  class WeatherModel {
    constructor(seed) {
      this.seed = seed == null ? 7 : seed;
      /* The first two days show it all once: a fine morning and rain after
         noon, a thunderstorm on the second afternoon. */
      this.kinds = ["clear", "clear", "fair", "overcast", "rain", "fair", "clear", "clear",
        "fair", "clear", "fair", "fair", "overcast", "storm", "rain", "overcast"];
    }
    kindOf(block) {
      while (this.kinds.length <= block) {
        var i = this.kinds.length, r = hash(i, this.seed), list = NEXT[this.kinds[i - 1]];
        var kind = list[Math.floor(r * list.length)], hour = i * BLOCK % 24;
        /* Fog belongs to still early mornings. */
        if (hour === 6 && KINDS[kind].rain === 0 && hash(i, this.seed + 5) < 0.4) kind = "mist";
        this.kinds.push(kind);
      }
      return this.kinds[Math.max(0, block)];
    }
    /** Weather without wetness at an absolute game hour. */
    sky(hours) {
      var block = Math.max(0, Math.floor(hours / BLOCK)), into = hours - block * BLOCK;
      var now = this.kindOf(block), before = this.kindOf(Math.max(0, block - 1));
      var a = KINDS[before], b = KINDS[now], out = { kind: now, label: b.label };
      /* Clouds come before the rain and leave after it. */
      var early = smooth(0, CHANGE * 0.7, into), late = smooth(CHANGE * 0.4, CHANGE, into), rising = b.rain > a.rain;
      out.cloud = mix(a.cloud, b.cloud, rising ? early : smooth(0, CHANGE * 1.6, into));
      out.rain = mix(a.rain, b.rain, rising ? late : early);
      out.wind = mix(a.wind, b.wind, early);
      out.fog = mix(a.fog, b.fog, late);
      out.storm = mix(a.storm, b.storm, late);
      /* Showers come and go a little. */
      out.rain *= 0.82 + 0.18 * Math.sin(hours * 9.1 + 2 * Math.sin(hours * 3.7));
      return out;
    }
    at(hours) {
      var out = this.sky(hours), wet = 0, step = 0.25;
      /* Ground gets wet within minutes and needs about two hours to dry. */
      for (var h = hours - 3; h < hours - step / 2; h += step) {
        var rain = h < 0 ? 0 : this.sky(h).rain;
        wet = rain > 0.05 ? Math.min(1, wet + rain * step * 6) : Math.max(0, wet - step * 0.5);
      }
      out.wet = clamp(wet, 0, 1);
      return out;
    }
  }

  /** What a gale does to someone on foot. Directions are unit vectors { x, z }. */
  class WindRules {
    /** Gusts of a thunderstorm, 0..1: swelling, breaking off, with lulls between. */
    static gust(weather, seconds) {
      var storm = smooth(0.4, 0.9, weather.storm);
      if (!storm) return 0;
      var swell = 0.5 + 0.5 * Math.sin(seconds * 0.55 + 2.1 * Math.sin(seconds * 0.17));
      var flutter = 0.12 * Math.sin(seconds * 2.3 + Math.sin(seconds * 1.1));
      return storm * clamp(smooth(0.35, 0.95, swell) + flutter * swell, 0, 1);
    }
    /** Share of the wind that reaches someone; woods: 0 open .. 1 dense forest. */
    static exposure(place) {
      if (place.inside || place.diving) return 0;
      return (1 - 0.7 * clamp(place.woods, 0, 1)) * (place.swimming ? 0.5 : 1);
    }
    /** Factor of the walking speed; along: -1 against the wind .. 1 with it. */
    static pace(force, along) { return 1 + force * along * (along < 0 ? 0.42 : 0.18); }
    /** Metres per second the wind shoves; standing firm only a strong gust does. */
    static drift(force, walking) {
      return walking ? 1.1 * force : 0.5 * smooth(0.6, 1, force);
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
      var x = wind.x * way, z = wind.z * way;
      if (!gradient) return { x: x, z: z };
      var slope = Math.hypot(gradient.x, gradient.z);
      if (!slope) return { x: x, z: z };
      var upX = gradient.x / slope, upZ = gradient.z / slope;
      var uphill = x * upX + z * upZ;
      if (uphill <= 0) return { x: x, z: z };
      return { x: x - upX * uphill, z: z - upZ * uphill };
    }
  }

  /* ---------- Presentation ---------- */
  /**
   * options: quality, ground(x, z), water(x, z) surface height, flash(k),
   * thunder(delay, strength). Returns { group, update }.
   */
  function create(THREE, options) {
    var low = options.quality === "low", DROPS = low ? 1400 : options.quality === "high" ? 9000 : 5500;
    var BOX = 36, HEIGHT = 22, group = new THREE.Group();
    var uniforms = {
      uTime: { value: 0 }, uRain: { value: 0 }, uWind: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() },
      uCenter: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color(1, 1, 1) },
      /* Roof overhead: middle x/z, half width and depth; sin, cos, eaves. */
      uPixel: { value: 0.001 },   // half a pixel at one metre distance
      uRoof: { value: new THREE.Vector4(0, 0, 0, 0) }, uRoofTurn: { value: new THREE.Vector3(0, 1, 0) }
    };

    /* Rain: a box of falling streaks that travels with the camera. */
    var quad = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(DROPS * 4), i;
    quad.instanceCount = DROPS;
    quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    for (i = 0; i < DROPS * 4; i++) seeds[i] = hash(i, 91);
    quad.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
    var rain = new THREE.Mesh(quad, new THREE.ShaderMaterial({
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

    /* Drops bursting on the ground (kind 0) and rings on water (kind 1). */
    var HITS = low ? 90 : options.quality === "high" ? 420 : 260, hits = [];
    var card = new THREE.InstancedBufferGeometry();
    card.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    card.setIndex([0, 1, 2, 0, 2, 3]);
    var place = new THREE.InstancedBufferAttribute(new Float32Array(HITS * 4), 4), look = new THREE.InstancedBufferAttribute(new Float32Array(HITS * 2), 2);
    place.setUsage(THREE.DynamicDrawUsage); look.setUsage(THREE.DynamicDrawUsage);
    card.setAttribute("aPlace", place); card.setAttribute("aLook", look);
    card.instanceCount = HITS;
    for (i = 0; i < HITS; i++) hits.push({ age: Math.random(), life: 0.2 });
    var splash = new THREE.Mesh(card, new THREE.ShaderMaterial({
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
    var bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
      color: new THREE.Color(5, 5.6, 7), transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    bolt.frustumCulled = false; bolt.visible = false;
    group.add(bolt);
    var flash = { t: 9, next: 6, power: 0 }, right = new THREE.Vector3(), tmp = new THREE.Vector3();
    /** Lightning somewhere, or at a given spot { x, z }. */
    function strike(camera, target) {
      var a = Math.random() * 6.283, d = Math.random() < 0.25 ? 160 + Math.random() * 300 : 550 + Math.random() * 1500, pos = [], idx = [];
      if (Math.random() < 0.7) {
        /* Most strokes are seen: somewhere in front of the camera. */
        camera.getWorldDirection(tmp);
        a = Math.atan2(tmp.z, tmp.x) + (Math.random() - 0.5) * 1.1;
      }
      var x = camera.position.x + Math.cos(a) * d, z = camera.position.z + Math.sin(a) * d;
      var joint = 26;   // metres between two bends; finer when it strikes close by
      if (target) {
        joint = 7;
        x = target.x; z = target.z;
        a = Math.atan2(z - camera.position.z, x - camera.position.x);
        d = Math.max(20, Math.hypot(x - camera.position.x, z - camera.position.z));
      }
      right.set(-Math.sin(a), 0, Math.cos(a));
      function branch(s, y, end, width, depth) {
        var steps = Math.max(4, Math.round((y - end) / joint)), dy = (y - end) / steps, lean = (Math.random() - 0.5) * 0.6;
        /* The main stroke is pulled back a little at every joint, so that it
           wanders on its way but ends at its spot. */
        var home = depth === 2 && target;
        for (var k = 0; k <= steps; k++) {
          var w = width * (1 - 0.55 * k / steps), n = pos.length / 3;
          pos.push(x + right.x * (s - w), y, z + right.z * (s - w), x + right.x * (s + w), y, z + right.z * (s + w));
          if (k < steps) idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
          if (depth && k > 2 && k < steps - 2 && Math.random() < 0.16 * joint / 26) branch(s, y, y - (y - end) * (0.2 + Math.random() * 0.35), w * 0.45, depth - 1);
          s += ((Math.random() - 0.5) * 34 + (home ? 0 : lean * 14)) * joint / 26; y -= dy;
          if (home) s -= s / Math.max(1, steps - k);
        }
      }
      branch(0, 620, Math.max(0, options.ground(x, z)), Math.max(0.12, 0.0016 * d), 2);
      bolt.geometry.dispose();
      bolt.geometry = new THREE.BufferGeometry();
      bolt.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      bolt.geometry.setIndex(idx);
      flash.t = 0; flash.power = 1.15 - d / 2600;
      if (options.thunder) options.thunder(d / 343, flash.power);
    }

    var center = uniforms.uCenter.value, clock = 0;
    return {
      group: group, uniforms: uniforms, strike: strike,
      /** Brightness of the current flash, 0..1. */
      flash: 0,
      /** hut: { x, z, w, d, rot, top } above the player or null. */
      update: function (dt, state, camera, light, hut) {
        var k = state.rain;
        clock += dt;
        uniforms.uTime.value = clock % 4000;
        uniforms.uRain.value = k;
        var blow = state.wind + (state.gust || 0) * 0.7, drift = uniforms.uDrift.value;
        uniforms.uWind.value.set(1.2 + blow * 5.2, 0.4 + blow * 2.2);
        /* Summed up, so that the drops do not jump when the wind changes. */
        drift.addScaledVector(uniforms.uWind.value, dt);
        drift.set(drift.x % BOX, drift.y % BOX);
        uniforms.uLight.value.copy(light);
        center.copy(camera.position);
        uniforms.uPixel.value = 0.75 * Math.tan(camera.fov * Math.PI / 360) / (options.height ? options.height() : 800) * 1.2;
        if (hut) {
          uniforms.uRoof.value.set(hut.x, hut.z, hut.w, hut.d);
          uniforms.uRoofTurn.value.set(Math.sin(hut.rot), Math.cos(hut.rot), hut.top);
        } else uniforms.uRoof.value.z = 0;
        rain.visible = splash.visible = k > 0.02;
        if (splash.visible) {
          for (var i = 0; i < HITS; i++) {
            var h = hits[i];
            h.age += dt / h.life;
            if (h.age >= 1 && i < HITS * Math.min(1, 0.25 + k)) {
              /* Denser close to the camera's view, sparse further out. */
              camera.getWorldDirection(tmp);
              var a = Math.atan2(tmp.z, tmp.x) + (Math.random() - 0.5) * 2.4, r = 2 + Math.pow(Math.random(), 0.8) * 17;
              var x = camera.position.x + Math.cos(a) * r, z = camera.position.z + Math.sin(a) * r;
              var y = options.ground(x, z), w = options.water(x, z), ring = w > y + 0.03;
              h.age = Math.random() * 0.15; h.life = ring ? 0.55 : 0.2;
              if (hut && Math.abs((x - hut.x) * Math.cos(hut.rot) - (z - hut.z) * Math.sin(hut.rot)) < hut.w &&
                  Math.abs((x - hut.x) * Math.sin(hut.rot) + (z - hut.z) * Math.cos(hut.rot)) < hut.d) h.age = 1;
              place.setXYZ(i, x, ring ? w : y, z);
              look.setXY(i, ring ? 1 : 0, ring ? 0.10 + Math.random() * 0.12 : 0.05 + Math.random() * 0.05);
            }
            place.setW(i, Math.min(h.age, 1));
          }
          place.needsUpdate = look.needsUpdate = true;
        }
        /* Thunderstorm: a stroke every few seconds, flickering. */
        flash.t += dt;
        if (state.storm > 0.4) {
          flash.next -= dt;
          if (flash.next <= 0) { flash.next = 5 + Math.random() * 13; strike(camera); }
        }
        var f = flash.t, glow = f > 0.6 ? 0 : Math.exp(-f * 9) + (f > 0.11 ? 0.8 * Math.exp(-(f - 0.11) * 11) : 0) + (f > 0.24 ? 0.4 * Math.exp(-(f - 0.24) * 12) : 0);
        this.flash = clamp(glow, 0, 1) * flash.power;
        bolt.visible = f < 0.45;
        bolt.material.opacity = clamp(glow, 0, 1);
      }
    };
  }

  InselAdventure.WeatherModel = WeatherModel;
  InselAdventure.WindRules = WindRules;
  InselAdventure.Weather = { create: create, KINDS: KINDS };
  if (typeof module !== "undefined" && module.exports) module.exports = { WeatherModel: WeatherModel, WindRules: WindRules, KINDS: KINDS };
})(typeof globalThis !== "undefined" ? globalThis : this);
