/* Ascii-arti — export dialog, import dialogs, clipboard actions */
(function (AA) {
  'use strict';
  var U = AA.util;

  var FORMATS = [
    { id: 'png', name: 'PNG', icon: '▣', desc: 'Raster image' },
    { id: 'txt', name: 'Text', icon: '≡', desc: 'Plain .txt' },
    { id: 'svg', name: 'SVG', icon: '◇', desc: 'Vector text' },
    { id: 'html', name: 'HTML', icon: '<>', desc: 'Web page' },
    { id: 'ansi', name: 'ANSI', icon: '⌘', desc: 'Terminal color' },
    { id: 'json', name: 'Project', icon: '{}', desc: 'Editable .json' },
    { id: 'gpl', name: 'Palette', icon: '◧', desc: 'GIMP .gpl' }
  ];

  function exportDialog() {
    var doc = AA.app.doc();
    if (!doc) return;
    var chosen = 'png';
    var scale = AA.state.settings.exportScale;
    var transparent = AA.state.settings.exportTransparent;
    var trim = true;

    var previewBox = U.el('div', { id: 'exportPreview' });

    var optBox = U.el('div', { id: 'exportOpts' });

    var nameInput = U.el('input', {
      type: 'text', class: 'input', value: U.slugify(doc.name),
      'aria-label': 'File name'
    });

    var body = U.el('div', {}, [
      U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'File name' }), nameInput
      ]),
      U.el('div', { class: 'form-label', style: { marginBottom: '6px' }, text: 'Format' }),
      formatGrid(),
      optBox,
      previewBox
    ]);

    var m = AA.ui.openModal({
      title: 'Export',
      body: body,
      large: true,
      buttons: [
        { label: 'Cancel' },
        {
          label: 'Export', primary: true, onClick: function () {
            doExport(chosen, nameInput.value.trim() || 'ascii-art');
            return true;
          }
        }
      ]
    });

    function formatGrid() {
      var grid = U.el('div', { class: 'format-grid' });
      FORMATS.forEach(function (f) {
        var card = U.el('button', {
          class: 'format-card' + (f.id === chosen ? ' active' : ''),
          dataset: { fmt: f.id }
        }, [
          U.el('span', { class: 'ai', text: f.icon }),
          U.el('span', { class: 'fmt-name', text: f.name }),
          U.el('span', { class: 'fmt-desc', text: f.desc })
        ]);
        card.addEventListener('click', function () {
          chosen = f.id;
          U.$$('.format-card', grid).forEach(function (c) {
            c.classList.toggle('active', c.dataset.fmt === chosen);
          });
          renderOpts();
        });
        grid.appendChild(card);
      });
      return grid;
    }

    function renderOpts() {
      U.clear(optBox);
      if (chosen === 'png') {
        optBox.appendChild(U.el('div', { class: 'form-row' }, [
          U.el('label', { class: 'form-label', text: 'Scale' }),
          (function () {
            var sel = U.el('select', { class: 'input' });
            [1, 2, 3, 4, 6, 8, 12, 16].forEach(function (v) {
              var o = U.el('option', { value: v, text: v + '×  (' + Math.round(doc.w * AA.state.settings.cellWidth * v) + '×' + Math.round(doc.h * AA.state.settings.cellHeight * v) + ' px)' });
              if (v === scale) o.selected = true;
              sel.appendChild(o);
            });
            sel.addEventListener('change', function () { scale = parseInt(sel.value, 10); updatePreview(); });
            return sel;
          })()
        ]));
        optBox.appendChild(checkRow('Transparent background', transparent, function (v) { transparent = v; updatePreview(); }));
      } else if (chosen === 'txt' || chosen === 'html') {
        optBox.appendChild(checkRow('Trim trailing spaces', trim, function (v) { trim = v; updatePreview(); }));
      } else if (chosen === 'ansi' || chosen === 'svg') {
        optBox.appendChild(checkRow('Include background', !transparent, function (v) { transparent = !v; }));
      }
      updatePreview();
    }

    function updatePreview() {
      U.clear(previewBox);
      if (chosen === 'png') {
        AA.io.exportPNG(doc, scale, transparent, function (blob) {
          if (!blob || !previewBox.isConnected) return;
          var url = URL.createObjectURL(blob);
          var img = U.el('img', { class: 'export-preview', src: url, alt: 'Export preview' });
          previewBox.appendChild(img);
          setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
        });
      } else {
        var text = renderText();
        var pre = U.el('pre', { class: 'export-preview-text' });
        pre.textContent = text.slice(0, 3000) + (text.length > 3000 ? '\n…' : '');
        previewBox.appendChild(pre);
      }
    }

    function renderText() {
      if (chosen === 'txt') return AA.io.exportTXT(doc, { trimEnd: trim });
      if (chosen === 'ansi') return AA.io.exportANSI(doc);
      if (chosen === 'svg') return AA.io.exportSVG(doc, { transparent: transparent });
      if (chosen === 'html') return AA.io.exportHTML(doc, { transparent: transparent });
      if (chosen === 'json') return AA.io.exportProject(doc);
      if (chosen === 'gpl') return AA.io.exportGPL(AA.state.palette, doc.name);
      return '';
    }

    function doExport(fmt, baseName) {
      if (fmt === 'png') {
        AA.io.exportPNG(doc, scale, transparent, function (blob) {
          if (!blob) { AA.ui.toast('PNG export failed', { error: true }); return; }
          U.download(blob, baseName + '.png');
          AA.ui.toast('Exported ' + baseName + '.png');
        });
      } else if (fmt === 'json') {
        U.download(new Blob([AA.io.exportProject(doc)], { type: 'application/json' }), baseName + '.ascii-art.json');
        AA.ui.toast('Project saved');
      } else if (fmt === 'gpl') {
        U.download(new Blob([AA.io.exportGPL(AA.state.palette, doc.name)], { type: 'text/plain' }), baseName + '.gpl');
        AA.ui.toast('Palette exported');
      } else {
        var text = renderText();
        var types = { txt: 'text/plain', ansi: 'text/plain', svg: 'image/svg+xml', html: 'text/html' };
        var exts = { txt: '.txt', ansi: '.ansi', svg: '.svg', html: '.html' };
        U.download(new Blob([text], { type: types[fmt] + ';charset=utf-8' }), baseName + exts[fmt]);
        AA.ui.toast('Exported ' + baseName + exts[fmt]);
      }
      AA.state.lastExport = { fmt: fmt, at: Date.now() };
    }

    renderOpts();
  }

  function checkRow(label, val, onChange) {
    var cb = U.el('input', { type: 'checkbox' });
    cb.checked = !!val;
    cb.addEventListener('change', function () { onChange(cb.checked); });
    return U.el('label', { class: 'check', style: { marginBottom: '10px' } }, [cb, U.el('span', { text: label })]);
  }

  function quickExport(fmt) {
    var doc = AA.app.doc();
    if (!doc) return;
    var base = U.slugify(doc.name);
    if (fmt === 'png') {
      AA.io.exportPNG(doc, AA.state.settings.exportScale, AA.state.settings.exportTransparent, function (blob) {
        if (blob) { U.download(blob, base + '.png'); AA.ui.toast('Exported ' + base + '.png'); }
      });
    } else if (fmt === 'json') {
      U.download(new Blob([AA.io.exportProject(doc)], { type: 'application/json' }), base + '.ascii-art.json');
      AA.ui.toast('Project saved');
    } else {
      var text = { txt: function () { return AA.io.exportTXT(doc); },
                   svg: function () { return AA.io.exportSVG(doc); },
                   html: function () { return AA.io.exportHTML(doc); },
                   ansi: function () { return AA.io.exportANSI(doc); } }[fmt]();
      var ext = { txt: '.txt', svg: '.svg', html: '.html', ansi: '.ansi' }[fmt];
      U.download(new Blob([text], { type: 'text/plain;charset=utf-8' }), base + ext);
      AA.ui.toast('Exported ' + base + ext);
    }
  }

  /* ---------- clipboard ---------- */
  function copyAs(what) {
    var doc = AA.app.doc();
    if (!doc) return;
    if (what === 'text') {
      var text = AA.io.exportTXT(doc, { trimEnd: false });
      copyText(text).then(function () { AA.ui.toast('Copied as plain text'); })
        .catch(function () { AA.ui.toast('Clipboard unavailable', { error: true }); });
    } else if (what === 'html') {
      var html = AA.io.exportHTML(doc);
      if (navigator.clipboard && window.ClipboardItem) {
        navigator.clipboard.write([new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([AA.io.exportTXT(doc)], { type: 'text/plain' })
        })]).then(function () { AA.ui.toast('Copied rich HTML'); })
          .catch(function () { copyText(AA.io.exportTXT(doc)).then(function () { AA.ui.toast('Copied as text'); }); });
      } else {
        copyText(AA.io.exportTXT(doc)).then(function () { AA.ui.toast('Copied as text'); });
      }
    } else if (what === 'png') {
      AA.io.exportPNG(doc, 2, true, function (blob) {
        if (!blob) return;
        if (navigator.clipboard && window.ClipboardItem) {
          navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
            .then(function () { AA.ui.toast('Copied PNG'); })
            .catch(function () { AA.ui.toast('PNG clipboard blocked by browser', { error: true }); });
        } else {
          AA.ui.toast('Clipboard images not supported here', { error: true });
        }
      });
    }
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = U.el('textarea', { style: { position: 'fixed', opacity: '0' } });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy') ? resolve() : reject();
      } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  /* internal clipboard (selection buffer) */
  function clipboardAction(kind) {
    var doc = AA.app.doc();
    if (!doc) return;
    var sel = doc.selection;

    if (kind === 'copy' || kind === 'cut') {
      if (!sel) { AA.ui.toast('Nothing selected', { error: true }); return; }
      var bounds = doc.getSelectionBounds();
      if (!bounds) { AA.ui.toast('Empty selection', { error: true }); return; }
      var layer = doc.activeLayer();
      var buf = { w: bounds.w, h: bounds.h, cells: [] };
      for (var y = 0; y < bounds.h; y++) {
        for (var x = 0; x < bounds.w; x++) {
          var gx = bounds.x + x, gy = bounds.y + y;
          if (doc.selectionAt(gx, gy)) {
            buf.cells.push(Object.assign({}, layer.cells[gy * layer.w + gx]));
          } else {
            buf.cells.push({ ch: ' ', fg: null, bg: null });
          }
        }
      }
      AA.setState('clip', buf);

      if (kind === 'cut') {
        AA.tools.beginPaint(doc, 'Cut');
        for (var y2 = 0; y2 < sel.h; y2++) {
          for (var x2 = 0; x2 < sel.w; x2++) {
            if (!sel.mask[y2 * sel.w + x2]) continue;
            var gxx = sel.x + x2, gyy = sel.y + y2;
            if (!doc.inBounds(gxx, gyy)) continue;
            var idx = gyy * layer.w + gxx;
            AA.history.write(layer, idx, { ch: ' ', fg: null, bg: null });
          }
        }
        AA.tools.commitPaint();
        AA.bus.emit('doc:dirty');
        AA.ui.toast('Cut ' + bounds.w + '×' + bounds.h);
      } else {
        AA.ui.toast('Copied ' + bounds.w + '×' + bounds.h);
      }
      /* also copy as plain text to system clipboard */
      var textLines = [];
      for (var yy = 0; yy < bounds.h; yy++) {
        var row = '';
        for (var xx = 0; xx < bounds.w; xx++) row += buf.cells[yy * bounds.w + xx].ch;
        textLines.push(row);
      }
      copyText(textLines.join('\n')).catch(function () { /* optional */ });
      return;
    }

    if (kind === 'paste') {
      var buf2 = AA.state.clip;
      if (!buf2) { AA.ui.toast('Clipboard is empty', { error: true }); return; }
      var layer2 = doc.activeLayer();
      if (layer2.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }
      var ox = sel ? sel.x : Math.floor((doc.w - buf2.w) / 2);
      var oy = sel ? sel.y : Math.floor((doc.h - buf2.h) / 2);
      AA.tools.beginPaint(doc, 'Paste');
      for (var py = 0; py < buf2.h; py++) {
        for (var px = 0; px < buf2.w; px++) {
          var tx = ox + px, ty = oy + py;
          if (!doc.inBounds(tx, ty)) continue;
          var c = buf2.cells[py * buf2.w + px];
          if (c.ch === ' ' && !c.bg) continue;
          var idxx = ty * layer2.w + tx;
          AA.history.write(layer2, idxx, { ch: c.ch, fg: c.fg, bg: c.bg });
        }
      }
      doc.setSelectionRect(ox, oy, buf2.w, buf2.h);
      AA.tools.commitPaint();
      AA.bus.emit('doc:dirty');
      AA.bus.emit('selection:changed');
      AA.ui.toast('Pasted ' + buf2.w + '×' + buf2.h);
      return;
    }
  }

  function clearCells() {
    var doc = AA.app.doc();
    if (!doc) return;
    var layer = doc.activeLayer();
    if (layer.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }
    AA.tools.beginPaint(doc, 'Clear');
    var sel = doc.selection;
    var count = 0;
    if (sel) {
      for (var y = 0; y < sel.h; y++) {
        for (var x = 0; x < sel.w; x++) {
          if (!sel.mask[y * sel.w + x]) continue;
          var gx = sel.x + x, gy = sel.y + y;
          if (!doc.inBounds(gx, gy)) continue;
          var idx = gy * layer.w + gx;
          if (layer.cells[idx].ch === ' ' && !layer.cells[idx].bg && !layer.cells[idx].fg) continue;
          AA.history.write(layer, idx, { ch: ' ', fg: null, bg: null });
          count++;
        }
      }
    } else {
      for (var i = 0; i < layer.cells.length; i++) {
        var c = layer.cells[i];
        if (c.ch === ' ' && !c.bg && !c.fg) continue;
        AA.history.write(layer, i, { ch: ' ', fg: null, bg: null });
        count++;
      }
    }
    if (!count) { AA.history.abort(); AA.ui.toast('Nothing to clear'); return; }
    AA.tools.commitPaint();
    AA.bus.emit('doc:dirty');
    AA.ui.toast('Cleared ' + count + ' cells');
  }

  /* ---------- fill / stroke dialogs ---------- */
  function fillDialog() {
    var doc = AA.app.doc();
    if (!doc) return;
    var mode = 'fg';
    var body = U.el('div', {}, [
      U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'Fill with' }),
        selectInput([['fg', 'Foreground color'], ['bg', 'Background color'], ['both', 'Both colors'], ['char', 'Current character']], 'fg', function (v) { mode = v; })
      ]),
      U.el('p', { class: 'form-hint', text: 'Fills the current selection (or the whole layer if nothing is selected).' })
    ]);
    AA.ui.openModal({
      title: 'Fill', body: body,
      buttons: [
        { label: 'Cancel' },
        { label: 'Fill', primary: true, onClick: function () { doFill(mode); } }
      ],
      onEnter: function () { doFill(mode); }
    });
  }

  function doFill(mode) {
    var doc = AA.app.doc();
    if (!doc) return;
    var layer = doc.activeLayer();
    if (layer.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }
    AA.tools.beginPaint(doc, 'Fill');
    var sel = doc.selection;
    var s = AA.state;
    var n = 0;
    function fillCell(idx) {
      var c = layer.cells[idx];
      var newCh = c.ch, newFg = c.fg, newBg = c.bg;
      if (mode === 'fg' || mode === 'both') newFg = s.fg;
      if (mode === 'bg' || mode === 'both') newBg = s.bg;
      if (mode === 'char') newCh = s.char;
      if (mode === 'both' && s.toolOpts.fillCharToo) newCh = s.char;
      AA.history.write(layer, idx, { ch: newCh, fg: newFg, bg: newBg });
      n++;
    }
    if (sel) {
      for (var y = 0; y < sel.h; y++) {
        for (var x = 0; x < sel.w; x++) {
          if (!sel.mask[y * sel.w + x]) continue;
          var gx = sel.x + x, gy = sel.y + y;
          if (!doc.inBounds(gx, gy)) continue;
          fillCell(gy * layer.w + gx);
        }
      }
    } else {
      for (var i = 0; i < layer.cells.length; i++) fillCell(i);
    }
    AA.tools.commitPaint();
    AA.bus.emit('doc:dirty');
    AA.ui.toast('Filled ' + n + ' cells');
  }

  function strokeDialog() {
    var doc = AA.app.doc();
    if (!doc || !doc.selection) { AA.ui.toast('Make a selection first', { error: true }); return; }
    var thickness = 1;
    var colorMode = 'fg';
    var body = U.el('div', {}, [
      U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'Thickness' }),
        selectInput([['1', '1 cell'], ['2', '2 cells'], ['3', '3 cells']], '1', function (v) { thickness = parseInt(v, 10); })
      ]),
      U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'Color' }),
        selectInput([['fg', 'Foreground'], ['bg', 'Background'], ['both', 'Both']], 'fg', function (v) { colorMode = v; })
      ])
    ]);
    AA.ui.openModal({
      title: 'Stroke selection', body: body,
      buttons: [
        { label: 'Cancel' },
        { label: 'Stroke', primary: true, onClick: function () { doStroke(thickness, colorMode); } }
      ]
    });
  }

  function doStroke(thickness, colorMode) {
    var doc = AA.app.doc();
    var layer = doc.activeLayer();
    if (layer.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }
    var sel = doc.selection;
    if (!sel) return;
    AA.tools.beginPaint(doc, 'Stroke selection');
    var s = AA.state;
    var edge = new Uint8Array(sel.w * sel.h);
    for (var y = 0; y < sel.h; y++) {
      for (var x = 0; x < sel.w; x++) {
        if (!sel.mask[y * sel.w + x]) continue;
        var isEdge = false;
        for (var dy = -1; dy <= 1 && !isEdge; dy++) {
          for (var dx = -1; dx <= 1; dx++) {
            var nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= sel.w || ny >= sel.h || !sel.mask[ny * sel.w + nx]) { isEdge = true; break; }
          }
        }
        if (isEdge) edge[y * sel.w + x] = 1;
      }
    }
    var t = Math.max(1, thickness);
    for (var y2 = 0; y2 < sel.h; y2++) {
      for (var x2 = 0; x2 < sel.w; x2++) {
        if (!edge[y2 * sel.w + x2]) continue;
        for (var oy = 0; oy < t; oy++) {
          for (var ox = 0; ox < t; ox++) {
            var gx = sel.x + x2 + ox, gy = sel.y + y2 + oy;
            if (!doc.inBounds(gx, gy)) continue;
            var idx = gy * layer.w + gx;
            var c = layer.cells[idx];
            AA.history.write(layer, idx, {
              ch: s.char === ' ' ? (c.ch === ' ' ? '#' : c.ch) : s.char,
              fg: colorMode === 'bg' ? c.fg : s.fg,
              bg: colorMode === 'fg' ? c.bg : s.bg
            });
          }
        }
      }
    }
    AA.tools.commitPaint();
    AA.bus.emit('doc:dirty');
    AA.ui.toast('Selection stroked');
  }

  function selectInput(options, value, onChange) {
    var sel = U.el('select', { class: 'input' });
    options.forEach(function (o) {
      var opt = U.el('option', { value: o[0], text: o[1] });
      if (o[0] === value) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () { onChange(sel.value); });
    return sel;
  }

  /* ---------- open / import ---------- */
  function openImportDialog() {
    var body = U.el('div', {}, [
      U.el('div', { class: 'i2a-drop', id: 'openDrop' }, [
        U.el('div', { style: { fontSize: '20px', marginBottom: '6px' }, text: '⤓' }),
        U.el('div', { text: 'Drop a file here or click to browse' }),
        U.el('div', { class: 'form-hint', text: 'Supported: .ascii-art.json project · .txt text · image (→ ASCII) · .gpl palette' })
      ]),
      U.el('input', { type: 'file', id: 'openFile', style: { display: 'none' }, accept: '.json,.txt,.png,.jpg,.jpeg,.webp,.gif,.bmp,.gpl,image/*' })
    ]);
    var m = AA.ui.openModal({
      title: 'Open / Import',
      body: body,
      buttons: [{ label: 'Cancel' }]
    });

    var drop = body.querySelector('#openDrop');
    var fileInput = body.querySelector('#openFile');
    drop.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      if (fileInput.files[0]) handleFile(fileInput.files[0]);
      m.close();
    });
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('drag'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('drag'); });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      drop.classList.remove('drag');
      if (e.dataTransfer.files[0]) { handleFile(e.dataTransfer.files[0]); m.close(); }
    });
  }

  function handleFile(file) {
    var name = file.name.toLowerCase();
    if (file.type && file.type.indexOf('image/') === 0) {
      AA.ui.imageToAsciiDialog(file);
      return;
    }
    if (name.endsWith('.gpl')) {
      U.readFile(file).then(function (text) {
        var colors = AA.io.importPalette(text);
        if (colors.length) {
          AA.setState('palette', colors);
          AA.ui.toast('Imported ' + colors.length + ' colors into palette');
          AA.panels.render();
        } else AA.ui.toast('No colors found', { error: true });
      });
      return;
    }
    if (name.endsWith('.json')) {
      U.readFile(file).then(function (text) {
        try {
          var doc = AA.io.importProject(text);
          AA.app.loadDoc(doc, true);
          AA.ui.toast('Opened ' + (doc.name || file.name));
        } catch (e) {
          AA.ui.toast('Could not open project: ' + e.message, { error: true });
        }
      });
      return;
    }
    /* assume text */
    U.readFile(file).then(function (text) {
      if (/\x1b\[/.test(text)) {
        var docA = AA.io.importANSI(text);
        if (docA) { AA.app.loadDoc(docA, true); AA.ui.toast('Imported ANSI art'); return; }
      }
      var docT = AA.io.importText(text, { name: file.name.replace(/\.[^.]+$/, '') });
      if (docT) {
        AA.app.loadDoc(docT, true);
        AA.ui.toast('Imported text ' + docT.w + '×' + docT.h);
      } else AA.ui.toast('File appears empty', { error: true });
    });
  }

  /* ---------- save project ---------- */
  function saveProject(saveAs) {
    var doc = AA.app.doc();
    if (!doc) return;
    function doSave(name) {
      doc.name = name;
      AA.ui.updateDocTitle();
      var json = AA.io.exportProject(doc);
      U.download(new Blob([json], { type: 'application/json' }), U.slugify(name) + '.ascii-art.json');
      AA.ui.toast('Saved ' + U.slugify(name) + '.ascii-art.json');
      AA.app.markClean();
    }
    if (saveAs) {
      AA.ui.prompt('Save project as', doc.name, { title: 'Save project' }).then(function (name) {
        if (name) doSave(name);
      });
    } else {
      doSave(doc.name || 'Untitled');
    }
  }

  AA.ui.exportDialog = exportDialog;
  AA.ui.quickExport = quickExport;
  AA.ui.copyAs = copyAs;
  AA.ui.clipboardAction = clipboardAction;
  AA.ui.clearCells = clearCells;
  AA.ui.fillDialog = fillDialog;
  AA.ui.strokeDialog = strokeDialog;
  AA.ui.openImportDialog = openImportDialog;
  AA.ui.handleFile = handleFile;
  AA.ui.saveProject = saveProject;
  AA.ui.copyText = copyText;
})(window.AA);
