/* Ascii-arti — image to ASCII conversion engine */
(function (AA) {
  'use strict';
  var U = AA.util;

  var PRESETS = [
    { id: 'standard', name: 'Standard', ramp: ' .:-=+*#%@', color: 'mono', contrast: 1.15, brightness: 1.0 },
    { id: 'blocks', name: 'Blocks', ramp: ' ░▒▓█', color: 'color', contrast: 1.1, brightness: 1.0 },
    { id: 'blocksWide', name: 'Wide Blocks', ramp: ' ▁▂▃▄▅▆▇█', color: 'mono', contrast: 1.2, brightness: 1.0 },
    { id: 'braille', name: 'Braille', ramp: ' ⠁⠃⠇⠏⠟⠿⠾⠷⠹⠼', color: 'mono', contrast: 1.3, brightness: 1.0, aspect: 2 },
    { id: 'minimal', name: 'Minimal', ramp: ' #', color: 'mono', contrast: 1.6, brightness: 1.0 },
    { id: 'binary', name: 'Binary', ramp: ' 01', color: 'mono', contrast: 1.4, brightness: 1.05 },
    { id: 'dots', name: 'Dots', ramp: ' .:*#', color: 'mono', contrast: 1.25, brightness: 1.0 },
    { id: 'circles', name: 'Circles', ramp: ' ·oO0@', color: 'mono', contrast: 1.2, brightness: 1.0 },
    { id: 'smooth', name: 'Smooth', ramp: '░▒▓█', color: 'color', contrast: 1.05, brightness: 1.02 }
  ];

  /* Convert an image to a grid of cells.
     opts: { width, ramp, aspect, brightness, contrast, invert, colorMode ('mono'|'color'|'gray'),
             threshold, dither (bool), fgColor, bgColor, gamma } */
  function convert(img, opts) {
    opts = opts || {};
    var targetW = Math.max(4, Math.min(500, opts.width || 120));
    var aspect = opts.aspect || 2;          /* char cell height/width ratio */
    var ramp = opts.ramp || ' .:-=+*#%@';
    var brightness = opts.brightness === undefined ? 1 : opts.brightness;
    var contrast = opts.contrast === undefined ? 1.15 : opts.contrast;
    var gamma = opts.gamma || 1;
    var invert = !!opts.invert;
    var colorMode = opts.colorMode || 'mono';
    var threshold = opts.threshold === undefined ? -1 : opts.threshold;
    var dither = !!opts.dither;

    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;

    var targetH = Math.max(4, Math.min(400, Math.round(targetW * (ih / iw) / aspect)));

    var cv = document.createElement('canvas');
    cv.width = targetW; cv.height = targetH;
    var ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);
    var data;
    try {
      data = ctx.getImageData(0, 0, targetW, targetH).data;
    } catch (e) {
      return null; /* tainted canvas */
    }

    var cells = new Array(targetW * targetH);
    var rampLen = ramp.length;

    /* optional Bayer 4x4 dither matrix */
    var bayer = [
      0, 8, 2, 10,
      12, 4, 14, 6,
      3, 11, 1, 9,
      15, 7, 13, 5
    ];

    for (var y = 0; y < targetH; y++) {
      for (var x = 0; x < targetW; x++) {
        var i = (y * targetW + x) * 4;
        var r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];

        /* luminance */
        var lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        /* alpha blend onto black */
        if (a < 255) lum *= a / 255;

        /* brightness / contrast / gamma */
        lum = lum * brightness;
        lum = (lum - 0.5) * contrast + 0.5;
        lum = Math.pow(U.clamp(lum, 0, 1), 1 / gamma);
        if (invert) lum = 1 - lum;

        var ch;
        if (threshold >= 0) {
          ch = lum >= threshold / 100 ? ramp.charAt(rampLen - 1) : ' ';
        } else {
          var t = lum;
          if (dither) {
            var threshold2 = (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
            /* dither across ramp levels */
            var level = Math.floor(t * (rampLen - 1));
            var frac = t * (rampLen - 1) - level;
            if (frac > threshold2) level++;
            level = U.clamp(level, 0, rampLen - 1);
            ch = ramp.charAt(level);
          } else {
            ch = ramp.charAt(U.clamp(Math.round(t * (rampLen - 1)), 0, rampLen - 1));
          }
        }

        var fg = null, bg = null;
        if (colorMode === 'color') {
          fg = U.rgbToHex(r, g, b);
          if (opts.bgMode === 'cellbg') bg = '#000000';
        } else if (colorMode === 'gray') {
          var gv = Math.round(U.clamp(lum, 0, 1) * 255);
          fg = U.rgbToHex(gv, gv, gv);
        } else {
          fg = opts.fgColor || '#e8ecf2';
          if (opts.colorize && a > 8) {
            /* subtle colorization from source hue */
            var maxc = Math.max(r, g, b), minc = Math.min(r, g, b);
            if (maxc - minc > 24) {
              var tint = U.mixColor(U.parseColor(fg), { r: r, g: g, b: b, a: 1 }, 0.65);
              fg = U.colorToHex(tint);
            }
          }
        }
        if (ch === ' ' && colorMode !== 'color') fg = null;

        cells[y * targetW + x] = { ch: ch, fg: fg, bg: bg };
      }
    }

    return { w: targetW, h: targetH, cells: cells };
  }

  /* place converted grid into doc as a new layer at offset */
  function placeIntoDoc(doc, conv, ox, oy, layerName) {
    ox = ox === undefined ? 0 : ox;
    oy = oy === undefined ? 0 : oy;
    var layer = doc.addLayer(layerName || 'ASCII Import');
    for (var y = 0; y < conv.h; y++) {
      for (var x = 0; x < conv.w; x++) {
        var tx = ox + x, ty = oy + y;
        if (!doc.inBounds(tx, ty)) continue;
        var c = conv.cells[y * conv.w + x];
        layer.cells[ty * layer.w + tx] = { ch: c.ch, fg: c.fg, bg: c.bg };
      }
    }
    return layer;
  }

  function replaceLayer(doc, conv, layerIndex) {
    var layer = doc.layers[layerIndex] || doc.activeLayer();
    for (var i = 0; i < layer.cells.length; i++) layer.cells[i] = { ch: ' ', fg: null, bg: null };
    var ox = Math.floor((doc.w - conv.w) / 2);
    var oy = Math.floor((doc.h - conv.h) / 2);
    for (var y = 0; y < conv.h; y++) {
      for (var x = 0; x < conv.w; x++) {
        var tx = ox + x, ty = oy + y;
        if (!doc.inBounds(tx, ty)) continue;
        var c = conv.cells[y * conv.w + x];
        layer.cells[ty * layer.w + tx] = { ch: c.ch, fg: c.fg, bg: c.bg };
      }
    }
    return layer;
  }

  AA.image2ascii = {
    PRESETS: PRESETS,
    convert: convert,
    placeIntoDoc: placeIntoDoc,
    replaceLayer: replaceLayer
  };
})(window.AA);
