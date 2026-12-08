/* Ascii-arti — tools: brush, fill, shapes, gradient, text, eyedropper, select, lasso, wand, move */
(function (AA) {
  'use strict';
  var U = AA.util;
  var G = null; /* lazy AA.grid */

  function grid() { return G || (G = AA.grid); }

  /* ============ tool registry ============ */
  var TOOLS = {
    brush: { id: 'brush', name: 'Brush', key: 'B', icon: '/', hint: 'Paint with current brush' },
    eraser: { id: 'eraser', name: 'Eraser', key: 'E', icon: 'x', hint: 'Erase cells' },
    fill: { id: 'fill', name: 'Fill', key: 'G', icon: '~', hint: 'Flood fill region' },
    line: { id: 'line', name: 'Line', key: 'L', icon: '\\', hint: 'Draw straight line' },
    rect: { id: 'rect', name: 'Rectangle', key: 'R', icon: '[]', hint: 'Draw rectangle' },
    ellipse: { id: 'ellipse', name: 'Ellipse', key: 'O', icon: '()', hint: 'Draw ellipse' },
    gradient: { id: 'gradient', name: 'Gradient', key: 'D', icon: '==', hint: 'Drag gradient fill' },
    text: { id: 'text', name: 'Text', key: 'T', icon: 'Aa', hint: 'Type text on canvas' },
    picker: { id: 'picker', name: 'Eyedropper', key: 'I', icon: '.', hint: 'Pick color or char' },
    stamp: { id: 'stamp', name: 'Stamp', key: 'S', icon: '*', hint: 'Stamp a pattern' },
    select: { id: 'select', name: 'Select', key: 'M', icon: '[]', hint: 'Rectangular selection' },
    lasso: { id: 'lasso', name: 'Lasso', key: 'Q', icon: '()', hint: 'Freehand selection' },
    wand: { id: 'wand', name: 'Magic Wand', key: 'W', icon: '/', hint: 'Select by color/char' },
    move: { id: 'move', name: 'Move', key: 'V', icon: '<>', hint: 'Move selection or layer' },
    pan: { id: 'pan', name: 'Pan', key: 'H', icon: '^v', hint: 'Pan the canvas' },
    zoom: { id: 'zoom', name: 'Zoom', key: 'Z', icon: '+-', hint: 'Click to zoom' }
  };

  /* ============ shared painting ============ */

  function beginPaint(doc, label) {
    AA.history.begin(label);
  }
  function commitPaint() {
    var e = AA.history.commit();
    if (e) AA.bus.emit('history:changed');
  }

  function applyStamp(doc, layer, sx, sy, cells, pressure, isEraser) {
    var w = layer.w, h = layer.h;
    var sel = doc.selection;
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      var x = sx + c.dx, y = sy + c.dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      if (sel && !doc.selectionAt(x, y)) continue;
      var idx = y * w + x;
      var cell = layer.cells[idx];

      if (isEraser) {
        if (cell.ch === ' ' && !cell.bg && !cell.fg) continue;
        AA.history.write(layer, idx, { ch: ' ', fg: null, bg: null });
        continue;
      }

      var fg = c.fg, bg = c.bg, ch = c.ch;
      /* alpha blending against existing cell */
      var a = c.alpha;
      if (a < 0.999 && fg && cell.fg) {
        var mixed = U.mixColor(U.parseColor(cell.fg), U.parseColor(fg), a);
        fg = U.colorToHex(mixed);
      }
      if (a < 0.999 && bg && cell.bg) {
        var mixedBg = U.mixColor(U.parseColor(cell.bg), U.parseColor(bg), a);
        bg = U.colorToHex(mixedBg);
      }
      /* painting fg color while keeping space char: keep char unless brush provides one */
      if (ch === ' ' && !bg && !fg) continue;
      if (ch === ' ' && fg && !cell.ch.trim() && !cell.bg) {
        /* don't turn empty into visible unless bg set */
        if (!bg) { /* still record color for later? skip */ }
      }
      var cmNow = AA.state.colorMode;
      var newCh = ch;
      if (cmNow === 'bg') newCh = cell.ch;               /* bg-only paint keeps char */
      else if (newCh === ' ' && cell.ch !== ' ') newCh = cell.ch; /* color-only painting keeps char */

      var newFg = fg !== null && fg !== undefined ? fg : cell.fg;
      var newBg = bg !== undefined && bg !== null ? bg : cell.bg;
      if (fg === null && bg === null && ch === ' ' && !isEraser) { newCh = cell.ch; }

      AA.history.write(layer, idx, { ch: newCh, fg: newFg, bg: newBg });
    }
  }

  /* ============ stroke session ============ */
  var stroke = null;

  function brushAt(doc, gx, gy, pressure, opts) {
    opts = opts || {};
    var brush = AA.brushes.currentBrush();
    var size = brush.size;
    if (brush.autoSize && brush.pressureSize && pressure !== undefined) {
      size = Math.max(1, Math.round(brush.size * (0.35 + 0.65 * pressure)));
    }
    if (opts.sizeOverride) size = opts.sizeOverride;

    var alphaMul = brush.opacity * brush.flow;
    if (brush.autoOpacity && brush.pressureOpacity && pressure !== undefined) {
      alphaMul *= (0.25 + 0.75 * pressure);
    }

    var cells = AA.brushes.stampCells(brush, {
      size: size,
      scatter: brush.scatter,
      pressure: pressure,
      alphaMul: alphaMul,
      cycleIndex: (opts.cycleIndex || 0),
      gradT: opts.gradT
    });
    var isEraser = brush.def.charMode === 'erase' || AA.state.tool === 'eraser';
    applyStamp(doc, doc.activeLayer(), gx, gy, cells, pressure, isEraser);
  }

  /* ============ interactive tool handlers ============ */
  /* Each tool: onDown(e, cell, ctx), onMove(e, cell, ctx), onUp(e, cell, ctx), onCancel()
     ctx = { doc, renderer, ev, shift, alt, startCell, lastCell, pressure } */

  var handlers = {};

  /* ---------- Brush / Eraser ---------- */
  handlers.brush = handlers.eraser = {
    onDown: function (cell, ctx) {
      var doc = ctx.doc;
      if (doc.activeLayer().locked) { AA.ui && AA.ui.toast('Layer is locked'); return; }
      beginPaint(doc, AA.state.tool === 'eraser' ? 'Erase' : 'Brush stroke');
      stroke = { last: cell, cycle: 0, grad: 0, dist: 0 };
      paintTo(cell, ctx, true);
    },
    onMove: function (cell, ctx) {
      if (!stroke) return;
      paintTo(cell, ctx, false);
    },
    onUp: function () {
      if (!stroke) return;
      stroke = null;
      commitPaint();
    },
    onCancel: function () {
      if (!stroke) return;
      stroke = null;
      /* commit whatever was painted rather than leaving untracked changes */
      commitPaint();
    }
  };

  function paintTo(cell, ctx, isDown) {
    var doc = ctx.doc;
    var brush = AA.brushes.currentBrush();
    var pressure = ctx.pressure;
    if (pressure === undefined) pressure = 0.7;
    if (isDown) pressure = Math.max(pressure, 0.6);

    var spacing = Math.max(0.25, brush.spacing * Math.max(1, brush.size));
    var sx = stroke.last.x, sy = stroke.last.y;
    var points = [];
    AA.brushes.walkPath(sx, sy, cell.x, cell.y, spacing, function (x, y) { points.push([x, y]); });
    if (!points.length) points.push([cell.x, cell.y]);

    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      stroke.cycle++;
      stroke.grad = (stroke.grad + 0.08) % 1;
      brushAt(doc, Math.round(p[0]), Math.round(p[1]), pressure, {
        cycleIndex: stroke.cycle,
        gradT: stroke.grad
      });
      if (i === points.length - 1) stroke.last = { x: Math.round(p[0]), y: Math.round(p[1]) };
    }
    AA.bus.emit('doc:dirty');
  }

  /* ---------- Fill ---------- */
  handlers.fill = {
    onDown: function (cell, ctx) {
      var doc = ctx.doc;
      var layer = doc.activeLayer();
      if (layer.locked) { AA.ui && AA.ui.toast('Layer is locked'); return; }
      if (!doc.inBounds(cell.x, cell.y)) return;
      var s = AA.state;
      var mode = s.toolOpts.fillMode;
      var start = layer.getCell(cell.x, cell.y);
      var tol = s.toolOpts.wandTolerance || 40;
      var match;

      if (mode === 'char') {
        match = function (c) { return c.ch === start.ch; };
      } else {
        var target = U.parseColor(start.fg || '#000000');
        var targetBg = U.parseColor(start.bg || '#000000');
        var hasBg = !!start.bg;
        match = function (c) {
          var f = U.parseColor(c.fg || '#000000');
          if (U.colorDist(target, f) > tol) return false;
          if (hasBg) {
            var b = U.parseColor(c.bg || '#000000');
            if (U.colorDist(targetBg, b) > tol) return false;
          }
          if (mode === 'both') {
            return c.ch === start.ch;
          }
          return true;
        };
      }

      var indices = grid().floodFill(layer, cell.x, cell.y, match, function (c) {
        if (mode === 'char') return c.ch === start.ch;
        return match(c);
      });
      if (!indices.length) return;

      beginPaint(doc, 'Fill');
      var fg = mode === 'char' ? null : (s.colorMode === 'bg' ? null : s.fg);
      var bg = (s.colorMode === 'bg' || s.colorMode === 'both') ? s.bg : null;
      if (mode === 'bg') { fg = null; bg = s.bg; }
      if (mode === 'fg') { bg = null; }
      var ch = mode === 'char' ? s.char : (mode === 'both' ? s.char : (s.toolOpts.fillKeepChar === false ? s.char : start.ch));

      indices.forEach(function (idx) {
        var c = layer.cells[idx];
        var nextCh;
        if (mode === 'char' || mode === 'both') nextCh = s.char;
        else if (c.ch === ' ') nextCh = s.char;   /* filling empty space shows the current char */
        else nextCh = c.ch;
        AA.history.write(layer, idx, {
          ch: nextCh,
          fg: fg !== null ? fg : c.fg,
          bg: bg !== null ? bg : c.bg
        });
      });
      commitPaint();
      AA.bus.emit('doc:dirty');
    },
    onMove: function () {},
    onUp: function () {}
  };

  /* ---------- Line / Rect / Ellipse ---------- */
  function shapeTool(id, kind) {
    return {
      onDown: function (cell, ctx) {
        var doc = ctx.doc;
        if (doc.activeLayer().locked) { AA.ui && AA.ui.toast('Layer is locked'); return; }
        beginPaint(doc, kind.charAt(0).toUpperCase() + kind.slice(1));
        stroke = { start: cell, last: cell };
        drawShapePreview(ctx, cell, false);
      },
      onMove: function (cell, ctx) {
        if (!stroke) return;
        stroke.last = cell;
        drawShapePreview(ctx, cell, false);
        ctx.renderer.renderOverlay();
      },
      onUp: function (cell, ctx) {
        if (!stroke) return;
        stroke.last = cell;
        drawShapePreview(ctx, cell, true);
        ctx.renderer.previewDraw = null;
        stroke = null;
        commitPaint();
        ctx.renderer.renderOverlay();
        AA.bus.emit('doc:dirty');
      },
      onCancel: function () {
        stroke = null;
        if (ctxRenderer) ctxRenderer.previewDraw = null;
        commitPaint();
        if (ctxRenderer) ctxRenderer.renderOverlay();
      }
    };
  }

  function forEachShapeCell(kind, a, b, filled, cb) {
    if (kind === 'line') {
      grid().lineCells(a.x, a.y, b.x, b.y, cb);
    } else if (kind === 'rect') {
      var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      var w = Math.abs(b.x - a.x) + 1, h = Math.abs(b.y - a.y) + 1;
      grid().rectCells(x, y, w, h, filled, cb);
    } else if (kind === 'ellipse') {
      var cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      var rx = Math.abs(b.x - a.x) / 2 + 0.5, ry = Math.abs(b.y - a.y) / 2 + 0.5;
      grid().ellipseCells(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), filled, cb);
    }
  }

  function paintShapeCells(doc, kind, a, b, filled, previewOnly) {
    var layer = doc.activeLayer();
    var s = AA.state;
    var mode = s.toolOpts.shapeFill === 'fill' || kind === 'line' ? 'fill' : 'stroke';
    var useFill = kind === 'line' ? true : (s.toolOpts.shapeFill === 'fill');
    var fg = s.colorMode === 'bg' ? null : s.fg;
    var bg = (s.colorMode === 'bg' || s.colorMode === 'both') ? s.bg : null;
    if (s.colorMode === 'both') fg = s.fg;
    var ch = s.char;

    forEachShapeCell(kind, a, b, useFill, function (x, y) {
      if (!doc.inBounds(x, y)) return;
      if (doc.selection && !doc.selectionAt(x, y)) return;
      var idx = y * layer.w + x;
      var cell = layer.cells[idx];
      var newCh = ch;
      if (s.toolOpts.keepChar !== false && cell.ch !== ' ' && s.toolOpts.shapeCharMode !== 'replace') {
        newCh = cell.ch;
      }
      if (s.toolOpts.shapeCharMode === 'replace') newCh = ch;
      var newFg = fg !== null ? fg : cell.fg;
      var newBg = bg !== null ? bg : cell.bg;
      if (!previewOnly && newCh === cell.ch && newFg === cell.fg && newBg === cell.bg) return;
      if (!previewOnly) {
        AA.history.write(layer, idx, { ch: newCh, fg: newFg, bg: newBg });
      } else {
        /* preview handled by overlay path */
      }
    });
  }

  function drawShapePreview(ctx, cell, final) {
    var kind = AA.state.tool;
    var doc = ctx.doc;
    if (final) {
      paintShapeCells(doc, kind, stroke.start, cell, AA.state.toolOpts.shapeFill === 'fill', false);
      ctx.renderer.previewDraw = null;
      return;
    }
    var startPt = stroke.start;
    ctx.renderer.previewDraw = function (octx, r) {
      if (!startPt) return;
      var pts = [];
      forEachShapeCell(kind, startPt, cell, AA.state.toolOpts.shapeFill === 'fill' || kind === 'line', function (x, y) { pts.push([x, y]); });
      var s = AA.state.settings;
      var cw = s.cellWidth * r.zoom, chh = s.cellHeight * r.zoom;
      octx.fillStyle = 'rgba(91,157,255,0.55)';
      pts.forEach(function (p) {
        octx.fillRect(r.panX + p[0] * cw, r.panY + p[1] * chh, cw, chh);
      });
    };
  }

  handlers.line = shapeTool('line', 'line');
  handlers.rect = shapeTool('rect', 'rect');
  handlers.ellipse = shapeTool('ellipse', 'ellipse');

  /* ---------- Gradient ---------- */
  handlers.gradient = {
    onDown: function (cell, ctx) {
      var doc = ctx.doc;
      if (doc.activeLayer().locked) { AA.ui && AA.ui.toast('Layer is locked'); return; }
      stroke = { start: cell, last: cell };
    },
    onMove: function (cell, ctx) {
      if (!stroke) return;
      stroke.last = cell;
      ctx.renderer.toolOverlay = function (octx, r) { drawGradientPreview(octx, r, stroke); };
      ctx.renderer.renderOverlay();
    },
    onUp: function (cell, ctx) {
      if (!stroke) return;
      stroke.last = cell;
      ctx.renderer.toolOverlay = null;
      var doc = ctx.doc;
      beginPaint(doc, 'Gradient');
      applyGradient(doc, stroke.start, cell);
      stroke = null;
      commitPaint();
      ctx.renderer.renderOverlay();
      AA.bus.emit('doc:dirty');
    },
    onCancel: function () {
      stroke = null;
      if (ctxRenderer) ctxRenderer.toolOverlay = null;
    }
  };
  var ctxRenderer = null;
  var currentDocRef = null;
  AA.tools_setDocRef = function (d) { currentDocRef = d; };

  function gradientColorAt(t) {
    var s = AA.state;
    var from = U.parseColor(s.fg) || { r: 255, g: 255, b: 255, a: 1 };
    var to = U.parseColor(s.bg) || { r: 0, g: 0, b: 0, a: 1 };
    if (s.toolOpts.gradientType === 'radial' || s.toolOpts.gradientType === 'angular') {
      /* still two-stop */
    }
    return U.colorToHex(U.mixColor(from, to, U.clamp(t, 0, 1)));
  }

  function forEachGradientCell(doc, a, b, cb) {
    var type = AA.state.toolOpts.gradientType;
    var x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y);
    var x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    /* if drag is tiny, fill whole doc/selection */
    var tiny = (x1 - x0) < 2 && (y1 - y0) < 2;
    if (tiny) {
      var bounds = doc.selection ? doc.getSelectionBounds() : { x: 0, y: 0, w: doc.w, h: doc.h };
      x0 = bounds.x; y0 = bounds.y; x1 = bounds.x + bounds.w - 1; y1 = bounds.y + bounds.h - 1;
      a = { x: x0, y: y0 }; b = { x: x1, y: y0 };
    }
    var dx = b.x - a.x, dy = b.y - a.y;
    var len2 = dx * dx + dy * dy;
    if (len2 === 0) len2 = 1;
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    var maxR = Math.max(1, Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / 2);

    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= doc.w || y >= doc.h) continue;
        if (doc.selection && !doc.selectionAt(x, y)) continue;
        var t;
        if (type === 'radial') {
          var ddx = x - a.x, ddy = y - a.y;
          t = Math.sqrt(ddx * ddx + ddy * ddy) / (maxR * 1.4);
        } else if (type === 'angular') {
          var ang = Math.atan2(y - cy, x - cx);
          var base = Math.atan2(dy, dx);
          t = ((ang - base) / (Math.PI * 2)) % 1;
          if (t < 0) t += 1;
        } else {
          t = ((x - a.x) * dx + (y - a.y) * dy) / len2;
        }
        cb(x, y, U.clamp(t, 0, 1));
      }
    }
  }

  function applyGradient(doc, a, b) {
    var layer = doc.activeLayer();
    var s = AA.state;
    var useBg = s.colorMode === 'bg' || s.colorMode === 'both';
    var useFg = s.colorMode !== 'bg';
    var ramp = AA.charsets.getRamp(s.rampId);
    forEachGradientCell(doc, a, b, function (x, y, t) {
      var idx = y * layer.w + x;
      var cell = layer.cells[idx];
      var color = gradientColorAt(t);
      var newFg = cell.fg, newBg = cell.bg, newCh = cell.ch;
      if (useFg) newFg = color;
      if (useBg) newBg = color;
      if (s.toolOpts.gradientChars) {
        newCh = AA.charsets.rampChar(ramp.chars, 1 - t);
        if (newCh === ' ') newCh = cell.ch;
      }
      AA.history.write(layer, idx, { ch: newCh, fg: newFg, bg: newBg });
    });
  }

  function drawGradientPreview(octx, r, st) {
    var doc = r.doc;
    var s = AA.state.settings;
    var cw = s.cellWidth * r.zoom, chh = s.cellHeight * r.zoom;
    octx.fillStyle = 'rgba(91,157,255,0.30)';
    var type = AA.state.toolOpts.gradientType;
    forEachGradientCell(doc, st.start, st.last, function (x, y, t) {
      octx.globalAlpha = 0.15 + 0.5 * (1 - t);
      octx.fillRect(r.panX + x * cw, r.panY + y * chh, cw, chh);
    });
    octx.globalAlpha = 1;
    /* start→end line */
    octx.strokeStyle = '#5b9dff';
    octx.lineWidth = 1.5;
    octx.setLineDash([5, 4]);
    octx.beginPath();
    octx.moveTo(r.panX + (st.start.x + 0.5) * cw, r.panY + (st.start.y + 0.5) * chh);
    octx.lineTo(r.panX + (st.last.x + 0.5) * cw, r.panY + (st.last.y + 0.5) * chh);
    octx.stroke();
    octx.setLineDash([]);
  }

  /* ---------- Text ---------- */
  handlers.text = {
    onDown: function (cell, ctx) {
      AA.ui.openTextTool(cell, ctx);
    },
    onMove: function () {},
    onUp: function () {}
  };

  /* ---------- Eyedropper ---------- */
  handlers.picker = {
    onDown: function (cell, ctx) { pickAt(cell, ctx); },
    onMove: function (cell, ctx, isDown) { if (isDown) pickAt(cell, ctx); },
    onUp: function () {}
  };

  function pickAt(cell, ctx) {
    var doc = ctx.doc;
    if (!doc.inBounds(cell.x, cell.y)) return;
    /* topmost non-empty cell going up layer stack */
    for (var i = doc.layers.length - 1; i >= 0; i--) {
      var l = doc.layers[i];
      if (!l.visible) continue;
      var c = l.getCell(cell.x, cell.y);
      if (!c) continue;
      var alt = ctx.altKey;
      if (alt || (!c.ch.trim() && !c.bg)) {
        if (c.bg) { AA.setColor('bg', c.bg); AA.ui.toast('Picked bg ' + c.bg); return; }
        if (alt && c.fg) { AA.setColor('fg', c.fg); AA.ui.toast('Picked fg ' + c.fg); return; }
      }
      if (c.fg && c.ch.trim()) {
        AA.setColor('fg', c.fg);
        if (c.ch && c.ch !== ' ') AA.setState('char', c.ch);
        AA.ui.toast('Picked ' + c.fg + '  “' + c.ch + '”');
        return;
      }
      if (c.bg) { AA.setColor('bg', c.bg); AA.ui.toast('Picked bg ' + c.bg); return; }
    }
  }

  /* ---------- Stamp ---------- */
  handlers.stamp = {
    onDown: function (cell, ctx) {
      var doc = ctx.doc;
      if (doc.activeLayer().locked) { AA.ui && AA.ui.toast('Layer is locked'); return; }
      beginPaint(doc, 'Stamp');
      var stamp = AA.charsets.getStamp(AA.state.toolOpts.stampId || 'star');
      var layer = doc.activeLayer();
      var s = AA.state;
      var rows = stamp.rows;
      var oy = cell.y, ox = cell.x;
      rows.forEach(function (row, ry) {
        for (var rx = 0; rx < row.length; rx++) {
          var ch = row.charAt(rx);
          if (ch === ' ') continue;
          var x = ox + rx, y = oy + ry;
          if (!doc.inBounds(x, y)) continue;
          if (doc.selection && !doc.selectionAt(x, y)) continue;
          var idx = y * layer.w + x;
          AA.history.write(layer, idx, {
            ch: ch,
            fg: s.colorMode === 'bg' ? layer.cells[idx].fg : s.fg,
            bg: s.colorMode === 'bg' || s.colorMode === 'both' ? s.bg : layer.cells[idx].bg
          });
        }
      });
      commitPaint();
      AA.bus.emit('doc:dirty');
    },
    onMove: function () {},
    onUp: function () {}
  };

  /* ---------- Selection tools ---------- */
  function maskFromBounds(doc, a, b) {
    var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    var w = Math.abs(b.x - a.x) + 1, h = Math.abs(b.y - a.y) + 1;
    return doc.setSelectionRect(x, y, w, h);
  }

  function combineSelection(doc, buildMask) {
    /* buildMask(doc) -> {mask, x, y, w, h} ; combine per toolOpts.selectMode */
    var mode = AA.state.toolOpts.selectMode;
    var fresh = buildMask();
    if (!fresh) { doc.clearSelection(); return; }
    if (mode === 'new' || !doc.selection) {
      doc.selection = fresh;
      return;
    }
    var cur = doc.selection;
    /* align to union bounds */
    var ux = Math.min(cur.x, fresh.x), uy = Math.min(cur.y, fresh.y);
    var uw = Math.max(cur.x + cur.w, fresh.x + fresh.w) - ux;
    var uh = Math.max(cur.y + cur.h, fresh.y + fresh.h) - uy;
    var mask = new Uint8Array(uw * uh);
    function stamp(s) {
      for (var y = 0; y < s.h; y++) {
        for (var x = 0; x < s.w; x++) {
          if (s.mask[y * s.w + x]) mask[(s.y - uy + y) * uw + (s.x - ux + x)] = 1;
        }
      }
    }
    if (mode === 'add') { stamp(cur); stamp(fresh); }
    else if (mode === 'subtract') {
      stamp(cur);
      for (var y2 = 0; y2 < fresh.h; y2++) {
        for (var x2 = 0; x2 < fresh.w; x2++) {
          if (fresh.mask[y2 * fresh.w + x2]) mask[(fresh.y - uy + y2) * uw + (fresh.x - ux + x2)] = 0;
        }
      }
    } else if (mode === 'intersect') {
      for (var y3 = 0; y3 < uh; y3++) {
        for (var x3 = 0; x3 < uw; x3++) {
          var inA = 0, inB = 0;
          var ax = ux + x3 - cur.x, ay = uy + y3 - cur.y;
          if (ax >= 0 && ay >= 0 && ax < cur.w && ay < cur.h) inA = cur.mask[ay * cur.w + ax];
          var bx = ux + x3 - fresh.x, by = uy + y3 - fresh.y;
          if (bx >= 0 && by >= 0 && bx < fresh.w && by < fresh.h) inB = fresh.mask[by * fresh.w + bx];
          mask[y3 * uw + x3] = inA && inB ? 1 : 0;
        }
      }
    }
    doc.selection = { mask: mask, x: ux, y: uy, w: uw, h: uh };
  }

  handlers.select = {
    onDown: function (cell, ctx) {
      stroke = { start: cell, last: cell };
      ctx.renderer.toolOverlay = function (octx, r) { drawSelPreview(octx, r, stroke); };
    },
    onMove: function (cell, ctx) {
      if (!stroke) return;
      stroke.last = cell;
      ctx.renderer.renderOverlay();
    },
    onUp: function (cell, ctx) {
      if (!stroke) return;
      stroke.last = cell;
      ctx.renderer.toolOverlay = null;
      var doc = ctx.doc;
      var a = stroke.start, b = cell;
      combineSelection(doc, function () {
        var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        var w = Math.abs(b.x - a.x) + 1, h = Math.abs(b.y - a.y) + 1;
        var mask = new Uint8Array(w * h).fill(1);
        return { mask: mask, x: x, y: y, w: w, h: h };
      });
      stroke = null;
      ctx.renderer.renderOverlay();
      AA.bus.emit('selection:changed');
    },
    onCancel: function () { stroke = null; if (ctxRenderer) ctxRenderer.toolOverlay = null; }
  };

  function drawSelPreview(octx, r, st) {
    var s = AA.state.settings;
    var cw = s.cellWidth * r.zoom, chh = s.cellHeight * r.zoom;
    var x = Math.min(st.start.x, st.last.x), y = Math.min(st.start.y, st.last.y);
    var w = Math.abs(st.last.x - st.start.x) + 1, h = Math.abs(st.last.y - st.start.y) + 1;
    octx.fillStyle = 'rgba(91,157,255,0.18)';
    octx.fillRect(r.panX + x * cw, r.panY + y * chh, w * cw, h * chh);
    octx.strokeStyle = '#5b9dff';
    octx.lineWidth = 1;
    octx.strokeRect(r.panX + x * cw + 0.5, r.panY + y * chh + 0.5, w * cw - 1, h * chh - 1);
  }

  handlers.lasso = {
    onDown: function (cell, ctx) {
      stroke = { pts: [[cell.x, cell.y]], last: cell };
      ctx.renderer.toolOverlay = function (octx, r) { drawLassoPreview(octx, r, stroke); };
    },
    onMove: function (cell, ctx) {
      if (!stroke) return;
      var last = stroke.pts[stroke.pts.length - 1];
      if (cell.x !== last[0] || cell.y !== last[1]) stroke.pts.push([cell.x, cell.y]);
      stroke.last = cell;
      ctx.renderer.renderOverlay();
    },
    onUp: function (cell, ctx) {
      if (!stroke) return;
      stroke.pts.push([cell.x, cell.y]);
      ctx.renderer.toolOverlay = null;
      var doc = ctx.doc;
      var pts = stroke.pts;
      combineSelection(doc, function () {
        if (pts.length < 3) return null;
        var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
        var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
        var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
        var w = x1 - x0 + 1, h = y1 - y0 + 1;
        var mask = new Uint8Array(w * h);
        grid().polygonCells(pts, true, function (x, y) {
          if (x >= x0 && y >= y0 && x <= x1 && y <= y1) mask[(y - y0) * w + (x - x0)] = 1;
        });
        var any = false;
        for (var i = 0; i < mask.length; i++) if (mask[i]) { any = true; break; }
        if (!any) return null;
        return { mask: mask, x: x0, y: y0, w: w, h: h };
      });
      stroke = null;
      ctx.renderer.renderOverlay();
      AA.bus.emit('selection:changed');
    },
    onCancel: function () { stroke = null; if (ctxRenderer) ctxRenderer.toolOverlay = null; }
  };

  function drawLassoPreview(octx, r, st) {
    if (st.pts.length < 2) return;
    var s = AA.state.settings;
    var cw = s.cellWidth * r.zoom, chh = s.cellHeight * r.zoom;
    octx.strokeStyle = '#5b9dff';
    octx.lineWidth = 1.5;
    octx.setLineDash([6, 4]);
    octx.beginPath();
    st.pts.forEach(function (p, i) {
      var x = r.panX + (p[0] + 0.5) * cw, y = r.panY + (p[1] + 0.5) * chh;
      if (i === 0) octx.moveTo(x, y); else octx.lineTo(x, y);
    });
    octx.stroke();
    octx.setLineDash([]);
    octx.fillStyle = 'rgba(91,157,255,0.12)';
    octx.fill();
  }

  handlers.wand = {
    onDown: function (cell, ctx) {
      var doc = ctx.doc;
      var layer = doc.activeLayer();
      if (!doc.inBounds(cell.x, cell.y)) return;
      var s = AA.state;
      var tol = s.toolOpts.wandTolerance;
      var start = layer.getCell(cell.x, cell.y);
      var targetFg = U.parseColor(start.fg || '#000000');
      var targetBg = start.bg ? U.parseColor(start.bg) : null;
      var targetCh = start.ch;
      var byChar = s.toolOpts.wandMode === 'char';
      var byColor = s.toolOpts.wandMode === 'color';
      var byBoth = s.toolOpts.wandMode === 'both';

      var match = function (c) {
        if (byChar) return c.ch === targetCh;
        if (byColor) {
          var f = U.parseColor(c.fg || '#000000');
          var ok = U.colorDist(targetFg, f) <= tol;
          if (targetBg) {
            var b = U.parseColor(c.bg || '#000000');
            ok = ok && U.colorDist(targetBg, b) <= tol;
          }
          return ok;
        }
        /* both */
        var f2 = U.parseColor(c.fg || '#000000');
        if (U.colorDist(targetFg, f2) > tol) return false;
        return c.ch === targetCh;
      };

      var indices;
      if (s.toolOpts.wandContiguous) {
        indices = grid().floodFill(layer, cell.x, cell.y, match, match);
      } else {
        indices = [];
        for (var i = 0; i < layer.cells.length; i++) {
          if (match(layer.cells[i])) indices.push(i);
        }
      }
      if (!indices.length) return;

      combineSelection(doc, function () {
        var w = doc.w, h = doc.h;
        var mask = new Uint8Array(w * h);
        indices.forEach(function (idx) { mask[idx] = 1; });
        return { mask: mask, x: 0, y: 0, w: w, h: h };
      });
      ctx.renderer.renderOverlay();
      AA.bus.emit('selection:changed');
    },
    onMove: function () {},
    onUp: function () {}
  };

  /* ---------- Move ---------- */
  handlers.move = {
    onDown: function (cell, ctx) {
      var doc = ctx.doc;
      currentDocRef = doc;
      if (doc.activeLayer().locked) { AA.ui && AA.ui.toast('Layer is locked'); return; }
      var sel = doc.selection;
      stroke = {
        start: cell, last: cell,
        picked: null, ox: 0, oy: 0
      };
      if (sel) {
        /* pick up selection content */
        var bounds = doc.getSelectionBounds();
        if (bounds) {
          beginPaint(doc, 'Move selection');
          var layer = doc.activeLayer();
          var payload = [];
          for (var y = 0; y < sel.h; y++) {
            for (var x = 0; x < sel.w; x++) {
              if (!sel.mask[y * sel.w + x]) continue;
              var gx = sel.x + x, gy = sel.y + y;
              if (!doc.inBounds(gx, gy)) continue;
              var idx = gy * layer.w + gx;
              payload.push({ x: gx, y: gy, cell: layer.cells[idx] });
              AA.history.write(layer, idx, { ch: ' ', fg: null, bg: null });
            }
          }
          stroke.picked = payload;
          stroke.selX = sel.x; stroke.selY = sel.y;
        }
      } else {
        beginPaint(doc, 'Move layer');
        var l2 = doc.activeLayer();
        stroke.picked = [];
        for (var i = 0; i < l2.cells.length; i++) {
          var c = l2.cells[i];
          if (c.ch !== ' ' || c.bg) stroke.picked.push({ x: i % l2.w, y: (i / l2.w) | 0, cell: c });
        }
        stroke.picked.forEach(function (p) {
          var idx = p.y * l2.w + p.x;
          AA.history.write(l2, idx, { ch: ' ', fg: null, bg: null });
        });
      }
      stroke.dx = 0; stroke.dy = 0;
      AA.bus.emit('doc:dirty');
    },
    onMove: function (cell, ctx) {
      if (!stroke || !stroke.picked) return;
      var dx = cell.x - stroke.start.x;
      var dy = cell.y - stroke.start.y;
      if (dx === stroke.dx && dy === stroke.dy) return;
      stroke.dx = dx; stroke.dy = dy;
      /* preview via toolOverlay */
      ctx.renderer.toolOverlay = function (octx, r) {
        var s = AA.state.settings;
        var cw = s.cellWidth * r.zoom, chh = s.cellHeight * r.zoom;
        octx.fillStyle = AA.state.fg;
        octx.font = (s.fontSize * r.zoom) + 'px ' + s.font;
        octx.textAlign = 'center';
        octx.textBaseline = 'middle';
        stroke.picked.forEach(function (p) {
          var x = p.x + stroke.dx, y = p.y + stroke.dy;
          if (p.cell.bg) {
            octx.fillStyle = p.cell.bg;
            octx.fillRect(r.panX + x * cw, r.panY + y * chh, cw, chh);
          }
          if (p.cell.ch && p.cell.ch !== ' ') {
            octx.fillStyle = p.cell.fg || '#fff';
            octx.fillText(p.cell.ch, r.panX + (x + 0.5) * cw, r.panY + (y + 0.5) * chh);
          }
        });
      };
      ctx.renderer.renderOverlay();
    },
    onUp: function (cell, ctx) {
      if (!stroke || !stroke.picked) { stroke = null; return; }
      var doc = ctx.doc;
      var layer = doc.activeLayer();
      var dx = stroke.dx, dy = stroke.dy;
      stroke.picked.forEach(function (p) {
        var nx = p.x + dx, ny = p.y + dy;
        if (!doc.inBounds(nx, ny)) return;
        var idx = ny * layer.w + nx;
        AA.history.write(layer, idx, p.cell);
      });
      /* move selection mask too */
      if (doc.selection && stroke.selX !== undefined) {
        doc.selection.x = stroke.selX + dx;
        doc.selection.y = stroke.selY + dy;
      }
      ctx.renderer.toolOverlay = null;
      stroke = null;
      commitPaint();
      ctx.renderer.renderOverlay();
      AA.bus.emit('doc:dirty');
    },
    onCancel: function () {
      if (stroke && stroke.picked && stroke.dx === 0 && stroke.dy === 0) {
        /* cells were lifted but not moved — put them back */
        var doc = currentDocRef;
        if (doc) {
          var layer = doc.activeLayer();
          stroke.picked.forEach(function (p) {
            if (doc.inBounds(p.x, p.y)) layer.cells[p.y * layer.w + p.x] = p.cell;
          });
          AA.bus.emit('doc:dirty');
        }
      }
      if (ctxRenderer) ctxRenderer.toolOverlay = null;
      stroke = null;
      AA.history.abort();
    }
  };

  /* ---------- Pan / Zoom ---------- */
  handlers.pan = {
    onDown: function (cell, ctx) {
      stroke = { sx: ctx.ev.clientX, sy: ctx.ev.clientY, px: ctx.renderer.panX, py: ctx.renderer.panY };
    },
    onMove: function (cell, ctx) {
      if (!stroke) return;
      ctx.renderer.panX = stroke.px + (ctx.ev.clientX - stroke.sx);
      ctx.renderer.panY = stroke.py + (ctx.ev.clientY - stroke.sy);
      ctx.renderer.requestRender();
      if (ctx.renderer.onViewportChange) ctx.renderer.onViewportChange();
    },
    onUp: function () { stroke = null; },
    onCancel: function () { stroke = null; }
  };

  handlers.zoom = {
    onDown: function (cell, ctx) {
      var dir = ctx.altKey ? -1 : 1;
      ctx.renderer.zoomAt(dir > 0 ? 1.3 : 1 / 1.3, ctx.ev.clientX - ctx.renderer.canvas.getBoundingClientRect().left, ctx.ev.clientY - ctx.renderer.canvas.getBoundingClientRect().top);
    },
    onMove: function () {},
    onUp: function () {}
  };

  AA.tools = {
    TOOLS: TOOLS,
    handlers: handlers,
    isStrokeActive: function () { return !!stroke; },
    cancelStroke: function () {
      var h = handlers[AA.state.tool];
      if (h && h.onCancel) h.onCancel();
      stroke = null;
    },
    /* used by text tool commit */
    beginPaint: beginPaint,
    commitPaint: commitPaint,
    ctxRendererRef: function (r) { ctxRenderer = r; }
  };
})(window.AA);
