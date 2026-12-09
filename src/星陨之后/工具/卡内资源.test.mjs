import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const source = stripTypeScriptTypes(readFileSync(new URL('../共用/卡内资源.ts', import.meta.url), 'utf8')).replace(/^export /gm, '');
const owner = '39edec81-94c7-4e46-9b2c-e98ccec7c1b4';
const resources = (version = 'v1') => ({ version, baseVersion: `base-${version}`, bottom: '<html></html>', base: 'trusted program' });
function fixture() {
  const host = {};
  let character = 'a', reads = 0, record = resources();
  const script = { type: 'script', enabled: false, id: owner, data: {} };
  const frame = (version = 'v1') => {
    const context = vm.createContext({ window: { parent: host }, getCurrentCharacterId: () => character,
      getScriptTrees(option) {
        assert.equal(option.type, 'character'); reads++;
        script.data.starfall_resources = record;
        return [{ type: 'folder', enabled: false, scripts: [script] }];
      } });
    vm.runInContext(source.replaceAll('STARFALL_RESOURCE_VERSION', version) + '\nglobalThis.api={读取卡内资源,加载基地全景运行时};', context);
    return context.api;
  };
  return { host, frame, reads: () => reads, setCharacter: value => character = value, setRecord: value => record = value };
}

test('disabled phone and folder provide data without executing code; 200 floor consumers read once', () => {
  const env = fixture(), first = env.frame().读取卡内资源();
  for (let i = 0; i < 200; i++) assert.equal(env.frame().读取卡内资源(), first);
  assert.equal(env.reads(), 1);
  assert.deepEqual(Object.keys(env.host.__StarfallCardResources).sort(), ['character', 'resources', 'version']);
  assert.equal(Object.values(env.host.__StarfallCardResources).some(value => typeof value === 'function'), false);
});

test('static cache rejects mismatched resource versions and permits corrected metadata retry', () => {
  const env = fixture(), api = env.frame('v2');
  assert.throws(() => api.读取卡内资源(), /资源版本不一致/);
  assert.equal(Object.hasOwn(env.host, '__StarfallCardResources'), false);
  env.setRecord(resources('v2'));
  assert.equal(api.读取卡内资源().version, 'v2');
  assert.equal(env.reads(), 2);
});

test('different character and content versions cannot reuse stale static data', () => {
  const env = fixture(), old = env.frame();
  old.读取卡内资源();
  env.setCharacter('b');
  assert.throws(() => old.读取卡内资源(), /角色已切换/);
  env.frame().读取卡内资源();
  assert.equal(env.reads(), 2);
  env.setRecord(resources('v2'));
  env.frame('v2').读取卡内资源();
  assert.equal(env.reads(), 3);
  assert.equal(env.host.__StarfallCardResources.version, 'v2');
});

test('panorama program executes only on demand, once per version, and restores a removed runtime', () => {
  const env = fixture(), api = env.frame();
  let evaluations = 0;
  const target = { Function: function(program) {
    assert.equal(program, 'trusted program');
    return () => { evaluations++; target.__StarfallBasePanorama = { createBridge: () => ({}) }; };
  } };
  api.读取卡内资源();
  assert.equal(evaluations, 0);
  const runtime = api.加载基地全景运行时(target);
  assert.equal(api.加载基地全景运行时(target), runtime);
  assert.equal(evaluations, 1);
  const a = runtime.createBridge(), b = runtime.createBridge();
  assert.notEqual(a, b, 'each mount still creates a distinct bridge');
  delete target.__StarfallBasePanorama;
  api.加载基地全景运行时(target);
  assert.equal(evaluations, 2);
});
