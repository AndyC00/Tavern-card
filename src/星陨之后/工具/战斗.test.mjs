import assert from 'node:assert/strict';
import test from 'node:test';
import { Script, runInNewContext } from 'node:vm';
import { packedBottomPrelude, readPackedBottom } from './读取打包界面.mjs';
import { card, Schema, 模拟, 结算脚本 } from './战斗夹具.mjs';
import { 读取觉醒技能, 觉醒技能战斗报价, 觉醒技能引爆伤害 } from '../共用/觉醒技能.ts';

test('固定骰序验证普通攻击、反击、防御与资源限制', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const { 攻击, 防御 } = battle.基础战斗动作;
  const 主角 = 人();
  const 对手 = 敌();
  const 结果 = battle.结算单挑(主角, 对手, 攻击, () => 70);
  assert.equal(结果.结果, '交战中');
  assert.equal(主角.能力池.体力, 94);
  assert.equal(主角.能力池.生命, 76);
  assert.equal(对手.能力池.生命, 76);
  主角.能力池.体力 = 0;
  assert.throws(() => battle.结算单挑(主角, 对手, 攻击, () => 70), /无法执行/);
  const 防 = battle.结算单挑(主角, 对手, 防御, () => 70);
  assert.equal(主角.能力池.体力, 4);
  assert.equal(防.战报[1].伤害, 12);
  const 护 = battle.结算单挑(主角, 对手, { ...防御, 技能: true, 灵气: 4, 指定防护: .75, 指定命中: 0 }, () => 70);
  assert.equal(护.战报[1].伤害, 6);
  assert.equal(主角.能力池.灵气值, 16);
  对手.能力池.体力 = 0;
  assert.equal(battle.结算单挑(主角, 对手, 防御, () => 70).战报[1].判定, '防御');
  assert.equal(对手.能力池.体力, 4);
});

test('固定训练格挡只强化防御，每档加2%并在战报留数', () => {
  const { battle, 末层 } = 模拟();
  const { 攻击, 防御 } = battle.基础战斗动作;
  const 人 = () => 末层().人物.陆知行;
  Object.assign(人().实力, { 阶位: 1, 主异能: { 名称: '烈焰', 系别ID: 'fire', 小系: '火系', 品级: 'D' }, _技能进度: { 'training.guard': { 经验: 600 } } });
  const 主角 = battle.读取战斗单位('陆知行', 人()), 对手 = battle.读取战斗单位('对练者', 末层().人物.对练者);
  assert.equal(主角.格挡, .04);
  const 守 = battle.结算单挑(主角, 对手, 防御, () => 70);
  assert.equal(守.战报[1].伤害, 11);
  assert.equal(守.战报[1].格挡, 4);
  const 攻 = battle.结算单挑(battle.读取战斗单位('陆知行', 人()), battle.读取战斗单位('对练者', 末层().人物.对练者), 攻击, () => 70);
  assert.equal(攻.战报[1].格挡, undefined, '攻击不享受防御训练被动');
  assert.equal(攻.战报[1].伤害, 24);
});

test('战斗单位精神与其他五维共用有效值来源，未派生时回退实力五维', () => {
  const { battle, 末层 } = 模拟();
  const 人 = 末层().人物.陆知行;
  人.实力.五维 = { 力量: 13, 体质: 16, 敏捷: 19, 精神: 22 };
  人.派生 = { 有效五维: { 力量: 25, 体质: 28, 敏捷: 31, 精神: 34 } };
  assert.deepEqual({ ...battle.读取战斗单位('陆知行', 人).五维 }, 人.派生.有效五维);
  delete 人.派生;
  assert.deepEqual({ ...battle.读取战斗单位('陆知行', 人).五维 }, 人.实力.五维);
});

test('明确标记的精神攻击只取双方精神，双方实际伤害随精神修正变化', () => {
  const { battle, 末层 } = 模拟();
  const 招 = { 名称: '试式', 类型: '攻击', 技能: true, 体力: 3, 灵气: 6,
    判定属性: '精神', 指定伤害: .2, 指定命中: 0 };
  const 结算 = (主五维 = {}, 敌五维 = {}, 动作 = 招) => {
    const 主角 = battle.读取战斗单位('陆知行', 末层().人物.陆知行);
    const 对手 = battle.读取战斗单位('对练者', 末层().人物.对练者);
    主角.五维 = { 力量: 10, 体质: 10, 敏捷: 10, 精神: 34, ...主五维 };
    对手.五维 = { 力量: 10, 体质: 10, 敏捷: 10, 精神: 10, ...敌五维 };
    return battle.结算单挑(主角, 对手, 动作, () => 55, [招]);
  };
  const 原 = 结算();
  assert.deepEqual(Array.from(原.战报, 步 => [步.修正, 步.伤害]), [[8, 24], [-8, 12]]);
  assert.deepEqual(结算({ 力量: 1000, 体质: 1 }, { 力量: 1, 体质: 1000 }), 原);
  const 逆 = 结算({ 精神: 10 }, { 精神: 34 });
  assert.deepEqual(Array.from(逆.战报, 步 => [步.修正, 步.伤害]), [[-8, 12], [8, 24]]);
  const { 判定属性, ...未标记 } = 招;
  const 同名 = 结算({ 力量: 34 }, {}, { ...未标记, 名称: '精神冲击' });
  assert.equal(同名.战报[0].修正, 8);
  assert.equal(结算({}, {}, { ...未标记, 名称: '精神冲击' }).战报[0].修正, 0);
});

test('技能伤害取打出者当前阶位的标准生命，提高目标生命上限不增加伤害', () => {
  const { battle, 末层 } = 模拟();
  const 招 = { 名称: '试式', 类型: '攻击', 技能: true, 体力: 1, 灵气: 0, 指定伤害: .2, 指定命中: 0 };
  const 打 = (阶位, 目标生命上限) => {
    const 资料 = structuredClone(末层().人物.陆知行);
    资料.实力.阶位 = 阶位;
    const 己 = battle.读取战斗单位('陆知行', 资料);
    const 敌 = battle.读取战斗单位('对练者', structuredClone(末层().人物.对练者));
    敌.能力池.生命 = 敌.能力池.生命上限 = 目标生命上限;
    return battle.结算单挑(己, 敌, 招, () => 70).战报.find(步 => 步.行动者 === '主角').伤害;
  };
  const 低阶 = 打(1, 100);
  const 四阶 = 打(4, 100);
  assert.ok(四阶 > 低阶, '相同招式在更高阶打出的基础伤害更高');
  assert.equal(打(4, 500), 四阶, '目标生命上限改变不改技能伤害');
});

test('四阶火球按标准生命与3090基点直接命中46并扣除整数费用', () => {
  const { battle, 末层 } = 模拟();
  const 出招 = () => {
    const 资料 = structuredClone(末层().人物.陆知行);
    资料.实力.阶位 = 4;
    资料.实力.主异能 = { 系别ID: 'fire', 品级: 'D' };
    const 招 = 觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'fire.ball'));
    const 主角 = battle.读取战斗单位('陆知行', 资料);
    const 对手资料 = structuredClone(末层().人物.对练者);
    对手资料.实力.阶位 = 4;
    const 对手 = battle.读取战斗单位('对练者', 对手资料);
    主角.五维 = 对手.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
    主角.装备 = 对手.装备 = {};
    对手.能力池.生命上限 = 对手.能力池.生命 = 500;
    const 前 = { 体力: 主角.能力池.体力, 灵气: 主角.能力池.灵气值 };
    const 结果 = battle.结算单挑(主角, 对手, 招, () => 70);
    return { 步: 结果.战报[0], 消耗: { 体力: 前.体力 - 主角.能力池.体力, 灵气: 前.灵气 - 主角.能力池.灵气值 }, 招 };
  };
  const { 步, 消耗, 招 } = 出招();
  assert.equal(招.伤害基点, 3090);
  assert.equal(步.判定, '成功');
  assert.equal(步.伤害, 46);
  assert.deepEqual(消耗, { 体力: 6, 灵气: 11 });
});

test('八阶燎原天火命中造成整数基点伤害、灼烧并支付标准池费用与自损', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 8, 主异能: { 系别ID: 'fire', 品级: 'D' }, 副异能: {} });
  const 技能 = 读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'fire.wildfire');
  const 招 = 觉醒技能战斗报价(技能);
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌方资料 = structuredClone(末层().人物.对练者);
  敌方资料.实力.阶位 = 8;
  const 敌 = battle.读取战斗单位('对练者', 敌方资料);
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.体力 = 主角.能力池.体力上限 = 218;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 102;
  敌.能力池.生命上限 = 敌.能力池.生命 = 500;
  const 前 = { 体力: 主角.能力池.体力, 灵气: 主角.能力池.灵气值 };
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 步 = 结果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(步.伤害, 84);
  assert.equal(步.自损, 9);
  assert.equal(步.灼烧, undefined, '敌方本回合承受的灼烧伤害要到其行动时结算');
  assert.deepEqual({ ...结果.状态.对手.灼烧 }, { 层: 2, 余: 1 });
  assert.deepEqual({ 体力: 前.体力 - 主角.能力池.体力, 灵气: 前.灵气 - 主角.能力池.灵气值 }, { 体力: 14, 灵气: 27 });
});

test('四阶爆炎命中灼烧后追加伤害并只消耗一层，未命中不消耗', () => {
  const { battle, 末层 } = 模拟();
  const 人 = structuredClone(末层().人物.陆知行);
  Object.assign(人.实力, { 阶位: 4, 主异能: { 系别ID: 'fire', 品级: 'D' }, 副异能: {} });
  const 招表 = 读取觉醒技能(人, '陆知行');
  const 招 = 觉醒技能战斗报价(招表.find(项 => 项.编号 === 'fire.burst'));
  assert.ok(招, '四阶应解锁爆炎');
  const 打 = (状态, 骰 = () => 60) => {
    const 主角 = battle.读取战斗单位('陆知行', structuredClone(人));
    const 对手资料 = structuredClone(末层().人物.对练者);
    对手资料.实力.阶位 = 4;
    const 敌 = battle.读取战斗单位('对练者', 对手资料);
    主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
    主角.装备 = 敌.装备 = {};
    主角.能力池.灵气值 = 主角.能力池.灵气上限 = 100;
    敌.能力池.生命上限 = 敌.能力池.生命 = 500;
    return battle.结算单挑(主角, 敌, 招, 骰, [], 状态);
  };
  const 直击 = 打({ 主角: {}, 对手: {} });
  assert.equal(招.伤害基点, 3800);
  assert.equal(招.灵气, 21);
  assert.equal(直击.战报.find(步 => 步.行动者 === '主角').伤害, 56);
  const 多层 = 打({ 主角: {}, 对手: { 灼烧: { 层: 2, 余: 2 } } });
  const 命中 = 多层.战报.find(步 => 步.行动者 === '主角');
  assert.equal(命中.伤害, 74);
  assert.equal(命中.引爆, '灼烧');
  assert.equal(多层.状态.对手.灼烧.层, 1);
  const 未中 = 打({ 主角: {}, 对手: { 灼烧: { 层: 2, 余: 2 } } }, () => 1);
  assert.notEqual(未中.战报.find(步 => 步.行动者 === '主角').判定, '成功');
  assert.equal(未中.状态.对手.灼烧.层, 2);
});

test('四阶叠浪贯流按显式基点造成伤害并支付标准池体力与灵气', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 4, 主异能: { 系别ID: 'water', 品级: 'D' }, 副异能: {} });
  const 招 = 觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'water.pierce'));
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌方资料 = structuredClone(末层().人物.对练者);
  敌方资料.实力.阶位 = 4;
  const 敌 = battle.读取战斗单位('对练者', 敌方资料);
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.体力 = 主角.能力池.体力上限 = 148;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 68;
  敌.能力池.生命上限 = 敌.能力池.生命 = 500;
  const 前 = { 体力: 主角.能力池.体力, 灵气: 主角.能力池.灵气值 };
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 步 = 结果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(步.伤害, 44);
  assert.equal(步.反应, undefined);
  assert.deepEqual({ ...结果.状态.对手.潮湿 }, { 层: 1, 余: 1 });
  assert.deepEqual({ 体力: 前.体力 - 主角.能力池.体力, 灵气: 前.灵气 - 主角.能力池.灵气值 }, { 体力: 8, 灵气: 9 });
});

test('冰棱贯穿与霜狱按整数伤害基点结算并支付标准池体力灵气', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 4, 主异能: { 系别ID: 'ice', 品级: 'D' }, 副异能: {} });
  const 招 = 觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'ice.lance'));
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌方资料 = structuredClone(末层().人物.对练者);
  敌方资料.实力.阶位 = 4;
  const 敌 = battle.读取战斗单位('对练者', 敌方资料);
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.体力 = 主角.能力池.体力上限 = 148;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 68;
  敌.能力池.生命上限 = 敌.能力池.生命 = 500;
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 步 = 结果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(步.伤害, 46);
  assert.deepEqual([步.体力, 步.灵气], [-8, -11]);
  assert.deepEqual({ ...结果.状态.对手.寒冷 }, { 层: 1, 余: 1 });

  Object.assign(资料.实力, { 阶位: 10 });
  const 霜狱 = 觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'ice.storm'));
  const 十阶主角 = battle.读取战斗单位('陆知行', 资料);
  const 十阶敌资料 = structuredClone(末层().人物.对练者);
  十阶敌资料.实力.阶位 = 10;
  const 十阶敌 = battle.读取战斗单位('对练者', 十阶敌资料);
  十阶主角.五维 = 十阶敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  十阶主角.装备 = 十阶敌.装备 = {};
  十阶主角.能力池.体力 = 十阶主角.能力池.体力上限 = 264;
  十阶主角.能力池.灵气值 = 十阶主角.能力池.灵气上限 = 125;
  十阶敌.能力池.生命上限 = 十阶敌.能力池.生命 = 500;
  const 高释 = battle.结算单挑(十阶主角, 十阶敌, 霜狱, () => 70);
  const 高步 = 高释.战报.find(项 => 项.行动者 === '主角');
  assert.equal(高步.伤害, 95);
  assert.deepEqual([高步.体力, 高步.灵气], [-15, -22]);
  assert.equal(高释.状态.对手.寒冷.层, 2);
});

test('雷矛与落雷按整数伤害基点结算并支付标准池体力灵气', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 4, 主异能: { 系别ID: 'thunder', 品级: 'D' }, 副异能: {} });
  const 招 = 觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'thunder.lance'));
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌方资料 = structuredClone(末层().人物.对练者);
  敌方资料.实力.阶位 = 4;
  const 敌 = battle.读取战斗单位('对练者', 敌方资料);
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.体力 = 主角.能力池.体力上限 = 148;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 68;
  敌.能力池.生命上限 = 敌.能力池.生命 = 500;
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 步 = 结果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(步.伤害, 51);
  assert.deepEqual([步.体力, 步.灵气], [-8, -11]);
  assert.deepEqual({ ...结果.状态.对手.破绽 }, { 层: 1, 余: 1 });

  Object.assign(资料.实力, { 阶位: 8 });
  const 落雷 = 觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'thunder.judge'));
  const 八阶主角 = battle.读取战斗单位('陆知行', 资料);
  const 八阶敌资料 = structuredClone(末层().人物.对练者);
  八阶敌资料.实力.阶位 = 8;
  const 八阶敌 = battle.读取战斗单位('对练者', 八阶敌资料);
  八阶主角.五维 = 八阶敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  八阶主角.装备 = 八阶敌.装备 = {};
  八阶主角.能力池.体力 = 八阶主角.能力池.体力上限 = 218;
  八阶主角.能力池.灵气值 = 八阶主角.能力池.灵气上限 = 102;
  八阶敌.能力池.生命上限 = 八阶敌.能力池.生命 = 500;
  const 高释 = battle.结算单挑(八阶主角, 八阶敌, 落雷, () => 70);
  const 高步 = 高释.战报.find(项 => 项.行动者 === '主角');
  assert.equal(高步.伤害, 100);
  assert.deepEqual([高步.体力, 高步.灵气], [-14, -19]);
  assert.equal(高释.状态.对手.破绽.层, 2);
});

test('风系按整数基点结算迟滞并实际返还标准池资源，风障进化提高返灵', () => {
  const { battle, 末层 } = 模拟();
  const 标准 = { 4: [148, 68], 5: [163, 75], 8: [218, 102], 10: [264, 125] };
  const 造 = 阶位 => {
    const 资料 = structuredClone(末层().人物.陆知行);
    Object.assign(资料.实力, { 阶位, 主异能: { 系别ID: 'wind', 品级: 'D' }, 副异能: {} });
    const 主角 = battle.读取战斗单位('陆知行', 资料);
    const 敌方资料 = structuredClone(末层().人物.对练者);
    敌方资料.实力.阶位 = 阶位;
    const 敌 = battle.读取战斗单位('对练者', 敌方资料);
    主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
    主角.装备 = 敌.装备 = {};
    const [体力, 灵气] = 标准[阶位];
    主角.能力池.生命上限 = 主角.能力池.生命 = 体力;
    主角.能力池.体力 = 主角.能力池.体力上限 = 体力;
    主角.能力池.灵气值 = 主角.能力池.灵气上限 = 灵气;
    敌.能力池.生命上限 = 敌.能力池.生命 = 500;
    return { 资料, 主角, 敌, 招: 编号 => 觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 编号)) };
  };

  const 风刃 = 造(4);
  const 刃果 = battle.结算单挑(风刃.主角, 风刃.敌, 风刃.招('wind.blade'), () => 70);
  const 刃步 = 刃果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(刃步.伤害, 40);
  assert.deepEqual([刃步.体力, 刃步.灵气], [-5, -5]);
  assert.deepEqual({ ...刃果.状态.对手.迟滞 }, { 层: 1, 余: 1 });

  const 回旋 = 造(4);
  const 旋果 = battle.结算单挑(回旋.主角, 回旋.敌, 回旋.招('wind.gale'), () => 70);
  const 旋步 = 旋果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(旋步.伤害, 44);
  assert.deepEqual([旋步.体力, 旋步.灵气], [-7, -8]);

  const 罡风 = 造(10);
  const 坠果 = battle.结算单挑(罡风.主角, 罡风.敌, 罡风.招('wind.fall'), () => 70);
  const 坠步 = 坠果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(坠步.伤害, 95);
  assert.deepEqual([坠步.体力, 坠步.灵气], [-14, -22]);
  assert.deepEqual({ ...坠果.状态.对手.迟滞 }, { 层: 2, 余: 1 });

  const 轻身 = 造(5);
  const 守果 = battle.结算单挑(轻身.主角, 轻身.敌, 轻身.招('wind.guard'), () => 70);
  const 守步 = 守果.战报.find(项 => 项.行动者 === '主角');
  assert.deepEqual([守步.体力, 守步.灵气, 守步.返还体力], [-1, -6, 1]);

  const 风障 = 造(8);
  const 障果 = battle.结算单挑(风障.主角, 风障.敌, 风障.招('wind.whirl'), () => 70);
  const 障步 = 障果.战报.find(项 => 项.行动者 === '主角');
  assert.deepEqual([障步.体力, 障步.灵气, 障步.返还灵气], [-6, -10, 5]);

  const 风眼 = 造(10);
  风眼.主角.能力池.生命 = 100;
  const 眼果 = battle.结算单挑(风眼.主角, 风眼.敌, 风眼.招('wind.eye'), () => 70);
  const 眼步 = 眼果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(眼步.治疗, 48);
  assert.deepEqual({ 层: 眼果.状态.主角.再生.层, 余: 眼果.状态.主角.再生.余 }, { 层: 1, 余: 2 });

});

test('风刃接回旋刃保留回风连刃的连携增伤和额外迟滞', () => {
  const { battle, 末层 } = 模拟();
  const 造 = () => {
    const 资料 = structuredClone(末层().人物.陆知行);
    Object.assign(资料.实力, { 阶位: 4, 主异能: { 系别ID: 'wind', 品级: 'D' }, 副异能: {} });
    const 主角 = battle.读取战斗单位('陆知行', 资料);
    const 敌方资料 = structuredClone(末层().人物.对练者);
    敌方资料.实力.阶位 = 4;
    const 敌 = battle.读取战斗单位('对练者', 敌方资料);
    主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
    主角.装备 = 敌.装备 = {};
    主角.能力池.生命上限 = 主角.能力池.生命 = 148;
    主角.能力池.体力 = 主角.能力池.体力上限 = 148;
    主角.能力池.灵气值 = 主角.能力池.灵气上限 = 68;
    敌.能力池.生命上限 = 敌.能力池.生命 = 500;
    const 招 = 编号 => ({
      ...觉醒技能战斗报价(读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 编号)),
      技能: true, 技能编号: 编号, 名称: 编号 === 'wind.blade' ? '风刃' : '回旋刃',
    });
    return { 主角, 敌, 招 };
  };
  const 起势套 = 造();
  const 起势 = battle.结算单挑(起势套.主角, 起势套.敌, 起势套.招('wind.blade'), () => 70);
  assert.equal(起势.状态.上招.主角, 'wind.blade');

  const 普通套 = 造(), 连携套 = 造();
  const 普通 = battle.结算单挑(普通套.主角, 普通套.敌, 普通套.招('wind.gale'), () => 70, [], { ...起势.状态, 上招: {} });
  const 连携 = battle.结算单挑(连携套.主角, 连携套.敌, 连携套.招('wind.gale'), () => 70, [], structuredClone(起势.状态));
  assert.equal(普通.战报[0].伤害, 44);
  assert.equal(连携.战报[0].伤害, 53);
  assert.equal(连携.状态.对手.迟滞.层, 2);
  assert.equal(连携.状态.对手.迟滞.余, 1);
});

test('副系爆炎保留折后舍入，引爆总基点不越过上限', () => {
  const 人 = { 实力: { 阶位: 11, 主异能: { 系别ID: 'water', 品级: 'D' }, 副异能: { 火: { 系别ID: 'fire', 品级: 'D' } } } };
  const 技能 = 读取觉醒技能(人, '陆知行').find(项 => 项.编号 === 'fire.burst');
  const 招 = 觉醒技能战斗报价(技能);
  assert.equal(技能.成长阶, 6, '普通系技能成长在十阶封顶');
  assert.equal(招.伤害基点, 3184);
  assert.equal(招.引爆.伤害基点, 960);
  assert.equal(招.伤害基点 + 招.引爆.伤害基点, 4144);
  assert.equal(觉醒技能引爆伤害({ ...技能, 效果系数: 1, 伤害基点: 4100 }), 1100, '4100+1200 应截到 5200');
});

test('爆炎预览与NPC评分只在目标已有灼烧时计入引爆增益', async () => {
  const { battle, 聊天, 票据, 末层 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 阶位: 4, 主异能: { 名称: '烈焰', 系别: '火', 系别ID: 'fire', 品级: 'D' }, 副异能: {} });
  delete s.人物.陆知行.实力.技能;
  const 查 = () => battle.查看战斗(s, 聊天.length - 1).动作.find(项 => 项.键 === '觉醒技能:fire.burst');
  assert.equal(查().引爆就绪, false);
  assert.equal(查().预览.伤害比例, .38);
  s.战斗.状态.对手.灼烧 = { 层: 1, 余: 2 };
  assert.equal(查().引爆就绪, true);
  assert.equal(查().预览.伤害比例, .5);

  const 敌 = battle.读取战斗单位('对练者', s.人物.对练者);
  const 主 = battle.读取战斗单位('陆知行', s.人物.陆知行);
  Object.assign(敌.能力池, { 生命: 100, 生命上限: 100, 体力: 20, 体力上限: 20, 灵气值: 100, 灵气上限: 100 });
  const 普通火 = { 名称: '试火', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .3 };
  const 爆 = { ...普通火, 名称: '试爆', 引爆: { 异常: '灼烧', 伤害基点: 1200 } };
  const 无灼烧 = { 主角: {}, 对手: {} };
  assert.equal(battle.选择对手应对(敌, 主, [普通火, 爆], 无灼烧).名称, '试火');
  assert.equal(battle.选择对手应对(敌, 主, [普通火, 爆], { 主角: { 灼烧: { 层: 1, 余: 2 } }, 对手: {} }).名称, '试爆');
});

test('精神变化不改普通攻击力量对体质与逃脱敏捷规则', () => {
  const { battle, 末层 } = 模拟();
  const 结算 = (动作, 主五维 = {}, 敌五维 = {}) => {
    const 主角 = battle.读取战斗单位('陆知行', 末层().人物.陆知行);
    const 对手 = battle.读取战斗单位('对练者', 末层().人物.对练者);
    主角.五维 = { 力量: 34, 体质: 10, 敏捷: 34, 精神: 10, ...主五维 };
    对手.五维 = { 力量: 10, 体质: 10, 敏捷: 10, 精神: 10, ...敌五维 };
    return battle.结算单挑(主角, 对手, 动作, () => 55);
  };
  const { 攻击, 撤退 } = battle.基础战斗动作;
  const 普攻 = 结算(攻击);
  assert.equal(普攻.战报[0].修正, 8);
  assert.equal(普攻.战报[0].伤害, 24);
  assert.deepEqual(结算(攻击, { 精神: 1000 }, { 精神: 1 }), 普攻);
  assert.equal(结算(攻击, { 力量: 10 }).战报[0].修正, 0);
  assert.equal(结算(攻击, {}, { 体质: 34 }).战报[0].修正, 0);
  const 逃脱 = 结算(撤退);
  assert.equal(逃脱.结果, '撤退');
  assert.equal(逃脱.战报[0].修正, 8);
  assert.deepEqual(结算({ ...撤退, 判定属性: '精神' }, { 力量: 1, 体质: 1, 精神: 1 },
    { 力量: 1000, 体质: 1000, 精神: 1000 }), 逃脱);
  assert.equal(结算(撤退, { 敏捷: 10 }).战报[0].修正, 0);
  assert.equal(结算(撤退, {}, { 敏捷: 34 }).战报[0].修正, 0);
});

test('精神标记的防御与恢复仍不掷命中骰', () => {
  const { battle, 末层 } = 模拟();
  for (const 类型 of ['防御', '恢复']) {
    const 主角 = battle.读取战斗单位('陆知行', 末层().人物.陆知行);
    const 对手 = battle.读取战斗单位('对练者', 末层().人物.对练者);
    主角.能力池.生命 = 50;
    const 动作 = { 名称: '精神试式', 类型, 技能: true, 体力: 0, 灵气: 1, 判定属性: '精神', 治疗: .1, 指定防护: 0, 指定命中: 0 };
    const 结果 = battle.结算单挑(主角, 对手, 动作, () => { throw Error('不应掷骰'); }, [battle.基础战斗动作.防御]);
    assert.deepEqual(Array.from(结果.战报, 步 => [Array.from(步.骰点), 步.修正]), [[[], 0], [[], 0]]);
    assert.equal(结果.战报[0].判定, 类型);
    assert.equal(主角.能力池.生命, 60);
    assert.equal(主角.能力池.灵气值, 19);
  }
});

test('精神目录动作经真实服务按双方有效精神结算，重复预览不掷骰或改变存档', async () => {
  const { battle, 末层, 票据, 聊天, 模拟状态 } = 模拟();
  const s = 末层();
  s.全局.结构版本 = 2;
  for (const 名 of ['陆知行', '对练者']) {
    s.人物[名].实力.主异能 = { 小系: '精神', 品级: 'D' };
    delete s.人物[名].实力.技能;
  }
  Object.assign(s.人物.陆知行.派生.有效五维, { 力量: 1, 体质: 1000, 精神: 34 });
  Object.assign(s.人物.对练者.派生.有效五维, { 力量: 1000, 体质: 1000, 精神: 10 });
  s.人物.陆知行.装备.饰品1 = '戒';
  s.物资.库存.戒 = 物品('念珠', '饰品', '陆知行', { 耐久: 10 });
  await battle.开始战斗(票据(), '人物:对练者');
  const 前 = structuredClone(末层());
  const 查看 = () => battle.查看战斗(末层(), 聊天.length - 1);
  const 心刺 = 查看().动作.find(项 => 项.名称 === '心刺');
  assert.ok(心刺);
  assert.equal(心刺.判定属性, '精神');
  assert.equal(查看().动作.find(项 => 项.名称 === '心刺').预览.命中修正, 心刺.指定命中);
  assert.equal(心刺.预览.正常命中, 心刺.指定命中 + 8 + 查看().主角.装备.饰品1.加成, '预览计入五维与当前可用饰品');
  const 命中率 = (修正, 双骰) => {
    let 权重 = 0;
    for (let 骰 = 1; 骰 <= 100; 骰++) {
      const 判定 = battle.战斗判定(骰, 修正);
      if (判定 !== '大失败' && 判定 !== '失败') 权重 += 双骰 ? 2 * 骰 - 1 : 1;
    }
    return Math.round(权重 / (双骰 ? 100 : 1));
  };
  assert.equal(心刺.预览.命中率, 命中率(心刺.预览.正常命中, false));
  assert.equal(模拟状态.随机次数, 0);
  assert.deepEqual(末层(), 前);
  await battle.执行战斗回合(票据(), 心刺.键);
  const 步 = 末层().战斗.战报;
  assert.equal(步[0].行动, '心刺');
  assert.equal(步[0].修正, 心刺.指定命中 + 8 + 步[0].装备[0].加成);
  assert.equal(步[1].行动, '心刺');
  assert.equal(步[1].修正, 心刺.指定命中 - 8);
  assert.equal(模拟状态.随机次数, 2);
  assert.equal(末层().物资.库存.戒.耐久, 9);
});

test('手动补录必须有现场正文，继续同一遭遇沿用损耗和附带效果', async () => {
  const env = 模拟(), { battle } = env;
  const 资料 = { 名称: '水边丧尸', 类型: '丧尸', 阶位: 2, 品级: 'D', 当前生命: 65, 招式: '咬击' };
  await assert.rejects(battle.补录实际遭遇(env.票据(), 资料), /正文里没有/);
  env.最后().message = '一只受伤的水边丧尸扑了出来。';
  const 键 = await battle.补录实际遭遇(env.票据(), 资料);
  const 编号 = 键.slice('遭遇:'.length);
  assert.equal(env.末层().战斗, undefined);
  assert.equal(env.末层().记录.遭遇[编号].对手.能力池.生命, 65);
  await battle.开始战斗(env.票据(), 键);
  await battle.执行战斗回合(env.票据(), '攻击');
  const 命中 = env.末层(), 残血 = 命中.战斗.对手.能力池.生命;
  assert.equal(命中.战斗.战报[1].行动, '咬击');
  assert.equal(命中.战斗.战报[1].感染, 21);
  assert.equal(命中.人物.陆知行.生存.感染度, 21);
  assert.ok(Object.values(命中.人物.陆知行.伤势).some(伤 => 伤.等级 === '中伤'));
  await battle.强制终止战斗(env.票据());
  await battle.开始战斗(env.票据(), 键);
  assert.equal(env.末层().战斗.对手.能力池.生命, 残血);
  await battle.执行战斗回合(env.票据(), '攻击');
  assert.equal(env.末层().记录.遭遇[编号].状态, '遭遇');
  assert.ok(env.末层().战斗.对手.能力池.生命 < 残血);
  for (let 回合 = 0; 回合 < 4 && env.末层().记录.遭遇[编号].状态 === '遭遇'; 回合++) {
    await battle.执行战斗回合(env.票据(), '攻击');
  }
  assert.equal(env.末层().记录.遭遇[编号].状态, '倒地');
  assert.equal(env.末层().记录.搜刮点, undefined);
  assert.equal(env.末层().人物.陆知行.生存.感染度, 21);
});

test('季伯常优势、极值、撤退和双方倒地', () => {
  const { battle, 末层 } = 模拟('季伯常');
  const 玩家 = () => battle.读取战斗单位('季伯常', 末层().人物.季伯常);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const { 攻击, 撤退 } = battle.基础战斗动作;
  assert.equal(battle.战斗判定(2, 60), '大失败');
  assert.equal(battle.战斗判定(99, -60), '大成功');
  const 骰 = [10, 73];
  const 退 = battle.结算单挑(玩家(), 敌(), 撤退, () => 骰.shift());
  assert.equal(退.结果, '撤退');
  assert.equal(退.战报.length, 1);
  assert.deepEqual(Array.from(退.战报[0].骰点), [10, 73]);
  const 对手 = 敌();
  对手.能力池.生命 = 10;
  assert.equal(battle.结算单挑(玩家(), 对手, 攻击, () => 70).结果, '胜利');
  const 主角 = 玩家();
  主角.能力池.生命 = 6;
  assert.equal(battle.结算单挑(主角, 敌(), 撤退, () => 40).结果, '败北');
  assert.equal(主角.能力池.生命, 0);
});

test('对外战斗服务没有登记入口，新结构主角与对手各自使用本命系固定技能', async () => {
  const { battle, 聊天, 末层, 票据, 最后, 模拟状态 } = 模拟();
  battle.挂战斗服务();
  assert.equal('登记' in 模拟状态.选自.get('星陨之后_战斗'), false);
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 主异能: { 名称: '烈焰', 系别: '元素系', 品级: 'D' } });
  delete s.人物.陆知行.实力.技能;
  s.人物.对练者.实力.主异能 = { 小系: '火' };
  delete s.人物.对练者.实力.技能;
  await battle.开始战斗(票据(), '人物:对练者');
  const 界面 = battle.查看战斗(末层(), 聊天.length - 1);
  const 技能 = 界面.动作.find(项 => 项.键 === '觉醒技能:fire.ball');
  assert.ok(技能);
  assert.equal(技能.名称, '火球');
  assert.equal(技能.体力, 5);
  assert.equal(技能.灵气, 9);
assert.equal(界面.动作.some(项 => 项.键 === '觉醒技能:fire.burst'), false);
  assert.equal(界面.登记, undefined);
  await battle.执行战斗回合(票据(), '觉醒技能:fire.ball');
  const 后 = 末层();
  assert.equal(后.人物.陆知行.能力池.体力, 95);
  assert.equal(后.人物.陆知行.能力池.灵气值, 11);
  assert.ok(后.人物.对练者.能力池.生命 < 100);
  assert.equal(后.人物.陆知行.实力.技能, undefined);
  assert.equal(后.战斗.回合, 1);
  assert.match(最后().message, /火球/);
  assert.ok(后.战斗.战报.some(步 => 步.行动者 === '对手' && 步.行动 === '火球'));
  assert.equal(后.战斗.战报.some(步 => 步.行动 === '火矢'), false);
  assert.equal(模拟状态.请求.length, 0);
});

test('副异能战斗动作使用折后报价并写入独立来源的低速熟练', async () => {
  const { battle, 聊天, 末层, 票据 } = 模拟();
  battle.挂战斗服务();
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 主异能: { 系别ID: 'fire', 品级: 'D' }, 副异能: { 寒冰: { 系别ID: 'ice', 品级: 'D' } } });
  delete s.人物.陆知行.实力.技能;
  await battle.开始战斗(票据(), '人物:对练者');
  const 界面 = battle.查看战斗(末层(), 聊天.length - 1);
  const 冰招 = 界面.动作.find(项 => 项.键 === '觉醒技能:ice.shard');
  assert.ok(冰招);
  assert.equal(冰招.名称, '冰棱');
  assert.equal(冰招.体力, 6);
  assert.equal(冰招.灵气, 6);
  assert.equal(冰招.指定伤害, 0.2104);
  assert.equal(冰招.指定命中, 7);
  assert.equal(冰招.技能经验系数, 0.8);
  assert.equal(界面.动作.find(项 => 项.键 === '觉醒技能:fire.ball').指定伤害, 0.303);
  await battle.执行战斗回合(票据(), '觉醒技能:ice.shard');
  const 后 = 末层();
  assert.equal(后.人物.陆知行.能力池.体力, 94);
  assert.equal(后.人物.陆知行.能力池.灵气值, 14);
  assert.equal(后.人物.陆知行.实力._技能进度['ice.shard']?.经验, 8);
  assert.equal(后.人物.陆知行.实力._技能进度['fire.ball'], undefined);
  assert.ok(后.战斗.战报.some(步 => 步.行动者 === '主角' && 步.行动 === '冰棱' && 步.技能效果 === true));
});

test('欲系拟态按固定A级单骰结算，保留季伯常原生双骰并把熟练写入独立键', async () => {
  const { battle, 聊天, 末层, 票据 } = 模拟('季伯常');
  battle.挂战斗服务();
  const s = 末层();
  s.全局.结构版本 = 2;
  s.全局.欲系觉醒者 = ['季伯常'];
  Object.assign(s.人物.季伯常.实力, { 阶位: 1, 主异能: { 系别ID: 'desire', 品级: 'D' }, 副异能: {},
    _技能进度: { 'fire.ball': { 经验: 600 }, '拟态:fire.ball': { 经验: 100 } } });
  Object.assign(s.人物.对练者.实力, { 阶位: 1, 主异能: { 系别ID: 'earth', 品级: 'D' } });
  delete s.人物.季伯常.实力.技能;
  delete s.人物.对练者.实力.技能;
  await battle.开始战斗(票据(), '人物:对练者');
  const 界面 = battle.查看战斗(末层(), 聊天.length - 1);
  const 拟态 = 界面.动作.find(项 => 项.键 === '觉醒技能:fire.ball');
  assert.ok(拟态);
  assert.equal(拟态.拟态, true);
  assert.equal(拟态.进度键, '拟态:fire.ball');
  assert.equal(拟态.体力, 7);
  assert.equal(拟态.灵气, 10);
  assert.equal(拟态.指定伤害, .3);
  assert.equal(拟态.技能经验系数, 1);
  assert.equal(拟态.连携, undefined);
  const 原生欲招 = 界面.动作.find(项 => 项.键 === '觉醒技能:desire.pull');
  assert.ok(原生欲招);
  assert.equal(原生欲招.拟态, undefined);
  const 命中率 = (修正, 双骰) => {
    let 权重 = 0;
    for (let 骰 = 1; 骰 <= 100; 骰++) {
      const 判定 = battle.战斗判定(骰, 修正);
      if (判定 !== '大失败' && 判定 !== '失败') 权重 += 双骰 ? 2 * 骰 - 1 : 1;
    }
    return Math.round(权重 / (双骰 ? 100 : 1));
  };
  assert.equal(拟态.预览.命中率, 命中率(拟态.预览.正常命中, false));
  assert.equal(原生欲招.预览.命中率, 命中率(原生欲招.预览.正常命中, true));

  const 新单位 = () => ({ 主角: battle.读取战斗单位('季伯常', 末层().人物.季伯常),
    对手: battle.读取战斗单位('对练者', 末层().人物.对练者) });
  const 拟战 = 新单位();
  const 拟步 = battle.结算单挑(拟战.主角, 拟战.对手, 拟态, () => 70).战报.find(步 => 步.行动者 === '主角');
  assert.equal(拟步.骰点.length, 1);
  const { 拟态: _拟态, ...无拟态 } = 拟态;
  const 普战 = 新单位();
  const 普步 = battle.结算单挑(普战.主角, 普战.对手, 无拟态, () => 70).战报.find(步 => 步.行动者 === '主角');
  assert.equal(普步.骰点.length, 2);
  assert.equal(拟步.修正 - 普步.修正, 9, '拟态固定按 A 级计算品级修正，不随人物原品级变化');
  const 欲战 = 新单位();
  const 欲步 = battle.结算单挑(欲战.主角, 欲战.对手, 原生欲招, () => 70).战报.find(步 => 步.行动者 === '主角');
  assert.equal(欲步.骰点.length, 2, '欲系原生招式仍保留季伯常双骰');
  assert.equal(拟态.预览.正常命中, 拟步.修正);
  assert.equal(原生欲招.预览.正常命中, 欲步.修正);

  await battle.执行战斗回合(票据(), '觉醒技能:fire.ball');
  const 后 = 末层();
  assert.equal(后.人物.季伯常.实力._技能进度['拟态:fire.ball'].经验, 110);
  assert.equal(后.人物.季伯常.实力._技能进度['fire.ball'].经验, 600, '拟态熟练不写入同编号的本命进度');
  assert.ok(后.战斗.战报.some(步 => 步.行动者 === '主角' && 步.行动 === '火球' && 步.技能效果 === true));
});

test('NPC按自身目录和当前生命选择，危重优先恢复、平时优先强招', async () => {
  const { battle, 末层, 票据 } = 模拟();
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.对练者.实力, { 阶位: 10, 主异能: { 小系: '火' } });
  delete s.人物.对练者.实力.技能;
  const 人 = s.人物.对练者;
  const 敌 = battle.读取战斗单位('对练者', 人);
  const 平时 = battle.对手固定招式(s, 敌, 人).map(招 => 招.名称);
  assert.equal(平时[0], '燎原天火', '无灼烧时燎原的直接伤害基点已高于爆炎');
  assert.ok(平时.includes('薪尽火传'));
  assert.ok(平时.indexOf('爆炎') < 平时.indexOf('流焰护体'));
  敌.能力池.生命 = 39;
  assert.equal(battle.对手固定招式(s, 敌, 人)[0].名称, '薪尽火传');
  敌.能力池.灵气值 = 0;
  敌.能力池.体力 = 0;
  assert.equal(battle.对手固定招式(s, 敌, 人)[0].名称, '薪尽火传');
  battle.挂战斗服务();
  人.能力池.生命 = 39;
  Object.assign(s.人物.陆知行.实力, { 主异能: { 名称: '烈焰', 系别: '元素系', 品级: 'D' } });
  delete s.人物.陆知行.实力.技能;
  await battle.开始战斗(票据(), '人物:对练者');
  await battle.执行战斗回合(票据(), '觉醒技能:fire.ball');
  assert.ok(末层().战斗.战报.some(步 => 步.行动者 === '对手' && 步.行动 === '薪尽火传'));
});

test('十阶NPC面对灼烧目标时在燎原与就绪爆炎之间选择引爆', () => {
  const { battle, 末层 } = 模拟();
  const s = 末层();
  Object.assign(s.人物.对练者.实力, { 阶位: 10, 主异能: { 小系: '火' } });
  delete s.人物.对练者.实力.技能;
  const 人 = s.人物.对练者;
  const 敌 = battle.读取战斗单位('对练者', 人);
  Object.assign(敌.能力池, { 生命: 1000, 生命上限: 1000, 体力: 1000, 体力上限: 1000, 灵气值: 1000, 灵气上限: 1000 });
  const 主 = battle.读取战斗单位('陆知行', s.人物.陆知行);
  Object.assign(主.能力池, { 生命: 1000, 生命上限: 1000 });
  const 招 = battle.对手固定招式(s, 敌, 人);
  const 燎原 = 招.find(项 => 项.名称 === '燎原天火');
  const 爆炎 = 招.find(项 => 项.名称 === '爆炎');
  assert.equal(爆炎.引爆?.异常, '灼烧');
  assert.equal(battle.选择对手应对(敌, 主, [燎原, 爆炎], { 主角: {}, 对手: {} }).名称, '燎原天火');
  assert.equal(battle.选择对手应对(敌, 主, [燎原, 爆炎], { 主角: { 灼烧: { 层: 1, 余: 2 } }, 对手: {} }).名称, '爆炎');
});

test('NPC应对按危重恢复、防护、斩杀、连携、印记与基础动作依次判断', () => {
  const { battle, 末层 } = 模拟();
  const s = 末层();
  const 主 = battle.读取战斗单位('陆知行', s.人物.陆知行);
  const 敌 = battle.读取战斗单位('对练者', s.人物.对练者);
  Object.assign(敌.能力池, { 生命: 100, 生命上限: 100, 体力: 20, 体力上限: 20, 灵气值: 20, 灵气上限: 20 });
  Object.assign(主.能力池, { 生命: 123, 生命上限: 123 });
  const 攻 = { ...battle.基础战斗动作.攻击, 名称: '试攻' };
  const 守 = { ...battle.基础战斗动作.防御, 名称: '试守' };
  const 疗 = { 名称: '试疗', 类型: '恢复', 技能: true, 体力: 1, 灵气: 1, 治疗: .2 };
  const 斩 = { 名称: '试斩', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: 2 };
  const 印 = { 名称: '试印', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .1, 附加: '灼烧', 附加层: 1 };
  const 联 = { 名称: '试爆', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .1,
    连携: { 前置: '试印', 名称: '试连', 说明: '', 伤害: .2, 治疗: 0, 额外层: 0 } };
  const 状态 = { 主角: {}, 对手: {} };
  const 选 = (候选, 原状态 = 状态) => battle.选择对手应对(敌, 主, 候选, 原状态).名称;
  assert.equal(选([攻, 守, 疗, 斩, 印]), '试斩');
  assert.equal(选([攻, 守, 疗, 印, 联], { 主角: {}, 对手: {}, 上招: { 对手: '试印' } }), '试爆');
  assert.equal(选([攻, 守, 印]), '试印');
  assert.equal(选([攻, 守]), '试攻');
  assert.equal(选([攻, 守, 斩], { 主角: {}, 对手: {}, 上招: { 对手: '试印' } }), '试斩');
  const 雷斩 = { 名称: '试导电', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .9, 系: '雷' };
  const 火斩 = { 名称: '试蒸发', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .89, 系: '火' };
  const 近杀 = { ...斩, 名称: '试近杀', 指定伤害: .99 };
  assert.equal(选([近杀, 雷斩]), '试近杀');
  assert.equal(选([近杀, 雷斩], { 主角: { 潮湿: { 层: 1, 余: 2 } }, 对手: {} }), '试导电');
  assert.equal(选([近杀, 火斩]), '试近杀');
  assert.equal(选([近杀, 火斩], { 主角: { 潮湿: { 层: 1, 余: 2 } }, 对手: {} }), '试蒸发');
  const 裂界 = { ...火斩, 名称: '试裂界', 指定伤害: .91 };
  const 带标记 = { 主角: { 空间标记: { 层: 2, 余: 2 } }, 对手: {} };
  assert.equal(选([近杀, 裂界]), '试近杀');
  assert.equal(选([近杀, 裂界], 带标记), '试裂界');
  const 碎冰 = { ...近杀, 名称: '试碎冰', 系: '强化', 技能编号: 'body.wall' };
  const 非重击 = { ...碎冰, 名称: '试崩拳', 技能编号: 'body.fist' };
  const 寒冷 = { 主角: { 寒冷: { 层: 2, 余: 2 } }, 对手: {} };
  assert.equal(选([近杀, 碎冰], 寒冷), '试碎冰');
  assert.equal(选([近杀, 非重击], 寒冷), '试近杀');
  敌.能力池.生命 = 39;
  assert.equal(选([斩, 守, 疗]), '试疗');
  assert.equal(选([斩, 攻, 守]), '试守');
  assert.equal(选([攻, 守], { 主角: {}, 对手: {}, 连续防御: { 主角: 0, 对手: 2 } }), '试攻');
  assert.equal(选([疗, 攻], { 主角: {}, 对手: {}, 对手恢复: 3 }), '试攻');
  敌.能力池.体力 = 0;
  敌.能力池.灵气值 = 0;
  assert.equal(选([攻, 守]), '试守');
});

test('NPC斩杀判断与真实伤害共用出招者标准生命，不随目标生命上限误判', () => {
  const { battle, 末层 } = 模拟();
  const s = 末层();
  const 主 = battle.读取战斗单位('陆知行', s.人物.陆知行);
  const 敌 = battle.读取战斗单位('对练者', s.人物.对练者);
  Object.assign(敌, { 阶位: 4 });
  Object.assign(敌.能力池, { 生命: 100, 生命上限: 100, 体力: 20, 体力上限: 20, 灵气值: 20, 灵气上限: 20 });
  const 重击 = { 名称: '重击', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .6 };
  const 印记 = { 名称: '印记', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .1, 附加: '灼烧', 附加层: 1 };
  const 状态 = { 主角: {}, 对手: {} };
  Object.assign(主.能力池, { 生命: 500, 生命上限: 1000 });
  assert.equal(battle.开局阶位数值(敌.阶位).池.生命, 148);
  assert.equal(battle.选择对手应对(敌, 主, [重击, 印记], 状态).名称, '印记');
  Object.assign(主.能力池, { 生命: 100, 生命上限: 200 });
  assert.equal(battle.选择对手应对(敌, 主, [重击, 印记], 状态).名称, '印记');
});

test('NPC护盾评估与实际结盾共用出招者标准生命和既有护盾', () => {
  const { battle, 末层 } = 模拟();
  const s = 末层();
  const 主 = battle.读取战斗单位('陆知行', s.人物.陆知行);
  const 敌 = battle.读取战斗单位('对练者', s.人物.对练者);
  Object.assign(敌, { 阶位: 4 });
  Object.assign(敌.能力池, { 生命: 800, 生命上限: 1000, 体力: 20, 体力上限: 20, 灵气值: 20, 灵气上限: 20 });
  const 攻 = { ...battle.基础战斗动作.攻击, 名称: '试攻' };
  const 盾 = { 名称: '试盾', 类型: '防御', 技能: true, 体力: 1, 灵气: 1, 指定防护: .2, 护盾: .1 };
  assert.equal(battle.开局阶位数值(敌.阶位).池.生命, 148);
  const 已有 = { 主角: {}, 对手: {}, 护盾: { 主角: 0, 对手: 60 } };
  assert.equal(battle.选择对手应对(敌, 主, [攻, 盾], 已有).名称, '试攻', '满标准护盾时新增较低护盾无效');
  const 无盾 = { 主角: {}, 对手: {}, 护盾: { 主角: 0, 对手: 0 } };
  assert.equal(battle.选择对手应对(敌, 主, [攻, 盾], 无盾).名称, '试盾', '能够新生成标准护盾时优先结盾');
});

test('未知战斗动作类型被拒绝而不会回退成攻击', () => {
  const { battle, 末层 } = 模拟();
  const s = 末层();
  const 主 = battle.读取战斗单位('陆知行', s.人物.陆知行);
  const 敌 = battle.读取战斗单位('对练者', s.人物.对练者);
  const 异常动作 = { ...battle.基础战斗动作.攻击, 名称: '异常动作', 类型: '未知' };
  assert.throws(() => battle.结算单挑(主, 敌, 异常动作, () => 50), /未知的战斗动作类型/);
  assert.throws(() => battle.选择对手应对(敌, 主, [异常动作], { 主角: {}, 对手: {} }), /未知的战斗动作类型/);
});

test('技能动作缺少可信报价时不能回退到旧阶位动态公式', () => {
  const { battle, 末层 } = 模拟();
  const s = 末层();
  const 主 = battle.读取战斗单位('陆知行', s.人物.陆知行);
  const 敌 = battle.读取战斗单位('对练者', s.人物.对练者);
  const 旧攻击 = { ...battle.基础战斗动作.攻击, 名称: '旧式火矢', 技能: true, 阶位: 4, 熟练: 2, 伤害: .40, 命中: 8 };
  const 旧防御 = { ...battle.基础战斗动作.防御, 名称: '旧式护盾', 技能: true, 阶位: 4, 熟练: 2, 防护: .40 };
  for (const 动作 of [旧攻击, 旧防御]) {
    assert.throws(() => battle.结算单挑(主, 敌, 动作, () => 70), /技能动作缺少可信的战斗报价/);
    assert.throws(() => battle.选择对手应对(敌, 主, [动作], { 主角: {}, 对手: {} }), /技能动作缺少可信的战斗报价/);
  }
  assert.throws(() => battle.战斗基础命中修正(主, 敌, 旧攻击, {}), /技能动作缺少可信的战斗报价/);
});

test('火焰掌控只减轻火系本命的寒冷命中惩罚，副系不共享天赋', () => {
  const { battle } = 模拟();
  const 标准 = battle.开局阶位数值(4);
  const 资料 = (主, 副) => ({ 能力池: { ...标准.池, 生命: 标准.池.生命上限, 体力: 标准.池.体力上限, 灵气值: 标准.池.灵气上限 },
    实力: { 阶位: 4, 主异能: { 系别ID: 主, 品级: 'C' }, ...(副 ? { 副异能: { 寒冰: { 系别ID: 副, 品级: 'C' } } } : {}), 五维: 标准.五维 } });
  const 火修 = battle.读取战斗单位('火修', 资料('fire'));
  const 冰修 = battle.读取战斗单位('冰修', 资料('ice', 'fire'));
  const 对手 = battle.读取战斗单位('对手', 资料('water'));
  const 攻 = { ...battle.基础战斗动作.攻击, 指定伤害: .2 };
  const 两寒 = { 寒冷: { 层: 2, 余: 2 } };
  const 净修正 = 单位 => battle.战斗基础命中修正(单位, 对手, 攻, {});
  assert.equal(火修.天赋.join(','), 'fire.control');
  assert.equal(冰修.天赋.join(','), 'ice.preserve', '火副系不能借用本命的火焰掌控');
  assert.equal(battle.战斗基础命中修正(火修, 对手, 攻, 两寒) - 净修正(火修), -6,
    '火焰掌控把两层寒冷的命中惩罚由12降到6');
  assert.equal(battle.战斗基础命中修正(冰修, 对手, 攻, 两寒) - 净修正(冰修), -12);
});

test('无人物键的敌人不借人类觉醒目录，也不采信自定招式', async () => {
  const { battle, 末层, 票据, 最后 } = 模拟();
  battle.挂战斗服务();
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 主异能: { 名称: '烈焰', 系别: '元素系', 品级: 'D' }, 技能: { 自定杀招: { 类型: '攻击' } } });
  await battle.开始战斗(票据(), '自定义', '焰尾异兽');
  await battle.执行战斗回合(票据(), '觉醒技能:fire.ball');
  const 后 = 末层();
  const 对手行动 = 后.战斗.战报.find(步 => 步.行动者 === '对手');
  assert.equal(对手行动.行动, '乱击');
  assert.equal(后.战斗.战报.some(步 => 步.行动者 === '对手' && 步.行动 === '火球'), false);
  assert.equal(后.战斗.战报.some(步 => 步.行动 === '自定杀招'), false);
  assert.match(最后().message, /乱击/);
});

test('四套敌种固定技能各自声明攻防且不使用灵气或人类技能编号', () => {
  const { battle } = 模拟();
  const 编号 = new Set();
  for (const 物种 of ['人类', '丧尸', '异兽', '其他']) {
    const 技能组 = battle.读取对手固定技能组(物种);
    assert.ok(技能组.some(招式 => 招式.类型 === '攻击'));
    assert.ok(技能组.some(招式 => 招式.类型 === '防御'));
    for (const 招式 of 技能组) {
      assert.equal(编号.has(招式.编号), false);
      编号.add(招式.编号);
      assert.ok(招式.体力 > 0);
      assert.ok(招式.指定伤害 !== undefined || 招式.指定防护 !== undefined);
      assert.equal(招式.灵气, undefined);
    }
  }
  assert.equal(battle.读取对手固定技能组('未声明敌种').every(招式 => 招式.编号.startsWith('foe.other.')), true);
});

test('预设异兽使用本种招式，遭遇类型优先于临时名称', async () => {
  const { battle, 票据, 末层 } = 模拟();
  battle.挂战斗服务();
  assert.equal(battle.对手物种类型({ 人物键: '', 名称: '焰尾异兽' }), '其他');
  assert.equal(battle.对手物种类型({ 人物键: '', 名称: '异兽' }), '异兽');
  assert.equal(battle.对手物种类型({ 人物键: '', 名称: '焰尾异兽' }, { 类型: '异兽' }), '异兽');
  assert.equal(battle.对手物种类型({ 人物键: '对练者', 名称: '焰尾异兽' }), '人类');
  const 感染 = battle.对手物种招式('丧尸', '咬击');
  assert.equal(感染[0].附带, '咬击');
  assert.equal(感染[0].灵气, 0);
  assert.equal(感染[0].技能, false);
  await battle.开始战斗(票据(), '预设:异兽');
  await battle.执行战斗回合(票据(), '攻击');
  const 对手行动 = 末层().战斗.战报.find(步 => 步.行动者 === '对手');
  assert.equal(对手行动.行动, '猛扑');
});

test('结构版本2不采信模型新增的技能、自定义能力或灵气改写', () => {
  const { battle, 末层 } = 模拟();
  const 前 = structuredClone(末层());
  前.全局.结构版本 = 2;
  const 新 = structuredClone(前);
  新.人物.陆知行.能力池.灵气值 = 999; 新.人物.陆知行.能力池.灵气上限 = 999;
  新.人物.陆知行.实力.技能 = { 伪技能: { 类型: '攻击' } };
  新.人物.陆知行.实力._技能进度 = { 伪进度: 99 };
  新.人物.陆知行.自定义能力 = '伪定义';
  新.人物.陆知行.实力.主异能.效果 = '伪效果';
  battle.恢复受保护(新, 前);
  assert.equal(新.人物.陆知行.能力池.灵气值, 20);
  assert.equal(新.人物.陆知行.能力池.灵气上限, 20);
  assert.equal(新.人物.陆知行.实力.技能, undefined);
  assert.equal(新.人物.陆知行.实力._技能进度, undefined, '未留旧值时不新增空进度，也不采信模型新增进度');
  assert.equal(新.人物.陆知行.自定义能力, 前.人物.陆知行.自定义能力);
  assert.notEqual(新.人物.陆知行.实力.主异能.效果, '伪效果');
});

test('固定技能随阶位提高消耗、威力与附加层数，未解锁招式不会进入招表', async () => {
  const { battle, 聊天, 票据, 末层 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 阶位: 2, 主异能: { 名称: '烈焰', 系别: '火', 品级: 'D' } });
  delete s.人物.陆知行.实力.技能;
  const 招 = 阶 => {
    s.人物.陆知行.实力.阶位 = 阶;
    return battle.查看战斗(s, 聊天.length - 1).动作.find(项 => 项.键 === '觉醒技能:fire.ball');
  };
  const 二阶 = 招(2), 九阶 = 招(9);
  assert.equal(二阶.附加, '灼烧');
  assert.equal(二阶.附加层, 1);
  assert.ok(九阶.附加层 > 二阶.附加层);
  assert.ok(九阶.体力 > 二阶.体力 && 九阶.灵气 > 二阶.灵气);
  assert.ok(九阶.指定伤害 > 二阶.指定伤害);
  assert.equal(招(4).预览.伤害比例 > 二阶.预览.伤害比例, true);
  s.人物.陆知行.实力.阶位 = 8;
  const 燎原 = battle.查看战斗(s, 聊天.length - 1).动作.find(项 => 项.键 === '觉醒技能:fire.wildfire');
  assert.equal(燎原.附加层, 2);
  s.人物.陆知行.实力.阶位 = 6;
  assert.equal(battle.查看战斗(s, 聊天.length - 1).动作.some(项 => 项.键 === '觉醒技能:fire.wildfire'), false);
  assert.equal(battle.查看战斗({ ...s, 人物: { ...s.人物, 陆知行: { ...s.人物.陆知行, 实力: { ...s.人物.陆知行.实力, 阶位: 1 } } } }, 聊天.length - 1)
    .动作.some(项 => 项.键 === '觉醒技能:fire.flameguard'), false);
});

test('风系攻击命中已有灼烧时只触发固定元素反应并延长灼烧', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 招 = 系 => ({ 名称: '试式', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .2, 系 });
  const 状态 = 余 => ({ 主角: {}, 对手: { 灼烧: { 层: 1, 余 } } });
  const 普通 = battle.结算单挑(人(), 敌(), 招('火'), () => 70, [], 状态(1));
  const 风助火 = battle.结算单挑(人(), 敌(), 招('风'), () => 70, [], 状态(1));
  assert.equal(普通.战报[0].反应, undefined);
  assert.equal(风助火.战报[0].反应, '风助火势');
  assert.equal(风助火.战报[0].伤害, Math.round(普通.战报[0].伤害 * 1.08));
  assert.equal(风助火.战报[0].异常.some(话 => 话.includes('本次伤害提高 8%') && 话.includes('灼烧延长至 2 回合')), true);
  assert.equal(风助火.状态.对手.灼烧.余, 1, '对手行动后消耗一回合，延长的灼烧仍剩一回合');
  assert.equal(普通.状态.对手.灼烧, undefined);

  const 无火 = battle.结算单挑(人(), 敌(), 招('风'), () => 70, [], { 主角: {}, 对手: {} });
  assert.equal(无火.战报[0].反应, undefined);
  assert.equal(无火.战报[0].伤害, 普通.战报[0].伤害);
  const 已满 = battle.结算单挑(人(), 敌(), 招('风'), () => 70, [], 状态(3));
  assert.equal(已满.战报[0].反应, '风助火势');
  assert.equal(已满.战报[0].异常.some(话 => 话.includes('延长至 3 回合')), true);
  assert.equal(已满.状态.对手.灼烧.余, 2);
});

test('元素反应规则随正式招式进入战斗预览', async () => {
  const { battle, 聊天, 票据, 末层 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 阶位: 2, 主异能: { 名称: '岚', 系别: '风', 品级: 'D' } });
  delete s.人物.陆知行.实力.技能;
  const 动作 = battle.查看战斗(s, 聊天.length - 1).动作;
  assert.equal(动作.find(项 => 项.键 === '觉醒技能:wind.blade').反应提示.includes('风助火势'), true);
  assert.equal(动作.find(项 => 项.键 === '觉醒技能:wind.guard').反应提示, '');
  s.人物.陆知行.实力.阶位 = 10;
  assert.equal(battle.查看战斗(s, 聊天.length - 1).动作.find(项 => 项.键 === '觉醒技能:wind.eye').反应提示, '');

  Object.assign(s.人物.陆知行.实力, { 阶位: 2, 主异能: { 名称: '霆', 系别: '雷', 品级: 'D' } });
  const 雷动作 = battle.查看战斗(s, 聊天.length - 1).动作;
  assert.equal(雷动作.find(项 => 项.键 === '觉醒技能:thunder.arc').反应提示.includes('导电'), true);
  assert.equal(雷动作.find(项 => 项.键 === '觉醒技能:thunder.step').反应提示, '');

  s.人物.陆知行.实力.主异能 = { 名称: '霜', 系别: '冰', 品级: 'D' };
  const 冰动作 = battle.查看战斗(s, 聊天.length - 1).动作;
  assert.equal(冰动作.find(项 => 项.键 === '觉醒技能:ice.shard').附加, '寒冷');
  assert.equal(冰动作.find(项 => 项.键 === '觉醒技能:ice.shard').反应提示.includes('碎冰'), false);
  assert.equal(冰动作.find(项 => 项.键 === '觉醒技能:ice.shard').反应提示.includes('冻结'), true);

  s.人物.陆知行.实力.阶位 = 8;
  s.人物.陆知行.实力.主异能 = { 名称: '体魄', 系别: '强化', 品级: 'D' };
  const 强化动作 = battle.查看战斗(s, 聊天.length - 1).动作;
  assert.equal(强化动作.find(项 => 项.键 === '觉醒技能:body.wall').反应提示.includes('碎冰'), true);
  assert.equal(强化动作.find(项 => 项.键 === '觉醒技能:body.fist').反应提示.includes('碎冰'), false);
  s.人物.陆知行.实力.阶位 = 2;

  s.人物.陆知行.实力.主异能 = { 名称: '澜', 系别: '水', 品级: 'D' };
  const 水动作 = battle.查看战斗(s, 聊天.length - 1).动作;
  assert.equal(水动作.find(项 => 项.键 === '觉醒技能:water.arrow').附加, '潮湿');
  assert.equal(水动作.find(项 => 项.键 === '觉醒技能:water.arrow').反应提示.includes('浇熄'), true);
  assert.equal(水动作.find(项 => 项.键 === '觉醒技能:water.ripple').附加, '迟滞');

  s.人物.陆知行.实力.主异能 = { 名称: '烬', 系别: '火', 品级: 'D' };
  const 火动作 = battle.查看战斗(s, 聊天.length - 1).动作;
  assert.equal(火动作.find(项 => 项.键 === '觉醒技能:fire.ball').反应提示.includes('蒸发'), true);
  assert.equal(火动作.find(项 => 项.键 === '觉醒技能:fire.ball').反应提示.includes('裂界'), true);
  assert.equal(火动作.find(项 => 项.键 === '觉醒技能:fire.flameguard').反应提示, '');

  s.人物.陆知行.实力.阶位 = 4;
  s.人物.陆知行.实力.主异能 = { 名称: '虚', 系别: '空间', 品级: 'D' };
  const 空间动作 = battle.查看战斗(s, 聊天.length - 1).动作;
  const 折隙刺 = 空间动作.find(项 => 项.键 === '觉醒技能:space.step');
  assert.equal(折隙刺.空间标记, 1);
  assert.equal(折隙刺.附加, '破绽');
  assert.equal(折隙刺.反应提示, '');
});

test('水系攻击施加潮湿，雷系命中潮湿时触发固定导电增伤', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 水招 = { 名称: '凝流箭', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .18, 系: '水', 附加: '潮湿', 附加层: 1 };
  const 水击 = battle.结算单挑(人(), 敌(), 水招, () => 70);
  assert.equal(水击.战报[0].异常.some(话 => 话.includes('目标潮湿 1 层（2 回合）')), true);
  assert.equal(水击.状态.对手.潮湿.余, 1, '对手行动后消耗一回合');
  assert.equal(水击.状态.对手.迟滞, undefined);

  const 雷招 = { 名称: '电弧', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .2, 系: '雷' };
  const 状态 = { 主角: {}, 对手: { 潮湿: { 层: 1, 余: 1 } } };
  const 普通 = battle.结算单挑(人(), 敌(), 雷招, () => 70);
  const 导电 = battle.结算单挑(人(), 敌(), 雷招, () => 70, [], 状态);
  assert.equal(普通.战报[0].反应, undefined);
  assert.equal(导电.战报[0].反应, '导电');
  assert.equal(导电.战报[0].伤害, Math.round(普通.战报[0].伤害 * 1.15));
  assert.equal(导电.战报[0].异常.some(话 => 话.includes('本次伤害提高 15%')), true);
  assert.equal(导电.状态.对手.潮湿, undefined, '导电不延长潮湿，对手行动后自然消退');
});

test('火系命中潮湿触发蒸发并消耗一层潮湿', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 火招 = { 名称: '火星引燃', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .2, 系: '火' };
  const 普通 = battle.结算单挑(人(), 敌(), 火招, () => 70);
  const 蒸发 = battle.结算单挑(人(), 敌(), 火招, () => 70, [], { 主角: {}, 对手: { 潮湿: { 层: 2, 余: 2 } } });
  assert.equal(普通.战报[0].反应, undefined);
  assert.equal(蒸发.战报[0].反应, '蒸发');
  assert.equal(蒸发.战报[0].伤害, Math.round(普通.战报[0].伤害 * 1.12));
  assert.equal(蒸发.战报[0].异常.some(话 => 话.includes('本次伤害提高 12%，消耗 1 层潮湿')), true);
  assert.deepEqual(JSON.parse(JSON.stringify(蒸发.状态.对手.潮湿)), { 层: 1, 余: 1 }, '只消耗一层，余下一层经对手行动后仍在');
});

test('水系命中灼烧触发浇熄，清除灼烧并施加一层迟滞而不增伤', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 水招 = { 名称: '凝流箭', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .18, 系: '水', 附加: '潮湿', 附加层: 1 };
  const 普通 = battle.结算单挑(人(), 敌(), 水招, () => 70);
  const 浇熄 = battle.结算单挑(人(), 敌(), 水招, () => 70, [], { 主角: {}, 对手: { 灼烧: { 层: 2, 余: 2 } } });
  assert.equal(普通.战报[0].反应, undefined);
  assert.equal(浇熄.战报[0].反应, '浇熄');
  assert.equal(浇熄.战报[0].伤害, 普通.战报[0].伤害, '浇熄固定不提高本次伤害');
  assert.equal(浇熄.战报[0].异常.some(话 => 话.includes('浇熄：清除全部灼烧')), true);
  assert.equal(浇熄.战报[0].异常.some(话 => 话.includes('目标迟滞 1 层（2 回合）')), true);
  assert.equal(浇熄.状态.对手.灼烧, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(浇熄.状态.对手.迟滞)), { 层: 1, 余: 1 }, '迟滞在对手行动后仍余一回合');
  assert.deepEqual(JSON.parse(JSON.stringify(浇熄.状态.对手.潮湿)), { 层: 1, 余: 1 }, '水系命中仍施加潮湿');
});

test('回澜护体按整数基点减伤并施加迟滞', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 2, 主异能: { 系别ID: 'water', 品级: 'D' }, 副异能: {} });
  const 技能 = 读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'water.ripple');
  const 招 = 觉醒技能战斗报价(技能);
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌 = battle.读取战斗单位('对练者', structuredClone(末层().人物.对练者));
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.生命 = 主角.能力池.生命上限;
  主角.能力池.体力 = 主角.能力池.体力上限;
  主角.能力池.灵气值 = 主角.能力池.灵气上限;
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 敌击 = 结果.战报.find(项 => 项.行动者 === '对手');
  assert.equal(招.指定防护, .30);
  assert.ok(敌击.有效防护 > 0, '整数防护基点必须进入实际减伤');
  assert.equal(结果.状态.对手.迟滞.层, 1);
  assert.equal(结果.状态.对手.迟滞.余, 1);
});

test('沧浪障壁按实际生命上限治疗，并在八阶按已支付灵气返还', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 8, 主异能: { 系别ID: 'water', 品级: 'D' }, 副异能: {} });
  const 技能 = 读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'water.bubble');
  const 招 = 觉醒技能战斗报价(技能);
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌 = battle.读取战斗单位('对练者', structuredClone(末层().人物.对练者));
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.生命上限 = 主角.能力池.生命 = 218;
  主角.能力池.生命 = 100;
  主角.能力池.体力 = 主角.能力池.体力上限 = 218;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 102;
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 步 = 结果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(招.治疗, .05);
  assert.equal(步.治疗, 11);
  assert.equal(步.返还灵气, 3);
  assert.equal(步.灵气, -13);
});

test('甘霖按整数治疗基点回复生命并附加两回合再生', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 10, 主异能: { 系别ID: 'water', 品级: 'D' }, 副异能: {} });
  const 技能 = 读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'water.dew');
  const 招 = 觉醒技能战斗报价(技能);
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌 = battle.读取战斗单位('对练者', structuredClone(末层().人物.对练者));
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.生命上限 = 主角.能力池.生命 = 300;
  主角.能力池.生命 = 100;
  主角.能力池.体力 = 主角.能力池.体力上限 = 300;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 300;
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 步 = 结果.战报.find(项 => 项.行动者 === '主角');
  assert.equal(步.治疗, 57);
  assert.equal(结果.状态.主角.再生.层, 1);
  assert.ok(结果.状态.主角.再生.余 >= 1);
});

test('五阶流焰护体按整数基点减伤并把护火反噬的两层灼烧施加给对手', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 5, 主异能: { 系别ID: 'fire', 品级: 'D' }, 副异能: {} });
  const 技能 = 读取觉醒技能(资料, '陆知行').find(项 => 项.编号 === 'fire.flameguard');
  const 招 = 觉醒技能战斗报价(技能);
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌资料 = structuredClone(末层().人物.对练者);
  敌资料.实力.阶位 = 5;
  const 敌 = battle.读取战斗单位('对练者', 敌资料);
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.生命 = 主角.能力池.生命上限 = 163;
  主角.能力池.体力 = 主角.能力池.体力上限 = 163;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 75;
  敌.能力池.生命 = 敌.能力池.生命上限 = 500;
  const 结果 = battle.结算单挑(主角, 敌, 招, () => 70);
  const 敌击 = 结果.战报.find(项 => 项.行动者 === '对手');
  assert.equal(招.指定防护, .351);
  assert.equal(招.附加层, 2);
  assert.ok(敌击.有效防护 > 0, '整数防护基点必须进入实际减伤');
  assert.ok(敌击.灼烧 > 0, '反灼灼烧应在对手行动时实际生效');
  assert.equal(结果.状态.对手.灼烧.层, 2);
});

test('熔火护壁消耗额外灵气，十阶薪尽火传按整数治疗基点回复并附加再生', () => {
  const { battle, 末层 } = 模拟();
  const 资料 = structuredClone(末层().人物.陆知行);
  Object.assign(资料.实力, { 阶位: 10, 主异能: { 系别ID: 'fire', 品级: 'D' }, 副异能: {} });
  const 招式 = 读取觉醒技能(资料, '陆知行');
  const 壁招 = 觉醒技能战斗报价(招式.find(项 => 项.编号 === 'fire.wall'));
  const 火招 = 觉醒技能战斗报价(招式.find(项 => 项.编号 === 'fire.ember'));
  const 主角 = battle.读取战斗单位('陆知行', 资料);
  const 敌 = battle.读取战斗单位('对练者', structuredClone(末层().人物.对练者));
  主角.五维 = 敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  主角.装备 = 敌.装备 = {};
  主角.能力池.生命 = 主角.能力池.生命上限 = 300;
  主角.能力池.体力 = 主角.能力池.体力上限 = 300;
  主角.能力池.灵气值 = 主角.能力池.灵气上限 = 300;
  assert.deepEqual([壁招.体力, 壁招.灵气, 壁招.指定防护, 壁招.附加层], [15, 20, .488, 2]);
  assert.deepEqual([火招.体力, 火招.灵气, 火招.治疗], [10, 20, .18]);
  const 守 = battle.结算单挑(主角, 敌, 壁招, () => 70);
  const 守步 = 守.战报.find(项 => 项.行动者 === '主角');
  assert.equal(守步.体力, -11, '防御成功另行回复4体力，护壁净耗11体力');
  assert.equal(守步.灵气, -20);
  主角.能力池.体力 = 300;
  主角.能力池.灵气值 = 300;
  主角.能力池.生命 = 100;
  const 疗敌 = battle.读取战斗单位('对练者', structuredClone(末层().人物.对练者));
  疗敌.五维 = { 力量: 10, 智力: 10, 体质: 10, 精神: 10, 敏捷: 10 };
  疗敌.装备 = {};
  疗敌.能力池.生命 = 疗敌.能力池.生命上限 = 1000;
  const 疗 = battle.结算单挑(主角, 疗敌, 火招, () => 70);
  const 疗步 = 疗.战报.find(项 => 项.行动者 === '主角');
  assert.equal(疗步.治疗, 54);
  assert.ok(疗.状态.主角.再生.余 >= 1);
});

test('破城拳命中寒冷触发碎冰，每层增伤一成并清除全部寒冷', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 冰棱 = { 名称: '冰棱', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .1, 系: '冰', 技能编号: 'ice.shard', 附加: '寒冷' };
  const 破城拳 = { 名称: '破城拳', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .28, 系: '强化', 技能编号: 'body.wall' };
  const 崩拳 = { ...破城拳, 名称: '崩拳', 技能编号: 'body.fist' };
  const 普通 = battle.结算单挑(人(), 敌(), 破城拳, () => 70);
  const 冰击 = battle.结算单挑(人(), 敌(), 冰棱, () => 70);
  assert.equal(冰击.战报[0].异常.some(话 => 话.includes('目标寒冷 1 层（2 回合）')), true);
  assert.deepEqual(JSON.parse(JSON.stringify(冰击.状态.对手.寒冷)), { 层: 1, 余: 1 });
  const 碎冰 = battle.结算单挑(人(), 敌(), 破城拳, () => 70, [], { 主角: {}, 对手: { 寒冷: { 层: 2, 余: 2 } } });
  assert.equal(普通.战报[0].反应, undefined);
  assert.equal(碎冰.战报[0].反应, '碎冰');
  assert.equal(碎冰.战报[0].伤害, Math.round(普通.战报[0].伤害 * 1.2), '两层寒冷共提高两成伤害');
  assert.equal(碎冰.战报[0].异常.some(话 => 话.includes('碎冰：本次伤害提高 20%，清除全部寒冷')), true);
  assert.equal(碎冰.状态.对手.寒冷, undefined);
  const 非重击 = battle.结算单挑(人(), 敌(), 崩拳, () => 70, [], { 主角: {}, 对手: { 寒冷: { 层: 2, 余: 2 } } });
  assert.equal(非重击.战报[0].反应, undefined);
});

test('寒冷逐层降低攻击判定，冰攻命中潮湿触发冻结并追加一层寒冷', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 普攻 = { 名称: '试探', 类型: '攻击', 技能: false, 体力: 0, 灵气: 0, 指定伤害: .1 };
  const 正常 = battle.结算单挑(人(), 敌(), 普攻, () => 70);
  const 受寒 = battle.结算单挑(人(), 敌(), 普攻, () => 70, [], { 主角: { 寒冷: { 层: 2, 余: 2 } }, 对手: {} });
  assert.equal(正常.战报[0].修正, 0);
  assert.equal(受寒.战报[0].修正, -12, '每层寒冷降低六点攻击修正');

  const 冰棱 = { 名称: '冰棱', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .1, 系: '冰', 技能编号: 'ice.shard', 附加: '寒冷' };
  const 普通 = battle.结算单挑(人(), 敌(), 冰棱, () => 70);
  const 冻结 = battle.结算单挑(人(), 敌(), 冰棱, () => 70, [], { 主角: {}, 对手: { 潮湿: { 层: 2, 余: 2 } } });
  assert.equal(普通.战报[0].反应, undefined);
  assert.equal(冻结.战报[0].反应, '冻结');
  assert.equal(冻结.战报[0].伤害, 普通.战报[0].伤害, '冻结固定不提高本次伤害');
  assert.equal(冻结.战报[0].异常.some(话 => 话.includes('冻结：清除全部潮湿，追加 1 层寒冷')), true);
  assert.equal(冻结.状态.对手.潮湿, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(冻结.状态.对手.寒冷)), { 层: 2, 余: 1 }, '冰攻自身与反应合计两层，对手行动后仍余一层');
});

test('空间招式留下可叠标记，元素攻击按层引爆裂界并消耗一层', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 空间招 = { 名称: '折隙刺', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .17,
    系: '空间', 技能编号: 'space.step', 附加: '破绽', 附加层: 1, 空间标记: 1 };
  const 留痕 = battle.结算单挑(人(), 敌(), 空间招, () => 70);
  assert.equal(留痕.战报[0].反应, undefined, '空间系自身不引爆标记');
  assert.equal(留痕.战报[0].异常.some(话 => 话.includes('目标空间标记 1 层（2 回合）')), true);
  assert.deepEqual(JSON.parse(JSON.stringify(留痕.状态.对手.空间标记)), { 层: 1, 余: 1 }, '对手行动后仍余一回合');

  const 火招 = { 名称: '火星引燃', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .2, 系: '火' };
  const 普通 = battle.结算单挑(人(), 敌(), 火招, () => 70);
  const 裂界 = battle.结算单挑(人(), 敌(), 火招, () => 70, [], { 主角: {}, 对手: { 空间标记: { 层: 2, 余: 2 } } });
  assert.equal(裂界.战报[0].反应, '裂界');
  assert.equal(裂界.战报[0].伤害, Math.round(普通.战报[0].伤害 * 1.2), '两层标记提高两成伤害');
  assert.equal(裂界.战报[0].异常.some(话 => 话.includes('裂界：本次伤害提高 20%，消耗 1 层空间标记')), true);
  assert.deepEqual(JSON.parse(JSON.stringify(裂界.状态.对手.空间标记)), { 层: 1, 余: 1 }, '只消耗一层，余层在对手行动后仍存');
});

test('固定技能的破甲、吸血、自损、返还与单次治疗上限都由可信战斗结算', () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => {
    const 单位 = battle.读取战斗单位('对练者', 末层().人物.对练者);
    单位.能力池.生命 = 500; 单位.能力池.体力 = 500;
    单位.装备 = { 防具: { 键: '甲', 名称: '甲', 加成: 20, 耐久: 10 } };
    return 单位;
  };
  const 招 = (字段 = {}) => ({ 名称: '试招', 类型: '攻击', 技能: true, 体力: 10, 灵气: 10,
    指定伤害: .24, 指定命中: 0, ...字段 });
  const 普通 = battle.结算单挑(人(), 敌(), 招(), () => 70);
  const 破甲 = battle.结算单挑(人(), 敌(), 招({ 破甲: .6 }), () => 70);
  assert.ok(破甲.战报[0].伤害 > 普通.战报[0].伤害);
  const 吸血者 = 人();
  吸血者.能力池.生命 = 80;
  const 吸血 = battle.结算单挑(吸血者, 敌(), 招({ 吸血: .18, 自损: .05, 返还灵气: .5 }), () => 70);
  assert.equal(吸血.战报[0].自损, 6);
  assert.ok(吸血.战报[0].吸血 > 0);
  assert.equal(吸血.战报[0].灵气, -5);
  assert.ok(吸血.战报[0].体力 < 90);
  const 主角 = 人();
  主角.能力池.生命 = 50;
  const 回血 = battle.结算单挑(主角, 敌(), { 名称: '试疗', 类型: '恢复', 技能: true,
    体力: 0, 灵气: 0, 治疗: .8 }, () => 70);
   assert.equal(回血.战报[0].治疗, 25);
});

test('新施加的再生不会在当次行动立即消耗，下一回合才开始生效', () => {
  const { battle, 末层 } = 模拟();
  const 主角 = battle.读取战斗单位('陆知行', 末层().人物.陆知行), 对手 = battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 再生招 = { 名称: '回春试式', 类型: '恢复', 技能: true, 体力: 0, 灵气: 0, 治疗: 0, 指定命中: 0, 附加: '再生', 附加层: 1 };
  const 首回合 = battle.结算单挑(主角, 对手, 再生招, () => 70);
  assert.equal(首回合.战报[0].再生, undefined);
  assert.equal(首回合.状态.主角.再生.余, 2);
  const 次回合 = battle.结算单挑(主角, 对手, battle.基础战斗动作.攻击, () => 70, [], 首回合.状态);
  assert.equal(次回合.状态.主角.再生.余, 1);
});

test('恢复有每场上限，六阶和十一阶各增加一次且用尽后仍可其他行动', () => {
  const { battle, 末层 } = 模拟();
  const 主角 = battle.读取战斗单位('陆知行', 末层().人物.陆知行), 对手 = battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 治疗招 = { 名称: '试疗', 类型: '恢复', 技能: true, 体力: 0, 灵气: 0, 治疗: .18 };
  let 结果;
  for (let 次 = 0; 次 < 3; 次++) 结果 = battle.结算单挑(主角, 对手, 治疗招, () => 70, [], 结果?.状态);
  assert.equal(结果.状态.已恢复, 3);
  assert.throws(() => battle.结算单挑(主角, 对手, 治疗招, () => 70, [], 结果.状态), /恢复次数已用尽/);
  assert.ok(battle.结算单挑(主角, 对手, battle.基础战斗动作.攻击, () => 70, [], 结果.状态).战报.length);
  主角.阶位 = 6;
  const 六阶 = battle.结算单挑(主角, 对手, 治疗招, () => 70, [], 结果.状态);
  assert.equal(六阶.状态.已恢复, 4);
  主角.阶位 = 11;
  const 十一阶 = battle.结算单挑(主角, 对手, 治疗招, () => 70, [], 六阶.状态);
  assert.equal(十一阶.状态.已恢复, 5);
});

test('对手防御意图先于玩家攻击生效，占用一次行动且不会再反击', () => {
  const { battle, 末层 } = 模拟();
  const 单位 = () => [battle.读取战斗单位('陆知行', 末层().人物.陆知行), battle.读取战斗单位('对练者', 末层().人物.对练者)];
  const [主角, 对手] = 单位();
  const 原体力 = 对手.能力池.体力;
  let 掷骰次数 = 0;
  const 守 = battle.结算单挑(主角, 对手, battle.基础战斗动作.攻击, () => { 掷骰次数++; return 70; }, [battle.基础战斗动作.防御]);
  const [另主, 另敌] = 单位();
  const 攻 = battle.结算单挑(另主, 另敌, battle.基础战斗动作.攻击, () => 70);
  assert.equal(守.战报.length, 2);
  assert.equal(守.战报[0].伤害 * 2, 攻.战报[0].伤害);
  assert.ok(守.战报[0].有效防护 > 0);
  assert.equal(守.战报[1].行动, battle.基础战斗动作.防御.名称);
  assert.equal(守.战报[1].伤害, 0);
  assert.equal(对手.能力池.体力, 原体力);
  assert.equal(掷骰次数, 1);
});

test('对手连续防守两回合后改出攻击，也不能靠恢复绕过每场上限', () => {
  const { battle, 末层 } = 模拟();
  const 主角 = battle.读取战斗单位('陆知行', 末层().人物.陆知行), 对手 = battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 攻 = { ...battle.基础战斗动作.攻击, 名称: '试攻' }, 守 = { ...battle.基础战斗动作.防御, 名称: '试守' };
  let 结果;
  const 敌招 = [];
  for (let 次 = 0; 次 < 3; 次++) {
    结果 = battle.结算单挑(主角, 对手, 守, () => 70, [守, 攻], 结果?.状态);
    敌招.push(...结果.战报.filter(步 => 步.行动者 === '对手').map(步 => 步.行动));
  }
  assert.deepEqual(敌招, ['试守', '试守', '试攻']);
  assert.equal(结果.状态.连续防御.对手, 0);

  const 疗 = { 名称: '试疗', 类型: '恢复', 技能: true, 体力: 0, 灵气: 0, 治疗: .15 };
  对手.能力池.生命 = 对手.能力池.生命上限 * .4;
  let 恢复结果;
  for (let 次 = 0; 次 < 4; 次++) 恢复结果 = battle.结算单挑(主角, 对手, 守, () => 70, [疗, 攻], 恢复结果?.状态);
  assert.equal(恢复结果.状态.对手恢复, 3);
  assert.equal(恢复结果.战报.at(-1).行动, '试攻');
});

test('通过服务开战、保存战果并复用一次短请求', async () => {
  const { battle, 末层, 票据, 最后, 模拟状态, 聊天 } = 模拟();
  // 旧聊天变量不能作为招式来源；兼容只读取快照内已经存在的配置。
  模拟状态.现有聊天['星陨之后·战斗技能'] = { 陆知行: { 种植: { 类型: '攻击', 体力: 1, 灵气: 1 } } };
  assert.equal(battle.查看战斗(末层(), 0).动作.some(项 => 项.键 === '技能:种植'), false);
  const 初始界面 = battle.查看战斗(末层(), 0);
  assert.ok(初始界面.对手.some(item => item.键 === '人物:对练者'));
  assert.ok(!初始界面.对手.some(item => ['人物:远处', '人物:倒地者', '人物:陆知行'].includes(item.键)));
  assert.equal(初始界面.对手.find(item => item.键 === '预设:异兽').单位.阶位, 3);
  Object.assign(末层().人物.陆知行.实力, { 主异能: { 名称: '烈焰', 系别: '火', 品级: 'D' } });
  模拟状态.扰动写入 = true;
  await battle.开始战斗(票据(), '人物:对练者');
  assert.equal(末层().战斗.回合, 0);
  assert.equal(模拟状态.请求.length, 0);
  const 界面 = battle.查看战斗(末层(), 聊天.length - 1);
  const 火星 = 界面.动作.find(项 => 项.键 === '觉醒技能:fire.ball');
  assert.ok(火星);
  assert.equal(界面.动作.some(项 => 项.键 === '技能:火矢'), false);
  const 未提交 = 票据();
  模拟状态.回答 = async () => { throw Error('模型离线'); };
  const 行动 = battle.执行战斗回合(未提交, '觉醒技能:fire.ball');
  await assert.rejects(battle.执行战斗回合(未提交, '觉醒技能:fire.ball'), /请稍候/);
  await 行动;
  assert.equal(末层().战斗.回合, 1);
  const 伤害 = 末层().战斗.战报.find(步 => 步.行动者 === '主角').伤害;
  const 余灵 = 20 - 火星.灵气;
  assert.ok(伤害 > 0);
  assert.equal(末层().人物.陆知行.能力池.灵气值, 余灵);
  assert.ok(末层().人物.对练者.能力池.生命 < 100 - 伤害);
  assert.ok(末层().战斗.状态.对手.灼烧.层 > 0);
  assert.equal(聊天.at(-2).data.stat_data.战斗.回合, 1);
  assert.equal(模拟状态.请求.length, 0);
  assert.equal(最后().extra.xingyun_combat.续写失败, false);
  await battle.重写战斗正文(票据());
  assert.equal(最后().extra.xingyun_combat.续写失败, true);
  assert.match(最后().message, new RegExp(`生命-${伤害}`));
  assert.equal(模拟状态.随机次数, 2);
  assert.equal(模拟状态.请求.length, 1);
  const [请求] = 模拟状态.请求;
  assert.equal(请求.max_chat_history, 0);
  assert.equal(请求.ordered_prompts.length, 2);
  assert.match(请求.user_input, /陆远山.*火球/);
  assert.doesNotMatch(请求.user_input, /骰点|修正|骰 70/);
  assert.notEqual(battle.查看战斗(末层(), 0).票据, 票据());
  await assert.rejects(battle.执行战斗回合(未提交, '攻击'), /已变化/);
  模拟状态.回答 = async () => '<think>内部分析</think>对练者踉跄了一步。<UpdateVariable>忽略</UpdateVariable>';
  await battle.重写战斗正文(票据());
  assert.match(最后().message, /^对练者踉跄了一步。/);
  assert.equal(最后().extra.xingyun_combat.续写失败, false);
  assert.equal(模拟状态.请求.length, 2);
  assert.equal(模拟状态.随机次数, 2);
  assert.equal(末层().人物.陆知行.能力池.灵气值, 余灵);
  const 模型状态 = structuredClone(末层());
  模型状态.人物.陆知行.能力池.灵气值 = 99;
  delete 模型状态.战斗;
  battle.恢复脚本战斗(模型状态, 末层());
  assert.equal(模型状态.战斗.回合, 1);
  assert.equal(模型状态.人物.陆知行.能力池.灵气值, 余灵);
});

test('自定义名称开战，临时对手沿用战斗流程', async () => {
  const { battle, 聊天, 票据, 末层, 最后, 模拟状态 } = 模拟();
  const 人物名单 = Object.keys(末层().人物);
  await assert.rejects(battle.开始战斗(票据(), '自定义', '   '), /请输入敌人名称/);
  assert.equal(聊天.length, 1);

  const 名称 = '陆知行的幻影 <假面> `*';
  await battle.开始战斗(票据(), '自定义', `  ${名称}  `);
  assert.equal(末层().战斗.对手.名称, 名称);
  assert.equal(末层().战斗.对手.人物键, '');
  assert.equal(末层().战斗.对手.阶位, 末层().人物.陆知行.实力.阶位);
  assert.match(最后().message, /陆知行的幻影 &lt;假面&gt;/);

  const 对手生命 = 末层().战斗.对手.能力池.生命;
  await battle.执行战斗回合(票据(), '攻击');
  assert.equal(末层().战斗.回合, 1);
  assert.ok(末层().战斗.对手.能力池.生命 < 对手生命);
  assert.deepEqual(Object.keys(末层().人物), 人物名单);
  assert.equal(模拟状态.请求.length, 0);
  await battle.重写战斗正文(票据());
  assert.ok(模拟状态.请求[0].user_input.includes(名称));
});

test('逃脱本地结算并可主动续写，强制终止保留战报', async () => {
  const { battle, 票据, 末层, 模拟状态 } = 模拟();
  battle.挂战斗服务();
  const 服务 = 模拟状态.选自.get('星陨之后_战斗');
  await 服务.开始(票据(), '人物:对练者');
  await 服务.行动(票据(), '撤退');
  assert.equal(末层().战斗.结果, '撤退');
  assert.equal(模拟状态.请求.length, 0);
  await 服务.重写(票据());
  assert.equal(模拟状态.请求.length, 1);
  assert.match(模拟状态.请求[0].user_input, /尝试逃脱，已经成功/);
  await 服务.开始(票据(), '人物:对练者');
  await 服务.行动(票据(), '攻击');
  const 既有战报 = structuredClone(末层().战斗.战报);
  const 人物 = structuredClone(末层().人物);
  const 骰数 = 模拟状态.随机次数;
  await 服务.终止(票据());
  assert.equal(末层().战斗.结果, '中断');
  assert.deepEqual(末层().战斗.战报, 既有战报);
  assert.deepEqual(末层().人物, 人物);
  assert.equal(模拟状态.随机次数, 骰数);
  assert.equal(模拟状态.请求.length, 1);
});

test('战斗下拉菜单仅列实际遭遇和补录，强制终止后可再次开战', async () => {
  const { battle, 聊天, 末层, 最后, 模拟状态 } = 模拟();
  最后().message = '对练者在渡口拦住了去路。';
  battle.挂战斗服务();
  const js = readPackedBottom(card).match(/<script>([\s\S]+?)<\/script>/)[1];
  const 事件 = new Map();
  const 容器 = {
    addEventListener: (类型, 处理) => 事件.set(类型, 处理),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const 上下文 = {
    window: { confirm: () => true },
    getCurrentCharacterId: () => 'fixture-character',
    document: { querySelector: () => 容器 },
    getCurrentMessageId: () => 聊天.length - 1,
    getLastMessageId: () => 聊天.length - 1,
    waitGlobalInitialized: async () => {},
    SillyTavern: { getCurrentChatId: () => 模拟状态.聊天名 },
    retrieveDisplayedMessage: () => ({ get: () => undefined }),
    星陨之后_战斗: 模拟状态.选自.get('星陨之后_战斗'),
  };
  runInNewContext(packedBottomPrelude(js,
    'let 上次; globalThis.测试战斗页 = { 挂战斗页, 读战斗界面, 战斗页 }; });'), 上下文);
  const { 挂战斗页, 读战斗界面, 战斗页 } = 上下文.测试战斗页;
  let html;
  挂战斗页(() => { html = 战斗页(读战斗界面(末层())); });
  await new Promise(resolve => setImmediate(resolve));
  const 改 = (事件名, 表单, 字段, value) => 事件.get(事件名)({ target: { dataset: { [表单]: 字段 }, value } });
  const 点 = (combatAction, combatKey) => 事件.get('click')({ target: { closest: () => ({ dataset: { combatAction, combatKey } }) } });
  const 对手选项 = () => html.match(/<select data-combat-field="对手"[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.deepEqual([...对手选项().matchAll(/<option value="([^"]+)"/g)].map(项 => 项[1]), ['补录']);
  assert.match(对手选项(), /value="补录" selected/);
  改('input', 'encounterField', '名称', '对练者');
  改('change', 'encounterField', '类型', '人类');
  await 点('补录');
  const 遭遇键 = 对手选项().match(/value="(遭遇:[^"]+)" selected/)[1];
  assert.match(对手选项(), /对练者 · 实际遭遇/);
  assert.doesNotMatch(对手选项(), /预设:|人物:|自定义|练习/);
  await 点('开战');
  await 点('行动', '攻击');
  assert.match(html, /回合战报/);
  await 点('终止');
  assert.match(html, /选择对手/);
  assert.doesNotMatch(html, /回合战报|data-combat-action="重写"/);
  改('change', 'combatField', '对手', 遭遇键);
  await 点('开战');
  assert.equal(末层().战斗.对手.名称, '对练者');
  assert.equal(末层().战斗.回合, 0);
});

test('底栏刷新保留战斗与修炼按钮，页签渲染中断后可重试', async () => {
  const { battle, 末层 } = 模拟();
  const 状态 = 末层();
  const 事件 = () => ({
    classList: { toggle() {}, add() {} },
    addEventListener(类型, 处理) {
      const 之前 = this[类型];
      this[类型] = 事件 => { 之前?.(事件); return 处理(事件); };
    },
  });
  const 文档 = {
    ...事件(),
    createElement: () => ({ ...事件(), append() {}, remove() {}, querySelector: 事件,
      querySelectorAll: 选择 => 选择 === 'button' ? [事件(), 事件(), 事件()] : [] }),
  };
  const 按钮表 = new Map();
  const 页签栏 = {
    ...事件(),
    set innerHTML(文本) {
      按钮表.clear();
      for (const [, 键, 显示] of 文本.matchAll(/data-k="([^"]+)"[^>]*>([^<]*)<\/button>/g)) {
        按钮表.set(键, { ...事件(), dataset: { k: 键 }, textContent: 显示,
          setAttribute(属性, 值) { this[属性] = 值; }, closest() { return this; } });
      }
    },
    querySelectorAll: () => [...按钮表.values()],
  };
  let 刷新, 预览失败 = false, 渲染失败 = false, 正文, 修炼进度 = 0, 修炼阶位 = 2;
  const 元素 = {
    '#display-settings': { ...事件(), ownerDocument: 文档, after() {} },
    '#service-status': { ...事件(), ownerDocument: 文档, append() {} }, '#survival': 事件(), '#read-error': 事件(),
    '#bar': 事件(), '#loot': 事件(), '#head': 事件(), '#backpack-notice': 事件(), '#tabs': 页签栏,
    '#panes': { ...事件(), set innerHTML(文本) {
      if (渲染失败) { 渲染失败 = false; throw Error('模拟一次更新中断'); }
      正文 = 文本;
    } },
  };
  const 接口 = {
    星陨之后_战斗: { 查看: battle.查看战斗 },
    星陨之后_修炼: {
      查看: () => ({ 名: '陆知行', 阶: 修炼阶位, 上限: 4, 进度: 修炼进度, 票据: { 楼层: 0 }, 环境: { 建筑: [] }, 物品: [], 契机: [], 成果: [] }),
      执行: () => { 修炼进度 += 5; return new Promise(() => {}); },
      预览: (_s, 操作) => {
        if (预览失败) throw Error('模拟读取中断');
        return { 目标: 修炼阶位 + 1, 模式: 操作.模式 ?? '强行', 小时: 2, 场地: { 名称: '普通' }, 原因: [] };
      },
    },
  };
  let 时刻 = 0, 下个定时 = 0;
  const 定时任务 = new Map();
  const 推进时钟 = (毫秒 = 0) => {
    const 终点 = 时刻 + 毫秒;
    for (;;) {
      const 下个 = [...定时任务].filter(([, 任务]) => 任务.到时 <= 终点).sort((甲, 乙) => 甲[1].到时 - 乙[1].到时)[0];
      if (!下个) break;
      定时任务.delete(下个[0]);
      时刻 = 下个[1].到时;
      下个[1].执行();
    }
    时刻 = 终点;
  };
  const 上下文 = {
    document: { querySelector: 选择 => 元素[选择] },
    window: { parent: { document: 文档, localStorage: { getItem: () => '{}' } }, addEventListener() {} },
    getCurrentCharacterId: () => 'fixture-character',
    getCurrentMessageId: () => 0, getLastMessageId: () => 0,
    getVariables: ({ type }) => type === 'message' ? { stat_data: 状态 } : {},
    waitGlobalInitialized: async 名 => 接口[名],
    localStorage: { getItem: () => '修炼', setItem() {} },
    console: { warn() {} },
    setTimeout: (执行, 延迟 = 0) => {
      const 编号 = ++下个定时;
      定时任务.set(编号, { 执行, 到时: 时刻 + 延迟 });
      return 编号;
    },
    clearTimeout: 编号 => 定时任务.delete(编号),
    setInterval: 函数 => { 刷新 = 函数; return 1; },
  };
  元素['#panes'].ownerDocument = { createTreeWalker: () => ({ nextNode: () => false }) };
  const js = readPackedBottom(card).match(/<script>([\s\S]+?)<\/script>/)[1]
    .replace(/^  const 停止(衣着|数值)编辑 = .*$/gm, '  const 停止$1编辑 = () => {};')
    .replace(/^  挂(?:装备区|背包食水|背包交易|物资转移|攻城决定)\(渲染\);$/gm, '');
  runInNewContext(js, 上下文);
  await new Promise(resolve => setImmediate(resolve));
  推进时钟();
  assert.match(正文, /修炼进度/);
  const 修炼按钮 = { matches: () => false, dataset: { cultivationAction: '执行' } };
  const 点击修炼 = () => 元素['#panes'].click({ target: { closest: 选择 => 选择 === '[data-cultivation-action]' ? 修炼按钮 : null } });
  点击修炼();
  assert.match(正文, /进度 5%/);
  assert.doesNotMatch(正文, /cultivation-form" disabled/);
  点击修炼();
  assert.match(正文, /进度 10%/);

  const 已按下的战斗按钮 = 按钮表.get('战斗');
  状态.世界.时间 = '18:01';
  刷新();
  推进时钟();
  assert.equal(按钮表.get('战斗'), 已按下的战斗按钮);
  页签栏.click({ target: 已按下的战斗按钮 });
  assert.match(正文, /选择对手/);
  assert.equal(已按下的战斗按钮['aria-pressed'], 'true');

  预览失败 = true;
  页签栏.click({ target: 按钮表.get('修炼') });
  assert.match(正文, /无法读取修炼状态/);
  预览失败 = false;
  渲染失败 = true;
  刷新();
  推进时钟();
  assert.match(正文, /修炼页加载失败/);
  刷新();
  推进时钟();
  assert.match(正文, /修炼进度/);

  const 改修炼 = (键, value) => {
    const 选项 = { value, dataset: { cultivationField: 键 } };
    元素['#panes'].change({ target: { closest: 选择 => 选择 === 'select[data-cultivation-field]' ? 选项 : null } });
  };
  改修炼('动作', '突破');
  assert.match(正文, /突破目标 2 阶 → 3 阶/);
  assert.match(正文, /确认突破至 3 阶/);
  assert.match(正文, /value="强行" selected/);
  assert.doesNotMatch(正文, /data-cultivation-field="契机"/);
  assert.match(正文, /进度 10%/);
  改修炼('模式', '普通');
  assert.match(正文, /value="普通" selected/);
  assert.match(正文, /data-cultivation-field="契机"/);
  修炼阶位 = 4;
  刷新();
  推进时钟();
  assert.match(正文, /value="突破" selected disabled/);
  assert.match(正文, /已达当前 4 阶上限/);
  assert.doesNotMatch(正文, /突破目标|data-cultivation-action="执行"/);
});

test('冲击前的零威胁和植物人不出现在对手列表，转场会结束交战', async () => {
  const { battle, 票据, 末层, 最后 } = 模拟();
  末层().世界.天数 = 1;
  Object.assign(末层().世界.威胁对比, { 周边最强异兽: 0, 周边最强丧尸: 0 });
  末层().人物.对练者.身体 = '植物人';
  末层().人物.季伯常.状态 = '未出现';
  assert.deepEqual(Array.from(battle.查看战斗(末层(), 0).对手), []);
  末层().人物.对练者.身体 = '健全';
  await battle.开始战斗(票据(), '人物:对练者');
  const 后 = structuredClone(末层());
  后.世界.当前地点 = '码头';
  battle.恢复脚本战斗(后, 最后().data.stat_data);
  assert.equal(后.战斗.结果, '中断');
});

test('MVU 处理新助手楼时，开战底栏首次渲染就能读取第 0 回合', async () => {
  const { battle, 聊天, 票据, 末层, 最后, 模拟状态 } = 模拟();
  const 待写回 = [];
  模拟状态.处理新助手楼 = (本楼, 上楼) => {
    if (本楼.message.length < 5) return;
    const 继承 = structuredClone(上楼.data);
    待写回.push(() => { 本楼.data = 继承; });
  };

  await battle.开始战斗(票据(), '预设:丧尸');
  待写回.forEach(写回 => 写回());
  assert.equal(聊天.length, 2);
  assert.match(最后().message, /^与丧尸的战斗开始。\s+<StatusPlaceHolderImpl\/>$/);
  assert.equal(最后().data.stat_data.战斗.编号, 最后().extra.xingyun_combat.编号);
  assert.equal(模拟状态.渲染.length, 1);
  assert.equal(模拟状态.渲染[0].data.stat_data.战斗.回合, 0);
  const 界面 = battle.查看战斗(末层(), 1);
  assert.equal(界面.战斗.结果, '交战中');
  assert.ok(界面.动作.some(动作 => 动作.键 === '攻击'));
  assert.equal(模拟状态.请求.length, 0);
});

test('生成跨聊天或切换消息页时，正文不得写到另一条消息', async () => {
  const { battle, 末层, 票据, 最后, 模拟状态, 事件 } = 模拟();
  battle.挂战斗服务();
  assert.ok(模拟状态.选自.has('星陨之后_战斗'));
  await battle.开始战斗(票据(), '预设:丧尸');
  模拟状态.回答 = async () => {
    事件.get('changed')();
    return '旧聊天的正文。';
  };
  await battle.执行战斗回合(票据(), '攻击');
  assert.doesNotMatch(最后().message, /旧聊天的正文/);
  assert.equal(末层().战斗.回合, 1);
  模拟状态.回答 = async () => { 最后().page = 1; return '旧消息页。'; };
  await battle.重写战斗正文(票据());
  assert.doesNotMatch(最后().message, /旧消息页/);
});

function 物品(名称, 分类, 归属, 额外 = {}) {
  return { 名称, 分类, 归属, 阶位: 2, 品质: '绿', 数量: 1, 耐久: 100, 位置: '随身', ...额外 };
}

test('双方装备影响战果，耐久保存在操作楼且重写正文不会再扣', async () => {
  const { battle, 末层, 票据, 聊天, 模拟状态 } = 模拟();
  const s = 末层();
  s.人物.陆知行.装备.武器 = '剑';
  s.人物.对练者.装备.防具 = '甲';
  s.物资.库存 = {
    剑: 物品('长剑', '武器', '陆知行', { 数量: 2, 耐久: 2 }),
    甲: 物品('鳞甲', '防具', '对练者', { 耐久: 3 }),
  };
  await battle.开始战斗(票据(), '人物:对练者');
  模拟状态.扰动装备 = true;
  await battle.执行战斗回合(票据(), '攻击');
  模拟状态.扰动装备 = false;
  const 带装备 = 末层();
  const 单件键 = 带装备.人物.陆知行.装备.武器;
  assert.notEqual(单件键, '剑');
  assert.equal(带装备.物资.库存.剑.数量, 1);
  assert.equal(带装备.物资.库存.剑.耐久, 2);
  assert.equal(带装备.物资.库存[单件键].位置, '已装备');
  assert.equal(带装备.物资.库存[单件键].耐久, 0);
  assert.equal(带装备.物资.库存.甲.耐久, 0);
  assert.equal(聊天.at(-2).data.stat_data.物资.库存[单件键].耐久, 0);
  assert.equal(聊天.at(-1).data.stat_data, undefined);
  assert.equal(聊天.at(-1).data.xingyun_snapshot_ref.楼层, 聊天.length - 2);
  assert.equal(带装备.战斗.战报[0].伤害, 25);
  assert.deepEqual(Schema.parse(带装备).战斗.战报[0].装备.map(项 => [项.槽位, 项.加成, 项.耐久后]), [
    ['武器', 17, 0], ['防具', 12, 0],
  ]);
  assert.equal(模拟状态.请求.length, 0);
  await battle.重写战斗正文(票据());
  assert.match(模拟状态.请求[0].user_input, /长剑发挥了效果后损坏.*鳞甲发挥了效果后损坏/);
  assert.deepEqual(末层().物资.库存, 带装备.物资.库存);
  assert.equal(模拟状态.随机次数, 2);
  await battle.执行战斗回合(票据(), '攻击');
  assert.equal(末层().战斗.战报[0].伤害, 24);
  assert.equal(末层().战斗.战报[0].装备, undefined);
});

test('保存重开保留技能战报明细、异常层数与整场治疗计数', async () => {
  const { battle, 末层, 票据 } = 模拟();
  const 初 = 末层();
  初.全局.结构版本 = 2;
  Object.assign(初.人物.陆知行.实力, { 主异能: { 名称: '烈焰', 系别: '元素系', 品级: 'D' } });
  delete 初.人物.陆知行.实力.技能;
  初.人物.对练者.实力.主异能 = { 小系: '火' };
  delete 初.人物.对练者.实力.技能;
  await battle.开始战斗(票据(), '人物:对练者');
  await battle.执行战斗回合(票据(), '觉醒技能:fire.ball');
  const s = 末层();
  s.战斗.状态 = { 主角: { 灼烧: { 层: 2, 余: 1 } }, 对手: { 再生: { 层: 1, 余: 2 } }, 已恢复: 5,
    对手恢复: 3, 连续防御: { 主角: 1, 对手: 2 } };
  Object.assign(s.战斗.战报[0], {
    治疗: 12, 自损: 3, 吸血: 2, 返还灵气: 4, 返还体力: 1, 格挡: 4,
    再生: 4, 灼烧: 7, 异常: ['灼烧+1'],
  });
  const 重开 = Schema.parse(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(重开.战斗.状态, s.战斗.状态);
  assert.deepEqual(重开.战斗.战报, s.战斗.战报);
  assert.deepEqual(Schema.parse(重开), 重开);
});

test('跨阶折扣、防御叠加与饰品判定上限按固定骰序结算', () => {
  const { battle, 末层 } = 模拟();
  const 档 = 物品('二阶绿剑', '武器', '陆知行');
  assert.ok(Math.abs(battle.战斗装备加成('武器', 档, 1) - 10.2) < 1e-10);
  assert.ok(Math.abs(battle.战斗装备加成('武器', 档, 0) - 5.1) < 1e-10);
  assert.ok(Math.abs(battle.战斗装备加成('武器', { ...档, 阶位: 3 }, 0) - 1.9) < 1e-10);
  assert.equal(battle.战斗装备加成('武器', { ...档, 阶位: 11, 品质: '彩' }, 11), 35);
  assert.equal(battle.战斗装备加成('防具', { ...档, 耐久: undefined }, 2), 12);
  const 主 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 装 = (加成, 键 = '装备') => ({ 键, 名称: 键, 加成, 耐久: 10 });
  const 主角 = 主();
  主角.装备 = { 防具: 装(12) };
  const 守 = battle.结算单挑(主角, 敌(), battle.基础战斗动作.防御, () => 70);
  assert.equal(守.战报[1].伤害, 11);
  assert.equal(主角.装备.防具.耐久, 7);

  主角.装备 = { 饰品1: 装(9, '第一件'), 饰品2: 装(5, '第二件'), 武器: 装(20) };
  const 退 = battle.结算单挑(主角, 敌(), battle.基础战斗动作.撤退, () => 54);
  assert.equal(退.结果, '撤退');
  assert.equal(退.战报[0].修正, 8);
  assert.equal(主角.装备.饰品1.耐久, 9);
  assert.equal(主角.装备.饰品2.耐久, 10);
  battle.结算单挑(主角, 敌(), { 名称: '火矢', 类型: '攻击', 技能: true, 体力: 1, 灵气: 1, 指定伤害: .30, 指定命中: 0 }, () => 99);
  assert.equal(主角.装备.饰品1.耐久, 9);
  assert.equal(主角.装备.武器.耐久, 10);
});

test('在场队友换装、公共仓库部分维修和过期确认走同一个装备服务', async () => {
  const { battle, 末层, 最后, 模拟状态, 事件 } = 模拟();
  battle.挂战斗服务();
  battle.挂装备服务();
  const 服务 = 模拟状态.选自.get('星陨之后_装备');
  const s = 末层();
  s.聚落.名称 = '山河基地';
  const 队友 = '季伯常';
  s.人物[队友].状态 = '在聚落';
  s.人物[队友].位置 = '山河基地·医务室';
  s.物资.库存 = {
    蓝甲: 物品('蓝甲', '防具', 队友, { 品质: '蓝', 耐久: 35, 数量: 2 }),
    a: 物品('钢材', '材料', '山河基地', { 位置: '仓库', 单位: '块' }),
    b: 物品('兽皮', '材料', '聚落', { 阶位: 3, 位置: '仓库', 单位: '张' }),
    低阶: 物品('鳞甲碎片', '材料', '聚落', { 阶位: 1, 位置: '仓库', 数量: 8 }),
    错料: 物品('灵矿', '材料', '聚落', { 位置: '仓库', 数量: 8 }),
    仓库_私有: 物品('个人钢材', '材料', '陆知行', { 位置: '仓库', 数量: 8 }),
    非仓库: 物品('鳞片', '材料', '聚落', { 位置: '随身', 数量: 8 }),
  };
  const 查 = (名 = 队友) => 服务.查看(末层(), 0, 名);
  const 用 = async (操作) => {
    const { 票据 } = 查(操作.人物);
    return 服务.执行(票据, 操作, 服务.预览(票据, 操作).确认);
  };
  assert.equal(查().人员.includes(队友), false);
  assert.throws(() => 服务.预览(查('陆知行').票据, { 类型: '维修', 人物: '陆知行', 物品: '蓝甲' }), /回到基地/);
  s.世界.当前地点 = '山河基地·外围';
  assert.equal(查('陆知行').在基地, true);
  s.世界.当前地点 = '山河基地·指挥室';
  assert.equal(查().在基地, true);
  assert.equal(查().人员.includes('对练者'), false);
  事件.get('start')('normal', {}, false);
  assert.throws(() => 服务.预览(查().票据, { 类型: '维修', 人物: 队友, 物品: '蓝甲' }), /请稍候/);
  事件.get('end')();
  await assert.rejects(用({ 类型: '换装', 人物: 队友, 槽位: '武器', 物品: '蓝甲' }), /符合槽位/);
  await 用({ 类型: '换装', 人物: 队友, 槽位: '防具', 物品: '蓝甲' });
  const 键 = 末层().人物[队友].装备.防具;
  assert.notEqual(键, '蓝甲');
  assert.equal(末层().物资.库存[键].位置, '已装备');
  const 操作 = { 类型: '维修', 人物: 队友, 物品: 键 };
  const { 票据 } = 查();
  const 预览 = 服务.预览(票据, 操作);
  assert.equal(预览.耐久后, 67);
  assert.deepEqual(Array.from(预览.扣料, 项 => 项.键), ['a', 'b']);
  assert.equal(服务.预览(票据, { ...操作, 份数: 1 }).耐久后, 51);
  末层().物资.库存.a.数量 = 2;
  await assert.rejects(服务.执行(票据, 操作, 预览.确认), /重新预览/);
  assert.equal(末层().物资.库存[键].耐久, 35);
  末层().物资.库存.a.数量 = 1;
  最后().page = 1;
  await assert.rejects(服务.执行(票据, 操作, 预览.确认), /已变化/);
  最后().page = 0;
  事件.get('changed')();
  await assert.rejects(服务.执行(票据, 操作, 预览.确认), /已变化/);
  const 新票 = 查().票据;
  await assert.rejects(服务.执行(新票, 操作, 预览.确认), /重新预览/);
  const 新确认 = 服务.预览(新票, 操作).确认;
  const 提交 = 服务.执行(新票, 操作, 新确认);
  await assert.rejects(服务.执行(新票, 操作, 新确认), /仓库缺少/);
  await 提交;
  assert.equal(末层().物资.库存[键].耐久, 67);
  assert.equal(末层().物资.库存.a, undefined);
  assert.equal(末层().物资.库存.b, undefined);
  assert.equal(末层().物资.库存.低阶.数量, 8);
  assert.equal(末层().物资.库存.蓝甲.耐久, 35);
  assert.equal(模拟状态.请求.length, 0);
  await assert.rejects(服务.执行(新票, 操作, 新确认), /仓库缺少/);
  await 用({ 类型: '换装', 人物: 队友, 槽位: '防具', 物品: '无' });
  assert.equal(末层().人物[队友].装备.防具, '无');
  assert.equal(末层().物资.库存[键].位置, '随身');
});

test('AI 可改耐久，装备槽由脚本维护并清理遗失的引用', () => {
  const { battle, 末层 } = 模拟();
  const 前 = 末层();
  前.人物.陆知行.装备.武器 = '剑';
  前.人物.陆知行.装备.防具 = '缺失';
  前.物资.库存.剑 = 物品('长剑', '武器', '陆知行', { 耐久: 4 });
  const 今 = structuredClone(前);
  今.人物.陆知行.装备.武器 = '假的';
  今.物资.库存.剑.耐久 = 98;
  battle.保护装备状态(今, 前);
  assert.equal(今.人物.陆知行.装备.武器, '剑');
  assert.equal(今.人物.陆知行.装备.防具, '无');
  assert.equal(今.物资.库存.剑.耐久, 98);
  assert.equal(今.物资.库存.剑.位置, '已装备');
  今.物资.库存.剑.位置 = '遗失';
  battle.保护装备状态(今, 前);
  assert.equal(今.人物.陆知行.装备.武器, '无');
  assert.equal(今.物资.库存.剑.位置, '遗失');
});

test('打包后的底栏从角色选择、穿戴、预览到确认部分维修', async () => {
  const { battle, 末层, 模拟状态 } = 模拟();
  battle.挂装备服务();
  const s = 末层();
  s.聚落.名称 = '山河基地';
  s.世界.当前地点 = '山河基地（浦江城）';
  s.人物.陆知行.位置 = '山河基地二楼小房间';
  s.人物.季伯常.状态 = '在聚落';
  s.人物.季伯常.位置 = '山河基地食堂';
  s.物资.库存 = {
    甲: 物品('护甲', '防具', '季伯常', { 品质: '蓝', 耐久: 35 }),
    素材: 物品('兽皮', '材料', '聚落', { 位置: '仓库', 数量: 2, 单位: '张' }),
  };
  const js = readPackedBottom(card).match(/<script>([\s\S]+?)<\/script>/)[1];
  const 控件 = new Map();
  const 上下文 = {
    document: { querySelector: () => ({ addEventListener: (类型, 处理) => 控件.set(类型, 处理) }) },
    window: {}, getCurrentCharacterId: () => 'fixture-character',
    getCurrentMessageId: () => 0,
    waitGlobalInitialized: async () => {},
    星陨之后_装备: 模拟状态.选自.get('星陨之后_装备'),
  };
  runInNewContext(packedBottomPrelude(js,
    'let 上次; globalThis.测试装备区 = { 挂装备区, 装备区, 读装备界面 }; });'), 上下文);
  const { 挂装备区, 装备区, 读装备界面 } = 上下文.测试装备区;
  let html;
  挂装备区(() => {
    const 状态 = 末层();
    读装备界面(状态);
    html = 装备区(状态.人物.陆知行, 状态.物资.库存);
  });
  const 刷新完成 = () => new Promise(resolve => setImmediate(resolve));
  await 刷新完成();
  const 改 = (字段, value, slot) => 控件.get('change')({ target: { dataset: { equipmentField: 字段, slot }, value } });
  const 点 = 动作 => 控件.get('click')({ target: { closest: () => ({ dataset: { equipmentAction: 动作 } }) } });
  assert.match(html, /data-equipment-field="人物"\s*>/);
  assert.match(html, /<option value="季伯常"/);
  改('人物', '季伯常');
  assert.match(html, /护甲.*耐久 35\/100/);
  改('槽位', '甲', '防具');
  await 刷新完成();
  assert.equal(末层().人物.季伯常.装备.防具, '甲');
  点('预览');
  assert.match(html, /耐久 35 → 67/);
  改('份数', '1');
  assert.match(html, /耐久 35 → 51/);
  点('维修');
  await 刷新完成();
  assert.equal(末层().物资.库存.甲.耐久, 51);
  assert.equal(末层().物资.库存.素材.数量, 1);
  assert.match(html, /耐久已从 35 修到 51/);
  末层().世界.当前地点 = '山河基地外围临时房间';
  末层().人物.陆知行.位置 = '山河基地外围临时房间';
  改('人物', '陆知行');
  assert.match(html, /data-equipment-field="人物" disabled/);
  assert.match(html, /当前没有可换装的在场队友/);
});

test('内存打包含底栏脚本及世界书条目', () => {
  const js = readPackedBottom(card).match(/<script>([\s\S]+?)<\/script>/)[1];
  new Script(js);
  assert.match(js, /页签 = \['人物', '战斗', '修炼', '背包'/);
  assert.match(js, /人物页\(s, 主角, 可编辑, 登记表\)/);
  assert.match(js, /data-equipment-action="维修"/);
  assert.equal(card.character_book.entries.some(item => item.id === 47), false);
  assert.match(card.character_book.entries.find(item => item.id === 46).content, /单挑由底部状态栏/);
  assert.doesNotMatch([结算脚本, ...card.character_book.entries.map(item => item.content)].join('\n'), /战斗骰|按战斗规则判定|用战斗规则判定/);
});

test('战斗结束清除临时异常与连携势，保留实际资源损耗和战报', async () => {
  const env = 模拟(), { battle, 末层 } = env;
  env.末层().人物.对练者.能力池.生命 = 1;
  await battle.开始战斗(env.票据(), '人物:对练者');
  末层().战斗.状态.主角.灼烧 = { 层: 1, 余: 2 };
  末层().战斗.状态.对手.再生 = { 层: 1, 余: 2 };
  末层().战斗.状态.上招 = { 主角: 'fire.ball' };
  末层().战斗.状态.已恢复 = 1;
  await battle.执行战斗回合(env.票据(), '攻击');
  const 战 = 末层().战斗, 人 = 末层().人物.陆知行;
  assert.equal(战.结果, '胜利');
  assert.equal(战.状态, undefined, '胜利后不保留异常、连携势或恢复计数');
  assert.ok(战.战报.length > 0, '已确认战报仍可读');
  assert.equal(人.能力池.体力, 94, '攻击消耗保留');
});

test('强制终止及换场中断清除临时状态，真实损耗不回滚', async () => {
  const env = 模拟(), { battle, 末层 } = env;
  await battle.开始战斗(env.票据(), '人物:对练者');
  const 原池 = structuredClone(末层().人物.陆知行.能力池);
  await battle.执行战斗回合(env.票据(), '攻击');
  const 已损耗 = structuredClone(末层().人物.陆知行.能力池);
  assert.equal(已损耗.体力, 原池.体力 - 6);
  assert.ok(已损耗.生命 < 原池.生命);
  末层().战斗.状态.主角.灼烧 = { 层: 1, 余: 2 };
  末层().战斗.状态.连续防御 = { 主角: 2, 对手: 1 };
  await battle.强制终止战斗(env.票据());
  assert.equal(末层().战斗.结果, '中断');
  assert.equal(末层().战斗.状态, undefined);
  assert.equal(末层().人物.陆知行.能力池.体力, 已损耗.体力);
  assert.equal(末层().人物.陆知行.能力池.生命, 已损耗.生命);

  const 另 = 模拟();
  await 另.battle.开始战斗(另.票据(), '人物:对练者');
  另.末层().战斗.状态.主角.灼烧 = { 层: 1, 余: 2 };
  const 换场 = structuredClone(另.末层());
  换场.世界.当前地点 = '森林';
  delete 换场.战斗.状态;
  另.battle.恢复脚本战斗(换场, 另.末层());
  assert.equal(换场.战斗.结果, '中断');
  assert.equal(换场.战斗.状态, undefined);
});

test('固定土系技能随阶位提高减伤、护盾与消耗，预览显示标准生命比例', async () => {
  const { battle, 聊天, 票据, 末层 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 阶位: 2, 主异能: { 名称: '厚土', 系别: '土', 品级: 'D' } });
  delete s.人物.陆知行.实力.技能;
  const 石肤 = 阶 => {
    s.人物.陆知行.实力.阶位 = 阶;
    return battle.查看战斗(s, 聊天.length - 1).动作.find(项 => 项.键 === '觉醒技能:earth.skin');
  };
  const 二阶 = 石肤(2), 六阶 = 石肤(6);
  assert.equal(二阶.护盾, .1);
  assert.equal(六阶.护盾, .14);
  assert.ok(六阶.预览.防护 > 二阶.预览.防护);
  assert.ok(六阶.体力 > 二阶.体力 && 六阶.灵气 > 二阶.灵气);
});

test('治愈护生八阶进化将防护化为护盾，七阶保持纯防护', async () => {
  const { battle, 聊天, 票据, 末层 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const s = 末层();
  s.全局.结构版本 = 2;
  Object.assign(s.人物.陆知行.实力, { 阶位: 7, 主异能: { 名称: '治愈', 系别: '治愈', 品级: 'D' } });
  delete s.人物.陆知行.实力.技能;
  const 护生 = 阶 => {
    s.人物.陆知行.实力.阶位 = 阶;
    return battle.查看战斗(s, 聊天.length - 1).动作.find(项 => 项.键 === '觉醒技能:heal.guard');
  };
  const 七阶 = 护生(7), 八阶 = 护生(8);
  assert.equal(七阶.护盾, 0);
  assert.equal(八阶.护盾, .08);
  await battle.执行战斗回合(票据(), 八阶.键);
  const 后 = 末层();
  const 我步 = 后.战斗.战报.find(步 => 步.行动者 === '主角');
  assert.equal(我步.行动, '护生');
  assert.equal(我步.判定, '防御');
  assert.equal(我步.护盾生成, 17);
  assert.equal(我步.伤害, 0, '护生只防护并结盾，不主动造成伤害');
});

test('织障八阶进化给自身三回合再生，并在下一次行动后回复生命', async () => {
  const { battle, 聊天, 末层, 票据 } = 模拟('季伯常');
  battle.挂战斗服务();
  const s = 末层();
  s.全局.结构版本 = 2;
  s.全局.欲系觉醒者 = ['季伯常'];
  Object.assign(s.人物.季伯常.实力, { 阶位: 8, 主异能: { 系别ID: 'desire', 品级: 'D' }, 副异能: {} });
  delete s.人物.季伯常.实力.技能;
  await battle.开始战斗(票据(), '人物:对练者');
  const 界面 = battle.查看战斗(末层(), 聊天.length - 1);
  const 织障 = 界面.动作.find(项 => 项.键 === '觉醒技能:desire.shroud');
  assert.equal(织障.附加, '再生');
  assert.equal(织障.附加层, 2);
  const 人 = battle.读取战斗单位('季伯常', 末层().人物.季伯常);
  const 敌 = battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 首 = battle.结算单挑(人, 敌, 织障, () => 70, [battle.基础战斗动作.防御]);
  const 首步 = 首.战报.find(步 => 步.行动者 === '主角');
  assert.equal(首步.异常.includes('自身再生：每回合回复 4% 生命，持续 3 回合'), true);
  assert.equal(首.状态.主角.再生.层, 1);
  assert.equal(首.状态.主角.再生.余, 3);
  assert.equal(首.状态.对手.再生, undefined, '自身再生不施加给对手');

  const 上限 = 人.能力池.生命上限;
  人.能力池.生命 = Math.max(1, 上限 - 20);
  const 次 = battle.结算单挑(人, 敌, battle.基础战斗动作.防御, () => 70, [battle.基础战斗动作.防御], 首.状态);
  const 次步 = 次.战报.find(步 => 步.行动者 === '主角');
  assert.equal(次步.再生, Math.round(上限 * .04));
  assert.equal(次.状态.主角.再生.余, 2);
  assert.equal(次.状态.对手.再生, undefined);
});

test('石肤护盾按标准生命比例生成、叠盾取高且伤害先消耗护盾', async () => {
  const { battle, 末层, 票据 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 守 = { 名称: '石肤', 类型: '防御', 技能: true, 体力: 7, 灵气: 4, 指定防护: .286, 指定命中: 0, 护盾: .12, 系: '土' };
  const 甲 = 人(), 乙 = 敌();
  const 初 = battle.结算单挑(甲, 乙, 守, () => 70, [battle.基础战斗动作.防御]);
  assert.equal(初.状态.护盾.主角, 15);
  assert.equal(初.战报[0].护盾生成, 15);
  assert.equal(甲.能力池.生命, 100);
  const 留档 = structuredClone(末层());
  留档.战斗.状态 = 初.状态;
  assert.deepEqual(Schema.parse(留档).战斗.状态.护盾, { 主角: 15, 对手: 0 }, '护盾随战斗状态写入并可由 schema 读回');

  const 续 = battle.结算单挑(甲, 乙, { ...守, 护盾: .28 }, () => 70, [battle.基础战斗动作.防御], 初.状态);
  assert.equal(续.状态.护盾.主角, 34);
  assert.equal(续.战报[0].护盾生成, 19);
  const 低状态 = structuredClone(续.状态);
  低状态.连续防御 = { 主角: 0, 对手: 0 };
  const 低 = battle.结算单挑(甲, 乙, 守, () => 70, [battle.基础战斗动作.防御], 低状态);
  assert.equal(低.状态.护盾.主角, 34, '较低护盾不覆盖已有护盾');
  assert.equal(低.战报[0].护盾生成, undefined);

  const 满 = battle.结算单挑(人(), 敌(), { ...守, 护盾: .9 }, () => 70, [battle.基础战斗动作.防御]);
  assert.equal(满.状态.护盾.主角, 48, '护盾上限为标准生命 40%');
  const 丙 = 人(), 丁 = 敌();
  const 受击 = battle.结算单挑(丙, 丁, battle.基础战斗动作.防御, () => 70, [{ ...battle.基础战斗动作.攻击, 系: '土' }],
    { 主角: {}, 对手: {}, 护盾: { 主角: 30, 对手: 0 } });
  const 敌步 = 受击.战报.find(步 => 步.行动者 === '对手');
  assert.equal(敌步.判定, '成功');
  assert.equal(敌步.护盾吸收, 12);
  assert.equal(敌步.伤害, 0);
  assert.equal(受击.状态.护盾.主角, 18);
  assert.equal(丙.能力池.生命, 100);
  const 反 = battle.结算单挑(人(), 敌(), battle.基础战斗动作.防御, () => 70, [{ ...battle.基础战斗动作.攻击, 系: '风' }],
    { 主角: { 灼烧: { 层: 1, 余: 2 } }, 对手: {}, 护盾: { 主角: 40, 对手: 0 } });
  const 反步 = 反.战报.find(步 => 步.行动者 === '对手');
  assert.equal(反步.反应, '风助火势', '护盾完全吸收伤害仍会把本次命中用于元素反应');
  assert.ok(反步.护盾吸收 > 0);
  assert.equal(反步.伤害, 0);
});

test('护盾、反噬、自损与反伤不随实际生命上限膨胀', async () => {
  const { battle, 末层 } = 模拟();
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 丰池 = () => {
    const 单位 = 人();
    单位.能力池.生命上限 = 500;
    单位.能力池.生命 = 500;
    return 单位;
  };
  const 守 = { 名称: '石肤', 类型: '防御', 技能: true, 体力: 10, 灵气: 10, 指定防护: .2, 指定命中: 0, 护盾: .12, 反伤: .12 };
  const 攻 = { 名称: '重击', 类型: '攻击', 技能: true, 体力: 1, 灵气: 0, 指定伤害: 1.6, 指定命中: 0 };
  const 盾 = battle.结算单挑(丰池(), 敌(), 守, () => 70, [battle.基础战斗动作.防御]);
  assert.equal(盾.状态.护盾.主角, 15, '阶位2标准生命121，满实际生命500仍只生成15护盾');
  const 反 = battle.结算单挑(丰池(), 敌(), 守, () => 70, [攻]);
  assert.equal(反.战报.find(步 => 步.行动者 === '对手').反伤, 9, '满实际生命不抬高反伤封顶');
  const 燃 = battle.结算单挑(丰池(), 敌(), {
    名称: '燃血', 类型: '攻击', 技能: true, 体力: 10, 灵气: 10, 指定伤害: .24, 指定命中: 0, 自损: .05,
  }, () => 70);
  assert.equal(燃.战报[0].自损, 6, '满实际生命不抬高自损');
  const 越 = battle.结算单挑(丰池(), 敌(), {
    名称: '越阶试招', 类型: '攻击', 技能: true, 体力: 10, 灵气: 10, 阶位: 4, 指定伤害: .26, 指定命中: 0,
  }, () => 70, [battle.基础战斗动作.防御]);
  assert.equal(越.战报[0].反噬, 10, '越两阶反噬按出招者阶位2标准生命121计算');
});

test('雷场按阶位提高反伤，只震实际生命损失并受标准生命上限约束', async () => {
  const { battle, 聊天, 票据, 末层 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const 状态 = 末层();
  状态.全局.结构版本 = 2;
  Object.assign(状态.人物.陆知行.实力, { 阶位: 2, 主异能: { 名称: '雷', 系别: '雷', 品级: 'D' } });
  delete 状态.人物.陆知行.实力.技能;
  const 雷场 = 阶 => {
    状态.人物.陆知行.实力.阶位 = 阶;
    return battle.查看战斗(状态, 聊天.length - 1).动作.find(项 => 项.键 === '觉醒技能:thunder.field');
  };
  const 六阶 = 雷场(6), 十一阶 = 雷场(11);
  assert.equal(六阶.反伤, .12);
  assert.equal(十一阶.反伤, .14);
  assert.ok(十一阶.预览.防护 > 六阶.预览.防护);
  状态.人物.陆知行.实力.阶位 = 2;

  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const 守 = { 名称: '雷场', 类型: '防御', 技能: true, 体力: 10, 灵气: 12, 指定防护: .42, 指定命中: 0, 反伤: .12, 系: '雷' };
  const 攻击 = { 名称: '重击', 类型: '攻击', 技能: true, 体力: 1, 灵气: 0, 指定伤害: 1.6, 指定命中: 0 };
  const 甲 = 人(), 乙 = 敌();
  const 单挑 = battle.结算单挑(甲, 乙, 守, () => 70, [攻击], { 主角: {}, 对手: {} });
  const 敌步 = 单挑.战报.find(步 => 步.行动者 === '对手');
  assert.equal(敌步.判定, '成功');
  assert.ok(敌步.伤害 > 0);
  assert.equal(敌步.反伤, 9, '反伤以实际扣血为基数，单次不超过防御方标准生命 8%');
  assert.equal(乙.能力池.生命, 100 - 敌步.反伤);

  const 被盾吸收 = battle.结算单挑(人(), 敌(), 守, () => 70, [攻击],
    { 主角: { 护盾: 0 }, 对手: {}, 护盾: { 主角: 120, 对手: 0 } });
  const 吸收步 = 被盾吸收.战报.find(步 => 步.行动者 === '对手');
  assert.equal(吸收步.伤害, 0);
  assert.equal(吸收步.反伤, undefined, '护盾完全吸收时没有实际生命损失，不触发反伤');
  const 保存 = structuredClone(末层());
  保存.战斗.状态 = 单挑.状态;
  保存.战斗.战报 = 单挑.战报;
  assert.equal(Schema.parse(保存).战斗.战报.find(步 => 步.行动者 === '对手').反伤, 9);
});

test('回潮只恢复上回合未补回的实际损失，不重复补回也不凭空治疗', async () => {
  const { battle, 聊天, 票据, 末层 } = 模拟();
  await battle.开始战斗(票据(), '人物:对练者');
  const 人 = () => battle.读取战斗单位('陆知行', 末层().人物.陆知行);
  const 敌 = () => battle.读取战斗单位('对练者', 末层().人物.对练者);
  const { 攻击, 防御 } = battle.基础战斗动作;
  const 回潮 = { 名称: '回潮', 类型: '防御', 技能: true, 体力: 0, 灵气: 0, 指定防护: .4, 指定命中: 0, 回溯: true };

  const 甲 = 人(), 乙 = 敌();
  const 首 = battle.结算单挑(甲, 乙, 攻击, () => 70, [攻击], { 主角: {}, 对手: {} });
  assert.equal(首.结果, '交战中');
  assert.equal(甲.能力池.生命, 76);
  assert.equal(乙.能力池.生命, 76);
  assert.equal(JSON.stringify(首.状态.上轮损失), JSON.stringify({ 主角: 24, 对手: 24 }));

  const 次 = battle.结算单挑(甲, 乙, 回潮, () => 70, [防御], 首.状态);
  assert.equal(次.战报[0].回溯, 24);
  assert.equal(甲.能力池.生命, 100);
  assert.equal(JSON.stringify(次.状态.上轮损失), JSON.stringify({ 主角: 0, 对手: 0 }), '上次损失只能回溯一次，本回合结束时被新的净损失替换');

  const 丙 = 人(), 丁 = 敌();
  丙.能力池.生命 = 70;
  const 已补回 = { ...回潮, 治疗: .1 };
  const 未补回 = battle.结算单挑(丙, 丁, 已补回, () => 70, [防御],
    { 主角: {}, 对手: {}, 连续防御: { 主角: 0, 对手: 0 }, 上轮损失: { 主角: 30, 对手: 0 } });
  assert.equal(未补回.战报[0].治疗, 10);
  assert.equal(未补回.战报[0].回溯, 15, '本次治疗已补回的 10 点不得再次回溯，总额最多恢复 25 点');
  assert.equal(丙.能力池.生命, 95);

  const 戊 = 人(), 己 = 敌();
  戊.能力池.生命 = 80;
  const 先治疗 = { 名称: '调息', 类型: '恢复', 技能: false, 体力: 0, 灵气: 0, 治疗: .1, 回复体力: 0, 回复灵气: 0, 指定命中: 0 };
  const 首轮 = battle.结算单挑(戊, 己, 先治疗, () => 70, [攻击], { 主角: {}, 对手: {} });
  assert.equal(首轮.战报[0].治疗, 10);
  assert.equal(首轮.战报[1].伤害, 24);
  assert.equal(戊.能力池.生命, 66);
  assert.equal(首轮.状态.上轮损失.主角, 14, '起始 80 点，先回复 10 再损失 24，净损失 14');
  const 无可回 = battle.结算单挑(人(), 敌(), 回潮, () => 70, [防御]);
  assert.equal(无可回.战报[0].回溯, undefined);
  assert.equal(无可回.状态.上轮损失.主角, 0);

  const 留档 = structuredClone(末层());
  留档.战斗.状态 = { ...次.状态, 上轮损失: { 主角: 3, 对手: 0 } };
  留档.战斗.战报 = [次.战报[0]];
  const 读回 = Schema.parse(留档);
  assert.equal(JSON.stringify(读回.战斗.状态.上轮损失), JSON.stringify({ 主角: 3, 对手: 0 }));
  assert.equal(读回.战斗.战报[0].回溯, 24);
});
