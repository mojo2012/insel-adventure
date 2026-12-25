/**
 * Insel Adventure - photo scans of ground, rock and bark.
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

  function pixels(url, size) {
    return new Promise(function (resolve, reject) {
      var image = new global.Image();
      image.onload = function () {
        try {
          var canvas = global.document.createElement("canvas");
          canvas.width = canvas.height = size;
          var ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(image, 0, 0, size, size);
          resolve(ctx.getImageData(0, 0, size, size).data);
        } catch (e) { reject(e); }
      };
      image.onerror = function () { reject(new Error("scan")); };
      image.src = url;
    });
  }
  /** Resolves to { size, meadow, litter, sand, gravel, bark, barkHeight, rock, rockMask } or null. */
  function load(size) {
    var data = InselAdventure.PhotoTextureData;
    if (!data) return Promise.resolve(null);
    var names = Object.keys(data);
    return Promise.all(names.map(function (name) {
      return Promise.all(data[name].map(function (url) { return pixels(url, size); }));
    })).then(function (pairs) {
      var out = { size: size };
      names.forEach(function (name, i) { out[name] = combine(pairs[i][0], pairs[i][1], name === "rock" ? 2 : 0); });
      out.rockMask = rockMask(pairs[names.indexOf("rock")][1], size);
      out.barkHeight = new Uint8Array(pairs[names.indexOf("bark")][1]);
      for (var i = 3; i < out.bark.length; i += 4) out.bark[i] = 255;
      InselAdventure.PhotoTextureData = null;   // several megabytes of text
      return out;
    }).catch(function () { return null; });
  }

  InselAdventure.PhotoScans = { load: load, combine: combine, rockMask: rockMask };
  if (typeof module !== "undefined" && module.exports) module.exports = InselAdventure.PhotoScans;
})(typeof window !== "undefined" ? window : globalThis);
