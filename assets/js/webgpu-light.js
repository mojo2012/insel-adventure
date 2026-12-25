/**
 * Insel Adventure - haze, sky, grading and shadows for WebGPU.
 *
 * The same picture as in atmosphere.js, written as nodes (TSL) that Three.js
 * turns into WGSL. Numbers must stay the same in both until WebGL is dropped.
 * Atmosphere keeps computing the light of the day; this only draws with it.
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /** Node for four numbers of a Float32Array that changes from picture to picture. */
  function four(THREE, array, offset) {
    return THREE.TSL.uniform(new THREE.Vector4()).onFrameUpdate(function (_, self) { self.value.fromArray(array, offset || 0); });
  }
  /** Node for a classic uniform { value }. */
  function link(THREE, holder) {
    var v = holder.value;
    if (v && v.isTexture) return THREE.TSL.texture(v);
    return typeof v === "number" ? THREE.TSL.uniform(v).onFrameUpdate(function () { return holder.value; }) : THREE.TSL.uniform(v);
  }

  /** values: the arrays shared with atmosphere.js. */
  function create(THREE, values) {
    var T = THREE.TSL, Fn = T.Fn, vec2 = T.vec2, vec3 = T.vec3, vec4 = T.vec4, float = T.float, mix = T.mix, smoothstep = T.smoothstep, exp = T.exp, max = T.max;
    var a0 = four(THREE, values.atmos, 0), a1 = four(THREE, values.atmos, 4), a2 = four(THREE, values.atmos, 8), a3 = four(THREE, values.atmos, 12);

    /* ---------- Haze ---------- */
    var hazeColor = Fn(function (p) {
      var toSun = max(T.dot(p[0], a1.xyz), 0);
      return a0.rgb.add(a2.rgb.mul(a1.w).mul(toSun.pow(2).mul(0.25).add(toSun.pow(8).mul(0.75))));
    });
    var clearSky = Fn(function (p) {
      return mix(hazeColor(p[0]), a3.rgb, float(1).sub(exp(max(p[0].y, 0).mul(-4.2))));
    });
    var hazeAmount = Fn(function (p) {
      var from = p[0], ray = p[1];
      var a = max(from.y, 0).div(a2.w), k = max(ray.y.div(a2.w), a.negate().sub(0.2)).toVar();
      var thin = exp(a.negate()).mul(T.select(k.abs().lessThan(0.001), float(1), float(1).sub(exp(k.negate())).div(k)));
      return float(1).sub(exp(ray.length().mul(a0.w).pow(1.3).mul(thin.clamp(0, 1)).negate()));
    });
    /** Colour of a thing seen through the air between it and the eye. */
    var throughAir = Fn(function (p) {
      var ray = T.positionWorld.sub(T.cameraPosition).toVar(), dir = ray.normalize().toVar();
      var c = mix(p[0].rgb, hazeColor(dir), hazeAmount(T.cameraPosition, ray)).toVar();
      T.If(a3.w.greaterThan(0), function () {
        var veil = float(1).sub(exp(ray.length().mul(a3.w).pow(3.5).mul(-4.5)));
        c.assign(mix(c, clearSky(dir), veil));
      });
      return vec4(c, p[0].a);
    });

    /* ---------- Sky ---------- */
    var hash = Fn(function (p) {
      var q = T.fract(vec3(p[0].x, p[0].y, p[0].x).mul(0.1031)).toVar();
      q.addAssign(T.dot(q, q.yzx.add(33.33)));
      return T.fract(q.x.add(q.y).mul(q.z));
    });
    var noise = Fn(function (p) {
      var i = T.floor(p[0]).toVar(), f = T.fract(p[0]).toVar();
      f.assign(f.mul(f).mul(float(3).sub(f.mul(2))));
      return mix(mix(hash(i), hash(i.add(vec2(1, 0))), f.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), f.x), f.y);
    });
    function cloud(octaves, residue) {
      return Fn(function (args) {
        var p = args[0].toVar();
        p.addAssign(vec2(noise(p.mul(0.9).add(5.1)), noise(p.mul(0.9).add(9.7))).mul(0.35));
        var v = float(0).toVar(), a = 0.5;
        for (var i = 0; i < octaves; i++) {
          v.addAssign(noise(p).mul(a));
          p.assign(vec2(p.x.mul(1.6).sub(p.y.mul(1.2)), p.x.mul(1.2).add(p.y.mul(1.6))).add(3.7));
          a *= 0.5;
        }
        return v.add(a - residue).add(noise(p.mul(0.02)).mul(0.10));
      });
    }
    /** u: uniforms of the sky in atmosphere.js, detail: { OCTAVES, RESIDUE }. */
    function skyMaterial(u, detail) {
      var top = link(THREE, u.uTop), sunColor = link(THREE, u.uSunColor), moonDir = link(THREE, u.uMoonDir), light = link(THREE, u.uCloudLight), shade = link(THREE, u.uCloudShade);
      /* The disc of the sun is left out while the surroundings are photographed. */
      var time = link(THREE, u.uTime), night = link(THREE, u.uNight), cover = link(THREE, u.uCover), discs = T.uniform(1).onRenderUpdate(function () { return u.uDiscs.value; });
      var full = cloud(detail.OCTAVES, Number(detail.RESIDUE)), coarse = cloud(4, Number(detail.RESIDUE));
      var material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
      material.vertexNode = T.modelViewProjection.xyww;
      material.colorNode = Fn(function () {
        var dir = T.positionLocal.normalize().toVar(), up = max(dir.y, 0);
        var col = mix(hazeColor(dir), top, float(1).sub(exp(up.mul(-4.2)))).toVar();
        var toSun = max(T.dot(dir, a1.xyz), 0).toVar();
        col.addAssign(sunColor.mul(toSun.pow(24).mul(0.05).add(toSun.pow(300).mul(0.22))));
        col.addAssign(sunColor.mul(discs).mul(14).mul(smoothstep(0.99955, 0.99975, toSun)));
        var toMoon = max(T.dot(dir, moonDir), 0).toVar();
        var moon = smoothstep(0.99970, 0.99982, toMoon).mul(noise(dir.xy.mul(160)).mul(0.25).add(0.75));
        col.addAssign(vec3(0.75, 0.83, 1).mul(night).mul(cover.oneMinus()).mul(moon.mul(1.6).mul(discs).add(toMoon.pow(200).mul(0.05)).add(toMoon.pow(12).mul(0.02))));
        T.If(dir.y.greaterThan(0.02).and(cover.lessThan(0.9)), function () {
          var s = dir.xz.div(dir.y.add(0.16));
          var w = vec2(s.x.mul(0.8).add(s.y.mul(0.6)), s.y.mul(0.8).sub(s.x.mul(0.6))).add(time.mul(0.0012)).toVar();
          var veil = noise(w.mul(vec2(1.1, 5)).add(noise(w.mul(1.3)).mul(2))).mul(0.6).add(noise(w.mul(vec2(3.1, 17)).add(noise(w.mul(2.1)).mul(3))).mul(0.4));
          col.assign(mix(col, light, smoothstep(0.42, 0.95, veil).mul(0.42).mul(smoothstep(0.35, 0.7, noise(w.mul(0.6).add(4)))).mul(smoothstep(0.02, 0.3, dir.y)).mul(cover.oneMinus())));
        });
        T.If(dir.y.greaterThan(0.015), function () {
          var p = dir.xz.div(dir.y.add(0.12)).mul(1.7).add(vec2(0.0060, 0.0024).mul(time)).toVar();
          var thick = full(p).toVar(), d = smoothstep(float(0.61).sub(cover.mul(0.55)), float(0.77).sub(cover.mul(0.31)), thick).toVar();
          T.If(d.greaterThan(0.001), function () {
            var open = thick.sub(coarse(p.add(a1.xz.add(0.001).normalize().mul(0.11))));
            var c = mix(light, shade, float(0.36).sub(open.mul(3.4)).add(thick.sub(0.62).mul(1.5)).clamp(0, 1)).toVar();
            c.addAssign(sunColor.mul(0.35).mul(toSun.pow(10)).mul(d.oneMinus()));
            col.assign(mix(col, c, d.mul(mix(0.88, 1, cover)).mul(smoothstep(0.015, 0.22, dir.y))));
          });
        });
        T.If(a3.w.greaterThan(0), function () { col.assign(mix(col, clearSky(dir), smoothstep(0.34, 0.06, dir.y))); });
        return vec4(col, 1);
      })();
      return material;
    }

    /* ---------- Grading ---------- */
    var filmGrade = Fn(function (p) {
      var c = p[0].toVar(), weights = vec3(0.2126, 0.7152, 0.0722);
      c.addAssign(max(0, c.g.sub(max(c.r, c.b))).mul(vec3(0.28, -0.24, 0.07)));
      c.assign(mix(vec3(T.dot(c, weights)), c, 0.80));
      c.divAssign(0.6);
      c.assign(vec3(T.dot(c, vec3(0.59719, 0.35458, 0.04823)), T.dot(c, vec3(0.07600, 0.90834, 0.01566)), T.dot(c, vec3(0.02840, 0.13383, 0.83777))));
      c.assign(c.mul(c.add(0.0245786)).sub(0.000090537).div(c.mul(c.mul(0.983729).add(0.4329510)).add(0.238081)));
      c.assign(vec3(T.dot(c, vec3(1.60475, -0.53108, -0.07367)), T.dot(c, vec3(-0.10208, 1.10813, -0.00605)), T.dot(c, vec3(-0.00327, -0.07276, 1.07602))).clamp(0, 1));
      return c.mul(mix(vec3(0.95, 0.99, 1.07), vec3(1.035, 1, 0.94), smoothstep(0.02, 0.5, T.dot(c, weights)))).clamp(0, 1);
    });

    return { hazeColor: hazeColor, clearSky: clearSky, throughAir: throughAir, noise: noise, skyMaterial: skyMaterial, filmGrade: filmGrade };
  }

  /** Draws the scene into its own picture and grades it; replaces the passes of atmosphere.js. */
  class View {
    constructor(THREE, renderer, scene, light, options) {
      this.THREE = THREE; this.renderer = renderer; this.scene = scene; this.light = light; this.options = options;
      renderer.toneMapping = THREE.NoToneMapping;
    }
    build(camera) {
      var T = this.THREE.TSL, options = this.options, light = this.light;
      this.pass = T.pass(this.scene, camera, { samples: options.samples });
      this.exposure = T.uniform(1);
      var q = T.screenUV.sub(0.5), c = this.pass.getTextureNode("output").rgb;
      var graded = light.filmGrade(c.mul(this.exposure).mul(T.dot(q, q).mul(0.42).oneMinus()));
      this.pipeline = new this.THREE.RenderPipeline(this.renderer, T.vec4(T.sRGBTransferOETF(graded), 1));
      this.pipeline.outputColorTransform = false;   // graded and encoded here
    }
    render(camera, share, exposure) {
      if (!this.pipeline) this.build(camera);
      this.exposure.value = exposure;
      this.pass.setResolutionScale(share);
      this.pipeline.render();
    }
  }

  /** The shadow map as Three.js draws it: everything, every time. sun-shadow.js will follow. */
  class Shadow {
    constructor(THREE, sun) {
      this.sun = sun; this.due = true; this.figure = null; this.mode = "whole";
      this.wanted = { position: new THREE.Vector3(0, 330, 0), target: new THREE.Vector3() };
      sun.shadow.autoUpdate = false;
    }
    update() {
      if (!this.due) return;
      this.sun.position.copy(this.wanted.position); this.sun.target.position.copy(this.wanted.target);
      this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
      this.sun.shadow.needsUpdate = true;
    }
  }

  InselAdventure.WebGpuLight = { create: create, View: View, Shadow: Shadow, four: four, link: link };
})(typeof window !== "undefined" ? window : globalThis);
