import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, relative, extname } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { baseRendererModules, baseBundleFingerprint, baseWorkerSource } from './打包基地全景.mjs';

const root = resolve(import.meta.dirname, '..');
const fixture = resolve(import.meta.dirname, 'base-fingerprint-fixture');

test('renderer递归追踪本地TS/TSX/JS依赖、重导出与动态导入，跳过包和纯类型', () => {
  const files = new Map(Object.entries({
    'index.tsx': `import React from 'react';
import { Form } from './Form';
import type { Ticket } from './types';
import './style.css';
export { value } from './shared';
export type { Ignored } from './ignored';
const lazy = () => import('./lazy.js');`,
    'Form.tsx': "import { value } from './shared'; export const Form = value;",
    'shared.ts': "import './cycle'; export const value = 1;",
    'cycle.ts': "import './shared';",
    'lazy.js': 'export const lazy = true;',
    'style.css': 'body { color: red; }',
  }).map(([path, text]) => [resolve(fixture, path), text]));
  const reads = new Map();
  const modules = baseRendererModules({ entry: resolve(fixture, 'index.tsx'), fileExists: file => files.has(file),
    readSource: file => { reads.set(file, (reads.get(file) ?? 0) + 1); return files.get(file); } });
  assert.deepEqual([...modules.keys()].map(file => relative(fixture, file)).sort(),
    ['Form.tsx', 'cycle.ts', 'index.tsx', 'lazy.js', 'shared.ts', 'style.css']);
  assert.ok([...reads.values()].every(count => count === 1), 'shared/cyclic dependencies are read exactly once');
});

test('真实renderer依赖包含职业编辑字段和聚落条目，预测Worker仍只含引擎依赖', () => {
  const modules = baseRendererModules();
  for (const file of ['共用/数值编辑字段.ts', '共用/聚落条目.ts', '共用/职业.ts', '共用/基地列表.ts'])
    assert.ok(modules.has(resolve(root, file)), file);
  const worker = baseWorkerSource();
  assert.match(worker, /共用\/建筑引擎\.ts/);
  assert.doesNotMatch(worker, /数值编辑字段|聚落条目|Occupation\.tsx|react-dom/);
  assert.match(worker, /action\.类型 === '__总览预测'/);
  assert.match(worker, /self\.postMessage\(\{ id, result \}\)/);
});

test('真实renderer源码依赖树不导入Pixi包，不扫描插画base64误报', () => {
  const imports = [];
  for (const [file, text] of baseRendererModules()) {
    if (!['.ts', '.tsx', '.js', '.mjs'].includes(extname(file))) continue;
    const node = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
    const visit = child => {
      if (ts.isImportDeclaration(child) || ts.isExportDeclaration(child) && child.moduleSpecifier)
        imports.push(child.moduleSpecifier.text);
      else if (ts.isCallExpression(child) && child.expression.kind === ts.SyntaxKind.ImportKeyword &&
        ts.isStringLiteral(child.arguments[0])) imports.push(child.arguments[0].text);
      ts.forEachChild(child, visit);
    };
    visit(node);
  }
  assert.ok(imports.includes('react'), 'the dependency assertion inspects actual package imports');
  assert.deepEqual(imports.filter(name => /^(?:pixi\.js|@pixi\/react)(?:\/|$)/.test(name)), []);
});

test('修改renderer外部共享字段会更新完整缓存指纹，无需写权威文件或构建', () => {
  const baseline = baseBundleFingerprint();
  assert.equal(baseBundleFingerprint(), baseline, 'same sources keep a deterministic fingerprint');
  for (const path of ['共用/数值编辑字段.ts', '共用/聚落条目.ts']) {
    const target = resolve(root, path), reads = [];
    const fingerprint = baseBundleFingerprint({ readFile: file => {
      reads.push(file);
      const bytes = readFileSync(file);
      return file === target ? Buffer.concat([bytes, Buffer.from('\n// simulated shared dependency revision\n')]) : bytes;
    } });
    assert.ok(reads.includes(target), path);
    assert.notEqual(fingerprint, baseline, `${path} must invalidate base.js`);
  }
  const unrelated = resolve(root, '共用/主角改名.ts');
  assert.equal(baseBundleFingerprint({ readFile: file => {
    assert.notEqual(file, unrelated, 'unrelated modules do not become renderer dependencies');
    return readFileSync(file);
  } }), baseline);
});

test('缺失的本地renderer依赖明确失败，不发布可误命中的缓存指纹', () => {
  assert.throws(() => baseRendererModules({ entry: resolve(fixture, 'index.tsx'),
    readSource: () => "import './missing';", fileExists: () => false }), /基地界面依赖不存在/);
});
