/* Ascii-arti — dock panels: color, layers, chars, brushes, history */
(function (AA) {
  'use strict';
  var U = AA.util;

  var TABS = [
    { id: 'color', name: 'Color', icon: '◧' },
    { id: 'layers', name: 'Layers', icon: '≡' },
    { id: 'chars', name: 'Chars', icon: 'Aa' },
    { id: 'brushes', name: 'Brushes', icon: '/' },
    { id: 'history', name: 'History', icon: '↺' }
  ];

  var currentTab = 'color';
  var els = {};
  var dockBody = null;
  var dockTabs = null;

  /* ============ color picker state ============ */
  var hsv = { h: 210, s: 0.1, v: 0.95 };
  var editingWhich = 'fg';

  function syncHsvFromHex(hex) {
    var c = U.parseColor(hex);
    if (!c) return;
    var conv = U.rgbToHsv(c.r, c.g, c.b);
    hsv.h = conv.h; hsv.s = conv.s; hsv.v = conv.v;
  }

  /* ============ build ============ */
  function init() {
    dockTabs = document.getElementById('dockTabs');
    dockBody = document.getElementById('dockBody');
    TABS.forEach(function (t) {
      var btn = U.el('button', {
        class: 'dock-tab' + (t.id === currentTab ? ' active' : ''),
        role: 'tab', 'aria-selected': t.id === currentTab ? 'true' : 'false',
        dataset: { tab: t.id },
        title: t.name
      }, [
        U.el('span', { class: 'ai', text: t.icon }),
        U.el('span', { text: t.name })
      ]);
      btn.addEventListener('click', function () { selectTab(t.id); });
      dockTabs.appendChild(btn);
    });
    render();
    bindBus();
  }

  function selectTab(id) {
    currentTab = id;
    U.$$('.dock-tab', dockTabs).forEach(function (b) {
      var active = b.dataset.tab === id;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    render();
  }

  function render() {
    if (!dockBody) return;
    U.clear(dockBody);
    var panel = U.el('div', { class: 'panel' });
    if (currentTab === 'color') buildColorPanel(panel);
    else if (currentTab === 'layers') buildLayersPanel(panel);
    else if (currentTab === 'chars') buildCharsPanel(panel);
    else if (currentTab === 'brushes') buildBrushesPanel(panel);
    else if (currentTab === 'history') buildHistoryPanel(panel);
    dockBody.appendChild(panel);
  }

  function bindBus() {
    AA.bus.on('change:fg', function () { if (currentTab === 'color') render(); else refreshWells(); });
    AA.bus.on('change:bg', function () { if (currentTab === 'color') render(); else refreshWells(); });
    AA.bus.on('change:char', function () { if (currentTab === 'chars') render(); });
    AA.bus.on('doc:dirty', U.throttle(function () {
      if (currentTab === 'layers') refreshLayers();
      if (currentTab === 'history') refreshHistory();
    }, 500));
    AA.bus.on('history:changed', function () { if (currentTab === 'history') render(); refreshUndoButtons(); });
    AA.bus.on('doc:replaced', function () { render(); });
    AA.bus.on('layers:changed', function () { if (currentTab === 'layers') render(); });
    AA.bus.on('selection:changed', function () { /* status handled elsewhere */ });
    AA.bus.on('setting', function (key) {
      if (key === 'theme') applyTheme();
      if (currentTab === 'brushes') render();
    });
    AA.bus.on('change:brushId', function () { if (currentTab === 'brushes') render(); });
    AA.bus.on('change:charsetId', function () { if (currentTab === 'chars') render(); });
  }

  function refreshUndoButtons() {
    var u = document.getElementById('btn-undo');
    var r = document.getElementById('btn-redo');
    if (u) u.classList.toggle('disabled', !AA.history.canUndo());
    if (r) r.classList.toggle('disabled', !AA.history.canRedo());
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', AA.state.settings.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', AA.state.settings.theme === 'light' ? '#e9edf4' : '#0b0d12');
    if (AA.app && AA.app.renderer) AA.app.renderer.requestRender();
  }

  function refreshWells() {
    var f = document.getElementById('fgWell');
    var b = document.getElementById('bgWell');
    if (f) f.style.background = AA.state.fg;
    if (b) b.style.background = AA.state.bg;
  }

  /* ============ COLOR PANEL ============ */
  function buildColorPanel(root) {
    /* pair of wells */
    var fgWell = U.el('button', {
      class: 'color-well fg', id: 'fgWell', title: 'Foreground color — click to edit',
      style: { background: AA.state.fg }
    }, [U.el('span', { class: 'cw-label', text: 'FG' })]);
    var bgWell = U.el('button', {
      class: 'color-well bg', id: 'bgWell', title: 'Background color — click to edit',
      style: { background: AA.state.bg }
    }, [U.el('span', { class: 'cw-label', text: 'BG' })]);
    var swapBtn = U.el('button', { class: 'color-swap', title: 'Swap (X)', text: '⇄' });
    swapBtn.addEventListener('click', function () {
      var t = AA.state.fg;
      AA.setState('fg', AA.state.bg);
      AA.setState('bg', t);
      render();
    });

    var wells = U.el('div', { class: 'colorpair' }, [fgWell, bgWell, swapBtn]);
    root.appendChild(wells);

    fgWell.addEventListener('click', function () { editingWhich = 'fg'; syncHsvFromHex(AA.state.fg); render(); });
    bgWell.addEventListener('click', function () { editingWhich = 'bg'; syncHsvFromHex(AA.state.bg); render(); });

    var editing = editingWhich;
    var hex = AA.state[editing];

    /* HSV area */
    var sv = U.el('div', { class: 'hsv-sv' });
    var svKnob = U.el('div', { class: 'knob' });
    sv.appendChild(svKnob);
    /* paint gradient: hue bg + white→black + sat overlays */
    function paintSV() {
      var hueColor = U.hsvToRgb(hsv.h, 1, 1);
      sv.style.background =
        'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), ' +
        U.colorToHex(hueColor);
    }
    paintSV();

    function setFromSV(e) {
      var r = sv.getBoundingClientRect();
      var x = U.clamp((e.clientX - r.left) / r.width, 0, 1);
      var y = U.clamp((e.clientY - r.top) / r.height, 0, 1);
      hsv.s = x;
      hsv.v = 1 - y;
      applyHsv();
    }
    dragHelper(sv, setFromSV);

    /* hue strip */
    var hue = U.el('div', { class: 'hsv-hue' });
    hue.style.background = 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)';
    var hueKnob = U.el('div', { class: 'knob' });
    hue.appendChild(hueKnob);
    dragHelper(hue, function (e) {
      var r = hue.getBoundingClientRect();
      hsv.h = U.clamp((e.clientX - r.left) / r.width, 0, 1) * 360;
      applyHsv();
    });

    function applyHsv() {
      var rgb = U.hsvToRgb(hsv.h, hsv.s, hsv.v);
      var hexNew = U.rgbToHex(rgb.r, rgb.g, rgb.b);
      AA.setColor(editing, hexNew);
      svKnob.style.left = (hsv.s * 100) + '%';
      svKnob.style.top = ((1 - hsv.v) * 100) + '%';
      hueKnob.style.left = (hsv.h / 360 * 100) + '%';
      fgWell.style.background = AA.state.fg;
      bgWell.style.background = AA.state.bg;
      var hexInput = document.getElementById('hexInput');
      if (hexInput && document.activeElement !== hexInput) hexInput.value = hexNew.toUpperCase();
      var preview = document.getElementById('colorPreview');
      if (preview) preview.style.background = AA.state[editing];
      updateRgbInputs();
    }
    /* initial knob positions */
    svKnob.style.left = (hsv.s * 100) + '%';
    svKnob.style.top = ((1 - hsv.v) * 100) + '%';
    hueKnob.style.left = (hsv.h / 360 * 100) + '%';

    root.appendChild(U.el('div', { class: 'hsv-wrap' }, [sv, hue]));

    /* hex + preview */
    var hexInput = U.el('input', {
      type: 'text', class: 'input mono', id: 'hexInput', value: hex.toUpperCase(),
      spellcheck: 'false', 'aria-label': 'Hex color'
    });
    hexInput.addEventListener('change', function () {
      var v = hexInput.value.trim();
      if (v[0] !== '#') v = '#' + v;
      var parsed = U.parseColor(v);
      if (parsed) {
        AA.setColor(editing, U.colorToHex(parsed));
        syncHsvFromHex(AA.state[editing]);
        render();
      } else {
        hexInput.value = AA.state[editing].toUpperCase();
        AA.ui.toast('Invalid hex color', { error: true });
      }
    });
    var preview = U.el('div', {
      id: 'colorPreview',
      style: { width: '30px', height: '30px', borderRadius: '6px', border: '1px solid var(--line)', background: AA.state[editing], flex: 'none' }
    });
    root.appendChild(U.el('div', { class: 'hex-row' }, [hexInput, preview]));

    /* RGB quick inputs */
    var rgbRow = U.el('div', { class: 'rgb-row' });
    ['R', 'G', 'B'].forEach(function (name, i) {
      var c = U.parseColor(AA.state[editing]) || { r: 0, g: 0, b: 0 };
      var val = [c.r, c.g, c.b][i];
      var inp = U.el('input', { type: 'number', class: 'input', min: '0', max: '255', value: val, title: name });
      inp.addEventListener('change', function () {
        var cc = U.parseColor(AA.state[editing]) || { r: 0, g: 0, b: 0 };
        var v = U.clamp(parseInt(inp.value, 10) || 0, 0, 255);
        if (i === 0) cc.r = v; else if (i === 1) cc.g = v; else cc.b = v;
        AA.setColor(editing, U.rgbToHex(cc.r, cc.g, cc.b));
        syncHsvFromHex(AA.state[editing]);
        render();
      });
      rgbRow.appendChild(U.el('div', { class: 'form-row', style: { margin: '0' } }, [
        U.el('span', { class: 'form-hint', text: name }), inp
      ]));
    });
    root.appendChild(rgbRow);

    function updateRgbInputs() {
      var c = U.parseColor(AA.state[editing]) || { r: 0, g: 0, b: 0 };
      var inputs = rgbRow.querySelectorAll('input');
      if (inputs[0]) inputs[0].value = c.r;
      if (inputs[1]) inputs[1].value = c.g;
      if (inputs[2]) inputs[2].value = c.b;
    }

    /* paint mode chips */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Paint channel' }));
    var modeRow = U.el('div', { class: 'chip-row' });
    [['fg', 'Foreground'], ['bg', 'Background'], ['both', 'Both']].forEach(function (m) {
      var chip = U.el('button', {
        class: 'chip' + (AA.state.colorMode === m[0] ? ' active' : ''), text: m[1]
      });
      chip.addEventListener('click', function () { AA.setState('colorMode', m[0]); render(); });
      modeRow.appendChild(chip);
    });
    root.appendChild(modeRow);

    /* palette */
    root.appendChild(U.el('div', { class: 'panel-title' }, [
      U.el('span', { text: 'Palette' }),
      U.el('span', { class: 'panel-actions' }, [
        iconBtn('+', 'Add current color', function () {
          var hexAdd = AA.state[editing];
          if (AA.state.palette.indexOf(hexAdd) < 0) {
            AA.setState('palette', AA.state.palette.concat([hexAdd]));
            render();
          }
        }),
        iconBtn('↓', 'Export palette (.gpl)', function () {
          var gpl = AA.io.exportGPL(AA.state.palette, 'Ascii-arti palette');
          U.download(new Blob([gpl], { type: 'text/plain' }), 'ascii-arti-palette.gpl');
          AA.ui.toast('Palette exported');
        }),
        iconBtn('↑', 'Import palette', function () { importPaletteFlow(); })
      ])
    ]));
    var grid = U.el('div', { class: 'swatch-grid' });
    AA.state.palette.forEach(function (c) {
      grid.appendChild(makeSwatch(c, function () {
        AA.setColor(editing, c);
        syncHsvFromHex(c);
        render();
      }, AA.state[editing] === c));
    });
    root.appendChild(grid);

    /* recent */
    if (AA.state.recentColors.length) {
      root.appendChild(U.el('div', { class: 'panel-title', text: 'Recent' }));
      var rg = U.el('div', { class: 'swatch-grid' });
      AA.state.recentColors.forEach(function (c) {
        rg.appendChild(makeSwatch(c, function () {
          AA.setColor(editing, c);
          syncHsvFromHex(c);
          render();
        }, AA.state[editing] === c));
      });
      root.appendChild(rg);
    }

    /* quick grayscale ramp */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Ramp' }));
    var ramp = U.el('div', { class: 'swatch-grid', style: { 'grid-template-columns': 'repeat(12, 1fr)' } });
    for (var i = 0; i < 12; i++) {
      var v = Math.round(i / 11 * 255);
      var hexG = U.rgbToHex(v, v, v);
      ramp.appendChild(makeSwatch(hexG, function (hx) {
        return function () { AA.setColor(editing, hx); syncHsvFromHex(hx); render(); };
      }(hexG), AA.state[editing] === hexG));
    }
    root.appendChild(ramp);

    /* char quick display */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Current char' }));
    var charRow = U.el('div', { class: 'hex-row' }, [
      U.el('button', {
        class: 'brush-icon', text: AA.state.char,
        style: { width: '42px', height: '34px', fontSize: '17px' },
        title: 'Open charset panel',
        onclick: function () { selectTab('chars'); }
      }),
      U.el('span', { class: 'form-hint', text: 'U+' + AA.state.char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') })
    ]);
    root.appendChild(charRow);
  }

  function makeSwatch(hex, onClick, active) {
    var b = U.el('button', {
      class: 'swatch' + (active ? ' active' : ''),
      style: { background: hex },
      title: hex,
      'aria-label': 'Color ' + hex
    });
    if (!hex || hex === 'transparent') b.classList.add('swatch-transparent');
    b.addEventListener('click', onClick);
    return b;
  }

  function iconBtn(icon, title, onClick) {
    var b = U.el('button', { class: 'btn btn-sm btn-ghost', text: icon, title: title });
    b.addEventListener('click', onClick);
    return b;
  }

  function dragHelper(el, move) {
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      move(e);
      function onMove(ev) { move(ev); }
      function onUp(ev) {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        el.removeEventListener('pointercancel', onUp);
      }
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
    });
  }

  function importPaletteFlow() {
    var input = U.el('input', { type: 'file', accept: '.gpl,.json,txt' });
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', function () {
      var f = input.files[0];
      if (!f) return;
      U.readFile(f).then(function (text) {
        var colors = AA.io.importPalette(text);
        if (colors.length) {
          AA.setState('palette', colors);
          AA.ui.toast('Imported ' + colors.length + ' colors');
          render();
        } else {
          AA.ui.toast('No colors found in file', { error: true });
        }
        document.body.removeChild(input);
      });
    });
    input.click();
  }

  /* ============ LAYERS PANEL ============ */
  var layerRefs = [];

  function buildLayersPanel(root) {
    var doc = AA.app.doc();
    if (!doc) return;

    root.appendChild(U.el('div', { class: 'panel-title' }, [
      U.el('span', { text: 'Layers' }),
      U.el('span', { class: 'panel-actions' })
    ]));

    var toolbar = U.el('div', { class: 'layer-toolbar' });
    toolbar.appendChild(btnSmall('+', 'New layer', function () { structural('Add layer', function () { doc.addLayer(); }); }));
    toolbar.appendChild(btnSmall('⧉', 'Duplicate layer', function () { structural('Duplicate layer', function () { doc.duplicateLayer(doc.active); }); }));
    toolbar.appendChild(btnSmall('⤓', 'Merge down', function () { structural('Merge down', function () { if (!doc.mergeDown(doc.active)) AA.ui.toast('Nothing to merge'); }); }));
    toolbar.appendChild(btnSmall('▤', 'Flatten', function () { structural('Flatten', function () { doc.flatten(); }); }));
    toolbar.appendChild(btnSmall('↑', 'Move up', function () { structural('Move layer up', function () { doc.moveLayer(doc.active, doc.active + 1); }); }));
    toolbar.appendChild(btnSmall('↓', 'Move down', function () { structural('Move layer down', function () { doc.moveLayer(doc.active, doc.active - 1); }); }));
    toolbar.appendChild(btnSmall('🗑', 'Delete layer', function () { deleteLayer(); }, true));
    root.appendChild(toolbar);

    /* active layer controls */
    var layer = doc.activeLayer();
    var opRow = U.el('div', { class: 'slider-row' }, [
      U.el('span', { class: 'slider-name', text: 'Opacity' }),
      elRange(0, 100, Math.round(layer.opacity * 100), function (v) {
        layer.opacity = v / 100;
        AA.bus.emit('doc:dirty');
      }),
      U.el('span', { class: 'slider-val', text: Math.round(layer.opacity * 100) + '%' })
    ]);
    root.appendChild(opRow);

    var blendRow = U.el('div', { class: 'form-row inline' }, [
      U.el('label', { class: 'form-label', text: 'Blend' }),
      (function () {
        var sel = U.el('select', { class: 'input' });
        [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'],
         ['overlay', 'Overlay'], ['lighten', 'Lighten'], ['difference', 'Difference']].forEach(function (b) {
          var o = U.el('option', { value: b[0], text: b[1] });
          if (layer.blend === b[0]) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener('change', function () { layer.blend = sel.value; AA.bus.emit('doc:dirty'); });
        return sel;
      })()
    ]);
    root.appendChild(blendRow);

    /* layer list (top layer first) */
    var list = U.el('div', { class: 'layer-list', id: 'layerList' });
    layerRefs = [];
    for (var i = doc.layers.length - 1; i >= 0; i--) {
      list.appendChild(buildLayerItem(doc, i));
    }
    root.appendChild(list);

    root.appendChild(U.el('div', { class: 'form-hint', text: 'Tip: drop an image onto the canvas to add it as a reference layer.' }));
  }

  function buildLayerItem(doc, i) {
    var layer = doc.layers[i];
    var item = U.el('div', { class: 'layer-item' + (i === doc.active ? ' active' : '') });

    var vis = U.el('button', {
      class: 'layer-vis' + (layer.visible ? '' : ' off'),
      text: layer.visible ? '◉' : '◎',
      title: 'Toggle visibility'
    });
    vis.addEventListener('click', function (e) {
      e.stopPropagation();
      layer.visible = !layer.visible;
      AA.bus.emit('doc:dirty');
      render();
    });

    var thumb = U.el('div', { class: 'layer-thumb', text: layer.refImage ? 'IMG' : miniThumb(layer) });
    var info = U.el('div', { class: 'layer-info' }, [
      U.el('div', { class: 'layer-name', text: layer.name }),
      U.el('div', { class: 'layer-meta', text: (layer.refImage ? 'ref · ' : '') + Math.round(layer.opacity * 100) + '%' })
    ]);

    var lock = U.el('button', {
      class: 'layer-lock' + (layer.locked ? ' on' : ''),
      text: layer.locked ? '🔒' : '🔓',
      title: 'Lock layer'
    });
    lock.addEventListener('click', function (e) {
      e.stopPropagation();
      layer.locked = !layer.locked;
      render();
    });

    item.appendChild(vis);
    item.appendChild(thumb);
    item.appendChild(info);
    item.appendChild(lock);

    item.addEventListener('click', function () {
      doc.active = i;
      AA.bus.emit('layers:changed');
      render();
      AA.bus.emit('doc:dirty');
    });
    item.addEventListener('dblclick', function () { renameLayer(i); });

    layerRefs.push({ item: item, index: i });
    return item;
  }

  function miniThumb(layer) {
    /* sample a few chars */
    var out = '';
    var step = Math.max(1, Math.floor(layer.w / 6));
    for (var i = 0; i < layer.cells.length && out.length < 12; i += step) {
      var c = layer.cells[i].ch;
      out += c === ' ' ? '·' : c;
    }
    return out || '~';
  }

  function refreshLayers() {
    if (currentTab !== 'layers') return;
    var doc = AA.app.doc();
    if (!doc) return;
    var list = document.getElementById('layerList');
    if (!list) return;
    /* update active states without full rebuild */
    U.$$('.layer-item', list).forEach(function (el, idx) {
      var li = doc.layers.length - 1 - idx;
      el.classList.toggle('active', li === doc.active);
    });
  }

  function structural(label, fn) {
    var doc = AA.app.doc();
    AA.history.beginStructural(label, doc);
    fn();
    AA.history.finishStructural(doc);
    AA.history.commit();
    AA.bus.emit('history:changed');
    AA.bus.emit('layers:changed');
    AA.bus.emit('doc:dirty');
    render();
  }

  function deleteLayer() {
    var doc = AA.app.doc();
    if (doc.layers.length <= 1) { AA.ui.toast('Cannot delete the last layer'); return; }
    AA.ui.confirm('Delete layer “' + doc.activeLayer().name + '”?', { danger: true, okLabel: 'Delete' })
      .then(function (ok) {
        if (!ok) return;
        structural('Delete layer', function () { doc.removeLayer(doc.active); });
      });
  }

  function renameLayer(i) {
    var doc = AA.app.doc();
    AA.ui.prompt('Layer name', doc.layers[i].name, { title: 'Rename layer' }).then(function (name) {
      if (!name) return;
      AA.history.beginStructural('Rename layer', doc);
      doc.layers[i].name = name;
      AA.history.finishStructural(doc);
      AA.history.commit();
      render();
      AA.bus.emit('doc:dirty');
    });
  }

  function btnSmall(icon, title, onClick, danger) {
    var b = U.el('button', { class: 'btn btn-sm' + (danger ? ' btn-danger' : ''), text: icon, title: title });
    b.addEventListener('click', onClick);
    return b;
  }

  function elRange(min, max, val, onInput) {
    var r = U.el('input', { type: 'range', min: min, max: max, value: val });
    r.addEventListener('input', function () { onInput(parseInt(r.value, 10)); });
    return r;
  }

  /* ============ CHARS PANEL ============ */
  function buildCharsPanel(root) {
    /* current char big */
    var big = U.el('div', {
      style: {
        display: 'flex', alignItems: 'center', gap: '12px',
        background: 'var(--bg-2)', border: '1px solid var(--line)',
        borderRadius: '8px', padding: '10px'
      }
    }, [
      U.el('div', {
        class: 'brush-icon',
        text: AA.state.char,
        style: { width: '52px', height: '52px', fontSize: '26px' }
      }),
      U.el('div', {}, [
        U.el('div', { style: { fontWeight: '650', color: 'var(--text-0)' }, text: 'Current char' }),
        U.el('div', { class: 'form-hint mono', text: 'U+' + AA.state.char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '  “' + AA.state.char + '”' })
      ])
    ]);
    root.appendChild(big);

    /* charset chips */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Character set' }));
    var chips = U.el('div', { class: 'chip-row' });
    AA.charsets.CHARSETS.forEach(function (cs) {
      var chip = U.el('button', {
        class: 'chip' + (AA.state.charsetId === cs.id ? ' active' : ''),
        text: cs.name, title: cs.desc
      });
      chip.addEventListener('click', function () {
        AA.setState('charsetId', cs.id);
        render();
      });
      chips.appendChild(chip);
    });
    root.appendChild(chips);

    /* grid of chars */
    var cs = AA.charsets.getCharset(AA.state.charsetId);
    var grid = U.el('div', { class: 'charset-grid' });
    var chars = Array.from(cs.chars);
    chars.forEach(function (ch) {
      var cell = U.el('button', {
        class: 'char-cell' + (AA.state.char === ch ? ' active' : '') + (ch === ' ' ? ' space-cell' : ''),
        text: ch === ' ' ? 'SPC' : ch,
        title: ch === ' ' ? 'Space' : ch
      });
      cell.addEventListener('click', function () {
        AA.setState('char', ch);
        render();
      });
      grid.appendChild(cell);
    });
    root.appendChild(grid);

    /* free char input */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Custom char' }));
    var custom = U.el('input', {
      type: 'text', class: 'input mono', maxlength: '4',
      placeholder: 'Type any character', value: AA.state.char
    });
    custom.addEventListener('change', function () {
      var arr = Array.from(custom.value);
      if (arr.length) { AA.setState('char', arr[0]); render(); }
    });
    root.appendChild(custom);

    /* ramp selector (used by shading tools) */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Shading ramp' }));
    var rampChips = U.el('div', { class: 'chip-row' });
    AA.charsets.RAMPS.forEach(function (r) {
      var chip = U.el('button', {
        class: 'chip' + (AA.state.rampId === r.id ? ' active' : ''),
        text: r.chars.trim().slice(0, 8), title: r.name
      });
      chip.addEventListener('click', function () { AA.setState('rampId', r.id); render(); });
      rampChips.appendChild(chip);
    });
    root.appendChild(rampChips);

    /* stamps */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Stamps' }));
    var stampRow = U.el('div', { class: 'chip-row' });
    AA.charsets.STAMPS.forEach(function (st) {
      var chip = U.el('button', {
        class: 'chip' + ((AA.state.toolOpts.stampId || 'star') === st.id ? ' active' : ''),
        text: st.name
      });
      chip.addEventListener('click', function () {
        var opts = Object.assign({}, AA.state.toolOpts, { stampId: st.id });
        AA.setState('toolOpts', opts);
        AA.setState('tool', 'stamp');
        AA.app.syncToolUI();
        render();
      });
      stampRow.appendChild(chip);
    });
    root.appendChild(stampRow);

    /* random char button */
    root.appendChild(U.el('button', {
      class: 'btn btn-block', text: '⚯ Random char from set',
      onclick: function () {
        var arr = Array.from(cs.chars).filter(function (c) { return c !== ' '; });
        AA.setState('char', arr[Math.floor(Math.random() * arr.length)]);
        render();
      }
    }));
  }

  /* ============ BRUSHES PANEL ============ */
  function buildBrushesPanel(root) {
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Brushes' }));
    var list = U.el('div', { class: 'brush-list' });
    AA.brushes.BRUSHES.forEach(function (b) {
      var item = U.el('button', {
        class: 'brush-item' + (AA.state.brushId === b.id ? ' active' : '')
      }, [
        U.el('span', { class: 'brush-icon', text: b.icon }),
        U.el('span', { class: 'brush-info' }, [
          U.el('span', { class: 'brush-name', text: b.name }),
          U.el('span', { class: 'brush-desc', style: { display: 'block' }, text: b.desc })
        ])
      ]);
      item.addEventListener('click', function () {
        AA.setState('brushId', b.id);
        if (b.id === 'eraser') AA.setState('tool', 'eraser');
        else if (AA.state.tool === 'eraser') AA.setState('tool', 'brush');
        AA.app.syncToolUI();
        render();
      });
      list.appendChild(item);
    });
    root.appendChild(list);

    /* sliders */
    root.appendChild(U.el('div', { class: 'panel-title', text: 'Brush settings' }));
    var s = AA.state.settings;

    root.appendChild(sliderRow('Size', 1, 32, s.brushSize, function (v) {
      AA.settings.set('brushSize', v);
    }, function (v) { return v + 'px'; }));
    root.appendChild(sliderRow('Opacity', 5, 100, s.brushOpacity, function (v) {
      AA.settings.set('brushOpacity', v);
    }, function (v) { return v + '%'; }));
    root.appendChild(sliderRow('Flow', 5, 100, s.flow, function (v) {
      AA.settings.set('flow', v);
    }, function (v) { return v + '%'; }));
    root.appendChild(sliderRow('Spacing', 5, 150, Math.round(s.spacing * 100), function (v) {
      AA.settings.set('spacing', v / 100);
    }, function (v) { return v + '%'; }));
    root.appendChild(sliderRow('Scatter', 0, 100, Math.round(s.scatter * 100), function (v) {
      AA.settings.set('scatter', v / 100);
    }, function (v) { return v + '%'; }));
    root.appendChild(sliderRow('Hardness', 0, 100, s.hardness, function (v) {
      AA.settings.set('hardness', v);
    }, function (v) { return v + '%'; }));

    root.appendChild(U.el('div', { class: 'divider' }));
    root.appendChild(toggleRow('Auto opacity (pressure)', s.autoOpacity, function (v) { AA.settings.set('autoOpacity', v); }));
    root.appendChild(toggleRow('Auto size (pressure)', s.autoSize, function (v) { AA.settings.set('autoSize', v); }));
    root.appendChild(toggleRow('Pressure → opacity', s.pressureOpacity, function (v) { AA.settings.set('pressureOpacity', v); }));
    root.appendChild(toggleRow('Pressure → size', s.pressureSize, function (v) { AA.settings.set('pressureSize', v); }));
  }

  function sliderRow(name, min, max, val, onInput, fmt) {
    var lbl = U.el('span', { class: 'slider-val', text: fmt ? fmt(val) : val });
    var r = U.el('input', { type: 'range', min: min, max: max, value: val });
    r.addEventListener('input', function () {
      var v = parseInt(r.value, 10);
      lbl.textContent = fmt ? fmt(v) : v;
      onInput(v);
      if (currentTab === 'brushes') { /* live */ }
    });
    r.addEventListener('change', function () {
      if (currentTab !== 'brushes') render();
    });
    return U.el('div', { class: 'slider-row' }, [
      U.el('span', { class: 'slider-name', text: name }), r, lbl
    ]);
  }

  function toggleRow(label, val, onChange) {
    var cb = U.el('input', { type: 'checkbox' });
    cb.checked = !!val;
    cb.addEventListener('change', function () { onChange(cb.checked); });
    return U.el('label', { class: 'check', style: { padding: '4px 0' } }, [cb, U.el('span', { text: label })]);
  }

  /* ============ HISTORY PANEL ============ */
  function buildHistoryPanel(root) {
    var list = AA.history.list();
    if (!list.length) {
      root.appendChild(U.el('div', { class: 'form-hint', text: 'No history yet. Your actions will appear here.' }));
      return;
    }
    root.appendChild(U.el('div', { class: 'panel-title', text: 'History' }));
    var wrap = U.el('div', { class: 'layer-list' });
    list.forEach(function (h, i) {
      var item = U.el('button', {
        class: 'layer-item' + (h.current ? ' active' : ''),
        style: { width: '100%', textAlign: 'left', border: '0', cursor: 'pointer' }
      }, [
        U.el('span', { class: 'layer-vis', text: h.current ? '▶' : String(i + 1) }),
        U.el('span', { class: 'layer-name', text: h.label })
      ]);
      item.addEventListener('click', function () {
        AA.history.jumpTo(h.current ? i : i, AA.app.doc());
        AA.bus.emit('history:changed');
        AA.bus.emit('doc:dirty');
        render();
      });
      wrap.appendChild(item);
    });
    root.appendChild(wrap);

    root.appendChild(U.el('button', {
      class: 'btn btn-block', text: 'Clear history',
      onclick: function () {
        AA.ui.confirm('Clear the entire history? This cannot be undone.').then(function (ok) {
          if (ok) { AA.history.clear(); AA.bus.emit('history:changed'); render(); }
        });
      }
    }));
  }

  function refreshHistory() {
    if (currentTab !== 'history') return;
    render();
  }

  AA.panels = {
    init: init,
    render: render,
    selectTab: selectTab,
    applyTheme: applyTheme,
    refreshUndoButtons: refreshUndoButtons,
    get currentTab() { return currentTab; }
  };
})(window.AA);
