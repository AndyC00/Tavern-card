import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { browserSocket, parseConfig, selectTarget } from './driver.mjs';

const directory = fileURLToPath(new URL('.', import.meta.url));
const config = {
  dedicatedQaProfile: true,
  cdpEndpoint: 'http://127.0.0.1:9222',
  targetId: 'QA-123',
  pageUrl: 'http://tauri.localhost/',
  clientVersion: 'test metadata only',
  pngPath: './card.png',
  pngSha256: '0'.repeat(64),
};
const selected = { type: 'page', id: config.targetId, url: config.pageUrl };

test('requires a dedicated target and accepts only numeric loopback CDP origins', () => {
  assert.throws(() => parseConfig({ ...config, dedicatedQaProfile: false }, directory), /dedicatedQaProfile/);
  for (const cdpEndpoint of ['http://localhost:9222', 'http://192.0.2.1:9222', 'http://127.0.0.1',
    'http://127.0.0.1:9222/path', 'http://127.0.0.1:9222/?x=1', 'http://user@127.0.0.1:9222', 'ws://127.0.0.1:9222']) {
    assert.throws(() => parseConfig({ ...config, cdpEndpoint }, directory), /numeric loopback/);
  }
  assert.equal(parseConfig({ ...config, cdpEndpoint: 'http://[::1]:9222' }, directory).endpoint.hostname, '[::1]');
  assert.throws(() => parseConfig({ ...config, targetId: undefined }, directory), /targetId/);
  assert.throws(() => parseConfig({ ...config, pngSha256: 'abc' }, directory), /SHA-256/);
  const parsed = parseConfig(config, directory);
  assert.equal(parsed.pngPath, resolve(directory, 'card.png'));
  assert.equal(parsed.input, 'mouse');
  assert.equal(parsed.fixturePort, 8787);
});

test('refuses ambiguous targets and exact ID or URL mismatches', () => {
  const parsed = parseConfig(config, directory);
  assert.equal(selectTarget([selected, { type: 'service_worker' }], parsed), selected);
  assert.throws(() => selectTarget([], parsed), /exactly one/);
  assert.throws(() => selectTarget([selected, { id: 'unknown', type: 'page' }], parsed), /exactly one/);
  assert.throws(() => selectTarget([selected, { id: 'unknown', type: 'webview' }], parsed), /exactly one/);
  assert.throws(() => selectTarget([{ ...selected, id: 'unknown' }], parsed), /does not match/);
  assert.throws(() => selectTarget([{ ...selected, url: 'http://tauri.localhost/other' }], parsed), /does not match/);
});

test('browser WebSocket is checked before any Playwright attachment', () => {
  const { endpoint } = parseConfig(config, directory);
  const accepted = 'ws://127.0.0.1:9222/devtools/browser/AAA-111';
  assert.equal(browserSocket({ webSocketDebuggerUrl: accepted }, endpoint), accepted);
  for (const webSocketDebuggerUrl of ['ws://192.0.2.1:9222/devtools/browser/AAA', 'ws://127.0.0.1:9233/devtools/browser/AAA',
    'ws://127.0.0.1:9222/devtools/page/AAA', `${accepted}?x=1`, `wss${accepted.slice(2)}`]) {
    assert.throws(() => browserSocket({ webSocketDebuggerUrl }, endpoint), /browser CDP WebSocket/);
  }
});

test('running without explicit config returns NOT RUN, not PASS', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('driver.mjs', import.meta.url))], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stdout, /^NOT RUN: TauriTavern guided fresh opening \(happy\)/);
  assert.doesNotMatch(run.stdout, /PASS/);
});
