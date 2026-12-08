/* Generate PNG favicons + ICO from assets/favicon.svg using headless Chromium */
import { chromium as pw } from 'playwright-core';
import sparticuz from '@sparticuz/chromium';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const assets = path.join(root, 'assets');
const svg = fs.readFileSync(path.join(assets, 'favicon.svg'), 'utf8');

const sizes = [16, 32, 48, 64, 180, 192, 512];
const exePath = await sparticuz.executablePath();
const browser = await pw.launch({
  executablePath: exePath,
  args: [...sparticuz.args, '--no-sandbox'],
  headless: true,
});

const page = await browser.newPage();
for (const size of sizes) {
  const html = `<!DOCTYPE html><html><head><style>
    html,body{margin:0;padding:0;background:transparent;}
    img{display:block;width:${size}px;height:${size}px;}
  </style></head><body><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body></html>`;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(html);
  await page.waitForTimeout(60);
  const buf = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  const outName = size === 180 ? 'apple-touch-icon.png' : size === 192 ? 'icon-192.png' : size === 512 ? 'icon-512.png' : `favicon-${size}.png`;
  fs.writeFileSync(path.join(assets, outName), buf);
  console.log('wrote', outName, buf.length, 'bytes');
}

/* Build ICO (PNG-embedded) from 16/32/48 */
function makeICO(pngs) {
  // pngs: [{size, data}]
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);      // reserved
  header.writeUInt16LE(1, 2);      // type: icon
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = [];
  const datas = [];
  for (const p of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(p.size === 256 ? 0 : p.size, 0); // width
    e.writeUInt8(p.size === 256 ? 0 : p.size, 1); // height
    e.writeUInt8(0, 2);   // palette
    e.writeUInt8(0, 3);   // reserved
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // bpp
    e.writeUInt32LE(p.data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += p.data.length;
    entries.push(e);
    datas.push(p.data);
  }
  return Buffer.concat([header, ...entries, ...datas]);
}

const icoPngs = [16, 32, 48].map((s) => ({
  size: s,
  data: fs.readFileSync(path.join(assets, `favicon-${s}.png`)),
}));
fs.writeFileSync(path.join(assets, 'favicon.ico'), makeICO(icoPngs));
console.log('wrote favicon.ico');

await browser.close();
console.log('DONE');
