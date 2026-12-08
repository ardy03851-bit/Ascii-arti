/* Ascii-arti — menu bar */
(function (AA) {
  'use strict';
  var U = AA.util;

  var MENUS = [
    {
      id: 'file', label: 'File', items: function () {
        return [
          { label: 'New…', key: 'Ctrl+Shift+N', onClick: function () { AA.ui.newDocumentDialog(); } },
          { label: 'Open / Import…', key: 'Ctrl+O', onClick: function () { AA.ui.openImportDialog(); } },
          { sep: true },
          { label: 'Save project', key: 'Ctrl+S', onClick: function () { AA.ui.saveProject(); } },
          { label: 'Save project as…', onClick: function () { AA.ui.saveProject(true); } },
          { label: 'Autosave now', onClick: function () { AA.ui.autosaveNow(); } },
          { sep: true },
          { label: 'Export…', key: 'Ctrl+E', onClick: function () { AA.ui.exportDialog(); } },
          {
            label: 'Quick export', submenu: function () {
              return [
                { label: 'PNG image', icon: '▣', onClick: function () { AA.ui.quickExport('png'); } },
                { label: 'Plain text (.txt)', icon: '≡', onClick: function () { AA.ui.quickExport('txt'); } },
                { label: 'SVG vector', icon: '◇', onClick: function () { AA.ui.quickExport('svg'); } },
                { label: 'HTML page', icon: '<>', onClick: function () { AA.ui.quickExport('html'); } },
                { label: 'ANSI colored', icon: '⌘', onClick: function () { AA.ui.quickExport('ansi'); } },
                { label: 'Project (.json)', icon: '{}', onClick: function () { AA.ui.quickExport('json'); } }
              ];
            }
          },
          {
            label: 'Copy as', submenu: function () {
              return [
                { label: 'Plain text', icon: '≡', onClick: function () { AA.ui.copyAs('text'); } },
                { label: 'Rich HTML', icon: '<>', onClick: function () { AA.ui.copyAs('html'); } },
                { label: 'PNG image', icon: '▣', onClick: function () { AA.ui.copyAs('png'); } }
              ];
            }
          },
          { sep: true },
          { label: 'Document settings…', icon: '⚙', onClick: function () { AA.ui.documentSettingsDialog(); } },
          { label: 'Preferences…', key: 'Ctrl+,', onClick: function () { AA.ui.settingsDialog(); } }
        ];
      }
    },
    {
      id: 'edit', label: 'Edit', items: function () {
        var h = AA.history;
        return [
          { label: 'Undo' + (h.undoLabel() ? ' “' + h.undoLabel() + '”' : ''), key: 'Ctrl+Z', disabled: !h.canUndo(), onClick: function () { AA.ui.doUndo(); } },
          { label: 'Redo' + (h.redoLabel() ? ' “' + h.redoLabel() + '”' : ''), key: 'Ctrl+Y', disabled: !h.canRedo(), onClick: function () { AA.ui.doRedo(); } },
          { sep: true },
          { label: 'Cut', key: 'Ctrl+X', onClick: function () { AA.ui.clipboardAction('cut'); } },
          { label: 'Copy', key: 'Ctrl+C', onClick: function () { AA.ui.clipboardAction('copy'); } },
          { label: 'Paste', key: 'Ctrl+V', onClick: function () { AA.ui.clipboardAction('paste'); } },
          { label: 'Clear', key: 'Del', onClick: function () { AA.ui.clearCells(); } },
          { sep: true },
          { label: 'Fill selection…', key: 'Shift+F5', onClick: function () { AA.ui.fillDialog(); } },
          { label: 'Stroke selection…', onClick: function () { AA.ui.strokeDialog(); } },
          { sep: true },
          { label: 'Preferences…', key: 'Ctrl+,', onClick: function () { AA.ui.settingsDialog(); } }
        ];
      }
    },
    {
      id: 'select', label: 'Select', items: function () {
        return [
          { label: 'All', key: 'Ctrl+A', onClick: function () { AA.app.cmdSelectAll(); } },
          { label: 'Deselect', key: 'Ctrl+D', onClick: function () { AA.app.cmdDeselect(); } },
          { label: 'Invert', key: 'Ctrl+Shift+I', onClick: function () { AA.app.cmdInvertSelection(); } },
          { sep: true },
          { label: 'Grow by 1', onClick: function () { AA.app.cmdGrowSelection(1); } },
          { label: 'Shrink by 1', onClick: function () { AA.app.cmdShrinkSelection(1); } },
          { sep: true },
          { label: 'By color (magic wand)', icon: '/', onClick: function () { AA.setState('tool', 'wand'); AA.app.syncToolUI(); AA.ui.toast('Click a cell to select matching area'); } },
          { label: 'Freehand (lasso)', icon: '()', onClick: function () { AA.setState('tool', 'lasso'); AA.app.syncToolUI(); } },
          { sep: true },
          {
            label: 'Selection mode', submenu: function () {
              return ['new', 'add', 'subtract', 'intersect'].map(function (m) {
                return {
                  label: m.charAt(0).toUpperCase() + m.slice(1),
                  checked: AA.state.toolOpts.selectMode === m,
                  onClick: function () {
                    var opts = Object.assign({}, AA.state.toolOpts, { selectMode: m });
                    AA.setState('toolOpts', opts);
                  }
                };
              });
            }
          }
        ];
      }
    },
    {
      id: 'view', label: 'View', items: function () {
        var s = AA.state.settings;
        return [
          { label: 'Zoom in', key: 'Ctrl++', onClick: function () { AA.app.zoomBy(1.25); } },
          { label: 'Zoom out', key: 'Ctrl+-', onClick: function () { AA.app.zoomBy(1 / 1.25); } },
          { label: 'Fit to view', key: 'Ctrl+0', onClick: function () { AA.app.fitView(); } },
          { label: '100%', key: 'Ctrl+1', onClick: function () { AA.app.zoomTo(1); } },
          { sep: true },
          { label: 'Show grid lines', checked: s.showGrid, onClick: function () { AA.settings.set('showGrid', !s.showGrid); AA.app.renderer.requestRender(); } },
          { label: 'Show reference images', checked: AA.app.renderer.showRef, onClick: function () { AA.app.renderer.showRef = !AA.app.renderer.showRef; AA.app.renderer.requestRender(); } },
          { label: 'Marching ants', checked: s.marchingAnts, onClick: function () { AA.settings.set('marchingAnts', !s.marchingAnts); AA.app.renderer.requestRender(); } },
          { sep: true },
          {
            label: 'Canvas background', submenu: function () {
              return [
                { label: 'Checkerboard', checked: s.bgMode === 'checker', onClick: function () { AA.settings.set('bgMode', 'checker'); } },
                { label: 'Solid color…', checked: s.bgMode === 'solid', onClick: function () { AA.settings.set('bgMode', 'solid'); } },
                { label: 'Transparent', checked: s.bgMode === 'transparent', onClick: function () { AA.settings.set('bgMode', 'transparent'); } }
              ];
            }
          },
          { sep: true },
          { label: 'Toggle panels', key: 'Tab', onClick: function () { AA.app.toggleDock(); } },
          { label: 'Toggle theme', key: 'Ctrl+Shift+T', onClick: function () { AA.app.toggleTheme(); } },
          { label: 'Fullscreen', key: 'F11', onClick: function () { AA.app.toggleFullscreen(); } }
        ];
      }
    },
    {
      id: 'image', label: 'Image', items: function () {
        return [
          { label: 'Convert image to ASCII…', icon: '*', onClick: function () { AA.ui.imageToAsciiDialog(); } },
          { label: 'Add image as reference…', icon: 'img', onClick: function () { AA.ui.addReferenceImage(); } },
          { sep: true },
          { label: 'Canvas size…', onClick: function () { AA.ui.canvasSizeDialog(); } },
          { label: 'Resize layer to canvas', onClick: function () { AA.app.cmdFitLayer(); } },
          { sep: true },
          { label: 'Flip horizontal', onClick: function () { AA.app.cmdFlip('h'); } },
          { label: 'Flip vertical', onClick: function () { AA.app.cmdFlip('v'); } },
          { label: 'Rotate 90° CW', onClick: function () { AA.app.cmdRotate(90); } },
          { label: 'Rotate 90° CCW', onClick: function () { AA.app.cmdRotate(-90); } },
          { sep: true },
          {
            label: 'Adjust', submenu: function () {
              return [
                { label: 'Invert colors', onClick: function () { AA.app.cmdAdjust('invert'); } },
                { label: 'Grayscale', onClick: function () { AA.app.cmdAdjust('gray'); } },
                { label: 'Boost contrast', onClick: function () { AA.app.cmdAdjust('contrast'); } },
                { label: 'Threshold 50%', onClick: function () { AA.app.cmdAdjust('threshold'); } },
                { label: 'Remove background chars', onClick: function () { AA.app.cmdAdjust('clean'); } }
              ];
            }
          },
          {
            label: 'Shuffle chars', submenu: function () {
              return [
                { label: 'Randomize chars in selection', onClick: function () { AA.app.cmdShuffleChars('random'); } },
                { label: 'Density remap (ramp)', onClick: function () { AA.app.cmdShuffleChars('ramp'); } },
                { label: 'Uppercase', onClick: function () { AA.app.cmdShuffleChars('upper'); } },
                { label: 'Lowercase', onClick: function () { AA.app.cmdShuffleChars('lower'); } }
              ];
            }
          }
        ];
      }
    },
    {
      id: 'layer', label: 'Layer', items: function () {
        var doc = AA.app.doc();
        return [
          { label: 'New layer', key: 'Ctrl+Shift+L', onClick: function () { AA.panels.render(); document.querySelector('[data-tab="layers"]').click(); } },
          { label: 'Duplicate layer', onClick: function () { AA.ui.layerAction('duplicate'); } },
          { label: 'Delete layer', onClick: function () { AA.ui.layerAction('delete'); } },
          { sep: true },
          { label: 'Merge down', disabled: !doc || doc.active === 0, onClick: function () { AA.ui.layerAction('merge'); } },
          { label: 'Flatten image', onClick: function () { AA.ui.layerAction('flatten'); } },
          { sep: true },
          { label: 'Clear layer', onClick: function () { AA.ui.layerAction('clear'); } },
          { label: 'Toggle visibility', onClick: function () { AA.ui.layerAction('visibility'); } },
          { label: 'Toggle lock', onClick: function () { AA.ui.layerAction('lock'); } }
        ];
      }
    },
    {
      id: 'help', label: 'Help', items: function () {
        return [
          { label: 'Keyboard shortcuts', key: '?', onClick: function () { AA.ui.shortcutsDialog(); } },
          { label: 'What’s new — update log', icon: '★', onClick: function () { AA.ui.updatesDialog(); } },
          { sep: true },
          { label: 'Getting started', onClick: function () { AA.ui.helpDialog(); } },
          { label: 'Website home', onClick: function () { window.location.href = 'index.html'; } },
          { label: 'About Ascii-arti', onClick: function () { AA.ui.aboutDialog(); } }
        ];
      }
    }
  ];

  var openPopup = null;
  var openBtn = null;

  function closePopup() {
    if (openPopup && openPopup.parentNode) openPopup.parentNode.removeChild(openPopup);
    if (openBtn) openBtn.classList.remove('open');
    openPopup = null;
    openBtn = null;
  }

  function buildEntry(item, depth) {
    if (item.sep) return U.el('div', { class: 'menu-sep' });
    if (item.title) return U.el('div', { class: 'menu-title', text: item.title });

    var btn = U.el('button', { class: 'menu-entry' });
    if (item.disabled) btn.disabled = true;

    var check = U.el('span', { class: 'menu-check' });
    if (item.checked !== undefined) check.textContent = item.checked ? '✓' : '';
    btn.appendChild(check);

    if (item.icon) btn.appendChild(U.el('span', { class: 'menu-icon', text: item.icon }));
    else btn.appendChild(U.el('span', { class: 'menu-icon', text: '' }));

    btn.appendChild(U.el('span', { text: item.label }));

    var hasSub = typeof item.submenu === 'function';
    if (hasSub) btn.appendChild(U.el('span', { class: 'menu-key', text: '▸' }));
    else if (item.key) btn.appendChild(U.el('span', { class: 'menu-key', text: item.key }));

    if (hasSub) {
      btn.addEventListener('mouseenter', function () {
        /* replace current popup contents with submenu at same anchor */
        var items = item.submenu();
        showSubmenu(btn, items, depth + 1);
      });
    } else if (!item.disabled) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        closePopup();
        if (item.onClick) item.onClick();
      });
      btn.addEventListener('mouseenter', function () {
        /* close deeper submenus when hovering a sibling */
        var popups = document.querySelectorAll('.menu-popup');
        for (var i = popups.length - 1; i >= 0; i--) {
          if (parseInt(popups[i].dataset.depth || '0', 10) > depth) {
            popups[i].parentNode.removeChild(popups[i]);
          }
        }
      });
    }
    return btn;
  }

  function showPopup(anchorBtn, items, depth) {
    closeAll(depth);
    var popup = U.el('div', { class: 'menu-popup' });
    popup.dataset.depth = depth;
    items.forEach(function (item) {
      popup.appendChild(buildEntry(item, depth));
    });
    document.body.appendChild(popup);

    /* position */
    var rect = anchorBtn.getBoundingClientRect();
    var pw = popup.offsetWidth, ph = popup.offsetHeight;
    var left, top;
    if (depth === 0) {
      left = rect.left;
      top = rect.bottom + 2;
    } else {
      left = rect.right + 1;
      top = rect.top - 5;
      if (left + pw > window.innerWidth - 8) left = rect.left - pw - 1;
    }
    if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, rect.top - ph - 2);
    popup.style.left = left + 'px';
    popup.style.top = top + 'px';

    if (depth === 0) {
      openPopup = popup;
      openBtn = anchorBtn;
      anchorBtn.classList.add('open');
    }
    return popup;
  }

  function showSubmenu(btn, items, depth) {
    showPopup(btn, items, depth);
  }

  function closeAll(depth) {
    var popups = document.querySelectorAll('.menu-popup');
    for (var i = 0; i < popups.length; i++) {
      if (depth === undefined || parseInt(popups[i].dataset.depth || '0', 10) >= depth) {
        popups[i].parentNode.removeChild(popups[i]);
      }
    }
    if (depth === undefined || depth === 0) {
      if (openBtn) openBtn.classList.remove('open');
      openPopup = null;
      openBtn = null;
    }
  }

  function init() {
    var nav = document.getElementById('menus');
    MENUS.forEach(function (m) {
      var btn = U.el('button', { class: 'menu-item', text: m.label, role: 'menuitem' });
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (openBtn === btn) { closePopup(); return; }
        showPopup(btn, typeof m.items === 'function' ? m.items() : m.items, 0);
      });
      btn.addEventListener('mouseenter', function () {
        if (openBtn && openBtn !== btn) {
          showPopup(btn, typeof m.items === 'function' ? m.items() : m.items, 0);
        }
      });
      nav.appendChild(btn);
    });

    document.addEventListener('click', function (e) {
      if (openPopup && !openPopup.contains(e.target) && e.target !== openBtn && !(openBtn && openBtn.contains(e.target))) {
        closeAll();
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAll();
    }, true);
    window.addEventListener('blur', function () { closeAll(); });
    window.addEventListener('resize', function () { closeAll(); });
  }

  AA.menus = { init: init, close: closeAll };
})(window.AA);
