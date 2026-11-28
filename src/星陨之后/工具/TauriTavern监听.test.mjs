import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { isIgnoredSource, resolveDataRoot, startSync, validateDataRoot } from './TauriTavern/监听.mjs';

const noRuntime = () => undefined;
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'xingyun-sync-'));
  t.after(() => {
    // Only remove the exact temporary fixture allocated by this test.
    assert.ok(directory.startsWith(join(tmpdir(), 'xingyun-sync-')));
    rmSync(directory, { recursive: true, force: true });
  });
  const dataRoot = join(directory, 'data');
  const sourceRoot = join(directory, 'source');
  for (const name of ['characters', 'worlds']) mkdirSync(join(dataRoot, 'default-user', name), { recursive: true });
  mkdirSync(sourceRoot);
  writeFileSync(join(dataRoot, 'default-user', 'characters', '星陨之后.png'), 'original card');
  writeFileSync(join(dataRoot, 'default-user', 'worlds', '-星陨之后.json'), 'original world');
  writeFileSync(join(sourceRoot, '头像.png'), 'avatar');
  return { directory, dataRoot, sourceRoot };
}

function card(name = 'first') {
  return { data: { name, character_book: { name: '-星陨之后', entries: [] } } };
}

test('explicit data root takes precedence, including portable Linux and migrated Windows profiles', () => {
  assert.equal(resolveDataRoot({ platform: 'linux', env: { TAURITAVERN_DATA_ROOT: '/home/andychen/Projects/TauriTavern/data' }, readRuntime: () => assert.fail('override must not inspect default profile') }), '/home/andychen/Projects/TauriTavern/data');
  assert.equal(resolveDataRoot({ platform: 'win32', env: { TAURITAVERN_DATA_ROOT: 'D:\\TauriTavern\\data' }, readRuntime: () => assert.fail('override must not inspect default profile') }), 'D:\\TauriTavern\\data');
});

test('Windows APPDATA and Linux XDG/default paths resolve without host path conventions leaking', () => {
  assert.equal(resolveDataRoot({ platform: 'win32', env: { APPDATA: 'C:\\Users\\tester\\AppData\\Roaming' }, readRuntime: noRuntime }), 'C:\\Users\\tester\\AppData\\Roaming\\com.tauritavern.client\\data');
  assert.equal(resolveDataRoot({ platform: 'win32', env: {}, home: 'C:\\Users\\tester', readRuntime: noRuntime }), 'C:\\Users\\tester\\AppData\\Roaming\\com.tauritavern.client\\data');
  assert.equal(resolveDataRoot({ platform: 'linux', env: {}, home: '/home/tester', readRuntime: noRuntime }), '/home/tester/.local/share/com.tauritavern.client/data');
  assert.equal(resolveDataRoot({ platform: 'linux', env: { XDG_DATA_HOME: '/mnt/profile' }, readRuntime: noRuntime }), '/mnt/profile/com.tauritavern.client/data');
});

test('invalid roots and migrated or broken default runtime config fail with actionable errors', () => {
  for (const value of ['', ' ', 'relative/data', '/', '/bad\0path']) {
    assert.throws(() => resolveDataRoot({ platform: 'linux', env: { TAURITAVERN_DATA_ROOT: value } }), /TAURITAVERN_DATA_ROOT/);
  }
  for (const value of ['C:\\', 'C:relative', '\\relative']) {
    assert.throws(() => resolveDataRoot({ platform: 'win32', env: { TAURITAVERN_DATA_ROOT: value } }), /TAURITAVERN_DATA_ROOT/);
  }
  assert.throws(() => resolveDataRoot({ platform: 'linux', env: {}, home: '/home/tester', readRuntime: () => ({ data_root: '/moved' }) }), /已迁移.*TAURITAVERN_DATA_ROOT/);
  assert.throws(() => resolveDataRoot({ platform: 'linux', env: {}, home: '/home/tester', readRuntime: () => { throw new SyntaxError('bad config'); } }), /无法读取.*TAURITAVERN_DATA_ROOT/);
});

test('wrong executable/user directory fails before creating backups or extensions', t => {
  const { directory, sourceRoot } = fixture(t);
  assert.throws(() => startSync({ dataRoot: directory, sourceRoot, build: card, once: true }), /包含 default-user/);
  assert.equal(existsSync(join(sourceRoot, '导出')), false);
  assert.equal(existsSync(join(directory, 'default-user')), false);
});

test('rejects a local-sync extension symlink escaping the selected profile', t => {
  const { directory, dataRoot } = fixture(t);
  const extensions = join(dataRoot, 'default-user', 'extensions');
  mkdirSync(extensions);
  symlinkSync(directory, join(extensions, 'xingyun-live'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => validateDataRoot(dataRoot), /符号链接/);
});

test('one-shot publish backs up once, preserves originals and writes consistent revision assets', t => {
  const { dataRoot, sourceRoot } = fixture(t);
  startSync({ dataRoot, sourceRoot, build: card, once: true });
  const target = join(dataRoot, 'default-user', 'extensions', 'xingyun-live');
  const snapshot = JSON.parse(readFileSync(join(target, 'snapshot.json')));
  const revision = JSON.parse(readFileSync(join(target, 'revision.json')));
  assert.equal(snapshot.character.name, 'first');
  assert.equal(snapshot.revision, revision.revision);
  assert.equal(snapshot.worldbook.name, '-星陨之后');
  assert.equal(readFileSync(join(target, 'avatar.png'), 'utf8'), 'avatar');
  assert.ok(readFileSync(join(target, 'index.js'), 'utf8').includes('async function sync()'));
  const original = join(dataRoot, 'default-user', 'characters', '星陨之后.png');
  assert.equal(readFileSync(original, 'utf8'), 'original card');
  writeFileSync(original, 'updated client card');
  startSync({ dataRoot, sourceRoot, build: () => card('second'), once: true });
  assert.equal(readFileSync(join(sourceRoot, '导出', 'TauriTavern备份', '星陨之后.png'), 'utf8'), 'original card');
  assert.equal(readFileSync(original, 'utf8'), 'updated client card');
});

test('all source directories, new files, plugins and sync tools are watched; only exports are ignored', () => {
  const root = '/card';
  for (const file of ['index.yaml', 'schema.ts', '插件/数据库/表.yaml', '工具/TauriTavern/index.js', '新目录/file.txt', '界面/开局页/index.js']) {
    assert.equal(isIgnoredSource(root, join(root, file)), false, file);
  }
  for (const file of ['导出', '导出/星陨之后.png', '导出/TauriTavern备份/星陨之后.png', '../outside']) {
    assert.equal(isIgnoredSource(root, join(root, file)), true, file);
  }
  assert.equal(isIgnoredSource(root, '/card/导出说明.md'), false);
});

test('live watcher notices a newly added plugin source and republishes changed card data', { timeout: 8000 }, async t => {
  const { dataRoot, sourceRoot } = fixture(t);
  let name = 'before';
  const watcher = startSync({ dataRoot, sourceRoot, build: () => card(name) });
  t.after(() => watcher.close());
  await once(watcher, 'ready');
  name = 'after';
  const changed = once(watcher, 'all');
  mkdirSync(join(sourceRoot, '插件'));
  writeFileSync(join(sourceRoot, '插件', 'new.yaml'), 'new source');
  await changed;
  const target = join(dataRoot, 'default-user', 'extensions', 'xingyun-live');
  // Wait for the actual atomic publication, not a guessed filesystem-watcher delay.
  const { watch } = await import('node:fs');
  await new Promise((resolve, reject) => {
    const outputWatcher = watch(target, () => {
      if (JSON.parse(readFileSync(join(target, 'snapshot.json'))).character.name === 'after') {
        clearTimeout(timeout);
        outputWatcher.close();
        resolve();
      }
    });
    const timeout = setTimeout(() => { outputWatcher.close(); reject(new Error('watcher did not publish plugin source change')); }, 5000);
  });
});
