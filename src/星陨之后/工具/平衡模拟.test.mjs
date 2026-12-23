import test from 'node:test';
import assert from 'node:assert/strict';
import { 模拟 } from './战斗夹具.mjs';
import { 固定种子, 技能动作, 整理玩家技能, 汇总矩阵, 标准路线, 模拟对局, 路线资料, 普通敌人, 路线身份 } from './平衡模拟.mjs';

const { battle } = 模拟();

test('固定种子只产生 1 到 100 的整数并可复现', () => {
  const 甲 = 固定种子(42), 乙 = 固定种子(42);
  const 序列 = Array.from({ length: 100 }, () => 甲());
  assert.deepEqual(序列, Array.from({ length: 100 }, () => 乙()));
  assert.ok(序列.every(骰 => Number.isInteger(骰) && 骰 >= 1 && 骰 <= 100));
});

test('路线使用标准阶位资源与当前已解锁技能', () => {
  assert.equal(标准路线.length, 13);
  const 人 = 路线资料(battle, 'heal', 4);
  assert.deepEqual([人.能力池.生命, 人.能力池.体力, 人.能力池.灵气值], [148, 148, 68]);
  const 技能 = 技能动作(battle, 人, '甲');
  assert.ok(技能.some(招 => 招.技能编号 === 'heal.bloom'));
  assert.ok(!技能.some(招 => 招.技能编号 === 'heal.guard'));
  assert.ok(技能.every(招 => 招.技能));
});

test('欲系路线以合法身份读取本命与独立拟态，不借用其他角色资格', () => {
  const 人 = 路线资料(battle, 'desire', 4);
  assert.deepEqual(路线身份('desire', '甲'), ['陆知行', ['陆知行']]);
  assert.deepEqual(路线身份('fire', '甲'), ['甲', []]);
  assert.ok(标准路线.every(系 => { const [名, 名单] = 路线身份(系, '甲'); return 技能动作(battle, 路线资料(battle, 系, 4), 名, 名单).length > 0; }));
  assert.equal(技能动作(battle, 人, '甲').length, 0);
  const 技能 = 技能动作(battle, 人, '陆知行', ['陆知行']);
  assert.ok(技能.some(招 => 招.技能编号.startsWith('desire.')));
  assert.ok(技能.some(招 => 招.技能编号 === 'fire.ball'));
  const 局 = 模拟对局(battle, 'desire', 'fire', 4, 20261224);
  assert.ok(局.使用.技能 > 0);
  const 允许编号 = new Set(技能.map(招 => 招.技能编号));
  assert.ok(Object.keys(局.技能次数).every(编号 => 允许编号.has(编号)));
});

test('同一对局同一种子可复现并记录资源、伤害与减益', () => {
  const 甲 = 模拟对局(battle, 'fire', 'heal', 4, 20261224);
  const 乙 = 模拟对局(battle, 'fire', 'heal', 4, 20261224);
  assert.deepEqual(甲, 乙);
  assert.ok(['胜利', '败北'].includes(甲.结果));
  assert.ok(甲.回合 >= 1 && 甲.回合 <= 100);
  assert.equal(Object.values(甲.使用).reduce((总, 次) => 总 + 次, 0), 甲.回合);
  assert.ok(甲.剩余资源.every(项 => Object.values(项).every(Number.isFinite)));
  assert.ok([...甲.伤害, ...甲.治疗, ...甲.减益, ...甲.控制回合, ...Object.values(甲.反应)].every(Number.isFinite));
  assert.ok(Object.values(甲.反应).every(Number.isInteger));
});

test('可只提高对手阶位，固定同一招式仍按各自阶位读取', () => {
  const 同阶 = 模拟对局(battle, 'fire', 'water', 4, 20261224);
  const 越阶 = 模拟对局(battle, 'fire', 'water', 4, 20261224, 100, '应对', 5);
  assert.deepEqual(Array.from(同阶.阶位), [4, 4]);
  assert.deepEqual(Array.from(越阶.阶位), [4, 5]);
  const 敌人 = 模拟对局(battle, 'fire', 普通敌人, 4, 20261224, 100, '应对', 5);
  assert.deepEqual(Array.from(敌人.阶位), [4, 5]);
});

test('真实结算中治愈系会选用强效回春与回生棘，并记录逐技能次数与实际吸血治疗', () => {
  const 局 = 模拟对局(battle, 'heal', 'fire', 4, 20261224);
  assert.ok((局.技能次数['heal.drain'] ?? 0) > 0);
  assert.ok((局.技能次数['heal.bloom'] ?? 0) > 0);
  assert.ok(局.伤害[0] > 0);
  assert.ok(局.治疗[0] > 0);
  assert.equal(Object.values(局.技能次数).reduce((总, 次) => 总 + 次, 0), 局.使用.技能);
});

test('玩家候选技能与正式对手一样先按应变类型和强度排序，且不改变目录', () => {
  const 单位 = battle.读取战斗单位('甲', 路线资料(battle, 'fire', 4));
  const 技能 = [
    { 名称: '弱攻', 类型: '攻击', 指定伤害: 100 },
    { 名称: '强攻', 类型: '攻击', 指定伤害: 200 },
    { 名称: '弱疗', 类型: '恢复', 治疗: 300 },
    { 名称: '强疗', 类型: '恢复', 治疗: 500 },
  ];
  const 原序 = 技能.map(招 => 招.名称);
  const 排序 = 整理玩家技能(单位, 技能);
  assert.deepEqual(排序.map(招 => 招.名称), ['强攻', '弱攻', '强疗', '弱疗']);
  assert.deepEqual(技能.map(招 => 招.名称), 原序, '排序不能改动原目录');
  单位.能力池.生命 = 单位.能力池.生命上限 * .4;
  assert.deepEqual(整理玩家技能(单位, 技能).map(招 => 招.名称), ['强疗', '弱疗', '强攻', '弱攻']);
});

test('模拟器右方按正式对手规则整理候选，不因目录先列弱招而固定偏好弱招', () => {
  const 所见 = [];
  const 录制 = { ...battle, 结算单挑(...参数) { 所见.push(参数[4]); return battle.结算单挑(...参数); } };
  模拟对局(录制, 'fire', 'water', 4, 20261224);
  assert.ok(所见.length > 0);
  assert.ok(所见.every(招式 => 招式[0].技能编号 === 'water.pierce'), '四阶水系 NPC 的优先攻击应为叠浪贯流，而非目录首项凝流箭');
});

test('汇总矩阵用对局数加权计算胜率、回合与己方资源及产出', () => {
  const 矩阵 = [{
    左: 'fire', 右: 'water',
    统计: {
      胜利: { 次数: 2, 回合数: 8, 回合分布: { 3: 1, 5: 1 }, 剩余资源合计: [20, 30], 体力合计: [80, 90], 伤害合计: [40, 50], 治疗合计: [4, 6], 减益合计: [5, 3], 控制回合合计: [4, 2] },
      败北: { 次数: 1, 回合数: 5, 回合分布: { 5: 1 }, 剩余资源合计: [10, 20], 体力合计: [70, 80], 伤害合计: [20, 30], 治疗合计: [2, 4], 减益合计: [1, 2], 控制回合合计: [1, 2] },
    },
  }];
  const 汇总 = 汇总矩阵(矩阵);
  assert.deepEqual(汇总.回合分布, { 3: 1, 5: 2 });
  assert.deepEqual(汇总.路线.fire, {
    对局数: 3, 胜利: 2, 败北: 1, 未结: 0, 回合数: 13, 胜率: 0.6667, 平均回合: 4.33,
    平均剩余灵气: 10, 平均剩余体力: 50, 场均伤害: 20, 场均治疗: 2, 场均减益: 2, 控制占比: 0.3846,
  });
});

test('同阶普通敌人使用正式固定招式，实测对局可复现并统计控制回合', () => {
  const 甲 = 模拟对局(battle, 'fire', 普通敌人, 4, 20261224);
  const 乙 = 模拟对局(battle, 'fire', 普通敌人, 4, 20261224);
  assert.deepEqual(甲, 乙);
  assert.ok(['胜利', '败北'].includes(甲.结果));
  assert.ok(甲.回合 >= 1 && 甲.回合 <= 100);
  assert.ok(甲.控制回合.every((次, 方) => Number.isInteger(次) && 次 >= 0 && 次 <= 甲.回合));
  assert.ok(甲.伤害[0] > 0);
});
