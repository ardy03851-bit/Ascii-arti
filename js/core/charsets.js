/* Ascii-arti — character sets, ramps, and pattern libraries */
(function (AA) {
  'use strict';

  var CHARSETS = [
    { id: 'standard', name: 'Standard', desc: 'Classic ASCII shading ramp', chars: ' .:-=+*#%@' },
    { id: 'standard8', name: 'Standard 8', desc: 'Compact classic ramp', chars: ' .:-=+#%@' },
    { id: 'blocks', name: 'Blocks', desc: 'Shade blocks ░▒▓█', chars: ' ░▒▓█' },
    { id: 'blocksWide', name: 'Blocks Wide', desc: 'Full block progression', chars: ' ▁▂▃▄▅▆▇█' },
    { id: 'quads', name: 'Quadrants', desc: 'Quadrant blocks ▖▗▘▙▚▛▜▝▟', chars: '▖▗▘▙▚▛▜▝▟█' },
    { id: 'braille', name: 'Braille', desc: 'Dot density braille', chars: ' ⠀⠄⠆⠇⠋⠙⠚⠒⠂⠂⠒⠲⠴⠦⠖⠒⠐⠐⠒⠓⠋⠉⠈⠈' },
    { id: 'dots', name: 'Dots', desc: 'Dot punctuation ramp', chars: ' ..::;;ii**##%%@@' },
    { id: 'binary', name: 'Binary', desc: '0 and 1 dithering', chars: ' 01' },
    { id: 'minimal', name: 'Minimal', desc: 'Space, dash, hash', chars: ' -#' },
    { id: 'blocksMono', name: 'Mono Blocks', desc: 'Space or block', chars: ' █' },
    { id: 'lines', name: 'Lines', desc: 'Line fragments ─│╱╲', chars: ' ─│╱╲┼' },
    { id: 'circles', name: 'Circles', desc: 'Circle growth', chars: ' ·oO0@' },
    { id: 'punch', name: 'Punch Card', desc: 'Sparse punch style', chars: ' ·+*' },
    { id: 'matrix', name: 'Matrix', desc: 'Katakana-style density', chars: ' ..::oorzfs028%@#WM' },
    { id: 'pixel', name: 'Pixel', desc: 'Two-level pixel art', chars: ' ░█' },
    { id: 'outline', name: 'Outline', desc: 'Edge detection look', chars: ' ·+xX#' }
  ];

  var RAMPS = [
    { id: 'standard', name: 'Standard', chars: ' .:-=+*#%@' },
    { id: 'standard8', name: 'Standard 8', chars: ' .:-=+#%@' },
    { id: 'blocks', name: 'Blocks', chars: ' ░▒▓█' },
    { id: 'blocksWide', name: 'Blocks Wide', chars: ' ▁▂▃▄▅▆▇█' },
    { id: 'dots', name: 'Dots', chars: ' ..:;+*#%@' },
    { id: 'binary', name: 'Binary', chars: ' 01' },
    { id: 'minimal', name: 'Minimal', chars: ' -#' },
    { id: 'circles', name: 'Circles', chars: ' ·oO0@' },
    { id: 'pixel', name: 'Pixel', chars: ' ░█' },
    { id: 'smooth', name: 'Smooth', chars: ' ░▒▓█' }
  ];

  /* ASCII-art decorative characters for borders and stamps */
  var STAMPS = [
    { id: 'heart', name: 'Heart', rows: ['  __  __ ', ' /  \\/  \\' , ' \\ \\  / / ', '  \\ \\/ / ', '   \\  /  ', '    \\/   '] },
    { id: 'star', name: 'Star', rows: ['    *    ', '   ***   ', '  *****  ', '******* ', '  *****  ', '   ***   '] },
    { id: 'diamond', name: 'Diamond', rows: ['   /\\   ', '  /  \\  ', ' /    \\ ', ' \\    / ', '  \\  /  ', '   \\/   '] },
    { id: 'box', name: 'Box', rows: ['+------+', '|      |', '|      |', '+------+'] },
    { id: 'frame', name: 'Frame', rows: ['┌────┐', '│    │', '│    │', '└────┘'] },
    { id: 'arrowR', name: 'Arrow →', rows: ['  ->  ', '====> ', '  ->  '] },
    { id: 'arrowD', name: 'Arrow ↓', rows: ['  |  ', '  v  ', '===  '] },
    { id: 'tree', name: 'Tree', rows: ['   *   ', '  ***  ', ' ***** ', '*******', '   |   '] },
    { id: 'skull', name: 'Skull', rows: ['  ___  ', ' /   \\ ', '| o o |', ' \\ - / ', '  \\_/  '] },
    { id: 'smile', name: 'Smile', rows: ['  ___  ', ' /   \\ ', '| ^ ^ |', ' \\ v / ', '  \\_/  '] }
  ];

  function getCharset(id) {
    for (var i = 0; i < CHARSETS.length; i++) if (CHARSETS[i].id === id) return CHARSETS[i];
    return CHARSETS[0];
  }
  function getRamp(id) {
    for (var i = 0; i < RAMPS.length; i++) if (RAMPS[i].id === id) return RAMPS[i];
    return RAMPS[0];
  }
  function getStamp(id) {
    for (var i = 0; i < STAMPS.length; i++) if (STAMPS[i].id === id) return STAMPS[i];
    return STAMPS[0];
  }

  function rampChar(ramp, t) {
    if (!ramp || !ramp.length) return ' ';
    var i = Math.round(Math.max(0, Math.min(1, t)) * (ramp.length - 1));
    return ramp.charAt(i);
  }

  AA.charsets = {
    CHARSETS: CHARSETS,
    RAMPS: RAMPS,
    STAMPS: STAMPS,
    getCharset: getCharset,
    getRamp: getRamp,
    getStamp: getStamp,
    rampChar: rampChar
  };
})(window.AA);
