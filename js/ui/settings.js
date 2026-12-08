/* Ascii-arti — settings, document dialogs, image→ASCII dialog */
(function (AA) {
  'use strict';
  var U = AA.util;

  /* ================= settings dialog ================= */
  function settingsDialog() {
    var page = 'general';

    var pages = {};
    var tabsBar = U.el('div', { class: 'settings-tabs' });
    var content = U.el('div', {});

    var TABS = [
      { id: 'general', name: 'General' },
      { id: 'canvas', name: 'Canvas' },
      { id: 'brush', name: 'Brush' },
      { id: 'export', name: 'Export' },
      { id: 'data', name: 'Data' }
    ];

    TABS.forEach(function (t) {
      var btn = U.el('button', {
        class: 'settings-tab' + (t.id === page ? ' active' : ''), text: t.name
      });
      btn.addEventListener('click', function () {
        page = t.id;
        U.$$('.settings-tab', tabsBar).forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        renderPage();
      });
      tabsBar.appendChild(btn);
    });

    var wrap = U.el('div', {}, [tabsBar, content]);
    AA.ui.openModal({
      title: 'Preferences',
      body: wrap,
      wide: true,
      buttons: [
        { label: 'Reset defaults', danger: true, onClick: function () {
          AA.settings.reset();
          AA.panels.applyTheme();
          AA.app.applySettings();
          AA.ui.toast('Settings reset to defaults');
          renderPage();
          return false;
        } },
        { label: 'Done', primary: true }
      ]
    });

    function renderPage() {
      U.clear(content);
      var s = AA.state.settings;
      var root = U.el('div', {});

      if (page === 'general') {
        root.appendChild(toggleSetting('Dark theme', s.theme === 'dark', function (v) {
          AA.settings.set('theme', v ? 'dark' : 'light');
          AA.panels.applyTheme();
        }));
        root.appendChild(toggleSetting('Autosave project locally', s.autosave, function (v) {
          AA.settings.set('autosave', v);
        }));
        root.appendChild(toggleSetting('Show tooltips', s.showTooltips, function (v) {
          AA.settings.set('showTooltips', v);
          AA.app.applyTooltips();
        }));
        root.appendChild(toggleSetting('Confirm destructive actions', s.confirmDestructive, function (v) {
          AA.settings.set('confirmDestructive', v);
        }));
        root.appendChild(toggleSetting('Haptic feedback (touch devices)', s.haptic, function (v) {
          AA.settings.set('haptic', v);
        }));
        root.appendChild(toggleSetting('Marching ants on selection', s.marchingAnts, function (v) {
          AA.settings.set('marchingAnts', v);
          AA.app.renderer.requestRender();
        }));
        root.appendChild(numberSetting('History depth (steps)', 20, 500, s.historyLimit, function (v) {
          AA.settings.set('historyLimit', v);
          AA.history.limit = v;
        }));
      }

      if (page === 'canvas') {
        root.appendChild(numberSetting('Cell width (px)', 4, 40, s.cellWidth, function (v) {
          AA.settings.set('cellWidth', v);
          AA.app.onCellMetricsChange();
        }));
        root.appendChild(numberSetting('Cell height (px)', 6, 48, s.cellHeight, function (v) {
          AA.settings.set('cellHeight', v);
          AA.app.onCellMetricsChange();
        }));
        root.appendChild(numberSetting('Font size (px)', 6, 40, s.fontSize, function (v) {
          AA.settings.set('fontSize', v);
          AA.app.onCellMetricsChange();
        }));
        root.appendChild(selectSetting('Editor font', [
          ['"SFMono-Regular", "Cascadia Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace', 'System mono'],
          ['Menlo, Consolas, monospace', 'Menlo / Consolas'],
          ['"Courier New", Courier, monospace', 'Courier New'],
          ['"Lucida Console", Monaco, monospace', 'Lucida Console'],
          ['monospace', 'Browser default']
        ], s.font, function (v) {
          AA.settings.set('font', v);
          AA.app.onCellMetricsChange();
        }));
        root.appendChild(toggleSetting('Smooth text rendering', s.smoothText, function (v) {
          AA.settings.set('smoothText', v);
          AA.app.renderer.requestRender();
        }));
        root.appendChild(toggleSetting('Show grid lines', s.showGrid, function (v) {
          AA.settings.set('showGrid', v);
          AA.app.renderer.requestRender();
        }));
        root.appendChild(selectSetting('Canvas background', [
          ['checker', 'Checkerboard'], ['solid', 'Solid color'], ['transparent', 'Transparent']
        ], s.bgMode, function (v) {
          AA.settings.set('bgMode', v);
          AA.app.renderer.requestRender();
        }));
        root.appendChild(colorSetting('Solid background color', s.bgColor, function (v) {
          AA.settings.set('bgColor', v);
          AA.settings.set('bgMode', 'solid');
          AA.app.renderer.requestRender();
        }));
      }

      if (page === 'brush') {
        root.appendChild(toggleSetting('Auto opacity by pressure', s.autoOpacity, function (v) { AA.settings.set('autoOpacity', v); }));
        root.appendChild(toggleSetting('Auto size by pressure', s.autoSize, function (v) { AA.settings.set('autoSize', v); }));
        root.appendChild(toggleSetting('Pen pressure → opacity', s.pressureOpacity, function (v) { AA.settings.set('pressureOpacity', v); }));
        root.appendChild(toggleSetting('Pen pressure → size', s.pressureSize, function (v) { AA.settings.set('pressureSize', v); }));
        root.appendChild(sliderSetting('Default opacity', 5, 100, s.brushOpacity, '%', function (v) { AA.settings.set('brushOpacity', v); }));
        root.appendChild(sliderSetting('Default flow', 5, 100, s.flow, '%', function (v) { AA.settings.set('flow', v); }));
        root.appendChild(sliderSetting('Spacing', 5, 150, Math.round(s.spacing * 100), '%', function (v) { AA.settings.set('spacing', v / 100); }));
        root.appendChild(sliderSetting('Scatter', 0, 100, Math.round(s.scatter * 100), '%', function (v) { AA.settings.set('scatter', v / 100); }));
        root.appendChild(sliderSetting('Hardness', 0, 100, s.hardness, '%', function (v) { AA.settings.set('hardness', v); }));
      }

      if (page === 'export') {
        root.appendChild(selectSetting('Default PNG scale', [
          ['1', '1×'], ['2', '2×'], ['4', '4×'], ['8', '8×'], ['16', '16×']
        ], String(s.exportScale), function (v) { AA.settings.set('exportScale', parseInt(v, 10)); }));
        root.appendChild(toggleSetting('Transparent PNG background', s.exportTransparent, function (v) {
          AA.settings.set('exportTransparent', v);
        }));
        root.appendChild(toggleSetting('Include reference images in export', s.showRefInExport !== false, function (v) {
          AA.settings.set('showRefInExport', v);
        }));
      }

      if (page === 'data') {
        root.appendChild(U.el('p', { class: 'form-hint', text: 'Your palette, settings and autosave live in this browser’s local storage.' }));
        root.appendChild(U.el('button', {
          class: 'btn btn-block', text: 'Export settings backup (.json)',
          onclick: function () {
            var backup = {
              app: 'ascii-arti-backup', v: 1,
              settings: AA.state.settings,
              palette: AA.state.palette,
              fg: AA.state.fg, bg: AA.state.bg,
              char: AA.state.char,
              recentColors: AA.state.recentColors
            };
            U.download(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), 'ascii-arti-settings.json');
            AA.ui.toast('Settings exported');
          }
        }));
        root.appendChild(U.el('button', {
          class: 'btn btn-block', text: 'Import settings backup',
          onclick: function () {
            var inp = U.el('input', { type: 'file', accept: '.json' });
            inp.style.display = 'none';
            document.body.appendChild(inp);
            inp.addEventListener('change', function () {
              var f = inp.files[0];
              if (!f) return;
              U.readFile(f).then(function (t) {
                try {
                  var b = JSON.parse(t);
                  if (b.app !== 'ascii-arti-backup') throw new Error('bad file');
                  if (b.settings) AA.setState('settings', Object.assign({}, AA.state.settings, b.settings));
                  if (b.palette) AA.setState('palette', b.palette);
                  if (b.fg) AA.setState('fg', b.fg);
                  if (b.bg) AA.setState('bg', b.bg);
                  if (b.char) AA.setState('char', b.char);
                  if (b.recentColors) AA.setState('recentColors', b.recentColors);
                  AA.panels.applyTheme();
                  AA.app.applySettings();
                  AA.panels.render();
                  AA.ui.toast('Settings imported');
                } catch (e) { AA.ui.toast('Invalid backup file', { error: true }); }
                document.body.removeChild(inp);
              });
            });
            inp.click();
          }
        }));
        root.appendChild(U.el('button', {
          class: 'btn btn-block btn-danger', text: 'Clear autosave & history',
          onclick: function () {
            AA.ui.confirm('Clear the locally autosaved project? This cannot be undone.', { danger: true, okLabel: 'Clear' }).then(function (ok) {
              if (!ok) return;
              U.storage.remove('aa.autosave');
              AA.history.clear();
              AA.bus.emit('history:changed');
              AA.ui.toast('Autosave cleared');
            });
          }
        }));
        var info = U.el('div', { style: { marginTop: '10px' } });
        try {
          var size = 0;
          for (var k in localStorage) {
            if (k.indexOf('aa.') === 0 && localStorage.hasOwnProperty(k)) size += (localStorage[k] || '').length + k.length;
          }
          info.appendChild(U.el('div', { class: 'kv' }, [
            U.el('span', { class: 'k', text: 'Storage used' }),
            U.el('span', { class: 'v', text: U.formatBytes(size * 2) })
          ]));
        } catch (e) { /* ignore */ }
        info.appendChild(U.el('div', { class: 'kv' }, [
          U.el('span', { class: 'k', text: 'App version' }),
          U.el('span', { class: 'v', text: AA.VERSION || '1.0.0' })
        ]));
        root.appendChild(info);
      }

      content.appendChild(root);
    }

    renderPage();
  }

  function toggleSetting(label, val, onChange) {
    var cb = U.el('input', { type: 'checkbox' });
    cb.checked = !!val;
    cb.addEventListener('change', function () { onChange(cb.checked); });
    return U.el('label', { class: 'check', style: { padding: '7px 0', display: 'flex' } }, [cb, U.el('span', { text: label })]);
  }

  function numberSetting(label, min, max, val, onChange) {
    var inp = U.el('input', { type: 'number', class: 'input', min: min, max: max, value: val });
    inp.addEventListener('change', function () {
      var v = U.clamp(parseInt(inp.value, 10) || min, min, max);
      inp.value = v;
      onChange(v);
    });
    return U.el('div', { class: 'form-row inline' }, [
      U.el('label', { class: 'form-label', style: { flex: '1' }, text: label }), inp
    ]);
  }

  function sliderSetting(label, min, max, val, unit, onChange) {
    var lbl = U.el('span', { class: 'slider-val', text: val + unit });
    var r = U.el('input', { type: 'range', min: min, max: max, value: val, style: { flex: '1' } });
    r.addEventListener('input', function () {
      var v = parseInt(r.value, 10);
      lbl.textContent = v + unit;
      onChange(v);
    });
    return U.el('div', { class: 'slider-row', style: { margin: '9px 0' } }, [
      U.el('span', { class: 'slider-name', style: { width: '110px' }, text: label }), r, lbl
    ]);
  }

  function selectSetting(label, options, val, onChange) {
    var sel = U.el('select', { class: 'input', style: { maxWidth: '240px' } });
    options.forEach(function (o) {
      var opt = U.el('option', { value: o[0], text: o[1] });
      if (String(o[0]) === String(val)) opt.selected = true;
      sel.appendChild(opt);
    });
    sel.addEventListener('change', function () { onChange(sel.value); });
    return U.el('div', { class: 'form-row inline' }, [
      U.el('label', { class: 'form-label', style: { flex: '1' }, text: label }), sel
    ]);
  }

  function colorSetting(label, val, onChange) {
    var inp = U.el('input', { type: 'color', class: 'input', value: val, style: { width: '60px', padding: '2px' } });
    inp.addEventListener('change', function () { onChange(inp.value); });
    return U.el('div', { class: 'form-row inline' }, [
      U.el('label', { class: 'form-label', style: { flex: '1' }, text: label }), inp
    ]);
  }

  /* ================= document settings ================= */
  function documentSettingsDialog() {
    var doc = AA.app.doc();
    if (!doc) return;
    var nameInput = U.el('input', { type: 'text', class: 'input', value: doc.name });
    var body = U.el('div', {}, [
      U.el('div', { class: 'form-row' }, [U.el('label', { class: 'form-label', text: 'Document name' }), nameInput]),
      U.el('div', { class: 'kv' }, [U.el('span', { class: 'k', text: 'Size' }), U.el('span', { class: 'v', text: doc.w + ' × ' + doc.h + ' cells' })]),
      U.el('div', { class: 'kv' }, [U.el('span', { class: 'k', text: 'Layers' }), U.el('span', { class: 'v', text: String(doc.layers.length) })]),
      U.el('div', { class: 'kv' }, [U.el('span', { class: 'k', text: 'Non-empty cells' }), U.el('span', { class: 'v', text: String(countCells(doc)) })]),
      U.el('div', { class: 'form-hint', text: 'Use Image → Canvas size to resize the document.' })
    ]);
    AA.ui.openModal({
      title: 'Document settings', body: body,
      buttons: [
        { label: 'Cancel' },
        { label: 'Rename', primary: true, onClick: function () {
          doc.name = nameInput.value.trim() || 'Untitled';
          AA.ui.updateDocTitle();
        } }
      ]
    });
  }

  function countCells(doc) {
    var n = 0;
    doc.layers.forEach(function (l) {
      l.cells.forEach(function (c) { if (c.ch !== ' ' || c.bg) n++; });
    });
    return n;
  }

  /* ================= canvas size ================= */
  function canvasSizeDialog() {
    var doc = AA.app.doc();
    if (!doc) return;
    var wInp = U.el('input', { type: 'number', class: 'input', value: doc.w, min: 1, max: 600 });
    var hInp = U.el('input', { type: 'number', class: 'input', value: doc.h, min: 1, max: 400 });
    var presets = U.el('div', { class: 'chip-row' });
    [[40, 12, 'Terminal 40×12'], [80, 24, 'Terminal 80×24'], [120, 40, 'Standard 120×40'],
     [160, 50, 'Wide 160×50'], [200, 60, 'Large 200×60']].forEach(function (p) {
      var chip = U.el('button', { class: 'chip', text: p[2] });
      chip.addEventListener('click', function () { wInp.value = p[0]; hInp.value = p[1]; });
      presets.appendChild(chip);
    });
    var body = U.el('div', {}, [
      presets,
      U.el('div', { class: 'form-grid', style: { marginTop: '12px' } }, [
        U.el('div', { class: 'form-row' }, [U.el('label', { class: 'form-label', text: 'Width (cells)' }), wInp]),
        U.el('div', { class: 'form-row' }, [U.el('label', { class: 'form-label', text: 'Height (cells)' }), hInp])
      ]),
      U.el('p', { class: 'form-hint', text: 'Content is preserved and anchored to the top-left. Canvas can be up to 600×400.' })
    ]);
    AA.ui.openModal({
      title: 'Canvas size', body: body,
      buttons: [
        { label: 'Cancel' },
        { label: 'Resize', primary: true, onClick: function () {
          var w = U.clamp(parseInt(wInp.value, 10) || doc.w, 1, 600);
          var h = U.clamp(parseInt(hInp.value, 10) || doc.h, 1, 400);
          if (w === doc.w && h === doc.h) return;
          AA.ui.confirmDestructive('Resize canvas to ' + w + '×' + h + '?', function () {
            AA.app.cmdResize(w, h);
          });
        } }
      ]
    });
  }

  /* ================= image → ASCII ================= */
  function imageToAsciiDialog(fileOrUrl) {
    var state = {
      img: null,
      width: 120,
      presetId: 'standard',
      ramp: ' .:-=+*#%@',
      colorMode: 'mono',
      brightness: 100,
      contrast: 115,
      gamma: 100,
      invert: false,
      dither: false,
      aspect: 2,
      fgColor: '#e8ecf2',
      target: 'new'
    };

    var previewCanvas = U.el('canvas', { class: 'i2a-preview' });
    var dropZone = U.el('div', { class: 'i2a-drop' }, [
      U.el('div', { style: { fontSize: '22px', marginBottom: '6px' }, text: '⊞' }),
      U.el('div', { text: 'Drop an image here, paste from clipboard, or click to browse' }),
      U.el('div', { class: 'form-hint', text: 'PNG · JPG · WEBP · GIF — converted to characters' })
    ]);
    var fileInput = U.el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });

    var controls = U.el('div', {});

    var body = U.el('div', {}, [dropZone, fileInput, previewCanvas, controls]);

    var m = AA.ui.openModal({
      title: 'Convert image to ASCII',
      body: body,
      large: true,
      buttons: [
        { label: 'Cancel' },
        { label: 'Convert', primary: true, onClick: function () { doConvert(); } }
      ]
    });

    dropZone.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      if (fileInput.files[0]) loadImage(fileInput.files[0]);
    });
    dropZone.addEventListener('dragover', function (e) { e.preventDefault(); dropZone.classList.add('drag'); });
    dropZone.addEventListener('dragleave', function () { dropZone.classList.remove('drag'); });
    dropZone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropZone.classList.remove('drag');
      var f = e.dataTransfer.files[0];
      if (f) loadImage(f);
    });

    function loadImage(f) {
      U.readFileDataURL(f).then(function (url) {
        return U.loadImage(url);
      }).then(function (img) {
        state.img = img;
        dropZone.style.display = 'none';
        renderControls();
        updatePreview();
      }).catch(function () {
        AA.ui.toast('Could not load image', { error: true });
      });
    }

    if (fileOrUrl) {
      if (typeof fileOrUrl === 'string') {
        U.loadImage(fileOrUrl).then(function (img) { state.img = img; dropZone.style.display = 'none'; renderControls(); updatePreview(); });
      } else if (fileOrUrl instanceof File) {
        loadImage(fileOrUrl);
      } else if (fileOrUrl instanceof HTMLImageElement) {
        state.img = fileOrUrl;
        dropZone.style.display = 'none';
        renderControls();
        updatePreview();
      }
    }

    function renderControls() {
      U.clear(controls);

      /* preset chips */
      controls.appendChild(U.el('div', { class: 'panel-title', text: 'Style preset' }));
      var chips = U.el('div', { class: 'chip-row' });
      AA.image2ascii.PRESETS.forEach(function (p) {
        var chip = U.el('button', {
          class: 'chip' + (state.presetId === p.id ? ' active' : ''), text: p.name
        });
        chip.addEventListener('click', function () {
          state.presetId = p.id;
          state.ramp = p.ramp;
          state.colorMode = p.color;
          state.contrast = Math.round(p.contrast * 100);
          state.brightness = Math.round(p.brightness * 100);
          if (p.aspect) state.aspect = p.aspect; else state.aspect = 2;
          renderControls();
          updatePreview();
        });
        chips.appendChild(chip);
      });
      controls.appendChild(chips);

      controls.appendChild(U.el('div', { class: 'form-grid', style: { marginTop: '12px' } }, [
        U.el('div', { class: 'form-row' }, [
          U.el('label', { class: 'form-label', text: 'Width (chars)' }),
          numRange(20, 300, state.width, function (v) { state.width = v; updatePreview(); }, 1)
        ]),
        U.el('div', { class: 'form-row' }, [
          U.el('label', { class: 'form-label', text: 'Char aspect' }),
          (function () {
            var sel = U.el('select', { class: 'input' });
            [[1, '1:1 (square)'], [2, '2:1 (typical mono)'], [2.2, '2.2:1 (tall mono)'], [4, '4:1 (braille)']].forEach(function (a) {
              var o = U.el('option', { value: a[0], text: a[1] });
              if (a[0] === state.aspect) o.selected = true;
              sel.appendChild(o);
            });
            sel.addEventListener('change', function () { state.aspect = parseFloat(sel.value); updatePreview(); });
            return sel;
          })()
        ]),
        U.el('div', { class: 'form-row' }, [
          U.el('label', { class: 'form-label', text: 'Color mode' }),
          (function () {
            var sel = U.el('select', { class: 'input' });
            [['mono', 'Monochrome'], ['color', 'Full color'], ['gray', 'Grayscale'], ['colorize', 'Colorized mono']].forEach(function (a) {
              var o = U.el('option', { value: a[0], text: a[1] });
              if (a[0] === state.colorMode) o.selected = true;
              sel.appendChild(o);
            });
            sel.addEventListener('change', function () { state.colorMode = sel.value; updatePreview(); });
            return sel;
          })()
        ]),
        U.el('div', { class: 'form-row' }, [
          U.el('label', { class: 'form-label', text: 'Ramp' }),
          (function () {
            var sel = U.el('select', { class: 'input' });
            AA.charsets.RAMPS.forEach(function (r) {
              var o = U.el('option', { value: r.chars, text: r.name + '  “' + r.chars.trim().slice(0, 10) + '”' });
              if (r.chars === state.ramp) o.selected = true;
              sel.appendChild(o);
            });
            sel.addEventListener('change', function () { state.ramp = sel.value; updatePreview(); });
            return sel;
          })()
        ])
      ]));

      controls.appendChild(U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'Brightness' }),
        numRange(20, 300, state.brightness, function (v) { state.brightness = v; updatePreview(); }, 1, '%')
      ]));
      controls.appendChild(U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'Contrast' }),
        numRange(20, 300, state.contrast, function (v) { state.contrast = v; updatePreview(); }, 1, '%')
      ]));
      controls.appendChild(U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'Gamma' }),
        numRange(30, 300, state.gamma, function (v) { state.gamma = v; updatePreview(); }, 1, '%')
      ]));

      var checks = U.el('div', { style: { display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '10px' } });
      checks.appendChild(makeCheck('Invert', state.invert, function (v) { state.invert = v; updatePreview(); }));
      checks.appendChild(makeCheck('Dither (Bayer)', state.dither, function (v) { state.dither = v; updatePreview(); }));
      controls.appendChild(checks);

      controls.appendChild(U.el('div', { class: 'form-row' }, [
        U.el('label', { class: 'form-label', text: 'Place as' }),
        (function () {
          var sel = U.el('select', { class: 'input' });
          [['new', 'New layer (centered)'], ['replace', 'Replace active layer'], ['doc', 'New document']].forEach(function (a) {
            var o = U.el('option', { value: a[0], text: a[1] });
            if (a[0] === state.target) o.selected = true;
            sel.appendChild(o);
          });
          sel.addEventListener('change', function () { state.target = sel.value; });
          return sel;
        })()
      ]));
    }

    function numRange(min, max, val, onInput, step, unit) {
      var lbl = U.el('span', { class: 'slider-val', text: val + (unit || '') });
      var r = U.el('input', { type: 'range', min: min, max: max, value: val, step: step || 1, style: { flex: '1' } });
      r.addEventListener('input', function () {
        var v = parseInt(r.value, 10);
        lbl.textContent = v + (unit || '');
        onInput(v);
      });
      return U.el('div', { class: 'slider-row' }, [r, lbl]);
    }

    function makeCheck(label, val, onChange) {
      var cb = U.el('input', { type: 'checkbox' });
      cb.checked = !!val;
      cb.addEventListener('change', function () { onChange(cb.checked); });
      return U.el('label', { class: 'check' }, [cb, U.el('span', { text: label })]);
    }

    var previewTimer = null;
    function updatePreview() {
      if (!state.img) return;
      clearTimeout(previewTimer);
      previewTimer = setTimeout(function () {
        var conv = convertState();
        if (!conv) return;
        drawPreview(conv);
      }, 120);
    }

    function convertState() {
      return AA.image2ascii.convert(state.img, {
        width: state.width,
        ramp: state.ramp,
        aspect: state.aspect,
        brightness: state.brightness / 100,
        contrast: state.contrast / 100,
        gamma: state.gamma / 100,
        invert: state.invert,
        dither: state.dither,
        colorMode: state.colorMode === 'colorize' ? 'mono' : state.colorMode,
        colorize: state.colorMode === 'colorize',
        fgColor: state.fgColor
      });
    }

    function drawPreview(conv) {
      var s = AA.state.settings;
      var scale = Math.max(1, Math.min(6, Math.floor(560 / (conv.w * 7))));
      var cw = Math.max(4, Math.round(s.cellWidth * 0.7));
      var chh = Math.max(7, Math.round(s.cellHeight * 0.7));
      previewCanvas.width = conv.w * cw * scale;
      previewCanvas.height = conv.h * chh * scale;
      var ctx = previewCanvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.fillStyle = '#0c0e13';
      ctx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
      ctx.font = (s.fontSize * 0.7) + 'px ' + s.font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var y = 0; y < conv.h; y++) {
        for (var x = 0; x < conv.w; x++) {
          var c = conv.cells[y * conv.w + x];
          if (c.bg) { ctx.fillStyle = c.bg; ctx.fillRect(x * cw, y * chh, cw, chh); }
          if (c.ch !== ' ') {
            ctx.fillStyle = c.fg || '#e8ecf2';
            ctx.fillText(c.ch, x * cw + cw / 2, y * chh + chh / 2);
          }
        }
      }
    }

    function doConvert() {
      if (!state.img) { AA.ui.toast('Choose an image first', { error: true }); return false; }
      var conv = convertState();
      if (!conv) { AA.ui.toast('Conversion failed (image may be cross-origin)', { error: true }); return; }
      var doc = AA.app.doc();
      AA.history.beginStructural('Image → ASCII', doc);
      if (state.target === 'doc') {
        var newDoc = new AA.grid.Doc(conv.w, conv.h, 'ASCII image');
        AA.image2ascii.replaceLayer(newDoc, conv, 0);
        AA.history.finishStructural(doc);
        AA.app.loadDoc(newDoc, false);
        AA.history.clear();
      } else if (state.target === 'replace') {
        AA.image2ascii.replaceLayer(doc, conv, doc.active);
        AA.history.finishStructural(doc);
        AA.history.commit();
        AA.bus.emit('doc:dirty');
        AA.bus.emit('layers:changed');
      } else {
        var ox = Math.floor((doc.w - conv.w) / 2);
        var oy = Math.floor((doc.h - conv.h) / 2);
        AA.image2ascii.placeIntoDoc(doc, conv, Math.max(0, ox), Math.max(0, oy));
        AA.history.finishStructural(doc);
        AA.history.commit();
        AA.bus.emit('doc:dirty');
        AA.bus.emit('layers:changed');
      }
      AA.ui.toast('Converted ' + conv.w + '×' + conv.h + ' image to ASCII');
    }
  }

  function addReferenceImage(file) {
    function add(img) {
      var doc = AA.app.doc();
      AA.history.beginStructural('Add reference image', doc);
      var layer = doc.addLayer('Reference: ' + (img.dataset && img.dataset.name || 'image'));
      layer.refImage = img;
      layer.refOpacity = 0.55;
      img.dataset.src = img.src;
      AA.history.finishStructural(doc);
      AA.history.commit();
      AA.bus.emit('layers:changed');
      AA.bus.emit('doc:dirty');
      AA.ui.toast('Reference image added — visible behind the grid');
      AA.panels.selectTab('layers');
    }
    if (file instanceof HTMLImageElement) { add(file); return; }
    if (!file) {
      var inp = U.el('input', { type: 'file', accept: 'image/*' });
      inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.addEventListener('change', function () {
        if (inp.files[0]) pick(inp.files[0]);
        document.body.removeChild(inp);
      });
      inp.click();
      return;
    }
    pick(file);

    function pick(f) {
      U.readFileDataURL(f).then(function (url) {
        return U.loadImage(url).then(function (img) {
          img.dataset.name = f.name;
          add(img);
        });
      }).catch(function () { AA.ui.toast('Could not load image', { error: true }); });
    }
  }

  /* ================= new document ================= */
  function newDocumentDialog() {
    var w = 120, h = 40;
    var name = 'Untitled';
    var wInp = U.el('input', { type: 'number', class: 'input', value: w, min: 1, max: 600 });
    var hInp = U.el('input', { type: 'number', class: 'input', value: h, min: 1, max: 400 });
    var nameInp = U.el('input', { type: 'text', class: 'input', value: name });
    var presets = U.el('div', { class: 'chip-row' });
    [[40, 12], [80, 24], [100, 30], [120, 40], [160, 50], [200, 60]].forEach(function (p) {
      var chip = U.el('button', { class: 'chip', text: p[0] + '×' + p[1] });
      chip.addEventListener('click', function () { wInp.value = p[0]; hInp.value = p[1]; });
      presets.appendChild(chip);
    });

    var body = U.el('div', {}, [
      U.el('div', { class: 'form-row' }, [U.el('label', { class: 'form-label', text: 'Name' }), nameInp]),
      U.el('div', { class: 'form-row' }, [U.el('label', { class: 'form-label', text: 'Presets' }), presets]),
      U.el('div', { class: 'form-grid' }, [
        U.el('div', { class: 'form-row' }, [U.el('label', { class: 'form-label', text: 'Width (cells)' }), wInp]),
        U.el('div', { class: 'form-row' }, [U.el('label', { class: 'form-label', text: 'Height (cells)' }), hInp])
      ])
    ]);

    function create() {
      var ww = U.clamp(parseInt(wInp.value, 10) || 120, 1, 600);
      var hh = U.clamp(parseInt(hInp.value, 10) || 40, 1, 400);
      var doc = new AA.grid.Doc(ww, hh, nameInp.value.trim() || 'Untitled');
      AA.app.loadDoc(doc, true);
      AA.ui.toast('New document ' + ww + '×' + hh);
    }

    AA.ui.confirmIfDirty('Start a new document? Unsaved changes may be lost.').then(function (ok) {
      if (!ok) return;
      AA.ui.openModal({
        title: 'New document', body: body,
        buttons: [
          { label: 'Cancel' },
          { label: 'Create', primary: true, onClick: create }
        ],
        onEnter: create
      });
    });
  }

  /* ================= help / shortcuts / about ================= */
  var SHORTCUTS = [
    ['Brush tool', ['B']], ['Eraser', ['E']], ['Fill', ['G']], ['Line', ['L']],
    ['Rectangle', ['R']], ['Ellipse', ['O']], ['Gradient', ['D']], ['Text', ['T']],
    ['Eyedropper', ['I']], ['Stamp', ['S']], ['Select (rect)', ['M']], ['Lasso', ['Q']],
    ['Magic wand', ['W']], ['Move', ['V']], ['Pan', ['H']], ['Zoom', ['Z']],
    ['Undo', ['Ctrl', 'Z']], ['Redo', ['Ctrl', 'Y']], ['Copy', ['Ctrl', 'C']],
    ['Cut', ['Ctrl', 'X']], ['Paste', ['Ctrl', 'V']], ['Select all', ['Ctrl', 'A']],
    ['Deselect', ['Ctrl', 'D']], ['Clear', ['Del']], ['Save project', ['Ctrl', 'S']],
    ['Open', ['Ctrl', 'O']], ['Export', ['Ctrl', 'E']], ['New document', ['Ctrl', 'Shift', 'N']],
    ['Preferences', ['Ctrl', ',']], ['Swap colors', ['X']],
    ['Brush size −', ['[']], ['Brush size +', [']']],
    ['Zoom in', ['Ctrl', '+']], ['Zoom out', ['Ctrl', '−']],
    ['Fit view', ['Ctrl', '0']], ['Actual pixels', ['Ctrl', '1']], ['Toggle grid', ["'"]],
    ['Toggle panels', ['Tab']], ['Theme toggle', ['Ctrl', 'Shift', 'T']],
    ['Shortcuts dialog', ['?']], ['Pan (hold)', ['Space']], ['Sample background', ['Alt', 'click']],
    ['Constrain shape', ['Shift']]
  ];

  function shortcutsDialog() {
    var grid = U.el('div', { class: 'shortcut-grid' });
    SHORTCUTS.forEach(function (sc) {
      if (sc[2]) return; /* skip duplicates marked */
      var keys = U.el('div', { class: 'sc-keys' });
      sc[1].forEach(function (k) {
        if (k) keys.appendChild(U.el('kbd', { text: k }));
      });
      grid.appendChild(U.el('div', { class: 'shortcut-row' }, [
        U.el('span', { class: 'sc-desc', text: sc[0] }), keys
      ]));
    });
    AA.ui.openModal({
      title: 'Keyboard shortcuts',
      body: U.el('div', {}, [
        grid,
        U.el('p', { class: 'form-hint', style: { marginTop: '14px' }, text: 'On touch devices, one finger draws and two fingers pan/zoom. Two-finger tap = undo, three-finger tap = redo.' })
      ]),
      wide: true,
      buttons: [{ label: 'Close', primary: true }]
    });
  }

  function helpDialog() {
    AA.ui.openModal({
      title: 'Getting started',
      wide: true,
      body: U.el('div', {}, [
        U.el('h3', { style: { color: 'var(--text-0)', margin: '0 0 8px' }, text: 'Welcome to Ascii-arti' }),
        U.el('ol', { style: { paddingLeft: '20px', lineHeight: '1.8' } }, [
          U.el('li', { text: 'Pick a brush from the left rail — 14 brushes including airbrush, calligraphy, dither and shading ramps.' }),
          U.el('li', { text: 'Choose colors in the Color panel (FG/BG), set a character in the Chars panel, then draw.' }),
          U.el('li', { text: 'Use Select → Magic Wand or the Lasso to isolate areas, then fill, stroke or transform.' }),
          U.el('li', { text: 'Image → Convert image to ASCII turns photos into art; drop images straight onto the canvas.' }),
          U.el('li', { text: 'Layer panel supports opacity, blend modes, merge, duplicate and reference images.' }),
          U.el('li', { text: 'Export PNG, SVG, HTML, ANSI or plain text from File → Export. Save projects as .ascii-art.json.' })
        ]),
        U.el('p', { class: 'form-hint', style: { marginTop: '12px' }, text: 'Press ? anytime for the full shortcut list. Your work autosaves locally every few seconds.' })
      ]),
      buttons: [{ label: 'Start drawing', primary: true }]
    });
  }

  function aboutDialog() {
    AA.ui.openModal({
      title: 'About Ascii-arti',
      body: U.el('div', { style: { textAlign: 'center', padding: '8px 0' } }, [
        U.el('pre', {
          style: { fontFamily: 'var(--font-mono)', color: 'var(--accent)', fontSize: '13px', lineHeight: '1.3', margin: '0 0 12px' },
          text: '╔══════════════════╗\n║   A S C I I - A R T I   ║\n╚══════════════════╝'.replace('A S C I I - A R T I   ', '  A S C I I · A R T I  ')
        }),
        U.el('div', { style: { fontWeight: '700', fontSize: '16px', color: 'var(--text-0)' }, text: 'Ascii-arti' }),
        U.el('div', { class: 'form-hint', text: 'Version ' + (AA.VERSION || '1.0.0') + ' — professional web ASCII art studio' }),
        U.el('p', { style: { marginTop: '12px', lineHeight: '1.6' }, text: 'A full-featured, device-friendly studio for creating ASCII art: brushes, layers, selections, gradients, image conversion and rich export — running entirely in your browser.' }),
        U.el('p', { class: 'form-hint', text: 'No accounts. No servers. Your art stays on your device.' }),
        U.el('div', { style: { display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '14px' } }, [
          U.el('button', { class: 'btn btn-sm', text: 'Update log', onclick: function () { AA.ui.updatesDialog(); } }),
          U.el('button', { class: 'btn btn-sm', text: 'Shortcuts', onclick: function () { AA.ui.shortcutsDialog(); } })
        ])
      ]),
      buttons: [{ label: 'Close', primary: true }]
    });
  }

  AA.ui.settingsDialog = settingsDialog;
  AA.ui.documentSettingsDialog = documentSettingsDialog;
  AA.ui.canvasSizeDialog = canvasSizeDialog;
  AA.ui.imageToAsciiDialog = imageToAsciiDialog;
  AA.ui.addReferenceImage = addReferenceImage;
  AA.ui.newDocumentDialog = newDocumentDialog;
  AA.ui.shortcutsDialog = shortcutsDialog;
  AA.ui.helpDialog = helpDialog;
  AA.ui.aboutDialog = aboutDialog;
})(window.AA);
