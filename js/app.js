/* Ascii-arti — application bootstrap: input, shortcuts, commands, autosave */
(function (AA) {
  'use strict';
  var U = AA.util;

  var renderer = null;
  var doc = null;
  var history = null;
  var dirty = false;
  var cleanDoc = false;

  /* pointer state */
  var activePointers = new Map();
  var drawing = false;
  var spaceDown = false;
  var lastCell = null;
  var gesture = null;      /* pinch/pan gesture */
  var twoFingerTap = null;
  var pressure = 0.7;

  var ctx = null;

  /* ============ tools UI ============ */
  var TOOL_ORDER = [
    ['brush', 'Brush'], ['eraser', 'Eraser'], ['fill', 'Fill'], ['line', 'Line'],
    ['rect', 'Rect'], ['ellipse', 'Ellipse'], ['gradient', 'Gradient'], ['text', 'Text'],
    ['picker', 'Eyedropper'], ['stamp', 'Stamp'],
    'sep',
    ['select', 'Select'], ['lasso', 'Lasso'], ['wand', 'Magic wand'], ['move', 'Move'],
    'sep',
    ['pan', 'Pan'], ['zoom', 'Zoom']
  ];

  function buildToolRail() {
    var rail = document.getElementById('toolrail');
    U.clear(rail);
    TOOL_ORDER.forEach(function (t) {
      if (t === 'sep') { rail.appendChild(U.el('div', { class: 'tool-sep' })); return; }
      var tool = AA.tools.TOOLS[t[0]];
      var btn = U.el('button', {
        class: 'tool-btn' + (AA.state.tool === tool.id ? ' active' : ''),
        dataset: { tool: tool.id },
        'aria-label': tool.name,
        'data-tip': tool.name + '  ·  ' + tool.key,
        title: AA.state.settings.showTooltips ? null : tool.name
      }, [
        U.el('span', { class: 'ai', text: tool.icon }),
        U.el('span', { class: 'key', text: tool.key })
      ]);
      btn.addEventListener('click', function () { setTool(tool.id); });
      rail.appendChild(btn);
    });
  }

  function setTool(id) {
    if (!AA.tools.TOOLS[id]) return;
    /* cancel any in-flight stroke */
    if (drawing) { AA.tools.cancelStroke(); drawing = false; }
    AA.setState('tool', id);
    syncToolUI();
    buildOptionsBar();
    setStatus('Tool: ' + AA.tools.TOOLS[id].name + ' — ' + AA.tools.TOOLS[id].hint);
  }

  function syncToolUI() {
    var id = AA.state.tool;
    U.$$('.tool-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === id);
    });
    updateCursor();
  }

  function buildOptionsBar() {
    var bar = document.getElementById('optionsbar');
    U.clear(bar);
    var tool = AA.state.tool;
    var s = AA.state.settings;

    function group(label, children) {
      var g = U.el('div', { class: 'opt-group' });
      if (label) g.appendChild(U.el('span', { class: 'opt-label', text: label }));
      children.forEach(function (c) { g.appendChild(c); });
      bar.appendChild(g);
      return g;
    }
    function sep() { bar.appendChild(U.el('div', { class: 'opt-sep' })); }
    function range(min, max, val, fmt, onInput) {
      var lbl = U.el('span', { class: 'slider-val', style: { minWidth: '36px' }, text: fmt(val) });
      var r = U.el('input', { type: 'range', min: min, max: max, value: val, style: { width: '90px' } });
      r.addEventListener('input', function () {
        var v = parseFloat(r.value);
        lbl.textContent = fmt(v);
        onInput(v);
      });
      var wrap = U.el('div', { class: 'opt-group', style: { gap: '5px' } }, [r, lbl]);
      return wrap;
    }
    function chips(options, current, onPick) {
      var wrap = U.el('div', { class: 'chip-row' });
      options.forEach(function (o) {
        var chip = U.el('button', {
          class: 'chip' + (current === o[0] ? ' active' : ''), text: o[1], title: o[2] || ''
        });
        chip.addEventListener('click', function () { onPick(o[0]); buildOptionsBar(); });
        wrap.appendChild(chip);
      });
      return wrap;
    }
    function setOpt(key, val) {
      var opts = Object.assign({}, AA.state.toolOpts);
      opts[key] = val;
      AA.setState('toolOpts', opts);
    }

    /* universal: char + colors */
    var charBtn = U.el('button', {
      class: 'btn btn-sm', title: 'Current character',
      style: { fontFamily: 'var(--font-mono)', fontSize: '15px', minWidth: '34px' },
      text: AA.state.char
    });
    charBtn.addEventListener('click', function () { AA.panels.selectTab('chars'); openDock(); });
    var fgDot = U.el('span', { style: { width: '16px', height: '16px', borderRadius: '4px', background: AA.state.fg, border: '1px solid var(--line)', display: 'inline-block' } });
    var bgDot = U.el('span', { style: { width: '16px', height: '16px', borderRadius: '4px', background: AA.state.bg, border: '1px solid var(--line)', display: 'inline-block' } });
    var colorBtn = U.el('button', { class: 'btn btn-sm', title: 'Colors (open Color panel)', style: { gap: '4px' } }, [fgDot, bgDot]);
    colorBtn.addEventListener('click', function () { AA.panels.selectTab('color'); openDock(); });

    if (['brush', 'eraser', 'fill', 'line', 'rect', 'ellipse', 'gradient', 'text', 'stamp'].indexOf(tool) >= 0) {
      if (tool === 'brush' || tool === 'eraser') {
        group('Size', [
          range(1, 32, s.brushSize, function (v) { return Math.round(v) + 'px'; }, function (v) { AA.settings.set('brushSize', Math.round(v)); renderer.requestRender(); })
        ]);
        group('Opacity', [
          range(5, 100, s.brushOpacity, function (v) { return Math.round(v) + '%'; }, function (v) { AA.settings.set('brushOpacity', Math.round(v)); })
        ]);
        sep();
        group('Auto', [
          chipToggle('Opacity', s.autoOpacity, function () { AA.settings.set('autoOpacity', !s.autoOpacity); buildOptionsBar(); }),
          chipToggle('Size', s.autoSize, function () { AA.settings.set('autoSize', !s.autoSize); buildOptionsBar(); })
        ]);
        sep();
      }
      if (tool === 'fill') {
        group('Fill', [
          chips([['fg', 'FG'], ['bg', 'BG'], ['both', 'Both'], ['char', 'Char']], AA.state.toolOpts.fillMode,
            function (v) { setOpt('fillMode', v); })
        ]);
        sep();
      }
      if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
        group('Shape', [
          chips([['fill', 'Fill'], ['stroke', 'Stroke']], AA.state.toolOpts.shapeFill,
            function (v) { setOpt('shapeFill', v); })
        ]);
        group('Char', [
          chips([['keep', 'Keep'], ['replace', 'Replace']], AA.state.toolOpts.shapeCharMode || 'keep',
            function (v) { setOpt('shapeCharMode', v); })
        ]);
        sep();
      }
      if (tool === 'gradient') {
        group('Type', [
          chips([['linear', 'Linear'], ['radial', 'Radial'], ['angular', 'Angular']], AA.state.toolOpts.gradientType,
            function (v) { setOpt('gradientType', v); })
        ]);
        group('Chars', [
          chips([[false, 'Colour only'], [true, 'Shaded chars']],
            !!AA.state.toolOpts.gradientChars,
            function (v) { setOpt('gradientChars', v); })
        ]);
        sep();
      }
      if (tool === 'stamp') {
        group('Stamp', [
          chips(AA.charsets.STAMPS.slice(0, 6).map(function (st) { return [st.id, st.name]; }),
            AA.state.toolOpts.stampId || 'star',
            function (v) { setOpt('stampId', v); })
        ]);
        sep();
      }
      if (tool !== 'eraser') {
        group('Paint', [
          chips([['fg', 'FG'], ['bg', 'BG'], ['both', 'Both']], AA.state.colorMode,
            function (v) { AA.setState('colorMode', v); buildOptionsBar(); })
        ]);
        group('', [charBtn]);
        group('', [colorBtn]);
      } else {
        group('', [colorBtn]);
      }
    }

    if (tool === 'text') {
      group('Text', [
        U.el('span', { class: 'form-hint', text: 'Click the canvas and type · Enter places · Esc cancels' })
      ]);
      group('', [charBtn, colorBtn]);
    }

    if (tool === 'picker') {
      group('Eyedropper', [
        U.el('span', { class: 'form-hint', text: 'Click to sample foreground · Alt-click for background · also samples characters' })
      ]);
      group('', [colorBtn]);
    }

    if (tool === 'select' || tool === 'lasso' || tool === 'wand') {
      group('Mode', [
        chips([['new', 'New'], ['add', 'Add'], ['subtract', 'Subtract'], ['intersect', 'Intersect']],
          AA.state.toolOpts.selectMode, function (v) { setOpt('selectMode', v); })
      ]);
      if (tool === 'wand') {
        group('Match', [
          chips([['color', 'Color'], ['char', 'Char'], ['both', 'Both']], AA.state.toolOpts.wandMode || 'color',
            function (v) { setOpt('wandMode', v); })
        ]);
        group('Tolerance', [
          range(0, 160, AA.state.toolOpts.wandTolerance, function (v) { return String(Math.round(v)); },
            function (v) { setOpt('wandTolerance', Math.round(v)); })
        ]);
        group('Area', [
          chips([[true, 'Contiguous'], [false, 'Global']], AA.state.toolOpts.wandContiguous !== false,
            function (v) { setOpt('wandContiguous', v); })
        ]);
      }
      sep();
      group('Select', [
        btnSmall('All', function () { AA.app.cmdSelectAll(); }),
        btnSmall('None', function () { AA.app.cmdDeselect(); }),
        btnSmall('Invert', function () { AA.app.cmdInvertSelection(); }),
        btnSmall('Grow', function () { AA.app.cmdGrowSelection(1); }),
        btnSmall('Shrink', function () { AA.app.cmdShrinkSelection(1); })
      ]);
      group('', [colorBtn]);
    }

    if (tool === 'move') {
      group('Move', [
        U.el('span', { class: 'form-hint', text: 'Drag to move selection content — or the whole layer if nothing is selected' })
      ]);
    }

    if (tool === 'pan' || tool === 'zoom') {
      group(tool === 'zoom' ? 'Zoom' : 'Pan', [
        U.el('span', { class: 'form-hint', text: tool === 'zoom' ? 'Click to zoom in · Alt-click to zoom out · scroll wheel anywhere to zoom' : 'Drag to pan · also hold Space with any tool' })
      ]);
      group('', [
        btnSmall('Fit', function () { AA.app.fitView(); }),
        btnSmall('100%', function () { AA.app.zoomTo(1); })
      ]);
    }

    function chipToggle(label, on, onClick) {
      var chip = U.el('button', { class: 'chip' + (on ? ' active' : ''), text: label });
      chip.addEventListener('click', onClick);
      return chip;
    }
    function btnSmall(label, onClick) {
      var b = U.el('button', { class: 'btn btn-sm', text: label });
      b.addEventListener('click', onClick);
      return b;
    }
  }

  function openDock() {
    var dock = document.getElementById('dock');
    dock.classList.remove('collapsed');
  }

  function toggleDock() {
    var dock = document.getElementById('dock');
    dock.classList.toggle('collapsed');
    setTimeout(function () { renderer.resize(); }, 60);
  }

  /* ============ status bar ============ */
  function setStatus(msg) {
    var el = document.getElementById('statusMsg');
    if (el) el.textContent = msg;
  }

  function updateStatusCoords(cell) {
    var el = document.getElementById('statusCoords');
    if (!el) return;
    if (cell && doc && doc.inBounds(cell.x, cell.y)) {
      el.textContent = cell.x + ', ' + cell.y;
    } else el.textContent = '—';
  }

  function updateStatusZoom() {
    var el = document.getElementById('statusZoom');
    var slider = document.getElementById('zoomSlider');
    if (el) el.textContent = Math.round(renderer.zoom * 100) + '%';
    if (slider) {
      var v = Math.round(renderer.zoom * 100);
      if (v >= +slider.min && v <= +slider.max) slider.value = v;
    }
  }

  function updateStatusSel() {
    var el = document.getElementById('statusSel');
    if (!el) return;
    if (doc && doc.selection) {
      var b = doc.getSelectionBounds();
      el.textContent = b ? 'sel ' + b.w + '×' + b.h : 'sel —';
      el.style.color = 'var(--accent)';
    } else {
      el.textContent = '';
    }
  }

  function updateStatusSize() {
    var el = document.getElementById('statusSize');
    if (el && doc) el.textContent = doc.w + '×' + doc.h;
  }

  function updateDocTitle() {
    var el = document.getElementById('docTitle');
    if (el && doc) {
      el.innerHTML = '';
      el.appendChild(document.createTextNode(doc.name));
      if (dirty) el.appendChild(U.el('span', { class: 'dirty', text: ' ●' }));
    }
  }

  function markDirty() {
    dirty = true;
    updateDocTitle();
    scheduleAutosave();
  }

  function markClean() {
    dirty = false;
    updateDocTitle();
  }

  /* ============ cursor ============ */
  function updateCursor() {
    var wrap = document.getElementById('canvasWrap');
    if (!wrap) return;
    var t = AA.state.tool;
    var cur = 'crosshair';
    if (t === 'pan' || spaceDown) cur = 'grab';
    else if (t === 'zoom') cur = 'zoom-in';
    else if (t === 'text') cur = 'text';
    else if (t === 'picker') cur = 'copy';
    else if (t === 'move') cur = 'move';
    wrap.style.cursor = cur;
  }

  /* ============ pointer input ============ */
  function initInput() {
    var wrap = document.getElementById('canvasWrap');
    var gridCanvas = document.getElementById('grid');

    function cellFromEvent(e) {
      var rect = gridCanvas.getBoundingClientRect();
      return renderer.screenToDoc(e.clientX - rect.left, e.clientY - rect.top);
    }

    wrap.addEventListener('pointerdown', function (e) {
      if (AA.texttool.isOpen()) AA.texttool.commit();
      wrap.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });

      /* two-finger gestures on touch */
      if (e.pointerType === 'touch' && activePointers.size === 2) {
        if (drawing) { AA.tools.cancelStroke(); drawing = false; }
        startGesture();
        return;
      }
      if (e.pointerType === 'touch' && activePointers.size > 2) {
        if (gesture) { /* 3rd finger → redo on tap release handled in pointerup */ }
        return;
      }
      if (activePointers.size > 1) return;

      if (gesture) return;

      e.preventDefault();

      /* middle mouse or space = pan */
      if (spaceDown || e.button === 1) {
        gesture = {
          kind: 'pan',
          sx: e.clientX, sy: e.clientY,
          px: renderer.panX, py: renderer.panY
        };
        updateCursor();
        return;
      }
      if (e.button === 2) return;

      pressure = readPressure(e);
      var cell = cellFromEvent(e);
      lastCell = cell;
      drawing = true;

      var handler = AA.tools.handlers[AA.state.tool];
      if (handler && handler.onDown) {
        handler.onDown(cell, makeCtx(e, cell));
      }
      updateStatusCoords(cell);
      hideHint();
    });

    wrap.addEventListener('pointermove', function (e) {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      }

      /* gesture handling (2 touch pointers) */
      if (gesture && gesture.kind === 'pinch' && activePointers.size >= 2) {
        updatePinch();
        return;
      }
      if (gesture && gesture.kind === 'pan') {
        renderer.panX = gesture.px + (e.clientX - gesture.sx);
        renderer.panY = gesture.py + (e.clientY - gesture.sy);
        renderer.requestRender();
        if (renderer.onViewportChange) renderer.onViewportChange();
        return;
      }

      var cell = cellFromEvent(e);
      updateStatusCoords(cell);

      /* hover brush cursor */
      if (!drawing) {
        renderer.hoverCell = cell;
        if (['brush', 'eraser'].indexOf(AA.state.tool) >= 0) {
          var b = AA.brushes.currentBrush();
          renderer.brushCursor = { x: cell.x, y: cell.y, size: b.size, visible: doc && doc.inBounds(cell.x, cell.y) };
          renderer.showBrushCursor = true;
        } else {
          renderer.showBrushCursor = doc && doc.inBounds(cell.x, cell.y);
          renderer.brushCursor.visible = false;
        }
        renderer.renderOverlay();
        return;
      }

      if (!drawing) return;
      pressure = readPressure(e);
      var handler = AA.tools.handlers[AA.state.tool];
      if (handler && handler.onMove) {
        handler.onMove(cell, makeCtx(e, cell));
      }
      lastCell = cell;
    });

    function endPointer(e) {
      var wasCount = activePointers.size;
      activePointers.delete(e.pointerId);

      /* gesture end */
      if (gesture) {
        if (gesture.kind === 'pinch') {
          if (activePointers.size < 2) {
            /* detect two-finger tap → undo */
            var dur = Date.now() - gesture.started;
            var moved = gesture.moved;
            gesture = null;
            if (dur < 300 && !moved && wasCount === 2) {
              doUndo();
              AA.ui.toast('Undo (two-finger tap)');
            }
          }
        } else if (gesture.kind === 'pan') {
          if (activePointers.size === 0) gesture = null;
        }
        return;
      }

      if (spaceDown) { updateCursor(); }

      if (!drawing) return;
      if (activePointers.size > 0) return;

      drawing = false;
      var cell = cellFromEvent(e);
      var handler = AA.tools.handlers[AA.state.tool];
      if (handler && handler.onUp) {
        handler.onUp(cell, makeCtx(e, cell));
      }
      renderer.previewDraw = null;
      renderer.toolOverlay = null;
      renderer.renderOverlay();
      markDirty();
    }

    wrap.addEventListener('pointerup', endPointer);
    wrap.addEventListener('pointercancel', function (e) {
      activePointers.delete(e.pointerId);
      if (gesture && activePointers.size < 2) gesture = null;
      if (drawing) {
        drawing = false;
        var handler = AA.tools.handlers[AA.state.tool];
        if (handler && handler.onCancel) handler.onCancel();
        renderer.previewDraw = null;
        renderer.toolOverlay = null;
        renderer.renderOverlay();
      }
    });

    /* three-finger tap → redo */
    var threeTimer = null;
    wrap.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      if (activePointers.size === 3) {
        clearTimeout(threeTimer);
        threeTimer = setTimeout(function () {}, 50);
        /* mark for redo on release */
        gesture = gesture || null;
        wrap._threeFinger = true;
      }
    }, true);
    wrap.addEventListener('pointerup', function (e) {
      if (wrap._threeFinger && activePointers.size === 0) {
        wrap._threeFinger = false;
        clearTimeout(threeTimer);
        if (gesture && gesture.moved === false) {
          gesture = null;
          doRedo();
          AA.ui.toast('Redo (three-finger tap)');
        } else if (!drawing) {
          doRedo();
          AA.ui.toast('Redo');
        }
      }
    }, true);

    function makeCtx(e, cell) {
      return {
        doc: doc,
        renderer: renderer,
        ev: e,
        cell: cell,
        pressure: e.pointerType === 'mouse' ? undefined : pressure,
        shiftKey: e.shiftKey,
        altKey: e.altKey,
        startCell: lastCell
      };
    }

    /* wheel: zoom with ctrl/meta or plain wheel zoom; shift = pan */
    wrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      var rect = gridCanvas.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey || !e.shiftKey) {
        /* pinch-zoom on trackpads sends ctrl+wheel */
        var factor = Math.pow(1.0018, -e.deltaY);
        renderer.zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
      } else {
        renderer.panX -= e.deltaX || e.deltaY;
        renderer.panY -= e.deltaY;
        renderer.requestRender();
        if (renderer.onViewportChange) renderer.onViewportChange();
      }
      hideHint();
    }, { passive: false });

    /* context menu: prevent, unless right-click pan */
    wrap.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* pinch gesture setup */
    function startGesture() {
      var pts = Array.from(activePointers.values());
      if (pts.length < 2) return;
      gesture = {
        kind: 'pinch',
        d0: U.dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y),
        cx: (pts[0].x + pts[1].x) / 2,
        cy: (pts[0].y + pts[1].y) / 2,
        zoom0: renderer.zoom,
        panX0: renderer.panX,
        panY0: renderer.panY,
        started: Date.now(),
        moved: false
      };
      if (!gesture.d0) gesture.d0 = 1;
    }

    function updatePinch() {
      var pts = Array.from(activePointers.values());
      if (pts.length < 2 || !gesture) return;
      var d = U.dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
      var cx = (pts[0].x + pts[1].x) / 2;
      var cy = (pts[0].y + pts[1].y) / 2;
      if (Math.abs(d - gesture.d0) > 8 || Math.abs(cx - gesture.cx) > 8 || Math.abs(cy - gesture.cy) > 8) {
        gesture.moved = true;
      }
      var rect = gridCanvas.getBoundingClientRect();
      /* zoom around midpoint */
      var newZoom = U.clamp(gesture.zoom0 * (d / gesture.d0), 0.05, 16);
      var localX = gesture.cx - rect.left, localY = gesture.cy - rect.top;
      /* doc point under original midpoint */
      var docX = (localX - gesture.panX0) / gesture.zoom0;
      var docY = (localY - gesture.panY0) / gesture.zoom0;
      renderer.zoom = newZoom;
      renderer.panX = localX - docX * newZoom;
      renderer.panY = localY - docY * newZoom;
      /* translate by midpoint movement since last frame (not cumulative from origin) */
      var lastCx = gesture.lastCx === undefined ? gesture.cx : gesture.lastCx;
      var lastCy = gesture.lastCy === undefined ? gesture.cy : gesture.lastCy;
      renderer.panX += cx - lastCx;
      renderer.panY += cy - lastCy;
      gesture.lastCx = cx;
      gesture.lastCy = cy;
      renderer.requestRender();
      if (renderer.onViewportChange) renderer.onViewportChange();
      updateStatusZoom();
    }
  }

  function readPressure(e) {
    if (e.pointerType === 'pen' && e.pressure > 0 && e.pressure < 1) return e.pressure;
    if (e.pointerType === 'pen' && e.pressure > 0) return e.pressure;
    /* touch force (iOS) */
    if (e.pointerType === 'touch' && e.force > 0) return Math.min(1, e.force);
    return undefined; /* let tools default */
  }

  function hideHint() {
    var hint = document.getElementById('canvasHint');
    if (hint) hint.classList.add('hidden');
  }

  /* ============ gestures on touch: track for two/three finger ============ */
  function initTouchTapTracking() {
    /* handled in pointer handlers via activePointers */
  }

  /* ============ keyboard ============ */
  var TOOL_KEYS = {
    b: 'brush', e: 'eraser', g: 'fill', l: 'line', r: 'rect', o: 'ellipse',
    d: 'gradient', t: 'text', i: 'picker', s: 'stamp', m: 'select', q: 'lasso',
    w: 'wand', v: 'move', h: 'pan', z: 'zoom'
  };

  function initKeyboard() {
    document.addEventListener('keydown', function (e) {
      if (U.isTypingTarget(e.target)) return;
      if (AA.texttool.isOpen()) return;

      var mod = e.ctrlKey || e.metaKey;

      /* shortcuts dialog */
      if (e.key === '?' && !mod) { e.preventDefault(); AA.ui.shortcutsDialog(); return; }

      if (mod) {
        var k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
        if (k === 'z' && e.shiftKey) { e.preventDefault(); doRedo(); return; }
        if (k === 'y') { e.preventDefault(); doRedo(); return; }
        if (k === 'a') { e.preventDefault(); cmdSelectAll(); return; }
        if (k === 'd') { e.preventDefault(); cmdDeselect(); return; }
        if (k === 'c' && !e.shiftKey) { AA.ui.clipboardAction('copy'); return; }
        if (k === 'x') { AA.ui.clipboardAction('cut'); return; }
        if (k === 'v') { AA.ui.clipboardAction('paste'); return; }
        if (k === 's') { e.preventDefault(); AA.ui.saveProject(); return; }
        if (k === 'o') { e.preventDefault(); AA.ui.openImportDialog(); return; }
        if (k === 'e') { e.preventDefault(); AA.ui.exportDialog(); return; }
        if (k === 'n' && e.shiftKey) { e.preventDefault(); AA.ui.newDocumentDialog(); return; }
        if (k === ',') { e.preventDefault(); AA.ui.settingsDialog(); return; }
        if (k === '0') { e.preventDefault(); AA.app.fitView(); return; }
        if (k === '1') { e.preventDefault(); AA.app.zoomTo(1); return; }
        if (k === '=' || k === '+') { e.preventDefault(); AA.app.zoomBy(1.25); return; }
        if (k === '-') { e.preventDefault(); AA.app.zoomBy(1 / 1.25); return; }
        if (k === 't' && e.shiftKey) { e.preventDefault(); AA.app.toggleTheme(); return; }
        if (k === 'i' && e.shiftKey) { e.preventDefault(); cmdInvertSelection(); return; }
        return;
      }

      if (e.key === ' ') {
        if (!spaceDown) { spaceDown = true; updateCursor(); }
        e.preventDefault();
        return;
      }

      if (e.key === 'Tab') { e.preventDefault(); toggleDock(); return; }
      if (e.key === 'Escape') {
        if (drawing) { AA.tools.cancelStroke(); drawing = false; renderer.renderOverlay(); }
        else if (doc && doc.selection) { cmdDeselect(); }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); AA.ui.clearCells(); return; }
      if (e.key === "'") { AA.settings.set('showGrid', !AA.state.settings.showGrid); renderer.requestRender(); return; }

      if (e.key === '[') { AA.settings.set('brushSize', Math.max(1, AA.state.settings.brushSize - 1)); buildOptionsBar(); return; }
      if (e.key === ']') { AA.settings.set('brushSize', Math.min(32, AA.state.settings.brushSize + 1)); buildOptionsBar(); return; }

      if (e.key === 'x' || e.key === 'X') {
        var t = AA.state.fg;
        AA.setState('fg', AA.state.bg);
        AA.setState('bg', t);
        buildOptionsBar();
        AA.ui.toast('Swapped colours');
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        nudgeSelection(e);
        return;
      }

      /* single-key tools */
      var lower = e.key.toLowerCase();
      if (TOOL_KEYS[lower] && !mod) {
        setTool(TOOL_KEYS[lower]);
        return;
      }
      if (e.key === '?') { AA.ui.shortcutsDialog(); return; }
    });

    document.addEventListener('keyup', function (e) {
      if (e.key === ' ') { spaceDown = false; updateCursor(); }
    });

    window.addEventListener('blur', function () {
      spaceDown = false;
      activePointers.clear();
      gesture = null;
      if (drawing) {
        drawing = false;
        var h = AA.tools.handlers[AA.state.tool];
        if (h && h.onCancel) h.onCancel();
        renderer.renderOverlay();
      }
    });
  }

  function nudgeSelection(e) {
    if (!doc || !doc.selection) return;
    e.preventDefault();
    var dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    var dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    doc.selection.x = U.clamp(doc.selection.x + dx, -doc.selection.w + 1, doc.w - 1);
    doc.selection.y = U.clamp(doc.selection.y + dy, -doc.selection.h + 1, doc.h - 1);
    renderer.renderOverlay();
    updateStatusSel();
  }

  /* ============ commands ============ */
  function doUndo() {
    if (history.undo(doc)) {
      AA.bus.emit('history:changed');
      AA.bus.emit('doc:dirty');
      markDirty();
      setStatus('Undo: ' + (history.redoLabel() || ''));
      haptic();
    } else setStatus('Nothing to undo');
  }

  function doRedo() {
    if (history.redo(doc)) {
      AA.bus.emit('history:changed');
      AA.bus.emit('doc:dirty');
      markDirty();
      setStatus('Redo');
      haptic();
    } else setStatus('Nothing to redo');
  }

  function haptic() {
    if (AA.state.settings.haptic && navigator.vibrate) {
      try { navigator.vibrate(8); } catch (e) { /* ignore */ }
    }
  }

  function structural(label, fn) {
    history.beginStructural(label, doc);
    fn();
    history.finishStructural(doc);
    history.commit();
    AA.bus.emit('history:changed');
    AA.bus.emit('doc:dirty');
    AA.bus.emit('layers:changed');
    markDirty();
  }

  function cmdSelectAll() {
    doc.selectAll();
    renderer.renderOverlay();
    updateStatusSel();
    setStatus('Selected all');
  }

  function cmdDeselect() {
    doc.clearSelection();
    renderer.renderOverlay();
    updateStatusSel();
    setStatus('Deselected');
  }

  function cmdInvertSelection() {
    doc.invertSelection();
    renderer.renderOverlay();
    updateStatusSel();
  }

  function cmdGrowSelection(n) { morphSelection(n); }
  function cmdShrinkSelection(n) { morphSelection(-n); }

  function morphSelection(dir) {
    var sel = doc.selection;
    if (!sel) { cmdSelectAll(); return; }
    var w = sel.w, h = sel.h;
    var mask = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (dir > 0) {
          outer: for (var dy = -dir; dy <= dir; dy++) {
            for (var dx = -dir; dx <= dir; dx++) {
              var nx = x + dx, ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < w && ny < h && sel.mask[ny * w + nx]) {
                mask[y * w + x] = 1;
                break outer;
              }
            }
          }
        } else {
          var keep = 1;
          var r = -dir;
          for (var dy2 = -r; dy2 <= r && keep; dy2++) {
            for (var dx2 = -r; dx2 <= r; dx2++) {
              var nx2 = x + dx2, ny2 = y + dy2;
              if (nx2 < 0 || ny2 < 0 || nx2 >= w || ny2 >= h || !sel.mask[ny2 * w + nx2]) { keep = 0; break; }
            }
          }
          mask[y * w + x] = keep;
        }
      }
    }
    sel.mask = mask;
    renderer.renderOverlay();
    updateStatusSel();
  }

  function layerTransform(fn, label) {
    var layer = doc.activeLayer();
    if (layer.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }
    structural(label, function () { fn(layer); });
    AA.panels.render();
  }

  function cmdFlip(dir) {
    layerTransform(function (l) {
      var out = new Array(l.cells.length);
      for (var y = 0; y < l.h; y++) {
        for (var x = 0; x < l.w; x++) {
          var sx = dir === 'h' ? (l.w - 1 - x) : x;
          var sy = dir === 'v' ? (l.h - 1 - y) : y;
          out[y * l.w + x] = l.cells[sy * l.w + sx];
        }
      }
      l.cells = out;
    }, dir === 'h' ? 'Flip horizontal' : 'Flip vertical');
  }

  function cmdRotate(deg) {
    /* rotate the whole document (all layers + canvas dimensions) */
    structural('Rotate ' + deg + '°', function () {
      var swap = Math.abs(deg) === 90;
      var nw = swap ? doc.h : doc.w;
      var nh = swap ? doc.w : doc.h;
      doc.layers.forEach(function (l) {
        var out = new Array(nw * nh);
        for (var y = 0; y < nh; y++) {
          for (var x = 0; x < nw; x++) {
            var sx, sy;
            if (deg === 90) { sx = y; sy = l.h - 1 - x; }
            else if (deg === -90) { sx = l.w - 1 - y; sy = x; }
            else { sx = l.w - 1 - x; sy = l.h - 1 - y; }
            out[y * nw + x] = (sx >= 0 && sy >= 0 && sx < l.w && sy < l.h) ? l.cells[sy * l.w + sx] : AA.grid.emptyCell();
          }
        }
        l.cells = out;
        l.w = nw; l.h = nh;
      });
      doc.w = nw; doc.h = nh;
      doc.selection = null;
    });
    renderer.resize();
    renderer.fitToView();
    updateStatusSize();
    updateStatusSel();
  }

  function cmdAdjust(kind) {
    var layer = doc.activeLayer();
    if (layer.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }
    var sel = doc.selection;
    history.begin(kind === 'invert' ? 'Invert colours' : kind === 'gray' ? 'Grayscale' : kind === 'contrast' ? 'Boost contrast' : kind === 'threshold' ? 'Threshold' : 'Clean', null);
    var count = 0;

    function inSel(x, y) { return !sel || doc.selectionAt(x, y); }

    for (var y = 0; y < doc.h; y++) {
      for (var x = 0; x < doc.w; x++) {
        if (!inSel(x, y)) continue;
        var idx = y * doc.w + x;
        var c = layer.cells[idx];
        if (c.ch === ' ' && !c.fg && !c.bg && kind === 'clean') continue;
        var changed = false;

        if (kind === 'invert') {
          if (c.fg) {
            var f = U.parseColor(c.fg);
            c = { ch: c.ch, fg: U.rgbToHex(255 - f.r, 255 - f.g, 255 - f.b), bg: c.bg };
            changed = true;
          }
          if (c.bg) {
            var b = U.parseColor(c.bg);
            c = { ch: c.ch, fg: c.fg, bg: U.rgbToHex(255 - b.r, 255 - b.g, 255 - b.b) };
            changed = true;
          }
        } else if (kind === 'gray') {
          if (c.fg) {
            var g = U.parseColor(c.fg);
            var lum = Math.round(0.2126 * g.r + 0.7152 * g.g + 0.0722 * g.b);
            c = { ch: c.ch, fg: U.rgbToHex(lum, lum, lum), bg: c.bg };
            changed = true;
          }
        } else if (kind === 'contrast') {
          if (c.fg) {
            var cc = U.parseColor(c.fg);
            var adj = function (v) { return U.clamp(Math.round((v / 255 - 0.5) * 1.5 + 0.5) * 255, 0, 255); };
            c = { ch: c.ch, fg: U.rgbToHex(adj(cc.r), adj(cc.g), adj(cc.b)), bg: c.bg };
            changed = true;
          }
        } else if (kind === 'threshold') {
          if (c.fg) {
            var tc = U.parseColor(c.fg);
            var lum2 = 0.2126 * tc.r + 0.7152 * tc.g + 0.0722 * tc.b;
            var on = lum2 > 128;
            c = { ch: on ? (c.ch === ' ' ? '#' : c.ch) : ' ', fg: on ? c.fg : null, bg: c.bg };
            changed = true;
          }
        } else if (kind === 'clean') {
          if (c.ch === ' ' && !c.bg && !c.fg) continue;
          if (c.ch === ' ' && !c.bg) { c = { ch: ' ', fg: null, bg: null }; changed = true; }
          else if (c.ch === ' ' && c.bg) continue;
          else continue;
        }

        if (changed) {
          AA.history.write(layer, idx, c);
          count++;
        }
      }
    }
    if (history.commit()) AA.bus.emit('history:changed');
    AA.bus.emit('doc:dirty');
    markDirty();
    setStatus('Adjusted ' + count + ' cells');
  }

  function cmdShuffleChars(mode) {
    var layer = doc.activeLayer();
    if (layer.locked) { AA.ui.toast('Layer is locked', { error: true }); return; }
    var sel = doc.selection;
    var charset = AA.charsets.getCharset(AA.state.charsetId);
    var ramp = AA.charsets.getRamp(AA.state.rampId);
    history.begin(mode === 'random' ? 'Randomize chars' : mode === 'ramp' ? 'Density remap' : mode === 'upper' ? 'Uppercase' : 'Lowercase');
    var n = 0;
    for (var y = 0; y < doc.h; y++) {
      for (var x = 0; x < doc.w; x++) {
        if (sel && !doc.selectionAt(x, y)) continue;
        var idx = y * doc.w + x;
        var c = layer.cells[idx];
        if (c.ch === ' ' || !c.ch) continue;
        var newCh = c.ch;
        if (mode === 'random') {
          var arr = Array.from(charset.chars).filter(function (ch) { return ch !== ' '; });
          if (arr.length) newCh = arr[Math.floor(Math.random() * arr.length)];
        } else if (mode === 'ramp') {
          var lum = 0.5;
          if (c.fg) {
            var col = U.parseColor(c.fg);
            lum = (0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b) / 255;
          }
          newCh = AA.charsets.rampChar(ramp.chars, lum);
          if (newCh === ' ') newCh = c.ch;
        } else if (mode === 'upper') {
          newCh = c.ch.toUpperCase();
        } else if (mode === 'lower') {
          newCh = c.ch.toLowerCase();
        }
        if (newCh !== c.ch) {
          AA.history.write(layer, idx, { ch: newCh, fg: c.fg, bg: c.bg });
          n++;
        }
      }
    }
    if (history.commit()) AA.bus.emit('history:changed');
    AA.bus.emit('doc:dirty');
    markDirty();
    setStatus('Changed ' + n + ' characters');
  }

  function cmdResize(w, h) {
    structural('Resize canvas ' + w + '×' + h, function () {
      doc.resize(w, h, 0, 0);
    });
    renderer.resize();
    renderer.fitToView();
    updateStatusSize();
    updateStatusSel();
    AA.ui.toast('Canvas resized to ' + w + '×' + h);
  }

  function cmdFitLayer() {
    var layer = doc.activeLayer();
    if (layer.w === doc.w && layer.h === doc.h) { AA.ui.toast('Layer already matches canvas'); return; }
    layerTransform(function (l) {
      var cells = AA.grid.makeGrid(doc.w, doc.h);
      for (var y = 0; y < Math.min(l.h, doc.h); y++) {
        for (var x = 0; x < Math.min(l.w, doc.w); x++) {
          cells[y * doc.w + x] = l.cells[y * l.w + x];
        }
      }
      l.cells = cells;
      l.w = doc.w; l.h = doc.h;
    }, 'Fit layer to canvas');
  }

  function layerAction(kind) {
    if (!doc) return;
    if (kind === 'duplicate') structural('Duplicate layer', function () { doc.duplicateLayer(doc.active); });
    else if (kind === 'merge') structural('Merge down', function () { if (!doc.mergeDown(doc.active)) AA.ui.toast('Nothing to merge'); });
    else if (kind === 'flatten') structural('Flatten', function () { doc.flatten(); });
    else if (kind === 'clear') AA.ui.clearCells();
    else if (kind === 'visibility') structural('Toggle visibility', function () { doc.activeLayer().visible = !doc.activeLayer().visible; });
    else if (kind === 'lock') { doc.activeLayer().locked = !doc.activeLayer().locked; AA.panels.render(); }
    else if (kind === 'delete') {
      if (doc.layers.length <= 1) { AA.ui.toast('Cannot delete the last layer'); return; }
      AA.ui.confirm('Delete the active layer?', { danger: true, okLabel: 'Delete' }).then(function (ok) {
        if (ok) structural('Delete layer', function () { doc.removeLayer(doc.active); });
      });
    }
    AA.panels.render();
  }

  /* ============ autosave ============ */
  var autosaveTimer = null;
  function scheduleAutosave() {
    if (!AA.state.settings.autosave) return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosaveNow, AA.state.settings.autosaveMs);
  }

  function autosaveNow() {
    if (!doc) return;
    try {
      var data = doc.serialize();
      data._dirty = dirty;
      var ok = U.storage.set('aa.autosave', data);
      if (!ok) {
        var size = JSON.stringify(data).length;
        setStatus('Autosave skipped (too large: ' + U.formatBytes(size * 2) + ')');
      } else {
        setStatus('Autosaved ' + new Date().toLocaleTimeString());
      }
    } catch (e) {
      console.warn('autosave failed', e);
    }
  }

  function tryRestore() {
    var data = U.storage.get('aa.autosave', null);
    if (!data || data.app !== 'ascii-arti') return false;
    try {
      var restored = AA.grid.Doc.deserialize(data);
      doc = restored;
      dirty = !!data._dirty;
      return true;
    } catch (e) {
      console.warn('restore failed', e);
      return false;
    }
  }

  /* ============ drag & drop ============ */
  function initDragDrop() {
    var wrap = document.getElementById('canvasWrap');
    var depth = 0;
    wrap.addEventListener('dragenter', function (e) {
      e.preventDefault();
      depth++;
      wrap.classList.add('dragging');
    });
    wrap.addEventListener('dragover', function (e) { e.preventDefault(); });
    wrap.addEventListener('dragleave', function () {
      depth--;
      if (depth <= 0) { depth = 0; wrap.classList.remove('dragging'); }
    });
    wrap.addEventListener('drop', function (e) {
      e.preventDefault();
      depth = 0;
      wrap.classList.remove('dragging');
      var files = e.dataTransfer.files;
      if (!files || !files.length) return;
      var f = files[0];
      if (f.type && f.type.indexOf('image/') === 0) {
        /* modifier: plain drop = convert, alt = reference */
        if (e.altKey) AA.ui.addReferenceImage(f);
        else AA.ui.imageToAsciiDialog(f);
      } else {
        AA.ui.handleFile(f);
      }
    });

    window.addEventListener('paste', function (e) {
      if (U.isTypingTarget(e.target) || AA.texttool.isOpen()) return;
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image/') === 0) {
          var f = items[i].getAsFile();
          if (f) {
            e.preventDefault();
            AA.ui.imageToAsciiDialog(f);
            AA.ui.toast('Pasted image → ASCII converter');
          }
          return;
        }
      }
      /* text paste → place into clipboard buffer */
      var text = e.clipboardData.getData('text/plain');
      if (text && text.trim() && !U.isTypingTarget(e.target)) {
        /* let internal clipboard handle Ctrl+V; browser paste event also fires — ignore here */
      }
    });
  }

  /* ============ mobile bar ============ */
  function buildMobileBar() {
    var bar = document.getElementById('mobilebar');
    U.clear(bar);
    var items = [
      { icon: '↺', label: 'Undo', action: function () { doUndo(); } },
      { icon: '↻', label: 'Redo', action: function () { doRedo(); } },
      { icon: '⇄', label: 'Colors', action: function () { AA.panels.selectTab('color'); openDock(); } },
      { icon: '≡', label: 'Layers', action: function () { AA.panels.selectTab('layers'); openDock(); } },
      { icon: '◧', label: 'Panel', action: function () { toggleDock(); } },
      { icon: '⤓', label: 'Export', action: function () { AA.ui.exportDialog(); } }
    ];
    items.forEach(function (it) {
      var btn = U.el('button', { class: 'mobile-btn' }, [
        U.el('span', { class: 'ai', text: it.icon }),
        U.el('span', { text: it.label })
      ]);
      btn.addEventListener('click', it.action);
      bar.appendChild(btn);
    });
  }

  /* ============ doc lifecycle ============ */
  function loadDoc(newDoc, resetHistory) {
    doc = newDoc;
    if (resetHistory) {
      history.clear();
      AA.bus.emit('history:changed');
    }
    renderer.setDoc(doc);
    ctx = { doc: doc, renderer: renderer };
    AA.tools.ctxRendererRef(renderer);
    if (AA.tools_setDocRef) AA.tools_setDocRef(doc);
    updateStatusSize();
    updateStatusSel();
    updateDocTitle();
    AA.bus.emit('doc:replaced', doc);
    AA.bus.emit('layers:changed');
    AA.panels.render();
    renderer.fitToView();
  }

  function onCellMetricsChange() {
    renderer.requestRender();
    renderer.fitToView();
    buildOptionsBar();
  }

  /* ============ theme / misc ============ */
  function toggleTheme() {
    var next = AA.state.settings.theme === 'dark' ? 'light' : 'dark';
    AA.settings.set('theme', next);
    AA.panels.applyTheme();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(function () { /* denied */ });
  }

  function applySettings() {
    renderer.showBrushCursor = true;
    AA.history.limit = AA.state.settings.historyLimit;
    renderer.requestRender();
  }

  function applyTooltips() {
    var on = AA.state.settings.showTooltips;
    document.body.classList.toggle('no-tooltips', !on);
  }

  function zoomBy(f) { renderer.zoomAt(f); updateStatusZoom(); }
  function zoomTo(z) {
    renderer.zoom = U.clamp(z, 0.05, 16);
    renderer.centerView();
    updateStatusZoom();
  }
  function fitView() { renderer.fitToView(); updateStatusZoom(); }

  /* ============ boot ============ */
  function boot() {
    history = new AA.History(AA.state.settings.historyLimit);
    AA.history = history;

    renderer = new AA.Renderer(document.getElementById('grid'), document.getElementById('overlay'));
    AA.app.renderer = renderer;
    renderer.onViewportChange = function () { updateStatusZoom(); };

    AA.panels.init();
    AA.menus.init();
    AA.texttool.init();
    AA.panels.applyTheme();

    buildToolRail();
    buildOptionsBar();
    buildMobileBar();
    initInput();
    initKeyboard();
    initDragDrop();
    initTouchTapTracking();

    /* header buttons */
    document.getElementById('btn-undo').addEventListener('click', doUndo);
    document.getElementById('btn-redo').addEventListener('click', doRedo);
    document.getElementById('btn-theme').addEventListener('click', toggleTheme);
    document.getElementById('btn-help').addEventListener('click', function () { AA.ui.shortcutsDialog(); });
    document.getElementById('brand').addEventListener('click', function () { AA.ui.aboutDialog(); });

    /* zoom slider */
    var zoomSlider = document.getElementById('zoomSlider');
    zoomSlider.addEventListener('input', function () {
      var z = parseInt(zoomSlider.value, 10) / 100;
      renderer.zoom = U.clamp(z, 0.05, 16);
      renderer.centerView();
      updateStatusZoom();
    });

    /* resize observer */
    var ro = new ResizeObserver(function () { renderer.resize(); });
    ro.observe(document.getElementById('canvasWrap'));
    window.addEventListener('resize', U.throttle(function () { renderer.resize(); }, 150));

    /* dirty tracking from doc changes */
    AA.bus.on('doc:dirty', function () {
      markDirty();
      renderer.requestRender();
      updateStatusSel();
    });
    AA.bus.on('doc:replaced', function () {
      ctx = { doc: doc, renderer: renderer };
      if (AA.tools_setDocRef) AA.tools_setDocRef(doc);
    });
    AA.bus.on('history:changed', function () {
      AA.panels.refreshUndoButtons();
    });

    /* beforeunload guard */
    window.addEventListener('beforeunload', function (e) {
      if (dirty && AA.state.settings.confirmDestructive) {
        autosaveNow();
        /* no blocking dialog — autosave covers it */
      }
    });

    /* initial doc */
    var restored = tryRestore();
    if (!restored) {
      doc = new AA.grid.Doc(120, 40, AA.state.settings.name || 'Untitled');
    }
    loadDoc(doc, true);
    applySettings();
    applyTooltips();
    updateStatusZoom();
    AA.panels.refreshUndoButtons();

    if (restored && dirty) {
      AA.ui.toast('Restored your last session', {
        action: {
          label: 'New',
          onClick: function () {
            AA.ui.confirmIfDirty('Discard restored work and start fresh?').then(function (ok) {
              if (ok) { U.storage.remove('aa.autosave'); AA.ui.newDocumentDialog(); }
            });
          }
        }
      });
    }

    /* first-run hint */
    if (!U.storage.get('aa.hinted', false)) {
      U.storage.set('aa.hinted', true);
      setTimeout(function () {
        AA.ui.toast('Tip: press ? for shortcuts · drop an image to convert it');
      }, 900);
    }

    setStatus('Ready — ' + doc.w + '×' + doc.h + ' · ' + doc.layers.length + ' layer(s)');

    /* expose for debugging / tests */
    window.__AA_READY__ = true;
  }

  /* confirm helper used by dialogs */
  AA.ui.confirmIfDirty = function (message) {
    if (!dirty || !AA.state.settings.confirmDestructive) return Promise.resolve(true);
    return AA.ui.confirm(message, { danger: true, okLabel: 'Continue' });
  };

  AA.app = {
    boot: boot,
    get doc() { return function () { return doc; }; },
    get renderer() { return renderer; },
    set renderer(v) { renderer = v; },
    get history() { return history; },
    loadDoc: loadDoc,
    setTool: setTool,
    syncToolUI: syncToolUI,
    buildOptionsBar: buildOptionsBar,
    toggleDock: toggleDock,
    toggleTheme: toggleTheme,
    toggleFullscreen: toggleFullscreen,
    zoomBy: zoomBy,
    zoomTo: zoomTo,
    fitView: fitView,
    onCellMetricsChange: onCellMetricsChange,
    applySettings: applySettings,
    applyTooltips: applyTooltips,
    markDirty: markDirty,
    markClean: markClean,
    setStatus: setStatus,
    updateDocTitle: updateDocTitle,
    autosaveNow: autosaveNow,
    structural: structural,
    cmdSelectAll: cmdSelectAll,
    cmdDeselect: cmdDeselect,
    cmdInvertSelection: cmdInvertSelection,
    cmdGrowSelection: cmdGrowSelection,
    cmdShrinkSelection: cmdShrinkSelection,
    cmdFlip: cmdFlip,
    cmdRotate: cmdRotate,
    cmdAdjust: cmdAdjust,
    cmdShuffleChars: cmdShuffleChars,
    cmdResize: cmdResize,
    cmdFitLayer: cmdFitLayer,
    layerAction: layerAction
  };

  /* alias */
  AA.ui.doUndo = doUndo;
  AA.ui.doRedo = doRedo;
  AA.ui.layerAction = layerAction;
  AA.ui.updateDocTitle = updateDocTitle;
  AA.ui.autosaveNow = autosaveNow;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.AA);
