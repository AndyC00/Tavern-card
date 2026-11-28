// Packaging conversion only: preserve the generated artwork/alpha, downsample and encode WebP for the card.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '../../../qa/星陨之后/host/node_modules/playwright-core/index.mjs';
const folder = resolve(import.meta.dirname, '../界面/基地全景');
const manifest = JSON.parse(await readFile(resolve(folder, 'assets.json'), 'utf8'));
let jobs;
if (process.argv[2] === '--pending') {
  const records = resolve(import.meta.dirname, '../../../qa-local/base-art-results');
  jobs = (
    await Promise.all(
      (await readdir(records))
        .filter(x => x.endsWith('.json'))
        .map(async name => JSON.parse((await readFile(resolve(records, name), 'utf8')).replace(/^\uFEFF/, ''))),
    )
  ).filter(job => !manifest[`${job.id}:${job.level}`]);
} else {
  const [id, level, path] = process.argv.slice(2);
  jobs = [{ id, level, path }];
}
if (jobs.some(job => !/^[a-z-]+$/.test(job.id ?? '') || !/^[1-9]$/.test(String(job.level)) || !job.path))
  throw Error('Usage: node 转换基地素材.mjs blueprint level input.png | --pending');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
try {
  const page = await browser.newPage();
  for (const { id, level, path } of jobs) {
    const url = 'data:image/png;base64,' + (await readFile(path)).toString('base64');
    const result = await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = 384;
      const context = canvas.getContext('2d');
      const scale = Math.min(384 / image.width, 384 / image.height);
      context.drawImage(
        image,
        (384 - image.width * scale) / 2,
        (384 - image.height * scale) / 2,
        image.width * scale,
        image.height * scale,
      );
      const drawWidth = Math.round(image.width * scale),
        drawHeight = Math.round(image.height * scale);
      const pixels = context.getImageData(
        Math.round((384 - drawWidth) / 2),
        Math.round((384 - drawHeight) / 2),
        drawWidth,
        drawHeight,
      ).data;
      let transparent = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 8) transparent++;
      return {
        data: canvas.toDataURL('image/webp', 0.87).split(',')[1],
        transparentFraction: transparent / (drawWidth * drawHeight),
        corners: [
          pixels[3],
          pixels[(drawWidth - 1) * 4 + 3],
          pixels[(drawHeight - 1) * drawWidth * 4 + 3],
          pixels[pixels.length - 1],
        ],
      };
    }, url);
    await mkdir(resolve(folder, 'assets'), { recursive: true });
    const file = `assets/${id}-${level}.webp`;
    if (result.transparentFraction < 0.1 || result.corners.some(x => x > 8))
      throw Error(
        'Artwork must have a true transparent background: ' +
          JSON.stringify({ transparentFraction: result.transparentFraction, corners: result.corners }),
      );
    await writeFile(resolve(folder, file), Buffer.from(result.data, 'base64'));
    manifest[`${id}:${level}`] = file;
    console.log(
      `${id}:${level} ${Buffer.from(result.data, 'base64').length} bytes; transparent ${(result.transparentFraction * 100).toFixed(1)}%`,
    );
  }
  if (jobs.length) await writeFile(resolve(folder, 'assets.json'), JSON.stringify(manifest, null, 2) + '\n');
} finally {
  await browser.close();
}
