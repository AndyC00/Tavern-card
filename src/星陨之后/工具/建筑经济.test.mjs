import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateEconomy } from '../../../qa/星陨之后/economy.mjs';
import { 初始化建筑系统, 结算建筑日, 提交建筑操作 } from '../共用/建筑引擎.ts';
import { 读取建筑职业账 } from '../共用/建筑派工.ts';
import { 建筑等级配置, 获取建筑蓝图 } from '../共用/建筑目录.ts';

test('120、900、8000、60000人十四日经济：真实付料批量扩仓后粮水可维持，劳力不突破人口', () => {
  for (const population of [120, 900, 8000, 60000]) {
    const result = simulateEconomy(population, 14, true);
    assert.deepEqual(result.短缺, { 食物: 0, 水: 0 }, `${population}人`);
    assert.equal(result.期末民心, 70);
    assert.ok(result.每日.every(day => day.运营人数 <= population));
    if ([900, 8000].includes(population)) assert.ok(result.操作.length > 0);
  }
});

test('共享仓容的无人管理对照保留真实风险，不通过夸大产量隐去水粮缺口', () => {
  const result = simulateEconomy(8000, 14, false);
  assert.ok(result.短缺.食物 > 0);
  assert.ok(result.期末待领.some(item => item.数量 > 0));
  assert.equal(result.操作.length, 0);
});

test('8000人燃料、电力、净水、养殖与制造设施群连续十四日供给，不重复占用运营人口', () => {
  let s = 初始化建筑系统({ 世界: { 天数: 0 }, 聚落: { 名称: '供给链夹具', 总人口: 8000, 民心: 60, 分工: { 食物收集: 1168, 工匠: 1250 } }, 物资: { 库存: {} } });
  const groups = { fuel: 100, power: 100, water: 100, rain: 120, ranch: 100, gather: 334, salvage: 100, workshop: 50, warehouse: 100 };
  for (const [blueprint, count] of Object.entries(groups)) for (let index = 0; index < count; index++) {
    const level = blueprint === 'warehouse' ? 4 : 1, config = 建筑等级配置(blueprint, level), id = `${blueprint}-${index}`;
    s.聚落.建筑系统.实例[id] = { ID: id, 蓝图ID: blueprint, 等级: level, 名称: blueprint, 状态: '完好', 耐久: 100, 投入人手: 0, 职业派工: {} };
  }
  for (const blueprint of Object.keys(groups)) {
    const buildings = Object.values(s.聚落.建筑系统.实例).filter(x => x.蓝图ID === blueprint);
    const 人数 = buildings.reduce((total, x) => total + 建筑等级配置(blueprint, x.等级).所需人手, 0);
    const allowed = 获取建筑蓝图(blueprint).允许职业, 职业 = allowed === '全部' ? '空闲' : allowed[0];
    const assigned = 提交建筑操作(s, { 类型: '批量派工', 蓝图ID: blueprint, 人数, 职业派工: { [职业]: 人数 } });
    assert.equal(assigned.成功, true, `${blueprint}: ${assigned.原因}`); s = assigned.新状态;
  }
  for (let day = 1; day <= 14; day++) {
    const r = 结算建筑日(s, day); s = r.新状态;
    assert.ok(Object.values(s.聚落.建筑系统.实例).every(x => x.运行状态 === '运行'));
    assert.equal(r.收支账.燃料.产出, 400); assert.equal(r.收支账.燃料.运行耗材, 100);
    assert.equal(r.收支账.电力.产出, 600); assert.equal(r.收支账.电力.运行耗材, 100);
    assert.equal(r.收支账.水.产出 - r.收支账.水.运行耗材, 8000);
    assert.equal(r.收支账.机件.产出, 100);
    assert.ok(Object.values(s.聚落.建筑系统.实例).reduce((total, x) => total + x.实际人手, 0) <= 8000);
    const 劳力 = 读取建筑职业账(s);
    assert.equal(劳力.职业.食物收集.运营占用, 1168);
    assert.equal(劳力.职业.工匠.运营占用, 1250);
    assert.ok(Object.values(劳力.职业).every(x => x.运营占用 + x.施工占用 <= x.总量));
    for (const resource of ['水', '食物']) {
      let left = 8000;
      for (const item of Object.values(s.物资.库存)) if (item.资源ID === resource) {
        const amount = Math.min(left, item.数量); left -= amount; item.数量 -= amount;
      }
      assert.equal(left, 0);
    }
  }
});
