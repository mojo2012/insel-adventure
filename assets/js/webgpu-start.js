/**
 * Insel Adventure - the way to the graphics card: WebGL, or WebGPU with ?renderer=webgpu.
 *
 * WebGPU is being built up next to the finished WebGL picture (docs/webgpu.md).
 * It needs its own build of Three.js, and getting hold of the graphics card
 * takes a moment, so the game starts only when that is done.
 *
 * Shaders in GLSL do not run there. A material whose shader has not moved yet
 * stays invisible (ShaderMaterial) or plain (onBeforeCompile); WebGpu.missing
 * lists the first kind.
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var wanted = /[?&]renderer=webgpu\b/.test(global.location ? global.location.search : "");

  /** Stand-ins for what only the WebGL build of Three.js has. */
  function fillGaps(THREE, missing) {
    THREE.WebGLRenderTarget = THREE.RenderTarget;
    THREE.UniformsUtils = {
      merge: function (list) { return Object.assign.apply(null, [{}].concat(list.map(THREE.UniformsUtils.clone))); },
      clone: function (from) {
        var to = {};
        Object.keys(from).forEach(function (k) { var v = from[k].value; to[k] = { value: v && v.clone && !v.isTexture ? v.clone() : v }; });
        return to;
      }
    };
    THREE.UniformsLib = { fog: {}, lights: {} };
    THREE.ShaderMaterial = class extends THREE.MeshBasicNodeMaterial {
      constructor(options) {
        super();
        var own = Object.assign({}, options), self = this;
        ["uniforms", "defines", "vertexShader", "fragmentShader"].forEach(function (k) { self[k] = own[k] || {}; delete own[k]; });
        ["lights", "extensions", "glslVersion"].forEach(function (k) { delete own[k]; });
        this.setValues(own);
        this.visible = false;
        missing.push(this);
      }
    };
  }

  var WebGpu = {
    active: wanted,
    renderer: null,
    missing: [],
    /** Loads the game: tag is the script element of game-app.js as text. */
    start: function (tag) {
      var doc = global.document;
      if (!wanted) { doc.write(tag); return; }
      var THREE = global.THREE;
      fillGaps(THREE, WebGpu.missing);
      var renderer = WebGpu.renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, forceWebGL: /[?&]backend=webgl\b/.test(global.location.search) });
      renderer.init().then(function () {
        var script = doc.createElement("script");
        script.src = /src="([^"]+)"/.exec(tag)[1];
        doc.body.appendChild(script);
      }, function (error) {
        var box = doc.getElementById("errBox");
        box.textContent = "WebGPU ließ sich nicht starten: " + error.message;
        box.style.display = "block";
      });
    }
  };
  InselAdventure.WebGpu = WebGpu;
  if (typeof module !== "undefined" && module.exports) module.exports = WebGpu;
})(typeof window !== "undefined" ? window : globalThis);
