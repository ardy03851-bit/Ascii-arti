/* Ascii-arti — brush engine: 12 brushes, stamps, pressure, scatter, spacing */
(function (AA) {
  'use strict';
  var U = AA.util;

  /*
    Each brush: {
      id, name, icon (ascii), desc,
      size: default size (cells),
      spacing: fraction of size between stamps,
      round: whether stamps are circular,
      hardness: 0..1 edge softness,
      charMode: 'fixed' | 'ramp' | 'cycle' | 'random' | 'auto'
      colorMode: 'fg' | 'bg' | 'both' | 'alt' | 'gradient' | 'palette'
      apply: function(ctx) — ctx gives stamp placement info
    }
  */

  var BRUSHES = [
    { id: 'pencil', name: 'Pencil', icon: '/', desc: 'Precise 1-cell mark', size: 1, spacing: 0.2, round: false, hardness: 1, charMode: 'fixed', colorMode: 'fg', autoOpacityDefault: true },
    { id: 'round', name: 'Round Brush', icon: 'O', desc: 'Soft circular strokes', size: 3, spacing: 0.25, round: true, hardness: 0.7, charMode: 'fixed', colorMode: 'fg' },
    { id: 'calligraphy', name: 'Calligraphy', icon: '\\', desc: 'Angled nib, width varies', size: 4, spacing: 0.15, round: false, hardness: 1, charMode: 'fixed', colorMode: 'fg', angle: 0.6 },
    { id: 'airbrush', name: 'Airbrush', icon: '*', desc: 'Soft spray buildup', size: 6, spacing: 0.12, round: true, hardness: 0.25, charMode: 'fixed', colorMode: 'fg', flowScale: 0.35 },
    { id: 'marker', name: 'Marker', icon: '=', desc: 'Broad translucent band', size: 3, spacing: 0.3, round: false, hardness: 0.9, charMode: 'fixed', colorMode: 'fg', opacityScale: 0.55 },
    { id: 'spray', name: 'Spray Can', icon: '.', desc: 'Random particle scatter', size: 7, spacing: 0.1, round: true, hardness: 0.4, charMode: 'random', colorMode: 'fg', scatterScale: 1 },
    { id: 'ramp', name: 'Shading Ramp', icon: '#', desc: 'Pressure picks ramp char', size: 3, spacing: 0.2, round: true, hardness: 0.8, charMode: 'ramp', colorMode: 'fg' },
    { id: 'dither', name: 'Dither', icon: ':', desc: 'Checkerboard density', size: 4, spacing: 0.5, round: false, hardness: 1, charMode: 'fixed', colorMode: 'fg', pattern: 'checker' },
    { id: 'chain', name: 'Charset Cycle', icon: '~', desc: 'Cycles through charset', size: 2, spacing: 0.25, round: false, hardness: 1, charMode: 'cycle', colorMode: 'fg' },
    { id: 'palette', name: 'Palette Jitter', icon: '%', desc: 'Random palette color', size: 2, spacing: 0.3, round: true, hardness: 0.9, charMode: 'fixed', colorMode: 'palette' },
    { id: 'gradient', name: 'Gradient Pen', icon: '>', desc: 'Color blends along stroke', size: 3, spacing: 0.2, round: true, hardness: 0.85, charMode: 'fixed', colorMode: 'gradient' },
    { id: 'outline', name: 'Outline', icon: '[]', desc: 'Draws hollow shapes', size: 5, spacing: 0.3, round: true, hardness: 1, charMode: 'fixed', colorMode: 'fg', hollow: true },
    { id: 'eraser', name: 'Eraser', icon: 'x', desc: 'Clear cells to empty', size: 2, spacing: 0.2, round: true, hardness: 0.9, charMode: 'erase', colorMode: 'none' },
    { id: 'text', name: 'Text Stamp', icon: 'Aa', desc: 'Stamps typed characters', size: 1, spacing: 1, round: false, hardness: 1, charMode: 'fixed', colorMode: 'fg', textMode: true }
  ];

  function getBrush(id) {
    for (var i = 0; i < BRUSHES.length; i++) if (BRUSHES[i].id === id) return BRUSHES[i];
    return BRUSHES[0];
  }

  /* Evaluate brush settings combining brush defaults + user settings */
  function currentBrush() {
    var id = AA.state.brushId;
    var b = getBrush(id);
    var s = AA.state.settings;
    return {
      def: b,
      size: Math.max(1, s.brushSize),
      opacity: U.clamp(s.brushOpacity / 100, 0.05, 1),
      autoOpacity: s.autoOpacity,
      autoSize: s.autoSize,
      pressureSize: s.pressureSize,
      pressureOpacity: s.pressureOpacity,
      spacing: s.spacing,
      flow: U.clamp(s.flow / 100, 0.05, 1),
      scatter: s.scatter,
      hardness: U.clamp(s.hardness / 100, 0, 1)
    };
  }

  /* Produce stamp cells for one stamp placement.
     Returns array of {dx, dy, ch, fg, bg, alpha} in brush-local offsets. */
  function stampCells(brush, opts) {
    var size = opts.size;
    var def = brush.def;
    var out = [];
    var half = (size - 1) / 2;
    var state = AA.state;
    var charsets = AA.charsets;
    var charset = charsets.getCharset(state.charsetId);
    var ramp = charsets.getRamp(state.rampId);

    var mainChar = state.char;
    var mainFg = state.fg;
    var mainBg = state.bg;

    if (def.charMode === 'erase') {
      /* eraser handled by caller */
    }

    var y0 = 0, y1 = size - 1, x0 = 0, x1 = size - 1;
    if (def.round || def.hollow) {
      /* bounding already size x size */
    }

    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var dx = x - half, dy = y - half;
        var r = size > 1 ? Math.sqrt(dx * dx + dy * dy) / (size / 2) : 0;

        if (def.round || def.hollow) {
          if (r > 1) continue;
          if (def.hollow && r < 0.55 && size > 2) continue;
        }
        if (def.pattern === 'checker') {
          if ((x + y) % 2 !== 0) continue;
        }
        if (def.angle !== undefined) {
          /* calligraphy: elliptical falloff along angle */
          var ca = Math.cos(def.angle), sa = Math.sin(def.angle);
          var proj = Math.abs(dx * ca + dy * sa);
          var perp = Math.abs(-dx * sa + dy * ca);
          if (proj > size / 2 || perp > size / 4) continue;
        }

        /* hardness → alpha falloff */
        var alpha = 1;
        if (def.hardness < 1 && size > 1) {
          var edge = def.hardness;
          if (r > edge) alpha = Math.max(0, 1 - (r - edge) / Math.max(0.001, 1 - edge));
          alpha = alpha * alpha;
        }
        if (def.flowScale) alpha *= def.flowScale;
        if (opts.alphaMul !== undefined) alpha *= opts.alphaMul;
        if (alpha <= 0.02) continue;

        /* scatter offset */
        var ox = 0, oy = 0;
        if (opts.scatter > 0) {
          ox = Math.round((Math.random() - 0.5) * opts.scatter * size * (def.scatterScale || 1));
          oy = Math.round((Math.random() - 0.5) * opts.scatter * size * (def.scatterScale || 1));
        }

        /* char selection */
        var ch = mainChar;
        if (def.charMode === 'ramp') {
          var t = opts.pressure !== undefined ? opts.pressure : 0.6;
          ch = charsets.rampChar(ramp.chars, U.clamp(t, 0, 1));
        } else if (def.charMode === 'cycle') {
          var idx = (opts.cycleIndex + y * size + x) % charset.chars.length;
          ch = charset.chars.charAt(idx);
        } else if (def.charMode === 'random') {
          ch = charset.chars.charAt(Math.floor(Math.random() * charset.chars.length));
          if (ch === ' ') ch = mainChar;
        }

        /* color selection */
        var fg = null, bg = null;
        var cm = state.colorMode;
        if (def.colorMode === 'palette') {
          fg = state.palette[Math.floor(Math.random() * state.palette.length)];
        } else if (def.colorMode === 'gradient') {
          var gt = opts.gradT !== undefined ? opts.gradT : 0.5;
          var from = U.parseColor(state.fg), to = U.parseColor(opts.gradTo || state.bg);
          fg = U.colorToHex(U.mixColor(from || { r: 255, g: 255, b: 255 }, to || { r: 0, g: 0, b: 0 }, gt));
        } else if (def.colorMode === 'fg' || def.colorMode === 'both') {
          if (cm === 'bg' || cm === 'both') bg = mainBg;
          if (cm === 'fg' || cm === 'both') fg = mainFg;
        } else if (def.colorMode === 'none') {
          fg = null; bg = null;
        }

        if (opts.colorOverride) { fg = opts.colorOverride.fg; bg = opts.colorOverride.bg; }

        out.push({ dx: Math.round(dx) + ox, dy: Math.round(dy) + oy, ch: ch, fg: fg, bg: bg, alpha: alpha });
      }
    }
    return out;
  }

  /* Walk a stroke path producing stamp positions with spacing */
  function walkPath(x0, y0, x1, y1, spacing, cb) {
    var d = U.dist(x0, y0, x1, y1);
    if (d === 0) { cb(x1, y1, 0); return; }
    var step = Math.max(0.35, spacing);
    var n = Math.floor(d / step);
    for (var i = 0; i <= n; i++) {
      var t = (i * step) / d;
      cb(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, t);
    }
  }

  AA.brushes = {
    BRUSHES: BRUSHES,
    getBrush: getBrush,
    currentBrush: currentBrush,
    stampCells: stampCells,
    walkPath: walkPath
  };
})(window.AA);
