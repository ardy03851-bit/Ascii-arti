/* Ascii-arti — canvas renderer: viewport, layers, overlay, brush preview */
(function (AA) {
  'use strict';
  var U = AA.util;

  function Renderer(canvas, overlay) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.overlay = overlay;
    this.octx = overlay.getContext('2d');
    this.doc = null;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    this.showGrid = false;
    this.showBrushCursor = false;
    this.brushCursor = { x: -1, y: -1, size: 1, visible: false };
    this.hoverCell = { x: -1, y: -1 };
    this.marchPhase = 0;
    this._raf = 0;
    this._dirty = true;
    this._antsTimer = 0;
    this.showRef = true;
    this.onViewportChange = null;
    var self = this;
    this._tick = function () { self._raf = 0; self.render(); };
  }

  Renderer.prototype.setDoc = function (doc) {
    this.doc = doc;
    this.resize();
    this.requestRender();
  };

  Renderer.prototype.resize = function () {
    var wrap = this.canvas.parentElement;
    if (!wrap) return;
    var w = wrap.clientWidth, h = wrap.clientHeight;
    this.cssW = w; this.cssH = h;
    var dpr = this.dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.overlay.width = Math.max(1, Math.round(w * dpr));
    this.overlay.height = Math.max(1, Math.round(h * dpr));
    this.overlay.style.width = w + 'px';
    this.overlay.style.height = h + 'px';
    this.requestRender();
  };

  Renderer.prototype.requestRender = function () {
    this._dirty = true;
    if (!this._raf) this._raf = requestAnimationFrame(this._tick);
  };

  /* ---------- coordinate transforms ---------- */

  Renderer.prototype.docToScreen = function (gx, gy) {
    var s = AA.state.settings;
    var cw = s.cellWidth * this.zoom, ch = s.cellHeight * this.zoom;
    return { x: this.panX + gx * cw, y: this.panY + gy * ch };
  };

  Renderer.prototype.screenToDoc = function (px, py) {
    var s = AA.state.settings;
    var cw = s.cellWidth * this.zoom, ch = s.cellHeight * this.zoom;
    return { x: Math.floor((px - this.panX) / cw), y: Math.floor((py - this.panY) / ch) };
  };

  Renderer.prototype.docSizePx = function () {
    var s = AA.state.settings;
    return { w: this.doc.w * s.cellWidth * this.zoom, h: this.doc.h * s.cellHeight * this.zoom };
  };

  Renderer.prototype.fitToView = function (padding) {
    if (!this.doc) return;
    padding = padding === undefined ? 28 : padding;
    var s = AA.state.settings;
    var dw = this.doc.w * s.cellWidth, dh = this.doc.h * s.cellHeight;
    var availW = Math.max(50, this.cssW - padding * 2);
    var availH = Math.max(50, this.cssH - padding * 2);
    var z = Math.min(availW / dw, availH / dh);
    this.zoom = U.clamp(z, 0.05, 16);
    var sw = dw * this.zoom, sh = dh * this.zoom;
    this.panX = (this.cssW - sw) / 2;
    this.panY = (this.cssH - sh) / 2;
    this.requestRender();
    if (this.onViewportChange) this.onViewportChange();
  };

  Renderer.prototype.centerView = function () {
    if (!this.doc) return;
    var s = AA.state.settings;
    var sw = this.doc.w * s.cellWidth * this.zoom;
    var sh = this.doc.h * s.cellHeight * this.zoom;
    this.panX = (this.cssW - sw) / 2;
    this.panY = (this.cssH - sh) / 2;
    this.requestRender();
    if (this.onViewportChange) this.onViewportChange();
  };

  Renderer.prototype.zoomAt = function (factor, px, py) {
    var old = this.zoom;
    var z = U.clamp(old * factor, 0.05, 16);
    if (z === old) return;
    this.zoom = z;
    if (px === undefined) { px = this.cssW / 2; py = this.cssH / 2; }
    /* keep doc point under cursor stable */
    var docPt = {
      x: (px - this.panX) / old,
      y: (py - this.panY) / old
    };
    this.panX = px - docPt.x * z;
    this.panY = py - docPt.y * z;
    this.requestRender();
    if (this.onViewportChange) this.onViewportChange();
  };

  /* ---------- rendering ---------- */

  Renderer.prototype.render = function () {
    if (!this.doc || !this.cssW) return;
    var ctx = this.ctx;
    var s = AA.state.settings;
    var dpr = this.dpr;
    var zoom = this.zoom;
    var cw = s.cellWidth * zoom, ch = s.cellHeight * zoom;
    var docW = this.doc.w * cw, docH = this.doc.h * ch;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    /* backdrop */
    ctx.fillStyle = s.theme === 'light' ? '#e8ecf2' : '#0b0d12';
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    ctx.save();
    ctx.translate(this.panX, this.panY);

    /* document background */
    if (s.bgMode === 'solid') {
      ctx.fillStyle = s.bgColor;
      ctx.fillRect(0, 0, docW, docH);
    } else if (s.bgMode === 'checker') {
      drawChecker(ctx, 0, 0, docW, docH, s.theme === 'light' ? 12 : 10, s.theme);
    }

    /* reference images behind grid (layers flagged refImage drawn in layer order) */
    var self = this;
    var font = s.fontSize * zoom;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = font + 'px ' + s.font;
    if (!s.smoothText) ctx.imageSmoothingEnabled = false;

    var cellW = cw, cellH = ch;
    var ox = cellW / 2, oy = cellH / 2;

    /* compute visible cell range for culling */
    var x0 = Math.max(0, Math.floor(-this.panX / cellW));
    var y0 = Math.max(0, Math.floor(-this.panY / cellH));
    var x1 = Math.min(this.doc.w, Math.ceil((this.cssW - this.panX) / cellW));
    var y1 = Math.min(this.doc.h, Math.ceil((this.cssH - this.panY) / cellH));

    /* draw reference-image layers first */
    this.doc.layers.forEach(function (layer) {
      if (!layer.visible || !layer.refImage || !self.showRef) return;
      ctx.globalAlpha = layer.opacity * layer.refOpacity;
      var dw = layer.w * cellW, dh = layer.h * cellH;
      try { ctx.drawImage(layer.refImage, 0, 0, dw, dh); } catch (e) { /* ignore */ }
      ctx.globalAlpha = 1;
    });

    /* draw each visible layer */
    this.doc.layers.forEach(function (layer) {
      if (!layer.visible || layer.refImage) return;
      ctx.globalAlpha = layer.opacity;
      if (layer.blend && layer.blend !== 'source-over') ctx.globalCompositeOperation = layer.blend;

      /* bg pass */
      for (var y = y0; y < y1; y++) {
        var rowStart = y * layer.w;
        for (var x = x0; x < x1; x++) {
          var c = layer.cells[rowStart + x];
          if (c.bg) {
            ctx.fillStyle = c.bg;
            ctx.fillRect(x * cellW, y * cellH, cellW, cellH);
          }
        }
      }
      /* fg pass — batch consecutive same-color text runs for speed */
      for (var y2 = y0; y2 < y1; y2++) {
        var start = y2 * layer.w;
        var runColor = null, runStart = -1, runStr = '';
        for (var x2 = x0; x2 <= x1; x2++) {
          var cell = x2 < x1 ? layer.cells[start + x2] : null;
          var hasChar = cell && cell.ch && cell.ch !== ' ';
          var fg = hasChar ? (cell.fg || '#e8ecf2') : null;
          if (fg && fg === runColor) {
            runStr += cell.ch;
          } else {
            if (runColor !== null && runStr) {
              ctx.fillStyle = runColor;
              ctx.fillText(runStr, (runStart + runStr.length / 2) * cellW, y2 * cellH + oy);
            }
            if (fg) { runColor = fg; runStart = x2; runStr = cell.ch; }
            else { runColor = null; runStart = -1; runStr = ''; }
          }
        }
        if (runColor !== null && runStr) {
          ctx.fillStyle = runColor;
          ctx.fillText(runStr, (runStart + runStr.length / 2) * cellW, y2 * cellH + oy);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    });

    /* grid lines */
    if (s.showGrid && cellW >= 5 && cellH >= 5) {
      ctx.strokeStyle = s.gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = 0; gx <= this.doc.w; gx++) {
        if (gx * cellW >= 0 && gx * cellW <= docW) {
          var lx = Math.round(gx * cellW) + 0.5;
          ctx.moveTo(lx, 0); ctx.lineTo(lx, docH);
        }
      }
      for (var gy = 0; gy <= this.doc.h; gy++) {
        var ly = Math.round(gy * cellH) + 0.5;
        ctx.moveTo(0, ly); ctx.lineTo(docW, ly);
      }
      ctx.stroke();
    }

    /* document border */
    ctx.strokeStyle = s.theme === 'light' ? 'rgba(30,40,60,0.35)' : 'rgba(200,215,240,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, docW - 1, docH - 1);

    ctx.restore();

    this.renderOverlay();
    this._dirty = false;
  };

  function drawChecker(ctx, x, y, w, h, size, theme) {
    var c1 = theme === 'light' ? '#ffffff' : '#171b23';
    var c2 = theme === 'light' ? '#dfe5ee' : '#1f2430';
    ctx.fillStyle = c1;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = c2;
    var x0 = Math.floor(x / size) * size, y0 = Math.floor(y / size) * size;
    for (var yy = y0; yy < y + h; yy += size) {
      for (var xx = x0; xx < x + w; xx += size) {
        if ((((xx / size) | 0) + ((yy / size) | 0)) % 2 === 0) {
          ctx.fillRect(Math.max(xx, x), Math.max(yy, y), size, size);
        }
      }
    }
  }

  /* ---------- overlay: selection ants, brush cursor, hover ---------- */

  Renderer.prototype.startAnts = function () {
    var self = this;
    if (this._antsTimer) return;
    this._antsTimer = setInterval(function () {
      self.marchPhase = (self.marchPhase + 1) % 12;
      if (AA.state.settings.marchingAnts && self.doc && self.doc.selection) self.renderOverlay();
    }, 90);
  };

  Renderer.prototype.stopAnts = function () {
    if (this._antsTimer) { clearInterval(this._antsTimer); this._antsTimer = 0; }
  };

  Renderer.prototype.renderOverlay = function () {
    var octx = this.octx;
    var dpr = this.dpr;
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.clearRect(0, 0, this.cssW, this.cssH);
    if (!this.doc) return;
    var s = AA.state.settings;
    var zoom = this.zoom;
    var cw = s.cellWidth * zoom, ch = s.cellHeight * zoom;

    /* selection */
    var sel = this.doc.selection;
    if (sel) {
      var x0 = this.panX + sel.x * cw;
      var y0 = this.panY + sel.y * ch;
      var w = sel.w * cw, h = sel.h * ch;
      /* dim outside selection */
      octx.save();
      octx.fillStyle = 'rgba(8,10,14,0.45)';
      octx.beginPath();
      octx.rect(this.panX, this.panY, this.doc.w * cw, this.doc.h * ch);
      /* cut hole: use evenodd with inner rect only where mask is full-rect */
      var isFullRect = true;
      for (var i = 0; i < sel.mask.length; i++) if (!sel.mask[i]) { isFullRect = false; break; }
      if (isFullRect) {
        octx.rect(x0, y0, w, h);
        octx.fill('evenodd');
      } else {
        octx.fill();
        /* draw mask cells bright */
        octx.fillStyle = 'rgba(91,157,255,0.16)';
        for (var my = 0; my < sel.h; my++) {
          for (var mx = 0; mx < sel.w; mx++) {
            if (sel.mask[my * sel.w + mx]) {
              octx.fillRect(x0 + mx * cw, y0 + my * ch, cw, ch);
            }
          }
        }
      }
      octx.restore();

      /* marching ants around bounds (full rect) or mask outline */
      octx.save();
      octx.strokeStyle = '#ffffff';
      octx.lineWidth = 1;
      octx.setLineDash([4, 4]);
      octx.lineDashOffset = -this.marchPhase;
      octx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
      octx.setLineDash([]);
      octx.strokeStyle = '#000000';
      octx.lineDashOffset = -this.marchPhase + 4;
      octx.setLineDash([4, 4]);
      octx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(w) - 1, Math.round(h) - 1);
      octx.restore();
      if (s.marchingAnts) this.startAnts();
    } else {
      this.stopAnts();
    }

    /* brush cursor */
    if (this.brushCursor.visible && this.showBrushCursor) {
      var bc = this.brushCursor;
      var px = this.panX + (bc.x + 0.5) * cw;
      var py = this.panY + (bc.y + 0.5) * ch;
      var rw = bc.size * cw, rh = bc.size * ch;
      octx.save();
      octx.strokeStyle = 'rgba(255,255,255,0.85)';
      octx.lineWidth = 1;
      octx.strokeRect(px - rw / 2 + 0.5, py - rh / 2 + 0.5, Math.max(2, rw - 1), Math.max(2, rh - 1));
      octx.strokeStyle = 'rgba(0,0,0,0.8)';
      octx.lineDashOffset = 2;
      octx.setLineDash([3, 3]);
      octx.strokeRect(px - rw / 2 + 0.5, py - rh / 2 + 0.5, Math.max(2, rw - 1), Math.max(2, rh - 1));
      octx.restore();
    }

    /* hover cell indicator (subtle crosshair) */
    if (this.hoverCell.x >= 0 && this.showBrushCursor) {
      var hx = this.panX + this.hoverCell.x * cw;
      var hy = this.panY + this.hoverCell.y * ch;
      octx.save();
      octx.strokeStyle = s.theme === 'light' ? 'rgba(40,60,90,0.30)' : 'rgba(255,255,255,0.14)';
      octx.lineWidth = 1;
      octx.strokeRect(Math.round(hx) + 0.5, Math.round(hy) + 0.5, Math.round(cw) - 1, Math.round(ch) - 1);
      octx.restore();
    }

    /* live shape preview hook */
    if (this.previewDraw) {
      octx.save();
      try { this.previewDraw(octx, this); } finally { octx.restore(); }
    }

    /* live stroke preview for tools like gradient/line drawn by tool */
    if (this.toolOverlay) {
      octx.save();
      try { this.toolOverlay(octx, this); } finally { octx.restore(); }
    }
  };

  /* export current doc to a canvas at given scale */
  Renderer.prototype.rasterize = function (scale, transparent, region) {
    var s = AA.state.settings;
    var doc = this.doc;
    var rx = 0, ry = 0, rw = doc.w, rh = doc.h;
    if (region) { rx = region.x; ry = region.y; rw = region.w; rh = region.h; }
    var cw = s.cellWidth, ch = s.cellHeight;
    var out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(rw * cw * scale));
    out.height = Math.max(1, Math.round(rh * ch * scale));
    var ctx = out.getContext('2d');
    ctx.scale(scale, scale);
    if (!transparent) {
      ctx.fillStyle = s.bgMode === 'solid' ? s.bgColor : (s.theme === 'light' ? '#ffffff' : '#12151b');
      if (s.bgMode === 'checker') drawChecker(ctx, 0, 0, out.width, out.height, 8, s.theme);
      else ctx.fillRect(0, 0, rw * cw, rh * ch);
    } else if (s.bgMode === 'solid') {
      ctx.fillStyle = s.bgColor;
      ctx.fillRect(0, 0, rw * cw, rh * ch);
    }

    var font = s.fontSize;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = font + 'px ' + s.font;

    doc.layers.forEach(function (layer) {
      if (!layer.visible) return;
      if (layer.refImage) {
        if (!rendererShowRefGlobal) return;
        ctx.globalAlpha = layer.opacity * layer.refOpacity;
        try { ctx.drawImage(layer.refImage, rx * cw, ry * ch, rw * cw, rh * ch, 0, 0, rw * cw, rh * ch); } catch (e) { /* ignore */ }
        ctx.globalAlpha = 1;
        return;
      }
      ctx.globalAlpha = layer.opacity;
      if (layer.blend && layer.blend !== 'source-over') ctx.globalCompositeOperation = layer.blend;
      for (var y = ry; y < ry + rh; y++) {
        for (var x = rx; x < rx + rw; x++) {
          var c = layer.cells[y * layer.w + x];
          if (!c) continue;
          var px = (x - rx) * cw, py = (y - ry) * ch;
          if (c.bg) { ctx.fillStyle = c.bg; ctx.fillRect(px, py, cw, ch); }
          if (c.ch && c.ch !== ' ') {
            ctx.fillStyle = c.fg || '#e8ecf2';
            ctx.fillText(c.ch, px + cw / 2, py + ch / 2);
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    });
    return out;
  };

  var rendererShowRefGlobal = true;
  Renderer.prototype.setExportRef = function (v) { rendererShowRefGlobal = v; };

  AA.Renderer = Renderer;
})(window.AA);
