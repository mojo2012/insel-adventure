/**
 * Insel Adventure - tree and rock models.
 *
 * Builds the shared unit parts that the instanced world is made of: leafy
 * crowns and pine crowns from leaf-cluster cards, flat stand-ins of the same
 * crowns for the distance, sculpted rocks, and their procedural textures.
 * Every part keeps the unit size game-app.js places and scales: crowns have
 * radius 1 around the origin, pines stand on y = 0 with base radius 1, rocks
 * have a mean radius of about 1.
 */
(function (global) {
  "use strict";

  var InselAdventure = global.InselAdventure || (global.InselAdventure = {});
  var randomSource = InselAdventure.SeededRandom.source;
  var MeshTools = InselAdventure.MeshTools, MathUtils = InselAdventure.MathUtils, clamp01 = MathUtils.clamp01, mix = MathUtils.lerp, smooth = MathUtils.smooth;

  function hash(x, y, s) {
    var n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974634211);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  /** Value noise that repeats after px, py lattice cells. */
  function tileNoise(x, y, px, py, seed) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    return mix(mix(hash(x0, y0, seed), hash(x1, y0, seed), fx),
      mix(hash(x0, y1, seed), hash(x1, y1, seed), fx), fy);
  }
  function tileFbm(u, v, px, py, octaves, seed) {
    var sum = 0, amp = 0.5;
    for (var o = 0; o < octaves; o++) {
      sum += amp * tileNoise(u * px, v * py, px, py, seed + o);
      px *= 2; py *= 2; amp *= 0.5;
    }
    return sum / (1 - amp * 2);
  }

  /* ---------- Textures ---------- */
  function dataTexture(THREE, data, w, h, srgb, anisotropy) {
    var t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy || 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  /** Give see-through pixels the mean colour, else edges get dark halos. */
  function fillTransparent(data) {
    var r = 0, g = 0, b = 0, n = 0, i;
    for (i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 200) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    }
    for (i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 60) { data[i] = r / n; data[i + 1] = g / n; data[i + 2] = b / n; }
    }
  }

  function drawLeaf(ctx, x, y, angle, len, width, hue, sat, light) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (var side = -1; side <= 1; side += 2) {
      ctx.fillStyle = "hsl(" + hue + "," + sat + "%," + (light + side * 3) + "%)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.25, side * width, len * 0.7, side * width * 0.8, len, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "hsl(" + (hue - 12) + "," + sat + "%," + (light + 9) + "%)";
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.85, 0); ctx.stroke();
    ctx.restore();
  }
  /**
   * 2 x 2 atlas: two leaf sprays, dense foliage for crown cores, and one
   * needle branch whose base lies at v = 0.
   */
  function foliageAtlas(THREE, stamps) {
    var cell = 512, cv = global.document.createElement("canvas");
    cv.width = cv.height = cell * 2;
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    var r = randomSource(41207);
    ctx.lineCap = "round";
    function leafAt(x, y, a, depth, size) {
      if (stamps) {
        /* Photographed leaves are broader: fewer of them leave the same gaps. */
        if (y < cell && r() < 0.40) return;
        stamps.draw(ctx, "broad", Math.floor(r() * 4), x, y, a, size * (0.80 + r() * 0.40), 74 + r() * 20 + (1 - depth) * 8, 28 + r() * 16, 12 + depth * 20 + r() * 11);
        return;
      }
      drawLeaf(ctx, x, y, a, size * (0.8 + r() * 0.45), size * (0.27 + r() * 0.09),
        76 + r() * 24 + (1 - depth) * 10, 34 + r() * 16, 14 + depth * 22 + r() * 11);
    }
    /**
     * A bough that grows from the edge v = 0 and forks into leafy twigs. Its
     * outline is ragged and open, so crowns end in leaves and not in discs.
     */
    function spray(ox, oy, turn) {
      /* Lobed outline: 1 at the rim. */
      function reach(x, y) {
        var dx = (x - ox - cell * 0.5) / cell, dy = (y - oy - cell * 0.47) / cell, a = Math.atan2(dy, dx);
        return Math.hypot(dx, dy) / (0.335 + 0.055 * Math.sin(a * 5 + turn) + 0.035 * Math.sin(a * 9 - turn * 2));
      }
      function twig(x, y, dir, len, depth, thick, forks) {
        var steps = Math.max(4, Math.round(len / 19)), bend = (r() - 0.5) * 0.8, step = len / steps;
        for (var s = 1; s <= steps; s++) {
          var a = dir + bend * s / steps, nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step, f = s / steps;
          if (ny > oy + cell * 0.3 && reach(nx, ny) > 1) return;
          /* Nothing may reach the edge of the card: it would show as a straight line. */
          if (stamps && Math.abs(nx - ox - cell * 0.5) > cell * 0.10 + (ny - oy) * 1.1) return;
          if (depth < 0.9) {
            ctx.strokeStyle = "hsl(40,26%," + (13 + depth * 8) + "%)";
            ctx.lineWidth = thick * (1 - f * 0.75) + 0.8;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
          }
          x = nx; y = ny;
          var side = s % 2 ? 1 : -1;
          if (forks && f > 0.08 && f < 0.94) twig(x, y, a + side * (0.6 + r() * 0.5), len * (0.60 - f * 0.32) * (0.8 + r() * 0.4), depth, thick * 0.5, 0);
          else for (var k = -1; k <= 1; k += 2) if (r() > 0.18 + depth * 0.22) leafAt(x, y, a + k * (0.5 + r() * 0.8), depth, 38);
        }
        leafAt(x, y, dir + bend, depth, 42);
      }
      ctx.save();
      ctx.beginPath(); ctx.rect(ox + 4, oy, cell - 8, cell - 4); ctx.clip();
      /* Three layers: dark leaves behind, sunlit ones in front. */
      for (var layer = 0; layer < 3; layer++) {
        for (var b = -1; b <= 1; b++) {
          twig(ox + cell * 0.5, oy + 2, Math.PI / 2 - b * (0.52 + r() * 0.2) + (r() - 0.5) * 0.25,
            cell * (b ? 0.70 : 0.84) * (0.94 + r() * 0.12), layer / 2, 6, 1);
        }
      }
      ctx.restore();
    }
    spray(0, 0, 0.7);
    spray(cell, 0, 3.1);
    /* Dense foliage, dark, for the inside of crowns. */
    ctx.save();
    ctx.beginPath(); ctx.rect(0, cell, cell, cell); ctx.clip();
    ctx.fillStyle = "hsl(96,34%,11%)"; ctx.fillRect(0, cell, cell, cell);
    for (var i = 0; i < 1500; i++) leafAt(r() * cell, cell + r() * cell, r() * 6.283, i / 1500 * 0.75, 40);
    ctx.restore();
    /* Needle branch: flat side twigs with gaps between them, fresh pale tips. */
    function needles(x0, y0, x1, y1, len, light) {
      var dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      ctx.strokeStyle = "hsl(28,28%,18%)"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      for (var d = 0; d < l; d += 2.3) {
        for (var side = -1; side <= 1; side += 2) {
          var f = d / l, na = a + side * (0.62 + r() * 0.35) * (1 - f * 0.5), nl = len * (0.75 + r() * 0.4) * (1 - 0.35 * f);
          var sx = x0 + dx * f, sy = y0 + dy * f, tip = smooth(0.70, 1, f);
          ctx.strokeStyle = "hsl(" + (118 + r() * 26 - tip * 30) + "," + (24 + r() * 14 + tip * 8) + "%," + (light + r() * 12 + tip * 9) + "%)";
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(sx, sy);
          ctx.lineTo(sx + Math.cos(na) * nl, sy + Math.sin(na) * nl); ctx.stroke();
        }
      }
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(cell + 6, cell, cell - 12, cell - 8); ctx.clip();
    var cx = cell * 1.5, top = cell + 2;
    if (stamps) {
      /* Photographed twigs, the shaded ones behind. */
      for (var deep = 0; deep < 3; deep++) {
        for (var n = 0; n < 9; n++) {
          var nf = (n + 0.2 + deep * 0.3) / 9.4, ny = top + nf * (cell - 120);
          var nl = cell * 0.56 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + nf * 0.72)), 0.7) * (0.85 + r() * 0.3);
          for (var ns = -1; ns <= 1; ns += 2) {
            stamps.draw(ctx, "fir", Math.floor(r() * 4), cx, ny, Math.PI / 2 - ns * (0.95 - nf * 0.35 + (r() - 0.5) * 0.3), nl, 96 + r() * 20, 24 + r() * 10, 13 + deep * 7 + r() * 5);
          }
        }
      }
      for (n = 0; n < 4; n++) stamps.draw(ctx, "fir", n, cx, top + n * cell * 0.21, Math.PI / 2 + (r() - 0.5) * 0.2, cell * 0.36, 92, 30, 30);
    } else for (var pass = 0; pass < 2; pass++) {
      var pairs = 11 - pass;
      for (var k = 0; k < pairs; k++) {
        var f = (k + 0.3 + pass * 0.4 + r() * 0.25) / pairs, by = top + f * (cell - 90);
        /* Longest twigs in the first half, pointed tip. */
        var tl = cell * 0.47 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.20 + f * 0.76)), 0.75) * (0.72 + r() * 0.34);
        for (var sd = -1; sd <= 1; sd += 2) {
          var ex = cx + sd * tl * 0.86, ey = by + tl * (0.46 + r() * 0.24);
          needles(cx, by, ex, ey, 21, 13 + pass * 9);
          if (tl > 110) needles(mix(cx, ex, 0.45), mix(by, ey, 0.45), mix(cx, ex, 0.62) + sd * 8, mix(by, ey, 0.45) + tl * 0.36, 17, 15 + pass * 9);
        }
      }
    }
    if (!stamps) needles(cx, top, cx, top + cell - 34, 24, 22);
    ctx.restore();
    var data = new Uint8Array(ctx.getImageData(0, 0, cell * 2, cell * 2).data.buffer);
    fillTransparent(data);
    return dataTexture(THREE, data, cell * 2, cell * 2, true);
  }

  /**
   * Paint a colour and a height texture together. shade(u, v, texel) sets
   * texel to red, green, blue, height and, if needed, opacity, each 0..1.
   */
  function paintSurface(THREE, w, h, shade) {
    var color = new Uint8Array(w * h * 4), bump = new Uint8Array(w * h * 4), texel = [0, 0, 0, 0, 1];
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        shade(x / w, y / h, texel);
        for (var k = 0; k < 3; k++) {
          color[i + k] = 255 * clamp01(texel[k]);
          bump[i + k] = 255 * clamp01(texel[3]);
        }
        color[i + 3] = 255 * clamp01(texel[4]);
        bump[i + 3] = 255;
      }
    }
    return { map: dataTexture(THREE, color, w, h, true), bump: dataTexture(THREE, bump, w, h, false) };
  }
  /** Bark: raised plates parted by deep furrows that split and join again. */
  function barkTextures(THREE, scans) {
    var out = scans ? { map: dataTexture(THREE, scans.bark, scans.size, scans.size, true), bump: dataTexture(THREE, scans.barkHeight, scans.size, scans.size, false) } : paintSurface(THREE, 256, 512, function (u, v, texel) {
      var warp = (tileFbm(u, v, 4, 5, 3, 11) - 0.5) * 0.15;
      /* Long furrows and, across them, the short breaks between two plates. */
      var a = Math.abs(tileFbm(u + warp, v, 8, 2, 3, 23) * 2 - 1);
      var b = Math.abs(tileFbm(u + warp * 0.6, v + warp * 0.5, 13, 8, 2, 37) * 2 - 1);
      var fine = tileFbm(u + warp * 0.3, v, 48, 20, 2, 51), grain = tileFbm(u, v, 80, 100, 1, 57);
      var furrow = smooth(-0.04, 0.42, a), plate = smooth(-0.05, 0.34, b);
      var height = clamp01(furrow * (0.42 + plate * 0.36) + (fine - 0.5) * 0.34 + (grain - 0.5) * 0.10 + 0.12);
      /* Weathered silver on the ridges, warm brown in the furrows. */
      var ridge = smooth(0.55, 0.95, height), tone = 0.36 + 0.46 * smooth(0.05, 0.85, height) + (grain - 0.5) * 0.10;
      var stain = tileFbm(u, v, 3, 3, 3, 71) - 0.5;
      texel[0] = tone * mix(0.72, 0.82, ridge) * (1 + stain * 0.20);
      texel[1] = tone * mix(0.68, 0.84, ridge);
      texel[2] = tone * mix(0.63, 0.86, ridge) * (1 - stain * 0.16);
      texel[3] = height;
    });
    out.map.repeat.set(2, 3);
    out.bump.repeat.set(2, 3);
    return out;
  }

  /**
   * Birch bark: papery white with fine horizontal lenticels, black scars where
   * branches were shed, and a foot of dark, cracked bark. v runs up the whole
   * trunk (no vertical repeat); towards the top the bark turns thin and tan.
   */
  function birchBarkTextures(THREE) {
    var r = randomSource(1310), scars = [], i;
    for (i = 0; i < 13; i++) scars.push({ u: r(), v: 0.14 + (i + r() * 0.8) / 13 * 0.84, w: 0.045 + r() * 0.05, h: 0.0035 + r() * 0.0035, arms: r() < 0.7 ? 0.06 + r() * 0.07 : 0 });
    var out = paintSurface(THREE, 256, 1024, function (u, v, texel) {
      var fine = tileFbm(u, v, 24, 150, 2, 131), sheet = tileFbm(u, v, 3, 44, 3, 137);
      var tone = 0.88 + (fine - 0.5) * 0.12 + (sheet - 0.5) * 0.22;
      /* Where a layer has peeled, the bark below is warm and tan. */
      var peel = smooth(0.60, 0.74, tileFbm(u + 0.31, v, 3, 30, 3, 141)) * 0.55;
      var red = mix(0.95, 0.86, peel) * tone, green = mix(0.93, 0.74, peel) * tone, blue = mix(0.89, 0.62, peel) * tone;
      var thin = smooth(0.72, 1.0, v) * 0.75;
      red = mix(red, 0.62 * tone, thin); green = mix(green, 0.47 * tone, thin); blue = mix(blue, 0.37 * tone, thin);
      /* Lenticels: short dashes, at most one per cell of a loose grid. */
      var dark = 0, height = 0.70 + (sheet - 0.5) * 0.25 - peel * 0.12;
      for (var layer = 0; layer < 2; layer++) {
        var rows = layer ? 61 : 128, cols = layer ? 3 : 6, row = Math.floor(v * rows);
        var cu = u * cols + hash(row, 3, 150 + layer), cell = Math.floor(cu), id = ((cell % cols) + cols) % cols;
        if (hash(id, row, 153 + layer) < (layer ? 0.62 : 0.50)) continue;
        var half = (0.12 + hash(id, row, 156 + layer) * 0.32), mid = 0.5 + (hash(id, row, 159) - 0.5) * (1 - 2 * half);
        var along = Math.abs(cu - cell - mid) / half, across = Math.abs(v * rows - row - 0.5) / (layer ? 0.15 : 0.21);
        if (along < 1) dark = Math.max(dark, (1 - smooth(0.55, 1.0, across + along * along * 0.45)) * (0.45 + 0.4 * hash(id, row, 162)));
      }
      red = mix(red, 0.15, dark); green = mix(green, 0.125, dark); blue = mix(blue, 0.11, dark);
      /* Scars: a black eye with two arms hanging down beside it. */
      var black = 0, ragged = (fine - 0.5) * 0.9;
      scars.forEach(function (scar) {
        var du = Math.abs(u - scar.u); du = Math.min(du, 1 - du);
        var dv = v - scar.v;
        if (du > 0.2 || Math.abs(dv) > 0.03) return;
        black = Math.max(black, 1 - smooth(0.75, 1.15, Math.hypot(du / scar.w, dv / scar.h) + ragged));
        if (scar.arms) black = Math.max(black, (1 - smooth(0.6, 1.2, Math.abs(dv + du * 0.075) / 0.0016 + ragged)) * (1 - smooth(scar.arms, scar.arms + 0.05, du)));
      });
      /* The foot: thick black bark, split into blocks with pale remains. */
      var crack = tileFbm(u, v, 9, 46, 3, 157), reach = 0.10 + tileFbm(u, 0.5, 6, 1, 2, 160) * 0.16;
      var foot = smooth(0.30, 0.62, (1 - smooth(0.0, reach, v)) * 0.85 + (crack - 0.5) * 0.9);
      var rough = 0.55 + tileFbm(u, v, 30, 160, 2, 163) * 0.9;
      black = Math.max(black, foot);
      red = mix(red, 0.145 * rough, black); green = mix(green, 0.125 * rough, black); blue = mix(blue, 0.11 * rough, black);
      texel[0] = red; texel[1] = green; texel[2] = blue;
      texel[3] = mix(height - dark * 0.18, 0.18 + crack * 0.55, black) + (fine - 0.5) * 0.10;
    });
    return out;
  }
  /** Birch limb: white where it leaves the trunk, red-brown twigs at the end. */
  function birchLimbTexture(THREE) {
    return paintSurface(THREE, 64, 256, function (u, v, texel) {
      var fine = tileFbm(u, v, 8, 60, 3, 171), brown = smooth(0.10, 0.50, v + (tileFbm(u, v, 4, 9, 2, 173) - 0.5) * 0.25);
      var dash = smooth(0.66, 0.76, tileFbm(u, v, 4, 70, 2, 175)) * 0.75, tone = 0.8 + fine * 0.35;
      texel[0] = mix(mix(0.86, 0.30, brown) * tone, 0.13, dash);
      texel[1] = mix(mix(0.82, 0.19, brown) * tone, 0.10, dash);
      texel[2] = mix(mix(0.76, 0.14, brown) * tone, 0.09, dash);
      texel[3] = 0.6 + (fine - 0.5) * 0.4;
    }).map;
  }
  /**
   * Birch foliage, two cells side by side: fine twigs that fan out from the
   * middle of the upper edge and droop, with small leaves. The first is sparse, the
   * second denser, for the inside of the crown.
   */
  function birchAtlas(THREE, stamps) {
    var w = 512, h = 768, cv = global.document.createElement("canvas");
    cv.width = w * 2; cv.height = h;
    var ctx = cv.getContext("2d", { willReadFrequently: true }), r = randomSource(52011);
    ctx.lineCap = "round";
    /** A pointed rhombus, broadest near the stalk. */
    function leaf(x, y, a, size, depth) {
      var hue = 82 + r() * 18, light = 19 + depth * 16 + r() * 8;
      if (stamps) { stamps.draw(ctx, "birch", Math.floor(r() * 3), x, y, a, size * 1.2, hue - 8, 30 + r() * 12, light); return; }
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      for (var side = -1; side <= 1; side += 2) {
        ctx.fillStyle = "hsl(" + hue + "," + (32 + r() * 14) + "%," + (light + side * 2.5) + "%)";
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(size * 0.12, side * size * 0.40, size * 0.38, side * size * 0.36);
        ctx.quadraticCurveTo(size * 0.72, side * size * 0.20, size, 0);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    /** A thin twig: leaves the limb at an angle from straight down, then droops. */
    function twig(ox, x, y, angle, length, depth, size, side) {
      var steps = Math.round(length / 17), droop = 0.55 + r() * 0.35;
      for (var s = 0; s < steps; s++) {
        var f = s / steps, a = angle * (1 - droop * f) + (r() - 0.5) * 0.25, nx = x + Math.sin(a) * 17, ny = y + Math.cos(a) * 17;
        if (nx < ox + 34 || nx > ox + w - 34 || ny > h - 40) break;
        ctx.strokeStyle = "hsl(16,28%," + (12 + depth * 8) + "%)"; ctx.lineWidth = (side ? 2.2 : 4) * (1 - f) + 1.1;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
        x = nx; y = ny;
        for (var q = -1; q <= 1; q += 2) {
          if (r() < 0.62) leaf(x, y, Math.PI / 2 - a - q * (0.5 + r() * 0.9), size * (0.7 + r() * 0.5), depth);
        }
        if (!side && s % 4 === 2) twig(ox, x, y, a + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), length * (0.30 + r() * 0.22), depth, size, true);
      }
      leaf(x, y, Math.PI / 2 - angle * 0.3, size, depth);
    }
    [[0, 3], [w, 5]].forEach(function (cell) {
      for (var layer = 0; layer < 3; layer++) {
        for (var k = 0; k < cell[1]; k++) {
          var f = (k + 0.2 + r() * 0.6) / cell[1] * 2 - 1;
          twig(cell[0], cell[0] + w / 2, 10 + r() * 60, f * 1.25, h * (0.62 + r() * 0.35), layer / 2, 33);
        }
      }
    });
    var data = new Uint8Array(ctx.getImageData(0, 0, w * 2, h).data.buffer);
    fillTransparent(data);
    return dataTexture(THREE, data, w * 2, h, true);
  }

  /**
   * Willow foliage, two cells side by side: long yellow twigs that hang
   * straight down, with narrow leaves. The second cell is denser.
   */
  function willowAtlas(THREE, stamps) {
    var w = 512, h = 768, cv = global.document.createElement("canvas");
    cv.width = w * 2; cv.height = h;
    var ctx = cv.getContext("2d", { willReadFrequently: true }), r = randomSource(61507);
    ctx.lineCap = "round";
    function strand(x, length, depth) {
      var phase = r() * 6.28, sway = 3 + r() * 7, hue = 68 + r() * 16, y = 0, px = x, step = 11;
      for (; y < length; y += step) {
        var f = y / length, nx = x + Math.sin(phase + y * 0.012) * sway;
        ctx.strokeStyle = "hsl(52,38%," + (18 + depth * 14) + "%)"; ctx.lineWidth = 4.2 - f * 2.2;
        ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(nx, y + step); ctx.stroke();
        px = nx;
        for (var q = -1; q <= 1; q += 2) {
          if (r() < 0.16) continue;
          var a = Math.PI / 2 - q * (0.28 + r() * 0.50), len = (34 + r() * 16) * (1 - f * 0.35);
          if (stamps) { stamps.draw(ctx, "willow", Math.floor(r() * 2), nx, y, a, len * 1.35, hue + r() * 10, 30 + r() * 12, 18 + depth * 15 + r() * 9); continue; }
          ctx.save(); ctx.translate(nx, y); ctx.rotate(a);
          ctx.fillStyle = "hsl(" + (hue + r() * 10) + "," + (36 + r() * 14) + "%," + (19 + depth * 15 + r() * 9) + "%)";
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(len * 0.4, -5.5, len, 0); ctx.quadraticCurveTo(len * 0.4, 5.5, 0, 0);
          ctx.fill(); ctx.restore();
        }
      }
    }
    [[0, 4], [w, 6]].forEach(function (cell) {
      for (var layer = 0; layer < 3; layer++) {
        for (var k = 0; k < cell[1]; k++) {
          strand(cell[0] + 42 + (k + 0.15 + r() * 0.7) / cell[1] * (w - 84), (h - 50) * (0.62 + r() * 0.38), layer / 2);
        }
      }
    });
    var data = new Uint8Array(ctx.getImageData(0, 0, w * 2, h).data.buffer);
    fillTransparent(data);
    return dataTexture(THREE, data, w * 2, h, true);
  }

  /**
   * Procedural PBR-style rock maps, generated once and sampled triplanar in
   * world space by the shader below (so sculpted rocks need no UVs and
   * cliffs share the same surface without stretching).
   *
   * surface: RGB = albedo multiplier around 0.5 (cool/warm grey, brown,
   *   ochre and rust mineral tints, pale quartz veins and flecks, dark mica),
   *   A = relief height with fractured blocks, cracks and pits.
   * mask: R = patchy moss potential, G = sparse lichen spots,
   *   B/A = relief slope used as bump/normal detail.
   *
   * Both maps tile. Broad fields come from precomputed wrapped value-noise
   * grids, which keeps the 512 x 512 generation cheap enough at boot.
   */
  function rockTextures(THREE, size, anisotropy) {
    var n = size || 512, x, y, i;
    var heights = new Float32Array(n * n);
    var surface = new Uint8Array(n * n * 4);
    var mask = new Uint8Array(n * n * 4);

    function noiseGrid(period, seed) {
      var grid = new Float32Array(period * period);
      for (var gy = 0; gy < period; gy++) {
        for (var gx = 0; gx < period; gx++) grid[gy * period + gx] = hash(gx, gy, seed);
      }
      return { period: period, grid: grid };
    }
    function sampleGrid(field, u, v) {
      var px = field.period, py = field.period;
      var gx = u * px, gy = v * py;
      var ix = Math.floor(gx), iy = Math.floor(gy);
      var fx = gx - ix, fy = gy - iy;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py;
      var x1 = (x0 + 1) % px, y1 = (y0 + 1) % py, g = field.grid;
      return mix(mix(g[y0 * px + x0], g[y0 * px + x1], fx),
        mix(g[y1 * px + x0], g[y1 * px + x1], fx), fy);
    }
    function fbmField(periods, seed) {
      var layers = periods.map(function (period, layer) {
        return { field: noiseGrid(period, seed + layer * 17), amp: Math.pow(0.55, layer) };
      });
      var total = layers.reduce(function (sum, layer) { return sum + layer.amp; }, 0);
      return function (u, v) {
        var sum = 0;
        for (var layer = 0; layer < layers.length; layer++) {
          sum += sampleGrid(layers[layer].field, u, v) * layers[layer].amp;
        }
        return sum / total;
      };
    }

    var warpX = fbmField([3, 6, 12], 101);
    var warpY = fbmField([3, 6, 12], 131);
    var broad = fbmField([3, 6, 12, 24], 151);
    var medium = fbmField([8, 16, 32, 64], 181);
    var fine = fbmField([24, 48, 96, 160], 211);
    var ridgeField = fbmField([5, 10, 20, 40], 241);
    var warmthField = fbmField([2, 5, 11, 23], 271);
    var ironField = fbmField([4, 9, 19, 41], 301);
    var mossField = fbmField([3, 7, 15, 31, 63], 331);
    var mossFineField = fbmField([18, 37, 79, 151], 361);
    var lichenField = fbmField([9, 19, 41], 391);
    var veinField = fbmField([4, 9, 18, 37], 421);

    function cellular(u, v, cells, seed, squash) {
      var gx = Math.floor(u * cells), gy = Math.floor(v * cells);
      var d1 = 9, d2 = 9, id = 0;
      for (var oy = -1; oy <= 1; oy++) {
        for (var ox = -1; ox <= 1; ox++) {
          var cx = gx + ox, cy = gy + oy;
          var mx = ((cx % cells) + cells) % cells;
          var my = ((cy % cells) + cells) % cells;
          var dx = cx + 0.12 + hash(mx, my, seed) * 0.76 - u * cells;
          var dy = (cy + 0.12 + hash(mx, my, seed + 1) * 0.76 - v * cells) * squash;
          var d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) { d2 = d1; d1 = d; id = hash(mx, my, seed + 2); }
          else if (d < d2) d2 = d;
        }
      }
      return { edge: d2 - d1, center: d1, id: id };
    }

    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) {
        var u = x / n, v = y / n;
        i = (y * n + x) * 4;
        var wu = u + (warpX(u, v) - 0.5) * 0.17;
        var wv = v + (warpY(u, v) - 0.5) * 0.17;

        /* Fractured blocks at two scales: large jointed faces, then smaller
           chips. The narrow border between cells becomes a dark crack. */
        var block = cellular(wu, wv, 7, 7, 1.22);
        var chip = cellular(wu + 0.37, wv + 0.19, 17, 47, 1.08);
        var crack = Math.max(smooth(0.050, 0.0, block.edge),
          smooth(0.032, 0.0, chip.edge) * 0.72);
        var crackCore = Math.max(smooth(0.018, 0.0, block.edge),
          smooth(0.012, 0.0, chip.edge) * 0.8);

        var broadTone = broad(wu, wv);
        var mediumTone = medium(u, v);
        var fineTone = fine(u, v);
        var ridge = 1 - Math.abs(ridgeField(wu, wv) * 2 - 1);
        ridge = ridge * ridge;
        var pits = smooth(0.72, 0.92, medium(u + 0.43, v + 0.61)) *
          smooth(0.55, 0.85, fineTone);
        var height = 0.16 + broadTone * 0.22 + mediumTone * 0.24 +
          fineTone * 0.13 + ridge * 0.16 + block.id * 0.08 + chip.id * 0.04 -
          crack * 0.24 - crackCore * 0.10 - pits * 0.10;
        height = clamp01(height);
        heights[y * n + x] = height;

        /* Mineral colour: mostly desaturated grey, drifting cool or warm in
           broad patches, with brown/ochre sediment and sparse rust staining
           concentrated near joints. */
        var warmth = warmthField(wu, wv);
        var iron = smooth(0.58, 0.86, ironField(wu, wv)) *
          (0.35 + 0.65 * Math.max(crack, smooth(0.45, 0.8, mediumTone)));
        var sediment = smooth(0.52, 0.82, broadTone * 0.55 + warmth * 0.45);
        var cool = smooth(0.62, 0.28, warmth) * smooth(0.35, 0.72, mediumTone);
        var red = 0.955 + warmth * 0.07 + sediment * 0.04 + iron * 0.06 - cool * 0.05;
        var green = 0.95 + warmth * 0.02 - sediment * 0.02 - iron * 0.08 + cool * 0.01;
        var blue = 0.94 - warmth * 0.05 - sediment * 0.06 - iron * 0.12 + cool * 0.08;

        /* Laminar streaks and exposed block faces lighten the albedo; low,
           pitted and cracked areas collect dark damp dirt. */
        var lamina = 0.5 + 0.5 * Math.sin((wv * 46 + broadTone * 5.5 + block.id * 1.7) * Math.PI);
        var exposed = smooth(0.58, 0.88, height) * (1 - crack);
        var cavity = smooth(0.48, 0.12, height) * 0.72 + crack * 0.62 + pits * 0.35;
        var brightness = 0.72 + broadTone * 0.16 + mediumTone * 0.15 +
          fineTone * 0.12 + block.id * 0.07 + lamina * 0.035 +
          exposed * 0.10 - cavity * 0.20;
        red *= brightness; green *= brightness; blue *= brightness;

        /* Quartz veins follow a ridged field; individual mineral grains are
           pale quartz, dark mica or rusty specks. Mipmaps average these at
           distance instead of letting them shimmer. */
        var veinNoise = 1 - Math.abs(veinField(wu, wv) * 2 - 1);
        var vein = smooth(0.955, 0.995, veinNoise) *
          smooth(0.38, 0.72, broadTone) * (1 - crack * 0.75);
        var grain = hash(x, y, 503);
        var grain2 = hash(x, y, 521);
        var quartz = Math.max(vein * 0.85,
          smooth(0.986, 1.0, grain) * smooth(0.35, 0.75, fineTone));
        var mica = smooth(0.988, 1.0, grain2) * 0.75;
        red = mix(red, 1.28, quartz * 0.72);
        green = mix(green, 1.24, quartz * 0.72);
        blue = mix(blue, 1.13, quartz * 0.72);
        red *= 1 - mica * 0.42; green *= 1 - mica * 0.40; blue *= 1 - mica * 0.34;
        var speckle = 0.94 + hash(x, y, 541) * 0.12;
        red *= speckle; green *= speckle; blue *= speckle;

        surface[i] = 255 * clamp01(red * 0.5);
        surface[i + 1] = 255 * clamp01(green * 0.5);
        surface[i + 2] = 255 * clamp01(blue * 0.5);
        surface[i + 3] = 255 * height;

        /* Moss potential is a continuous patch field, not a finished green
           coat: the shader thresholds it by orientation, altitude, moisture,
           forest/river environment and object position. Fine structure and
           crevices make the eventual edge irregular and fuzzy. */
        var mossPatch = mossField(wu, wv) * 0.72 + mossFineField(u, v) * 0.28;
        mossPatch += crack * 0.10 + cavity * 0.07 - exposed * 0.08;
        mask[i] = 255 * clamp01(mossPatch);

        /* Lichen grows as small, separated crusts. A cellular centre gives
           each spot a soft irregular rim; only a minority of cells qualify. */
        var lichenCell = cellular(u + 0.11, v + 0.73, 13, 97, 1.0);
        var lichenGate = smooth(0.34, 0.66, lichenField(u, v)) *
          smooth(0.22, 0.66, lichenCell.id);
        var lichen = smooth(0.46, 0.14, lichenCell.center +
          (mossFineField(u + 0.29, v + 0.17) - 0.5) * 0.16) * lichenGate;
        lichen *= 0.55 + 0.45 * fineTone;
        mask[i + 1] = 255 * clamp01(lichen);
        mask[i + 3] = 255;
      }
    }

    /* Slope from the finished height field. Stored around 0.5 so the shader
       can perturb the geometric normal in triplanar space. */
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) {
        i = (y * n + x) * 4;
        var gx = heights[y * n + ((x + 1) % n)] - heights[y * n + ((x - 1 + n) % n)];
        var gy = heights[((y + 1) % n) * n + x] - heights[((y - 1 + n) % n) * n + x];
        mask[i + 2] = 255 * clamp01(0.5 - gx * 1.7);
        mask[i + 3] = 255 * clamp01(0.5 - gy * 1.7);
      }
    }

    return {
      surface: dataTexture(THREE, surface, n, n, false, anisotropy),
      mask: dataTexture(THREE, mask, n, n, false, anisotropy)
    };
  }

  /* ---------- Geometry ---------- */
  function Builder() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  Builder.prototype.vertex = function (p, n, u, v, shade) {
    var l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0] / l, n[1] / l, n[2] / l);
    this.uv.push(u, v);
    if (shade.length) this.col.push(shade[0], shade[1], shade[2]); else this.col.push(shade, shade, shade);
    return this.pos.length / 3 - 1;
  };
  Builder.prototype.quad = function (a, b, c, d) { this.idx.push(a, b, c, a, c, d); };
  Builder.prototype.build = function (THREE) {
    var g = MeshTools.bufferGeometry(THREE, { position: this.pos, normal: this.nor, uv: this.uv, color: this.col }, this.idx);
    return g;
  };

  /** Leaf colour: shaded ones deep and cool, sunlit ones bright and warm. */
  function leafTone(shade) {
    var sun = smooth(0.35, 1.1, shade) - 0.5;
    return [shade * (1 + 0.26 * sun), shade * (1 + 0.05 * sun), shade * (1 - 0.30 * sun)];
  }
  /**
   * Leafy crown: billows of leaves around a dark core, as light falls on real
   * trees. In each billow the boughs fan out from its middle and droop at the
   * rim; its normals are those of the billow, so every one has a light and a
   * dark side, with deep gaps between them.
   */
  function crownGeometry(THREE, billows, boughs, cardSize, coreDetail, seed) {
    var b = new Builder(), r = randomSource(seed), twigs = [], i, k;
    var core = new THREE.IcosahedronGeometry(1, coreDetail), cp = core.attributes.position, cuv = core.attributes.uv;
    for (i = 0; i < cp.count; i++) {
      var n = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      var cu = 0.02 + 0.46 * (Math.abs(cuv.getX(i) * 2 % 1)), cv = 0.52 + 0.46 * clamp01(cuv.getY(i));
      b.idx.push(b.vertex([n[0] * 0.60, n[1] * 0.52, n[2] * 0.60], n, cu, cv, 0.40 + 0.20 * n[1]));
    }
    var size = 1.55 / Math.sqrt(billows);
    for (i = 0; i < billows; i++) {
      var y = 1 - (i + 0.5) / billows * 2, ring = Math.sqrt(1 - y * y), a = i * 2.39996 + (r() - 0.5) * 0.7;
      var axis = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring), round = size * (0.70 + r() * 0.52);
      /* Limbs reach out unevenly, and little hangs below the middle. */
      var reach = (0.70 + 0.50 * hash(i, billows, seed)) * mix(0.74, 1, smooth(-0.9, 0.0, y));
      var middle = axis.clone().multiplyScalar((0.98 - round * 0.72 - cardSize * 0.26 - r() * 0.10) * reach), own = 0.92 + r() * 0.16;
      for (k = 0; k < boughs; k++) {
        /* From the middle of the billow to its rim. */
        var tilt = Math.sqrt((k + 0.4) / boughs) * 1.75, turn = k * 2.39996 + r() * 0.6;
        var e1 = new THREE.Vector3(axis.z, 0.2, -axis.x).cross(axis).normalize(), e2 = new THREE.Vector3().crossVectors(axis, e1);
        var away = e1.multiplyScalar(Math.cos(turn)).addScaledVector(e2, Math.sin(turn));
        var dir = axis.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(away, Math.sin(tilt));
        var face = dir.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9)).normalize();
        var up = away.multiplyScalar(0.8).addScaledVector(axis, 0.45);
        up.y -= 0.30;
        up.addScaledVector(face, -up.dot(face)).normalize();
        var side = new THREE.Vector3().crossVectors(up, face), half = cardSize * (0.8 + r() * 0.4) / 2, ids = [];
        var at = middle.clone().addScaledVector(dir, round * (0.62 + r() * 0.24)), u0 = r() < 0.5 ? 0 : 0.5, flip = r() < 0.5 ? -1 : 1;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
          var p = at.clone().addScaledVector(side, c[0] * half).addScaledVector(up, c[1] * half);
          var open = smooth(-0.35, 0.85, dir.dot(axis)), high = smooth(-0.9, 0.7, p.y * 0.86);
          var shade = own * mix(0.50, 1.06, open) * mix(0.60, 1.06, high) * (c[1] < 0 ? 0.86 : 1.06) * mix(0.72, 1, smooth(0.45, 0.85, p.length()));
          var out = p.clone().multiplyScalar(0.42).addScaledVector(dir, 0.75);
          ids.push(b.vertex([p.x, p.y * 0.86, p.z], [out.x, out.y + 0.16, out.z], u0 + (c[0] * flip + 1) / 4, (c[1] + 1) / 2 * 0.484 + 0.002, leafTone(shade)));
        });
        b.quad(ids[0], ids[1], ids[2], ids[3]);
        /* Along the outer end of the bough, where fruit can hang. */
        [0.1, 0.3, 0.5].forEach(function (f) {
          var p = at.clone().addScaledVector(up, f * half);
          twigs.push([p.x, p.y * 0.86, p.z]);
        });
      }
    }
    var geometry = b.build(THREE);
    geometry.userData.twigs = twigs;
    return geometry;
  }
  /**
   * Birch crown: light curtains of hanging twigs around a loose inside, no
   * solid core, so that sky and limbs show through. Rounded above, uneven below.
   */
  function birchCrownGeometry(THREE, cards, width, length, seed) {
    var b = new Builder(), r = randomSource(seed);
    for (var i = 0; i < cards; i++) {
      var inner = i % 4 === 3, y = 1 - (i + 0.5) / cards * 1.85, ring = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + (r() - 0.5) * 0.6;
      var out = (inner ? 0.40 : 0.72) * (0.88 + r() * 0.24), cx = Math.cos(a) * ring * out, cz = Math.sin(a) * ring * out;
      /* Hangs from its upper edge; the higher up, the more it leans outward. */
      var len = length * (0.75 + r() * 0.5), half = width * (0.8 + r() * 0.4) / 2, top = Math.min(y * 0.9 + len * 0.40, 1.0 - 0.4 * ring * ring);
      var turn = a + Math.PI / 2 + (r() - 0.5) * 1.9, sx = Math.cos(turn), sz = Math.sin(turn);
      var lean = 0.30 + 0.45 * Math.max(0, y) + (r() - 0.5) * 0.3, u0 = inner ? 0.5 : 0, rows = [];
      for (var k = 0; k <= 2; k++) {
        var f = k / 2, push = lean * len * (1 - (1 - f) * (1 - f)), x = cx + Math.cos(a) * push, z = cz + Math.sin(a) * push, py = top - len * f * (1 - 0.12 * f);
        rows.push([-1, 1].map(function (q) {
          var p = [x + sx * half * q, py, z + sz * half * q], deep = Math.hypot(p[0], p[1], p[2]);
          var shade = mix(0.62, 1.06, smooth(0.35, 0.95, deep)) * mix(0.74, 1.05, smooth(-0.9, 0.5, p[1]));
          return b.vertex(p, [p[0], p[1] * 0.7 + 0.45, p[2]], u0 + (q + 1) / 4, 0.995 * f + 0.002, shade);
        }));
        if (k) b.quad(rows[k - 1][0], rows[k - 1][1], rows[k][1], rows[k][0]);
      }
    }
    return b.build(THREE);
  }
  /**
   * Weeping crown: every card starts on the dome, arches outward and then
   * falls straight down. Reaches from 0.85 above to 1.5 below its middle.
   */
  function willowCrownGeometry(THREE, cards, width, segments, seed) {
    var b = new Builder(), r = randomSource(seed);
    for (var i = 0; i < cards; i++) {
      var from = Math.sqrt((i + 0.5) / cards) * 0.80, a = i * 2.39996 + (r() - 0.5) * 0.4, inner = i % 5 === 4;
      var reach = Math.min(1.02, from + 0.20 + r() * 0.16) * (inner ? 0.72 : 1), start = 0.85 - 0.62 * from * from;
      var bottom = (inner ? -0.75 : -1.18) + (r() - 0.5) * 0.62, half = width * (0.8 + r() * 0.4) / 2;
      /* On top the cards lie flat like a roof, below they face outward. */
      var turn = a + Math.PI / 2 + (r() - 0.5) * 0.8, sx = Math.cos(turn), sz = Math.sin(turn), u0 = inner ? 0.5 : 0, last = null;
      for (var k = 0; k <= segments; k++) {
        var f = k / segments, out = mix(from * 0.75, reach, 1 - Math.pow(1 - f, 3));
        var y = mix(start, bottom, Math.pow(f, 1.45)), x = Math.cos(a) * out, z = Math.sin(a) * out;
        var shade = (inner ? 0.62 : 1) * mix(0.72, 1.08, smooth(-1.4, 0.6, y)) * mix(0.75, 1, smooth(0.3, 0.9, out + Math.max(0, y)));
        var row = [-1, 1].map(function (q) {
          var p = [x + sx * half * q, y, z + sz * half * q];
          return b.vertex(p, [p[0], Math.max(0, y) + 0.45, p[2]], u0 + (q + 1) / 4, 0.995 * f + 0.002, shade);
        });
        if (last) b.quad(last[0], last[1], row[1], row[0]);
        last = row;
      }
    }
    return b.build(THREE);
  }
  /** Pine: needle branches winding up the trunk, each folded like a roof. */
  /**
   * Bush: upright leaf sprays in uneven lobes, flat below, so it reads as a
   * plant growing from the ground and not as a ball.
   */
  function shrubGeometry(THREE, cards, seed) {
    var b = new Builder(), r = randomSource(seed), lobes = [], i;
    for (i = 0; i < 5; i++) {
      var la = i * 1.257 + r() * 0.8, lr = i ? 0.42 + r() * 0.2 : 0;
      lobes.push([Math.cos(la) * lr, i ? -0.18 + r() * 0.35 : 0.22, Math.sin(la) * lr, i ? 0.44 + r() * 0.16 : 0.62]);
    }
    for (i = 0; i < cards; i++) {
      var lobe = lobes[i % lobes.length], a = i * 2.39996 + r() * 0.8, y = 1 - r() * 1.55, ring = Math.sqrt(Math.max(0, 1 - y * y));
      var dir = new THREE.Vector3(Math.cos(a) * ring, y, Math.sin(a) * ring), rad = lobe[3] * (0.62 + r() * 0.38);
      var at = new THREE.Vector3(lobe[0], lobe[1], lobe[2]).addScaledVector(dir, rad);
      if (at.y < -0.55) at.y = -0.55;
      var up = dir.clone().multiplyScalar(0.7).add(new THREE.Vector3((r() - 0.5) * 0.7, 0.9, (r() - 0.5) * 0.7)).normalize();
      var side = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.3, r() - 0.5).cross(up).normalize();
      var half = 0.23 + r() * 0.13, u0 = r() < 0.5 ? 0 : 0.5, ids = [];
      var shade = mix(0.42, 1.08, smooth(-0.55, 0.75, at.y)) * mix(0.6, 1, smooth(0.25, 0.9, at.length()));
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        var p = at.clone().addScaledVector(side, c[0] * half).addScaledVector(up, c[1] * half);
        ids.push(b.vertex([p.x, p.y, p.z], [p.x, p.y + 0.45, p.z], u0 + (c[0] + 1) / 4, (c[1] + 1) / 2 * 0.484 + 0.002, shade));
      });
      b.quad(ids[0], ids[1], ids[2], ids[3]);
    }
    return b.build(THREE);
  }
  /**
   * Conifer: whorls of boughs with air between them. A bough leaves the trunk,
   * sags under its weight and lifts its tip again; light needles at the end.
   */
  function pineGeometry(THREE, whorls, perWhorl, seed, widen, segments) {
    var b = new Builder(), r = randomSource(seed), s, w, k, e, q;
    /* Heights are stretched about threefold in the world: keep drops small. */
    for (s = 0; s < 6; s++) {
      /* The trunk goes on inside: one texel, tinted brown. */
      var a0 = s / 6 * Math.PI * 2, a1 = (s + 1) / 6 * Math.PI * 2;
      var i0 = b.vertex([Math.cos(a0) * 0.07, 0.08, Math.sin(a0) * 0.07], [Math.cos(a0), 0.2, Math.sin(a0)], 0.25, 0.75, [0.34, 0.13, 0.17]);
      var i1 = b.vertex([Math.cos(a1) * 0.07, 0.08, Math.sin(a1) * 0.07], [Math.cos(a1), 0.2, Math.sin(a1)], 0.25, 0.75, [0.34, 0.13, 0.17]);
      var i2 = b.vertex([0, 0.95, 0], [Math.cos(a0), 0.6, Math.sin(a0)], 0.25, 0.75, [0.34, 0.13, 0.17]);
      b.idx.push(i0, i2, i1);
    }
    for (w = 0; w < whorls; w++) {
      var f = w / (whorls - 1), many = Math.max(3, Math.round(perWhorl * (1 - f * 0.45))), from = r() * 6.283;
      for (k = 0; k < many; k++) {
        /* Whorls stand closer towards the top, which ends in a slender spire. */
        var rise = 1 - Math.pow(1 - f, 1.45), y = 0.06 + rise * 0.915 + (r() - 0.5) * 0.030 * (1 - f), l = (Math.pow(1 - rise, 0.78) * 0.92 + 0.030) * (0.66 + r() * 0.46);
        var a = from + (k + (r() - 0.5) * 0.7) / many * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a), hw = (l * 0.36 + 0.030 * (1 - f)) * (widen || 1);
        /* Low boughs hang, the top ones reach upward. */
        var drop = 0.115 * l + (0.02 + r() * 0.03) * (1 - f) - f * 0.045, roll = (r() - 0.5) * 0.07 * l, own = 0.88 + r() * 0.24, last = null;
        for (e = 0; e <= segments; e++) {
          var t = e / segments, dist = t * l, sag = drop * (segments > 1 ? 1.55 * t - 0.62 * t * t * t : t), row = [];
          for (q = -1; q <= 1; q++) {
            var tone = leafTone(own * mix(0.34, 1.16, smooth(0, 1, t)) * mix(0.78, 1.06, f));
            row.push(b.vertex([cos * dist - sin * q * hw, y - sag - Math.abs(q) * 0.050 * l + q * roll, sin * dist + cos * q * hw],
              [cos * (0.5 + t * 0.6) - sin * q * 0.6, 0.60, sin * (0.5 + t * 0.6) + cos * q * 0.6],
              0.75 + q * 0.240, 0.508 + t * 0.482, tone));
          }
          if (last) {
            b.quad(last[0], last[1], row[1], row[0]);
            b.quad(last[1], last[2], row[2], row[1]);
          }
          last = row;
        }
      }
    }
    return b.build(THREE);
  }
  /* ---------- Palms ---------- */
  /**
   * Palm frond: base at the origin, grows toward +Y, unit length, and arches
   * toward +Z. The game scales x by 0.46 of the length, so x is given wider.
   * flat: stretched out for its photograph.
   */
  var FROND_BEND = 1.35;
  function frondCurve(v, flat) {
    var bend = flat ? 0.001 : FROND_BEND, a = v * bend;
    return { y: Math.sin(a) / bend, z: (1 - Math.cos(a)) / bend, cos: Math.cos(a), sin: Math.sin(a) };
  }
  function frondGeometry(THREE, pairs, flat) {
    var b = new Builder(), r = randomSource(611), i, side;
    /* p: across, along the stalk, above it. */
    function at(c, p) { return [p[0] / 0.46, c.y + p[1] * c.cos + p[2] * c.sin, c.z + p[1] * c.sin - p[2] * c.cos]; }
    function up(c, tilt) { return [tilt, c.sin, -c.cos]; }
    var last = null;
    for (i = 0; i <= 6; i++) {
      var c = frondCurve(i / 6, flat), w = mix(0.0085, 0.0015, Math.pow(i / 6, 0.7)), tone = [0.50 - i * 0.02, 0.52, 0.22];
      var row = [b.vertex(at(c, [-w, 0, 0]), up(c, -0.8), 0.5, 0, tone), b.vertex(at(c, [0, 0, w]), up(c, 0), 0.5, 0, tone), b.vertex(at(c, [w, 0, 0]), up(c, 0.8), 0.5, 0, tone)];
      if (last) { b.quad(last[0], last[1], row[1], row[0]); b.quad(last[1], last[2], row[2], row[1]); }
      last = row;
    }
    for (i = 0; i < pairs; i++) {
      for (side = -1; side <= 1; side += 2) {
        var v = 0.13 + 0.86 * (i + 0.25 + side * 0.12 + (r() - 0.5) * 0.3) / pairs, k = frondCurve(v, flat);
        /* Longest leaflets in the lower half, swept forward toward the tip. */
        var len = 0.225 * Math.pow(Math.sin(Math.PI * clamp01(0.20 + v * 0.74)), 0.7) * (0.88 + r() * 0.24);
        var sweep = mix(0.35, 1.15, v) + (r() - 0.5) * 0.12, out = Math.cos(sweep) * side, on = Math.sin(sweep);
        var fold = flat ? 0 : 0.34, hang = flat ? 0 : 0.22 + r() * 0.30, wide = 0.0122 * (0.8 + r() * 0.4), hue = r();
        var mid = [out * len * 0.5, on * len * 0.5, len * fold * 0.5], tip = [out * len * (flat ? 1 : 0.92), on * len, len * (fold - hang) * 0.9];
        var low = [0.20 + hue * 0.06, 0.31 + hue * 0.05, 0.10], high = [0.31 + hue * 0.14, 0.44 + hue * 0.09, 0.16];
        var n = up(k, side * 0.45), sx = -on * side * wide, sy = Math.abs(out) * wide;
        var p0 = b.vertex(at(k, [-sx * 0.5, -sy * 0.5, 0]), n, 0.02, 0, low), p1 = b.vertex(at(k, [sx * 0.5, sy * 0.5, 0]), n, 0.98, 0, low);
        var m0 = b.vertex(at(k, [mid[0] - sx, mid[1] - sy, mid[2]]), n, 0.02, 0.5, high), m1 = b.vertex(at(k, [mid[0] + sx, mid[1] + sy, mid[2]]), n, 0.98, 0.5, high);
        var t = b.vertex(at(k, tip), n, 0.5, 1, high);
        b.quad(p0, p1, m1, m0);
        b.idx.push(m0, m1, t);
      }
    }
    return b.build(THREE);
  }
  /** The same frond as a folded card that carries its photograph. */
  function frondCard(THREE, along) {
    var b = new Builder(), last = null;
    for (var i = 0; i <= along; i++) {
      var c = frondCurve(i / along), row = [-1, 0, 1].map(function (q) {
        var sag = 0.012 * Math.abs(q);
        return b.vertex([q * 0.56, c.y - sag * c.sin, c.z + sag * c.cos], [q * 0.3, c.sin, -c.cos], 0.5 + q * 0.5, (i / along + 0.02) / 1.08, 1);
      });
      if (last) { b.quad(last[0], last[1], row[1], row[0]); b.quad(last[1], last[2], row[2], row[1]); }
      last = row;
    }
    return b.build(THREE);
  }
  /** Heart of the crown: sheaths of the fronds around a fibrous bud. */
  function palmHeartGeometry(THREE) {
    var b = new Builder(), r = randomSource(613), i, k;
    for (i = 0; i < 13; i++) {
      var a = i * 2.39996, f = i / 12, c = Math.cos(a), s = Math.sin(a), low = -0.75 + f * 0.7, out = mix(1.75, 0.55, f), top = low + mix(0.55, 1.35, f);
      var brown = [0.36 + r() * 0.1, 0.25, 0.13], green = [0.40, 0.47, 0.17], rows = [];
      [[0.72, low, 0.62, brown], [1.05, mix(low, top, 0.35), 0.42, brown.map(function (v, j) { return mix(v, green[j], f); })], [out + 0.35, top, 0.13, green]].forEach(function (q) {
        rows.push([-1, 0, 1].map(function (e) {
          return b.vertex([c * q[0] - s * e * q[2], q[1] - Math.abs(e) * 0.10, s * q[0] + c * e * q[2]], [c - s * e * 0.7, 0.35, s + c * e * 0.7], 0.5, 0.5, q[3].map(function (v) { return v * (e ? 0.72 : 1.05); }));
        }));
      });
      for (k = 0; k < 2; k++) { b.quad(rows[k][0], rows[k + 1][0], rows[k + 1][1], rows[k][1]); b.quad(rows[k][1], rows[k + 1][1], rows[k + 1][2], rows[k][2]); }
    }
    return b.build(THREE);
  }
  /** Coconut in its husk: egg-shaped with three blunt edges, 26 cm long. */
  function coconutGeometry(THREE) {
    var g = new THREE.SphereGeometry(0.115, 9, 7), p = g.attributes.position, col = [];
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i) / 0.115, z = p.getZ(i), a = Math.atan2(z, x), k = (1 + 0.075 * Math.cos(a * 3)) * (1 - 0.10 * y);
      p.setXYZ(i, x * k, y * 0.14, z * k);
      var fibre = 0.80 + 0.22 * Math.sin(a * 11 + y * 2) * Math.sin(a * 7), cap = smooth(0.80, 0.96, y);
      col.push(mix(fibre, 0.42, cap), mix(fibre, 0.36, cap), mix(fibre, 0.30, cap));
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  /** Palm bark: grey-brown with uneven leaf scars and fine fibres. */
  function palmBarkTextures(THREE, scans) {
    if (scans) {
      var photo = scans.surfaces.get(THREE, "palm");
      photo.map.repeat.set(1, 6); photo.bump.repeat.set(1, 6);
      return photo;
    }
    var rings = 11;
    var out = paintSurface(THREE, 256, 512, function (u, v, texel) {
      var wave = (tileFbm(u, v, 4, 5, 3, 901) - 0.5) * 0.9 + Math.sin(u * 6.28318 + 1) * 0.12;
      var pos = v * rings + wave, cell = pos - Math.floor(pos), deep = 0.55 + 0.45 * hash(((Math.floor(pos) % rings) + rings) % rings, 3, 7);
      var scar = smooth(0.16, 0.02, Math.abs(cell - 0.12)) * deep, lip = smooth(0.12, 0.0, Math.abs(cell - 0.30));
      var fibre = tileFbm(u, v, 46, 14, 3, 911), blotch = tileFbm(u, v, 4, 6, 4, 921), split = smooth(0.05, 0, Math.abs(tileFbm(u, v, 22, 5, 2, 931) - 0.5)) * 0.35;
      var height = clamp01(0.55 + (fibre - 0.5) * 0.45 - scar * 0.55 + lip * 0.22 - split);
      var tone = 0.36 + height * 0.55 + (blotch - 0.5) * 0.34;
      texel[0] = tone * 0.95; texel[1] = tone * 0.90; texel[2] = tone * 0.82;
      texel[3] = height;
    });
    out.map.repeat.set(1, 5); out.bump.repeat.set(1, 5);
    return out;
  }
  /** Scaly bark of spruces and pines; without scans the common one. */
  function pineBarkTextures(THREE, scans, bark) {
    if (!scans) return bark;
    var photo = scans.surfaces.get(THREE, "pineBark");
    photo.map.repeat.set(1, 3); photo.bump.repeat.set(1, 3);
    return photo;
  }
  /** One leaflet: pale midrib, darker blade, dry tip. */
  function leafletTexture(THREE, stamps) {
    var w = 16, h = 64, data = new Uint8Array(w * h * 4);
    if (stamps) {
      /* The veins of a broad blade of grass, stretched over the whole leaflet. */
      var canvas = global.document.createElement("canvas"), g = canvas.getContext("2d");
      w = canvas.width = 32; h = canvas.height = 256; data = new Uint8Array(w * h * 4);
      g.fillStyle = "rgb(153,153,153)"; g.fillRect(0, 0, w, h);
      g.save(); g.scale(1, -1); g.drawImage(stamps.sheet, 774, 780, 26, 236, 0, -h, w, h); g.restore();
      var px = g.getImageData(0, 0, w, h).data;
    }
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4, u = Math.abs((x + 0.5) / w * 2 - 1), v = y / h, rib = smooth(0.22, 0.0, u), dry = smooth(0.86, 1, v);
        var tone = 0.72 + (px ? (px[i + 1] / 153 - 1) * 1.1 : 0.10 * hash(x, 1, 5)) + rib * 0.22 - u * 0.08;
        data[i] = 255 * clamp01(mix(tone * 0.80, 0.80, dry * 0.6)); data[i + 1] = 255 * clamp01(mix(tone * 0.86, 0.62, dry * 0.6));
        data[i + 2] = 255 * clamp01(mix(tone * 0.62, 0.36, dry * 0.6)); data[i + 3] = 255;
      }
    }
    var t = dataTexture(THREE, data, w, h, true);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }

  /** Upright crossed planes (plus one flat plane for crowns). */
  function standInGeometry(THREE, minY, maxY, flat) {
    var b = new Builder(), mid = (minY + maxY) / 2;
    for (var i = 0; i < 3; i++) {
      var a = i / 3 * Math.PI, c = Math.cos(a), s = Math.sin(a), ids = [];
      [[-1, 0], [1, 0], [1, 1], [-1, 1]].forEach(function (k) {
        var y = mix(minY, maxY, k[1]), p = [c * k[0] * 1.12, y, s * k[0] * 1.12];
        ids.push(b.vertex(p, [p[0], flat ? y - mid + 0.35 : 0.75, p[2]], (k[0] + 1) / 2, k[1], 1));
      });
      b.quad(ids[0], ids[1], ids[2], ids[3]);
    }
    if (flat) {
      var f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (k) {
        return b.vertex([k[0], 0.12, k[1]], [k[0] * 0.4, 1, k[1] * 0.4], (k[0] + 1) / 2, (k[1] + 1) / 2, 1);
      });
      b.quad(f[0], f[1], f[2], f[3]);
    }
    return b.build(THREE);
  }
  /** Photograph a crown from the side: the picture for its stand-in. */
  function bakeStandIn(THREE, renderer, geometry, map, minY, maxY, pixels) {
    var size = pixels || 256, target = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
    var scene = new THREE.Scene(), gpu = renderer.isWebGPURenderer;
    var material = gpu ? new THREE.MeshBasicNodeMaterial({ map: map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4, fog: false }) : new THREE.ShaderMaterial({
      side: THREE.DoubleSide, vertexColors: true, uniforms: { tMap: { value: map } },
      vertexShader: "varying vec2 vUv; varying vec3 vCol; void main() { vUv = uv; vCol = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D tMap; varying vec2 vUv; varying vec3 vCol; void main() {" +
        "vec4 c = texture2D(tMap, vUv); if (c.a < 0.4) discard; gl_FragColor = vec4(pow(c.rgb * vCol, vec3(1.0 / 2.2)), 1.0); }"
    });
    scene.add(new THREE.Mesh(geometry, material));
    var camera = new THREE.OrthographicCamera(-1.12, 1.12, maxY, minY, 0.1, 10);
    camera.position.set(0, 0, 5);
    var clear = renderer.getClearColor(new THREE.Color()).clone(), alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    var data = new Uint8Array(size * size * 4);
    /* WebGPU hands the pixels over a moment later, top row first. */
    if (gpu) renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size).then(function (rows) {
      for (var y = 0; y < size; y++) data.set(rows.subarray(y * size * 4, (y + 1) * size * 4), (size - 1 - y) * size * 4);
      for (var i = 0; i < data.length; i++) if (i % 4 < 3) data[i] = 255 * Math.pow(data[i] / 255, 1 / 2.2);
      fillTransparent(data);
      t.needsUpdate = true;
      target.dispose(); material.dispose();
    }); else renderer.readRenderTargetPixels(target, 0, 0, size, size, data);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    if (!gpu) { target.dispose(); material.dispose(); fillTransparent(data); }
    var t = dataTexture(THREE, data, size, size, true);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }

  /** Smooth only across shallow angles, so broken edges stay crisp. */
  function creaseNormals(THREE, g, limit) {
    var p = g.attributes.position, i, k, faces = [], at = {}, va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    function key(j) { return Math.round(p.getX(j) * 1e3) + "," + Math.round(p.getY(j) * 1e3) + "," + Math.round(p.getZ(j) * 1e3); }
    for (i = 0; i < p.count; i += 3) {
      va.fromBufferAttribute(p, i); vb.fromBufferAttribute(p, i + 1); vc.fromBufferAttribute(p, i + 2);
      var n = vb.sub(va).cross(vc.sub(va)).clone();
      faces.push({ n: n, u: n.clone().normalize() });
      for (k = 0; k < 3; k++) (at[key(i + k)] = at[key(i + k)] || []).push(i / 3);
    }
    var nor = new Float32Array(p.count * 3);
    for (i = 0; i < p.count; i++) {
      var own = faces[Math.floor(i / 3)], total = new THREE.Vector3();
      at[key(i)].forEach(function (f) { if (faces[f].u.dot(own.u) > limit) total.add(faces[f].n); });
      total.normalize().toArray(nor, i * 3);
    }
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  }

  /**
   * Rock: a ball cut by random planes, roughened, with hard edges where the
   * cuts meet. The same seed gives the same rock at every detail level.
   */
  function rockGeometry(THREE, detail, seed, meanRadius, flatten) {
    var r = randomSource(seed), cuts = [], i, k;
    for (i = 0; i < 15; i++) {
      var y = r() * 2 - 1, a = r() * 6.283, ring = Math.sqrt(1 - y * y);
      cuts.push([Math.cos(a) * ring, y, Math.sin(a) * ring, 0.58 + r() * 0.30]);
    }
    var g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, sum = 0;
    for (i = 0; i < p.count; i++) {
      var x = p.getX(i), yy = p.getY(i), z = p.getZ(i), dx = x, dy = yy, dz = z;
      for (k = 0; k < cuts.length; k++) {
        var c = cuts[k], over = x * c[0] + yy * c[1] + z * c[2] - c[3];
        if (over > 0) { x -= c[0] * over * 0.94; yy -= c[1] * over * 0.94; z -= c[2] * over * 0.94; }
      }
      var bump = 1 + 0.035 * Math.sin(dx * 7.1 + dy * 4.3 + seed) + 0.03 * Math.sin(dz * 9.7 - dy * 8.9 + seed * 2);
      p.setXYZ(i, x * bump, yy * bump * flatten, z * bump);
      sum += Math.hypot(x, yy, z);
    }
    g.scale(meanRadius * p.count / sum, meanRadius * p.count / sum, meanRadius * p.count / sum);
    creaseNormals(THREE, g, 0.80);
    g.deleteAttribute("uv");
    return g;
  }

  /* ---------- Shader patches (chained onto a material) ---------- */
  function patch(material, key, change) {
    var before = material.onBeforeCompile, beforeKey = material.customProgramCacheKey;
    var hadKey = Object.prototype.hasOwnProperty.call(material, "customProgramCacheKey");
    material.onBeforeCompile = function (shader, renderer) {
      if (before) before.call(material, shader, renderer);
      change(shader);
    };
    material.customProgramCacheKey = function () { return (hadKey ? beforeKey.call(material) : "") + "+" + key; };
    return material;
  }
  /**
   * Bark keeps its size on trunks of any width and height: whole repeats
   * around the trunk, so there is no seam. around/up: repeats per metre of an
   * instance's scale; the texture's own repeat is left out.
   */
  /** Bark of living trees is far greyer than its tint, which tells the kinds apart. */
  function weathered(material) {
    return patch(material, "weathered", function (shader) {
      shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15))) * vec3(1.08, 1.0, 0.90), diffuseColor.rgb, 0.42);");
    });
  }
  /**
   * Birch bark from close by: the peeling rings of a scanned palm trunk give
   * the painted white bark its grain and the black scars their ragged edges.
   */
  function peeling(THREE, material, scans) {
    if (!scans) return material;
    var photo = scans.surfaces.get(THREE, "palm");
    return patch(material, "peeling", function (shader) {
      shader.uniforms.uPeel = { value: photo.map };
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPeel;")
        .replace("#include <uv_vertex>", ["#include <uv_vertex>", "#ifdef USE_INSTANCING",
          "vPeel = uv * vec2(max(1.0, floor(length(instanceMatrix[0].xyz) * 0.9 + 0.5)), length(instanceMatrix[1].xyz) * 0.62);",
          "#else", "vPeel = uv * vec2(2.0, 8.0);", "#endif"].join("\n"));
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uPeel;\nvarying vec2 vPeel;")
        .replace("#include <map_fragment>", ["#include <map_fragment>", "{",
          "  float grain = texture2D(uPeel, vPeel).g / " + photo.mean[1].toFixed(4) + " - 1.0, light = dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15));",
          "  float low = 1.0 - smoothstep(0.58, 0.72, vMapUv.y);   // the thin top is tan, not black and white",
          "  float white = mix(1.0, smoothstep(0.15, 0.27, light + grain * 0.13), low);",
          "  vec3 pale = diffuseColor.rgb / max(light, 0.04) * mix(light, max(light, 0.55), low);",
          "  diffuseColor.rgb = mix(vec3(0.050, 0.044, 0.038) * (1.0 + 2.2 * grain), pale * (1.0 + 0.62 * grain), white);",
          "}"].join("\n"));
    });
  }
  function barkScale(material, around, up) {
    return patch(material, "bark-scale-" + around + "-" + up, function (shader) {
      function scaled(name) {
        return name + " = vec2(uv.x * max(1.0, floor(length(instanceMatrix[0].xyz) * " + around.toFixed(2) + " + 0.5)), uv.y * max(1.0, length(instanceMatrix[1].xyz) * " + up.toFixed(2) + "));";
      }
      shader.vertexShader = shader.vertexShader.replace("#include <uv_vertex>", ["#include <uv_vertex>", "#ifdef USE_INSTANCING",
        scaled("vMapUv"), "#ifdef USE_BUMPMAP", scaled("vBumpMapUv"), "#endif",
        "{ vec3 axis = instanceMatrix[1].xyz; float high = length(axis);",
        "  vMoss = vec4(normalize(mat3(instanceMatrix) * normal), axis.y / high > 0.93 ? position.y * high : 40.0); }",
        "#else", "vMoss = vec4(0.0, 1.0, 0.0, -1.0);", "#endif"].join("\n")).replace("#include <common>", "#include <common>\nvarying vec4 vMoss;");
      /* Damp foot of a standing trunk, moss on its shady side and on roots. */
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vMoss;")
        .replace("#include <color_fragment>", ["#include <color_fragment>", "/* Three.js defines USE_INSTANCING for the vertex shader only. */", "if (vMoss.w > -0.5) {",
          "  float high = max(vMoss.w, 0.0), shady = dot(normalize(vMoss.xyz), vec3(-0.35, 0.55, -0.80));",
          "  float rough = dot(diffuseColor.rgb, vec3(0.9));",
          "  float moss = smoothstep(0.25, 1.05, shady + 0.7 * exp(-high * 1.3) - high * 0.12 + (rough - 0.30) * 1.6);",
          "  diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 1.1, high));",
          "  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.19, 0.035) * (0.35 + rough * 2.4), moss * 0.7);",
          "}"].join("\n"));
    });
  }
  /**
   * Leaves: both card sides share the crown normal, sun shines through, and
   * leaves keep their coverage in small mipmaps instead of thinning out.
   */
  function foliage(material, faceUp, sprays) {
    return patch(material, "foliage" + (faceUp ? "-up" : "") + (sprays ? "-sprays" : ""), function (shader) {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <map_fragment>", [
          "#include <map_fragment>",
          "{",
          "  vec2 texels = vMapUv * vec2(textureSize(map, 0));",
          "  float level = 0.5 * log2(max(dot(dFdx(texels), dFdx(texels)), dot(dFdy(texels), dFdy(texels))));",
          "  diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + max(level, 0.0) * 0.28));",
          /* A spray seen edge-on is a line, not leaves: let it go. */
          sprays ? "  vec3 flat_ = cross(dFdx(vViewPosition), dFdy(vViewPosition));\n" +
            "  if (vMapUv.y < 0.5) diffuseColor.a *= smoothstep(0.10, 0.34, abs(dot(normalize(flat_), normalize(vViewPosition))));" : "",
          "}"].join("\n"))
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n" + (faceUp
          ? "normal = dot(normal, viewMatrix[1].xyz) < 0.0 ? -normal : normal;"
          : "normal = normalize(vNormal);"))
        .replace("#include <opaque_fragment>", [
          "#if NUM_DIR_LIGHTS > 0",
          "{",
          "  float through = pow(max(dot(-normalize(vViewPosition), directionalLights[0].direction), 0.0), 3.0);",
          "  outgoingLight += diffuseColor.rgb * directionalLights[0].color * through * vec3(0.34, 0.30, 0.10);",
          "}",
          "#endif",
          "#include <opaque_fragment>"].join("\n"));
    });
  }
  var ROCK_GLSL = [
    "uniform sampler2D uRockSurface;",
    "uniform sampler2D uRockMask;",
    "uniform float uMossTop;",
    "uniform float uRockObject;",
    "uniform float uRockMossScale;",
    "uniform float uRockLichenScale;",
    "uniform float uRockWorldSize;",
    "varying vec3 vRockPos;",
    "/* flat: a hash of it must not change from pixel to pixel. */ flat varying vec3 vRockOrigin;",
    "varying vec3 vRockNormal;",
    "varying float vRockScale;",
    "float rockHash(vec3 p) {",
    "  p = fract(p * 0.1031);",
    "  p += dot(p, p.zyx + 31.32);",
    "  return fract((p.x + p.y) * p.z);",
    "}",
    "vec3 rockWeights(vec3 n) {",
    "  vec3 w = pow(abs(n), vec3(5.0));",
    "  /* A direction that hardly shows counts for nothing, so it need not be read. */",
    "  w = max(w / max(w.x + w.y + w.z, 0.0001) - 0.04, 0.0);",
    "  return w / (w.x + w.y + w.z);",
    "}",
    "/* Triplanar sampling in world space: no UV stretching or seams on the",
    "   sculpted rocks, and cliff faces use exactly the same surface. */",
    "vec4 rockTriplanar(sampler2D tex, vec3 p, vec3 w) {",
    "  vec4 sum = vec4(0.0);",
    "  if (w.x > 0.0) sum += texture2D(tex, p.zy) * w.x;",
    "  if (w.y > 0.0) sum += texture2D(tex, p.xz) * w.y;",
    "  if (w.z > 0.0) sum += texture2D(tex, p.xy) * w.z;",
    "  return sum;",
    "}",
    "vec4 rockMaskSample(vec3 p, vec3 w, out vec3 relief) {",
    "  vec4 x = vec4(0.5), y = vec4(0.5), z = vec4(0.5);",
    "  if (w.x > 0.0) x = texture2D(uRockMask, p.zy);",
    "  if (w.y > 0.0) y = texture2D(uRockMask, p.xz);",
    "  if (w.z > 0.0) z = texture2D(uRockMask, p.xy);",
    "  vec2 sx = (x.ba - 0.5) * 2.0;",
    "  vec2 sy = (y.ba - 0.5) * 2.0;",
    "  vec2 sz = (z.ba - 0.5) * 2.0;",
    "  relief = w.x * vec3(0.0, sx.y, sx.x) + w.y * vec3(sy.x, 0.0, sy.y) +",
    "    w.z * vec3(sz.x, sz.y, 0.0);",
    "  return x * w.x + y * w.y + z * w.z;",
    "}"].join("\n");
  /**
   * Rock surface patch for a standard (PBR) material.
   *
   * amount: GLSL expression 0..1 for how much of the surface is bare rock;
   * it may use worldN. options: { environment, worldSize, detail, object,
   * mossScale, lichenScale }. The environment texture is baked by the game
   * over the island: R moisture, G forest shade, B river/lake/shore
   * wetness, A dry exposure (coast, volcano, high dry ground). That is what
   * lets forest and gorge rocks grow moss while exposed coastal and high
   * rocks stay mostly bare with a little lichen.
   */
  function rock(material, textures, amount, mossTop, options) {
    /* Cast from the lit side: shadows start right at the foot of a stone, and
       walls the sun only grazes are not hatched by their own shadow. */
    material.shadowSide = 0;   // THREE.FrontSide
    options = options || {};
    var surface = textures && textures.surface ? textures.surface : textures;
    var mask = textures && textures.mask ? textures.mask : surface;
    var environment = options.environment ||
      (textures && textures.environment) || null;
    var worldSize = options.worldSize ||
      (textures && textures.worldSize) || 1;
    var detail = options.detail == null ?
      (textures && textures.detail != null ? textures.detail : 2) : options.detail;
    var key = "rock-v6-" + amount + "-d" + detail + (environment ? "-env" : "");
    return patch(material, key, function (shader) {
      shader.uniforms.uRockSurface = { value: surface };
      shader.uniforms.uRockMask = { value: mask };
      if (environment) shader.uniforms.uRockEnvironment = { value: environment };
      shader.uniforms.uMossTop = { value: mossTop == null ? 100000 : mossTop };
      shader.uniforms.uRockObject = { value: options.object ? 1 : 0 };
      shader.uniforms.uRockMossScale = {
        value: options.mossScale == null ? 1 : options.mossScale
      };
      shader.uniforms.uRockLichenScale = {
        value: options.lichenScale == null ? 1 : options.lichenScale
      };
      shader.uniforms.uRockWorldSize = { value: worldSize };

      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", [
          "#include <common>",
          "varying vec3 vRockPos;",
          "flat varying vec3 vRockOrigin;",
          "varying vec3 vRockNormal;",
          "varying float vRockScale;"].join("\n"))
        .replace("#include <project_vertex>", [
          "#include <project_vertex>",
          "{",
          "  mat4 rockModel = modelMatrix;",
          "  #ifdef USE_INSTANCING",
          "    rockModel = modelMatrix * instanceMatrix;",
          "  #endif",
          "  vRockPos = (rockModel * vec4(transformed, 1.0)).xyz;",
          "  vRockOrigin = rockModel[3].xyz;",
          "  vRockNormal = normalize(mat3(rockModel) * normal);",
          "  vRockScale = max(length(rockModel[0].xyz),",
          "    max(length(rockModel[1].xyz), length(rockModel[2].xyz)));",
          "}"].join("\n"));

      var environmentGlsl = environment ?
        "vec4 rockEnv = texture2D(uRockEnvironment, vRockPos.xz / uRockWorldSize + 0.5);" :
        "vec4 rockEnv = vec4(0.48, 0.28, 0.08, 0.28);";
      var macroGlsl = detail >= 1 ? [
        "    vec3 rockMacroWeights = rockWeights(worldN.yzx);",
        "    vec4 rockMacroSurface = rockTriplanar(uRockSurface, rockMacroPos, rockMacroWeights);",
        "    vec3 rockMacroRelief;",
        "    vec4 rockMacroMask = rockMaskSample(rockMacroPos, rockMacroWeights, rockMacroRelief);",
        "    rockMacroRelief = rockMacroRelief.zxy;"].join("\n") : [
        "    vec4 rockMacroSurface = rockFineSurface;",
        "    vec4 rockMacroMask = rockFineMask;",
        "    vec3 rockMacroRelief = vec3(0.0);"].join("\n");
      var microGlsl = detail >= 2 ?
        [ "    /* The finest grain is even grey once a pixel covers much of a tile. */",
          "    vec4 rockMicroSurface = vec4(0.5);",
          "    float rockMicroPixel = max(length(dFdx(vRockPos)), length(dFdy(vRockPos))) / 0.78;",
          "    float rockMicroNear = 1.0 - smoothstep(0.25, 0.45, rockMicroPixel);",
          "    if (rockMicroNear > 0.0) {",
          "      vec3 q = (vRockPos + rockOffset * 2.13) / 0.78 + 0.41;",
          "      float lod = log2(max(rockMicroPixel * float(textureSize(uRockSurface, 0).x) * 0.7, 1.0));",
          "      rockMicroSurface = mix(rockMicroSurface, textureLod(uRockSurface, q.zy, lod) * rockW.x +",
          "        textureLod(uRockSurface, q.xz, lod) * rockW.y + textureLod(uRockSurface, q.xy, lod) * rockW.z, rockMicroNear);",
          "    }"].join("\n") :
        "    vec4 rockMicroSurface = vec4(0.5, 0.5, 0.5, rockFineSurface.a);";

      /* Capture the base colour before any ground-surface patch runs, then
         evaluate rock after it (at the roughness chunk): bare cliff replaces
         the meadow/gravel tint instead of being multiplied by it. */
      var groundHeightGlsl = shader.fragmentShader.indexOf("gSurfaceHeight") >= 0 ?
        "  gSurfaceHeight *= 1.0 - bare;" : "";
      /* How bare the rock is comes first: where it covers the ground completely,
         the ground need not be worked out (GROUND_SHOWN in ground-cover.js). */
      var rockFirst = [
          "vec3 rockBaseDiffuse = diffuseColor.rgb;",
          "vec3 rockWorldNormal = normalize(vRockNormal);",
          "float rockLum = dot(rockBaseDiffuse, vec3(0.2126, 0.7152, 0.0722)), rockBare;",
          "{",
          "  vec3 worldN = rockWorldNormal;",
          "  rockBare = clamp(" + amount + ", 0.0, 1.0);",
          "  float baseSat = max(rockBaseDiffuse.r, max(rockBaseDiffuse.g, rockBaseDiffuse.b)) -",
          "    min(rockBaseDiffuse.r, min(rockBaseDiffuse.g, rockBaseDiffuse.b));",
          "  /* Snowy cliff tops keep their snow instead of turning into rock. */",
          "  float snow = smoothstep(0.55, 0.78, rockLum) * (1.0 - smoothstep(0.07, 0.20, baseSat));",
          "  rockBare *= 1.0 - snow * 0.94;",
          "}"].join("\n");
      var rockMain = [
          "float rockRoughness = 0.96;",
          "vec3 rockReliefWorld = vec3(0.0);",
          "{",
          "  vec3 worldN = rockWorldNormal;",
          "  float bare = rockBare;",
          groundHeightGlsl,
          "  if (bare > 0.01) {",
          "    /* A stable seed per stone (its world origin) shifts the texture",
          "       slice and mineral tint, so neighbours never look cloned while",
          "       instancing stays untouched. Terrain gets no offset, so cliff",
          "       texture remains continuous with the ground. */",
          "    float seedA = rockHash(vRockOrigin * 0.173 + 11.7);",
          "    float seedB = rockHash(vRockOrigin * 0.311 + 47.3);",
          "    float seedC = rockHash(vRockOrigin * 0.097 + 83.9);",
          "    vec3 rockOffset = vec3(seedA, seedB, seedC) * 37.0 * uRockObject;",
          "    vec3 rockW = rockWeights(worldN);",
          "    /* Walls and slopes are many tiles wide: bent coordinates and,",
          "       further off, the broad pattern hide the repetition. */",
          "    vec3 rockBend = (1.0 - uRockObject) * (0.9 * sin(vRockPos.yzx * 0.17 + vRockPos.zxy * 0.09) +",
          "      0.22 * sin(vRockPos.zxy * 0.61 + vRockPos.yzx * 0.29 + 2.0));",
          "    vec3 rockFinePos = (vRockPos + rockBend + rockOffset) / 2.75;",
          "    float rockFar = smoothstep(0.012, 0.055, max(length(dFdx(vRockPos)), length(dFdy(vRockPos))) / 2.75);",
          "    float rockMacroTile = mix(15.0, clamp(vRockScale * 4.6, 1.7, 15.0), uRockObject);",
          "    vec3 rockMacroPos = (vRockPos.yzx + rockBend.zxy * 1.6 + rockOffset.zxy * 1.37) / rockMacroTile + 0.173;",
          "    vec4 rockFineSurface = rockTriplanar(uRockSurface, rockFinePos, rockW);",
          "    vec3 rockFineRelief;",
          "    vec4 rockFineMask = rockMaskSample(rockFinePos, rockW, rockFineRelief);",
          macroGlsl,
          "    rockFineSurface = mix(rockFineSurface, vec4(0.5, 0.5, 0.5, rockMacroSurface.a), rockFar * 0.85);",
          "    rockFineMask = mix(rockFineMask, rockMacroMask, rockFar * 0.85);",
          "    rockFineRelief *= 1.0 - rockFar * 0.7;",
          microGlsl,
          "    " + environmentGlsl,
          "    float rockHeight = rockFineSurface.a * 0.82 + rockMacroSurface.a * 0.18;",
          "    float rockSlope = length((rockFineMask.ba - 0.5) * 2.0);",
          "    float rockCavity = smoothstep(0.52, 0.16, rockHeight);",
          "    float rockCrack = smoothstep(0.46, 0.15, rockHeight) * smoothstep(0.16, 0.58, rockSlope);",
          "    float rockExposed = smoothstep(0.60, 0.88, rockHeight) * (1.0 - rockCrack);",
          "    float rockChip = smoothstep(0.40, 0.86, rockSlope) * smoothstep(0.46, 0.78, rockHeight) * (1.0 - rockCrack);",
          "    float rockDetailFade = exp(-length(vViewPosition) * 0.0042);",
          "",
          "    /* Mineral albedo: fine grain over broad warm/cool patches, plus a",
          "       per-stone tint from cool slate through warm brown-grey. */",
          "    vec3 rockMineral = rockFineSurface.rgb * 2.0;",
          "    vec3 rockMacroMineral = rockMacroSurface.rgb * 2.0;",
          "    vec3 rockSeedTint = mix(vec3(0.92, 0.98, 1.06), vec3(1.06, 0.98, 0.88), seedA);",
          "    rockSeedTint = mix(rockSeedTint, vec3(1.05, 0.90, 0.76), smoothstep(0.66, 0.92, seedB) * 0.35);",
          "    rockSeedTint = mix(rockSeedTint, vec3(0.93, 0.99, 0.91), smoothstep(0.72, 0.95, seedC) * 0.25);",
          "    rockSeedTint = mix(vec3(1.0), rockSeedTint, uRockObject);",
          "    vec3 rockAlbedo = rockBaseDiffuse * rockMineral * 1.08;",
          "    /* On mountains the broad pattern takes over where the fine one blurs. */",
          "    float rockBroad = rockFar * (1.0 - uRockObject);",
          "    rockAlbedo *= mix(vec3(1.0), rockMacroMineral, 0.20 + 0.50 * rockBroad);",
          "    rockAlbedo *= 1.0 - rockBroad * 0.45 * smoothstep(0.50, 0.18, rockMacroSurface.a);",
          "    /* Gullies and ribs down whole mountain sides. */",
          "    vec3 rockGullyRelief = vec3(0.0);",
          detail >= 1 ? [
            "    if (rockBroad > 0.02) {",
            "      vec3 q = (vRockPos + rockBend * 4.0) * vec3(1.0, 0.42, 1.0) / 74.0 + 0.31;",
            "      vec4 gully = rockTriplanar(uRockSurface, q, rockW);",
            "      rockMaskSample(q, rockW, rockGullyRelief);",
            "      rockGullyRelief *= rockBroad;",
            "      rockAlbedo *= mix(vec3(1.0), gully.rgb * 2.0, 0.55 * rockBroad);",
            "      rockAlbedo *= 1.0 - rockBroad * 0.50 * smoothstep(0.52, 0.22, gully.a);",
            "    }"].join("\n") : "",
          "    rockAlbedo *= rockSeedTint;",
          "    rockAlbedo *= mix(vec3(1.0), rockMicroSurface.rgb * 2.0, 0.15 * rockDetailFade);",
          "",
          "    /* Sedimentary strata follow world height, warped by the macro",
          "       relief, so boulders and cliffs read as the same geology. */",
          "    float rockStrataPhase = vRockPos.y * 0.40 + (rockMacroSurface.a - 0.5) * 2.3 +",
          "      seedA * 1.6 * uRockObject + sin(vRockPos.x * 0.018 + vRockPos.z * 0.013) * 0.65;",
          "    float rockStrata = 0.5 + 0.5 * sin(rockStrataPhase * 3.14159);",
          "    float rockStrataBand = smoothstep(0.16, 0.84, rockStrata);",
          "    /* Layers thinner than a pixel would shimmer on far mountains; on gentle",
          "       slopes they would look like ripples in sand. */",
          "    float rockStrataNear = (1.0 - smoothstep(0.12, 0.45, fwidth(vRockPos.y) * 0.40)) * max(uRockObject, smoothstep(0.62, 0.40, worldN.y));",
          "    rockStrataBand = mix(0.5, rockStrataBand, rockStrataNear);",
          "    float rockStrataLine = rockStrataNear * smoothstep(0.055, 0.0, abs(fract(rockStrataPhase + 0.5) - 0.5));",
          "    rockAlbedo *= 0.96 + rockStrataBand * 0.07;",
          "    rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(1.05, 0.96, 0.86), rockStrataBand * 0.18);",
          "    rockAlbedo *= 1.0 - rockStrataLine * 0.10;",
          "",
          "    /* Dark damp crevices, pale freshly chipped edges. */",
          "    rockAlbedo *= 1.0 - rockCavity * 0.13 - rockCrack * 0.20;",
          "    rockAlbedo *= 1.0 + rockExposed * 0.10;",
          "    rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(1.20, 1.16, 1.08) + vec3(0.016, 0.014, 0.010), rockChip * 0.52);",
          "    float rockBase = uRockObject * smoothstep(0.28, -0.85,",
          "      (vRockPos.y - vRockOrigin.y) / max(vRockScale, 0.001));",
          "    float rockLowGround = 1.0 - smoothstep(0.4, 4.6, vRockPos.y);",
          "    float rockDamp = clamp(rockCavity * 0.40 + rockCrack * 0.38 + rockBase * 0.36 +",
          "      rockEnv.b * 0.50 + rockEnv.r * 0.16 + rockLowGround * 0.26 - rockExposed * 0.22, 0.0, 1.0);",
          "    rockAlbedo *= mix(1.0, 0.70, rockDamp * 0.72);",
          "    rockAlbedo = mix(rockAlbedo, rockAlbedo * vec3(0.91, 0.99, 0.93), rockDamp * 0.34);",
          "",
          "    /* Moss: patch field thresholded by moisture, forest shade, water",
          "       proximity, exposure, altitude, orientation (up and shaded north",
          "       faces), base and crevices. Some stones stay almost bare. */",
          "    float rockUp = smoothstep(-0.18, 0.72, worldN.y);",
          "    float rockShadeSide = 0.5 - 0.5 * worldN.z;",
          "    float rockAltitude = smoothstep(0.7, 3.2, vRockPos.y) *",
          "      (1.0 - smoothstep(uMossTop * 0.68, uMossTop, vRockPos.y));",
          "    float rockBasalt = 1.0 - smoothstep(0.022, 0.082, rockLum);",
          "    float rockEnvSuit = clamp(0.22 + rockEnv.r * 0.46 + rockEnv.g * 0.42 +",
          "      rockEnv.b * 0.58 - rockEnv.a * 0.54, 0.0, 1.25);",
          "    float rockOrientation = clamp(0.34 + rockUp * 0.48 + rockShadeSide * 0.22 +",
          "      rockBase * 0.34 + rockCavity * 0.26 - rockExposed * 0.16, 0.0, 1.25);",
          "    float rockSuitability = rockEnvSuit * rockOrientation * rockAltitude *",
          "      (1.0 - rockBasalt * 0.94) * uRockMossScale;",
          "    rockSuitability *= mix(1.0, 0.55 + seedB * 0.75, uRockObject);",
          "    float rockMossPotential = 0.5 + (rockFineMask.r * 0.58 + rockMacroMask.r * 0.42 - 0.5) * 1.25;",
          "    float rockMossThreshold = mix(0.72, 0.30, clamp(rockSuitability, 0.0, 1.0));",
          "    float rockMoss = smoothstep(rockMossThreshold, rockMossThreshold + 0.17,",
          "      rockMossPotential + (rockFineSurface.a - 0.5) * 0.09);",
          "    rockMoss = clamp(rockMoss * bare, 0.0, 0.92);",
          "    vec3 rockMossColor = mix(vec3(0.018, 0.052, 0.012), vec3(0.052, 0.112, 0.026), rockFineMask.r);",
          "    rockMossColor = mix(rockMossColor, vec3(0.105, 0.155, 0.040),",
          "      smoothstep(0.60, 0.90, rockFineSurface.a) * 0.32);",
          "    rockMossColor *= 0.78 + rockMicroSurface.a * 0.42;",
          "    rockAlbedo = mix(rockAlbedo, rockMossColor, rockMoss * 0.82);",
          "",
          "    /* Lichen: sparse pale sage/grey crusts with occasional ochre spots,",
          "       favouring exposed faces where moss cannot hold. */",
          "    float rockLichenPotential = max(rockFineMask.g, rockMacroMask.g * 0.84);",
          "    float rockLichenSuit = clamp(0.38 + rockUp * 0.45 + rockExposed * 0.38 +",
          "      rockEnv.a * 0.34 - rockEnv.r * 0.12, 0.0, 1.2) *",
          "      (0.35 + 0.65 * rockAltitude) * (1.0 - rockBasalt * 0.75) * uRockLichenScale;",
          "    float rockLichen = smoothstep(0.30, 0.60, rockLichenPotential * rockLichenSuit) *",
          "      (1.0 - rockMoss * 0.86) * bare;",
          "    vec3 rockLichenColor = mix(vec3(0.220, 0.270, 0.170), vec3(0.400, 0.420, 0.290), rockMacroMask.r);",
          "    rockLichenColor = mix(rockLichenColor, vec3(0.375, 0.155, 0.035),",
          "      smoothstep(0.74, 0.94, rockMacroMineral.r) * 0.65);",
          "    rockAlbedo = mix(rockAlbedo, rockLichenColor, rockLichen * 0.78);",
          "",
          "    diffuseColor.rgb = mix(diffuseColor.rgb, rockAlbedo, bare);",
          "",
          "    /* Roughness variation: dry exposed stone is matte, damp crevices",
          "       and wet bases keep a subtle sheen in the sun. */",
          "    float rockRough = 0.965 - rockExposed * 0.045 - rockChip * 0.075 +",
          "      rockMoss * 0.025 + rockLichen * 0.018;",
          "    rockRough = mix(rockRough, 0.58, rockDamp * 0.60);",
          "    rockRough = mix(rockRough, 0.42,",
          "      rockDamp * smoothstep(0.52, 0.92, rockEnv.b + rockBase * 0.38) * 0.48);",
          "    rockRoughness = clamp(rockRough, 0.38, 0.99);",
          "",
          "    /* Relief normal from the height slope; moss softens it, distance",
          "       fades it so far cliffs do not shimmer. */",
          "    rockReliefWorld = (rockFineRelief * 0.42 + rockMacroRelief * (0.07 + 0.55 * rockBroad)) *",
          "      (0.34 + 0.66 * max(rockDetailFade, rockBroad * 0.6)) * bare * (1.0 - rockMoss * 0.55) + rockGullyRelief * 0.60 * bare;",
          "  }",
          "}"].join("\n");
      var hasRoughness = shader.fragmentShader.indexOf("#include <roughnessmap_fragment>") >= 0;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\n" +
          (environment ? "uniform sampler2D uRockEnvironment;\n" : "") + "#define GROUND_SHOWN (rockBare < 0.99)\n" + ROCK_GLSL)
        .replace("#include <color_fragment>",
          "#include <color_fragment>\n" + rockFirst +
          (hasRoughness ? "" : "\n" + rockMain))
        .replace("#include <roughnessmap_fragment>", rockMain +
          "\n#include <roughnessmap_fragment>\n" +
          "roughnessFactor = mix(roughnessFactor, rockRoughness, rockBare);")
        .replace("#include <normal_fragment_maps>", [
          "#include <normal_fragment_maps>",
          "if (rockBare > 0.01) {",
          "  vec3 rockPerturbed = normalize(rockWorldNormal + rockReliefWorld);",
          "  normal = normalize((viewMatrix * vec4(rockPerturbed, 0.0)).xyz);",
          "}"].join("\n"));
    });
  }

  /**
   * Create all shared parts once. The renderer is needed for stand-ins.
   * options: { quality, rockEnvironment, rockWorldSize } - quality scales
   * the rock texture resolution, anisotropy and shader detail tiers.
   */
  function create(THREE, renderer, options) {
    options = options || {};
    var quality = options.quality || "high";
    var detail = quality === "low" ? 0 : quality === "medium" ? 1 : 2;
    var maxAnisotropy = 8;
    try {
      if (renderer && renderer.capabilities) {
        maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
      }
    } catch (e) { /* Keep the conservative default. */ }
    var anisotropy = Math.min(maxAnisotropy,
      quality === "low" ? 4 : quality === "medium" ? 8 : 16);
    var stamps = options.scans && options.scans.leaves;
    var atlas = foliageAtlas(THREE, stamps), birchLeaves = birchAtlas(THREE, stamps), willowLeaves = willowAtlas(THREE, stamps), bark = barkTextures(THREE, options.scans);
    var scans = options.scans, rockTex = scans ? {
      surface: dataTexture(THREE, scans.rock, scans.size, scans.size, false, anisotropy),
      mask: dataTexture(THREE, scans.rockMask, scans.size, scans.size, false, anisotropy)
    } : rockTextures(THREE, quality === "low" ? 256 : 512, anisotropy);
    rockTex.environment = options.rockEnvironment || null;
    rockTex.worldSize = options.rockWorldSize || 1;
    rockTex.detail = detail;
    var geo = {
      canopy: crownGeometry(THREE, 15, 9, 0.62, 0, 501),
      canopyBirch: birchCrownGeometry(THREE, 72, 0.74, 0.70, 505),
      canopyBirchMid: birchCrownGeometry(THREE, 26, 1.08, 0.95, 505),
      canopyBirchFar: standInGeometry(THREE, -1.2, 1.02, true),
      canopyWillow: willowCrownGeometry(THREE, 76, 0.52, 4, 506),
      canopyWillowMid: willowCrownGeometry(THREE, 26, 0.92, 3, 506),
      canopyWillowFar: standInGeometry(THREE, -1.5, 0.92, true),
      canopyBig: crownGeometry(THREE, 58, 9, 0.34, 2, 502),
      canopyMid: crownGeometry(THREE, 9, 2, 1.12, 0, 501),
      canopyFar: standInGeometry(THREE, -1.02, 1.02, true),
      pine: pineGeometry(THREE, 15, 8, 503, 1, 2),
      pineMid: pineGeometry(THREE, 9, 5, 503, 1.35, 1),
      shrub: shrubGeometry(THREE, 58, 504),
      pineFar: standInGeometry(THREE, -0.08, 1.12, false),
      rock: rockGeometry(THREE, 2, 21, 0.95, 0.9),
      rockFar: rockGeometry(THREE, 0, 21, 0.95, 0.9),
      boulders: [31, 32, 33, 34].map(function (seed) { return rockGeometry(THREE, 5, seed, 1, 0.88); })
    };
    var maps = {
      foliage: atlas,
      canopyFar: bakeStandIn(THREE, renderer, geo.canopy, atlas, -1.02, 1.02),
      canopyBirchFar: bakeStandIn(THREE, renderer, geo.canopyBirch, birchLeaves, -1.2, 1.02),
      canopyWillowFar: bakeStandIn(THREE, renderer, geo.canopyWillow, willowLeaves, -1.5, 0.92),
      pineFar: bakeStandIn(THREE, renderer, geo.pine, atlas, -0.08, 1.12),
      leaflet: leafletTexture(THREE, stamps)
    };
    geo.frond = frondGeometry(THREE, 23);
    geo.frondFar = frondCard(THREE, 5);
    geo.palmHeart = palmHeartGeometry(THREE);
    geo.coconut = coconutGeometry(THREE);
    var spread = frondGeometry(THREE, 23, true);
    spread.scale(2, 1, 1);
    maps.frond = bakeStandIn(THREE, renderer, spread, maps.leaflet, -0.02, 1.06, 512);
    spread.dispose();
    function leaves(map, leafOptions, Kind) {
      return foliage(new (Kind || THREE.MeshLambertMaterial)(Object.assign({
        map: map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true
      }, leafOptions)), false, map === atlas);
    }
    return {
      frondMaterial: function (far) {
        return foliage(new THREE.MeshLambertMaterial(far
          ? { map: maps.frond, alphaTest: 0.5, side: THREE.DoubleSide }
          : { map: maps.leaflet, vertexColors: true, side: THREE.DoubleSide }), true);
      },
      geo: geo, maps: maps, bark: bark, birchBark: birchBarkTextures(THREE), birchLimb: birchLimbTexture(THREE), palmBark: palmBarkTextures(THREE, options.scans),
      pineBark: pineBarkTextures(THREE, options.scans, bark),
      rockTexture: rockTex.surface,
      rockMaskTexture: rockTex.mask,
      rockTextures: rockTex,
      leafMaterial: function (color) { return leaves(atlas, { color: color == null ? 0xffffff : color }); },
      birchLeafMaterial: function () { return leaves(birchLeaves); },
      willowLeafMaterial: function () { return leaves(willowLeaves); },
      farMaterial: function (kind) { return leaves(maps[kind]); },
      rockMaterial: function (color, mossTop, rockOptions) {
        var material = new THREE.MeshStandardMaterial({
          color: color == null ? 0xffffff : color,
          roughness: 0.96, metalness: 0, envMapIntensity: 0.32
        });
        return rock(material, rockTex, "1.0", mossTop,
          Object.assign({ object: true }, rockOptions || {}));
      }
    };
  }

  InselAdventure.NatureModels = {
    create: create, foliage: foliage, barkScale: barkScale, weathered: weathered, peeling: peeling, rock: rock, creaseNormals: creaseNormals,
    textureTools: { randomSource: randomSource, tileFbm: tileFbm, dataTexture: dataTexture, paintSurface: paintSurface, drawLeaf: drawLeaf }
  };
})(typeof window !== "undefined" ? window : globalThis);
