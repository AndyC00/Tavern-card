import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const read = name => fs.readFileSync(new URL('../共用/' + name, import.meta.url), 'utf8');
const source = read('建筑目录.ts').replaceAll('export ', '') + '\n' + read('建筑界面.ts').replace(/^import .*$/gm, '').replaceAll('export ', '') + '\nglobalThis.factory=创建建筑界面;';
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }, reportDiagnostics: true });
assert.equal(code.diagnostics.length, 0, 'UI syntax');
async function harness(extra = {}) {
  const events = {};
  let calls = [], readOnly = false, previews = [];
  const view = { 系统: { 实例: {}, 工程: {} }, 迁移: { 需要迁移: false }, ...extra };
  const service = {
    查看: () => ({ ...view, 票据: readOnly ? undefined : { 聊天: 'a', 版本: 1 } }),
    预览: (_ticket, action) => { previews.push(action); return { 可执行: true, 材料: [], 总人日: 6, 最大施工人数: 3, 投入人数: 3, 预计天数: 2 }; },
    提交: (_ticket, action) => { calls.push(action); return '已完成'; },
  };
  const ctx = { console, waitGlobalInitialized: async () => service };
  vm.createContext(ctx); vm.runInContext(code.outputText, ctx);
  const container = { addEventListener: (n, f) => events[n] = f, removeEventListener: () => {}, querySelector: () => null };
  const state = { 全局: { 当前路线: '季伯常' }, 聚落: { 名称: '铁港', 控制者: '铁港议事会' } };
  const ui = ctx.factory(container, () => ui.读取(state, 4));
  await Promise.resolve(); ui.读取(state, 4);
  return { ui, calls, previews, view, state,
    readonly: () => { readOnly = true; ui.读取(state, 1); },
    click: (action, id = 'rain') => events.click({ target: { closest: () => ({ disabled: false, dataset: { buildingAction: action, buildingId: id } }) } }),
    page: (key, offset) => events.click({ target: { closest: () => ({ disabled: false, dataset: { buildingPage: key, buildingOffset: String(offset) } }) } }),
    jump: id => events.click({ target: { closest: () => ({ disabled: false, dataset: { buildingJump: id } }) } }),
    input: (key, field, value) => events.input({ target: { matches: () => true, dataset: { buildingKey: key, buildingField: field }, value } }),
  };
}
test('building UI uses actual owner, quotes then confirms without duplicate execution', async () => {
  const h = await harness();
  assert.match(h.ui.渲染(), /向据点拥有者推动建设/);
  assert.match(h.ui.渲染(), /铁港议事会/);
  assert.match(h.ui.渲染(), /最高 Lv3/);
  await h.click('建造'); assert.match(h.ui.渲染(), /确认建造/);
  await h.click('确认'); assert.equal(h.calls.length, 1);
  await h.click('确认'); assert.equal(h.calls.length, 1);
  h.readonly(); await h.click('建造'); assert.equal(h.calls.length, 1);
  assert.match(h.ui.渲染(), /历史楼层只读/); h.ui.销毁();
});
test('building UI validates integers and invalidates a quote when draft changes', async () => {
  const h = await harness(); h.input('rain', '人数', '-1'); await h.click('建造');
  assert.equal(h.previews.length, 0); assert.match(h.ui.渲染(), /合法的非负整数/);
  h.input('rain', '人数', '2'); await h.click('建造'); assert.equal(h.previews[0].人数, 2);
  h.input('rain', '人数', '3'); await h.click('确认'); assert.equal(h.calls.length, 0);
});
test('building UI groups and paginates city-scale instances and projects', async () => {
  const 实例 = {}, 工程 = {};
  for (let i = 0; i < 2000; i++) {
    实例['r' + i] = { ID: 'r' + i, 蓝图ID: 'rain', 名称: '雨水棚' + i, 等级: 1, 状态: '完好', 投入人手: 2 };
    工程['p' + i] = { ID: 'p' + i, 蓝图ID: 'rain', 类型: '建造', 目标等级: 1, 总人日: 6, 已完成人日: 0, 投入人数: 3, 状态: '施工中', 优先级: i };
  }
  const h = await harness({ 系统: { 实例, 工程 } });
  let html = h.ui.渲染(); assert.match(html, /2000 座/); assert.match(html, /第 1\/100 页/);
  assert.equal((html.match(/data-building-action="派工"/g) ?? []).length, 20);
  assert.equal((html.match(/data-building-action="施工派工"/g) ?? []).length, 20);
  await h.page('rain:1', 1); html = h.ui.渲染(); assert.match(html, /雨水棚20/); assert.doesNotMatch(html, /雨水棚0 ·/);
  h.input('批量:rain', '人数', '100'); await h.click('批量派工'); assert.equal(h.previews.at(-1).人数, 100);
});
test('building UI shows projected shortages and navigates prerequisites across pools', async () => {
  const h = await harness({ 收支: { 可撑天数: 2, 口粮人数: 120, 资源: [{ 资源ID: '水', 名称: '水', 单位: '份', 基础产出: 60, 产出: 30, 入库: 30, 待领: 0, 运行耗材: 0, 居民消耗: 120, 净额: -90, 库存: 180, 可撑天数: 2 }], 停产: ['净水站缺电'], 事实: [] }, 劳动力: { 总人口: 120, 独立岗位人数: 20, 运营已派人数: 10, 施工已派人数: 6, 施工可用人数: 90 }, 仓储: { 容量: { 份: 200 }, 已用: { 份: 180 } } });
  let html = h.ui.渲染(); assert.match(html, /食水约可撑 2 天/); assert.match(html, /净额 -90/); assert.match(html, /净水站缺电/); assert.match(html, /份 180\/200/);
  await h.jump('research'); html = h.ui.渲染(); assert.match(html, /data-building-pool="特殊" aria-pressed="true"/); assert.match(html, /data-building-blueprint="research"/);
  await h.jump('workshop'); html = h.ui.渲染(); assert.match(html, /data-building-pool="基地" aria-pressed="true"/);
});

test('building UI supports explicit empty-start preview and verified ability targets', async () => {
  const h = await harness({ 开局: { 可初始化: true }, 能力: { 锚点: [{ ID: 'known', 地点: '铁港' }] } });
  assert.match(h.ui.渲染(), /空白起步/); await h.click('初始化', '空白'); assert.equal(h.previews.at(-1).方案, '空白');
  await h.click('传送', 'station:传送'); assert.equal(h.previews.length, 1);
  h.input('station:传送', '目标', 'known'); await h.click('传送', 'station:传送'); assert.equal(h.previews.at(-1).目标, 'known');
});
