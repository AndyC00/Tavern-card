import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { auditedInlineModules, createInlineModuleGraph } from './内联模块.mjs';

const fixtureRoot = resolve(import.meta.dirname, 'inline-fixture');
const inlineImports = /^import \{([^}\r\n]+)\} from '(\.[^'\r\n]+)'; \/\/ @inline\r?\n/gm;

// 只重放打包器的 inline/include 文本语义；不调用 buildCard 或写出构件。
function compiler(root, readSource, pureModules) {
  function load(path, parents = [], entry) {
    if (parents.includes(path)) throw Error('存在循环引用');
    let source = readSource(path);
    if (extname(path) === '.ts') source = stripTypeScriptTypes(source);
    return source.replace(inlineImports, (_, names, file) => {
      const target = resolve(dirname(path), file), chain = [...parents, path];
      if (!/^\/\/ @inline-module\r?$/m.test(readSource(target))) return load(target, chain, entry).replace(/^export (?=const |function )/gm, '');
      if (entry && entry.canShare(target)) return entry.rewriteImport({ path: target, names, parents: chain, load: (file, parents) => load(file, parents, entry) });
      const bindings = names.trim().split(/\s*,\s*/).map(name => name.replace(/\s+as\s+/, ': ')).join(', ');
      const exports = names.trim().split(/\s*,\s*/).map(name => name.split(/\s+as\s+/)[0]).join(', ');
      return `var { ${bindings} } = (() => {\n${load(target, chain, entry).replace(/^export (?=const |function )/gm, '')}\nreturn { ${exports} };\n})();\n`;
    }).replace(/^ *\/\/ @include ([^\r\n]+)\r?\n/gm, (_, file) => load(resolve(dirname(path), file), [...parents, path], entry));
  }
  const graph = createInlineModuleGraph({ root, readSource, pureModules });
  return (path, share = true) => share ? graph.withEntry(entry => load(resolve(root, path), [], entry)) : load(resolve(root, path));
}

function fixtures(files, pureModules = Object.keys(files)) {
  const map = new Map(Object.entries(files).map(([file, source]) => [resolve(fixtureRoot, file), source]));
  return compiler(fixtureRoot, file => map.get(file), pureModules);
}

function execute(source, context = {}) {
  runInNewContext(source, context);
  return context;
}

test('重复导入只保存一份工厂程序，但数组、函数、私有闭包和返回引用仍各自独立', () => {
  const compile = fixtures({
    'value.js': '// @inline-module\nexport const values = [];\nlet count = 0;\nexport function next() { values.push(++count); return values; }\n',
    'main.js': "import { values as first, next as nextFirst } from './value.js'; // @inline\nimport { values as second, next as nextSecond } from './value.js'; // @inline\nglobalThis.result = [first === second, nextFirst === nextSecond, nextFirst() === first, nextSecond() === second, nextFirst() === first, first.join(','), second.join(',')];\n",
  });
  const shared = compile('main.js');
  assert.equal((shared.match(/export const values|const values = \[\]/g) ?? []).length, 1);
  assert.deepEqual(Array.from(execute(shared).result), [false, false, true, true, true, '1,2', '1']);
  assert.deepEqual(Array.from(execute(shared).result), Array.from(execute(compile('main.js', false)).result));
});

test('共享依赖图不是实例缓存，父模块各次初始化仍依次创建独立依赖', () => {
  const compile = fixtures({
    'child.js': '// @inline-module\nexport const value = [];\nexport function read() { return value; }\n',
    'parent.js': "// @inline-module\nimport { value, read } from './child.js'; // @inline\nexport function inspect() { return [value, read]; }\n",
    'main.js': "import { inspect as a } from './parent.js'; // @inline\nimport { inspect as b } from './parent.js'; // @inline\nconst first = a(), second = b(); globalThis.result = [first[0] === second[0], first[1] === second[1], first[1]() === first[0]];\n",
  });
  const source = compile('main.js');
  assert.equal((source.match(/function __xingyun_inline_/g) ?? []).length, 2);
  assert.deepEqual(Array.from(execute(source).result), [false, false, true]);
});

test('旧 include 保持共享作用域、文本顺序、重复执行和赋值引用', () => {
  const compile = fixtures({
    'legacy.js': 'log.push(counter++);\nconst sharedReference = original;\n',
    'module.js': '// @inline-module\nexport function number() { return 7; }\n',
    'main.js': "const original = {}, log = []; let counter = 1;\n(() => {\n// @include legacy.js\nimport { number } from './module.js'; // @inline\nlog.push(number()); globalThis.first = sharedReference;\n})();\n(() => {\n// @include legacy.js\nglobalThis.second = sharedReference;\n})();\nglobalThis.result = [log.join(','), first === original, second === original];\n",
  });
  assert.deepEqual(Array.from(execute(compile('main.js')).result), ['1,7,2', true, true]);
});

test('相同 graph 的不同可执行入口各有完整声明，不跨 iframe 或 entry 复用状态', () => {
  const compile = fixtures({
    'value.js': '// @inline-module\nexport const value = [];\n',
    'main.js': "import { value } from './value.js'; // @inline\nvalue.push('a'); globalThis.value = value;\n",
  });
  const first = compile('main.js'), second = compile('main.js');
  assert.equal(first, second);
  assert.notEqual(execute(first).value, execute(second).value);
});

test('工厂追加声明且不执行初始化，严格模式和原初始化时点均保持', () => {
  const compile = fixtures({
    'value.js': '// @inline-module\nexport const value = Object.freeze({});\n',
    'main.js': "'use strict';\nimport { value } from './value.js'; // @inline\nglobalThis.value = value;\n",
  });
  const source = compile('main.js');
  assert.ok(source.startsWith("'use strict';"));
  assert.throws(() => execute(source + '\nvalue.extra = true;'), /extensible|read only|readonly/i);
});

test('未审核或未标记的模块沿用原 IIFE，不因相似文本自动提升', () => {
  const compile = fixtures({
    'scope.js': '// @inline-module\nexport function read() { return injected; }\n',
    'main.js': "(() => { const injected = 9;\nimport { read } from './scope.js'; // @inline\nglobalThis.result = read(); })();\n",
  }, []);
  const source = compile('main.js');
  assert.doesNotMatch(source, /function __xingyun_inline_/);
  assert.equal(execute(source).result, 9);
  const unmarked = fixtures({
    'legacy.js': 'export const original = {};\n',
    'main.js': "import { original } from './legacy.js'; // @inline\nglobalThis.result = original;\n",
  });
  assert.doesNotMatch(unmarked('main.js'), /function __xingyun_inline_/);
});

test('白名单模块若后来依赖隐式scope、宿主、this或动态eval，拒绝提升而非静默改义', () => {
  for (const expression of ['injected', '({ injected })', 'globalThis.cache', 'this', 'arguments[0]', 'eval("injected")', 'new Function("return 1")']) {
    const compile = fixtures({
      'scope.js': `// @inline-module\nexport function read() { return ${expression}; }\n`,
      'main.js': "import { read } from './scope.js'; // @inline\n",
    });
    assert.throws(() => compile('main.js'), /隐式作用域依赖|调用上下文/, expression);
  }
});

test('调用处新增内建遮蔽或独立strict指令时拒绝提升，避免改变词法闭包', () => {
  for (const setup of ['const Number = () => 42;', "'use strict';"]) {
    const compile = fixtures({
      'value.js': '// @inline-module\nexport function value() { return Number(1); }\n',
      'main.js': `(() => { ${setup}\nimport { value } from './value.js'; // @inline\nglobalThis.result = value(); })();\n`,
    });
    assert.throws(() => compile('main.js'), /遮蔽标准内建|独立严格模式/);
  }
});

test('循环依赖和缺失导出明确失败，不输出半成品工厂', () => {
  const cyclic = fixtures({
    'a.js': "// @inline-module\nimport { b } from './b.js'; // @inline\nexport function a() { return b(); }\n",
    'b.js': "// @inline-module\nimport { a } from './a.js'; // @inline\nexport function b() { return a(); }\n",
    'main.js': "import { a } from './a.js'; // @inline\n",
  });
  assert.throws(() => cyclic('main.js'), /循环引用/);
  const missing = fixtures({
    'value.js': '// @inline-module\nexport const value = 1;\n',
    'main.js': "import { absent } from './value.js'; // @inline\n",
  });
  assert.throws(() => missing('main.js'), /没有导出/);
});

test('白名单真实模块展开后均闭合；引擎数值、职业迁移与输入引用保持原语义', () => {
  const root = resolve(import.meta.dirname, '..');
  const imports = auditedInlineModules.map((path, i) => {
    const name = ['读取职业人口', '预览职业迁移', '建筑等级配置', '建筑派工合计', '初始化建筑系统', '预览建筑开局', '建筑威胁预警', '基地设施列表', '开局阶位数值'][i];
    return `import { ${name} } from './${path}'; // @inline\n`;
  }).join('');
  const source = imports + "globalThis.api = { 读取职业人口, 预览职业迁移, 建筑等级配置, 建筑派工合计, 初始化建筑系统, 预览建筑开局, 建筑威胁预警, 基地设施列表, 开局阶位数值 };\n";
  const entryPath = resolve(root, '__inline_graph_test__.js');
  const compile = compiler(root, path => path === entryPath ? source : readFileSync(path, 'utf8'));
  const shared = compile(entryPath), legacy = compile(entryPath, false);
  const actual = execute(shared).api, before = execute(legacy).api;
  const stat = { 世界: { 天数: 1 }, 开局: {}, 聚落: { 总人口: 20, 男性人数: 10, 女性人数: 10, 分工: { 女仆: 5, 工匠: 3 } } };
  const input = structuredClone(stat);
  for (const name of ['读取职业人口', '预览职业迁移', '初始化建筑系统', '建筑威胁预警']) {
    assert.equal(JSON.stringify(actual[name](stat)), JSON.stringify(before[name](stat)), name);
  }
  assert.equal(JSON.stringify(actual.建筑等级配置('rain', 2)), JSON.stringify(before.建筑等级配置('rain', 2)));
  assert.equal(actual.建筑派工合计({ 女仆: 2, 空闲: 3 }), 5);
  assert.equal(JSON.stringify(actual.开局阶位数值(8)), JSON.stringify(before.开局阶位数值(8)));
  const facility = { ID: '建筑-12', 蓝图ID: 'rain', 名称: '集雨器', 等级: 1, 状态: '完好', 职业派工: {} };
  const view = { 系统: { 实例: { [facility.ID]: facility }, 工程: {} } };
  assert.equal(JSON.stringify(actual.基地设施列表(stat, view)), JSON.stringify(before.基地设施列表(stat, view)));
  assert.equal(actual.基地设施列表(stat, view)[0].raw, facility);
  assert.equal(before.基地设施列表(stat, view)[0].raw, facility);
  assert.deepEqual(stat, input);
  assert.ok(Buffer.byteLength(shared) < Buffer.byteLength(legacy) / 2, `${Buffer.byteLength(shared)} < ${Buffer.byteLength(legacy)} / 2`);
});
