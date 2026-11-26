import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workflow = 'TauriTavern guided fresh opening (happy)';
const loopback = new Set(['127.0.0.1', '[::1]']);
const firstReply = '窗边的灰光落在木桌上。';
const archiveBanner = '设定已保存，第一幕已写入。';
const openingMessage = '【开局】陆知行路线｜灾变前一天（第 0 天）';
const stepTimeout = 8_000;
const generationTimeout = 60_000;
const mes = '#chat .mes[mesid]';
const message = id => `#chat .mes[mesid="${id}"]`;
const usage = 'node "qa/星陨之后/host/driver.mjs" --config /path/to/host.json';

function requireString(config, key) {
  if (typeof config[key] !== 'string' || !config[key].trim()) throw Error(`Missing ${key}.`);
  return config[key].trim();
}

export function parseConfig(config, directory) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw Error('Config must be a JSON object.');
  if (config.dedicatedQaProfile !== true) throw Error('Set dedicatedQaProfile to true only for a disposable TauriTavern QA profile.');
  const endpoint = new URL(requireString(config, 'cdpEndpoint'));
  if (endpoint.protocol !== 'http:' || !loopback.has(endpoint.hostname) || !endpoint.port || endpoint.username || endpoint.password
      || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw Error('cdpEndpoint must be a numeric loopback HTTP origin with an explicit port (no credentials, path, query, or fragment).');
  }
  const pageUrl = requireString(config, 'pageUrl');
  const page = new URL(pageUrl);
  if (!['http:', 'https:', 'tauri:'].includes(page.protocol) || page.username || page.password) {
    throw Error('pageUrl must be the exact URL of the selected app page, without credentials.');
  }
  const targetId = requireString(config, 'targetId');
  if (!/^[A-Za-z0-9_-]+$/.test(targetId)) throw Error('Invalid literal targetId.');
  const pngSha256 = requireString(config, 'pngSha256').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(pngSha256)) throw Error('pngSha256 must be the 64-character SHA-256 of the recorded PNG.');
  const input = config.input ?? 'mouse';
  if (input !== 'mouse' && input !== 'touch') throw Error('input must be mouse or touch.');
  const fixturePort = config.fixturePort ?? 8787;
  if (!Number.isInteger(fixturePort) || fixturePort < 1 || fixturePort > 65535) throw Error('fixturePort must be a TCP port number.');
  return {
    endpoint, pageUrl, targetId, pngSha256, input, fixturePort,
    pngPath: resolve(directory, requireString(config, 'pngPath')),
    clientVersion: requireString(config, 'clientVersion'),
    artifactsDir: config.artifactsDir === undefined ? tmpdir() : resolve(directory, requireString(config, 'artifactsDir')),
  };
}

export function selectTarget(targets, config) {
  if (!Array.isArray(targets)) throw Error('Unexpected CDP /json/list response.');
  const pages = targets.filter(target => ['page', 'tab', 'webview'].includes(target?.type));
  if (pages.length !== 1) throw Error('The QA endpoint must expose exactly one app page; no other tabs or WebViews may be attached.');
  const target = pages[0];
  if (target.type !== 'page' || target.id !== config.targetId || target.url !== config.pageUrl) {
    throw Error('The sole page does not match the explicitly configured targetId and pageUrl.');
  }
  return target;
}

export function browserSocket(details, endpoint) {
  const value = details?.webSocketDebuggerUrl;
  const url = typeof value === 'string' ? URL.parse(value) : null;
  if (!url || url.protocol !== 'ws:' || url.host !== endpoint.host || !/^\/devtools\/browser\/[A-Za-z0-9_-]+$/.test(url.pathname)
      || url.username || url.password || url.search || url.hash) {
    throw Error('The debugger must expose a browser CDP WebSocket at the configured loopback host and port.');
  }
  return url.href;
}

async function localJson(url, expectedHeaders = {}) {
  let response;
  try {
    response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(3500) });
  } catch {
    throw Error(`Cannot reach ${url.href}.`);
  }
  if (!response.ok) throw Error(`${url.href} returned HTTP ${response.status}.`);
  for (const [name, expected] of Object.entries(expectedHeaders)) {
    if (response.headers.get(name) !== expected) {
      throw Error(`Expected ${name}: ${expected} from the local fixture; check the happy scenario and opening count.`);
    }
  }
  return await response.json();
}

async function modelCheck(config, openings) {
  const url = new URL(`http://127.0.0.1:${config.fixturePort}/v1/models`);
  const models = await localJson(url, {
    'x-starfall-qa-scenario': 'happy',
    'x-starfall-qa-opening-count': String(openings),
  });
  if (!Array.isArray(models?.data) || !models.data.some(model => model?.id === 'starfall-qa')) {
    throw Error('The local model endpoint does not list starfall-qa.');
  }
}

const visible = (locator, timeout = stepTimeout) => locator.waitFor({ state: 'visible', timeout });
const hidden = locator => locator.waitFor({ state: 'hidden', timeout: stepTimeout });
const withText = (locator, text, timeout) => visible(locator.filter({ hasText: text }), timeout);

async function freshChat(page, config) {
  if (page.url() !== config.pageUrl) throw Error('The selected WebView has navigated away from pageUrl.');
  const ids = await page.locator(mes).evaluateAll(rows => rows.map(row => row.getAttribute('mesid')));
  if (ids.length !== 1 || ids[0] !== '0') throw Error('Open a fresh disposable chat containing only the greeting (message 0).');
  await visible(page.locator(message(0)));
}

async function pointerAction(page, cdp, locator, input) {
  if (input === 'mouse') return locator.click({ timeout: stepTimeout });
  // Trial performs normal Playwright actionability/hit-testing and scrolling, without clicking.
  await locator.click({ trial: true, timeout: stepTimeout });
  const rect = await locator.boundingBox({ timeout: stepTimeout });
  if (!rect) throw Error('The touch target is no longer visible.');
  const { width, height } = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const x = Math.round(rect.x + rect.width / 2);
  const y = Math.round(rect.y + rect.height / 2);
  if (x < 0 || y < 0 || x >= width || y >= height) throw Error('The touch target center is outside the live viewport.');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function guidedOpening(page, cdp, frame, config, record) {
  const action = locator => pointerAction(page, cdp, locator, config.input);
  const luTab = frame.getByText('陆知行档案', { exact: true });
  const jiTab = frame.getByText('季伯常档案', { exact: true });
  const time = label => frame.locator('#times .time').getByText(label, { exact: true });
  const launchLu = frame.getByRole('button', { name: '以 陆知行 开局', exact: true });
  const banner = frame.locator('[id="开局进度"]');

  await action(luTab);
  await action(time('陨石当天'));
  await action(jiTab);
  await withText(frame.locator('[id="开局原因-季伯"]'), '陨石当天不能以季伯常开局：那时他还没到魔都。');
  await visible(frame.locator('[id="开局-季伯"]:disabled'));
  record('陨石当天 renders the disabled 季伯常 route and the restriction note');

  await action(luTab);
  await action(time('灾变前一天'));
  const settlement = frame.locator('[id="聚落规模"]');
  const location = frame.locator('[id="开局地点"]');
  await visible(settlement);
  await visible(location);
  if (await settlement.inputValue({ timeout: stepTimeout }) !== '无' || await location.inputValue({ timeout: stepTimeout }) !== '') {
    throw Error('Expected the default no-settlement opening and empty location field. Start with a clean QA draft.');
  }
  // A player on 陆知行's dossier must never have to discover the other dossier to start.
  await visible(launchLu);
  await withText(frame.locator('[id="开局摘要"]'), /灾变前一天[\s\S]*聚落：无/);
  await withText(frame.locator('[id="开局预览-王"]'), '以陆知行开局 · 同行：无人');
  await visible(frame.locator('[id="开局-季伯"]:disabled'));
  await freshChat(page, config);
  await action(launchLu);

  const user = page.locator(`${message(1)}[is_user="true"] .mes_text`);
  await visible(user.getByText(openingMessage), generationTimeout);
  const reply = page.locator(`${message(2)}[is_user="false"] .mes_text`);
  await visible(reply.getByText(firstReply), generationTimeout);
  await withText(banner, archiveBanner);
  await hidden(frame.getByRole('button', { name: '重试第一幕', exact: true }));
  await visible(frame.locator('[id="开局-王"]:disabled'));
  const ids = await page.locator(mes).evaluateAll(rows => rows.map(row => row.getAttribute('mesid')));
  if (ids.join(',') !== '0,1,2') throw Error('Expected exactly one opening user message followed by one assistant reply.');
  record('opening user message, fixture assistant prose, and archived/locked opening confirmed');

  const statusFrames = reply.locator('iframe');
  const status = reply.frameLocator('iframe');
  await withText(status.locator('#head .meta'), /第\s*2\s*楼[^\n]*阴天/u);
  await withText(status.locator('#head .survey-day'), /第\s*0\s*天/u);
  const character = status.getByRole('button', { name: '陆知行', exact: true });
  const backpack = status.getByRole('button', { name: '背包', exact: true });
  if (await statusFrames.count() !== 1) throw Error('Expected exactly one status iframe in the fixture reply.');
  await action(character);
  await visible(status.getByRole('button', { name: '陆知行', exact: true, pressed: true }));
  await action(backpack);
  await visible(status.getByRole('button', { name: '背包', exact: true, pressed: true }));
  await withText(status.locator('#panes .backpack-load'), '背包负重');
  record('reply status bar shows day 0, lead 陆知行, and fixture-patched 阴天 on floor 2; 背包 opens with a visible load readout');
}

async function saveEvidence(context, page, result, directory, tracing) {
  const issues = [];
  if (page) {
    try {
      await page.screenshot({ path: join(directory, 'screenshot.png'), timeout: 5_000 });
      result.screenshot = 'screenshot.png';
    } catch (error) {
      issues.push(`screenshot: ${error.message.split('\n')[0]}`);
    }
  }
  if (tracing) {
    try {
      await context.tracing.stop({ path: join(directory, 'trace.zip') });
      result.trace = 'trace.zip';
    } catch (error) {
      issues.push(`trace: ${error.message.split('\n')[0]}`);
    }
  }
  if (issues.length) result.evidenceErrors = issues;
  if (issues.length && result.status === 'PASS') {
    result.status = 'FAIL';
    result.reason = 'Visible checks passed but evidence could not be saved.';
  }
  const report = join(directory, 'result.json');
  await writeFile(report, JSON.stringify(result, null, 2) + '\n');
  return report;
}

async function run(config, result) {
  let browser, context, cdp, page, directory, report;
  let tracing = false;
  let started = false;
  const record = line => {
    result.checks.push(line);
    console.log(`OK: ${line}`);
  };

  try {
    const bytes = await readFile(config.pngPath);
    if (createHash('sha256').update(bytes).digest('hex') !== config.pngSha256) throw Error('Recorded card PNG SHA-256 does not match.');
    await modelCheck(config, 0);
    selectTarget(await localJson(new URL('/json/list', config.endpoint)), config);
    const socket = browserSocket(await localJson(new URL('/json/version', config.endpoint)), config.endpoint);
    const { chromium } = await import('playwright-core').catch(error => {
      if (error.code === 'ERR_MODULE_NOT_FOUND') throw Error('Pinned tool unavailable; run npm ci in the host driver directory.');
      throw error;
    });
    browser = await chromium.connectOverCDP(socket, { timeout: stepTimeout });
    const pages = browser.contexts().flatMap(ctx => ctx.pages());
    if (pages.length !== 1 || pages[0].url() !== config.pageUrl) throw Error('CDP session does not contain the one explicitly selected app page.');
    const app = pages[0];
    context = app.context();
    cdp = await context.newCDPSession(app);
    const { targetInfo } = await cdp.send('Target.getTargetInfo');
    if (targetInfo?.type !== 'page' || targetInfo?.targetId !== config.targetId || targetInfo?.url !== config.pageUrl) {
      throw Error('Attached target identity changed during connection.');
    }
    // Read the standard native bridge marker only. Do not invoke it or inspect Tavern state.
    const native = await app.evaluate(() => typeof window.__TAURI_INTERNALS__?.invoke === 'function');
    if (!native) throw Error('The selected page does not expose the native Tauri bridge marker.');
    if (config.input === 'touch' && !(await app.evaluate(() => navigator.maxTouchPoints > 0))) {
      throw Error('The live WebView reports no touch support; use mouse or perform the touch case manually.');
    }
    await freshChat(app, config);
    await visible(app.locator(`${message(0)} .ch_name`).getByText('星陨之后', { exact: true }));
    await mkdir(config.artifactsDir, { recursive: true });
    directory = await mkdtemp(join(config.artifactsDir, 'starfall-opening-'));
    page = app;
    await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
    tracing = true;
    started = true;

    const opening = app.frameLocator(`${message(0)} .mes_text iframe`);
    await visible(opening.getByRole('heading', { name: '星陨之后', exact: true }));
    await visible(opening.getByText('陆知行档案', { exact: true }));
    await visible(opening.getByText('季伯常档案', { exact: true }));
    await hidden(opening.locator('[id="开局进度"]'));
    record('identified the explicitly selected Tauri WebView and a fresh opening greeting');
    await guidedOpening(page, cdp, opening, config, record);
    await modelCheck(config, 1);
    record('fixture confirms exactly one valid opening request');
    result.status = 'PASS';
  } catch (error) {
    result.status = started ? 'FAIL' : 'NOT RUN';
    result.reason = error.message;
  } finally {
    if (directory) {
      try {
        report = await saveEvidence(context, page, result, directory, tracing);
      } catch (error) {
        if (started) result.status = 'FAIL';
        result.reason = [result.reason, `Evidence write failed: ${error.message}`].filter(Boolean).join('\n');
      }
    }
    // CDP attachment cleanup disconnects Playwright; it does not quit the host app.
    await cdp?.detach().catch(() => {});
    await browser?.close().catch(() => {});
  }
  if (directory) console.log(`Evidence: ${directory}`);
  if (report) console.log(`Report: ${report}`);
  if (result.screenshot) console.log(`Screenshot: ${join(directory, result.screenshot)}`);
  if (result.trace) console.log(`Trace: ${join(directory, result.trace)}`);
  return result;
}

export async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(`${workflow}\n${usage}`);
    return 0;
  }
  const finish = ({ status, reason }) => {
    console.log(`${status}: ${workflow}${reason ? ` — ${reason}` : ''}`);
    return status === 'PASS' ? 0 : status === 'FAIL' ? 1 : 2;
  };
  if (args.length !== 2 || args[0] !== '--config' || !args[1]) {
    return finish({ status: 'NOT RUN', reason: `No explicit host config. Usage: ${usage}` });
  }
  let config;
  try {
    const filename = resolve(args[1]);
    config = parseConfig(JSON.parse(await readFile(filename, 'utf8')), dirname(filename));
  } catch (error) {
    return finish({ status: 'NOT RUN', reason: `Invalid host config: ${error.message}` });
  }
  return finish(await run(config, {
    workflow, checks: [], startedAt: new Date().toISOString(),
    clientVersion: config.clientVersion, pngSha256: config.pngSha256, input: config.input,
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main(process.argv.slice(2));
}
