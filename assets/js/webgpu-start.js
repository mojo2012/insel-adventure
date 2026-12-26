/**
 * Insel Adventure - the way to the graphics card: WebGL, or WebGPU with ?renderer=webgpu.
 *
 * WebGPU is being built up next to the finished WebGL picture (docs/webgpu.md).
 * It needs its own build of Three.js, and getting hold of the graphics card
 * takes a moment, so the game starts only when that is done.
 *
 * The shaders stay in GLSL; webgpu-materials.js makes nodes of them.
 */
(function (global) {
  "use strict";
  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var wanted = /[?&]renderer=webgpu\b/.test(global.location ? global.location.search : "");

  /** The same address, asking for no renderer. */
  function withoutChoice(href) {
    var url = new URL(href);
    url.searchParams.delete("renderer");
    return url.href;
  }

  var WebGpu = {
    active: wanted,
    renderer: null,
    withoutChoice: withoutChoice,
    /** Loads the game: tag is the script element of game-app.js as text. */
    start: function (tag) {
      var doc = global.document;
      if (!wanted) { doc.write(tag); return; }
      var THREE = global.THREE;
      InselAdventure.WebGpuMaterials.fillGaps(THREE);
      var renderer = WebGpu.renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
      renderer.init().then(function () {
        /* Without WebGPU Three.js would imitate it with WebGL; our own WebGL picture is the better one. */
        if (!renderer.backend.isWebGPUBackend) { global.location.replace(withoutChoice(global.location.href)); return; }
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
