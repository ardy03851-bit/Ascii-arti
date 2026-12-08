/* Ascii-arti — document model: layers, cells, selection, serialization */
(function (AA) {
  'use strict';
  var U = AA.util;

  /* Cell = { ch: string, fg: string|null, bg: string|null }
     Empty cell: ch === ' ' (or '\u00a0'), fg null, bg null. */

  function emptyCell() { return { ch: ' ', fg: null, bg: null }; }

  function makeGrid(w, h) {
    var cells = new Array(w * h);
    for (var i = 0; i < cells.length; i++) cells[i] = emptyCell();
    return cells;
  }

  var layerIdSeq = 1;

  function Layer(name, w, h) {
    this.id = 'L' + (layerIdSeq++) + '-' + U.uid('');
    this.name = name || 'Layer';
    this.w = w;
    this.h = h;
    this.cells = makeGrid(w, h);
    this.visible = true;
    this.opacity = 1;         /* 0..1 */
    this.locked = false;
    this.blend = 'source-over';
    this.refImage = null;     /* HTMLImageElement when this layer holds a reference image */
    this.refOpacity = 0.5;
  }

  Layer.prototype.index = function (x, y) { return y * this.w + x; };
  Layer.prototype.inBounds = function (x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; };
  Layer.prototype.getCell = function (x, y) {
    if (!this.inBounds(x, y)) return null;
    return this.cells[y * this.w + x];
  };
  Layer.prototype.setCell = function (x, y, ch, fg, bg) {
    if (!this.inBounds(x, y)) return false;
    var i = y * this.w + x;
    var c = this.cells[i];
    if (c.ch === ch && c.fg === fg && c.bg === bg) return false;
    this.cells[i] = { ch: ch, fg: fg, bg: bg };
    return true;
  };

  Layer.prototype.clone = function (newName) {
    var l = new Layer(newName || this.name, this.w, this.h);
    l.cells = this.cells.map(function (c) { return { ch: c.ch, fg: c.fg, bg: c.bg }; });
    l.visible = this.visible;
    l.opacity = this.opacity;
    l.locked = this.locked;
    l.blend = this.blend;
    l.refImage = this.refImage;
    l.refOpacity = this.refOpacity;
    return l;
  };

  Layer.prototype.serialize = function () {
    return {
      name: this.name, w: this.w, h: this.h, visible: this.visible,
      opacity: this.opacity, locked: this.locked, blend: this.blend,
      refOpacity: this.refOpacity,
      hasRef: !!this.refImage,
      refSrc: this.refImage ? (this.refImage.dataset.src || null) : null,
      cells: this.cells.map(serializeCell)
    };
  };

  function serializeCell(c) {
    if (c.ch === ' ' && !c.fg && !c.bg) return 0;
    return [c.ch, c.fg || 0, c.bg || 0];
  }

  function deserializeCell(v) {
    if (v === 0) return emptyCell();
    return { ch: v[0], fg: v[1] || null, bg: v[2] || null };
  }

  Layer.deserialize = function (data) {
    var l = new Layer(data.name, data.w, data.h);
    l.visible = data.visible !== false;
    l.opacity = data.opacity === undefined ? 1 : data.opacity;
    l.locked = !!data.locked;
    l.blend = data.blend || 'source-over';
    l.refOpacity = data.refOpacity === undefined ? 0.5 : data.refOpacity;
    l.cells = data.cells.map(deserializeCell);
    if (data.hasRef && data.refSrc) {
      var img = new Image();
      img.onload = function () { AA.bus.emit('doc:dirty'); };
      img.dataset.src = data.refSrc;
      img.src = data.refSrc;
      l.refImage = img;
    }
    return l;
  };

  /* ---------------- Document ---------------- */

  function Doc(w, h, name) {
    w = w || 120; h = h || 40;
    this.name = name || 'Untitled';
    this.w = w;
    this.h = h;
    this.layers = [new Layer('Background', w, h)];
    this.active = 0;
    this.selection = null;    /* { mask: Uint8Array, x, y, w, h } or null */
    this.version = 1;
  }

  Doc.prototype.activeLayer = function () { return this.layers[this.active]; };

  Doc.prototype.forEachLayer = function (fn) { this.layers.forEach(fn); };

  Doc.prototype.inBounds = function (x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; };

  Doc.prototype.addLayer = function (name, atIndex) {
    var l = new Layer(name || ('Layer ' + (this.layers.length + 1)), this.w, this.h);
    if (atIndex === undefined || atIndex < 0 || atIndex > this.layers.length) atIndex = this.layers.length;
    this.layers.splice(atIndex, 0, l);
    this.active = atIndex;
    return l;
  };

  Doc.prototype.removeLayer = function (i) {
    if (this.layers.length <= 1) return false;
    this.layers.splice(i, 1);
    if (this.active >= this.layers.length) this.active = this.layers.length - 1;
    else if (this.active > i) this.active--;
    return true;
  };

  Doc.prototype.moveLayer = function (from, to) {
    if (from === to || from < 0 || to < 0 || from >= this.layers.length || to >= this.layers.length) return false;
    var l = this.layers.splice(from, 1)[0];
    this.layers.splice(to, 0, l);
    this.active = to;
    return true;
  };

  Doc.prototype.duplicateLayer = function (i) {
    var src = this.layers[i];
    var l = src.clone(src.name + ' copy');
    this.layers.splice(i + 1, 0, l);
    this.active = i + 1;
    return l;
  };

  Doc.prototype.mergeDown = function (i) {
    if (i <= 0 || i >= this.layers.length) return false;
    var top = this.layers[i], bottom = this.layers[i - 1];
    var op = top.opacity;
    for (var y = 0; y < this.h; y++) {
      for (var x = 0; x < this.w; x++) {
        var tc = top.cells[y * this.w + x];
        if (tc.ch === ' ' && !tc.bg) continue;
        var bc = bottom.cells[y * this.w + x];
        if (op >= 0.999 || !tc.fg || !bc.fg) {
          if (tc.ch !== ' ' || tc.bg) bottom.cells[y * this.w + x] = { ch: tc.ch, fg: tc.fg, bg: tc.bg };
        } else {
          /* blend fg colors proportionally */
          var mixed = U.mixColor(U.parseColor(bc.fg) || { r: 0, g: 0, b: 0, a: 1 }, U.parseColor(tc.fg), op);
          bottom.cells[y * this.w + x] = { ch: tc.ch, fg: U.colorToHex(mixed), bg: tc.bg || bc.bg };
        }
      }
    }
    this.layers.splice(i, 1);
    this.active = i - 1;
    return true;
  };

  Doc.prototype.flatten = function () {
    if (this.layers.length === 1) return this.layers[0];
    var base = this.layers[0];
    for (var i = 1; i < this.layers.length; i++) {
      var top = this.layers[i];
      var op = top.opacity;
      for (var y = 0; y < this.h; y++) {
        for (var x = 0; x < this.w; x++) {
          var tc = top.cells[y * this.w + x];
          if (!top.visible) break;
          if (tc.ch === ' ' && !tc.bg) continue;
          if (op >= 0.999 || !tc.fg || !base.cells[y * this.w + x].fg) {
            if (tc.ch !== ' ' || tc.bg) base.cells[y * this.w + x] = { ch: tc.ch, fg: tc.fg, bg: tc.bg };
          } else {
            var mixed = U.mixColor(U.parseColor(base.cells[y * this.w + x].fg), U.parseColor(tc.fg), op);
            base.cells[y * this.w + x] = { ch: tc.ch, fg: U.colorToHex(mixed), bg: tc.bg || base.cells[y * this.w + x].bg };
          }
        }
      }
    }
    this.layers = [base];
    this.active = 0;
    return base;
  };

  Doc.prototype.resize = function (nw, nh, anchorX, anchorY) {
    anchorX = anchorX === undefined ? 0.5 : anchorX;
    anchorY = anchorY === undefined ? 0.5 : anchorY;
    var dx = Math.round((nw - this.w) * anchorX);
    var dy = Math.round((nh - this.h) * anchorY);
    this.layers.forEach(function (l) {
      var cells = makeGrid(nw, nh);
      for (var y = 0; y < nh; y++) {
        for (var x = 0; x < nw; x++) {
          var sx = x - dx, sy = y - dy;
          if (sx >= 0 && sy >= 0 && sx < l.w && sy < l.h) {
            cells[y * nw + x] = l.cells[sy * l.w + sx];
          }
        }
      }
      l.w = nw; l.h = nh; l.cells = cells;
    });
    this.w = nw; this.h = nh;
    this.selection = null;
  };

  Doc.prototype.serialize = function () {
    return {
      app: 'ascii-arti', version: this.version,
      name: this.name, w: this.w, h: this.h, active: this.active,
      layers: this.layers.map(function (l) { return l.serialize(); }),
      settings: {
        cellWidth: AA.state.settings.cellWidth, cellHeight: AA.state.settings.cellHeight,
        font: AA.state.settings.font, fontSize: AA.state.settings.fontSize
      }
    };
  };

  Doc.deserialize = function (data) {
    if (!data || data.app !== 'ascii-arti') throw new Error('Not an Ascii-arti project file');
    var doc = new Doc(data.w, data.h, data.name);
    doc.layers = data.layers.map(Layer.deserialize);
    doc.active = Math.min(data.active || 0, doc.layers.length - 1);
    doc.version = data.version || 1;
    return doc;
  };

  /* ---------- selection helpers ---------- */

  Doc.prototype.setSelectionRect = function (x, y, w, h) {
    if (w <= 0 || h <= 0) { this.selection = null; return null; }
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y));
    w = Math.min(this.w - x, Math.round(w)); h = Math.min(this.h - y, Math.round(h));
    if (w <= 0 || h <= 0) { this.selection = null; return null; }
    var mask = new Uint8Array(w * h).fill(1);
    this.selection = { mask: mask, x: x, y: y, w: w, h: h };
    return this.selection;
  };

  Doc.prototype.clearSelection = function () { this.selection = null; };

  Doc.prototype.selectionAt = function (x, y) {
    var s = this.selection;
    if (!s) return true; /* no selection = everything selected */
    var lx = x - s.x, ly = y - s.y;
    if (lx < 0 || ly < 0 || lx >= s.w || ly >= s.h) return false;
    return !!s.mask[ly * s.w + lx];
  };

  Doc.prototype.invertSelection = function () {
    var s = this.selection;
    if (!s) return this.setSelectionRect(0, 0, this.w, this.h);
    for (var i = 0; i < s.mask.length; i++) s.mask[i] = s.mask[i] ? 0 : 1;
  };

  Doc.prototype.selectAll = function () { return this.setSelectionRect(0, 0, this.w, this.h); };

  Doc.prototype.getSelectionBounds = function () {
    var s = this.selection;
    if (!s) return { x: 0, y: 0, w: this.w, h: this.h };
    var x0 = s.w, y0 = s.h, x1 = -1, y1 = -1;
    for (var y = 0; y < s.h; y++) {
      for (var x = 0; x < s.w; x++) {
        if (s.mask[y * s.w + x]) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    return { x: s.x + x0, y: s.y + y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };

  /* ---------- rasterization helpers ---------- */

  function lineCells(x0, y0, x1, y1, cb) {
    /* Bresenham */
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    var dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    var err = dx + dy;
    for (;;) {
      cb(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function rectCells(x, y, w, h, filled, cb) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (w <= 0 || h <= 0) return;
    if (filled) {
      for (var yy = y; yy < y + h; yy++) for (var xx = x; xx < x + w; xx++) cb(xx, yy);
    } else {
      for (var x2 = x; x2 < x + w; x2++) { cb(x2, y); cb(x2, y + h - 1); }
      for (var y2 = y; y2 < y + h; y2++) { cb(x, y2); cb(x + w - 1, y2); }
    }
  }

  function ellipseCells(cx, cy, rx, ry, filled, cb) {
    cx = +cx; cy = +cy; rx = Math.max(0.5, +rx); ry = Math.max(0.5, +ry);
    if (filled) {
      var y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
      for (var y = y0; y <= y1; y++) {
        var ny = (y + 0.5 - cy) / ry;
        if (Math.abs(ny) > 1) continue;
        var half = rx * Math.sqrt(Math.max(0, 1 - ny * ny));
        var xa = Math.round(cx - half), xb = Math.round(cx + half);
        for (var x = xa; x <= xb; x++) cb(x, y);
      }
    } else {
      /* midpoint-ish outline via parametric sampling */
      var steps = Math.max(16, Math.ceil(2 * Math.PI * Math.max(rx, ry) * 2));
      var seen = Object.create(null);
      for (var i = 0; i <= steps; i++) {
        var a = (i / steps) * Math.PI * 2;
        var px = Math.round(cx + Math.cos(a) * rx - 0.5 + 0.5);
        var py = Math.round(cy + Math.sin(a) * ry - 0.5 + 0.5);
        var key = px + ',' + py;
        if (!seen[key]) { seen[key] = 1; cb(px, py); }
      }
    }
  }

  function polygonCells(points, filled, cb) {
    if (points.length < 2) return;
    if (!filled) {
      for (var i = 0; i < points.length; i++) {
        var a = points[i], b = points[(i + 1) % points.length];
        lineCells(a[0], a[1], b[0], b[1], cb);
      }
      return;
    }
    /* scanline fill */
    var minY = Infinity, maxY = -Infinity;
    points.forEach(function (p) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; });
    minY = Math.floor(minY); maxY = Math.ceil(maxY);
    for (var y = minY; y <= maxY; y++) {
      var yc = y + 0.5;
      var xs = [];
      for (var i2 = 0; i2 < points.length; i2++) {
        var p1 = points[i2], p2 = points[(i2 + 1) % points.length];
        var y1 = p1[1], y2 = p2[1];
        if ((y1 <= yc && y2 > yc) || (y2 <= yc && y1 > yc)) {
          var t = (yc - y1) / (y2 - y1);
          xs.push(p1[0] + t * (p2[0] - p1[0]));
        }
      }
      xs.sort(function (a, b) { return a - b; });
      for (var k = 0; k + 1 < xs.length; k += 2) {
        var xa = Math.ceil(xs[k] - 0.5), xb = Math.floor(xs[k + 1] - 0.5);
        for (var x = xa; x <= xb; x++) cb(x, y);
      }
    }
  }

  /* flood fill — returns array of indices changed */
  function floodFill(layer, sx, sy, matchFn, stopAt) {
    if (!layer.inBounds(sx, sy)) return [];
    var w = layer.w, h = layer.h;
    var visited = new Uint8Array(w * h);
    var stack = [sy * w + sx];
    var result = [];
    var startIdx = sy * w + sx;
    if (stopAt && !stopAt(layer.cells[startIdx])) return [];
    visited[startIdx] = 1;
    while (stack.length) {
      var idx = stack.pop();
      result.push(idx);
      var x = idx % w, y = (idx / w) | 0;
      var neighbors = [];
      if (x > 0) neighbors.push(idx - 1);
      if (x < w - 1) neighbors.push(idx + 1);
      if (y > 0) neighbors.push(idx - w);
      if (y < h - 1) neighbors.push(idx + w);
      for (var i = 0; i < neighbors.length; i++) {
        var n = neighbors[i];
        if (visited[n]) continue;
        if (!matchFn(layer.cells[n])) continue;
        visited[n] = 1;
        stack.push(n);
      }
    }
    return result;
  }

  AA.grid = {
    emptyCell: emptyCell,
    makeGrid: makeGrid,
    Layer: Layer,
    Doc: Doc,
    lineCells: lineCells,
    rectCells: rectCells,
    ellipseCells: ellipseCells,
    polygonCells: polygonCells,
    floodFill: floodFill
  };
})(window.AA);
