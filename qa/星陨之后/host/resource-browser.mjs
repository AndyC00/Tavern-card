// Formal PNG, real message iframes and DOM. Tavern Helper's data/event bridge is a fixture,
// not a claim of TauriTavern import/export or native performance acceptance.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { defaultPngPath, readCardPng, sha256 } from '../artifact.mjs';

const png = await readFile(process.argv[2] ?? defaultPngPath),
  card = readCardPng(png).card.data;
const shell = card.extensions.regex_scripts
  .find(rule => rule.scriptName.endsWith('底部状态栏'))
  .replaceString.replace(/^```html\r?\n/, '')
  .replace(/\r?\n```$/, '');
const scripts = structuredClone(card.extensions.tavern_helper.scripts);
scripts.at(-1).enabled = false;
scripts.at(-1).content = 'throw Error("Disabled phone must never execute");';
const trees = [{ type: 'folder', enabled: false, scripts }];
// Synthetic second revision changes only static program identity, not gameplay.
// The initial revision and all unmodified UI code still come from the formal PNG.
const nextTrees = structuredClone(trees),
  nextScripts = nextTrees[0].scripts;
const nextResources = nextScripts.at(-1).data.starfall_resources;
const firstVersion = nextResources.version,
  firstBaseVersion = nextResources.baseVersion;
const unstamp = text => text.replaceAll(firstVersion, 'STARFALL_RESOURCE_VERSION');
nextResources.base += '\n// resource-browser: synthetic hot revision\n';
nextResources.baseVersion = sha256(nextResources.base);
nextResources.bottom = unstamp(nextResources.bottom).replace(
  '<head>',
  '<head><meta name="resource-test-version" content="v2">',
);
for (const script of nextScripts) script.content = unstamp(script.content);
nextResources.version = sha256(
  nextResources.base + nextResources.bottom + nextScripts.map(script => script.content).join('\n'),
);
nextResources.bottom = nextResources.bottom.replaceAll('STARFALL_RESOURCE_VERSION', nextResources.version);
for (const script of nextScripts)
  script.content = script.content.replaceAll('STARFALL_RESOURCE_VERSION', nextResources.version);
const rows = (await readFile(new URL('../fixtures/advanced-gameplay.jsonl', import.meta.url), 'utf8'))
  .trim()
  .split('\n')
  .slice(1)
  .map(JSON.parse);
const require = createRequire(import.meta.url);
const jquery = await readFile(require.resolve('jquery'));
const lodash = await readFile(require.resolve('lodash/lodash.js'));
function bridge() {
  const floor = Number(frameElement.closest('.mes').getAttribute('mesid'));
  Object.assign(window, {
    getCurrentMessageId: () => floor,
    getLastMessageId: () => parent.latest,
    getCurrentCharacterId: () => parent.character,
    getScriptTrees: () => {
      parent.resourceReads++;
      return structuredClone(parent.trees);
    },
    getVariables: ({ type }) => (type === 'message' ? structuredClone(parent.variables) : {}),
    getChatMessages: id => [
      { message_id: Number(id), role: 'assistant', message: 'fixture', swipe_id: 0, extra: {}, is_hidden: false },
    ],
    SillyTavern: { getCurrentChatId: () => 'resource-regression' },
    waitGlobalInitialized: () => new Promise(() => {}),
    eventOn: () => ({ stop() {} }),
    tavern_events: {},
  });
  $(() =>
    requestAnimationFrame(() => {
      parent.framesReady++;
    }),
  );
}
const frameHtml = shell.replace(
  '<head>',
  '<head><script src="/jquery.js"></script><script src="/lodash.js"></script><script src="/bridge.js"></script>',
);
const server = createServer((req, res) => {
  const files = {
    '/': ['text/html', '<!doctype html><meta charset="utf-8"><div id="chat"></div>'],
    '/jquery.js': ['text/javascript', jquery],
    '/lodash.js': ['text/javascript', lodash],
    '/bridge.js': ['text/javascript', `(${bridge.toString()})();`],
  };
  const file = files[new URL(req.url, 'http://fixture').pathname];
  res.writeHead(file ? 200 : 404, { 'Content-Type': `${file?.[0] ?? 'text/plain'}; charset=utf-8` });
  res.end(file?.[1] ?? 'Not found');
});
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
  const page = await browser.newPage(),
    errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.evaluate(
    ({ trees, variables }) => {
      Object.assign(window, {
        trees,
        variables,
        latest: 400,
        character: 'fixture-character',
        resourceReads: 0,
        framesReady: 0,
      });
    },
    { trees, variables: rows[2].variables[0] },
  );
  const mount = async (floors, html = frameHtml) => {
    const ready = await page.evaluate(() => window.framesReady);
    await page.evaluate(
      ({ floors, html }) => {
        for (const floor of floors) {
          const row = document.createElement('div');
          row.className = 'mes';
          row.setAttribute('mesid', String(floor));
          const frame = document.createElement('iframe');
          frame.srcdoc = html;
          frame.style.height = '200px';
          row.append(frame);
          document.getElementById('chat').append(row);
        }
      },
      { floors, html },
    );
    await page.waitForFunction(expected => window.framesReady === expected, ready + floors.length);
  };
  await mount(Array.from({ length: 200 }, (_, i) => i + 1));
  assert.equal(
    await page.evaluate(() => window.resourceReads),
    0,
    'closed history must not read or clone the resource archive',
  );
  assert.equal(await page.locator('iframe').count(), 200);
  assert.equal(
    await page.evaluate(() =>
      [...document.querySelectorAll('iframe')].every(frame => !frame.contentWindow.__StarfallStatusActive),
    ),
    true,
  );
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('xingyun_history_open', { detail: 40 })));
  const old = page.frameLocator('.mes[mesid="40"] iframe');
  await old.locator('#tabs button').first().waitFor();
  assert.equal(await old.locator('#tabs button').count(), 8);
  assert.equal(await page.evaluate(() => window.resourceReads), 1);
  assert.equal(
    await page.evaluate(() => typeof window.__StarfallBasePanorama),
    'undefined',
    'history expansion must not eagerly start base management',
  );
  await mount([400]);
  const latest = page.frameLocator('.mes[mesid="400"] iframe');
  await latest.locator('#tabs button').first().waitFor();
  assert.equal(
    await page.evaluate(() => window.resourceReads),
    1,
    'different message frames must share only immutable data',
  );
  assert.equal(
    await latest.locator('body').evaluate(() => getCurrentMessageId()),
    400,
    'runtime must remain in its original message realm',
  );
  assert.equal(await old.locator('body').evaluate(() => getCurrentMessageId()), 40);
  assert.equal(
    await page.evaluate(() => typeof window.__星陨手机__),
    'undefined',
    'disabled owner script was never executed',
  );
  await latest.getByRole('button', { name: '基地', exact: true }).click();
  await latest.getByRole('button', { name: '管理基地' }).waitFor();
  assert.equal(await page.evaluate(() => typeof window.__StarfallBasePanorama), 'undefined');
  await latest.getByRole('button', { name: '管理基地' }).click();
  await page.locator('dialog[data-starfall-base] .base-list').waitFor();
  assert.equal(await page.locator('dialog[data-starfall-base] canvas').count(), 0);
  assert.equal(
    await page.locator('dialog[data-starfall-base] .minimap, dialog[data-starfall-base] .scene svg').count(),
    0,
  );
  assert.equal(await page.evaluate(() => window.__StarfallBasePanoramaVersion), firstBaseVersion);
  await page.getByRole('button', { name: '返回原页面' }).click();
  // Retry an invalid new version without reusing the old cached archive.
  await page.evaluate(() => {
    window.__saved = window.trees[0].scripts.at(-1).data.starfall_resources;
    window.trees[0].scripts.at(-1).data.starfall_resources = { ...window.__saved, version: 'invalid' };
    delete window.__StarfallCardResources;
  });
  await mount([399]);
  const retry = page.frameLocator('.mes[mesid="399"] iframe');
  await retry.getByRole('button', { name: '重试', exact: true }).waitFor();
  assert.match(await retry.locator('#head').textContent(), /资源版本不一致/);
  await page.evaluate(() => {
    window.trees[0].scripts.at(-1).data.starfall_resources = window.__saved;
  });
  await retry.getByRole('button', { name: '重试', exact: true }).click();
  await retry.locator('#tabs button').first().waitFor();
  assert.equal(await page.evaluate(() => window.resourceReads), 3);
  // The pending historical gate removes its listener on pagehide.
  await page.evaluate(() =>
    document.querySelector('.mes[mesid="41"] iframe').contentWindow.dispatchEvent(new Event('pagehide')),
  );
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('xingyun_history_open', { detail: 41 })));
  assert.equal(await page.frameLocator('.mes[mesid="41"] iframe').locator('#tabs button').count(), 0);
  assert.equal(await page.evaluate(() => window.resourceReads), 3);
  await page.evaluate(trees => {
    window.trees = trees;
    window.__oldRuntime = window.__StarfallBasePanorama;
  }, nextTrees);
  await mount([398], frameHtml.replaceAll(firstVersion, nextResources.version));
  const next = page.frameLocator('.mes[mesid="398"] iframe');
  await next.locator('#tabs button').first().waitFor();
  assert.equal(await next.locator('meta[name="resource-test-version"]').getAttribute('content'), 'v2');
  assert.equal(await page.evaluate(() => window.resourceReads), 4);
  assert.equal(await page.evaluate(() => window.__StarfallCardResources.version), nextResources.version);
  assert.equal(
    await page.evaluate(() => window.__StarfallBasePanoramaVersion),
    firstBaseVersion,
    'new metadata must not eagerly execute the new renderer',
  );
  await next.getByRole('button', { name: '基地', exact: true }).click();
  await next.getByRole('button', { name: '管理基地' }).click();
  await page.locator('dialog[data-starfall-base] .base-list').waitFor();
  assert.equal(await page.locator('dialog[data-starfall-base] canvas').count(), 0);
  assert.equal(await page.evaluate(() => window.__StarfallBasePanoramaVersion), nextResources.baseVersion);
  assert.equal(await page.evaluate(() => window.__StarfallBasePanorama === window.__oldRuntime), false);
  assert.equal(await page.locator('dialog[data-starfall-base]').count(), 1);
  await page.getByRole('button', { name: '返回原页面' }).click();
  // An old floor which has not loaded its renderer must reject v2 metadata,
  // not silently acquire another revision. Existing mounted v1 bridges are not rewritten.
  await retry.getByRole('button', { name: '基地', exact: true }).click();
  await retry.getByRole('button', { name: '管理基地' }).click();
  await retry.locator('.base-summary').filter({ hasText: '全景未能启动，请重试。' }).waitFor();
  assert.equal(await page.locator('dialog[data-starfall-base]').count(), 0);
  assert.equal(await page.evaluate(() => window.resourceReads), 5);
  assert.equal(await page.evaluate(() => window.__StarfallCardResources.version), nextResources.version);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        result: 'PASS',
        sha256: sha256(png),
        historicalFrames: 200,
        closedHistoryResourceReads: 0,
        activeRealms: [40, 398, 399, 400],
        readsIncludingFailureRetryAndHotRevision: 5,
        disabledPhone: true,
        checks: [
          'pre-template-history-gate',
          'single-data-read',
          'original-message-realm',
          'disabled-folder-owner',
          'lazy-base-list',
          'no-canvas-or-map-svg',
          'version-error-retry',
          'pagehide-gate-cancellation',
          'synthetic-v1-to-v2-lazy-runtime',
          'old-floor-version-rejection',
        ],
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(ok => server.close(ok));
}
