// Decode every shipped sprite in Chromium; screenshots are review contact sheets.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { 建筑蓝图表 } from '../../../src/星陨之后/共用/建筑目录.ts';

const source = resolve('src/星陨之后/界面/基地全景'),
  out = resolve('qa-local/base-panorama');
const manifest = JSON.parse(await readFile(resolve(source, 'assets.json'), 'utf8'));
const assets = await Promise.all(
  Object.entries(manifest).map(async ([key, path]) => ({
    key,
    url: 'data:image/webp;base64,' + (await readFile(resolve(source, path))).toString('base64'),
  })),
);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
try {
  const page = await browser.newPage({ viewport: { width: 1220, height: 1060 } });
  const checks = await page.evaluate(async assets => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 384;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const results = [];
    for (const { key, url } of assets) {
      const image = new Image();
      image.src = url;
      await image.decode();
      context.clearRect(0, 0, 384, 384);
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(0, 0, 384, 384).data;
      let clear = 0,
        opaque = 0;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 8) clear++;
        if (pixels[i] > 240) opaque++;
      }
      results.push({
        key,
        width: image.width,
        height: image.height,
        transparent: clear / (384 * 384),
        solid: opaque / (384 * 384),
      });
    }
    return results;
  }, assets);
  for (const item of checks) {
    assert.equal(item.width, 384);
    assert.equal(item.height, 384);
    assert.ok(item.transparent >= 0.1 && item.solid > 0.05, `${item.key}: invalid alpha or blank artwork`);
  }
  await mkdir(out, { recursive: true });
  const byKey = Object.fromEntries(assets.map(asset => [asset.key, asset.url]));
  const groups = 建筑蓝图表.filter(b => assets.some(asset => asset.key.startsWith(b.ID + ':')));
  const css =
    '<style>*{box-sizing:border-box}body{margin:0;padding:18px;background:#e8dfc6;color:#33382c;font:14px system-ui}.row{display:grid;grid-template-columns:100px repeat(6,1fr);align-items:center;border-bottom:1px solid #a69b7d;padding:12px 0}.card{padding:6px;text-align:center}.card img{width:150px;height:150px;object-fit:contain;background:#4a5945;border-radius:8px}.card p{margin:4px 0}.missing{display:grid;place-items:center;height:150px;color:#81745b}</style>';
  const rows = groups.map(
    b =>
      `<div class="row"><b>${b.名称}</b>${Array.from({ length: b.最大等级 }, (_, index) => {
        const url = byKey[`${b.ID}:${index + 1}`];
        return `<div class="card">${url ? `<img src="${url}">` : '<div class="missing">待完成</div>'}<p>${index + 1} 级</p></div>`;
      }).join('')}</div>`,
  );
  await writeFile(resolve(out, 'gallery.html'), '<meta charset="utf-8">' + css + rows.join(''));
  for (let i = 0; i < rows.length; i += 5) {
    await page.setContent(css + rows.slice(i, i + 5).join(''));
    await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
    await page.screenshot({ path: resolve(out, `art-${i / 5 + 1}.png`), fullPage: true });
  }
  await writeFile(
    resolve(out, 'art-decoding.json'),
    JSON.stringify({ status: 'PASS', count: checks.length, checks }, null, 2),
  );
  console.log(`PASS ${checks.length} sprites: offline decode, 384px, true alpha, nonempty artwork`);
} finally {
  await browser.close();
}
