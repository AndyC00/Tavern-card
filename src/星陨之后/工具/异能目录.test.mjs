import assert from 'node:assert/strict';
import test from 'node:test';
import { 读取异能目录, 规范异能, 异能编辑选项, 拥有欲系资格 } from '../共用/异能目录.ts';
import { 计算觉醒技能, 规范觉醒系, 读取本命觉醒系, 读取觉醒技能, 读取觉醒技能目录 } from '../共用/觉醒技能.ts';
import { Schema } from '../schema.ts';

test('十三系稳定ID唯一，名称和大系小系由目录生成，输入与输出均不被副作用修改', () => {
  const 目录 = 读取异能目录();
  assert.equal(目录.length, 13);
  assert.equal(new Set(目录.map(项 => 项.系别ID)).size, 13);
  for (const 定义 of 目录) {
    const 输入 = { 系别ID: 定义.系别ID, 名称: '伪装', 系别: '自填', 小系: '自填', 品级: 'A', 品级进度: 37, 效果: '任意', 熟练度: '圆满' };
    const 原 = structuredClone(输入);
    const 输出 = 规范异能(输入, 定义.系别ID === 'desire');
    assert.deepEqual(输出, { ...定义, 品级: 'A', 品级进度: 37 });
    assert.deepEqual(输入, 原);
    assert.equal(规范觉醒系(定义.系别ID), 定义.名称);
  }
  目录[0].名称 = '污染';
  assert.equal(读取异能目录()[0].名称, '火');
});

test('只认完整标准别名，不从含元素气炎等字的叙事或无效ID推测异能', () => {
  for (const 值 of ['火', '火系', 'fire', '烈焰', ' 火系 ', 'ｆｉｒｅ']) assert.equal(规范觉醒系(值), '火');
  assert.equal(规范异能({ 名称: '肉身强化', 品级: 'S' }).系别ID, 'body');
  assert.equal(规范异能({ 名称: '治愈', 小系: '天使', 品级: 'S' }).系别ID, 'heal');
  for (const 值 of ['充满勇气', '元素系', '木系', '金属', '烈焰之心', '水火双修', '土系，B级', '风·元素系', '', null, {}]) {
    assert.equal(规范觉醒系(值), '', String(值));
  }
  assert.equal(规范异能({ 系别ID: 'unknown', 名称: '火', 小系: '火系' }), undefined);
  assert.equal(规范异能({ 系别ID: 'water', 名称: '火', 小系: '火系' }).名称, '水', '明确ID优先于可改显示文本');
  assert.equal(规范异能({ 系别ID: '', 名称: '火' }).名称, '无', '明确未觉醒不回退文本');
});

test('欲系与神阶必须同时通过名单和系别校验，许可本身不覆盖实际主系', () => {
  assert.equal(规范异能({ 系别ID: 'desire', 品级: '神阶' }), undefined);
  assert.equal(规范异能({ 系别ID: 'fire', 品级: '神阶' }, true), undefined);
  assert.equal(规范异能({ 系别ID: 'desire', 品级: '神阶' }, true).品级, '神阶');
  for (const 品级 of ['未知', 'AAA', 'SSSS', '', 3]) assert.equal(规范异能({ 系别ID: 'fire', 品级 }), undefined);
  for (const 品级进度 of [-1, 101, NaN, '50']) assert.equal(规范异能({ 系别ID: 'fire', 品级进度 }), undefined);
  assert.equal(异能编辑选项(false).includes('desire'), false);
  assert.equal(异能编辑选项(true).includes('desire'), true);
  const 人 = { 实力: { 阶位: 4, 主异能: { 系别ID: 'space', 品级: 'A' } } };
  assert.equal(读取本命觉醒系(人, '陆知行', ['陆知行']), '空间');
  人.实力.主异能 = { 系别ID: 'desire', 品级: '神阶' };
  assert.equal(读取本命觉醒系(人, '陆知行', []), '');
  assert.equal(读取本命觉醒系(人, '陆知行', ['陆知行']), '欲');
  assert.equal(读取本命觉醒系(人, '路人', ['路人']), '', '非法名单本身不能授予欲系');
  assert.equal(读取觉醒技能(人, '陆知行', ['陆知行'], 1).length, 0, '删除后同名新人不继承特权');
  assert.equal(拥有欲系资格('季伯常', ['季伯常']), true);
  assert.equal(拥有欲系资格('季伯常', ['季伯常'], 1), false);
  assert.equal(拥有欲系资格('林星', ['林星']), false);
});

test('普通技能最多十阶成长，欲系才有十一阶差异；跌阶锁定不改写目录或异能', () => {
  for (const 定义 of 读取觉醒技能目录()) {
    const 十 = 计算觉醒技能(定义, 10), 十一 = 计算觉醒技能(定义, 11);
    if (定义.系 === '欲') {
      assert.ok(十一.成长阶 > 十.成长阶);
      assert.equal(十.下一阶.阶位, 11);
    } else {
      assert.deepEqual(十一, 十);
      assert.equal(十.下一阶, undefined);
    }
  }
  const 人 = { 实力: { 阶位: 8, 主异能: { 系别ID: 'fire', 品级: 'A' }, _技能进度: { 'fire.blade': { 经验: 900 } } } };
  const 高 = 读取觉醒技能(人, '普通NPC');
  人.实力.阶位 = 1;
  const 前 = structuredClone(人);
  const 低 = 读取觉醒技能(人, '普通NPC');
  assert.ok(高.find(项 => 项.编号 === 'fire.blade').已解锁);
  assert.equal(低.find(项 => 项.编号 === 'fire.blade').已解锁, false);
  assert.deepEqual(人, 前);
});

test('schema往返保留合法稳定ID与对手精神，非法ID不能借名称获得目录技能', () => {
  const 输入 = { 全局: { 结构版本: 2 }, 人物: { 甲: { 实力: { 阶位: 2, 主异能: { 系别ID: 'water', 名称: '伪装', 品级: 'D' } } } },
    战斗: { 编号: '精神测试', 回合: 1, 主角: '陆知行', 结果: '交战中', 战报: [], 对手: { 人物键: '乙', 名称: '乙', 阶位: 2, 品级: 'D', 能力池: {}, 五维: { 精神: 34 } } } };
  const 一 = Schema.parse(输入), 二 = Schema.parse(JSON.parse(JSON.stringify(一)));
  assert.deepEqual(二, 一);
  assert.equal(二.人物.甲.实力.主异能.系别ID, 'water');
  assert.equal(二.战斗.对手.五维.精神, 34);
  const 非法 = Schema.parse({ 人物: { 甲: { 实力: { 阶位: 2, 主异能: { 系别ID: '假的ID', 名称: '火', 小系: '火系' } } } } });
  assert.equal(读取觉醒技能(非法.人物.甲, '甲').length, 0);
});
