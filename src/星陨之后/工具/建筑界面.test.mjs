import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { buildCard } from './打包.mjs';
import { readPackedBottom } from './读取打包界面.mjs';
import { 建筑威胁预警 } from '../共用/建筑能力.ts';

const read = name => fs.readFileSync(new URL('../共用/' + name, import.meta.url), 'utf8');
const source = read('建筑目录.ts').replaceAll('export ', '') + '\n' + read('建筑界面.ts').replace(/^import .*$/gm, '').replaceAll('export ', '') + '\nglobalThis.factory=创建建筑界面;';
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }, reportDiagnostics: true });
assert.equal(code.diagnostics.length, 0, 'UI syntax');
async function harness(extra = {}) {
  const events = {};
  let calls = [], readOnly = false, previews = [];
  const view = { 系统: { 实例: {}, 工程: {} }, 迁移: { 需要迁移: false }, ...extra };
  view.系统 = { 版本: 2, ...view.系统 };
  const service = {
    查看: () => ({ ...view, 票据: readOnly ? undefined : { 聊天: 'a', 版本: 1 } }),
    预览: (_ticket, action) => { previews.push(action); return { 可执行: true, 材料: [], 总人日: 6, 最大施工人数: 3, 投入人数: 3, 预计天数: 2 }; },
    提交: (_ticket, action) => { calls.push(action); return '已完成'; },
  };
  const ctx = { console, 星陨之后_建筑: service, waitGlobalInitialized: async () => {} };
  vm.createContext(ctx); vm.runInContext(code.outputText, ctx);
  const container = { addEventListener: (n, f) => events[n] = f, removeEventListener: () => {}, querySelector: () => null };
  const state = { 全局: { 当前路线: '季伯常' }, 聚落: { 名称: '铁港', 控制者: '铁港议事会' } };
  const ui = ctx.factory(container, () => ui.读取(state, 4));
  await Promise.resolve(); ui.读取(state, 4);
  return { ui, calls, previews, view, state, service,
    replaceService: next => { ctx.星陨之后_建筑 = next; },
    readonly: () => { readOnly = true; ui.读取(state, 1); },
    click: (action, id = 'rain') => events.click({ target: { closest: () => ({ disabled: false, dataset: { buildingAction: action, buildingId: id } }) } }),
    page: (key, offset) => events.click({ target: { closest: () => ({ disabled: false, dataset: { buildingPage: key, buildingOffset: String(offset) } }) } }),
    jump: id => events.click({ target: { closest: () => ({ disabled: false, dataset: { buildingJump: id } }) } }),
    input: (key, field, value) => events.input({ target: { matches: () => true, dataset: { buildingKey: key, buildingField: field }, value } }),
  };
}

test('建筑服务热重载后使用新实例，丢弃旧报价并重新预览、确认', async () => {
  const h = await harness();
  await h.click('建造');
  let previews = 0, commits = 0;
  const next = {
    查看: () => ({ ...h.view, 票据: { 聊天: 'a', 版本: 2 } }),
    预览: () => { previews++; return { 可执行: true }; },
    提交: () => { commits++; return '新版已确认'; },
  };
  h.service.查看 = () => { throw TypeError("Cannot read properties of undefined (reading 'getContext')"); };
  h.replaceService(next);
  assert.doesNotThrow(() => h.ui.读取(h.state, 4));
  assert.doesNotMatch(h.ui.渲染(), /确认建造/);
  await h.click('确认');
  assert.equal(commits, 0);
  await h.click('建造');
  await h.click('确认');
  assert.equal(previews, 1);
  assert.equal(commits, 1);
  assert.equal(h.calls.length, 0);
});

test('建筑服务失效时保留可读界面，下一次读取可恢复', async () => {
  const h = await harness();
  const read = h.service.查看;
  h.service.查看 = () => { throw TypeError("Cannot read properties of undefined (reading 'getContext')"); };
  assert.doesNotThrow(() => h.ui.读取(h.state, 4));
  assert.match(h.ui.渲染(), /建筑功能暂时不可用/);
  await h.click('建造');
  assert.equal(h.previews.length, 0);
  h.service.查看 = read;
  h.ui.读取(h.state, 4);
  assert.doesNotMatch(h.ui.渲染(), /建筑功能暂时不可用/);
  await h.click('建造');
  assert.equal(h.previews.length, 1);
});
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
  const h = await harness(); h.input('rain', '职业:工匠', '-1'); await h.click('建造');
  assert.equal(h.previews.length, 0); assert.match(h.ui.渲染(), /非负整数/);
  h.input('rain', '职业:工匠', '2'); await h.click('建造'); assert.equal(h.previews[0].人数, 2);
  assert.equal(h.previews[0].职业派工.工匠, 2);
  h.input('rain', '职业:工匠', '3'); await h.click('确认'); assert.equal(h.calls.length, 0);
  h.input('rain', '职业:工匠', ''); await h.click('建造'); assert.equal(h.previews.length, 1);
  assert.match(h.ui.渲染(), /不能为空/);
});
test('building UI groups and paginates city-scale instances and projects', async () => {
  const 实例 = {}, 工程 = {};
  for (let i = 0; i < 2000; i++) {
    实例['r' + i] = { ID: 'r' + i, 蓝图ID: 'rain', 名称: '雨水棚' + i, 等级: 1, 状态: '完好', 职业派工: { 空闲: 2 }, 投入人手: 2 };
    工程['p' + i] = { ID: 'p' + i, 蓝图ID: 'rain', 类型: '建造', 目标等级: 1, 总人日: 6, 已完成人日: 0, 职业派工: { 空闲: 3 }, 投入人数: 3, 状态: '施工中', 优先级: i };
  }
  const h = await harness({ 系统: { 实例, 工程 } });
  let html = h.ui.渲染(); assert.match(html, /2000 座/); assert.match(html, /第 1\/100 页/);
  assert.equal((html.match(/data-building-action="派工"/g) ?? []).length, 20);
  assert.equal((html.match(/data-building-action="施工派工"/g) ?? []).length, 20);
  await h.page('rain:1', 1); html = h.ui.渲染(); assert.match(html, /雨水棚20/); assert.doesNotMatch(html, /雨水棚0 ·/);
  h.input('批量运营:rain', '职业:空闲', '100'); await h.click('批量派工'); assert.equal(h.previews.at(-1).人数, 100);
  assert.equal(h.previews.at(-1).职业派工.空闲, 100);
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

test('building UI submits explicit batch count, pooled workers, priority and production transfer', async () => {
  const h = await harness({ 系统: { 实例: { r: { ID: 'r', 蓝图ID: 'rain', 等级: 1, 名称: '雨棚', 状态: '完好', 职业派工: { 空闲: 2 }, 投入人手: 2 } }, 工程: {} } });
  h.input('rain', '数量', '2'); h.input('rain', '职业:空闲', '4'); h.input('rain', '职业:工匠', '2'); h.input('rain', '优先级', '8');
  h.input('rain', '转派来源', 'rain'); h.input('rain', '转派职业:空闲', '2');
  await h.click('批量升级');
  assert.equal(h.previews.at(-1).类型, '批量升级');
  assert.equal(h.previews.at(-1).数量, 2); assert.equal(h.previews.at(-1).人数, 6);
  assert.equal(h.previews.at(-1).优先级, 8); assert.equal(h.previews.at(-1).转派.人数, 2);
  assert.equal(h.previews.at(-1).职业派工.空闲, 4); assert.equal(h.previews.at(-1).职业派工.工匠, 2);
  assert.equal(h.previews.at(-1).转派.职业派工.空闲, 2);
  assert.match(h.ui.渲染(), /转派后日产|工程优先级/);
});

test('building UI exposes actual daily ledgers, preserved migration data and historical proposal owner', async () => {
  const h = await harness({ 系统: { 实例: {}, 工程: {},
    历史工程: [{ 蓝图ID: 'rain', 类型: '建造', 目标等级: 1, 竣工日: 3, 生效日: 4, 提交路线: '季伯常', 提案对象: '旧议事会' }],
    日账: { 3: { 天数: 3, 资源: { 水: { 名称: '水', 单位: '份', 产出: 20, 入库: 20, 待领: 0, 运行耗材: 0, 居民消耗: 10, 净额: 10 } } } },
    旧设施: { 自定义设施: { 等级: 99 } }, 旧工程: {} } });
  const html = h.ui.渲染(); assert.match(html, /建设提案对象：旧议事会/);
  assert.match(html, /生产 20，运营 −0，居民 −10，净变化 10/);
  assert.match(html, /自定义设施/); assert.match(html, /冻结工程/);
});

test('职业派工按准入展示、编辑时加回本目标人手，零需求不显示运营入口', async () => {
  const h = await harness({ 系统: { 实例: {
    f: { ID: 'f', 蓝图ID: 'fish', 名称: '渔棚', 等级: 1, 状态: '完好', 职业派工: { 食物收集: 2 }, 投入人手: 2 },
    w: { ID: 'w', 蓝图ID: 'warehouse', 名称: '仓库', 等级: 1, 状态: '完好', 职业派工: {}, 投入人手: 0 },
  }, 工程: {} }, 劳动力: { 职业: { 食物收集: { 总量: 5, 运营占用: 3, 施工占用: 1, 可派: 1 } } } });
  const html = h.ui.渲染();
  const fields = [...html.matchAll(/<input[^>]+data-building-key="运营:f"[^>]*>/g)].map(x => x[0]);
  assert.equal(fields.length, 2); assert.match(fields[1], /职业:女仆/);
  assert.match(fields[0], /职业:食物收集/); assert.match(fields[0], /max="3"/);
  assert.doesNotMatch(html, /data-building-action="派工" data-building-id="w"/);
  assert.doesNotMatch(html, /data-building-action="批量派工" data-building-id="warehouse"/);
  await h.click('派工', 'f'); assert.equal(h.previews.at(-1).职业派工.食物收集, 2);
  h.input('运营:f', '职业:食物收集', '0'); await h.click('派工', 'f');
  assert.equal(h.previews.at(-1).人数, 0); assert.equal(h.previews.at(-1).职业派工.食物收集, 0);
});

test('旧v1即使迁移标记为false仍支持编辑职业来源、重新预览后确认', async () => {
  const h = await harness({ 系统: { 版本: 1, 实例: { r: { ID: 'r', 蓝图ID: 'rain', 名称: '雨棚', 等级: 1, 投入人手: 2 } }, 工程: {} },
    迁移: { 需要迁移: false, 职业改名: [{ 旧名: '采集', 新名: '女仆', 人数: 3 }],
      职业: { 有效分工: { 女仆: 3, 工匠: 2, 空闲: 4 } },
      建筑: [{ ID: 'r', 蓝图ID: 'rain', 等级: 1, 名称: '雨棚', 职业派工: { 空闲: 2 } }],
      工程: [{ ID: 'p', 蓝图ID: 'fish', 等级: 1, 名称: '渔棚工程', 职业派工: { 工匠: 1 } }],
      建议职业派工: { 实例: { r: { 空闲: 2 } }, 工程: { p: { 工匠: 1 } } },
      派工缺口: [{ 类型: '运营', ID: 'r', 需求: 3, 可派: 2, 缺口: 1, 原因: '职业不足' }],
    } });
  const before = structuredClone(h.state), html = h.ui.渲染();
  assert.match(html, /旧系统版本低于 2/); assert.match(html, /采集/); assert.match(html, /职业不足/);
  const field = [...html.matchAll(/<input[^>]+data-building-key="迁移:实例:r"[^>]*>/g)].find(x => x[0].includes('职业:空闲'))[0];
  assert.doesNotMatch(field, /disabled/); assert.match(field, /max="4"/);
  await h.click('建造'); assert.equal(h.previews.length, 0);
  h.input('迁移:实例:r', '职业:空闲', '1'); h.input('迁移:实例:r', '职业:女仆', '1');
  await h.click('迁移'); assert.equal(h.previews.at(-1).迁移派工.实例.r.空闲, 1);
  assert.equal(h.previews.at(-1).迁移派工.实例.r.女仆, 1); assert.equal(h.previews.at(-1).迁移派工.工程.p.工匠, 1);
  h.input('迁移:实例:r', '职业:空闲', '0'); await h.click('确认'); assert.equal(h.calls.length, 0);
  await h.click('迁移'); await h.click('确认'); assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].迁移派工.实例.r.空闲, 0); assert.deepEqual(h.state, before);
});

test('职业转派逐项校验同职业施工人数，空白和异步过时报价不能提交', async () => {
  const h = await harness();
  h.input('rain', '职业:工匠', '2'); h.input('rain', '转派来源', 'rain'); h.input('rain', '转派职业:空闲', '1');
  await h.click('建造'); assert.equal(h.previews.length, 0); assert.match(h.ui.渲染(), /转出职业人数不得超过/);
  h.input('rain', '转派职业:空闲', '0'); h.input('rain', '转派职业:工匠', '');
  await h.click('建造'); assert.equal(h.previews.length, 0); assert.match(h.ui.渲染(), /不能为空/);
  h.input('rain', '转派来源', '');
  let resolve;
  h.service.预览 = () => new Promise(done => resolve = done);
  const pending = h.click('建造');
  h.input('rain', '职业:工匠', '1'); resolve({ 可执行: true }); await pending;
  await h.click('确认'); assert.equal(h.calls.length, 0); assert.doesNotMatch(h.ui.渲染(), /确认建造/);
});

test('只读原因禁止伪造按钮点击，民心预测展示基础与经营奖励', async () => {
  const h = await harness({ 只读原因: '异地只读', 收支: { 民心预测: { 基础变化: 1, 经营奖励: 2, 预计民心: 63, 说明: ['经营满员奖励'] } } });
  await h.click('建造'); assert.equal(h.previews.length, 0);
  const html = h.ui.渲染(); assert.match(html, /预计民心 63/); assert.match(html, /经营奖励 \+2/); assert.match(html, /经营满员奖励/);
});

test('packed siege page renders the forecast building window without changing scheduled threats', () => {
  const html = readPackedBottom(buildCard());
  const js = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(x => x.includes('  const 攻城页 ='));
  const section = js.slice(js.indexOf('  const 攻城页 ='), js.indexOf('  // ---------- 库存 ----------'));
  const render = new Function('建筑威胁预警', `const esc=String,num=(v,f=0)=>Number(v??f),条=()=>'',数值编辑属性=()=>'',攻城决定按钮=()=>'',攻城决定提示='';\n${section}\nreturn 攻城页;`)(建筑威胁预警);
  const s = { 世界: { 天数: 20 }, 聚落: { 名称: '青竹', 总人口: 10, 分工: { 研究员: 10 }, 建筑系统: { 版本: 2, 实例: {
    台: { 蓝图ID: 'forecast', 等级: 1, 状态: '完好', 运行日: 20, 运行状态: '运行', 职业派工: { 研究员: 10 }, 实际职业人手: { 研究员: 10 } },
  } }, 攻城: { 下次兽潮日: 21, 下次丧尸潮日: 25 } } };
  const before = structuredClone(s), page = render(s, false);
  assert.match(page, /星象测候台预警/); assert.match(page, /兽潮：第 21 天（1 天后）/);
  assert.doesNotMatch(page, /第 25 天/); assert.deepEqual(s, before);
});
