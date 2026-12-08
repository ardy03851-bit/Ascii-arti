/* Ascii-arti — core utilities */
window.AA = window.AA || {};

AA.util = (function () {
  'use strict';

  /* ---------- DOM ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') { for (var s in v) node.style[s] = v[s]; }
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'dataset') { for (var d in v) node.dataset[d] = v[d]; }
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c === null || c === undefined || c === false) return;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return node;
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

  function on(target, type, handler, opts) {
    target.addEventListener(type, handler, opts);
    return function () { target.removeEventListener(type, handler, opts); };
  }

  /* ---------- math ---------- */
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist(x0, y0, x1, y1) { var dx = x1 - x0, dy = y1 - y0; return Math.sqrt(dx * dx + dy * dy); }

  var uidCounter = 0;
  function uid(prefix) { uidCounter += 1; return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + uidCounter.toString(36); }

  function debounce(fn, ms) {
    var t = null;
    var wrapped = function () {
      var args = arguments, self = this;
      if (t) clearTimeout(t);
      t = setTimeout(function () { t = null; fn.apply(self, args); }, ms);
    };
    wrapped.cancel = function () { if (t) { clearTimeout(t); t = null; } };
    return wrapped;
  }

  function throttle(fn, ms) {
    var last = 0, timer = null, lastArgs = null;
    return function () {
      var now = Date.now(); lastArgs = arguments; var self = this;
      if (now - last >= ms) { last = now; fn.apply(self, lastArgs); }
      else if (!timer) {
        timer = setTimeout(function () { timer = null; last = Date.now(); fn.apply(self, lastArgs); }, ms - (now - last));
      }
    };
  }

  /* ---------- events ---------- */
  function Emitter() { this._h = {}; }
  Emitter.prototype.on = function (ev, fn) {
    (this._h[ev] = this._h[ev] || []).push(fn);
    var self = this;
    return function () { self.off(ev, fn); };
  };
  Emitter.prototype.off = function (ev, fn) {
    var l = this._h[ev]; if (!l) return;
    var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1);
  };
  Emitter.prototype.emit = function (ev) {
    var l = this._h[ev]; if (!l || !l.length) return;
    var args = Array.prototype.slice.call(arguments, 1);
    l.slice().forEach(function (fn) { try { fn.apply(null, args); } catch (e) { console.error('[AA] handler error for', ev, e); } });
  };

  /* ---------- colors ---------- */
  function parseColor(str) {
    if (!str) return null;
    str = String(str).trim().toLowerCase();
    if (str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    if (str[0] === '#') {
      var hex = str.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        return {
          r: parseInt(hex[0] + hex[0], 16), g: parseInt(hex[1] + hex[1], 16),
          b: parseInt(hex[2] + hex[2], 16), a: hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1
        };
      }
      if (hex.length === 6 || hex.length === 8) {
        return {
          r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16), a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1
        };
      }
      return null;
    }
    var m = str.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      var parts = m[1].split(',').map(function (p) { return parseFloat(p); });
      return { r: parts[0] | 0, g: parts[1] | 0, b: parts[2] | 0, a: parts.length > 3 ? parts[3] : 1 };
    }
    return null;
  }

  function rgbToHex(r, g, b) {
    function h(v) { v = clamp(Math.round(v), 0, 255).toString(16); return v.length < 2 ? '0' + v : v; }
    return '#' + h(r) + h(g) + h(b);
  }

  function colorToHex(c) {
    if (!c) return '#000000';
    return rgbToHex(c.r, c.g, c.b);
  }

  function colorToCss(c, withAlpha) {
    if (!c) return 'transparent';
    if (c.a === 0) return 'transparent';
    if (withAlpha && c.a < 1) return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + (+c.a.toFixed(3)) + ')';
    return rgbToHex(c.r, c.g, c.b);
  }

  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    var h = 0, s = max === 0 ? 0 : d / max, v = max;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h: h, s: s, v: v };
  }

  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    var c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2, d = max - min;
    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return { h: h, s: s, l: l };
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
  }

  /* perceptual-ish color distance (weighted RGB) */
  function colorDist(c1, c2) {
    if (!c1 || !c2) return 999;
    var rmean = (c1.r + c2.r) / 2;
    var dr = c1.r - c2.r, dg = c1.g - c2.g, db = c1.b - c2.b;
    return Math.sqrt((2 + rmean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rmean) / 256) * db * db);
  }

  function mixColor(a, b, t) {
    if (!a || a.a === 0) return { r: b.r, g: b.g, b: b.b, a: b.a === undefined ? 1 : b.a };
    if (!b || b.a === 0) return { r: a.r, g: a.g, b: a.b, a: a.a === undefined ? 1 : a.a };
    return {
      r: Math.round(lerp(a.r, b.r, t)), g: Math.round(lerp(a.g, b.g, t)),
      b: Math.round(lerp(a.b, b.b, t)), a: lerp(a.a === undefined ? 1 : a.a, b.a === undefined ? 1 : b.a, t)
    };
  }

  function luminance(c) { return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255; }

  function contrastText(c) {
    return luminance(c) > 0.55 ? '#101318' : '#f2f5fa';
  }

  /* ANSI 256 palette */
  var ANSI256 = (function () {
    var table = new Array(256);
    var base = [
      '#000000', '#800000', '#008000', '#808000', '#000080', '#800080', '#008080', '#c0c0c0',
      '#808080', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff'
    ];
    for (var i = 0; i < 16; i++) table[i] = base[i];
    var levels = [0, 95, 135, 175, 215, 255];
    for (var r = 0; r < 6; r++) {
      for (var g = 0; g < 6; g++) {
        for (var b = 0; b < 6; b++) {
          table[16 + r * 36 + g * 6 + b] = rgbToHex(levels[r], levels[g], levels[b]);
        }
      }
    }
    for (var j = 0; j < 24; j++) {
      var v = 8 + j * 10;
      table[232 + j] = rgbToHex(v, v, v);
    }
    return table;
  })();

  /* ---------- storage ---------- */
  var storage = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(key);
        if (raw === null || raw === undefined) return fallback;
        return JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch (e) { console.warn('[AA] storage write failed', key, e); return false; }
    },
    remove: function (key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }
  };

  /* ---------- files ---------- */
  function download(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: filename || 'download' });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
  }

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error || new Error('read failed')); };
      reader.readAsText(file);
    });
  }

  function readFileDataURL(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error || new Error('read failed')); };
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('image load failed')); };
      img.src = src;
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function slugify(s) {
    return String(s || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled';
  }

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function isTypingTarget(t) {
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
  }

  return {
    $: $, $$: $$, el: el, clear: clear, on: on,
    clamp: clamp, lerp: lerp, dist: dist, uid: uid, debounce: debounce, throttle: throttle,
    Emitter: Emitter,
    parseColor: parseColor, rgbToHex: rgbToHex, colorToHex: colorToHex, colorToCss: colorToCss,
    rgbToHsv: rgbToHsv, hsvToRgb: hsvToRgb, rgbToHsl: rgbToHsl, hslToRgb: hslToRgb,
    colorDist: colorDist, mixColor: mixColor, luminance: luminance, contrastText: contrastText,
    ANSI256: ANSI256,
    storage: storage, download: download, readFile: readFile, readFileDataURL: readFileDataURL,
    loadImage: loadImage, escapeHtml: escapeHtml, slugify: slugify, formatBytes: formatBytes,
    isTypingTarget: isTypingTarget
  };
})();
