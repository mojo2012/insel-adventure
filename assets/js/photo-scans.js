/**
 * Insel Adventure - photo scans of ground, rock, bark and leaves.
 *
 * photo-textures.js holds the pictures inside a script, because a page opened
 * straight from disk may not read image files into WebGL. PhotoScans.load
 * unpacks them into plain pixels before the island is built. Without them
 * (not there, or the browser cannot read them) the painted textures of
 * nature-models.js and ground-cover.js take their place.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});

  /** Colour (RGB) and height or relief picture to one RGBA array, height in alpha. */
  function combine(colour, relief, channel) {
    var out = new Uint8Array(colour.length);
    for (var i = 0; i < out.length; i += 4) {
      out[i] = colour[i]; out[i + 1] = colour[i + 1]; out[i + 2] = colour[i + 2];
      out[i + 3] = relief[i + channel];
    }
    return out;
  }
  /**
   * Rock mask: moss and lichen from the relief picture, then the slope of its
   * height (blue) around 0.5. Slopes stay the same whatever the resolution.
   */
  function rockMask(relief, size) {
    var out = new Uint8Array(relief.length), steep = 1.7 * size / 512;
    function height(x, y) { return relief[(((y + size) % size) * size + (x + size) % size) * 4 + 2] / 255; }
    function pack(slope) { return Math.max(0, Math.min(255, Math.round(255 * (0.5 - slope * steep)))); }
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var i = (y * size + x) * 4;
        out[i] = relief[i]; out[i + 1] = relief[i + 1];
        out[i + 2] = pack(height(x + 1, y) - height(x - 1, y));
        out[i + 3] = pack(height(x, y + 1) - height(x, y - 1));
      }
    }
    return out;
  }

  /* Leaves on the sheet, tip on top: x, y, width, height. See the bake script. */
  var LEAVES = {
    fern: [[0, 0, 128, 640], [128, 0, 128, 640], [256, 0, 128, 640]],
    fir: [[384, 0, 320, 320], [704, 0, 320, 320], [384, 320, 320, 320], [704, 320, 320, 320]],
    broad: [[0, 640, 96, 192], [96, 640, 96, 192], [192, 640, 96, 192], [288, 640, 96, 192]],
    birch: [[0, 832, 128, 192], [128, 832, 128, 192], [256, 832, 128, 192]],
    willow: [[384, 640, 64, 384], [448, 640, 64, 384]],
    dock: [[512, 640, 128, 384], [640, 640, 128, 384]]
  };
  /** Where a leaf lies in a texture of the sheet, v = 0 at the stalk: [u0, u1, v at stalk, v at tip]. */
  function leafUv(kind, index) {
    var c = LEAVES[kind][index % LEAVES[kind].length];
    return [c[0] / 1024, (c[0] + c[2]) / 1024, (c[1] + c[3] - 1) / 1024, (c[1] + 1) / 1024];
  }
  /** Draws photographed leaves in any colour on a canvas; sheet: canvas of the leaves. */
  function LeafStamps(sheet) { this.sheet = sheet; this.tinted = {}; }
  /** Stalk at x, y; angle and hue in the units of the canvas, light in percent. */
  LeafStamps.prototype.draw = function (ctx, kind, index, x, y, angle, len, hue, sat, light) {
    var c = LEAVES[kind][index % LEAVES[kind].length], h = Math.round(hue / 5) * 5, l = Math.max(2, Math.round(light / 3) * 3), s = Math.round(sat / 8) * 8;
    var key = [kind, index % LEAVES[kind].length, h, s, l].join(), leaf = this.tinted[key];
    if (!leaf) {
      leaf = this.tinted[key] = global.document.createElement("canvas");
      var shrink = kind === "fir" ? 1 : 0.5;
      leaf.width = c[2] * shrink; leaf.height = c[3] * shrink;
      var g = leaf.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(this.sheet, c[0], c[1], c[2], c[3], 0, 0, leaf.width, leaf.height);
      g.globalCompositeOperation = "multiply";
      g.fillStyle = "hsl(" + h + "," + s + "%," + l / 0.6 + "%)";   // the leaves are 0.6 bright
      g.fillRect(0, 0, leaf.width, leaf.height);
      g.globalCompositeOperation = "destination-in";
      g.drawImage(this.sheet, c[0], c[1], c[2], c[3], 0, 0, leaf.width, leaf.height);
    }
    var wide = len * c[2] / c[3];
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2);
    ctx.drawImage(leaf, -wide / 2, -len, wide, len);
    ctx.restore();
  };

  function draw(url, size) {
    return new Promise(function (resolve, reject) {
      var image = new global.Image();
      image.onload = function () {
        try {
          var canvas = global.document.createElement("canvas");
          canvas.width = canvas.height = size;
          var ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(image, 0, 0, size, size);
          resolve(canvas);
        } catch (e) { reject(e); }
      };
      image.onerror = function () { reject(new Error("scan")); };
      image.src = url;
    });
  }
  function pixels(url, size) {
    return draw(url, size).then(function (canvas) { return canvas.getContext("2d").getImageData(0, 0, size, size).data; });
  }
  /** Resolves to { size, leaves (LeafStamps), meadow, litter, sand, gravel, bark, barkHeight, rock, rockMask } or null. */
  function load(size) {
    var data = InselAdventure.PhotoTextureData;
    if (!data) return Promise.resolve(null);
    var names = Object.keys(data).filter(function (name) { return name !== "leaves"; }), sheet = null;
    return draw(data.leaves[0], 1024).then(function (canvas) {
      sheet = canvas;
      return Promise.all(names.map(function (name) {
        return Promise.all(data[name].map(function (url) { return pixels(url, size); }));
      }));
    }).then(function (pairs) {
      var out = { size: size, leaves: new LeafStamps(sheet) };
      names.forEach(function (name, i) { out[name] = combine(pairs[i][0], pairs[i][1], name === "rock" ? 2 : 0); });
      out.rockMask = rockMask(pairs[names.indexOf("rock")][1], size);
      out.barkHeight = new Uint8Array(pairs[names.indexOf("bark")][1]);
      for (var i = 3; i < out.bark.length; i += 4) out.bark[i] = 255;
      InselAdventure.PhotoTextureData = null;   // several megabytes of text
      return out;
    }).catch(function () { return null; });
  }

  InselAdventure.PhotoScans = { load: load, leafUv: leafUv, LeafStamps: LeafStamps, combine: combine, rockMask: rockMask };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PhotoScans;
})(typeof window !== "undefined" ? window : globalThis);
