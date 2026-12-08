/* Ascii-arti — undo/redo history with cell-level patch recording */
(function (AA) {
  'use strict';

  function History(limit) {
    this.limit = limit || 120;
    this.stack = [];
    this.idx = -1;
    this.pending = null;   /* active recording session */
    this.coalesceKey = null;
  }

  /* Recording session: collect before/after values for cells */
  History.prototype.begin = function (label, coalesceKey) {
    if (this.pending) this.commit();
    this.pending = {
      label: label,
      coalesceKey: coalesceKey || null,
      changes: new Map()   /* layerId -> { layer, map: Map(idx -> {before, after}) } */
    };
  };

  History.prototype.record = function (layer, idx) {
    if (!this.pending) return;
    var entry = this.pending.changes.get(layer.id);
    if (!entry) {
      entry = { layer: layer, map: new Map() };
      this.pending.changes.set(layer.id, entry);
    }
    if (!entry.map.has(idx)) {
      var c = layer.cells[idx];
      entry.map.set(idx, { before: { ch: c.ch, fg: c.fg, bg: c.bg }, after: null });
    }
    var rec = entry.map.get(idx);
    var now = layer.cells[idx];
    rec.after = { ch: now.ch, fg: now.fg, bg: now.bg };
  };

  /* Safe single-cell mutation: captures before-value, writes, captures after-value. */
  History.prototype.write = function (layer, idx, cell) {
    var old = layer.cells[idx];
    if (old.ch === cell.ch && old.fg === cell.fg && old.bg === cell.bg) return false;
    this.record(layer, idx);              /* before = current (pre-write), after = current */
    layer.cells[idx] = cell;
    this.record(layer, idx);              /* refresh after = written value */
    return true;
  };

  /* Record whole-layer snapshot (for structural ops like resize/fill-all) */
  History.prototype.recordWholeLayer = function (layer) {
    if (!this.pending) return;
    var entry = this.pending.changes.get(layer.id);
    if (!entry) {
      entry = { layer: layer, map: new Map(), whole: null };
      this.pending.changes.set(layer.id, entry);
    }
    entry.whole = layer.cells.map(function (c) { return { ch: c.ch, fg: c.fg, bg: c.bg }; });
    entry.hasWhole = true;
  };

  History.prototype.recordWholeLayerAfter = function (layer) {
    var entry = this.pending && this.pending.changes.get(layer.id);
    if (!entry) return;
    entry.wholeAfter = layer.cells.map(function (c) { return { ch: c.ch, fg: c.fg, bg: c.bg }; });
  };

  /* structural change: layers added/removed/reordered/resized — full doc snapshot */
  History.prototype.beginStructural = function (label, doc) {
    if (this.pending) this.commit();
    this.pending = {
      label: label, structural: true,
      before: doc.serialize(),
      after: null
    };
  };

  History.prototype.finishStructural = function (doc) {
    if (this.pending && this.pending.structural) this.pending.after = doc.serialize();
  };

  History.prototype.abort = function () {
    /* revert is caller's job; just drop the session */
    this.pending = null;
  };

  History.prototype.commit = function () {
    var p = this.pending;
    this.pending = null;
    if (!p) return null;

    if (p.structural) {
      if (!p.after) return null;
      return this._push({ label: p.label, structural: true, before: p.before, after: p.after });
    }

    /* drop no-op changes */
    var changed = [];
    p.changes.forEach(function (entry) {
      entry.map.forEach(function (v, idx) {
        if (v.after && (v.before.ch !== v.after.ch || v.before.fg !== v.after.fg || v.before.bg !== v.after.bg)) {
          changed.push({ layerId: entry.layer.id, idx: idx, before: v.before, after: v.after });
        }
      });
      if (entry.hasWhole && entry.wholeAfter) {
        var same = true;
        for (var i = 0; i < entry.whole.length; i++) {
          var a = entry.whole[i], b = entry.wholeAfter[i];
          if (a.ch !== b.ch || a.fg !== b.fg || a.bg !== b.bg) { same = false; break; }
        }
        if (!same) changed.push({ layerId: entry.layer.id, wholeBefore: entry.whole, wholeAfter: entry.wholeAfter });
      }
    });
    if (!changed.length) return null;

    return this._push({
      label: p.label, coalesceKey: p.coalesceKey, changes: changed
    });
  };

  History.prototype._push = function (entry) {
    /* coalesce consecutive same-key entries (e.g. slider drags) */
    var top = this.stack[this.idx];
    if (entry.coalesceKey && top && top.coalesceKey === entry.coalesceKey && this.idx === this.stack.length - 1) {
      /* merge: keep original before, take new after */
      var merged = this._merge(top, entry);
      this.stack[this.idx] = merged;
      return merged;
    }
    this.stack.length = this.idx + 1;
    this.stack.push(entry);
    if (this.stack.length > this.limit) this.stack.shift();
    this.idx = this.stack.length - 1;
    return entry;
  };

  History.prototype._merge = function (a, b) {
    var byLayer = new Map();
    function add(e) {
      e.changes.forEach(function (c) {
        var m = byLayer.get(c.layerId) || [];
        m.push(c);
        byLayer.set(c.layerId, m);
      });
    }
    add(a); add(b);
    var changes = [];
    byLayer.forEach(function (list, layerId) {
      var idxMap = new Map();
      list.forEach(function (c) {
        if (c.wholeBefore) { changes.push(c); return; }
        if (idxMap.has(c.idx)) {
          var ex = idxMap.get(c.idx);
          ex.after = c.after;
        } else {
          var copy = { layerId: layerId, idx: c.idx, before: c.before, after: c.after };
          idxMap.set(c.idx, copy);
          changes.push(copy);
        }
      });
    });
    return { label: b.label, coalesceKey: b.coalesceKey, changes: changes };
  };

  History.prototype.undo = function (doc) {
    if (this.idx < 0) return false;
    var entry = this.stack[this.idx];
    this.idx--;
    this._apply(entry, doc, 'before');
    return entry;
  };

  History.prototype.redo = function (doc) {
    if (this.idx >= this.stack.length - 1) return false;
    this.idx++;
    var entry = this.stack[this.idx];
    this._apply(entry, doc, 'after');
    return entry;
  };

  History.prototype._apply = function (entry, doc, dir) {
    if (entry.structural) {
      var data = dir === 'before' ? entry.before : entry.after;
      var restored = AA.grid.Doc.deserialize(data);
      doc.name = restored.name;
      doc.w = restored.w;
      doc.h = restored.h;
      doc.layers = restored.layers;
      doc.active = Math.min(restored.active, restored.layers.length - 1);
      doc.selection = null;
      AA.bus.emit('doc:replaced', doc);
      return;
    }
    var layerById = new Map();
    doc.layers.forEach(function (l) { layerById.set(l.id, l); });
    entry.changes.forEach(function (c) {
      var layer = layerById.get(c.layerId);
      if (!layer) return;
      if (c.wholeBefore) {
        var src = dir === 'before' ? c.wholeBefore : c.wholeAfter;
        for (var i = 0; i < src.length && i < layer.cells.length; i++) {
          layer.cells[i] = { ch: src[i].ch, fg: src[i].fg, bg: src[i].bg };
        }
      } else {
        var v = dir === 'before' ? c.before : c.after;
        layer.cells[c.idx] = { ch: v.ch, fg: v.fg, bg: v.bg };
      }
    });
    AA.bus.emit('doc:dirty');
  };

  History.prototype.canUndo = function () { return this.idx >= 0; };
  History.prototype.canRedo = function () { return this.idx < this.stack.length - 1; };
  History.prototype.undoLabel = function () { return this.idx >= 0 ? this.stack[this.idx].label : null; };
  History.prototype.redoLabel = function () {
    return this.idx < this.stack.length - 1 ? this.stack[this.idx + 1].label : null;
  };
  History.prototype.clear = function () { this.stack = []; this.idx = -1; this.pending = null; };
  History.prototype.list = function () {
    return this.stack.map(function (e, i) {
      return { label: e.label, current: i === this.idx };
    }, this);
  };
  History.prototype.jumpTo = function (target, doc) {
    while (this.idx < target) { this.idx++; this._apply(this.stack[this.idx], doc, 'after'); }
    while (this.idx > target) { this._apply(this.stack[this.idx], doc, 'before'); this.idx--; }
    AA.bus.emit('doc:dirty');
  };

  AA.History = History;
})(window.AA);
