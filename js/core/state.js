/* Ascii-arti — application state store */
(function (AA) {
  'use strict';
  var U = AA.util;

  var DEFAULT_SETTINGS = {
    /* grid / rendering */
    cellWidth: 10,
    cellHeight: 18,
    font: '"SFMono-Regular", "Cascadia Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace',
    fontSize: 16,
    showGrid: false,
    gridColor: 'rgba(128,140,160,0.18)',
    smoothText: true,
    bgMode: 'checker',          /* checker | solid | transparent */
    bgColor: '#12151b',
    /* brush defaults */
    brushSize: 1,
    brushOpacity: 100,
    autoOpacity: true,
    autoSize: false,
    pressureSize: true,
    pressureOpacity: true,
    spacing: 0.25,
    flow: 100,
    scatter: 0,
    hardness: 100,
    /* ui */
    theme: 'dark',              /* dark | light */
    accent: '#5b9dff',
    panelSide: 'right',
    showTooltips: true,
    confirmDestructive: true,
    autosave: true,
    autosaveMs: 4000,
    haptic: true,
    /* selection */
    marchingAnts: true,
    /* export defaults */
    exportScale: 4,
    exportTransparent: true,
    name: 'Untitled'
  };

  var DEFAULT_PALETTE = [
    '#000000', '#1d2430', '#3d4654', '#6b7686', '#9aa5b5', '#c9d1dc', '#ffffff', '#f4f7fb',
    '#ff5f57', '#ff9f43', '#ffd93d', '#6bcb77', '#4fc3f7', '#5b9dff', '#a78bfa', '#f472b6',
    '#8b1e3f', '#d43f3f', '#e07b39', '#c9a227', '#3f9d63', '#2f9e9e', '#3b6fd4', '#7c3aed',
    '#30c5d2', '#76d7c4', '#f8c471', '#f1948a', '#85c1e9', '#bb8fce', '#f7f9f9', '#5d6d7e'
  ];

  var state = {
    settings: Object.assign({}, DEFAULT_SETTINGS, U.storage.get('aa.settings', {})),
    palette: U.storage.get('aa.palette', DEFAULT_PALETTE.slice()),
    recentColors: U.storage.get('aa.recent', []),
    fg: U.storage.get('aa.fg', '#f4f7fb'),
    bg: U.storage.get('aa.bg', '#000000'),
    char: U.storage.get('aa.char', '#'),
    charsetId: U.storage.get('aa.charsetId', 'standard'),
    rampId: U.storage.get('aa.rampId', 'standard'),
    tool: 'brush',
    toolOpts: Object.assign({
      fillMode: 'fg',            /* fg | bg | both | char */
      shapeFill: 'fill',         /* fill | stroke */
      gradientType: 'linear',    /* linear | radial | angular */
      gradientChars: false,
      wandTolerance: 40,
      wandContiguous: true,
      selectMode: 'new',         /* new | add | subtract | intersect */
      lineWidth: 1,
      textPreset: 'block',
      stampDensity: 60
    }, U.storage.get('aa.toolOpts', {})),
    colorMode: 'fg',             /* which channel brush paints: fg | bg | both */
    brushId: U.storage.get('aa.brushId', 'pencil'),
    brushCustom: U.storage.get('aa.brushCustom', null),
    historyLimit: 120,
    clip: null,                  /* internal clipboard buffer */
    lastExport: null
  };

  var bus = new U.Emitter();

  function saveSettings() {
    U.storage.set('aa.settings', state.settings);
  }
  var saveSettingsDebounced = U.debounce(saveSettings, 300);

  function set(key, value, meta) {
    var old = state[key];
    state[key] = value;
    if (key === 'settings') saveSettingsDebounced();
    else if (key === 'toolOpts') U.storage.set('aa.toolOpts', value);
    else if (key === 'palette') U.storage.set('aa.palette', value);
    else if (key === 'recentColors') U.storage.set('aa.recent', value);
    else if (key === 'fg') U.storage.set('aa.fg', value);
    else if (key === 'bg') U.storage.set('aa.bg', value);
    else if (key === 'char') U.storage.set('aa.char', value);
    else if (key === 'charsetId') U.storage.set('aa.charsetId', value);
    else if (key === 'rampId') U.storage.set('aa.rampId', value);
    else if (key === 'brushId') U.storage.set('aa.brushId', value);
    bus.emit('change:' + key, value, old, meta);
    bus.emit('change', key, value, old, meta);
  }

  function setSetting(key, value) {
    if (state.settings[key] === value) return;
    state.settings[key] = value;
    saveSettingsDebounced();
    bus.emit('setting:' + key, value);
    bus.emit('setting', key, value);
    bus.emit('change', 'settings.' + key, value);
  }

  function pushRecent(hex) {
    if (!hex) return;
    var list = state.recentColors.filter(function (c) { return c !== hex; });
    list.unshift(hex);
    if (list.length > 14) list.length = 14;
    set('recentColors', list);
  }

  function setColor(which, hex, opts) {
    hex = String(hex).toLowerCase();
    set(which, hex);
    if (which === 'fg' || which === 'bg') pushRecent(hex);
    if (opts && opts.swapMode !== false) {
      /* painting with bg color switches channel to bg automatically if requested */
    }
  }

  function resetSettings() {
    state.settings = Object.assign({}, DEFAULT_SETTINGS);
    saveSettings();
    bus.emit('setting', '*', state.settings);
    bus.emit('change', 'settings');
  }

  AA.state = state;
  AA.bus = bus;
  AA.settings = {
    DEFAULT: DEFAULT_SETTINGS,
    DEFAULT_PALETTE: DEFAULT_PALETTE,
    save: saveSettings,
    set: setSetting,
    reset: resetSettings
  };
  AA.setState = set;
  AA.setColor = setColor;
})(window.AA);
