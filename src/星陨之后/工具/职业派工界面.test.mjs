import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { 建筑蓝图表, 建筑等级配置, 获取建筑蓝图 } from '../共用/建筑目录.ts';

const read = name => fs.readFileSync(new URL('../界面/基地全景/' + name, import.meta.url), 'utf8');
const stripImports = text => text.replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*/gm, '')
  .replace(/^export\s*\{[^}]+\};?\s*$/gm, '').replaceAll('export ', '');
const names = ['allowedWorkers', 'availableWorkers', 'assignmentTotal', 'constructionAction', 'existingAssignments', 'formatAssignments',
  'formatMaterials', 'formatResources', 'mergeAssignments', 'migrationAssignments', 'migrationNeeded', 'migrationWorkerSnapshot',
  'workerKeys', 'workerActions', 'staffingPlan', 'withAssignments', 'validateAction'];
function evaluate(source, fileName, context) {
  const result = ts.transpileModule(source, { fileName, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React }, reportDiagnostics: true });
  assert.equal(result.diagnostics.length, 0, `${fileName}语法`);
  vm.runInContext(result.outputText, context);
}
const context = vm.createContext({ React, console, blueprints: 建筑蓝图表, configuration: 建筑等级配置, blueprint: 获取建筑蓝图 });
evaluate(stripImports(read('model.ts')) + `\nglobalThis.model={${names.join(',')}};`, 'model.ts', context);
evaluate(stripImports(read('App.tsx')) + '\nglobalThis.components={WorkerFields,LaborSummary,MoraleForecast,Quote};', 'App.tsx', context);
const model = context.model, components = context.components;
const plain = value => JSON.parse(JSON.stringify(value));
const snapshot = () => ({ state: {}, identity: 'a', revision: 'r1', view: { 系统: { 版本: 2, 实例: {
  r: { ID: 'r', 蓝图ID: 'rain', 职业派工: { 女仆: 2, 空闲: 1 } },
  f: { ID: 'f', 蓝图ID: 'fish', 职业派工: { 食物收集: 3 } },
}, 工程: { p: { ID: 'p', 蓝图ID: 'rain', 职业派工: { 工匠: 2 } } } }, 劳动力: { 总人口: 20, 可用人数: 8, 运营已派人数: 6, 施工已派人数: 2, 施工可用人数: 12,
  职业: { 女仆: { 总量: 5, 运营占用: 3, 施工占用: 1, 可派: 1 }, 工匠: { 总量: 4, 运营占用: 0, 施工占用: 2, 可派: 2 } },
} } });

test('模型按正式职业和蓝图准入取来源，施工允许八职业及空闲', () => {
  assert.deepEqual(plain(model.allowedWorkers('maid-cafe')), ['女仆']);
  assert.deepEqual(plain(model.allowedWorkers('fish')), ['食物收集', '女仆']);
  assert.equal(model.allowedWorkers('fish', true).length, 9);
  assert.ok(model.allowedWorkers('rain').includes('空闲'));
  assert.ok(!model.allowedWorkers('fish').includes('空闲'));
  assert.equal(model.constructionAction('升级'), true); assert.equal(model.constructionAction('批量施工派工'), true);
  assert.equal(model.constructionAction('派工'), false);
});

test('运营建议优先原职业，缺人再用女仆并保留手选来源', () => {
  const s = snapshot();
  const action = { 类型: '派工', 实例ID: 'f' };
  const fish = s.view.系统.实例.f;
  fish.职业派工 = {};
  s.view.劳动力.职业.食物收集 = { 可派: 2 };
  const plan = model.staffingPlan(s, action);
  assert.deepEqual(plain(plan.adjust(2).职业派工), { 食物收集: 2 });
  assert.deepEqual(plain(plan.adjust(3).职业派工), { 食物收集: 2, 女仆: 1 });
  const manual = model.staffingPlan(s, { ...action, 职业派工: { 女仆: 1 } });
  assert.deepEqual(plain(manual.adjust(2).职业派工), { 女仆: 1, 食物收集: 1 });
  fish.蓝图ID = 'hospital';
  assert.deepEqual(plain(model.staffingPlan(s, action).adjust(3).职业派工), { 女仆: 1 });
  for (const id of ['tavern', 'brothel']) {
    fish.蓝图ID = id;
    assert.equal(model.staffingPlan(s, action).max, 0);
  }
});

test('模型合并同型职业明细，编辑可用加回原派，转派按同职业增加', () => {
  const s = snapshot(), before = structuredClone(s);
  assert.deepEqual(plain(model.existingAssignments(s, { 类型: '派工', 实例ID: 'r' })), { 女仆: 2, 空闲: 1 });
  assert.deepEqual(plain(model.existingAssignments(s, { 类型: '批量施工派工', 蓝图ID: 'rain' })), { 工匠: 2 });
  const free = model.availableWorkers(s, { 女仆: 2 }, { 工匠: 1 });
  assert.equal(free.女仆, 3); assert.equal(free.工匠, 3); assert.equal(free.空闲, 0);
  const action = model.withAssignments({ 类型: '建造', 蓝图ID: 'rain' }, { 工匠: 2, 空闲: 1 });
  assert.equal(action.人数, 3); assert.equal(model.validateAction(action), '');
  assert.deepEqual(s, before);
});

test('模型拒绝标量非零、旧职业、负数、小数、空白、合计不符及跨职业转派', () => {
  for (const action of [
    { 类型: '派工', 人数: 2 },
    { 类型: '建造', 人数: 1, 职业派工: { 采集: 1 } },
    { 类型: '建造', 人数: 1, 职业派工: { 女仆: -1 } },
    { 类型: '建造', 人数: 1, 职业派工: { 女仆: 0.5 } },
    { 类型: '建造', 人数: 0, 职业派工: { 女仆: '' } },
    { 类型: '建造', 人数: 3, 职业派工: { 女仆: 2 } },
    { 类型: '建造', 人数: 2, 职业派工: { 工匠: 2 }, 转派: { 蓝图ID: 'rain', 人数: 1, 职业派工: { 空闲: 1 } } },
    { 类型: '迁移', 迁移派工: { 实例: { r: { 女仆: '' } }, 工程: {} } },
  ]) assert.notEqual(model.validateAction(action), '');
  assert.equal(model.validateAction({ 类型: '建造', 人数: 0, 职业派工: {} }), '');
});

test('v1及职业待迁移均阻止常规操作，建议派工深拷贝后可编辑', () => {
  assert.equal(model.migrationNeeded({ 系统: { 版本: 1 }, 迁移: { 需要迁移: false } }), true);
  assert.equal(model.migrationNeeded({ 系统: { 版本: 2 }, 迁移: { 需要迁移: true } }), true);
  assert.equal(model.migrationNeeded({ 系统: { 版本: 2 }, 迁移: { 需要迁移: false } }), false);
  const migration = { 建议职业派工: { 实例: { r: { 女仆: 2 } }, 工程: { p: { 空闲: 1 } } } };
  const draft = model.migrationAssignments(migration); draft.实例.r.女仆 = 1;
  assert.equal(migration.建议职业派工.实例.r.女仆, 2); assert.equal(draft.工程.p.空闲, 1);
});

test('迁移编辑用映射后有效职业人数核算全部目标，超派时不错误加回总池', () => {
  const s = snapshot(), draft = { 实例: { r: { 女仆: 4 }, other: { 女仆: 1 } }, 工程: { p: { 工匠: 1 } } };
  const mapped = model.migrationWorkerSnapshot(s, { 职业: { 有效分工: { 女仆: 3, 工匠: 2 } } }, draft);
  assert.equal(mapped.view.劳动力.职业.女仆.总量, 3);
  assert.equal(mapped.view.劳动力.职业.女仆.可派, -2);
  assert.equal(model.availableWorkers(mapped, draft.实例.r).女仆, 2);
  assert.equal(model.availableWorkers(mapped, draft.工程.p).工匠, 2);
});

test('React职业表单显示女性限定、占用和本目标可派量及不足原因，改动保持职业明细', () => {
  let changed;
  const props = { snapshot: snapshot(), value: { 女仆: 4 }, keys: ['女仆'], existing: { 女仆: 2 }, onChange: value => changed = value };
  const html = renderToStaticMarkup(React.createElement(components.WorkerFields, props));
  assert.match(html, /女性限定/); assert.match(html, /总量 5/); assert.match(html, /运营 3/); assert.match(html, /施工 1/);
  assert.match(html, /max="3"/); assert.match(html, /女仆不足 1 人/); assert.doesNotMatch(html, /aria-label="工匠"/);
  const tree = components.WorkerFields(props);
  const row = tree.props.children[2][0]; row.props.children[0].props.onChange('');
  assert.equal(changed.女仆, ''); assert.notEqual(model.validateAction(model.withAssignments({ 类型: '派工' }, changed)), '');
});

test('React迁移报价展示正式职业派工与缺口，民心说明和劳动力明细不再称独立岗位', () => {
  const quote = renderToStaticMarkup(React.createElement(components.Quote, { action: { 类型: '迁移' }, value: { 迁移: {
    职业改名: [{ 旧名: '采集', 新名: '女仆', 人数: 2 }], 建筑: [{ ID: 'r', 名称: '雨棚', 蓝图ID: 'rain', 等级: 1, 职业派工: { 女仆: 1 } }],
    工程: [{ ID: 'p', 名称: '工程', 职业派工: { 工匠: 1 } }], 派工缺口: [{ 类型: '运营', ID: 'r', 需求: 2, 可派: 1, 缺口: 1, 原因: '职业不足' }],
  }, 收支: { 民心预测: { 基础变化: 1, 经营奖励: 2, 预计民心: 63, 说明: ['经营奖励待跨日结算'] } } } }));
  assert.match(quote, /采集 → 女仆/); assert.match(quote, /工匠 1 人/); assert.match(quote, /需求 2 · 可派 1 · 缺口 1/);
  assert.match(quote, /预计民心 63/); assert.match(quote, /经营奖励待跨日结算/); assert.doesNotMatch(quote, /冻结待核对/);
  const labor = renderToStaticMarkup(React.createElement(components.LaborSummary, { value: snapshot().view.劳动力 }));
  assert.match(labor, /可用人数 <b>8<\/b>/);
  assert.match(labor, /<th>职业<\/th><th>总量<\/th>/);
  assert.match(labor, /<th scope="row">[^<]+<\/th><td>5<\/td>/); assert.doesNotMatch(labor, /独立岗位/);
});
