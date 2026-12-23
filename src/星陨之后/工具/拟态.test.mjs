import assert from 'node:assert/strict';
import test from 'node:test';
import { 计算觉醒技能, 觉醒技能战斗报价, 读取觉醒技能 } from '../共用/觉醒技能.ts';

const 欲系人物 = (主系, 副系 = {}) => ({
  实力: { 阶位: 1, 主异能: { 系别ID: 主系, 品级: 'D' }, 副异能: 副系,
    _技能进度: { 'fire.spark': { 经验: 600 }, 'space.step': { 经验: 600 }, '拟态:fire.spark': { 经验: 100 } } },
});
const 按来源 = 技能 => Object.fromEntries(['本命', '副异能', '拟态'].map(来源 => [来源, 技能.filter(项 => 项.来源 === 来源).length]));

test('欲系拟态其余普通系并保留原生优先、独立熟练与无连携边界', () => {
  const 季伯常 = 欲系人物('desire');
  const 技能 = 读取觉醒技能(季伯常, '季伯常', ['季伯常']);
  assert.deepEqual(按来源(技能), { 本命: 6, 副异能: 0, 拟态: 69 });
  assert.equal(new Set(技能.map(项 => 项.编号)).size, 75, '主副系与拟态不重复列出同一技能');
  assert.equal(技能.some(项 => 项.来源 === '拟态' && (项.系 === '欲' || 项.编号.startsWith('spaceall.'))), false,
    '不拟态欲系、专属组合或其他未授权的拟态');
  const 火球 = 技能.find(项 => 项.编号 === 'fire.spark');
  assert.equal(火球.来源, '拟态');
  assert.equal(火球.进度键, '拟态:fire.spark');
  assert.equal(火球.经验, 100, '不借用本命火系的熟练');
  assert.equal(火球.效果系数, 1);
  assert.equal(火球.经验系数, 1);
  assert.equal(火球.连携, undefined);
  assert.deepEqual({ 体力: 觉醒技能战斗报价(火球).体力, 灵气: 觉醒技能战斗报价(火球).灵气, 伤害: 觉醒技能战斗报价(火球).指定伤害 },
    { 体力: 5, 灵气: 4, 伤害: .19 });
  assert.deepEqual({ ...觉醒技能战斗报价(火球) }, {
    ...觉醒技能战斗报价({ ...计算觉醒技能({ ...火球 }, 1), 来源: '本命' }), 体力: 5, 灵气: 4, 拟态: true,
  });
  const 七阶 = 计算觉醒技能(火球, 7, true, 0, '拟态');
  const 八阶 = 计算觉醒技能(火球, 8, true, 0, '拟态');
  assert.equal(七阶.消耗系数, 1.25);
  assert.equal(八阶.消耗系数, 1.10);
  assert.equal(觉醒技能战斗报价(七阶).灵气, Math.ceil(七阶.灵气 * 1.25));
  assert.equal(觉醒技能战斗报价(八阶).灵气, Math.ceil(八阶.灵气 * 1.10));
  assert.equal(读取觉醒技能(季伯常, '季伯常', []).length, 0, '名单许可本身不能授予欲系主系');
});

test('拟态不覆盖已有副系，陆知行已有本命仍按本命计熟练与费用', () => {
  const 有副火 = 读取觉醒技能(欲系人物('desire', { 火: { 系别ID: 'fire', 品级: 'D' } }), '季伯常', ['季伯常']);
  assert.deepEqual(按来源(有副火), { 本命: 6, 副异能: 6, 拟态: 63 });
  const 副火 = 有副火.find(项 => 项.编号 === 'fire.spark');
  assert.equal(副火.来源, '副异能');
  assert.equal(副火.进度键, 'fire.spark');
  assert.equal(副火.经验, 600);
  assert.equal(有副火.filter(项 => 项.编号 === 'fire.spark').length, 1);
  assert.equal(new Set(有副火.map(项 => 项.编号)).size, 75);

  const 陆知行 = 读取觉醒技能(欲系人物('space', { 欲: { 系别ID: 'desire', 品级: 'D' } }), '陆知行', ['陆知行']);
  assert.deepEqual(按来源(陆知行), { 本命: 5, 副异能: 6, 拟态: 64 });
  const 空间本命 = 陆知行.find(项 => 项.编号 === 'space.step');
  assert.equal(空间本命.来源, '本命');
  assert.equal(空间本命.进度键, 'space.step');
  assert.equal(空间本命.经验, 600);
  assert.equal(觉醒技能战斗报价(空间本命).拟态, undefined);
  assert.equal(陆知行.filter(项 => 项.编号 === 'space.step').length, 1);
  assert.equal(new Set(陆知行.map(项 => 项.编号)).size, 75);
});
