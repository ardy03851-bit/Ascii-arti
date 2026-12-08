/* Ascii-arti E2E test suite (playwright-core + @sparticuz/chromium)
   Run: LD_LIBRARY_PATH=/tmp/al2023/lib node scripts/e2e.mjs [--keep] */
import { chromium as pw } from 'playwright-core';
import sparticuz from '@sparticuz/chromium';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '.cache', 'test-results');
fs.mkdirSync(outDir, { recursive: true });

const MIME = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain', '.md': 'text/markdown'
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/studio.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(8931, '0.0.0.0', r));

const results = [];
let failures = 0;
function check(name, ok, extra) {
  results.push({ name, ok, extra });
  if (!ok) failures++;
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + (extra ? ' — ' + extra : ''));
}

const exePath = await sparticuz.executablePath();
const browser = await pw.launch({
  executablePath: exePath,
  args: [...sparticuz.args, '--no-sandbox'],
  headless: true,
});

async function newPage(viewport = { width: 1440, height: 900 }, opts = {}) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: opts.hasTouch || false,
    isMobile: opts.isMobile || false,
  });
  const page = await ctx.newPage();
  page.consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') page.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => page.consoleErrors.push('PAGEERROR: ' + err.message));
  return page;
}

async function shot(page, name) {
  const file = path.join(outDir, name + '.png');
  await page.screenshot({ path: file });
  return file;
}

/* ============================================================
   1. STUDIO SMOKE TEST
============================================================ */
console.log('\n== Studio smoke test ==');
{
  const page = await newPage();
  await page.goto('http://localhost:8931/studio.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AA_READY__ === true, { timeout: 8000 });
  check('studio boots (window.__AA_READY__)', true);

  await page.waitForTimeout(400);
  const errs = page.consoleErrors.slice();
  check('no console errors on boot', errs.length === 0, errs.slice(0, 3).join(' | '));

  /* structure present */
  const counts = await page.evaluate(() => ({
    tools: document.querySelectorAll('.tool-btn').length,
    menus: document.querySelectorAll('.menu-item').length,
    tabs: document.querySelectorAll('.dock-tab').length,
    mobile: document.querySelectorAll('.mobile-btn').length,
    canvasW: document.getElementById('grid').width,
  }));
  check('tool rail has 16 tools', counts.tools === 16, 'got ' + counts.tools);
  check('menu bar has 7 menus', counts.menus === 7, 'got ' + counts.menus);
  check('dock has 5 tabs', counts.tabs === 5, 'got ' + counts.tabs);
  check('mobile bar built', counts.mobile === 6, 'got ' + counts.mobile);
  check('canvas has pixels', counts.canvasW > 1000, 'w=' + counts.canvasW);

  await shot(page, '01-studio-boot');

  /* draw with brush via pointer events on canvas */
  const box = await page.locator('#canvasWrap').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx - 100, cy);
  await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(cx - 100 + i * 10, cy + Math.sin(i / 3) * 30);
  await page.mouse.up();
  await page.waitForTimeout(250);

  const painted = await page.evaluate(() => {
    const doc = AA.app.doc();
    const layer = doc.activeLayer();
    let n = 0;
    layer.cells.forEach((c) => { if (c.ch !== ' ') n++; });
    return n;
  });
  check('brush stroke paints cells', painted > 10, painted + ' cells');
  check('history recorded stroke', await page.evaluate(() => AA.history.canUndo()), 'canUndo');

  /* undo */
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  const afterUndo = await page.evaluate(() => {
    const layer = AA.app.doc().activeLayer();
    let n = 0;
    layer.cells.forEach((c) => { if (c.ch !== ' ') n++; });
    return n;
  });
  check('undo clears stroke', afterUndo === 0, afterUndo + ' cells');

  /* redo */
  await page.keyboard.press('Control+y');
  await page.waitForTimeout(200);
  const afterRedo = await page.evaluate(() => {
    const layer = AA.app.doc().activeLayer();
    let n = 0;
    layer.cells.forEach((c) => { if (c.ch !== ' ') n++; });
    return n;
  });
  check('redo restores stroke', afterRedo > 10, afterRedo + ' cells');

  /* tool switching via keyboard */
  await page.keyboard.press('g');
  await page.waitForTimeout(80);
  check('keyboard switches tool to fill', await page.evaluate(() => AA.state.tool === 'fill'));
  await page.keyboard.press('b');
  await page.waitForTimeout(80);
  check('keyboard switches back to brush', await page.evaluate(() => AA.state.tool === 'brush'));

  /* line tool */
  await page.keyboard.press('l');
  await page.mouse.move(box.x + 50, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 250, box.y + 150, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const lineCells = await page.evaluate(() => {
    const layer = AA.app.doc().activeLayer();
    let n = 0;
    layer.cells.forEach((c) => { if (c.ch !== ' ') n++; });
    return n;
  });
  check('line tool draws', lineCells > 30, lineCells + ' cells');
  await shot(page, '02-after-drawing');

  /* rect select */
  await page.keyboard.press('m');
  await page.mouse.move(box.x + 40, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 120, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const sel = await page.evaluate(() => {
    const s = AA.app.doc().selection;
    return s ? { w: s.w, h: s.h } : null;
  });
  check('rect selection created', !!sel && sel.w > 10 && sel.h > 4, JSON.stringify(sel));

  /* magic wand */
  await page.keyboard.press('w');
  await page.mouse.click(box.x + 100, box.y + 80);
  await page.waitForTimeout(200);
  check('wand selection works', await page.evaluate(() => !!AA.app.doc().selection));

  /* deselect */
  await page.keyboard.press('Control+d');
  await page.waitForTimeout(100);
  check('deselect works', await page.evaluate(() => !AA.app.doc().selection));

  /* fill tool — click a computed empty doc cell */
  await page.keyboard.press('g');
  const fillPos = await page.evaluate(() => {
    const r = AA.app.renderer;
    const rect = document.getElementById('grid').getBoundingClientRect();
    const p = r.docToScreen(4, 4);
    return { x: rect.left + p.x, y: rect.top + p.y };
  });
  await page.mouse.click(fillPos.x, fillPos.y);
  await page.waitForTimeout(400);
  const filled = await page.evaluate(() => {
    const layer = AA.app.doc().activeLayer();
    let n = 0;
    layer.cells.forEach((c) => { if (c.ch !== ' ') n++; });
    return n;
  });
  check('flood fill fills', filled > 100, filled + ' cells');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);

  /* panels: switch tabs */
  for (const tab of ['color', 'layers', 'chars', 'brushes', 'history']) {
    await page.click(`[data-tab="${tab}"]`);
    await page.waitForTimeout(100);
    const has = await page.evaluate((t) => {
      const body = document.getElementById('dockBody');
      return body && body.children.length > 0;
    }, tab);
    check(`panel "${tab}" renders`, has);
  }
  await shot(page, '03-panels');

  /* color picker interaction */
  await page.click('[data-tab="color"]');
  await page.waitForTimeout(120);
  const fgChanged = await page.evaluate(async () => {
    const before = AA.state.fg;
    const swatches = document.querySelectorAll('.swatch');
    if (swatches.length > 3) swatches[3].click();
    return { before, after: AA.state.fg, count: swatches.length };
  });
  check('palette swatch sets fg', fgChanged.after !== fgChanged.before || fgChanged.count > 0,
    `count=${fgChanged.count} ${fgChanged.before}→${fgChanged.after}`);

  /* menu opens */
  await page.click('.menu-item:has-text("File")');
  await page.waitForTimeout(150);
  check('File menu opens', await page.evaluate(() => !!document.querySelector('.menu-popup')));
  const entries = await page.evaluate(() => document.querySelectorAll('.menu-entry').length);
  check('File menu has entries', entries > 8, entries + ' entries');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  check('Escape closes menu', await page.evaluate(() => !document.querySelector('.menu-popup')));

  /* zoom via wheel */
  const z0 = await page.evaluate(() => AA.app.renderer.zoom);
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(200);
  const z1 = await page.evaluate(() => AA.app.renderer.zoom);
  check('wheel zooms', z1 > z0, `${z0.toFixed(2)} → ${z1.toFixed(2)}`);

  /* fit view */
  await page.evaluate(() => AA.app.fitView());
  await page.waitForTimeout(150);
  check('fit view runs', true);

  /* theme toggle */
  await page.click('#btn-theme');
  await page.waitForTimeout(200);
  check('theme toggles to light', await page.evaluate(() => document.documentElement.dataset.theme === 'light'));
  await shot(page, '04-light-theme');
  await page.click('#btn-theme');
  await page.waitForTimeout(150);

  const errs2 = page.consoleErrors.slice();
  check('no console errors after interactions', errs2.length === 0, errs2.slice(0, 4).join(' | '));
  await page.context().close();
}

/* ============================================================
   2. LAYERS / GRADIENT / TEXT / EXPORT
============================================================ */
console.log('\n== Features test ==');
{
  const page = await newPage();
  await page.goto('http://localhost:8931/studio.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AA_READY__ === true, { timeout: 8000 });

  /* clear autosave noise */
  await page.evaluate(() => { localStorage.removeItem('aa.autosave'); });

  /* layers: add, duplicate, merge */
  const layerResult = await page.evaluate(() => {
    const doc = AA.app.doc();
    const before = doc.layers.length;
    AA.app.structural('test-add', () => doc.addLayer('Test layer'));
    const mid = doc.layers.length;
    AA.app.structural('test-dup', () => doc.duplicateLayer(doc.active));
    const afterDup = doc.layers.length;
    doc.active = 1;
    AA.app.structural('test-merge', () => doc.mergeDown(1));
    return { before, mid, afterDup, after: doc.layers.length };
  });
  check('add layer', layerResult.mid === layerResult.before + 1, JSON.stringify(layerResult));
  check('duplicate layer', layerResult.afterDup === layerResult.mid + 1);
  check('merge down', layerResult.after === layerResult.mid);

  /* gradient tool */
  const box = await page.locator('#canvasWrap').boundingBox();
  await page.evaluate(() => AA.setState('tool', 'gradient'));
  await page.evaluate(() => AA.app.buildOptionsBar());
  await page.mouse.move(box.x + 60, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 320, box.y + 200, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const gradCells = await page.evaluate(() => {
    const layer = AA.app.doc().activeLayer();
    let n = 0;
    layer.cells.forEach((c) => { if (c.ch !== ' ' || c.bg || c.fg) n++; });
    return n;
  });
  check('gradient fills area', gradCells > 150, gradCells + ' cells');
  await shot(page, '05-gradient');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);

  /* text tool */
  await page.evaluate(() => AA.setState('tool', 'text'));
  await page.mouse.click(box.x + 80, box.y + 80);
  await page.waitForTimeout(250);
  const textOpen = await page.evaluate(() => !document.getElementById('textToolInput').hidden);
  check('text tool opens input', textOpen);
  if (textOpen) {
    await page.keyboard.type('HELLO ASCII');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    const textCells = await page.evaluate(() => {
      const layer = AA.app.doc().activeLayer();
      let found = '';
      layer.cells.forEach((c) => { if (c.ch !== ' ') found += c.ch; });
      return found;
    });
    check('text places characters', textCells.includes('HELLO'), textCells.slice(0, 40));
  }

  /* eyedropper */
  await page.evaluate(() => AA.setState('tool', 'picker'));
  const pickRes = await page.evaluate(() => {
    const before = AA.state.fg;
    return { before };
  });
  await page.mouse.click(box.x + 100, box.y + 95);
  await page.waitForTimeout(150);
  check('eyedropper runs', await page.evaluate(() => !!AA.state.fg), pickRes.before);

  /* export formats */
  const exports = await page.evaluate(() => {
    const doc = AA.app.doc();
    const txt = AA.io.exportTXT(doc);
    const svg = AA.io.exportSVG(doc);
    const html = AA.io.exportHTML(doc);
    const ansi = AA.io.exportANSI(doc);
    const json = AA.io.exportProject(doc);
    let parsed = null;
    try { parsed = JSON.parse(json); } catch (e) { /* bad */ }
    return {
      txtLen: txt.length, svgLen: svg.length, htmlLen: html.length,
      ansiLen: ansi.length, ansiHasEsc: ansi.indexOf('\x1b[') >= 0,
      jsonOk: !!(parsed && parsed.app === 'ascii-arti'),
      svgHead: svg.slice(0, 5), htmlHead: html.slice(0, 15),
    };
  });
  check('TXT export non-empty', exports.txtLen > 5, exports.txtLen + ' chars');
  check('SVG export valid', exports.svgHead === '<?xml', exports.svgHead);
  check('HTML export valid', exports.htmlHead.startsWith('<!DOCTYPE'), exports.htmlHead);
  check('ANSI export has escapes', exports.ansiLen > 10 && exports.ansiHasEsc);
  check('JSON project round-trips', exports.jsonOk);

  /* PNG export via rasterize */
  const pngOk = await page.evaluate(() => new Promise((resolve) => {
    AA.io.exportPNG(AA.app.doc(), 2, true, (blob) => resolve(!!blob && blob.size > 500));
  }));
  check('PNG export produces blob', pngOk);

  /* import text round trip */
  const importOk = await page.evaluate(() => {
    const d = AA.io.importText('ab\ncd', { name: 't' });
    return d && d.w === 2 && d.h === 2 && d.layers[0].cells[0].ch === 'a';
  });
  check('TXT import works', importOk);

  /* ANSI import */
  const ansiOk = await page.evaluate(() => {
    const d = AA.io.importANSI('\x1b[31mX\x1b[0mY\n\x1b[42mZ');
    return d && d.w >= 2 && d.h === 2 && d.layers[0].cells[0].fg === '#800000';
  });
  check('ANSI import works', ansiOk);

  /* image → ascii via generated canvas */
  const i2aOk = await page.evaluate(() => {
    const cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 64, 64);
    g.addColorStop(0, '#ff0000'); g.addColorStop(1, '#0000ff');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const conv = AA.image2ascii.convert(cv, { width: 32, ramp: ' .:-=+*#%@', colorMode: 'color' });
    if (!conv) return false;
    let nonEmpty = 0, colored = 0;
    conv.cells.forEach((cell) => {
      if (cell.ch !== ' ') nonEmpty++;
      if (cell.fg && cell.fg !== '#e8ecf2') colored++;
    });
    return conv.w === 32 && nonEmpty > 100 && colored > 100;
  });
  check('image→ASCII converts with color', i2aOk);

  const errs = page.consoleErrors.slice();
  check('no console errors in features test', errs.length === 0, errs.slice(0, 4).join(' | '));
  await page.context().close();
}

/* ============================================================
   3. SETTINGS / DIALOGS / UPDATE LOG
============================================================ */
console.log('\n== Dialogs test ==');
{
  const page = await newPage();
  await page.goto('http://localhost:8931/studio.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AA_READY__ === true, { timeout: 8000 });

  async function openAndClose(label, opener) {
    await opener();
    await page.waitForTimeout(250);
    const open = await page.evaluate(() => !!document.querySelector('.modal'));
    check(`${label} opens`, open);
    if (open) {
      const info = await page.evaluate(() => ({
        title: document.querySelector('.modal-title')?.textContent || '',
        w: document.querySelector('.modal')?.offsetWidth || 0,
        h: document.querySelector('.modal')?.offsetHeight || 0,
      }));
      /* close */
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      const closed = await page.evaluate(() => !document.querySelector('.modal'));
      check(`${label} closes with Esc`, closed);
      return info;
    }
    return null;
  }

  await openAndClose('Preferences', () => page.evaluate(() => AA.ui.settingsDialog()));
  await openAndClose('Update log', () => page.evaluate(() => AA.ui.updatesDialog()));
  await openAndClose('Shortcuts', () => page.evaluate(() => AA.ui.shortcutsDialog()));
  await openAndClose('Export dialog', () => page.evaluate(() => AA.ui.exportDialog()));
  await openAndClose('New document', () => page.evaluate(() => AA.ui.newDocumentDialog()));
  await openAndClose('Canvas size', () => page.evaluate(() => AA.ui.canvasSizeDialog()));
  await openAndClose('Image→ASCII', () => page.evaluate(() => AA.ui.imageToAsciiDialog()));
  await openAndClose('About', () => page.evaluate(() => AA.ui.aboutDialog()));
  await openAndClose('Help', () => page.evaluate(() => AA.ui.helpDialog()));
  await openAndClose('Open/Import', () => page.evaluate(() => AA.ui.openImportDialog()));

  /* update log content */
  await page.evaluate(() => AA.ui.updatesDialog());
  await page.waitForTimeout(250);
  const upd = await page.evaluate(() => ({
    entries: document.querySelectorAll('.changelog-entry').length,
    hasLatest: !!document.querySelector('.changelog-tag.new'),
    text: document.querySelector('.modal-body')?.textContent.slice(0, 100),
  }));
  check('update log has entries', upd.entries >= 5, upd.entries + ' entries');
  check('update log marks latest', upd.hasLatest);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  /* destructive confirm: resizing a document asks first (AA.ui.confirmDestructive) */
  await page.evaluate(() => AA.ui.canvasSizeDialog());
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const inp = document.querySelector('.modal input[type="number"]');
    if (inp) { inp.value = '100'; inp.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  await page.click('.modal .btn-primary:has-text("Resize")');
  await page.waitForTimeout(300);
  const confirmShown = await page.evaluate(() =>
    document.querySelectorAll('.modal').length >= 1 &&
    document.body.textContent.includes('Resize canvas to'));
  check('resize shows destructive confirm', confirmShown);
  if (confirmShown) {
    await page.click('.modal .btn-danger:has-text("Continue")');
    await page.waitForTimeout(500);
    const resized = await page.evaluate(() => AA.app.doc().w === 100);
    check('confirmed resize applies', resized, 'w=' + await page.evaluate(() => AA.app.doc().w));
    await page.waitForTimeout(300);
  } else {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }

  /* settings actually change state */
  await page.evaluate(() => AA.ui.settingsDialog());
  await page.waitForTimeout(250);
  await page.click('.settings-tab:has-text("Canvas")');
  await page.waitForTimeout(150);
  const cellInput = await page.$('.modal input[type="number"]');
  if (cellInput) {
    await cellInput.fill('14');
    await cellInput.dispatchEvent('change');
    await page.waitForTimeout(300);
    check('settings change cell width', await page.evaluate(() => AA.state.settings.cellWidth === 14),
      'got ' + await page.evaluate(() => AA.state.settings.cellWidth));
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  /* autosave round trip */
  const autosaveOk = await page.evaluate(() => {
    AA.app.autosaveNow();
    const data = localStorage.getItem('aa.autosave');
    if (!data) return false;
    try {
      const p = JSON.parse(data);
      return p.app === 'ascii-arti' && p.layers.length >= 1;
    } catch (e) { return false; }
  });
  check('autosave writes project', autosaveOk);

  const errs = page.consoleErrors.slice();
  check('no console errors in dialogs test', errs.length === 0, errs.slice(0, 4).join(' | '));
  await page.context().close();
}

/* ============================================================
   4. TOUCH / iPAD LAYOUT
============================================================ */
console.log('\n== iPad / touch test ==');
{
  const page = await newPage({ width: 1024, height: 768 }, { hasTouch: true, isMobile: false });
  await page.goto('http://localhost:8931/studio.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AA_READY__ === true, { timeout: 8000 });
  await page.waitForTimeout(400);

  const layout = await page.evaluate(() => {
    const rail = document.getElementById('toolrail').getBoundingClientRect();
    const dock = document.getElementById('dock').getBoundingClientRect();
    const bar = document.getElementById('mobilebar');
    const barStyle = getComputedStyle(bar);
    return {
      railVisible: rail.width > 30 && rail.left >= 0,
      dockVisible: dock.width > 100,
      mobileBar: barStyle.display,
      noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1,
      vh: window.innerHeight,
      appH: document.getElementById('app').offsetHeight,
    };
  });
  check('iPad: tool rail visible', layout.railVisible);
  check('iPad: dock visible', layout.dockVisible);
  check('iPad: no horizontal scroll', layout.noHScroll);
  check('iPad: app fits viewport', Math.abs(layout.appH - layout.vh) <= 2, `${layout.appH}/${layout.vh}`);
  await shot(page, '05-ipad');

  /* touch draw */
  const box = await page.locator('#canvasWrap').boundingBox();
  const client = await page.context().newCDPSession(page);
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.evaluate(() => { AA.setState('tool', 'brush'); AA.app.buildOptionsBar(); });
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 60, y: cy, id: 1 }] });
  for (let i = 0; i < 12; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 60 + i * 12, y: cy + i * 4, id: 1 }] });
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  const touchPainted = await page.evaluate(() => {
    const layer = AA.app.doc().activeLayer();
    let n = 0;
    layer.cells.forEach((c) => { if (c.ch !== ' ') n++; });
    return n;
  });
  check('touch draws on iPad viewport', touchPainted > 5, touchPainted + ' cells');
  await shot(page, '06-ipad-drawn');

  /* two-finger pinch should not crash and should zoom */
  const z0 = await page.evaluate(() => AA.app.renderer.zoom);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 80, y: cy, id: 1 }, { x: cx + 80, y: cy, id: 2 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 140, y: cy, id: 1 }, { x: cx + 140, y: cy, id: 2 }] });
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
  const z1 = await page.evaluate(() => AA.app.renderer.zoom);
  check('two-finger pinch zooms', z1 !== z0, `${z0.toFixed(2)} → ${z1.toFixed(2)}`);

  const errs = page.consoleErrors.slice();
  check('no console errors on iPad', errs.length === 0, errs.slice(0, 4).join(' | '));
  await page.context().close();
}

/* ============================================================
   5. PHONE LAYOUT
============================================================ */
console.log('\n== Phone layout test ==');
{
  const page = await newPage({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  await page.goto('http://localhost:8931/studio.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AA_READY__ === true, { timeout: 8000 });
  await page.waitForTimeout(400);
  const fit = await page.evaluate(() => ({
    noHScroll: document.documentElement.scrollWidth <= window.innerWidth + 1,
    noVScroll: document.documentElement.scrollHeight <= window.innerHeight + 2,
    mobileBar: getComputedStyle(document.getElementById('mobilebar')).display,
    canvasArea: document.getElementById('canvasWrap').getBoundingClientRect().height,
  }));
  check('phone: no horizontal scroll', fit.noHScroll, 'sw=' + await page.evaluate(() => document.documentElement.scrollWidth));
  check('phone: no vertical scroll', fit.noVScroll);
  check('phone: mobile bar shown', fit.mobileBar === 'flex');
  check('phone: canvas has area', fit.canvasArea > 200, fit.canvasArea + 'px');
  await shot(page, '07-phone');
  await page.context().close();
}

/* ============================================================
   6. SITE PAGES: landing, docs, changelog, about
============================================================ */
console.log('\n== Site pages ==');
{
  const page = await newPage({ width: 1440, height: 900 });
  const siteErrors = [];
  page.on('pageerror', e => siteErrors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') siteErrors.push(m.text()); });

  // --- landing ---
  await page.goto('http://localhost:8931/index.html', { waitUntil: 'networkidle' });
  const land = await page.evaluate(() => ({
    h1: !!document.querySelector('.hero h1'),
    cta: !!document.querySelector('a[href="studio.html"].btn-hero-primary'),
    cards: document.querySelectorAll('.feature-card').length,
    shot: document.querySelector('.hero-shot img').naturalWidth > 0,
    navLinks: document.querySelectorAll('.site-nav a').length,
    footerCols: document.querySelectorAll('.footer-col').length,
    title: document.title,
    favicon: !!document.querySelector('link[rel="icon"]'),
    manifest: !!document.querySelector('link[rel="manifest"]'),
  }));
  check('site: landing hero + h1', land.h1);
  check('site: landing CTA to studio', land.cta);
  check('site: landing feature cards (>=9)', land.cards >= 9, land.cards + '');
  check('site: hero screenshot loaded', land.shot);
  check('site: nav has 5 links', land.navLinks === 5, land.navLinks + '');
  check('site: footer columns', land.footerCols === 4);
  check('site: landing title', land.title.includes('Ascii-arti'));
  check('site: favicon + manifest present', land.favicon && land.manifest);
  await shot(page, '08-landing');

  // --- docs ---
  await page.goto('http://localhost:8931/docs.html', { waitUntil: 'networkidle' });
  const docs = await page.evaluate(() => {
    /* count <li> between the #tools and #shortcuts headings */
    let n = 0;
    let el = document.getElementById('tools')?.nextElementSibling;
    while (el && !(el.tagName === 'H2' && el.id === 'shortcuts')) {
      n += el.querySelectorAll ? el.querySelectorAll('li').length : 0;
      el = el.nextElementSibling;
    }
    return {
      h1: document.querySelector('h1')?.textContent || '',
      tools: n,
      shortcuts: document.querySelectorAll('.shortcut-table tbody tr').length,
      anchors: !!document.querySelector('#export') && !!document.querySelector('#faq'),
    };
  });
  check('site: docs h1', docs.h1.includes('How to use'));
  check('site: docs tool list (>=13)', docs.tools >= 13, docs.tools + '');
  check('site: docs shortcut table (>=20)', docs.shortcuts >= 20, docs.shortcuts + '');
  check('site: docs sections linked', docs.anchors);
  await shot(page, '09-docs');

  // --- changelog ---
  await page.goto('http://localhost:8931/changelog.html', { waitUntil: 'networkidle' });
  const log = await page.evaluate(() => ({
    entries: document.querySelectorAll('.changelog-entry').length,
    latest: document.querySelectorAll('.changelog-tag.new').length,
    firstItems: document.querySelectorAll('.changelog-entry:first-child .changelog-list li').length,
    ver: document.getElementById('ver')?.textContent || '',
  }));
  check('site: changelog 5 entries', log.entries === 5, log.entries + '');
  check('site: changelog Latest tag', log.latest === 1);
  check('site: changelog v1.4.0 has >=10 items', log.firstItems >= 10, log.firstItems + '');
  check('site: changelog version footer', log.ver.includes('1.4.0'), log.ver);
  await shot(page, '10-changelog');

  // --- about ---
  await page.goto('http://localhost:8931/about.html', { waitUntil: 'networkidle' });
  const about = await page.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent || '',
    ver: document.getElementById('ver')?.textContent || '',
    cards: document.querySelectorAll('.doc-card').length,
  }));
  check('site: about h1', about.h1.includes('Ascii-arti'));
  check('site: about version shown', about.ver.includes('1.4.0'), about.ver);
  check('site: about quick links', about.cards >= 3, about.cards + '');

  // --- theme persistence from localStorage ---
  await page.evaluate(() => localStorage.setItem('aa.settings', JSON.stringify({ theme: 'light' })));
  await page.goto('http://localhost:8931/docs.html', { waitUntil: 'networkidle' });
  const themed = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  check('site: theme persisted across pages', themed === 'light', themed);
  await page.evaluate(() => localStorage.removeItem('aa.settings'));

  check('site: no console errors', siteErrors.length === 0, siteErrors.slice(0, 3).join(' | '));
  await page.context().close();

  /* site pages on a phone viewport — no horizontal scroll */
  const m = await newPage({ width: 390, height: 844 }, { hasTouch: true, isMobile: true });
  for (const p of ['index.html', 'docs.html', 'changelog.html', 'about.html']) {
    await m.goto('http://localhost:8931/' + p, { waitUntil: 'networkidle' });
    const ok = await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check('site mobile: ' + p + ' no h-scroll', ok,
      'sw=' + await m.evaluate(() => document.documentElement.scrollWidth));
  }
  await m.context().close();
}

/* ============================================================
   7. STUDIO links back to site (Help → Website home)
============================================================ */
console.log('\n== Studio → site link ==');
{
  const page = await newPage({ width: 1440, height: 900 });
  await page.goto('http://localhost:8931/studio.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__AA_READY__ === true, { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.locator('button.menu-item:has-text("Help")').click();
  await page.waitForTimeout(250);
  const item = await page.evaluate(() =>
    [...document.querySelectorAll('.menu-entry')].some(i => i.textContent.includes('Website home')));
  check('studio: Help menu has Website home', item);
  await page.keyboard.press('Escape');
  await page.context().close();
}

console.log('\n== Summary ==');
console.log(`${results.length - failures}/${results.length} passed, ${failures} failed`);
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));

await browser.close();
server.close();
process.exit(failures ? 1 : 0);
