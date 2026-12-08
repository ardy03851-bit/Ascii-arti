/* Ascii-arti — export & import: PNG, SVG, TXT, HTML, ANSI, JSON project, clipboard */
(function (AA) {
  'use strict';
  var U = AA.util;

  function docToText(doc, opts) {
    opts = opts || {};
    var lines = [];
    for (var y = 0; y < doc.h; y++) {
      var row = '';
      for (var x = 0; x < doc.w; x++) {
        var layer = opts.layer !== undefined ? doc.layers[opts.layer] : topCharAt(doc, x, y);
        row += layer ? layer.ch : ' ';
      }
      lines.push(opts.trimEnd === false ? row : row.replace(/\s+$/, ''));
    }
    return lines.join('\n');
  }

  /* topmost visible non-space char at cell */
  function topCharAt(doc, x, y) {
    for (var i = doc.layers.length - 1; i >= 0; i--) {
      var l = doc.layers[i];
      if (!l.visible) continue;
      var c = l.cells[y * l.w + x];
      if (c && c.ch && c.ch !== ' ') return c;
    }
    /* fall back to any bg color */
    for (var j = doc.layers.length - 1; j >= 0; j--) {
      var l2 = doc.layers[j];
      if (!l2.visible) continue;
      var c2 = l2.cells[y * l2.w + x];
      if (c2 && c2.bg) return c2;
    }
    return null;
  }

  /* Flatten composite of visible layers into cell matrix */
  function flattenCells(doc) {
    var out = new Array(doc.w * doc.h);
    for (var i = 0; i < out.length; i++) out[i] = { ch: ' ', fg: null, bg: null };
    for (var li = 0; li < doc.layers.length; li++) {
      var l = doc.layers[li];
      if (!l.visible || l.refImage) continue;
      var op = l.opacity;
      for (var i2 = 0; i2 < l.cells.length; i2++) {
        var c = l.cells[i2];
        var dst = out[i2];
        if (c.ch === ' ' && !c.bg && !c.fg) continue;
        if (c.bg) {
          if (dst.bg && op < 0.999) {
            var mixed = U.mixColor(U.parseColor(dst.bg), U.parseColor(c.bg), op);
            dst.bg = U.colorToHex(mixed);
          } else dst.bg = c.bg;
        }
        if (c.ch && c.ch !== ' ') {
          if (dst.fg && op < 0.999 && dst.ch !== ' ') {
            var mixedFg = U.mixColor(U.parseColor(dst.fg), U.parseColor(c.fg || '#ffffff'), op);
            dst.ch = c.ch; dst.fg = U.colorToHex(mixedFg);
          } else {
            dst.ch = c.ch; dst.fg = c.fg || '#e8ecf2';
          }
        }
      }
    }
    return out;
  }

  /* ---------- TXT ---------- */
  function exportTXT(doc, opts) {
    opts = opts || {};
    var cells = flattenCells(doc);
    var lines = [];
    for (var y = 0; y < doc.h; y++) {
      var row = '';
      for (var x = 0; x < doc.w; x++) row += cells[y * doc.w + x].ch;
      lines.push(opts.trimEnd === false ? row : row.replace(/\s+$/, ''));
    }
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    return lines.join('\n') + '\n';
  }

  /* ---------- ANSI (truecolor) ---------- */
  function exportANSI(doc, opts) {
    opts = opts || {};
    var cells = flattenCells(doc);
    var out = [];
    var curFg = null, curBg = null;
    for (var y = 0; y < doc.h; y++) {
      for (var x = 0; x < doc.w; x++) {
        var c = cells[y * doc.w + x];
        if (c.bg && c.bg !== curBg) {
          var b = U.parseColor(c.bg);
          out.push('\x1b[48;2;' + b.r + ';' + b.g + ';' + b.b + 'm');
          curBg = c.bg;
        } else if (!c.bg && curBg) { out.push('\x1b[49m'); curBg = null; }
        if (c.ch !== ' ' || c.bg) {
          var fgHex = c.fg || '#e8ecf2';
          if (fgHex !== curFg) {
            var f = U.parseColor(fgHex);
            out.push('\x1b[38;2;' + f.r + ';' + f.g + ';' + f.b + 'm');
            curFg = fgHex;
          }
          out.push(c.ch);
        } else {
          out.push(' ');
        }
      }
      out.push('\x1b[0m\n');
      curFg = null; curBg = null;
    }
    return out.join('');
  }

  /* ---------- SVG ---------- */
  function exportSVG(doc, opts) {
    opts = opts || {};
    var s = AA.state.settings;
    var cw = s.cellWidth, chh = s.cellHeight;
    var w = doc.w * cw, h = doc.h * chh;
    var cells = flattenCells(doc);
    var parts = [];
    parts.push('<?xml version="1.0" encoding="UTF-8"?>');
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" font-family=\'' + U.escapeHtml(s.font.replace(/"/g, "'")) + '\' font-size="' + s.fontSize + '">');
    if (!opts.transparent) {
      parts.push('<rect width="100%" height="100%" fill="' + (s.bgMode === 'solid' ? s.bgColor : '#12151b') + '"/>');
    }
    /* bg runs */
    for (var y = 0; y < doc.h; y++) {
      var runBg = null, runStart = 0;
      for (var x = 0; x <= doc.w; x++) {
        var bg = x < doc.w ? (cells[y * doc.w + x].bg || null) : null;
        if (bg !== runBg) {
          if (runBg) {
            parts.push('<rect x="' + (runStart * cw) + '" y="' + (y * chh) + '" width="' + ((x - runStart) * cw) + '" height="' + chh + '" fill="' + runBg + '"/>');
          }
          runBg = bg; runStart = x;
        }
      }
    }
    /* fg text runs */
    var fontSize = s.fontSize;
    for (var y2 = 0; y2 < doc.h; y2++) {
      var runColor = null, runStr = '', runStart2 = 0;
      for (var x2 = 0; x2 <= doc.w; x2++) {
        var c = x2 < doc.w ? cells[y2 * doc.w + x2] : null;
        var fg = c && c.ch && c.ch !== ' ' ? (c.fg || '#e8ecf2') : null;
        if (fg && fg === runColor) {
          runStr += c.ch;
        } else {
          if (runColor && runStr) {
            parts.push('<text x="' + ((runStart2 + runStr.length / 2) * cw) + '" y="' + (y2 * chh + chh / 2) + '" fill="' + runColor + '" text-anchor="middle" dominant-baseline="central" xml:space="preserve">' + U.escapeHtml(runStr) + '</text>');
          }
          if (fg) { runColor = fg; runStart2 = x2; runStr = c.ch; }
          else { runColor = null; runStr = ''; }
        }
      }
      if (runColor && runStr) {
        parts.push('<text x="' + ((runStart2 + runStr.length / 2) * cw) + '" y="' + (y2 * chh + chh / 2) + '" fill="' + runColor + '" text-anchor="middle" dominant-baseline="central" xml:space="preserve">' + U.escapeHtml(runStr) + '</text>');
      }
    }
    parts.push('</svg>');
    return parts.join('\n');
  }

  /* ---------- HTML standalone ---------- */
  function exportHTML(doc, opts) {
    opts = opts || {};
    var s = AA.state.settings;
    var cells = flattenCells(doc);
    var lines = [];
    lines.push('<!DOCTYPE html>');
    lines.push('<html lang="en"><head><meta charset="utf-8">');
    lines.push('<title>' + U.escapeHtml(doc.name) + ' — ASCII art</title>');
    lines.push('<style>');
    lines.push('body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:' + (opts.transparent ? '#12151b' : (s.bgMode === 'solid' ? s.bgColor : '#12151b')) + ';}');
    lines.push('pre{font-family:' + s.font + ';font-size:' + s.fontSize + 'px;line-height:1.125;letter-spacing:0;margin:0;padding:24px;}');
    lines.push('span{white-space:pre;}');
    lines.push('</style></head><body><pre>');
    for (var y = 0; y < doc.h; y++) {
      var rowParts = [];
      var runColor = null, runStr = '';
      for (var x = 0; x <= doc.w; x++) {
        var c = x < doc.w ? cells[y * doc.w + x] : null;
        var fg = c && c.ch && c.ch !== ' ' ? (c.fg || '#e8ecf2') : null;
        var bg = c ? c.bg : null;
        var key = fg + '|' + bg;
        var prevKey = runColor;
        if (fg === null && !bg) {
          if (runStr) { rowParts.push(emitRun(runColor, runStr)); runStr = ''; runColor = null; }
          continue;
        }
        var cellKey = (fg || '') + '|' + (bg || '');
        if (runStr && cellKey !== prevKey) {
          rowParts.push(emitRun(runColor, runStr));
          runStr = ''; runColor = null;
        }
        runColor = cellKey;
        runStr += c.ch;
      }
      if (runStr) rowParts.push(emitRun(runColor, runStr));
      lines.push(rowParts.join(''));
      if (y < doc.h - 1) lines.push('\n');
    }
    lines.push('</pre></body></html>');
    return lines.join('');

    function emitRun(key, str) {
      if (!key) return U.escapeHtml(str);
      var parts = key.split('|');
      var fg = parts[0], bg = parts[1];
      var style = '';
      if (fg) style += 'color:' + fg + ';';
      if (bg) style += 'background:' + bg + ';';
      return '<span style="' + style + '">' + U.escapeHtml(str) + '</span>';
    }
  }

  /* ---------- PNG ---------- */
  function exportPNG(doc, scale, transparent, cb) {
    var renderer = AA.app && AA.app.renderer;
    var canvas;
    if (renderer) {
      renderer.setExportRef(!transparent && AA.state.settings.showRefInExport !== false);
      canvas = renderer.rasterize(scale || 4, transparent !== false);
      renderer.setExportRef(true);
    } else {
      canvas = document.createElement('canvas');
      canvas.width = 10; canvas.height = 10;
    }
    canvas.toBlob(function (blob) { cb(blob); }, 'image/png');
  }

  /* ---------- Project JSON ---------- */
  function exportProject(doc) {
    var data = doc.serialize();
    data.settings = {
      cellWidth: AA.state.settings.cellWidth,
      cellHeight: AA.state.settings.cellHeight,
      font: AA.state.settings.font,
      fontSize: AA.state.settings.fontSize
    };
    return JSON.stringify(data);
  }

  function importProject(json) {
    var data = typeof json === 'string' ? JSON.parse(json) : json;
    var doc = AA.grid.Doc.deserialize(data);
    if (data.settings) {
      AA.setState('settings', Object.assign({}, AA.state.settings, data.settings));
    }
    return doc;
  }

  /* ---------- TXT import ---------- */
  function importText(text, opts) {
    opts = opts || {};
    var lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    var w = 0;
    lines.forEach(function (l) { if (l.length > w) w = l.length; });
    if (!w || !lines.length) return null;
    var doc = new AA.grid.Doc(w, lines.length, opts.name || 'Imported text');
    var layer = doc.layers[0];
    layer.name = 'Imported';
    lines.forEach(function (line, y) {
      for (var x = 0; x < line.length; x++) {
        var ch = line.charAt(x);
        if (ch === ' ') continue;
        layer.cells[y * w + x] = { ch: ch, fg: AA.state.fg, bg: null };
      }
    });
    return doc;
  }

  /* ---------- ANSI import (basic 16/256/truecolor SGR) ---------- */
  function importANSI(text, opts) {
    opts = opts || {};
    var lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    var maxW = 0;
    var ANSI16 = ['#000000', '#800000', '#008000', '#808000', '#000080', '#800080', '#008080', '#c0c0c0', '#808080', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff'];

    var parsed = lines.map(function (line) {
      var cells = [];
      var fg = null, bg = null;
      var i = 0;
      while (i < line.length) {
        if (line.charCodeAt(i) === 27 && line.charAt(i + 1) === '[') {
          var j = line.indexOf('m', i);
          if (j < 0) break;
          var seq = line.slice(i + 2, j).split(';');
          var k = 0;
          while (k < seq.length) {
            var n = parseInt(seq[k], 10) || 0;
            if (n === 0) { fg = null; bg = null; }
            else if (n === 39) fg = null;
            else if (n === 49) bg = null;
            else if (n >= 30 && n <= 37) fg = ANSI16[n - 30];
            else if (n >= 90 && n <= 97) fg = ANSI16[n - 90 + 8];
            else if (n >= 40 && n <= 47) bg = ANSI16[n - 40];
            else if (n >= 100 && n <= 107) bg = ANSI16[n - 100 + 8];
            else if (n === 38 || n === 48) {
              var mode = parseInt(seq[k + 1], 10);
              if (mode === 5) {
                var idx = parseInt(seq[k + 2], 10);
                var hex = U.ANSI256[idx] || '#000000';
                if (n === 38) fg = hex; else bg = hex;
                k += 2;
              } else if (mode === 2) {
                var r = parseInt(seq[k + 2], 10) || 0;
                var g = parseInt(seq[k + 3], 10) || 0;
                var b = parseInt(seq[k + 4], 10) || 0;
                var hx = U.rgbToHex(r, g, b);
                if (n === 38) fg = hx; else bg = hx;
                k += 4;
              }
            }
            k++;
          }
          i = j + 1;
          continue;
        }
        var ch = line.charAt(i);
        cells.push({ ch: ch === '\t' ? '    ' : ch, fg: fg, bg: bg });
        i++;
      }
      if (cells.length > maxW) maxW = cells.length;
      return cells;
    });

    if (!maxW || !parsed.length) return null;
    var doc = new AA.grid.Doc(maxW, parsed.length, opts.name || 'ANSI import');
    var layer = doc.layers[0];
    layer.name = 'ANSI';
    parsed.forEach(function (row, y) {
      row.forEach(function (c, x) {
        if (c.ch === ' ' && !c.bg) return;
        layer.cells[y * maxW + x] = { ch: c.ch, fg: c.fg, bg: c.bg };
      });
    });
    return doc;
  }

  /* ---------- palette import/export (.gpl / json) ---------- */
  function exportGPL(palette, name) {
    var out = ['GIMP Palette', 'Name: ' + (name || 'Ascii-arti'), 'Columns: 8', '#'];
    palette.forEach(function (hex) {
      var c = U.parseColor(hex);
      if (!c) return;
      out.push(c.r + '\t' + c.g + '\t' + c.b + '\t' + (name || 'color'));
    });
    return out.join('\n') + '\n';
  }

  function importPalette(text) {
    var out = [];
    if (/GIMP Palette/i.test(text)) {
      text.split('\n').forEach(function (line) {
        if (/^\s*\d+\s+\d+\s+\d+/.test(line)) {
          var p = line.trim().split(/\s+/);
          out.push(U.rgbToHex(+p[0], +p[1], +p[2]));
        }
      });
    } else if (text.trim().charAt(0) === '[' || text.trim().charAt(0) === '{') {
      try {
        var data = JSON.parse(text);
        var arr = Array.isArray(data) ? data : (data.palette || []);
        arr.forEach(function (hex) { if (typeof hex === 'string' && hex[0] === '#') out.push(hex.toLowerCase()); });
      } catch (e) { /* not json palette */ }
    } else {
      text.split(/[\s,;]+/).forEach(function (tok) {
        if (/^#?[0-9a-f]{6}$/i.test(tok)) out.push((tok[0] === '#' ? tok : '#' + tok).toLowerCase());
      });
    }
    return out;
  }

  AA.io = {
    docToText: docToText,
    flattenCells: flattenCells,
    exportTXT: exportTXT,
    exportANSI: exportANSI,
    exportSVG: exportSVG,
    exportHTML: exportHTML,
    exportPNG: exportPNG,
    exportProject: exportProject,
    importProject: importProject,
    importText: importText,
    importANSI: importANSI,
    exportGPL: exportGPL,
    importPalette: importPalette
  };
})(window.AA);
