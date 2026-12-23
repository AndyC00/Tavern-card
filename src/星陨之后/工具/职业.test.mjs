import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { Schema } from '../schema.ts';
import { 职业名称列表, 派工职业列表, 女性限定职业, 读取职业人口, 校验职业分工, 规范职业人口 } from '../共用/职业.ts';
import { 预览职业迁移, 确认职业迁移 } from '../共用/职业迁移.ts';
import { 读取聚落人口 } from '../共用/聚落人数.ts';
import * as 编辑字段 from '../共用/数值编辑字段.ts';
import { 是聚落条目组 } from '../共用/聚落条目.ts';
import { 读开局缺项 } from '../共用/开局补全.ts';

const state = (分工 = {}, 人口 = {}) => ({ 全局: { 结构版本: 2 }, 世界: { 天数: 1 }, 人物: {}, 开局: { 已完成: true }, 聚落: {
  名称: '测试聚落', 总人口: 20, 男性人数: 10, 女性人数: 10, 觉醒者人数: 0, 普通人人数: 20, 分工, ...人口,
} });
const sum = 分工 => 职业名称列表.reduce((n, 名) => n + 分工[名], 0);

test('正式职业顺序与女性限定岗位固定，空闲不属于职业', () => {
  assert.deepEqual(职业名称列表, ['女仆', '妓女', '陪酒女', '战斗人员', '食物收集', '工匠', '研究员', '医护']);
  assert.deepEqual(女性限定职业, 职业名称列表.slice(0, 3));
  assert.deepEqual(派工职业列表, [...职业名称列表, '空闲']);
  assert.deepEqual(Object.keys(编辑字段.分工显示名), 派工职业列表);
});
test('有效池按女性上限后总人口上限约束，读取纯函数', () => {
  const s = state({ 女仆: 10, 妓女: 10, 陪酒女: 10, 战斗人员: 10 });
  const before = structuredClone(s), r = 读取职业人口(s);
  assert.equal(sum(r.分工), 20);
  assert.deepEqual([r.分工.女仆, r.分工.妓女, r.分工.陪酒女], [4, 3, 3]);
  assert.equal(r.分工.战斗人员, 10);
  assert.equal(r.分工.空闲, 0);
  assert.equal(r.错误.length, 1);
  assert.deepEqual(s, before);
});
test('总人口缩减最大余数同余按正式顺序，不按对象插入序', () => {
  const s = state({ 医护: 5, 研究员: 5, 工匠: 5, 食物收集: 5, 战斗人员: 5 }, { 总人口: 3, 男性人数: 3, 女性人数: 0 });
  const r = 读取职业人口(s);
  assert.deepEqual(职业名称列表.map(名 => r.分工[名]), [0, 0, 0, 1, 1, 1, 0, 0]);
  assert.equal(sum(r.分工), 3);
});
test('女性先收缩再全体收缩，合法且不凭空生人', () => {
  const s = state({ 女仆: 10, 妓女: 10, 陪酒女: 10, 战斗人员: 30, 食物收集: 30 }, { 总人口: 10, 男性人数: 6, 女性人数: 4 });
  const r = 读取职业人口(s);
  assert.equal(sum(r.分工), 10);
  assert.ok(女性限定职业.reduce((n, 名) => n + r.分工[名], 0) <= 4);
  assert.equal(r.错误.length, 2);
  assert.equal(规范职业人口(s).事实.length, 2);
  assert.equal(s.聚落.职业人口调整记录.length, 1);
  assert.equal(s.聚落.职业人口调整记录[0].调整前.女仆, 10);
  assert.equal(规范职业人口(s).事实.length, 0);
  assert.equal(s.聚落.职业人口调整记录.length, 1);
});
test('未知男女女性有效为零，规范不清原职业，其他职业仍受总数限制', () => {
  const s = state({ 女仆: 7, 妓女: 8, 陪酒女: 9, 战斗人员: 30 }, { 男性人数: undefined, 女性人数: undefined });
  const r = 读取职业人口(s);
  assert.equal(r.女性已确认, false);
  assert.deepEqual(女性限定职业.map(名 => r.分工[名]), [0, 0, 0]);
  assert.equal(r.分工.战斗人员, 20);
  规范职业人口(s);
  assert.deepEqual(女性限定职业.map(名 => s.聚落.分工[名]), [7, 8, 9]);
  assert.equal(s.聚落.分工.战斗人员, 20);
  assert.equal(s.聚落.职业人口调整记录[0].调整前.战斗人员, 30);
});
test('待补全男女标记即使字段看似合法也不可运行女性岗位', () => {
  const s = state({ 女仆: 2 }); s.开局.待补全 = ['聚落：男女计数需确认'];
  assert.equal(读取职业人口(s).女性已确认, false);
  assert.equal(读取职业人口(s).分工.女仆, 0);
  assert.throws(() => 校验职业分工(s, { 女仆: 2 }), /先确认/);
});
test('职业严格校验共同女性上限、人口、非整数，自动重算空闲', () => {
  const s = state();
  for (const 输入 of [{ 工匠: -1 }, { 工匠: 1.1 }, { 工匠: '1e1' }, { 工匠: null }, { 工匠: 1000000000 }]) {
    assert.throws(() => 校验职业分工(s, 输入), /整数/);
  }
  assert.throws(() => 校验职业分工(s, { 女仆: 6, 妓女: 5 }), /已确认女性/);
  assert.throws(() => 校验职业分工(s, { 战斗人员: 21 }), /超过总人口/);
  const r = 校验职业分工(s, { 女仆: '4', 战斗人员: 8, 空闲: 999 });
  assert.equal(r.已分配, 12); assert.equal(r.空闲, 8); assert.equal(r.分工.空闲, 8);
  assert.throws(() => 编辑字段.计算人员分工(20, { 女仆: 1 }), /先确认/);
  assert.equal(编辑字段.计算人员分工(20, { 女仆: 1 }, 10, true).空闲, 19);
});
test('大数缩减准确，不受浮点余数和对象顺序影响', () => {
  const s = state(Object.fromEntries(职业名称列表.map(名 => [名, 999999999])), { 总人口: 999999999, 男性人数: 0, 女性人数: 999999999 });
  assert.equal(sum(读取职业人口(s).分工), 999999999);
});
test('旧职业只在确认迁移后生效，预览无写入，新旧并存新优先不相加', () => {
  const s = state({ 采集: 4, 狩猎: 2, 巡逻: 1, 守卫: 3, 农夫: 5, 女仆: 0, 工匠: 1 });
  const before = structuredClone(s);
  assert.equal(读取职业人口(s).分工.女仆, 0);
  assert.equal(读取职业人口(s).分工.战斗人员, 0);
  const p = 预览职业迁移(s);
  assert.equal(p.需要迁移, true); assert.equal(p.分工.女仆, 0); assert.equal(p.分工.妓女, 2);
  assert.ok(p.警告.some(x => x.includes('不相加')));
  assert.deepEqual(s, before);
  const r = 确认职业迁移(s);
  assert.equal(r.成功, true); assert.deepEqual(s, before);
  assert.equal(r.新状态.聚落.分工.战斗人员, 3);
  for (const 名 of ['采集', '狩猎', '巡逻', '守卫', '农夫']) assert.equal(Object.hasOwn(r.新状态.聚落.分工, 名), false);
  assert.equal(r.新状态.聚落.职业迁移备份.分工.采集, 4);
  assert.equal(r.新状态.聚落.职业迁移版本, 1);
  const again = 确认职业迁移(r.新状态);
  assert.deepEqual(again.新状态, r.新状态); assert.equal(again.预览.需要迁移, false);
});
test('迁移同时覆盖旧设施工程投入岗位、建筑职业派工和实际明细', () => {
  const s = state({ 守卫: 6 });
  s.聚落.设施 = { 旧站: { 投入岗位: '采集', 职业派工: { 狩猎: 2 } } };
  s.聚落.建造队列 = { 旧工: { 投入岗位: '守卫' } };
  s.聚落.建筑系统 = { 版本: 1, 实例: { a: { 投入人手: 2, 职业派工: { 守卫: 2, 战斗人员: 1 }, 实际职业人手: { 农夫: 1 } } }, 工程: { b: { 投入人数: 2, 投入岗位: '巡逻', 职业派工: { 守卫: 2 } } } };
  const p = 预览职业迁移(s), r = 确认职业迁移(s).新状态;
  assert.deepEqual(p.建议职业派工.实例.a, { 战斗人员: 1 });
  assert.equal(r.聚落.设施.旧站.投入岗位, '女仆');
  assert.deepEqual(r.聚落.设施.旧站.职业派工, { 妓女: 2 });
  assert.equal(r.聚落.建造队列.旧工.投入岗位, '战斗人员');
  assert.equal(r.聚落.建筑系统.工程.b.投入岗位, '陪酒女');
  assert.deepEqual(r.聚落.建筑系统.实例.a.实际职业人手, { 食物收集: 1 });
  assert.equal(r.聚落.建筑系统.版本, 1);
});
test('未知女性迁移保留数值与备份，但有效职业池0', () => {
  const s = state({ 采集: 4 }, { 男性人数: undefined, 女性人数: undefined });
  const r = 确认职业迁移(s);
  assert.equal(r.新状态.聚落.分工.女仆, 4);
  assert.equal(读取职业人口(r.新状态).分工.女仆, 0);
  assert.ok(r.预览.警告.some(x => x.includes('未确认')));
});
test('Schema保留旧原始值，不默认新键或旧记录职业派工；接受v1/v2和暂停实例', () => {
  for (const 版本 of [1, 2]) {
    const s = Schema.parse({ 聚落: { 分工: { 采集: '原始四人', 狩猎: 2 }, 建筑系统: { 版本, 实例: { a: { 状态: '暂停' } }, 工程: { b: {} }, 职业迁移备份: { 原始: true } } } });
    assert.equal(s.聚落.分工.采集, '原始四人'); assert.equal(s.聚落.分工.狩猎, 2);
    assert.equal(s.聚落.分工.女仆, undefined); assert.equal(s.聚落.分工.妓女, undefined);
    assert.equal(s.聚落.建筑系统.实例.a.职业派工, undefined);
    assert.equal(s.聚落.建筑系统.工程.b.职业派工, undefined);
    assert.equal(s.聚落.建筑系统.实例.a.状态, '暂停');
    assert.deepEqual(s.聚落.建筑系统.职业迁移备份, { 原始: true });
    assert.equal(s.聚落.女性人数, undefined);
  }
});
test('Schema解析后旧键不会被新键零值掩盖，确认仍能迁移', () => {
  const s = Schema.parse(state({ 采集: 4, 守卫: 2 }));
  const p = 预览职业迁移(s);
  assert.equal(p.分工.女仆, 4); assert.equal(p.分工.战斗人员, 2);
  assert.equal(读取职业人口(s).分工.女仆, 0);
});

function 编辑环境(initial) {
  let current = structuredClone(initial);
  const 票据 = { 聊天: '职业测试', 末楼: 0, 楼层: 0, 页: 0, 消息: '固定消息' };
  const 旧局停写提示 = '请使用旧版继续，或新建聊天；新版不会写入此旧版聊天。';
  const bindings = { ...编辑字段, 派工职业列表, 读取职业人口, 校验职业分工, 预览职业迁移, 读取聚落人口, 是聚落条目组, 读开局缺项, 旧局停写提示,
    新版聊天可写: () => current.全局?.结构版本 === 2 && current.开局?.已完成 === true,
    校验新版聊天: () => { if (!bindings.新版聊天可写()) throw Error(旧局停写提示); },
    plain: x => !!x && typeof x === 'object' && !Array.isArray(x),
    window: { parent: { document: { body: { dataset: {} } } } }, Mvu: { isDuringExtraAnalysis: () => false },
    读状态楼层: () => ({ 选项: { message_id: 0 } }), 读状态编辑票据: () => ({ ...票据 }),
    读快照变量: () => ({ stat_data: structuredClone(current) }), 写快照变量: 变量 => { current = 变量.stat_data; },
    eventEmit: () => Promise.resolve(), 背包负重: () => 0, 维护离队超重警告: () => {}, 聚落类型: () => '庇护所',
  };
  const source = stripTypeScriptTypes(readFileSync(new URL('../脚本/结算/手动编辑.ts', import.meta.url), 'utf8').replace(/^import .*;.*$/gm, ''));
  const api = new Function(...Object.keys(bindings), `${source}\nreturn { 打开手动编辑, 保存手动编辑 };`)(...Object.values(bindings));
  const 打开 = 组 => api.打开手动编辑({ 组, 键: [] }, 0);
  const 输入 = 表单 => Object.fromEntries(表单.字段.map(f => [f.键, f.当前]));
  return { 打开, 输入, 保存: (表单, 值) => api.保存手动编辑(表单.会话, { ...输入(表单), ...值 }), 读: () => current, 改: fn => fn(current) };
}
test('手动分工保存拒绝破坏既有建筑职业派工，暂停条目照常占用', () => {
  const s = state({ 工匠: 8 }); s.聚落.建筑系统 = { 版本: 2, 实例: { a: { 状态: '暂停', 职业派工: { 工匠: 6 } } }, 工程: { b: { 职业派工: { 工匠: 1 } } } };
  const e = 编辑环境(s), f = e.打开('分工');
  assert.equal(f.分工女性已确认, true); assert.equal(f.分工女性人数, 10);
  assert.throws(() => e.保存(f, { 工匠: '6' }), /先在工程册释放/);
  assert.equal(e.读().聚落.分工.工匠, 8);
  e.保存(f, { 工匠: '7' }); assert.equal(e.读().聚落.分工.工匠, 7);
});
test('手动分工拒绝挤占建筑空闲池', () => {
  const s = state({ 工匠: 8 }); s.聚落.建筑系统 = { 版本: 2, 实例: { a: { 职业派工: { 空闲: 10 } } }, 工程: {} };
  const e = 编辑环境(s), f = e.打开('分工');
  assert.throws(() => e.保存(f, { 工匠: '12' }), /空闲已有建筑/);
  assert.equal(e.读().聚落.分工.工匠, 8);
});
test('分工编辑票据纳入人口、女性确认与建筑派工指纹', () => {
  for (const 改 of [s => { s.聚落.女性人数 = 9; s.聚落.男性人数 = 11; }, s => { s.开局.待补全 = ['聚落：男女计数需确认']; }, s => { s.聚落.建筑系统 = { 实例: { a: { 职业派工: { 工匠: 1 } } } }; }]) {
    const e = 编辑环境(state({ 工匠: 8 })), f = e.打开('分工'); e.改(改);
    assert.throws(() => e.保存(f, { 工匠: '7' }), /字段已变化/);
  }
});
test('仅修改性别计数也触发女性岗位上限校验，总人口不改不旁路', () => {
  const e = 编辑环境(state({ 女仆: 7 })), f = e.打开('人口');
  assert.throws(() => e.保存(f, { 女性人数: '6', 男性人数: '14' }), /已确认女性/);
  assert.equal(e.读().聚落.女性人数, 10);
});
test('旧职业待迁移不能通过编辑直接覆盖，旧设施编辑入口依旧关闭', () => {
  const e = 编辑环境(state({ 采集: 4 }));
  assert.throws(() => e.打开('分工'), /先到工程册/);
  for (const 组 of ['设施', '特殊建筑', '建造', '工事', '研究']) assert.equal(编辑字段.数值编辑规格(组, ['旧楼']), null);
});
