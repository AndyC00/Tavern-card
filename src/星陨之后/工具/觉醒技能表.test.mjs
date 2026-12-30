import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempDisposableSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { 导出觉醒技能参数表, 技能表阶位 } from '../共用/觉醒技能表.ts';
import { 计算觉醒技能, 比较觉醒技能变化, 觉醒技能变化摘要, 觉醒技能成长摘要, 觉醒技能战斗报价, 读取觉醒技能目录, 读取传承技能目录 } from '../共用/觉醒技能.ts';

test('参数表从正式目录导出全部技能十一阶报价，锁定阶位为空且与构件预览同步', t => {
  const 表 = 导出觉醒技能参数表();
  const 目录 = 读取觉醒技能目录();
  assert.equal(表.版本, 1);
  assert.equal(表.条目.length, 目录.length);
  assert.equal(表.条目.length, 80);
  assert.deepEqual(表.条目.map(项 => 项.编号), 目录.map(项 => 项.编号));
  assert.equal(new Set(表.条目.map(项 => 项.编号)).size, 80);
  assert.equal(new Set(表.条目.map(项 => 项.系)).size, 13);
  assert.deepEqual(表.敌种.map(组 => 组.物种), ['人类', '丧尸', '异兽', '其他']);
  assert.equal(new Set(表.敌种.flatMap(组 => 组.技能.map(招式 => 招式.编号))).size, 11);
  assert.equal(表.敌种.every(组 => 组.技能.every(招式 => 招式.体力 > 0)), true);
  for (const 项 of 表.条目) {
    assert.deepEqual(项.进化, 目录.find(原 => 原.编号 === 项.编号).进化.map(原 => ({ ...原, 加成: { ...原.加成 } })));
    assert.deepEqual(项.阶位.map(档 => 档.阶位), [...技能表阶位]);
    const 定义 = 目录.find(原 => 原.编号 === 项.编号);
    assert.equal(项.名称, 定义.名称);
    assert.equal(项.说明, 定义.说明);
    assert.equal(项.特性, 定义.特性);
    const 可用 = 项.阶位.filter(档 => 档.已解锁);
    assert.equal(可用.length, 11 - 定义.解锁 + 1);
    assert.equal(可用[0].阶位, 定义.解锁);
    assert.equal(可用[0].参数.体力, 计算觉醒技能(定义, 定义.解锁).体力);
    assert.equal(可用.at(-1).参数.灵气, 计算觉醒技能(定义, 11).灵气);
    for (const 档 of 项.阶位.filter(档 => !档.已解锁)) assert.equal(档.参数, null);
  }
  const 火球 = 表.条目.find(项 => 项.编号 === 'fire.ball').阶位[0].参数;
  assert.deepEqual(火球, {
    体力: 5, 灵气: 8, 伤害基点: 3000, 指定伤害: 0.3, 指定防护: 0, 指定命中: 0, 治疗: 0, 破甲: 0, 护盾: 0, 反伤: 0,
    吸血: 0, 自损: 0, 返还灵气: 0, 返还体力: 0, 附加: '灼烧', 附加层: 1, 回复体力: 0, 回复灵气: 0,
  });
  const 火球进化 = 表.条目.find(项 => 项.编号 === 'fire.ball').进化;
  assert.deepEqual(火球进化, [{ 编号: 'fire.ball.inferno', 阶位: 3, 名称: '余烬入骨',
    说明: '火球沿护甲缝隙深入，命中后汲取相当于伤害 6% 的生命。', 加成: { 吸血: .06 } }]);
  assert.equal(表.条目.find(项 => 项.编号 === 'fire.ball').阶位[1].参数.吸血, 0);
  assert.equal(表.条目.find(项 => 项.编号 === 'fire.ball').阶位[2].参数.吸血, .06);
  const 回澜 = 表.条目.find(项 => 项.编号 === 'water.bubble').阶位[7];
  assert.equal(回澜.阶位, 8);
  assert.ok(回澜.参数.指定防护 > 0 && 回澜.参数.治疗 > 0 && 回澜.参数.指定伤害 === 0);
  const 止血 = 表.条目.find(项 => 项.编号 === 'heal.close').阶位[0].参数;
  assert.ok(止血.治疗 > 0 && 止血.回复体力 > 0 && 止血.回复灵气 > 0 && 止血.指定伤害 === 0);
  const 临时目录 = mkdtempDisposableSync(join(tmpdir(), 'starfall-skills-'));
  t.after(临时目录.remove);
  const 导出 = spawnSync(process.execPath, [fileURLToPath(new URL('./导出觉醒技能参数表.mjs', import.meta.url)), 临时目录.path], { encoding: 'utf8' });
  assert.equal(导出.status, 0, 导出.stderr);
  const 落盘 = JSON.parse(readFileSync(join(临时目录.path, '觉醒技能参数表.json'), 'utf8'));
  assert.deepEqual(落盘, JSON.parse(JSON.stringify(表)), '实际导出必须与正式目录及报价一致');
  const 文档 = readFileSync(join(临时目录.path, '觉醒技能参数表.md'), 'utf8');
  for (const 项 of 表.条目) assert.ok(文档.includes(`| ${项.编号} | ${项.名称} |`));
});

test('参数表不借用锁定技能报价且攻击数值随阶位实际改变', () => {
  const 目录 = 读取觉醒技能目录();
  const 火球 = 目录.find(项 => 项.编号 === 'fire.ball');
  assert.equal(觉醒技能战斗报价({ ...计算觉醒技能(火球, 1), 已解锁: false }), undefined);
  const 一阶 = 导出觉醒技能参数表().条目.find(项 => 项.编号 === 火球.编号).阶位[0].参数;
  const 十一阶 = 导出觉醒技能参数表().条目.find(项 => 项.编号 === 火球.编号).阶位[10].参数;
  assert.ok(十一阶.指定伤害 > 一阶.指定伤害 && 十一阶.体力 > 一阶.体力 && 十一阶.灵气 > 一阶.灵气);
  assert.ok(十一阶.附加层 > 一阶.附加层);
  for (const 项 of 导出觉醒技能参数表().条目) {
    if (项.系 === '欲') assert.ok(项.阶位[10].参数.灵气 > 项.阶位[9].参数.灵气);
    else assert.deepEqual(项.阶位[10].参数, 项.阶位[9].参数, '普通系十一阶投影封顶十阶');
  }
});

test('八阶燎原天火用整数基点显式成长伤害与标准池消耗', () => {
  const 定义 = 读取觉醒技能目录().find(项 => 项.编号 === 'fire.wildfire');
  const 八阶 = 计算觉醒技能(定义, 8);
  assert.deepEqual([八阶.伤害基点, 八阶.体力, 八阶.灵气], [3850, 14, 27]);
  assert.equal(八阶.伤害, .385);
  assert.deepEqual([八阶.自损, 八阶.附加层, 八阶.附加], [.04, 2, '灼烧']);
  const 十阶 = 计算觉醒技能(定义, 10);
  assert.deepEqual([十阶.伤害基点, 十阶.体力, 十阶.灵气], [3990, 16, 33]);
  assert.equal(觉醒技能战斗报价(八阶).伤害基点, 3850);
});

test('水系三招使用显式整数伤害基点与标准池费用，保留解锁和进化边界', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 伤害基点, 命中] of [[1, 4, 4, 2800, 7], [4, 5, 5, 2890, 10], [10, 8, 9, 3070, 16]]) {
    const 箭 = 报价('water.arrow', 阶位);
    assert.deepEqual([箭.体力, 箭.灵气, 箭.伤害基点, 箭.指定命中], [体力, 灵气, 伤害基点, 命中]);
    assert.equal(箭.指定伤害, 伤害基点 / 10000);
  }
  assert.equal(报价('water.arrow', 5).吸血, .06, '显式整数改造不能丢掉五阶进化吸血');
  assert.equal(报价('water.pierce', 1), undefined);
  for (const [阶位, 体力, 灵气, 伤害基点, 命中] of [[4, 8, 9, 3000, 8], [10, 14, 17, 3180, 14]]) {
    const 招 = 报价('water.pierce', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.破甲, 招.附加], [体力, 灵气, 伤害基点, 命中, .30, '潮湿']);
  }
  assert.equal(报价('water.tsunami', 6), undefined);
  for (const [阶位, 体力, 灵气, 伤害基点, 命中] of [[8, 11, 18, 3500, 8], [10, 14, 22, 3600, 10]]) {
    const 招 = 报价('water.tsunami', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加], [体力, 灵气, 伤害基点, 命中, '潮湿']);
  }
});

test('水系三支援招使用整数防护和治疗基点，保留迟滞、再生与返还进化', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  assert.equal(报价('water.ripple', 1), undefined);
  for (const [阶位, 体力, 灵气, 基点, 防护] of [[2, 5, 5, 3000, .30], [4, 6, 7, 3340, .334], [10, 11, 12, 4360, .436]]) {
    const 招 = 报价('water.ripple', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.附加], [体力, 灵气, 防护, '迟滞']);
    assert.equal(计算觉醒技能(目录.find(项 => 项.编号 === 'water.ripple'), 阶位).防护基点, 基点);
  }
  assert.equal(报价('water.bubble', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点, 防护] of [[6, 9, 13, 4200, .42], [8, 11, 16, 4540, .454], [10, 14, 19, 4880, .488]]) {
    const 招 = 报价('water.bubble', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.治疗], [体力, 灵气, 防护, .05]);
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 'water.bubble'), 阶位);
    assert.deepEqual([技能.防护基点, 技能.治疗基点], [基点, 500]);
  }
  assert.equal(报价('water.bubble', 6).返还灵气, 0);
  assert.equal(报价('water.bubble', 8).返还灵气, .2);
  assert.equal(报价('water.dew', 9), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[10, 10, 19, 1900], [11, 10, 19, 1900]]) {
    const 招 = 报价('water.dew', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗, 招.附加], [体力, 灵气, .19, '再生']);
    assert.equal(计算觉醒技能(目录.find(项 => 项.编号 === 'water.dew'), 阶位).治疗基点, 基点);
  }
});

test('火系三支援招使用整数防护和治疗基点，保留灼烧成长与再生', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  assert.equal(报价('fire.flameguard', 1), undefined);
  for (const [阶位, 体力, 灵气, 基点, 防护] of [[2, 6, 5, 3000, .30], [4, 7, 7, 3340, .334], [5, 8, 7, 3510, .351], [10, 12, 12, 4360, .436]]) {
    const 招 = 报价('fire.flameguard', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.附加], [体力, 灵气, 防护, '灼烧']);
    assert.equal(计算觉醒技能(目录.find(项 => 项.编号 === 'fire.flameguard'), 阶位).防护基点, 基点);
  }
  assert.equal(报价('fire.flameguard', 4).附加层, 1);
  assert.equal(报价('fire.flameguard', 5).附加层, 2);
  assert.equal(报价('fire.wall', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点, 防护, 层] of [[6, 10, 14, 4200, .42, 1], [8, 12, 17, 4540, .454, 1], [10, 15, 20, 4880, .488, 2]]) {
    const 招 = 报价('fire.wall', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.附加, 招.附加层], [体力, 灵气, 防护, '灼烧', 层]);
    assert.equal(计算觉醒技能(目录.find(项 => 项.编号 === 'fire.wall'), 阶位).防护基点, 基点);
  }
  assert.equal(报价('fire.ember', 9), undefined);
  for (const [阶位, 体力, 灵气, 基点, 治疗] of [[10, 10, 20, 1800, .18], [11, 10, 20, 1800, .18]]) {
    const 招 = 报价('fire.ember', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗, 招.附加], [体力, 灵气, 治疗, '再生']);
    assert.equal(计算觉醒技能(目录.find(项 => 项.编号 === 'fire.ember'), 阶位).治疗基点, 基点);
  }
});

test('冰系六招使用整数伤害、防护、治疗基点与标准池费用，保留寒冷和解锁进化', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层, 破甲] of [[1, 4, 4, 2600, 6, 1, .20], [4, 6, 6, 2690, 9, 1, .20], [10, 10, 10, 2870, 15, 3, .20]]) {
    const 招 = 报价('ice.shard', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.破甲, 招.附加], [体力, 灵气, 基点, 命中, 层, 破甲, '寒冷']);
  }
  assert.equal(报价('ice.armor', 1), undefined);
  for (const [阶位, 体力, 灵气, 基点, 层] of [[2, 6, 5, 3000, 1], [5, 8, 7, 3510, 1], [10, 12, 12, 4360, 3]]) {
    const 招 = 报价('ice.armor', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.附加层, 招.附加], [体力, 灵气, 基点 / 10000, 层, '寒冷']);
  }
  assert.equal(报价('ice.lance', 3), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[4, 8, 11, 3100, 7, 1], [10, 14, 19, 3280, 13, 2]]) {
    const 招 = 报价('ice.lance', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.破甲, 招.附加], [体力, 灵气, 基点, 命中, 层, .45, '寒冷']);
  }
  assert.equal(报价('ice.mirror', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点, 层] of [[6, 10, 12, 4200, 1], [8, 12, 15, 4540, 2], [10, 15, 18, 4880, 3]]) {
    const 招 = 报价('ice.mirror', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.附加层, 招.附加], [体力, 灵气, 基点 / 10000, 层, '寒冷']);
  }
  assert.equal(报价('ice.storm', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8, 12, 18, 3500, 9, 2], [10, 15, 22, 3610, 11, 2]]) {
    const 招 = 报价('ice.storm', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '寒冷']);
  }
  assert.equal(报价('ice.thaw', 9), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[10, 10, 19, 1900], [11, 10, 19, 1900]]) {
    const 招 = 报价('ice.thaw', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗, 招.附加], [体力, 灵气, 基点 / 10000, '再生']);
  }
});

test('雷系六招使用整数基点与标准池费用，保留破绽、反伤和雷场进化', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1, 4, 4, 2700, 8, 1], [4, 6, 6, 2790, 11, 1], [10, 10, 10, 2970, 17, 3]]) {
    const 招 = 报价('thunder.arc', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
  }
  assert.equal(报价('thunder.step', 1), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[2, 5, 5, 3000], [5, 7, 7, 3510], [10, 11, 12, 4360]]) {
    const 招 = 报价('thunder.step', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.返还灵气], [体力, 灵气, 基点 / 10000, .15]);
  }
  assert.equal(报价('thunder.lance', 3), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[4, 8, 11, 3100, 9, 1], [10, 14, 19, 3280, 15, 2]]) {
    const 招 = 报价('thunder.lance', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.破甲, 招.附加], [体力, 灵气, 基点, 命中, 层, .35, '破绽']);
  }
  assert.equal(报价('thunder.field', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点, 反伤, 层] of [[6, 10, 12, 4200, .12, 1], [8, 12, 15, 4540, .13, 2], [10, 15, 18, 4880, .14, 3]]) {
    const 招 = 报价('thunder.field', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.反伤, 招.附加层, 招.附加], [体力, 灵气, 基点 / 10000, 反伤, 层, '破绽']);
  }
  assert.equal(报价('thunder.judge', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8, 14, 19, 3700, 8, 2], [10, 16, 24, 3810, 10, 2]]) {
    const 招 = 报价('thunder.judge', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
  }
  assert.equal(报价('thunder.charge', 9), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[10, 10, 19, 1800], [11, 10, 19, 1800]]) {
    const 招 = 报价('thunder.charge', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗, 招.附加], [体力, 灵气, 基点 / 10000, '再生']);
  }
});

test('风系六招使用整数基点与标准池费用，保留迟滞、返灵和风障进化', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1, 4, 4, 2600, 10, 1], [4, 5, 5, 2690, 13, 1], [10, 8, 9, 2870, 19, 3]]) {
    const 招 = 报价('wind.blade', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '迟滞']);
  }
  assert.equal(报价('wind.guard', 1), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[2, 5, 4, 3000], [5, 6, 6, 3510], [10, 10, 9, 4360]]) {
    const 招 = 报价('wind.guard', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.返还体力], [体力, 灵气, 基点 / 10000, .15]);
  }
  assert.equal(报价('wind.gale', 3), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[4, 7, 8, 3000, 11, 1], [10, 12, 14, 3180, 17, 2]]) {
    const 招 = 报价('wind.gale', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '迟滞']);
  }
  assert.equal(报价('wind.whirl', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点, 返灵, 层] of [[6, 9, 12, 4200, .15, 1], [8, 10, 15, 4540, .30, 1], [10, 12, 18, 4880, .30, 2]]) {
    const 招 = 报价('wind.whirl', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.返还灵气, 招.附加层], [体力, 灵气, 基点 / 10000, 返灵, 层]);
  }
  assert.equal(报价('wind.fall', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8, 11, 18, 3500, 9, 2], [10, 14, 22, 3610, 11, 2]]) {
    const 招 = 报价('wind.fall', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '迟滞']);
  }
  assert.equal(报价('wind.eye', 9), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[10, 10, 19, 1800], [11, 10, 19, 1800]]) {
    const 招 = 报价('wind.eye', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗, 招.附加], [体力, 灵气, 基点 / 10000, '再生']);
  }
});

test('土系六招使用整数基点与标准池费用，保留护盾、破防和磐石壁进化', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1, 5, 4, 2700, 4, 1], [4, 6, 5, 2790, 7, 1], [10, 11, 9, 2970, 13, 3]]) {
    const 招 = 报价('earth.fist', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
    assert.equal(招.破甲, .20);
  }
  assert.equal(报价('earth.skin', 1), undefined);
  for (const [阶位, 体力, 灵气, 基点, 护盾] of [[2, 6, 5, 3000, .10], [5, 8, 7, 3510, .13], [10, 12, 12, 4360, .18]]) {
    const 招 = 报价('earth.skin', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.护盾], [体力, 灵气, 基点 / 10000, 护盾]);
  }
  assert.equal(报价('earth.spike', 3), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[4, 8, 9, 3100, 6, 1], [10, 14, 17, 3280, 12, 2]]) {
    const 招 = 报价('earth.spike', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
    assert.equal(招.破甲, .40);
  }
  assert.equal(报价('earth.wall', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点, 返体, 层] of [[6, 9, 11, 4200, .12, 1], [8, 11, 14, 4540, .24, 1], [10, 14, 17, 4880, .24, 2]]) {
    const 招 = 报价('earth.wall', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.返还体力, 招.附加层], [体力, 灵气, 基点 / 10000, 返体, 层]);
  }
  assert.equal(报价('earth.quake', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8, 14, 18, 3500, 5, 2], [10, 16, 22, 3610, 7, 2]]) {
    const 招 = 报价('earth.quake', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
    assert.equal(招.破甲, .25);
  }
  assert.equal(报价('earth.rest', 9), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[10, 10, 19, 1800], [11, 10, 19, 1800]]) {
    const 招 = 报价('earth.rest', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗, 招.附加], [体力, 灵气, 基点 / 10000, '再生']);
  }
});

test('全元素六招使用整数基点与标准池费用，保留破绽、返灵和棱光障进化', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1, 4, 4, 2600, 6, 1], [4, 6, 5, 2690, 9, 1], [10, 10, 9, 2870, 15, 3]]) {
    const 招 = 报价('all.spark', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
    assert.equal(招.破甲, .15);
  }
  assert.equal(报价('all.adapt', 1), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[2, 5, 5, 3000], [5, 7, 7, 3510], [10, 11, 12, 4360]]) {
    const 招 = 报价('all.adapt', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.返还灵气], [体力, 灵气, 基点 / 10000, .12]);
  }
  assert.equal(报价('all.lance', 3), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[4, 7, 9, 3000, 8, 1], [10, 12, 15, 3180, 14, 2]]) {
    const 招 = 报价('all.lance', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
    assert.equal(招.破甲, .35);
  }
  assert.equal(报价('all.prism', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点, 返灵] of [[6, 9, 12, 4200, 0], [8, 11, 15, 4540, .15], [10, 14, 18, 4880, .15]]) {
    const 招 = 报价('all.prism', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护, 招.治疗, 招.返还灵气], [体力, 灵气, 基点 / 10000, .05, 返灵]);
  }
  assert.equal(报价('all.burst', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8, 12, 20, 3500, 8, 2], [10, 15, 24, 3610, 10, 2]]) {
    const 招 = 报价('all.burst', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加], [体力, 灵气, 基点, 命中, 层, '破绽']);
    assert.equal(招.破甲, .20);
  }
  assert.equal(报价('all.harmony', 9), undefined);
  for (const 阶位 of [10, 11]) {
    const 招 = 报价('all.harmony', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗, 招.附加], [10, 20, .18, '再生']);
  }
});

test('空间五招使用整数基点与标准池费用，保留标记、破甲和错位壁障额外灵气', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1, 4, 4, 2500, 10, 1], [4, 6, 5, 2590, 13, 1], [10, 10, 9, 2770, 19, 3]]) {
    const 招 = 报价('space.step', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加, 招.空间标记], [体力, 灵气, 基点, 命中, 层, '破绽', 1]);
  }
  for (const [阶位, 体力, 灵气, 基点, 命中, 层, 破甲] of [[4, 8, 8, 3200, 10, 1, .60], [7, 10, 11, 3305, 13, 1, .85], [10, 14, 14, 3410, 16, 2, .85]]) {
    const 招 = 报价('space.cut', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加, 招.空间标记, 招.破甲], [体力, 灵气, 基点, 命中, 层, '破绽', 1, 破甲]);
  }
  assert.equal(报价('space.barrier', 5), undefined);
  for (const [阶位, 体力, 灵气, 基点] of [[6, 10, 15, 4200], [10, 15, 21, 4880]]) {
    const 招 = 报价('space.barrier', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.指定防护], [体力, 灵气, 基点 / 10000]);
  }
  assert.equal(报价('space.rift', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8, 12, 18, 3500, 12, 2], [10, 15, 22, 3610, 14, 2]]) {
    const 招 = 报价('space.rift', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.附加, 招.空间标记], [体力, 灵气, 基点, 命中, 层, '破绽', 1]);
    assert.equal(招.破甲, .50);
  }
  assert.equal(报价('space.breath', 9), undefined);
  for (const 阶位 of [10, 11]) {
    const 招 = 报价('space.breath', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.治疗], [10, 20, .16]);
  }
});

test('时间五招使用整数基点与标准池费用，保留迟滞、回溯、返灵和八阶治疗', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1, 4, 4, 2500, 12, 1], [4, 6, 5, 2590, 15, 1], [10, 10, 9, 2770, 21, 3]]) {
    const 招 = 报价('time.tempo', 阶位);
    assert.deepEqual([招.体力, 招.灵气, 招.伤害基点, 招.指定命中, 招.附加层, 招.返还灵气], [体力, 灵气, 基点, 命中, 层, .20]);
  }
  assert.equal(报价('time.slowblade', 3), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[4, 7, 9, 3000, 12, 1], [10, 12, 15, 3210, 18, 2]]) {
    const 招 = 报价('time.slowblade', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.附加层,招.附加], [体力,灵气,基点,命中,层,'迟滞']);
  }
  assert.equal(报价('time.return', 5), undefined);
  for (const [阶位, 体力, 灵气, 防护, 治疗] of [[6,10,12,.42,0],[7,11,13,.437,0],[8,12,15,.454,.06],[10,15,18,.488,.06]]) {
    const 招 = 报价('time.return', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.治疗,招.返还灵气,招.回溯], [体力,灵气,防护,治疗,.20,true]);
  }
  assert.equal(报价('time.cut', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8,14,23,3800,8,2],[10,16,28,3930,10,2]]) {
    const 招 = 报价('time.cut', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.附加层,招.附加], [体力,灵气,基点,命中,层,'迟滞']);
  }
  assert.equal(报价('time.long', 9), undefined);
  for (const 阶位 of [10, 11]) {
    const 招 = 报价('time.long', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.治疗], [12,23,.18]);
  }
});

test('精神五招使用整数基点与标准池费用，保留吸血、自损、反伤和澄心恢复', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1, 3, 6, 2500, 10, 1], [3, 4, 7, 2560, 12, 1], [10, 7, 14, 2770, 19, 3]]) {
    const 招 = 报价('mind.sting', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.附加层], [体力,灵气,基点,命中,层]);
    assert.equal(招.吸血, 0);
  }
  assert.equal(报价('mind.press', 3), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[4,7,9,2750,8,1],[10,12,15,2960,14,2]]) {
    const 招 = 报价('mind.press', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.附加层,招.吸血,招.自损,招.附加], [体力,灵气,基点,命中,层,.18,.01,'破绽']);
  }
  assert.equal(报价('mind.barrier', 5), undefined);
  for (const [阶位, 体力, 灵气, 防护, 反伤] of [[6,9,12,.42,0],[8,11,15,.454,.08],[10,14,18,.488,.08]]) {
    const 招 = 报价('mind.barrier', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.反伤], [体力,灵气,防护,反伤]);
  }
  assert.equal(报价('mind.storm', 7), undefined);
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[8,11,19,3000,10,2],[10,14,23,3090,12,2]]) {
    const 招 = 报价('mind.storm', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.附加层,招.吸血,招.附加], [体力,灵气,基点,命中,层,.12,'破绽']);
  }
  assert.equal(报价('mind.calm', 9), undefined);
  const 澄心 = 报价('mind.calm', 10);
  assert.deepEqual([澄心.体力,澄心.灵气,澄心.治疗,澄心.回复体力,澄心.回复灵气], [10,20,.19,.08,.04]);
});

test('治愈七招按阶解锁，费用、治疗、防护和伤害均随阶位增长', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => 觉醒技能战斗报价(计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位));
  for (const [编号, 阶位] of [['heal.cleanse',1],['heal.bloom',3],['heal.guard',5],['heal.renew',7],['heal.cycle',9]]) {
    assert.equal(报价(编号, 阶位), undefined);
  }
  for (const [阶位, 体力, 灵气, 治疗, 层] of [[1,4,4,.11,1],[4,6,6,.137,1],[8,8,9,.173,2],[10,10,10,.191,3]]) {
    const 招 = 报价('heal.close', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.治疗,招.附加层,招.附加], [体力,灵气,治疗,层,'再生']);
  }
  for (const [阶位, 体力, 灵气, 基点, 命中, 吸血, 层] of [[1,4,6,2300,8,.10,1],[4,5,9,2435,11,.10,1],[10,8,15,2705,17,.10,3]]) {
    const 招 = 报价('heal.drain', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定伤害,招.指定命中,招.吸血,招.附加层], [体力,灵气,基点,基点/10000,命中,吸血,层]);
  }
  for (const [阶位, 体力, 灵气, 防护] of [[2,6,5,.30],[10,12,10,.436]]) {
    const 招 = 报价('heal.cleanse', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.治疗], [体力,灵气,防护,.05]);
  }
  for (const [阶位, 体力, 灵气, 治疗] of [[4,7,10,.22],[10,12,18,.238]]) {
    const 招 = 报价('heal.bloom', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.治疗,招.连携.前置,招.连携.治疗], [体力,灵气,治疗,'heal.close',.04]);
  }
  for (const [阶位, 体力, 灵气, 防护, 护盾] of [[6,10,12,.42,0],[8,12,15,.454,.08],[10,15,18,.488,.08]]) {
    const 招 = 报价('heal.guard', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.护盾], [体力,灵气,防护,护盾]);
  }
  for (const [阶位, 体力, 灵气, 治疗] of [[8,10,17,.24],[10,12,20,.246]]) {
    const 招 = 报价('heal.renew', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.治疗,招.附加], [体力,灵气,治疗,'再生']);
  }
  const 回环 = 报价('heal.cycle', 10);
  assert.deepEqual([回环.体力,回环.灵气,回环.治疗,回环.回复体力,回环.回复灵气], [10,23,.25,.08,.04]);
});

test('强化六招按阶解锁，以标准池体力报价并保留返体与破绽', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => 觉醒技能战斗报价(计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位));
  for (const [编号, 阶位] of [['body.iron',1],['body.dash',3],['body.titan',5],['body.wall',7],['body.steady',9]]) {
    assert.equal(报价(编号, 阶位), undefined);
  }
  for (const [阶位, 体力, 伤害, 命中, 层] of [[1,9,2600,4,1],[4,12,2690,7,1],[8,18,2810,11,2],[10,22,2870,13,3]]) {
    const 招 = 报价('body.fist', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定伤害,招.指定命中,招.附加层], [体力,0,伤害,伤害/10000,命中,层]);
  }
  for (const [阶位, 体力, 防护] of [[2,10,.30],[6,15,.368],[10,22,.436]]) {
    const 招 = 报价('body.iron', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护], [体力,0,防护]);
  }
  for (const [阶位, 体力, 灵气, 伤害, 命中, 层] of [[4,12,3,2900,11,1],[8,18,5,3040,15,2],[10,22,5,3110,17,2]]) {
    const 招 = 报价('body.dash', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.附加层,招.附加], [体力,灵气,伤害,命中,层,'破绽']);
  }
  for (const [阶位, 体力, 灵气, 防护, 返还] of [[6,15,2,.42,.15],[8,18,3,.454,.30],[10,22,3,.488,.30]]) {
    const 招 = 报价('body.titan', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.返还体力], [体力,灵气,防护,返还]);
  }
  for (const [阶位, 体力, 灵气, 伤害, 命中] of [[8,22,6,3500,6],[10,27,7,3610,8]]) {
    const 招 = 报价('body.wall', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.破甲,招.附加层,招.附加], [体力,灵气,伤害,命中,.30,2,'破绽']);
  }
  const 身 = 报价('body.steady', 10);
  assert.deepEqual([身.体力,身.灵气,身.治疗,身.回复体力,身.回复灵气], [27,7,.18,.08,.04]);
});

test('欲系六招按阶解锁并使用标准池单价，保留汲取、自损、迟滞与回梦恢复', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => 觉醒技能战斗报价(计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位));
  for (const [编号, 阶位] of [['desire.veil',1],['desire.erode',3],['desire.shroud',5],['desire.breath',7],['desire.dream',9]]) {
    assert.equal(报价(编号, 阶位), undefined);
  }
  for (const [阶位, 体力, 灵气, 伤害, 命中, 层] of [[1,4,4,1800,6,1],[4,6,6,1890,9,1],[10,10,10,2070,15,3],[11,11,12,2100,16,3]]) {
    const 招 = 报价('desire.pull', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.吸血,招.自损,招.附加层], [体力,灵气,伤害,命中,.15,.01,层]);
  }
  for (const [阶位, 体力, 灵气, 防护] of [[2,5,5,.28],[6,8,7,.352],[10,11,10,.424]]) {
    const 招 = 报价('desire.veil', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护], [体力,灵气,防护]);
  }
  for (const [阶位, 体力, 灵气, 伤害, 命中, 层] of [[4,7,8,2600,8,1],[6,9,10,2660,10,1],[10,12,14,2780,14,2]]) {
    const 招 = 报价('desire.erode', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.吸血,招.附加层,招.附加], [体力,灵气,伤害,命中,.08,层,'迟滞']);
  }
  for (const [阶位, 体力, 灵气, 防护, 层, 附加] of [[6,10,11,.40,1,undefined],[8,12,14,.436,2,'再生'],[10,15,17,.472,3,'再生']]) {
    const 招 = 报价('desire.shroud', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.治疗,招.附加层,招.附加], [体力,灵气,防护,.05,层,附加]);
  }
  for (const [阶位, 体力, 灵气, 伤害, 命中, 层] of [[8,11,16,3500,10,2],[10,14,20,3600,12,2]]) {
    const 招 = 报价('desire.breath', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.返还灵气,招.附加层,招.附加], [体力,灵气,伤害,命中,.15,层,'迟滞']);
  }
  for (const [阶位, 体力, 灵气, 治疗, 回复体力] of [[10,10,18,.22,.08],[11,11,20,.223,.086]]) {
    const 招 = 报价('desire.dream', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.治疗,招.回复体力,招.回复灵气], [体力,灵气,治疗,回复体力,.04]);
  }
});

test('双生四招使用标准池费用与整数基点，保留双主专属门槛、破甲和附加层成长', () => {
  const 目录 = 读取觉醒技能目录();
  const 报价 = (编号, 阶位) => {
    const 技能 = 计算觉醒技能(目录.find(项 => 项.编号 === 编号), 阶位);
    return 技能.已解锁 ? 觉醒技能战斗报价(技能) : undefined;
  };
  for (const [编号, 阶位] of [['spaceall.riftfire',2],['spaceall.storm',4],['spaceall.cage',6],['spaceall.catastrophe',8]]) {
    assert.equal(报价(编号, 阶位), undefined);
  }
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[3,7,10,2400,8,2],[5,9,12,2640,10,2],[10,14,20,3240,15,3]]) {
    const 招 = 报价('spaceall.riftfire', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.指定伤害,招.破甲,招.附加层,招.附加],
      [体力,灵气,基点,命中,基点/10000,.45,层,'灼烧']);
  }
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[5,10,14,2700,9,2],[10,16,23,3300,14,3]]) {
    const 招 = 报价('spaceall.storm', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.破甲,招.附加层,招.附加],
      [体力,灵气,基点,命中,.40,层,'破绽']);
  }
  for (const [阶位, 体力, 灵气, 基点] of [[7,11,17,4500],[10,15,23,4950]]) {
    const 招 = 报价('spaceall.cage', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.指定命中,招.返还灵气,招.附加层,招.附加],
      [体力,灵气,基点/10000,0,.10,2,'迟滞']);
  }
  for (const [阶位, 体力, 灵气, 基点, 命中] of [[9,14,28,3400,8],[10,15,30,3520,9]]) {
    const 招 = 报价('spaceall.catastrophe', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.破甲,招.吸血,招.自损,招.附加层,招.附加],
      [体力,灵气,基点,命中,.55,.10,.03,2,'灼烧']);
  }
});

test('传承两招按整数基点成长，保留锁定、燃血自损与敛息诀功法要求', () => {
  const 目录 = 读取传承技能目录();
  const 定义 = 编号 => 目录.find(项 => 项.编号 === 编号);
  const 报价 = (编号, 阶位) => 觉醒技能战斗报价(计算觉醒技能(定义(编号), 阶位));
  assert.equal(觉醒技能战斗报价(计算觉醒技能(定义('legacy.bloodburn'), 1, false)), undefined);
  assert.equal(觉醒技能战斗报价(计算觉醒技能(定义('legacy.breath'), 1, false)), undefined);
  assert.equal(定义('legacy.bloodburn').传承类型, '秘法');
  assert.equal(定义('legacy.breath').传承类型, '功法附技');
  assert.equal(定义('legacy.breath').所需功法, '玄息归元功');
  for (const [阶位, 体力, 灵气, 基点, 命中, 层] of [[1,5,4,2500,8,1],[5,8,6,3060,12,2],[10,12,10,3760,17,3]]) {
    const 招 = 报价('legacy.bloodburn', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.伤害基点,招.指定命中,招.吸血,招.自损,招.附加层,招.附加],
      [体力,灵气,基点,命中,.12,.08,层,'灼烧']);
  }
  for (const [阶位, 体力, 灵气, 基点] of [[1,4,5,2400],[5,6,8,2800],[10,10,13,3300]]) {
    const 招 = 报价('legacy.breath', 阶位);
    assert.deepEqual([招.体力,招.灵气,招.指定防护,招.指定命中,招.返还灵气], [体力,灵气,基点/10000,0,.6]);
  }
});

test('凝流箭在五阶获得潮息续锋，进化的吸血只在该阶起进入报价', () => {
  const 定义 = 读取觉醒技能目录().find(项 => 项.编号 === 'water.arrow');
  assert.deepEqual(定义.进化, [{ 编号: 'water.arrow.backflow', 阶位: 5, 名称: '潮息续锋',
    说明: '水膜回收冲击的余势，命中后汲取相当于伤害 6% 的生命。', 加成: { 吸血: .06 } }]);
  const 四阶 = 计算觉醒技能(定义, 4);
  const 五阶 = 计算觉醒技能(定义, 5);
  const 八阶 = 计算觉醒技能(定义, 8);
  assert.equal(觉醒技能战斗报价(四阶).吸血, 0);
  assert.equal(觉醒技能战斗报价(五阶).吸血, .06);
  assert.equal(觉醒技能战斗报价(八阶).吸血, .06);
  assert.deepEqual(五阶.已进化.map(项 => 项.编号), ['water.arrow.backflow']);
  assert.equal(比较觉醒技能变化([四阶], [五阶]).进化.length, 1);
  assert.match(觉醒技能变化摘要(比较觉醒技能变化([四阶], [五阶])), /进化：凝流箭·潮息续锋/);
});

test('治疗技能的体力回复成长进入投影、报价与突破差分', () => {
  const 定义 = 读取觉醒技能目录().find(项 => 项.编号 === 'heal.close');
  const 二阶 = 计算觉醒技能(定义, 2);
  assert.equal(二阶.回复体力, .086);
  assert.equal(二阶.回复灵气, .04);
  assert.equal(二阶.下一阶.回复体力, .012);
  assert.equal(二阶.下一阶.回复灵气, 0);
  assert.equal(觉醒技能战斗报价(二阶).回复体力, .086);
  const 变化 = 比较觉醒技能变化([计算觉醒技能(定义, 1)], [二阶]);
  assert.deepEqual(变化.数值.find(项 => 项.编号 === 'heal.close').效果.回复体力, .006);
  assert.match(觉醒技能变化摘要(变化), /回复体力 \+0\.6%/);
  assert.match(觉醒技能变化摘要({ 新招: [], 进化: [], 数值: [] }), /^$/);
  const 三阶 = 计算觉醒技能(定义, 3);
  assert.match(觉醒技能成长摘要(三阶.下一阶), /体力回复\+0\.6%/);
  assert.equal(三阶.成长摘要, `下一阶${觉醒技能成长摘要(三阶.下一阶)}`);
  assert.equal(计算觉醒技能(定义, 10).成长摘要, undefined, '达到普通系成长上限后不再预告下一阶');
});

test('真实图鉴显示当前异常层数、下一阶成长，锁定或满阶技能不显示成长预告', () => {
  const 上下文 = { esc: 值 => String(值) };
  const 源码 = readFileSync(new URL('../界面/底部状态栏/修炼页.js', import.meta.url), 'utf8');
  runInNewContext(`${源码}\nglobalThis.图鉴测试 = { 觉醒技能图鉴 };`, 上下文);
  const 定义 = 读取觉醒技能目录().find(项 => 项.编号 === 'fire.ball');
  const 满阶定义 = 读取觉醒技能目录().find(项 => 项.编号 === 'fire.ember');
  const 六阶 = 计算觉醒技能(定义, 6), 锁定 = 计算觉醒技能(定义, 6, false), 满阶 = 计算觉醒技能(满阶定义, 10);
  assert.equal(六阶.附加层, 2, '六阶火系攻击应有两层，而不是按八阶解锁规则显示');
  const html = 上下文.图鉴测试.觉醒技能图鉴({ 系: '火', 图鉴: [六阶, 锁定, 满阶], 天赋: [] });
  const 段 = 编号 => html.split(`data-skill-id="${编号}"`)[1].split('</div></div>')[0];
  assert.match(段(定义.编号), /灼烧2层/);
  assert.doesNotMatch(段(定义.编号), /灼烧一层/);
  assert.ok(段(定义.编号).includes(`data-skill-growth>${六阶.成长摘要}<`));
  assert.match(段(定义.编号), /下一阶8阶：/);
  assert.doesNotMatch(段('fire.ember'), /data-skill-growth/);
  assert.equal((html.match(/data-skill-growth/g) || []).length, 1, '锁定与满阶技能不得显示成长预告');
  assert.match(html, /1 阶解锁 · 未解锁/);
});

test('人物世界书不再要求模型生成自由技能、旧成长路线或额外能力', () => {
  const 目录 = new URL('../世界书/人物/', import.meta.url);
  const 文件 = readdirSync(目录, { recursive: true }).filter(路径 => 路径.endsWith('.yaml'));
  assert.ok(文件.length > 0);
  for (const 路径 of 文件) {
    const 文本 = readFileSync(new URL(路径.replaceAll('\\', '/'), 目录), 'utf8');
    assert.doesNotMatch(文本, /技能成长路线|当前阶位、熟练度|以状态与剧情为准|每次突破都会领悟|自由领悟新技能|额外能力/, 路径);
  }
});
