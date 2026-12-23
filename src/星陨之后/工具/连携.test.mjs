import assert from 'node:assert/strict';
import test from 'node:test';
import { 计算觉醒技能, 读取觉醒技能, 读取觉醒技能目录, 觉醒技能战斗报价 } from '../共用/觉醒技能.ts';

test('十三系固定连携各有已定义的同系前置，副系同时折价威力与待遇，不提供防御连携', () => {
  const 带连携 = 读取觉醒技能目录().map(定义 => 计算觉醒技能(定义, 8)).filter(技能 => 技能.连携);
  assert.equal(带连携.length, 13);
  for (const 系 of new Set(带连携.map(技能 => 技能.系))) {
    const 系目录 = 读取觉醒技能目录().filter(定义 => 定义.系 === 系);
    assert.equal(带连携.filter(技能 => 技能.系 === 系).length, 1);
    const 当前 = 带连携.find(技能 => 技能.系 === 系);
    assert.ok(系目录.some(定义 => 定义.编号 === 当前.连携.前置));
    assert.notEqual(当前.类型, '防御');
    assert.ok(当前.连携.名称 && 当前.连携.说明);
  }
  const 主火副治 = { 实力: { 阶位: 8, 主异能: { 系别ID: 'fire', 品级: 'D' }, 副异能: { 雾: { 系别ID: 'ice' }, 光: { 系别ID: 'heal' } } } };
  const 招表 = 读取觉醒技能(主火副治, '试招者', []);
  const 副冰 = 招表.find(技能 => 技能.编号 === 'ice.lance');
  const 副治 = 招表.find(技能 => 技能.编号 === 'heal.bloom');
  assert.equal(副冰.来源, '副异能');
  assert.equal(副冰.连携.伤害, .06);
  assert.equal(觉醒技能战斗报价(副冰).连携.伤害, .048);
  assert.equal(觉醒技能战斗报价(副冰).连携.名称, '凝霜贯雪');
  assert.equal(觉醒技能战斗报价(副治).连携.治疗, .032);
});
