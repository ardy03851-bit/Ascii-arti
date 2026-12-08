/* Ascii-arti — on-canvas text tool */
(function (AA) {
  'use strict';
  var U = AA.util;

  var input = null;
  var startCell = null;
  var ctxRef = null;
  var committed = false;

  function ensureInput() {
    if (input) return input;
    input = document.getElementById('textToolInput');
    return input;
  }

  function openTextTool(cell, ctx) {
    var wrap = document.getElementById('canvasWrap');
    input = ensureInput();
    if (!input) return;
    startCell = { x: cell.x, y: cell.y };
    ctxRef = ctx;
    committed = false;

    var s = AA.state.settings;
    var renderer = ctx.renderer;
    var pos = renderer.docToScreen(cell.x, cell.y);

    input.hidden = false;
    input.value = '';
    input.style.left = Math.max(0, pos.x) + 'px';
    input.style.top = Math.max(0, pos.y) + 'px';
    input.style.font = s.fontSize + 'px ' + s.font;
    input.style.lineHeight = s.cellHeight + 'px';
    input.style.color = AA.state.fg;
    input.style.minWidth = (s.cellWidth * 8) + 'px';
    input.style.minHeight = s.cellHeight + 'px';
    input.style.width = Math.max(s.cellWidth * 8, 120) + 'px';
    input.style.height = (s.cellHeight * 3) + 'px';
    input.style.padding = '0 2px';

    setTimeout(function () {
      input.focus();
    }, 10);

    AA.ui.toast('Type text, then press Enter to place · Esc to cancel');
  }

  function commit() {
    if (committed || !input || input.hidden) return;
    committed = true;
    var text = input.value;
    hide();
    if (!text || !ctxRef || !startCell) return;

    var doc = ctxRef.doc;
    var layer = doc.activeLayer();
    if (layer.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }

    AA.tools.beginPaint(doc, 'Add text');
    var lines = text.split('\n');
    var s = AA.state;
    lines.forEach(function (line, dy) {
      var chars = Array.from(line);
      chars.forEach(function (ch, dx) {
        if (ch === ' ') return;
        var x = startCell.x + dx, y = startCell.y + dy;
        if (!doc.inBounds(x, y)) return;
        if (doc.selection && !doc.selectionAt(x, y)) return;
        var idx = y * layer.w + x;
        AA.history.write(layer, idx, {
          ch: ch,
          fg: s.colorMode === 'bg' ? layer.cells[idx].fg : s.fg,
          bg: s.colorMode === 'bg' || s.colorMode === 'both' ? s.bg : layer.cells[idx].bg
        });
      });
    });
    AA.tools.commitPaint();
    AA.bus.emit('doc:dirty');
    AA.ui.toast('Text placed');
  }

  function hide() {
    if (!input) return;
    input.hidden = true;
    input.value = '';
  }

  function cancel() {
    if (!input || input.hidden) return;
    committed = true;
    hide();
  }

  function isOpen() {
    return !!input && !input.hidden;
  }

  function init() {
    input = ensureInput();
    if (!input) return;
    input.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });
    input.addEventListener('blur', function () {
      /* commit on blur so tapping elsewhere still places text */
      setTimeout(function () {
        if (input && !input.hidden && document.activeElement !== input) commit();
      }, 120);
    });
    input.addEventListener('input', function () {
      /* grow to fit */
      var s = AA.state.settings;
      var lines = input.value.split('\n');
      var maxLen = 1;
      lines.forEach(function (l) { if (l.length > maxLen) maxLen = l.length; });
      input.style.width = Math.max(s.cellWidth * 8, (maxLen + 1) * s.cellWidth + 8) + 'px';
      input.style.height = Math.max(s.cellHeight * 3, (lines.length + 1) * s.cellHeight) + 'px';
    });
    /* prevent paste from leaving the tool */
    input.addEventListener('paste', function (e) {
      /* allow pasted newlines */
      setTimeout(function () { input.dispatchEvent(new Event('input')); }, 0);
    });
  }

  AA.texttool = {
    init: init,
    open: openTextTool,
    commit: commit,
    cancel: cancel,
    isOpen: isOpen
  };

  /* expose via AA.ui for tools.js */
  AA.ui = AA.ui || {};
  AA.ui.openTextTool = function (cell, ctx) { openTextTool(cell, ctx); };
})(window.AA);
