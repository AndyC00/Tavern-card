import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { 基地今日要事, 基地设施列表, 基地工程列表, 基地列表摘要 } from '../共用/基地列表.ts';
import { 建筑蓝图表, 建筑等级配置, 获取建筑蓝图 } from '../共用/建筑目录.ts';

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const context = vm.createContext({ 基地设施列表, 基地工程列表, blueprints: 建筑蓝图表,
  configuration: 建筑等级配置, blueprint: 获取建筑蓝图 });
const modelSource = source('界面/基地全景/model.ts')
  .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*/gm, '')
  .replace(/^export\s*\{[^}]+\};?\s*$/gm, '').replaceAll('export ', '');
const compiled = ts.transpileModule(modelSource, { compilerOptions: { target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext }, reportDiagnostics: true });
assert.equal(compiled.diagnostics.length, 0);
vm.runInContext(compiled.outputText + '\nglobalThis.model={facilityRows,projectRows,needsAttention};', context);
const { facilityRows, projectRows, needsAttention } = context.model;

const facility = (id, fields = {}) => ({ ID: id, 蓝图ID: 'rain', 名称: '集雨器', 等级: 1,
  状态: '完好', 投入人手: 1, 职业派工: { 工匠: 1 }, ...fields });
const project = (id, instance, fields = {}) => ({ ID: id, 实例ID: instance, 蓝图ID: 'rain', 类型: '建造',
  目标等级: 1, 状态: '施工中', 优先级: 0, 已完成人日: 2, 总人日: 10, 投入人数: 1,
  职业派工: { 工匠: 1 }, ...fields });
function snapshot(instances = [], projects = [], view = {}) {
  return { state: { 世界: { 天数: 5 }, 聚落: { 名称: '测试基地', 民心: 70 } }, identity: 'base', revision: '1',
    view: { 系统: { 版本: 2, 实例: Object.fromEntries(instances.map(x => [x.ID, x])),
      工程: Object.fromEntries(projects.map(x => [x.ID, x])) }, ...view } };
}

test('初始空状态与新建工程分开，工程不会伪装为真实设施', () => {
  assert.deepEqual(facilityRows(snapshot()), []);
  assert.deepEqual(projectRows(snapshot()), []);
  const s = snapshot([], [project('工程-1', '建筑-1')]);
  assert.equal(facilityRows(s).length, 0);
  const [row] = projectRows(s);
  assert.equal(row.id, '工程-1');
  assert.equal(row.instance, '建筑-1');
  assert.equal(row.level, 1);
  assert.equal(row.progress, 0.2);
  assert.equal(row.raw, s.view.系统.工程['工程-1']);
  assert.doesNotMatch(JSON.stringify(row), /"[xy]":/);
});

test('关联升级与修缮不覆盖设施运营状态或损坏原因', () => {
  const s = snapshot([facility('建筑-1'), facility('建筑-2', { 状态: '损坏' })], [
    project('工程-1', '建筑-1', { 类型: '升级', 目标等级: 2, 状态: '暂停' }),
    project('工程-2', '建筑-2', { 类型: '修缮' }),
  ], { 设施运行预测: { '建筑-1': { 状态: '运行' }, '建筑-2': { 状态: '运行' } } });
  const rows = facilityRows(s), running = rows.find(x => x.id === '建筑-1'), damaged = rows.find(x => x.id === '建筑-2');
  assert.equal(running.status, '运行');
  assert.equal(running.project, '工程-1');
  assert.equal(running.progress, 0.2);
  assert.equal(running.level, 1);
  assert.equal(needsAttention(running), false);
  assert.equal(damaged.status, '损坏');
  assert.deepEqual(damaged.reasons, ['损坏']);
  assert.equal(needsAttention(damaged), true);
  assert.equal(projectRows(s)[0].status, '暂停');
});

test('缺耗材、缺员、损坏、暂停、生效日和后台预测保持可区分', () => {
  const s = snapshot([
    facility('建筑-1'), facility('建筑-2', { 职业派工: {}, 投入人手: 99 }),
    facility('建筑-3', { 状态: '损坏' }), facility('建筑-4', { 状态: '暂停' }),
    facility('建筑-5', { 生效日: 6, 前等级: 0 }), facility('建筑-6'),
    facility('建筑-7', { 生效日: 6, 前等级: 1, 等级: 2 }),
  ], [], { 预测中: true, 设施运行预测: { '建筑-1': { 状态: '缺耗材' } } });
  const byId = Object.fromEntries(facilityRows(s).map(x => [x.id, x]));
  assert.equal(byId['建筑-1'].status, '缺耗材');
  assert.equal(byId['建筑-2'].status, '缺员');
  assert.equal(byId['建筑-3'].status, '损坏');
  assert.equal(byId['建筑-4'].status, '暂停');
  assert.equal(byId['建筑-5'].status, '次日生效');
  assert.equal(byId['建筑-6'].status, '预测中');
  assert.equal(byId['建筑-7'].status, '预测中', '升级次日生效前仍可运营旧等级');
  assert.equal(needsAttention(byId['建筑-6']), false);
  const fresh = facilityRows(snapshot([facility('建筑-8', { 生效日: 6, 职业派工: {} })]))[0];
  assert.equal(fresh.status, '次日生效');
  assert.deepEqual(fresh.reasons, ['缺员']);
  assert.equal(needsAttention(fresh), true, '状态之外的派工原因仍进入待办');
});

test('未知运营结果不伪称运行，已有当日结果与旧档人数仍可展示', () => {
  assert.equal(facilityRows(snapshot([facility('建筑-1')]))[0].status, '待预测');
  assert.equal(facilityRows(snapshot([facility('建筑-1', { 运行日: 5, 运行状态: '缺耗材' })]))[0].status, '缺耗材');
  assert.equal(facilityRows(snapshot([facility('建筑-1', { 运行日: 4, 运行状态: '运行' })]))[0].status, '待预测');
  assert.equal(facilityRows(snapshot([facility('建筑-1', { 职业派工: undefined, 投入人手: 1 })]))[0].status, '待预测');
});

test('工程无人施工与暂停原因均保留，实到预测为零也进入待办', () => {
  const s = snapshot([], [project('工程-1', '建筑-1', { 职业派工: {}, 投入人数: 99, 状态: '暂停' }),
    project('工程-2', '建筑-2'), project('工程-3', '建筑-3')], {
    工期: { '工程-2': { 首日人数: 0 }, '工程-3': { 首日人数: 1 } },
  });
  const rows = projectRows(s);
  assert.deepEqual(rows[0].reasons, ['暂停', '无人施工']);
  assert.deepEqual(rows[1].reasons, ['无人施工']);
  assert.equal(needsAttention(rows[2]), false);
  assert.equal(rows[1].status, '施工中');
});

test('设施待处理优先再按稳定数字编号；工程沿用引擎优先级升序及ID次序', () => {
  const s = snapshot([facility('建筑-10'), facility('建筑-3', { 状态: '损坏' }), facility('建筑-2'),
    facility('建筑-11', { 状态: '损坏' }), facility('旧档-z')], [
    project('工程-2', '建筑-2', { 优先级: 2 }), project('工程-3', '建筑-3', { 优先级: 1 }),
    project('工程-1', '建筑-1', { 优先级: 1 }),
  ]);
  assert.deepEqual(facilityRows(s).map(x => x.id), ['建筑-3', '建筑-11', '建筑-2', '建筑-10', '旧档-z']);
  assert.deepEqual(projectRows(s).map(x => x.id), ['工程-1', '工程-3', '工程-2']);
  s.view.系统.实例['建筑-99'] = facility('建筑-99');
  assert.deepEqual(facilityRows(s).slice(0, 4).map(x => x.id), ['建筑-3', '建筑-11', '建筑-2', '建筑-10']);
});

test('纯投影保留所有输入引用且不改写状态、派工、项目或预测', () => {
  const s = snapshot([facility('建筑-1')], [project('工程-1', '建筑-1')]);
  const original = structuredClone(s);
  assert.equal(facilityRows(s)[0].raw, s.view.系统.实例['建筑-1']);
  assert.equal(projectRows(s)[0].raw, s.view.系统.工程['工程-1']);
  assert.deepEqual(基地设施列表(s.state, s.view), facilityRows(s));
  assert.deepEqual(基地工程列表(s.state, s.view), projectRows(s));
  基地列表摘要(s.state, s.view);
  assert.deepEqual(s, original);
});

test('完整摘要准确区分设施与工程，复用资源民心及待办入口且转义存档文本', () => {
  const s = snapshot([facility('建筑-1', { 职业派工: {} }), facility('建筑-2', { 状态: '损坏' })],
    [project('工程-1', '建筑-3', { 状态: '暂停', 职业派工: {} })], {
      收支: { 资源: [{ 资源ID: '食物', 库存: 50, 净额: 4 }, { 资源ID: '水', 库存: 60, 净额: -2 }],
        民心预测: { 基础变化: 1, 经营奖励: 2, 预计民心: 73, 说明: ['满员收益'] } },
      劳动力: { 总人口: 20, 可用人数: 12, 运营已派人数: 3, 施工已派人数: 2, 施工可用人数: 7 },
    });
  s.state.聚落.名称 = '<script>bad</script>';
  const html = 基地列表摘要(s.state, s.view);
  assert.match(html, /2 座设施 · 1 项工程/);
  assert.match(html, /待处理：2 座设施 · 1 项工程/);
  assert.match(html, /data-base-open="设施">管理基地/);
  assert.match(html, /data-base-open="设施" data-base-attention="true">待派运营 1/);
  assert.match(html, /data-base-open="设施" data-base-attention="true">损坏 1/);
  assert.match(html, /data-base-open="工程" data-base-attention="true">无人施工 1/);
  assert.match(html, /data-base-open="工程" data-base-attention="true">暂停工程 1/);
  assert.match(html, /当前民心/);
  assert.match(html, /预计 73/);
  assert.match(html, /总人口 20 · 可用 12 · 运营 3 · 施工 2/);
  assert.match(html, /\+4 \/ 日 · 预测/);
  assert.match(html, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>|<svg|<canvas|base-mini/);
});

test('空白摘要与后台预测使用可辨认文案，轻入口复用统一摘要', () => {
  assert.match(基地列表摘要({}, {}), /0 座设施 · 0 项工程/);
  assert.match(基地列表摘要({}, {}), /尚无设施或工程/);
  assert.match(基地列表摘要({}, { 预测中: true }), /预测中…/);
  assert.match(source('共用/基地摘要.ts'), /return 基地列表摘要\(状态, 视图\);/);
});

test('今日要事从预测缺口定位可增派设施与停工工程，只提供入口数据', () => {
  const s = snapshot([
    facility('建筑-1', { 投入人手: 0, 职业派工: {} }),
    facility('建筑-2', { 投入人手: 2, 职业派工: { 工匠: 2 } }),
  ], [
    project('工程-1', '建筑-9', { 职业派工: {}, 投入人数: 0 }),
    project('工程-2', '建筑-10', { 状态: '暂停', 职业派工: {} }),
  ], {
    收支: {
      资源: [{ 资源ID: '食物', 库存: 80, 净额: 0 }, { 资源ID: '水', 库存: 8, 净额: -20 }],
    },
    劳动力: { 职业: { 空闲: { 可派: 2 } } },
    设施运行预测: { '建筑-1': { 状态: '运行' }, '建筑-2': { 状态: '运行' } },
  });
  const original = structuredClone(s);
  assert.deepEqual(基地今日要事(s.state, s.view), {
    资源: '水', 缺口: 12, 设施ID: '建筑-1', 工程ID: '工程-1',
  });
  assert.deepEqual(s, original, '定位待办不得写入派工、工程或预测');
});

test('今日要事不越过预测、只读和停用状态，也不把待处理全部当作可预览项', () => {
  const s = snapshot([facility('建筑-1', { 投入人手: 0, 职业派工: {} })],
    [project('工程-1', '建筑-9', { 职业派工: {}, 投入人数: 0, 状态: '暂停' })], {
      收支: {
        资源: [{ 资源ID: '食物', 库存: 80, 净额: 0 }, { 资源ID: '水', 库存: 8, 净额: -20 }],
      },
      劳动力: { 职业: { 空闲: { 可派: 2 } } },
      设施运行预测: { '建筑-1': { 状态: '运行' } },
    });
  assert.equal(基地今日要事(s.state, s.view).工程ID, '', '暂停工程应等待复工而不是施工派工');
  assert.deepEqual(基地今日要事(s.state, { ...s.view, 预测中: true }), {
    资源: '', 缺口: 0, 设施ID: '', 工程ID: '',
  });
  assert.deepEqual(基地今日要事(s.state, { ...s.view, 预测错误: '核算失败' }), {
    资源: '', 缺口: 0, 设施ID: '', 工程ID: '',
  });
  assert.deepEqual(基地今日要事(s.state, { ...s.view, 只读原因: '历史楼层只读' }), {
    资源: '水', 缺口: 12, 设施ID: '', 工程ID: '',
  });
  s.view.收支.资源[1].库存 = 30;
  s.view.设施运行预测['建筑-1'].状态 = '缺员';
  assert.equal(基地今日要事(s.state, s.view).缺口, 0);
  assert.equal(基地今日要事(s.state, s.view).设施ID, '建筑-1', '收支足够时仍可定位无产出缺员');
  s.view.收支.资源[1].库存 = 8;
  s.view.劳动力.职业 = { 女仆: { 可派: 2 } };
  s.view.设施运行预测['建筑-1'].状态 = '缺员';
  assert.equal(基地今日要事(s.state, s.view).设施ID, '建筑-1', '集水棚允许任意职业，不能误判为不可派');
});
