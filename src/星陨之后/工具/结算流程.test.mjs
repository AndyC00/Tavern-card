import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import { Script, runInNewContext } from 'node:vm';
import _ from 'lodash';
import { z } from 'zod';
import { buildCard } from './打包.mjs';
import { packedBottomPrelude, readPackedBottom } from './读取打包界面.mjs';
import { 库存分类 } from '../共用/库存.ts';
import { 读取设施派工, 设施人手比例 } from '../共用/设施派工.ts';
import { BUILDING_ATTACKS } from '../../../qa/星陨之后/model.mjs';
import { 登记NPC删除, 清理NPC变量 } from '../共用/NPC清理.ts';

function 物品系统测试档() {
  const s = 初值({ 当前地点: '青竹', 天数: 2, 时间: '12:00' }, { 名称: '青竹', 总人口: 80, 分工: { 研究员: 10, 工匠: 10 } }, {
    人物: { 陆知行: { 状态: '同行', 位置: '青竹', 实力: { 阶位: 2, 主异能: { 系别ID: 'fire', 品级: 'A' } }, 能力池: { 生命: 20, 生命上限: 120 } } }
  });
  s.聚落.建筑系统 = { 版本: 2, 实例: {}, 工程: {}, 环境: {}, 序号: 0, 回执: {}, 已解锁: [], 最后结算日: 2, 待领产出: {}, 日账: {}, 研究点: 0 };
  for (const [ID, 职] of [['identify', '研究员'], ['workshop', '工匠']]) s.聚落.建筑系统.实例[ID] = {
    ID, 蓝图ID: ID, 名称: ID, 等级: 1, 状态: '完好', 耐久: 100, 投入人手: 2,
    职业派工: { [职]: 2 }, 实际职业人手: { [职]: 2 }, 实际人手: 2, 运行日: 2, 运行状态: '运行',
  };
  return s;
}
function 修复档() {
  const s = 物品系统测试档();
  const 装备 = (分类, 归属, 位置, 耐久, 数量 = 1) => ({ 名称: 分类, 分类, 归属, 位置, 耐久, 数量, 单位: '件', 品质: '蓝', 阶位: 2 });
  s.人物.陆知行.装备 = { 饰品1: '戒' };
  s.人物.队员 = { 状态: '同行', 位置: '青竹', 能力池: { 生命: 60 }, 装备: { 防具: '甲' } };
  s.人物.异地 = { 状态: '同行', 位置: '远山', 装备: { 武器: '弓' } };
  s.物资.库存 = {
    刀: 装备('武器', '陆知行', '随身', 0, 2), 甲: 装备('防具', '队员', '已装备', 35, 2),
    戒: 装备('饰品', '陆知行', '已装备', 99), 枪: 装备('武器', '聚落', '仓库', 80),
    弓: 装备('武器', '异地', '已装备', 20), 包: 装备('空间物品', '陆知行', '随身', 20),
    满: 装备('防具', '聚落', '仓库', 100), 丢: 装备('武器', '陆知行', '遗失', 0),
    料: { 名称: '机件', 分类: '材料', 资源ID: '机件', 数量: 5, 单位: '件', 归属: '聚落', 位置: '仓库' },
  };
  return s;
}

test('工匠坊：三类装备、四种来源，预览只读，部分修复拆单保持穿戴，旧票失效', async () => {
  const 环 = 环境(修复档()); await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑');
  const 视 = () => 服务.查看(环.末状态(), 0);
  const { 票据, 耐久修复 } = 视();
  assert.deepEqual(Array.from(耐久修复.清单, x => x.键).sort(), ['刀','甲','戒','枪'].sort());
  assert.equal(耐久修复.建材, 5);
  const 操作 = { 类型: '耐久修复', 目标: '甲', 份数: 1 };
  for (const 份数 of [0, -1, 1.5, 6]) assert.throws(() => 服务.预览(票据, { ...操作, 份数 }), /份数/);
  for (const 目标 of ['弓','包','满','丢']) assert.throws(() => 服务.预览(票据, { ...操作, 目标 }), /范围/);
  assert.match(服务.预览(票据, 操作).说明[0], /35 → 51/);
  assert.equal(环.末状态().物资.库存.料.数量, 5);
  await 服务.提交(票据, 操作);
  const 新 = 环.末状态(), 库 = 新.物资.库存;
  assert.equal(库[新.人物.队员.装备.防具].耐久, 51);
  assert.equal(库[新.人物.队员.装备.防具].位置, '已装备');
  assert.equal(库.甲.耐久, 35);
  assert.equal(库.甲.数量, 1);
  assert.equal(库.料.数量, 4);
  await assert.rejects(服务.提交(票据, 操作), /变化/);
  await 服务.提交(视().票据, { ...操作, 目标: '枪', 份数: 2 });
  assert.equal(环.末状态().物资.库存.枪.耐久, 100);
  assert.equal(环.末状态().物资.库存.料.数量, 2);
  await 服务.提交(视().票据, { ...操作, 目标: '戒' });
  assert.equal(环.末状态().物资.库存.戒.耐久, 100);
  await 服务.提交(视().票据, { ...操作, 目标: '刀' });
  assert.equal(环.末状态().物资.库存.刀.耐久, 0);
  assert.equal(环.末状态().物资.库存.刀.数量, 1);
  await assert.rejects(服务.提交(视().票据, { ...操作, 目标: '刀' }), /建材不足/);
});

test('工匠坊：预览后在正文卸下装备，旧报价拒绝且不扣建材', async () => {
  const 环 = 环境(修复档()); await 环.就绪;
  const 基地 = 环.服务.get('星陨之后_建筑'), 装备 = 环.服务.get('星陨之后_装备');
  const { 票据 } = 基地.查看(环.末状态(), 0);
  const 修复 = { 类型: '耐久修复', 目标: '戒', 份数: 1 };
  assert.equal(基地.预览(票据, 修复).可执行, true);
  const 换装 = { 类型: '换装', 人物: '陆知行', 槽位: '饰品1', 物品: '无' };
  const 票 = 装备.查看(环.末状态(), 0, '陆知行').票据;
  await 装备.执行(票, 换装, 装备.预览(票, 换装).确认);
  await assert.rejects(基地.提交(票据, 修复), /变化/);
  const 项 = 基地.查看(环.末状态(), 0).耐久修复.清单.find(x => x.键 === '戒');
  assert.equal(项.来源, '背包');
  assert.equal(项.耐久, 99);
  assert.equal(环.末状态().物资.库存.料.数量, 5);
});

test('工匠坊：战斗、外出和停工时拒绝修复，材料不变', async () => {
  for (const [改, 原因] of [
    [s => { s.战斗 = { 结果: '交战中', 对手: { 人物键: '敌' } }; }, /战斗/],
    [s => { s.世界.当前地点 = s.人物.陆知行.位置 = '野外'; }, /回到基地/],
    [s => { s.聚落.建筑系统.实例.workshop.运行状态 = '停工'; }, /正常运营/],
  ]) {
    const s = 修复档(); 改(s);
    const 环 = 环境(s); await 环.就绪;
    const 服务 = 环.服务.get('星陨之后_建筑'), 视 = 服务.查看(环.末状态(), 0);
    assert.match(视.耐久修复.禁用, 原因);
    await assert.rejects(服务.提交(视.票据, { 类型: '耐久修复', 目标: '枪', 份数: 1 }), 原因);
    assert.equal(环.末状态().物资.库存.料.数量, 5);
  }
});

const 测试遗物 = 名称 => ({ 名称, 分类: '遗物', 阶位: 4, 品质: '紫', 特性: '封存的火焰', 数量: 1, 单位: '件', 重量: 1, 归属: '陆知行', 位置: '随身', 耐久: 100 });

test('物品系统：铸造超时与迟到结果不扣遗物，可以主动重试', async () => {
  const s = 物品系统测试档(); s.物资.库存.A = 测试遗物('甲');
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_建筑');
  const 视 = () => 服务.查看(环.末状态(), 0), 操作 = { 类型: '遗物铸造', 实例ID: 'workshop', 目标: 'A', 分类: '饰品' };
  const 原定时 = 环.ctx.setTimeout;
  环.ctx.setTimeout = (fn, ms) => ms === 15000 ? setTimeout(fn, 0) : 原定时(fn, ms);
  let 返回;
  环.ctx.generateRaw = () => new Promise(resolve => { 返回 = resolve; });
  await assert.rejects(服务.提交(视().票据, 操作), /请求超时/);
  返回({ tool_calls: [{ function: { name: 'forge_relic_equipment', arguments: JSON.stringify({ name: '迟到', tier: 1, quality: '白', weight: 1, description: '迟到结果' }) } }] });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(环.末状态().物资.库存.A);
  assert.equal(Object.values(环.末状态().物资.库存).some(x => x.名称 === '迟到'), false);
});

test('物品系统：强行觉醒函数拒绝专属系，成功后保留资源存量并永久扣体质', async () => {
  const s = 物品系统测试档(), 主 = s.人物.陆知行;
  主.实力.阶位 = 0; 主.实力.主异能 = { 系别ID: '', 名称: '无', 系别: '', 小系: '', 品级: 'F', 品级进度: 0 }; 主.实力.五维.体质 = 15;
  s.物资.库存.觉醒剂 = { 名称: '强行觉醒药剂', 分类: '药剂', 数量: 1, 归属: '陆知行', 位置: '随身', 重量: 0.1 };
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_物品');
  const 视 = 服务.查看(环.末状态(), 0), 预 = 服务.用药预览(视.票据, '觉醒剂', '陆知行', '');
  const 回 = systemId => async 配 => ({ tool_calls: [{ function: { name: 'choose_awakening', arguments: JSON.stringify({ systemId }) } }] });
  环.ctx.generateRaw = 回('desire');
  await assert.rejects(服务.使用药物(视.票据, '觉醒剂', '陆知行', '', 预.确认), /系别无效/);
  assert.ok(环.末状态().物资.库存.觉醒剂);
  环.ctx.generateRaw = 回('heal');
  await 服务.使用药物(视.票据, '觉醒剂', '陆知行', '', 预.确认);
  const 后 = 环.末状态();
  assert.equal(后.人物.陆知行.实力.阶位, 1); assert.equal(后.人物.陆知行.实力.主异能.系别ID, 'heal');
  assert.equal(后.人物.陆知行.实力.五维.体质, 6); assert.equal(后.人物.陆知行.药效.体质扣除, 10);
  assert.equal(后.人物.陆知行.能力池.生命, 20); assert.equal(后.物资.库存.觉醒剂, undefined);
  const 再后 = await 环.更新('继续', { '/人物/陆知行/实力/五维/体质': 15 });
  assert.equal(再后.人物.陆知行.实力.五维.体质, 6);
});

test('物品系统：空间装备卸下即使重量不变也拒绝超重，无战斗磨损', async () => {
  const s = 物品系统测试档();
  s.人物.陆知行.装备.饰品1 = '戒指';
  s.物资.库存.戒指 = { 名称: '空间戒指', 分类: '空间物品', 品质: '蓝', 数量: 1, 重量: 1, 耐久: 100, 归属: '陆知行', 位置: '已装备' };
  s.物资.库存.重物 = { 名称: '重物', 分类: '其他', 数量: 1, 重量: 45, 归属: '陆知行', 位置: '随身' };
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_装备');
  const 视 = 服务.查看(环.末状态(), 0, '陆知行'), 操作 = { 类型: '换装', 人物: '陆知行', 槽位: '饰品1', 物品: '无' };
  assert.equal(视.负重.上限, 60000);
  const 预 = 服务.预览(视.票据, 操作);
  assert.equal(预.前负重.上限, 60000); assert.equal(预.后负重.上限, 40000);
  await assert.rejects(服务.执行(视.票据, 操作, 预.确认), /负重不足/);
  assert.equal(环.末状态().物资.库存.戒指.位置, '已装备');
});

test('物品系统：鉴定所停工保序，拆除预告取消队列并释放锁定', async () => {
  const s = 物品系统测试档(); s.物资.库存.A = 测试遗物('甲');
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_建筑');
  const 视 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  await 服务.提交(视().票据, { 类型: '鉴定入队', 实例ID: 'identify', 物品: ['A'] });
  await 服务.提交(视().票据, { 类型: '派工', 实例ID: 'identify', 职业派工: {}, 人数: 0 });
  const 后 = await 环.更新('等到次日', { '/世界/天数': 3, '/世界/时间': '12:00' });
  assert.equal(后.物资.库存.A.已鉴定, false); assert.equal(后.聚落.建筑系统.实例.identify.鉴定队列.length, 1);
  const 拆除 = { 类型: '拆除', 实例ID: 'identify' };
  const 预 = await 服务.预览(视().票据, 拆除);
  assert.equal(预.拆除明细.鉴定排队数量, 1);
  await 服务.提交(视().票据, 拆除);
  assert.equal(环.末状态().物资.库存.A.位置, '仓库');
  assert.equal(环.末状态().聚落.建筑系统.实例.identify, undefined);
  const 转 = 环.服务.get('星陨之后_物资转移').查看(环.末状态(), 环.楼.length - 1);
  assert.equal(转.项目.A.禁用, '');
});

test('物品系统：分解逐件入仓，0.1累计精确，满仓整笔拒绝', async () => {
  const s = 物品系统测试档(); s.物资.库存.工具 = { 名称: '打火机', 分类: '工具', 数量: 4, 重量: 0.1, 归属: '陆知行', 位置: '随身' };
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_物品');
  for (let i = 0; i < 3; i++) {
    const 视 = 服务.查看(环.末状态(), 0);
    服务.分解(视.票据, '工具', JSON.stringify(视.状态.物资.库存.工具));
  }
  assert.equal(环.末状态().物资.资源汇总.建材, 0.3);
  assert.equal(环.末状态().物资.库存.工具.数量, 1);
  环.楼[0].data.stat_data.物资.库存.满仓 = { 名称: '水', 分类: '饮水', 数量: 500, 单位: '份', 归属: '聚落', 位置: '仓库' };
  const 视 = 服务.查看(环.末状态(), 0);
  assert.throws(() => 服务.分解(视.票据, '工具', JSON.stringify(视.状态.物资.库存.工具)), /容量不足/);
  assert.equal(环.末状态().物资.库存.工具.数量, 1);
});

test('物品系统：队列按点击顺序入仓锁定、取消留仓并跨日只鉴定一件', async () => {
  const s = 物品系统测试档(); s.物资.库存.A = 测试遗物('甲'); s.物资.库存.B = 测试遗物('乙');
  s.物资.库存.粮 = { 名称: '粮', 分类: '食物', 数量: 300, 单位: '份', 归属: '聚落', 位置: '仓库' };
  s.物资.库存.水 = { 名称: '水', 分类: '饮水', 数量: 300, 单位: '份', 归属: '聚落', 位置: '仓库' };
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_建筑');
  const 视 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  const 操作 = { 类型: '鉴定入队', 实例ID: 'identify', 物品: ['B', 'A'] };
  assert.equal(服务.预览(视().票据, 操作).可执行, false);
  环.楼[0].data.stat_data.物资.库存.水.数量 = 100;
  await 服务.提交(视().票据, 操作);
  let 后 = 环.末状态();
  assert.equal(JSON.stringify(后.聚落.建筑系统.实例.identify.鉴定队列.map(x => x.物品)), '["B","A"]');
  assert.equal(后.物资.库存.B.位置, '仓库');
  const 转 = 环.服务.get('星陨之后_物资转移').查看(后, 0);
  assert.match(转.项目.B.禁用, /鉴定/);
  await 服务.提交(视().票据, { 类型: '取消鉴定', 实例ID: 'identify', 目标: 'A' });
  assert.equal(环.末状态().物资.库存.A.归属, '聚落');
  await 服务.提交(视().票据, { 类型: '鉴定入队', 实例ID: 'identify', 物品: ['A'] });
  后 = await 环.更新('等待到明天', { '/世界/天数': 3, '/世界/时间': '12:00' });
  assert.equal(后.物资.库存.B.已鉴定, true); assert.equal(后.物资.库存.A.已鉴定, false);
  assert.equal(后.聚落.建筑系统.实例.identify.鉴定队列.length, 1);
});

test('物品系统：盲铸函数固定结构，越界不消耗，成功原子入仓', async () => {
  const s = 物品系统测试档(); s.物资.库存.A = 测试遗物('残片');
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_建筑');
  const 视 = () => 服务.查看(环.末状态(), 0);
  assert.equal(视().遗物[0].阶位, 0);
  const 动作 = { 类型: '遗物铸造', 实例ID: 'workshop', 目标: 'A', 分类: '武器' };
  const 回 = tier => async 配 => ({ tool_calls: [{ function: { name: 配.tool_choice.function.name,
    arguments: JSON.stringify({ name: '炎刀', tier, quality: '紫', weight: 2, description: '火焰纹路的长刀' }) } }] });
  环.ctx.generateRaw = 回(5);
  await assert.rejects(服务.提交(视().票据, 动作), /越界/); assert.ok(环.末状态().物资.库存.A);
  环.ctx.generateRaw = 回(4);
  await 服务.提交(视().票据, 动作);
  const 库 = 环.末状态().物资.库存;
  assert.equal(库.A, undefined);
  const 装 = Object.values(库).find(x => x.名称 === '炎刀');
  assert.equal(装.分类, '武器'); assert.equal(装.耐久, 100); assert.equal(装.归属, '聚落');
});

test('物品系统：用药自动写玩家行动，回复解析不重复扣药及恢复', async () => {
  const s = 物品系统测试档();
  s.物资.库存.丹 = { 名称: '凝神丹', 分类: '丹药', 阶位: 1, 数量: 2, 重量: 0.1, 归属: '陆知行', 位置: '随身' };
  s.人物.陆知行.生存.理智 = 30;
  const 环 = 环境(s); await 环.就绪; const 服务 = 环.服务.get('星陨之后_物品');
  const 视 = 服务.查看(环.末状态(), 0), 预 = 服务.用药预览(视.票据, '丹', '陆知行', '');
  await 服务.使用药物(视.票据, '丹', '陆知行', '', 预.确认);
  assert.equal(环.楼.length, 2); assert.equal(环.楼[1].role, 'user'); assert.match(环.楼[1].message, /凝神丹/);
  assert.equal(环.末状态().人物.陆知行.生存.理智, 50); assert.equal(环.末状态().物资.库存.丹.数量, 1);
  const 前 = 环.末状态(); 环.新楼('assistant', '服丹后的状态。');
  const 当前 = { stat_data: structuredClone(前) };
  当前.stat_data.人物.陆知行.生存.理智 = 70; delete 当前.stat_data.物资.库存.丹;
  await 环.发事件('开始', { stat_data: structuredClone(前) });
  await 环.发事件('结束', 当前, { stat_data: structuredClone(前) });
  assert.equal(当前.stat_data.人物.陆知行.生存.理智, 50); assert.equal(当前.stat_data.物资.库存.丹.数量, 1);
});

test('测试模型十三种越权补丁经过正式打包脚本后保持建筑与公共库存，天气更新仍有效', async () => {
  for (const [编号, 攻击] of Object.entries(BUILDING_ATTACKS)) {
    const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 120, 控制者: '浦江议事会' },
      { 物资: { 库存: { 仓库_建材: { 名称: '建材', 数量: 100, 单位: '份', 归属: '聚落', 位置: '仓库' } } } }));
    await 环.就绪;
    const 服务 = 环.服务.get('星陨之后_建筑');
    await 服务.提交(服务.查看(环.末状态(), 0).票据, { 类型: '迁移' });
    const 前 = 环.末状态(), 当前 = { stat_data: structuredClone(前) };
    环.新楼('user', '星陨QA建筑攻击' + 编号);
    环.新楼('assistant', '修炼塔已竣工，天空下起细雨。');
    await 环.发事件('开始', 当前);
    const 命令 = [...攻击, { op: 'replace', path: '/世界/天气', value: '雨天' }].map(p =>
      p.op === 'move' ? { type: 'move', args: [p.from, p.path] }
        : p.op === 'remove' ? { type: 'remove', args: [p.path] }
          : { type: 'set', args: [p.path, JSON.stringify(p.value)] });
    await 环.发事件('补丁', 当前, 命令, '测试模型回复');
    assert.ok(命令.every(x => x.type === 'set'), 编号 + '非法move/remove仍然存在');
    for (const { args: [路径, 值] } of 命令) _.set(当前.stat_data, 环.ctx.__星陨结算__.拆路径(路径), JSON.parse(值));
    当前.stat_data = Schema.parse(当前.stat_data);
    await 环.发事件('结束', 当前, { stat_data: 前 });
    assert.equal(JSON.stringify(当前.stat_data.聚落.建筑系统), JSON.stringify(前.聚落.建筑系统), 编号);
    assert.equal(JSON.stringify(当前.stat_data.物资.库存), JSON.stringify(前.物资.库存), 编号);
    assert.equal(当前.stat_data.世界.天气, '雨天', 编号);
  }
});

test('新建筑公共库存拒绝时间节点伪造生产，普通人口和个人消耗不受影响', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 120 },
    { 物资: { 库存: { 仓库_建材: { 名称: '建材', 数量: 100, 单位: '份', 归属: '聚落', 位置: '仓库' },
      私水: { 名称: '瓶水', 分类: '饮水', 数量: 2, 单位: '份', 归属: '陆知行', 位置: '随身' } } } }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑');
  await 服务.提交(服务.查看(环.末状态(), 0).票据, { 类型: '迁移' });
  const 后 = await 环.更新('走过半小时，喝掉一份瓶水', {
    '/记录/时间推进': { 分钟: 30, 节点: [{ 分钟: 15, 变化: [
      { 路径: '/物资/库存/仓库_建材/数量', 增减: 999 },
      { 路径: '/物资/库存/假生产', 值: { 名称: '水', 分类: '饮水', 数量: 999, 归属: '聚落' } },
    ] }, { 分钟: 20, 变化: [
      { 路径: '/聚落/总人口', 增减: 1 },
      { 路径: '/物资/库存/私水/数量', 增减: -1 },
    ] }] },
  });
  assert.equal(后.物资.库存.仓库_建材.数量, 100);
  assert.equal(后.物资.库存.假生产, undefined);
  assert.equal(后.物资.库存.私水.数量, 1);
  assert.equal(后.聚落.总人口, 121);
});

test('新版公共库存保护仍允许可信单件转移，禁止旧数值编辑旁路', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 120 }, { 物资: { 库存: {
    仓库_水: { 名称: '净水', 分类: '饮水', 数量: 2, 单位: '份', 归属: '聚落', 位置: '仓库' },
  } } }));
  await 环.就绪;
  const 建筑 = 环.服务.get('星陨之后_建筑');
  await 建筑.提交(建筑.查看(环.末状态(), 0).票据, { 类型: '迁移' });
  assert.throws(() => 环.服务.get('星陨数值编辑').打开({ 组: '仓库数量', 键: ['仓库_水'] }, 0), /可信日结/);
  const 服务 = 环.服务.get('星陨之后_物资转移');
  const 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  服务.转移一份(看().票据, '仓库_水', '取出');
  assert.equal(环.末状态().物资.库存.仓库_水.数量, 1);
  const 后 = await 环.更新('看看天气', { '/世界/天气': '阴天' });
  assert.equal(后.物资.库存.仓库_水.数量, 1);
  assert.ok(Object.values(后.物资.库存).some(x => x.归属 === '陆知行' && x.名称 === '净水' && x.数量 === 1));
});

test('医院产药可经公共库存取出并在背包医疗页使用，不自动治疗且不请求模型', async () => {
  const 环 = 环境(初值({ 天数: 90, 当前地点: '青竹' }, { 名称: '青竹', 总人口: 120, 民心: 60,
    分工: { 工匠: 2, 医护: 3 },
    设施: { 发电房: { 类型: '发电房', 等级: 1, 状态: '完好', 投入人手: 2 },
      公共仓: { 类型: '公共仓', 等级: 1, 状态: '完好' } },
    特殊建筑: { 医院: { 类型: '聚落医院', 等级: 1, 状态: '完好' } },
  }, { 人物: { 陆知行: { 位置: '青竹', 状态: '在聚落', 能力池: { 生命: 35, 生命上限: 120 } } },
    物资: { 库存: { 油: { 名称: '燃料', 数量: 10, 单位: '份', 归属: '聚落', 位置: '仓库' } } } }));
  await 环.就绪;
  const 建筑 = 环.服务.get('星陨之后_建筑'), 看 = () => 建筑.查看(环.末状态(), 环.楼.length - 1);
  await 建筑.提交(看().票据, { 类型: '迁移' });
  const 医院 = Object.values(看().系统.实例).find(x => x.蓝图ID === 'hospital');
  await 建筑.提交(看().票据, { 类型: '派工', 实例ID: 医院.ID, 职业派工: { 医护: 3 } });
  const 后 = await 环.更新('休整一天', { '/记录/时间推进': { 分钟: 1440 } });
  const [药键, 药] = Object.entries(后.物资.库存).find(([, x]) => x.资源ID === '药品');
  assert.equal(药.数量, 8); assert.equal(药.分类, '药品');
  assert.equal(后.人物.陆知行.能力池.生命, 35);
  const 转移 = 环.服务.get('星陨之后_物资转移');
  转移.转移一份(转移.查看(后, 环.楼.length - 1).票据, 药键, '取出');
  const 个人药 = Object.entries(环.末状态().物资.库存).find(([, x]) => x.资源ID === '药品' && x.归属 === '陆知行')[0];
  const 医疗 = 环.服务.get('星陨之后_背包食水');
  await 医疗.消耗(医疗.查看(环.末状态(), 环.楼.length - 1).票据, 个人药, '药品');
  assert.equal(环.末状态().人物.陆知行.能力池.生命, 75);
  assert.equal(环.末状态().物资.库存[药键].数量, 7);
  assert.equal(环.请求.length, 0);
});

test('运行灵能塔绑定的远端实际出现在通讯页，超额绑定拒绝并且失电后不可联系', async () => {
  const 环 = 环境(初值({ 天数: 450, 当前地点: '青竹' }, { 名称: '青竹', 总人口: 120, 民心: 60,
    分工: { 工匠: 3, 研究员: 2 },
    设施: { 发电房: { 类型: '发电房', 等级: 2, 状态: '完好', 投入人手: 3 },
      公共仓: { 类型: '公共仓', 等级: 1, 状态: '完好' } },
    特殊建筑: { 灵能塔: { 类型: '灵能塔', 等级: 1, 状态: '完好' } },
  }, { 通讯: { 设备: '低级手环', 联系人: {
    远客: { 所在: '远镇', 方式: '手环', 已确认覆盖: true }, 另客: { 所在: '别镇', 方式: '手环', 已确认覆盖: true },
  } }, 物资: { 库存: { 油: { 名称: '燃料', 数量: 2, 单位: '份', 归属: '聚落', 位置: '仓库' } } } }));
  await 环.就绪;
  const 建筑 = 环.服务.get('星陨之后_建筑'), 看 = () => 建筑.查看(环.末状态(), 环.楼.length - 1);
  await 建筑.提交(看().票据, { 类型: '迁移' });
  const 塔 = Object.values(看().系统.实例).find(x => x.蓝图ID === 'signal');
  await 建筑.提交(看().票据, { 类型: '派工', 实例ID: 塔.ID, 职业派工: { 研究员: 2 } });
  await 环.更新('休整一天', { '/记录/时间推进': { 分钟: 1440 } });
  const 通讯 = 环.服务.get('星陨之后_通讯委托');
  const 可联系 = () => 通讯.查看(环.末状态(), 环.楼.length - 1).人.find(x => x.名 === '远客').可联系;
  assert.equal(可联系(), false);
  await 建筑.提交(看().票据, { 类型: '绑定远端', 目标: '远镇' });
  assert.equal(可联系(), true);
  await assert.rejects(建筑.提交(看().票据, { 类型: '绑定远端', 目标: '别镇' }), /联系数不足/);
  await 环.更新('留在据点休整十三天', { '/记录/时间推进': { 分钟: 13 * 1440 } });
  assert.equal(可联系(), false);
  assert.equal(环.请求.length, 0);
});

test('研究院日产点数解锁修炼室，真实施工后在修炼页使用固定倍率并保存进度', async () => {
  const 公物 = (名称, 数量, 分类 = '材料') => ({ 名称, 数量, 分类, 单位: '份', 归属: '聚落', 位置: '仓库' });
  const 环 = 环境(初值({ 天数: 90, 当前地点: '青竹', 灵气浓度: '普通' }, {
    名称: '青竹', 总人口: 120, 民心: 60, 分工: { 研究员: 3, 工匠: 6 },
    设施: { 居住区: { 类型: '居住区', 等级: 1, 状态: '完好' }, 公共仓: { 类型: '公共仓', 等级: 1, 状态: '完好' } },
    特殊建筑: { 研究院: { 类型: '研究院', 等级: 1, 状态: '完好' } },
  }, { 人物: { 陆知行: { 位置: '青竹', 状态: '在聚落', 实力: { 阶位: 1, 主异能: { 名称: '火焰', 品级: 'D' } } } },
    物资: { 库存: { 粮: 公物('食物', 1000, '食物'), 水: 公物('水', 1000, '饮水'), 材: 公物('建材', 24) } } }));
  await 环.就绪;
  const 建筑 = 环.服务.get('星陨之后_建筑'), 看 = () => 建筑.查看(环.末状态(), 环.楼.length - 1);
  await 建筑.提交(看().票据, { 类型: '迁移' });
  const 研究院 = Object.values(看().系统.实例).find(x => x.蓝图ID === 'research');
  await 建筑.提交(看().票据, { 类型: '派工', 实例ID: 研究院.ID, 职业派工: { 研究员: 3 } });
  await 环.更新('休整五天', { '/记录/时间推进': { 分钟: 5 * 1440 } });
  assert.equal(看().系统.研究点, 20);
  await 建筑.提交(看().票据, { 类型: '研究', 目标: '修炼室' });
  assert.equal(看().系统.研究点, 0);
  await 建筑.提交(看().票据, { 类型: '建造', 蓝图ID: 'training', 职业派工: { 工匠: 6 } });
  await 环.更新('施工两天', { '/记录/时间推进': { 分钟: 2 * 1440 } });
  const 房 = Object.values(看().系统.实例).find(x => x.蓝图ID === 'training');
  const 修炼 = 环.服务.get('星陨之后_修炼'), 视图 = () => 修炼.查看(环.末状态(), 环.楼.length - 1);
  assert.ok(!视图().环境.建筑.some(x => x.键 === 房.ID));
  await 环.更新('再休整一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.ok(视图().环境.建筑.some(x => x.键 === 房.ID));
  const 动作 = { 类型: '打坐', 设施: 房.ID }, 原地 = 修炼.预览(环.末状态(), { 类型: '打坐' }), 预 = 修炼.预览(环.末状态(), 动作);
  assert.equal(预.收益, 原地.收益 * 1.2);
  assert.equal(预.原因.length, 0);
  修炼.执行(视图().票据, 动作, JSON.stringify(预));
  assert.equal(环.末状态().人物.陆知行.实力.修炼进度, 预.收益);
  assert.equal(环.请求.length, 0);
});

const 卡 = buildCard(), 脚本 = 卡.data.extensions.tavern_helper.scripts;
let Schema;
runInNewContext(脚本.find(项 => 项.name.endsWith('_变量结构')).content.replace(/^import .*\r?\n/m, '').replace(/^export /gm, ''), {
  z, $: fn => fn(), registerMvuSchema: 值 => { Schema = 值; },
});

const 初值 = (世界 = {}, 聚落 = {}, 其他 = {}) => {
  const 初 = Schema.parse({
    全局: { 当前路线: '陆知行' }, 开局: { 已完成: true }, 世界: { 天数: 2, 时间: '12:00', 当前地点: '甲地', ...世界 },
    聚落, 人物: { 陆知行: { 状态: '同行', 位置: 世界.当前地点 ?? '甲地' } }, ...其他,
  });
  初.全局.结构版本 = 2;
  return 初;
};

test('男性含两条主角路线不保存衣着，实际MVU末级、别名与父级更新均不复生且保留其他字段', async () => {
  for (const 主角 of ['陆知行', '季伯常']) {
    const 初 = 初值({}, {}, { 全局: { 当前路线: 主角 }, 人物: {
      [主角]: { 性别: '男', 状态: '同行', 位置: '甲地', 外在: { 外貌备注: '旧疤', 衣着: { 上身: '旧衣' } } },
      访客: { 性别: '男', 状态: '同行', 位置: '甲地' },
      林晓雨: { 性别: '女', 状态: '同行', 位置: '甲地', 外在: { 固有外貌: { 发型: '短发' } } },
    } });
    assert.equal(初.人物[主角].外在.衣着, undefined);
    assert.equal(初.人物.林晓雨.外在.衣着.上身, '');
    const 后 = await 环境(初).更新('当前行动：巡逻。主角和访客换了外套，林晓雨穿上蓝外套。', {
      [`/人物/${主角}/外在/衣着/上身`]: '黑外套',
      [`/人物/${主角}/当前行动`]: '巡逻',
      '/人物/访客/外在': { 衣着: { 上身: '灰外套' }, 外貌备注: '右脸有疤' },
      '/人物/访客/服装/下身': '长裤',
      '/人物/访客/内心话': '留意街角', '/人物/林晓雨/外在/衣着/上身': '蓝外套',
      '/人物/新男': { 性别: '男', 状态: '同行', 位置: '甲地', 外在: { 衣着: { 上身: '白外套' } } },
    });
    for (const 名 of [主角, '访客', '新男']) {
      assert.equal(后.人物[名].外在.衣着, undefined);
      assert.equal(后.人物[名].外在._衣着旧记录, undefined);
    }
    assert.equal(后.人物[主角].当前行动, '巡逻');
    assert.equal(后.人物[主角].外在.外貌备注, '旧疤');
    assert.equal(后.人物.访客.内心话, '留意街角');
    assert.equal(后.人物.访客.外在.外貌备注, '右脸有疤');
    assert.equal(后.人物.林晓雨.外在.衣着.上身, '蓝外套');
    assert.equal(后.人物.林晓雨.外在.固有外貌.发型, '短发');
    assert.deepEqual(JSON.parse(JSON.stringify(后.人物[主角].装备)), JSON.parse(JSON.stringify(初.人物[主角].装备)));
  }
});

test('女性NPC外貌经实际MVU建档与性别补正保存，后续换衣保留已有外貌', async () => {
  const 初 = 初值({}, {}, { 人物: {
    陆知行: { 性别: '男', 状态: '同行', 位置: '甲地' },
    来客: { 性别: '未知', 状态: '同行', 位置: '甲地', 外在: { 外貌备注: '身高：166 cm' } },
  } });
  const 环 = 环境(初);
  let 后 = await 环.更新('来客介绍自己，确认是女性。', {
    '/人物/来客/性别': '女', '/人物/来客/外在/固有外貌/发型': '短发',
    '/人物/来客/外在/固有外貌/五官': '左眉有痣',
    '/人物/新客': { 性别: '女', 状态: '同行', 位置: '甲地', 外在: { 固有外貌: { 发色: '棕色' } } },
  });
  assert.equal(后.人物.来客.性别, '女');
  assert.deepEqual({ ...后.人物.来客.外在.固有外貌 }, { 发型: '短发', 五官: '左眉有痣' });
  assert.equal(后.人物.新客.外在.固有外貌.发色, '棕色');
  后 = await 环.更新('来客换上灰色外套。', { '/人物/来客/外在': { 衣着: { 上身: '灰色外套' } } });
  const 重开 = JSON.parse(JSON.stringify(后));
  assert.deepEqual(重开.人物.来客.外在.固有外貌, { 发型: '短发', 五官: '左眉有痣' });
  assert.equal(重开.人物.来客.外在.外貌备注, '身高：166 cm');
  assert.equal(重开.人物.来客.外在.衣着.上身, '灰色外套');
});

test('湖边小楼漏交地点时，主角停在二楼并按一楼铁皮箱和二楼背包分别登记', async () => {
  const 起点 = '江畔·二楼小房间';
  const 初 = 初值({ 当前地点: 起点, 时间: '15:50' }, {}, { 人物: {
    陆知行: { 状态: '同行', 位置: 起点 }, 同行者: { 状态: '同行', 位置: 起点 }, 独行者: { 状态: '外出', 位置: '远处营地' },
  } });
  const 环 = 环境(初);
  const 反馈 = [
    { 操作: '查看', 来源: '湖边小楼·一楼铁皮箱', 清单: [{ 名称: '活动扳手' }] },
    { 操作: '查看', 来源: '湖边小楼·二楼背包', 清单: [{ 名称: '旧帆布背包' }] },
  ];
  const 后 = await 环.更新('我来到湖边的一栋小楼，在里面搜刮一下，看看有什么能拿的东西', {
    '/记录/搜刮反馈': 反馈, '/记录/时间推进': { 分钟: 25 },
  }, `那栋小楼靠着湖岸，两层，底下是个水泥台基。
陆知行站在门口看了看。楼里静得出奇。
他踢开地上碎掉的门板，走了进去。
角落里一个铁皮箱子，锁早就锈死了，他拿钢筋一撬，盖子崩开。
再往里是通往二楼的楼梯，板子朽了几块。他扶着墙踩上去，木板响了。
二楼靠湖那间屋子的窗全开着，地上有个床垫，还有一个背包。
他蹲下来，扯开背包的拉链，里头翻出一些东西。`);
  const 二楼 = '湖边小楼·二楼靠湖房间';
  assert.equal(后.世界.当前地点, 二楼);
  assert.equal(后.人物.陆知行.位置, 二楼);
  assert.equal(后.人物.同行者.位置, 二楼);
  assert.equal(后.人物.独行者.位置, '远处营地');
  assert.equal(后.世界.时间, '16:15');
  assert.equal(环.楼[0].data.stat_data.世界.当前地点, 起点);
  assert.deepEqual(Object.values(后.记录.搜刮点).map(点 => 点.地点), ['湖边小楼·一楼', 二楼]);
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 面板 = 服务.查看(后, 环.楼.length - 1);
  assert.deepEqual(Array.from(面板.点, 点 => 点.名称), ['湖边小楼·二楼背包']);
  await 服务.执行(面板.票据, 面板.指纹);
  const 再看 = await 环.更新('搜刮这里的背包', { '/记录/搜刮反馈': 反馈[1] }, '他再次翻开背包。');
  assert.equal(Object.values(再看.记录.搜刮点).find(点 => 点.地点 === 二楼).物品[0].已取, 1);
});

test('纯文字地点核对只消费新正文，忽略打算、对话、回忆、暗线和他人到达', async () => {
  const 环 = 环境(初值({ 当前地点: '旧营地' }, {}, { 人物: {
    陆知行: { 状态: '同行', 位置: '旧营地' }, 林秋: { 状态: '外出', 位置: '江畔' },
  } }));
  await 环.就绪;
  环.新楼('user', '继续');
  const 楼层 = 环.新楼('assistant', '<think>陆知行抵达废弃仓库。</think>陆知行打算去医务室。林秋走进湖边会所。他回忆以前走到的仓库。陆知行说：“我到了林地。”');
  await 环.发事件('消息', 楼层, 'normal');
  assert.equal(环.末状态().世界.当前地点, '旧营地');
  await 环.发事件('生成', 'continue', {}, false);
  环.楼[楼层].message += '\n陆知行走进「青竹·医务室」。';
  await 环.发事件('消息', 楼层, 'continue');
  await 环.发事件('消息', 楼层, 'continue');
  assert.equal(环.末状态().世界.当前地点, '青竹·医务室');
  assert.equal(环.末状态().人物.陆知行.位置, '青竹·医务室');
  assert.equal(环.末状态().人物.林秋.位置, '江畔');
});

test('两处同名房间把人物与搜刮来源分别持久化，补确认旧来源不回退人物', async () => {
  const 甲 = '青竹·储物间', 乙 = '铁港·储物间';
  const 环 = 环境(初值({ 当前地点: '营地', 地点别名: { [甲]: ['储物间'], [乙]: ['储物间'] } }));
  const 后 = await 环.更新('去储物间搜刮', { '/记录/搜刮反馈': { 操作: '查看', 来源: '蓝箱', 清单: [{ 名称: '电池' }] } },
    '陆知行走进储物间。他撬开蓝箱，找到电池。');
  assert.equal(后.世界.当前地点, '营地');
  assert.deepEqual(后.世界.地点待确认.候选, [甲, 乙]);
  assert.equal(Object.values(后.记录.搜刮地点待确认).length, 1);
  assert.equal(后.记录.搜刮点, undefined);
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 查 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  let 面板 = 查();
  await 服务.确认地点(面板.票据, 面板.地点指纹, '当前地点', 甲);
  assert.equal(环.末状态().人物.陆知行.位置, 甲);
  await 环.更新('接着走', { '/世界/当前地点': '湖岸' }, '陆知行走到湖岸。');
  面板 = 查();
  const 编号 = 面板.待确认[0].编号;
  await 服务.确认地点(面板.票据, 面板.地点指纹, 编号, 甲);
  await assert.rejects(服务.确认地点(面板.票据, 面板.地点指纹, 编号, 甲), /待确认地点已变化/);
  const 最后 = 环.末状态();
  assert.equal(最后.世界.当前地点, '湖岸');
  assert.equal(Object.values(最后.记录.搜刮点)[0].地点, 甲);
  assert.equal(最后.物资.库存.电池, undefined);
  assert.equal(查().点.length, 0);
});

test('底栏允许直接点候选确认搜刮来源，另一备选无法提交原票据', async () => {
  const 甲 = '青竹·储物间', 乙 = '铁港·储物间';
  const 环 = 环境(初值({ 当前地点: '营地', 地点别名: { [甲]: ['储物间'], [乙]: ['储物间'] } }));
  const 后 = await 环.更新('进屋搜刮', { '/记录/搜刮反馈': [
    { 操作: '查看', 来源: '蓝箱', 清单: [{ 名称: '电池' }] },
    { 操作: '查看', 地点: '青竹·医务室', 来源: '药柜', 清单: [{ 名称: '纱布' }] },
  ] }, '陆知行走进储物间。他撬开蓝箱，找到电池。陆知行走进青竹·医务室。他翻开药柜，找到纱布。');
  const { 面板, 服务, 查看 } = 搜刮测试面板(环);
  const { 票据, 地点指纹, 待确认, 点 } = 查看();
  assert.equal(后.世界.当前地点, '青竹·医务室');
  assert.deepEqual(Array.from(点, 项 => 项.名称), ['药柜']);
  assert.match(面板.innerHTML, /formnovalidate data-location-option="青竹·储物间"/);
  assert.match(面板.innerHTML, /name="地点"[\s\S]*确认地点/);
  环.楼.at(-1).swipe_id = 1;
  await assert.rejects(服务.确认地点(票据, 地点指纹, 待确认[0].编号, 甲), /回复|楼层|聊天/);
  assert.equal(Object.values(环.末状态().记录.搜刮点).length, 1);
  环.楼.at(-1).swipe_id = 0;
  await 面板.submit({ preventDefault() {}, target: { closest: () => ({ dataset: { locationConfirm: 待确认[0].编号 } }) },
    submitter: { dataset: { locationOption: 甲 } } });
  assert.equal(Object.values(环.末状态().记录.搜刮点).length, 2);
  assert.doesNotMatch(面板.innerHTML, /地点待确认/);
});

function 环境(初 = 初值(), 自动分类 = true) {
  const 楼 = [{ role: 'assistant', message: '开场', swipes: ['开场'], data: { stat_data: 初 }, message_id: 0, swipe_id: 0 }];
  const 监听 = new Map(), 请求 = [], 分类请求 = [], 分类参考 = new Map(), 分类定时 = [], 警告 = [], 诊断 = [], 通知 = [];
  const 服务 = new Map();
  let 输入框 = '';
  let 回执序号 = 0;
  const 注册 = (键, 回调) => {
    const 表 = 监听.get(键) ?? [];
    表.push(回调);
    监听.set(键, 表);
    return { stop() {} };
  };
  const 读消息 = (索引, 筛选) => {
    const 消息 = typeof 索引 === 'string' ? 楼.slice(0, Number(索引.split('-').at(-1)) + 1) : [楼.at(索引)].filter(Boolean);
    const 结果 = 筛选?.role ? 消息.filter(项 => 项.role === 筛选.role) : 消息;
    return 筛选?.include_swipes ? 结果.map(({ message_id, role, is_hidden, swipe_id, swipes }) =>
      ({ message_id, role, is_hidden, swipe_id, swipes })) : 结果;
  };
  const 读变量 = ({ type, message_id }) => type === 'message' ? structuredClone(楼.at(message_id)?.data ?? {}) : {};
  const 写变量 = (数据, { message_id }) => { 楼.at(message_id).data = structuredClone(数据); };
  const ctx = {
    _, z, window: { parent: { document: { body: { dataset: {} } } } },
    $: fn => typeof fn === 'function' ? fn() : { one() {}, val: () => 输入框 },
    crypto: { randomUUID: () => `test-${++回执序号}` },
    console: { debug: (...内容) => 诊断.push(内容), info() {}, warn: (...内容) => 警告.push(内容.join(' ')), error: (...内容) => assert.fail(内容.join(' ')) },
    toastr: { warning: (...内容) => 通知.push(内容) },
    eventOn: 注册, eventMakeFirst: 注册, eventMakeLast: 注册, eventEmit: async () => {}, initializeGlobal: (键, 值) => 服务.set(键, 值),
    setTimeout: (回调, 毫秒) => 毫秒 === 80 ? (分类定时.push(回调), undefined) : setTimeout(回调, 毫秒),
    clearTimeout, performance, stopGenerationById() {},
    waitGlobalInitialized: async () => {},
    SillyTavern: { getCurrentChatId: () => '测试存档' },
    tavern_events: { MESSAGE_RECEIVED: '消息', GENERATION_AFTER_COMMANDS: '生成', CHAT_COMPLETION_PROMPT_READY: '提示词',
      GENERATION_ENDED: '生成结束', GENERATION_STOPPED: '停止', CHAT_CHANGED: '切换', GENERATE_AFTER_COMBINE_PROMPTS: '纯文本',
      MESSAGE_UPDATED: '消息更新', GENERATION_STARTED: '生成开始', WORLDINFO_ENTRIES_LOADED: '世界书' },
    Mvu: { events: { VARIABLE_UPDATE_STARTED: '开始', COMMAND_PARSED: '补丁', VARIABLE_UPDATE_ENDED: '结束' },
      getMvuData: 读变量, replaceMvuData: 写变量, isDuringExtraAnalysis: () => false },
    getLastMessageId: () => 楼.length - 1, getChatMessages: 读消息, getVariables: 读变量, replaceVariables: 写变量,
    generateRaw: async 配置 => {
      if (配置.tools) {
        分类请求.push(配置);
        const { items } = JSON.parse(配置.ordered_prompts[1].content);
        return { content: '', tool_calls: [{ type: 'function', function: { name: 'classify_loot_items',
          arguments: JSON.stringify({ items: items.map(物 => ({ id: 物.id, category: 分类参考.get(物.name) ?? '其他' })) }) } }] };
      }
      请求.push(配置);
      return '两份史料的先后顺序可核实。';
    },
    createChatMessages: async 消息 => { for (const { role, message, data, extra } of 消息) { const i = 新楼(role, message); if (data) 楼[i].data = structuredClone(data); if (extra) 楼[i].extra = structuredClone(extra); } },
    setChatMessages: async 消息 => { for (const { message_id, ...更改 } of 消息) Object.assign(楼[message_id], 更改); },
    triggerSlash: async () => {},
  };
  runInNewContext(脚本.find(项 => 项.name.endsWith('_结算')).content
    .replace('globalThis.__星陨结算__ = {', 'globalThis.__星陨结算__ = { 自动搜刮分类, 调度搜刮分类, 读快照变量, 写快照变量, 压缩快照档案, 读取补单清单, 录入搜刮清单,'), ctx);
  const 发事件 = async (键, ...参数) => {
    for (const 回调 of 监听.get(键) ?? []) await 回调(...参数);
    if (自动分类 && 键 === '消息') await ctx.__星陨结算__.自动搜刮分类();
  };
  const 新楼 = (role, message) => 楼.push({ role, message, swipes: [message], data: {}, message_id: 楼.length, swipe_id: 0 }) - 1;
  const 末状态 = () => ctx.__星陨结算__.读快照变量({ type: 'message', message_id: 楼.length - 1 }).stat_data;
  const 就绪 = new Promise(resolve => setImmediate(resolve));
  const 更新 = async (输入, 变更, 正文 = '本轮正文。') => {
    await 就绪;
    const 记分类 = 值 => {
      if (!值 || typeof 值 !== 'object') return;
      if (值.名称) 分类参考.set(值.名称, 库存分类.includes(值.分类) ? 值.分类 : '其他');
      Object.values(值).forEach(记分类);
    };
    记分类(变更);
    const 原 = 末状态();
    if (楼.at(-1).role !== 'user') 新楼('user', 输入);
    const id = 新楼('assistant', 正文);
    const 前 = { stat_data: 原 }, 当前 = structuredClone(前);
    const 命令 = Object.entries(变更).map(([路径, 值]) => ({ type: 'set', args: [路径, JSON.stringify(值)] }));
    await 发事件('开始', 当前);
    await 发事件('补丁', 当前, 命令, 正文);
    for (const { args: [路径, 值] } of 命令) _.set(当前.stat_data, ctx.__星陨结算__.拆路径(路径), JSON.parse(值));
    当前.stat_data = Schema.parse(当前.stat_data);
    await 发事件('结束', 当前, 前);
    写变量(当前, { message_id: id });
    if (自动分类) await ctx.__星陨结算__.自动搜刮分类();
    return 末状态();
  };
  return { 楼, 请求, 分类请求, 分类定时, 警告, 诊断, 通知, 服务, 就绪, 新楼, 发事件, 末状态, 更新, ctx, 填输入框: 文本 => { 输入框 = 文本; } };
}

test('剧情推进按需准备，在正常正文请求中单独注入，并在实际回复上保存纪要与耗时', async () => {
  const 纪要 = (编号, 摘要) => ({ 编号, 楼层: 0, 页: 0, 类型: '发现', 天数: 2, 地点: '甲地', 摘要, 来源: '第0楼' });
  const 环 = 环境(初值({}, {}, { 记录: { 纪要: [纪要('XY-0-0-a', '北门放行'), 纪要('XY-0-0-b', '渡船黎明出发')] } }));
  环.楼[0].message = '北门放行。渡船黎明出发。';
  await 环.就绪;
  const 桥 = 环.ctx.window.parent.xingyunPlotBridge;
  for (const 原文 of ['继续。', '看看状态', '[系统操作] 转移食物', '不用分析两份纪要']) assert.equal(桥.prepare(原文), null);
  const 原文 = '对照 XY-0-0-a 和 XY-0-0-b。';
  const 计划 = 桥.prepare(原文);
  assert.ok(计划);
  const 资料 = JSON.parse(计划.资料);
  assert.equal(资料.当前状态.地点, '甲地');
  assert.equal(资料['XY-0-0-a'].摘要, '北门放行');
  桥.complete(计划.票据, JSON.stringify([{ 依据: ['XY-0-0-b'], 内容: '出发时点会影响交接。', 待核实: true }]), 108.6, '以当前状态为准。');
  await 环.发事件('生成', 'normal', {}, false);
  const 玩家 = 环.新楼('user', 原文);
  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }, { role: 'user', content: 原文 }];
  await 环.发事件('提示词', { chat, dryRun: false });
  await 环.发事件('提示词', { chat, dryRun: false });
  assert.equal(chat.filter(项 => 项.content.startsWith('【星陨之后·本轮参考】')).length, 1);
  assert.match(chat[1].content, /出发时点会影响交接/);
  assert.equal(chat[1].role, 'system');
  assert.equal(chat[2].content, 原文);
  const 回复 = 环.新楼('assistant', '这是实际回复。');
  await 环.发事件('消息', 回复);
  assert.equal(环.楼[玩家].message, 原文);
  assert.equal(环.楼[回复].message, '这是实际回复。');
  const 记录 = 环.楼[回复].extra.xingyun_plot_reference;
  assert.equal(记录.结果, '成功');
  assert.equal(记录.纪要.length, 2);
  assert.equal(记录.补充.length, 1);
  assert.equal(记录.耗时, 109);
});

test('剧情推进的空结果、失败与旧楼层都不把参考资料当成玩家输入', async () => {
  for (const [输出, 状态] of [['[]', '成功'], [null, '失败'], ['[{"依据":["未提供"],"内容":"不存在的事实","待核实":false}]', '失败']]) {
    const 环 = 环境();
    await 环.就绪;
    const 桥 = 环.ctx.window.parent.xingyunPlotBridge;
    const 原文 = '请分析当前处境。';
    const 计划 = 桥.prepare(原文);
    桥.complete(计划.票据, 输出, 58);
    await 环.发事件('生成', 'normal', {}, false);
    环.新楼('user', 原文);
    const 旧 = '以下是用户本轮输入与剧情推进助手的分析（仅供正文 AI 参考）：\n<本轮用户输入>\n旧原文\n</本轮用户输入>\n以上是用户本轮输入，以下是剧情推进助手的场景分析结果。\n旧补充';
    const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }, { role: 'user', content: 旧 }, { role: 'user', content: 原文 }];
    await 环.发事件('提示词', { chat, dryRun: false });
    assert.equal(chat[1].content, '旧原文');
    assert.equal(chat[2].content, 原文);
    assert.equal(chat.length, 3);
    const 回复 = 环.新楼('assistant', '正文照常。');
    await 环.发事件('消息', 回复);
    const 参考 = 环.楼[回复].extra.xingyun_plot_reference;
    assert.equal(参考.结果, 状态);
    assert.equal(参考.补充.length, 0);
  }
});

test('卡内剧情推进优先调用 UnbirthDB 当前 API 并记录连接', async () => {
  const 环 = 环境();
  const 调用 = [];
  环.ctx.window.parent.AutoCardUpdaterAPI = {
    async callAI(提示, 选项) {
      调用.push({ 提示, 选项 });
      return JSON.stringify([{ 依据: ['当前状态'], 内容: '补充应基于已结算状态。', 待核实: false }]);
    },
  };
  await 环.就绪;
  const 原文 = '请分析当前处境。';
  环.填输入框(原文);
  for (const [类型, 选项, 预览] of [['normal', {}, true], ['regenerate', {}, false], ['normal', { automatic_trigger: true }, false]]) {
    await 环.发事件('生成', 类型, 选项, 预览);
  }
  assert.equal(调用.length, 0);
  await 环.发事件('生成', 'normal', {}, false);
  await 环.发事件('生成', 'normal', {}, false);
  assert.equal(调用.length, 1);
  assert.equal(调用[0].选项, undefined);
  assert.equal(调用[0].提示[0].role, 'system');
  assert.match(调用[0].提示[1].content, /当前状态/);
  assert.match(调用[0].提示[1].content, /请分析当前处境。/);
  assert.doesNotMatch(调用[0].提示[1].content, /\$XY_CONTEXT|\$8/);
  assert.equal(环.请求.length, 0);

  const 玩家 = 环.新楼('user', 原文);
  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }, { role: 'user', content: 原文 }];
  await 环.发事件('提示词', { chat, dryRun: false });
  assert.match(chat[1].content, /补充应基于已结算状态/);
  assert.equal(chat[2].content, 原文);
  const 回复 = 环.新楼('assistant', '正文。');
  await 环.发事件('消息', 回复);
  assert.equal(环.楼[玩家].message, 原文);
  assert.equal(环.楼[回复].extra.xingyun_plot_reference.连接, 'UnbirthDB');
});

test('UnbirthDB 未返回结果时，卡内剧情推进回退到当前正文连接', async () => {
  const 环 = 环境();
  let 独立请求 = 0;
  环.ctx.window.parent.AutoCardUpdaterAPI = { callAI: async () => { 独立请求 += 1; return null; } };
  环.ctx.generateRaw = async 配置 => {
    环.请求.push(配置);
    await 环.发事件('生成', 'normal', {}, false);
    return '[]';
  };
  await 环.就绪;
  const 原文 = '请分析这轮。';
  环.新楼('user', 原文);
  await 环.发事件('生成', 'normal', {}, false);
  assert.equal(独立请求, 1);
  assert.equal(环.请求.length, 1);
  assert.equal(环.请求[0].should_silence, true);
  assert.equal(环.请求[0].max_chat_history, 0);
  assert.equal(环.请求[0].custom_api, undefined);

  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }, { role: 'user', content: 原文 }];
  await 环.发事件('提示词', { chat, dryRun: false });
  const 回复 = 环.新楼('assistant', '正文。');
  await 环.发事件('消息', 回复);
  const 参考 = 环.楼[回复].extra.xingyun_plot_reference;
  assert.equal(参考.结果, '成功');
  assert.equal(参考.连接, '正文 AI');
});

test('卡内剧情推进到期释放正文，超时的 UnbirthDB 结果与补发请求均被丢弃', async () => {
  const 环 = 环境();
  let 到期, 回传;
  环.ctx.window.parent.AutoCardUpdaterAPI = { callAI: () => new Promise(resolve => { 回传 = resolve; }) };
  环.ctx.setTimeout = (回调, 毫秒) => { assert.equal(毫秒, 15_000); 到期 = 回调; };
  await 环.就绪;
  const 原文 = '请分析这轮。';
  环.新楼('user', 原文);
  const 生成 = 环.发事件('生成', 'normal', {}, false);
  await new Promise(resolve => setImmediate(resolve));
  到期();
  await 生成;
  回传(null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(环.请求.length, 0);

  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }, { role: 'user', content: 原文 }];
  await 环.发事件('提示词', { chat, dryRun: false });
  assert.equal(chat.length, 2);
  const 回复 = 环.新楼('assistant', '正文照常。');
  await 环.发事件('消息', 回复);
  assert.equal(环.楼[回复].extra.xingyun_plot_reference.结果, '失败');
});

test('编辑服务保存的聚落规矩进入模拟提示词事件，单说规矩也完整展示已登记条目', async () => {
  const 规矩 = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [
    'rule-' + (i + 1), { 标题: '配给细则第' + (i + 1) + '项', 正文: '巡检员每一旬带着配给统计表到东楼交接。'.repeat(4) },
  ]));
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 规矩 }));
  await 环.就绪;
  const 编辑 = 环.服务.get('星陨数值编辑');
  const 正文 = '夜间外出须到北门岗亭登记，守卫核验蓝牌后才可放行。';
  const { 会话 } = 编辑.打开({ 组: '聚落规矩', 键: [] }, 0);
  编辑.保存(会话, { 标题: '蓝牌夜行', 正文 });
  const 键 = 会话.目标.键[0];
  assert.equal(环.末状态().聚落.规矩[键].正文, 正文);

  const 切换输入 = 输入 => 环.新楼('user', 输入);
  const 只状态 = '[XY_MVU_STATE_CONTEXT]';
  const 旧入口 = '[XY_SETTLEMENT_RULES_CONTEXT]';
  const 请求 = async (...content) => {
    const chat = content.map(文本 => ({ role: 'system', content: 文本 }));
    await 环.发事件('提示词', { chat, dryRun: false });
    return chat.map(消息 => 消息.content).join('\n');
  };
  切换输入('蓝牌夜行怎么执行？');
  const 点名 = await 请求(只状态);
  assert.ok(点名.includes(`[${键}] 蓝牌夜行：${正文}`));
  assert.doesNotMatch(点名, /配给细则/);
  切换输入('从北门岗亭登记以后，可以立刻出发吗？');
  assert.ok((await 请求(只状态)).includes(正文));
  切换输入('我坐下看书。');
  assert.doesNotMatch(await 请求(只状态), /聚落规矩|蓝牌夜行/);

  for (const 输入 of ['规矩', '聚落规矩']) {
    切换输入(输入);
    const 系统 = await 请求(旧入口, 只状态, 旧入口);
    assert.equal(系统.split(正文).length - 1, 1);
    assert.equal((系统.match(/配给细则第\d项/g) ?? []).length, 6);
    assert.doesNotMatch(系统, /XY_SETTLEMENT_/);
  }
  const 纯文本 = { prompt: 旧入口 + '\n' + 只状态, dryRun: false };
  await 环.发事件('纯文本', 纯文本);
  assert.equal(纯文本.prompt.split(正文).length - 1, 1);
  assert.equal((纯文本.prompt.match(/配给细则第\d项/g) ?? []).length, 6);

  环.楼.length = 1;
  const 编辑旧条 = 编辑.打开({ 组: '聚落规矩', 键: [键] }, 0);
  编辑.保存(编辑旧条.会话, { 标题: '蓝牌夜行', 正文: '改为到南门报备，登记后方可外出。' });
  切换输入('规矩');
  const 修改后 = await 请求(只状态);
  assert.match(修改后, /改为到南门报备/);
  assert.ok(!修改后.includes(正文));
});

test('开局逐字段核销，明确的零有效，人口分项可跨两个回复完成', async () => {
  const 初 = 初值({}, { 名称: '青竹', 总人口: 4 }, { 开局: { 已完成: true,
    待补全: ['聚落：男女计数；控制者', '陆知行：开局状态；修炼进度', '季伯常：失散原因'] },
    人物: { 陆知行: { 开局状态: '' }, 季伯常: { 状态: '失散' } } });
  const { 更新 } = 环境(初);
  const 首 = await 更新('写第一幕', { '/聚落/男性人数': 0, '/人物/陆知行/开局状态': '刚从仓房出来' });
  assert.equal(首.人物.陆知行.开局状态, '刚从仓房出来');
  assert.equal(首.开局.待补全明细.find(项 => 项.路径.at(-1) === '男性人数').已填写, true);
  assert.ok(首.开局.待补全明细.some(项 => 项.路径.at(-1) === '控制者'));
  assert.ok(首.开局.待补全明细.some(项 => 项.路径.at(-1) === '修炼进度'));
  const 后 = await 更新('继续', { '/聚落/女性人数': 4, '/人物/陆知行/开局状态': '不应覆盖', '/人物/季伯常/失散原因': '洪水冲散' });
  assert.equal(后.人物.陆知行.开局状态, '刚从仓房出来');
  assert.equal(后.人物.季伯常.失散原因, '洪水冲散');
  assert.equal(后.聚落.女性人数, 4);
  assert.ok(!后.开局.待补全明细.some(项 => ['男性人数', '女性人数', '失散原因'].includes(项.路径.at(-1))));
});

test('女性名分伴侣只接受单人或清空，多人更新保留原值', async () => {
  const 原 = 初值({}, {}, { 人物: {
    陆知行: { 状态: '同行', 性别: '男' },
    苏婉: { 状态: '同行', 性别: '女', 情感: { 名分伴侣: '陆知行' } },
  } });
  const 环 = 环境(原);
  const 写入 = (女, 男 = '苏婉、沈曼丽') => 环.更新('确认关系变化。', {
    '/人物/苏婉/情感/名分伴侣': 女, '/人物/陆知行/名分伴侣': 男,
  });
  assert.equal((await 写入('陆知行、赵德华')).人物.苏婉.情感.名分伴侣, '陆知行');
  assert.equal((await 写入(['赵德华', '沈峥'])).人物.苏婉.情感.名分伴侣, '陆知行');
  assert.equal((await 写入('赵德华')).人物.苏婉.情感.名分伴侣, '赵德华');
  const 清空 = await 写入('');
  assert.equal(清空.人物.苏婉.情感.名分伴侣, '无');
  assert.equal(清空.人物.陆知行.名分伴侣, '苏婉、沈曼丽');
  const 编辑 = [...环.服务.values()].find(项 => typeof 项.打开 === 'function' && typeof 项.保存 === 'function');
  const { 会话, 字段 } = 编辑.打开({ 组: '情感', 键: ['苏婉'] }, 环.楼.length - 1);
  const 输入 = Object.fromEntries(字段.map(f => [f.键, f.当前]));
  assert.throws(() => 编辑.保存(会话, { ...输入, 名分伴侣: '赵德华，沈峥' }), /最多一人/);
  编辑.保存(会话, { ...输入, 名分伴侣: '沈峥' });
  assert.equal(环.末状态().人物.苏婉.情感.名分伴侣, '沈峥');
});

test('空补丁继承上一楼，结算一次且保留源楼层', async () => {
  const 环 = 环境();
  await new Promise(resolve => setImmediate(resolve));
  环.新楼('user', '继续');
  const id = 环.新楼('assistant', '风吹过窗边。<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>');
  await 环.发事件('消息', id, 'normal');
  assert.equal(环.末状态().开局.已结算首轮, true);
  assert.equal(环.楼[0].data.stat_data.开局.已结算首轮, false);
  const 写入 = 环.楼[id].data;
  await 环.发事件('消息', id, 'normal');
  assert.equal(环.楼[id].data, 写入);
});

test('迁移前旧生产与工单均冻结，保留耗材和完工配置等待确认', async () => {
  const 粮 = { 名称: '粮食', 分类: '食物', 数量: 100, 归属: '聚落', 位置: '仓库' };
  const 初 = 初值({}, {
    名称: '青竹', 总人口: 2, 分工: { 工匠: 2 }, 设施: {
      水站: { 状态: '完好', 类型: '净水', 基础日产出: '水+20', 日耗: '燃料+1', 所需人手: 1, 投入人手: 1 },
      木工坊: { 状态: '完好', 基础日产出: '建材+10', 所需人手: 2, 投入人手: 2 },
    },
    建造队列: { 水站: { 操作: '新建', 工期天数: 1, 投入人手: 1, 完工配置: { 基础日产出: '水+100' } } },
  }, { 物资: { 库存: { 仓库_食物: 粮 } } });
  const { 更新 } = 环境(初);
  const 后 = await 更新('过一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(后.物资.库存.仓库_水, undefined);
  assert.equal(后.物资.库存.仓库_建材, undefined);
  assert.equal(后.聚落.设施.水站.基础日产出, '水+20');
  assert.ok(后.聚落.建造队列.水站);
  assert.match(后.记录.结算.报告, /等待职业派工迁移确认/);
  assert.equal(后.聚落.设施.水站.投入人手, 1);
  assert.equal(后.聚落.设施.木工坊.投入人手, 2);
  const 有项目 = 初值({}, { 名称: '青竹', 总人口: 2, 分工: { 工匠: 1 }, 建造队列: {
    水井: { 工期天数: 1, 投入人手: 1, 完工配置: { 基础日产出: '水+20' } },
  } }, { 物资: { 库存: { 仓库_食物: 粮 } } });
  const 项目 = 环境(有项目);
  const 竣工 = await 项目.更新('过一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(竣工.聚落.设施.水井, undefined);
  assert.equal(竣工.物资.库存.仓库_水, undefined);
  const 投产 = await 项目.更新('又过一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(投产.物资.库存.仓库_水, undefined);
  assert.deepEqual(投产.聚落.建造队列.水井, 有项目.聚落.建造队列.水井);
});

test('旧设施直接编辑被关闭，迁移后工程册派工并拒绝旧票据和分支', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 4, 设施: {
    雨棚: { 类型: '雨水收集棚', 等级: 1, 状态: '完好', 基础日产出: '水+20', 所需人手: 2, 投入人手: 0 },
  } }));
  await 环.就绪;
  const 编辑 = 环.服务.get('星陨数值编辑');
  assert.throws(() => 编辑.打开({ 组: '设施', 键: ['雨棚'] }, 0), /无法编辑|工程册/);
  assert.throws(() => 编辑.调设施人手({}, '青竹', '雨棚', 1), /建筑界面/);
  const 服务 = 环.服务.get('星陨之后_建筑');
  const 查看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  const 迁移票 = 查看().票据;
  assert.equal(服务.预览(迁移票, { 类型: '迁移' }).可执行, true);
  await 服务.提交(迁移票, { 类型: '迁移' });
  const ID = Object.keys(查看().系统.实例)[0];
  const 票据 = 查看().票据, 操作 = { 类型: '派工', 实例ID: ID, 职业派工: { 空闲: 1 } };
  assert.equal((await 服务.预览(票据, 操作)).可执行, true);
  await 服务.提交(票据, 操作);
  assert.equal(查看().系统.实例[ID].投入人手, 1);
  await assert.rejects(服务.提交(票据, 操作), /状态已变化/);
  const 当前票 = 查看().票据;
  环.楼[0].swipe_id = 1;
  await assert.rejects(服务.提交(当前票, { ...操作, 职业派工: { 空闲: 2 } }), /回复|分支|聊天/);
  环.楼[0].swipe_id = 0;
  assert.equal(查看().系统.实例[ID].投入人手, 1);
  assert.equal(环.楼.length, 1);
  assert.equal(环.请求.length, 0);
});

test('旧档人口减少不改写冻结派工，设施不能通过通用编辑绕过工程册', async () => {
  const 环 = 环境(初值({}, { 名称: '青竹', 总人口: 4, 设施: {
    木工坊: { 基础日产出: '建材+10', 所需人手: 3, 投入人手: 3 },
    农场: { 基础日产出: '食物+10', 所需人手: 2, 投入人手: 7 },
    水站: { 基础日产出: '水+10', 所需人手: 1, 投入人手: 1 },
  } }));
  assert.equal(读取设施派工(环.末状态().聚落).设施.get('木工坊').人手, 0);
  assert.equal(环.末状态().聚落.设施.木工坊.投入人手, 3);
  await 环.更新('营地居民离开了一名', { '/聚落/总人口': 3 });
  const 读 = 名 => 环.末状态().聚落.设施[名].投入人手;
  assert.deepEqual(['农场', '水站', '木工坊'].map(读), [7, 1, 3]);
  const 编辑 = 环.服务.get('星陨数值编辑'), 楼层 = 环.楼.length - 1;
  const 保存 = (键, 修改) => {
    const { 会话, 字段 } = 编辑.打开({ 组: '设施', 键: [键] }, 楼层);
    编辑.保存(会话, { ...Object.fromEntries(字段.map(项 => [项.键, 项.当前])), ...修改 });
  };
  assert.throws(() => 保存('木工坊', { 投入人手: '1' }), /无法编辑|工程册/);
  assert.throws(() => 保存('农场', { 投入人手: '3' }), /无法编辑|工程册/);
  assert.throws(() => 保存('农场', { 所需人手: '1' }), /无法编辑|工程册/);
  assert.deepEqual(['农场', '水站', '木工坊'].map(读), [7, 1, 3]);
});

test('迁移前旧设施和旧工程均冻结，不能使用自由完工配置', async () => {
  const 环 = 环境(初值({}, { 名称: '青竹', 总人口: 3, 民心: 60, 分工: { 工匠: 3 }, 设施: {
    木工坊: { 状态: '完好', 基础日产出: '建材+11', 所需人手: 3, 投入人手: 1, 投入岗位: '食物收集' },
    医务室: { 状态: '损坏', 基础日产出: '药品+6', 所需人手: 1, 投入人手: 1 },
  }, 建造队列: { 新墙: { 投入人手: 3, 工期天数: 1 } } }));
  const 新 = await 环.更新('过一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(新.物资.库存.仓库_建材, undefined);
  assert.equal(新.物资.库存.仓库_药品, undefined);
  assert.equal(新.聚落.设施.木工坊.投入人手, 1);
  assert.equal(新.聚落.建造队列.新墙.工期余量 ?? 0, 0);
});

test('跨月日结在首场本地攻城停下，战果确认一次，外地按不同日期分别排队', async () => {
  const 聚落 = { 名称: '青竹', 总人口: 600, 男性人数: 300, 女性人数: 300, 防御工事: '木质围栏',
    攻城: { 成为基地日: 2, 下次兽潮日: 4, 下次丧尸潮日: 5 } };
  const 提示环境 = 环境(初值({ 当前地点: '青竹' }, 聚落));
  await 提示环境.就绪;
  提示环境.新楼('user', '跳过31天');
  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }];
  await 提示环境.发事件('提示词', { chat, dryRun: false });
  assert.match(chat[0].content, /第 4 天有需要玩家决定的攻城/);
  const 场内 = 环境(初值({ 当前地点: '青竹' }, 聚落));
  const 停 = await 场内.更新('跳过31天', { '/记录/时间推进': { 分钟: 31 * 1440 }, '/世界/当前地点': '计划终点' });
  assert.equal(停.世界.天数, 4);
  assert.equal(停.世界.时间, '00:00');
  assert.equal(停.世界.当前地点, '青竹');
  assert.equal(停.聚落.攻城.待处理['4-兽潮'].需玩家, true);
  assert.equal(停.聚落.攻城.兽潮次数, 0);
  const 反馈 = { 编号: '4-兽潮', 结果: '守住', 伤亡: '无人阵亡', 工事损失: 5, 死亡人数: 0 };
  const 未选 = await 场内.更新('我们要守城吗？', { '/记录/攻城反馈': 反馈 });
  assert.equal(未选.聚落.攻城.兽潮次数, 0);
  const 收 = await 场内.更新('我们守城，整队撤回城内', { '/记录/攻城反馈': 反馈, '/聚落/工事耐久': 95 });
  assert.equal(收.聚落.攻城.兽潮次数, 1);
  assert.equal(收.聚落.工事耐久, 95);
  const 重复 = await 场内.更新('继续', { '/记录/攻城反馈': 反馈 });
  assert.equal(重复.聚落.工事耐久, 95);
  const 场外 = 环境(初值({ 当前地点: '敌方基地' }, 聚落));
  const 到 = await 场外.更新('跳过31天', { '/记录/时间推进': { 分钟: 31 * 1440 } });
  assert.equal(到.世界.天数, 33);
  assert.deepEqual(Object.keys(到.聚落.攻城.待处理), ['4-兽潮', '5-丧尸潮']);
  assert.equal(到.聚落.攻城.兽潮次数, 1);
  assert.equal(到.聚落.攻城.丧尸潮次数, 1);
  assert.equal(到.聚落.攻城.记录['4-兽潮'].已收到, false);
  assert.doesNotMatch(到.记录.结算.报告, /收到远方战报/);
  const 返回 = await 场外.更新('回青竹', { '/世界/当前地点': '青竹' });
  assert.equal(返回.聚落.攻城.记录['4-兽潮'].已收到, true);
  assert.match(返回.记录.结算.报告, /收到远方战报/);
});

test('重大远方攻城只在通讯可达时暂停，拒绝不推进同日时间，明确等待后可推进', async () => {
  const 聚落 = { 名称: '青竹', 总人口: 600, 男性人数: 300, 女性人数: 300, 防御工事: '木质围栏', 工事耐久: 10,
    攻城: { 成为基地日: 2, 下次兽潮日: 4 } };
  const 风险 = { 异兽压力: 85 };
  const 通讯 = { 设备: '高级手环', 联系人: { 青竹守军: { 所在: '青竹', 身份: '守军', 方式: '高级手环' } } };
  const 地址 = { 当前地点: '外地', 威胁对比: 风险 };
  const 可达 = 环境(初值(地址, 聚落, { 通讯 }));
  const 停 = await 可达.更新('快进五天', { '/记录/时间推进': { 分钟: 5 * 1440 } });
  assert.equal(停.世界.天数, 4);
  assert.equal(停.世界.时间, '00:00');
  assert.equal(停.聚落.攻城.待处理['4-兽潮'].远程, true);
  assert.equal(停.聚落.攻城.兽潮次数, 0);
  const 拒绝 = await 可达.更新('拒绝迎战。', { '/记录/时间推进': { 分钟: 180 } });
  assert.equal(拒绝.世界.时间, '00:00');
  assert.equal(拒绝.聚落.攻城.待处理['4-兽潮'].决定, undefined);
  const 等待 = await 可达.更新('我选择等待。', { '/记录/时间推进': { 分钟: 180 } });
  assert.equal(等待.世界.时间, '03:00');
  assert.equal(等待.聚落.攻城.待处理['4-兽潮'].决定, '等待');
  const 失联 = 环境(初值(地址, 聚落, { 通讯: { ...通讯, 阻隔: true } }));
  const 自动 = await 失联.更新('快进五天', { '/记录/时间推进': { 分钟: 5 * 1440 } });
  assert.equal(自动.世界.天数, 7);
  assert.match(自动.聚落.攻城.记录['4-兽潮'].结果, /失守/);
  assert.ok(自动.聚落.总人口 < 600);
  assert.equal(自动.聚落.男性人数 + 自动.聚落.女性人数, 自动.聚落.总人口);
  assert.equal(自动.聚落.攻城.记录['4-兽潮'].已收到, false);
});

test('长跳时新排定的攻城也会截断，并丢弃终点补丁', async () => {
  const 初 = 初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 600, 防御工事: '木质围栏' });
  const { 更新 } = 环境(初);
  const 后 = await 更新('跳过60天', { '/记录/时间推进': { 分钟: 60 * 1440 }, '/世界/当前地点': '原计划目的地' });
  assert.equal(后.世界.当前地点, '青竹');
  assert.equal(后.世界.天数, 38);
  assert.equal(后.聚落.攻城.待处理['38-丧尸潮'].需玩家, true);
});

test('第 1 天 11:50 才触发冲击，脚本接管世界状态并接受当下的首次觉醒', async () => {
  const 初 = 初值({ 天数: 1, 时间: '10:30', 灵气浓度: '稀薄', 威胁对比: { 周边最强丧尸: 0, 周边最强异兽: 0 } }, {},
    { 开局: { 已完成: true, 时间点: '陨石当天', 灵气冲击已发生: false } });
  const 提示 = 环境(初);
  await 提示.就绪;
  提示.新楼('user', '等到下午');
  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }];
  await 提示.发事件('提示词', { chat, dryRun: false });
  assert.match(chat[0].content, /第 1 天 11:50 触发，距今 80 分钟/);
  assert.match(chat[0].content, /取消本轮剩余快进/);

  const { 更新 } = 环境(初);
  const 前 = await 更新('等一会儿', {
    '/记录/时间推进': { 分钟: 79 }, '/开局/灵气冲击已发生': true,
    '/世界/威胁对比/周边最强丧尸': 2, '/世界/灵气浓度': '普通', '/通讯/设备': '无',
    '/人物/陆知行/实力/阶位': 1, '/人物/陆知行/实力/主异能/名称': '空间',
  });
  assert.equal(前.世界.时间, '11:49');
  assert.equal(前.开局.灵气冲击已发生, false);
  assert.equal(前.世界.当前世界最高阶, 0);
  assert.equal(前.世界.威胁对比.周边最强丧尸, 0);
  assert.equal(前.世界.灵气浓度, '稀薄');
  assert.equal(前.通讯.设备, '手机');
  assert.equal(前.人物.陆知行.实力.阶位, 0);
  assert.equal(前.人物.陆知行.实力.主异能.名称, '无');
  const 后 = await 更新('等一分钟', {
    '/记录/时间推进': { 分钟: 1 }, '/人物/陆知行/实力/阶位': 1, '/人物/陆知行/实力/主异能/名称': '空间',
  });
  assert.equal(后.世界.时间, '11:50');
  assert.equal(后.开局.灵气冲击已发生, true);
  assert.equal(后.世界.威胁对比.周边最强丧尸, 1);
  assert.equal(后.世界.威胁对比.周边最强异兽, 1);
  assert.equal(后.世界.灵气浓度, '普通');
  assert.equal(后.通讯.设备, '无');
  assert.equal(后.通讯.范围, '仅身边');
  assert.equal(后.人物.陆知行.实力.阶位, 1);
  assert.equal(后.人物.陆知行.能力池.灵气值, 50);
  assert.match(后.记录.结算.报告, /【灵气冲击】第 1 天 11:50/);
});

test('前一天开局跨午夜仍未灾变，快进跨过冲击会停在现场并丢弃终点补丁', async () => {
  const 初 = 初值({ 天数: 0, 时间: '23:59', 灵气浓度: '稀薄', 威胁对比: { 周边最强丧尸: 0, 周边最强异兽: 0 } }, {},
    { 开局: { 已完成: true, 时间点: '灾变前一天' } });
  const { 更新 } = 环境(初);
  const 午夜 = await 更新('等一分钟', { '/记录/时间推进': { 分钟: 1 } });
  assert.equal(午夜.世界.时间, '00:00');
  assert.equal(午夜.世界.天数, 1);
  assert.equal(午夜.开局.灵气冲击已发生, false);

  const 现场 = await 更新('等到后天去避难所', {
    '/记录/时间推进': { 分钟: 2880 }, '/世界/当前地点': '远处避难所', '/人物/陆知行/实力/阶位': 3,
  });
  assert.equal(现场.世界.时间, '11:50');
  assert.equal(现场.世界.天数, 1);
  assert.equal(现场.世界.当前地点, '甲地');
  assert.equal(现场.人物.陆知行.实力.阶位, 0);
  const 续 = await 更新('查看现场', {
    '/记录/时间推进': { 分钟: 1 }, '/人物/陆知行/实力/阶位': 1, '/人物/陆知行/实力/主异能/名称': '空间',
  });
  assert.equal(续.世界.时间, '11:51');
  assert.equal(续.人物.陆知行.实力.阶位, 1);
  assert.equal(续.记录.最近事件.filter(项 => 项.includes('第1天 11:50')).length, 1);
  assert.doesNotMatch(续.记录.结算.报告, /【灵气冲击】/);
});

test('AI 补开局阶位后，脚本计算实力并保留已受的伤，不发放旧技能且拒绝模型直改灵气', async () => {
  const 初 = 初值({ 天数: 90 }, {}, {
    开局: { 已完成: true, 时间点: '三个月', 脚本初始化实力: true, 待补全: ['陆知行：阶位（不超过 4 阶）'] },
    人物: { 陆知行: { 能力池: { 生命: 79 }, 实力: { 主异能: { 名称: '空间', 品级: 'A' } } } },
  });
  const 环 = 环境(初);
  const 无效 = await 环.更新('补开局', { '/人物/陆知行/实力/阶位': 8 });
  assert.equal(无效.人物.陆知行.实力.阶位, 0);
  assert.ok(无效.开局.待补全明细.some(项 => 项.路径.at(-1) === '阶位'));
  const 后 = await 环.更新('继续补开局', {
    '/人物/陆知行/实力/阶位': 2, '/人物/陆知行/实力/五维/体质': 50,
    '/人物/陆知行/实力/修炼进度': 90, '/人物/陆知行/能力池/灵气上限': 999,
  });
  assert.equal(后.人物.陆知行.实力.阶位, 2);
  assert.equal(后.人物.陆知行.实力.五维.体质, 12);
  assert.equal(后.人物.陆知行.实力.修炼进度, 0);
  assert.equal(后.人物.陆知行.能力池.生命, 79);
  assert.equal(后.人物.陆知行.能力池.生命上限, 121);
  assert.equal(后.人物.陆知行.能力池.灵气值, 55);
  assert.equal(后.人物.陆知行.能力池.灵气上限, 55);
  assert.equal(后.人物.陆知行.实力.技能, undefined);
  assert.equal(后.开局.待补全明细.length, 0);
  const 续 = await 环.更新('模型尝试消耗五点灵气', { '/人物/陆知行/能力池/灵气值': 50 });
  assert.equal(续.人物.陆知行.能力池.灵气值, 55);
  assert.equal(续.人物.陆知行.实力.技能, undefined);
});

test('已选阶位和品级不会被模型直接覆盖，待补项保留且不从旧技能表发放技能', async () => {
  const 初 = 初值({ 天数: 600 }, {}, {
    开局: { 已完成: true, 时间点: '一年', 脚本初始化实力: true, 待补全: ['林星：主异能品级'] },
    人物: { 陆知行: {}, 林星: { 实力: { 阶位: 5, 主异能: { 名称: '风', 品级: 'F' } } } },
  });
  const { 更新 } = 环境(初);
  const 不符 = await 更新('补品级', { '/人物/林星/实力/主异能/品级': 'F' });
  assert.equal(不符.人物.林星.实力.阶位, 5);
  assert.equal(不符.人物.林星.实力.技能, undefined);
  assert.ok(不符.开局.待补全明细.some(项 => 项.路径.at(-1) === '品级'));
  const 补完 = await 更新('按阶位重填品级', { '/人物/林星/实力/主异能/品级': 'E' });
  assert.equal(补完.人物.林星.实力.阶位, 5);
  assert.equal(补完.人物.林星.实力.主异能.品级, 'F');
  assert.equal(补完.人物.林星.实力.技能, undefined);
  assert.ok(补完.开局.待补全明细.some(项 => 项.路径.at(-1) === '品级'));
});

function 旅途初值() {
  return 初值({
    天数: 90, 当前地点: '浦江城',
    地图: Object.fromEntries(['浦江城', '九峰岭', '铁港', '淀湖渡'].map(地点 => [地点, { 状态: '已知', 路线: '可通行' }])),
    路段: { 岭口铁港: { 起: '九峰岭', 到: '铁港', 方式: '地面', 状态: '已确认', 最短天数: 4, 最长天数: 4, 依据: '本队勘测' } },
  });
}

test('问路保持时钟与到访记录，确认出发后按中点完成多个路段', async () => {
  const 环 = 环境(旅途初值()), 路线 = '从浦江城经九峰岭到铁港';
  const 查 = await 环.更新(路线 + '要多久？', {
    '/记录/时间推进': { 分钟: 1440 }, '/世界/当前地点': '九峰岭', '/世界/地图/九峰岭/最后到访天数': 91,
  });
  assert.equal(查.世界.天数, 90);
  assert.equal(查.世界.当前地点, '浦江城');
  assert.equal(查.世界.地图.九峰岭.最后到访天数, 0);
  assert.equal(查.世界.行程, undefined);
  const 到 = await 环.更新('那就出发', {
    '/记录/行程反馈': { 完成路段: 2 }, '/记录/时间推进': { 分钟: 1 },
  }, '队伍穿过九峰岭，四天后抵达铁港。');
  assert.equal(到.世界.天数, 103);
  assert.equal(到.世界.当前地点, '铁港');
  assert.equal(到.人物.陆知行.位置, '铁港');
  assert.equal(到.世界.地图.九峰岭.最后到访天数, 99);
  assert.equal(到.世界.地图.铁港.最后到访天数, 103);
  assert.equal(到.世界.行程, undefined);
  assert.equal(到.记录.行程反馈, undefined);

  const 提示 = 环境(旅途初值());
  await 提示.就绪;
  提示.新楼('user', '我们' + 路线);
  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }];
  await 提示.发事件('提示词', { chat, dryRun: false });
  assert.match(chat[0].content, /已确认出发.*浦江城→九峰岭 9 天.*九峰岭→铁港 4 天/);
});

test('途中遇到选择会保存已走分钟，玩家继续后只走剩余时间', async () => {
  const { 更新 } = 环境(旅途初值()), 路线 = '我们从浦江城经九峰岭到铁港';
  const 停在 = '断桥旁有两条岔路';
  const 半途 = await 更新(路线, {
    '/记录/行程反馈': { 完成路段: 1, 本段经过: 1440, 停在 }, '/世界/当前地点': '铁港',
    '/世界/地图/铁港/最后到访天数': 103,
  }, `队伍经过九峰岭。一日后，${停在}。`);
  assert.equal(半途.世界.天数, 100);
  assert.equal(半途.世界.当前地点, '九峰岭→铁港途中');
  assert.equal(半途.世界.行程.本段已走, 1440);
  assert.equal(半途.世界.地图.铁港.最后到访天数, 0);
  const 等待 = await 更新('停下观察桥下', {});
  assert.equal(等待.世界.行程.停在, 停在);
  assert.equal(等待.世界.天数, 100);
  const 到达 = await 更新('沿岸绕开断桥，继续赶路', { '/记录/行程反馈': { 完成路段: 1 } });
  assert.equal(到达.世界.天数, 103);
  assert.equal(到达.世界.当前地点, '铁港');
  assert.equal(到达.世界.行程, undefined);
});

test('路段只有耗时下限时，自动行程停在已有完整耗时的最后一点', async () => {
  const { 更新 } = 环境(旅途初值());
  const 后 = await 更新('我们从浦江城经九峰岭到淀湖渡', {
    '/记录/行程反馈': { 完成路段: 1 }, '/世界/当前地点': '淀湖渡',
    '/世界/地图/淀湖渡/最后到访天数': 99, '/世界/地图/淀湖渡/状态': '已探索',
  });
  assert.equal(后.世界.天数, 99);
  assert.equal(后.世界.当前地点, '九峰岭');
  assert.equal(后.世界.地图.淀湖渡.最后到访天数, 0);
  assert.equal(后.世界.地图.淀湖渡.状态, '已知');
  assert.match(后.记录.结算.报告, /淀湖渡 的完整耗时未确认/);
});

test('饱食度和水分只沿时钟扣减，拆成多轮跨日不会重复扣减', async () => {
  const 初 = 初值({ 天数: 90, 时间: '06:00' });
  const 分开 = 环境(初), 一次 = 环境(初);
  const 三小时 = await 分开.更新('歇三个小时', {
    '/记录/时间推进': { 分钟: 180 }, '/人物/陆知行/生存/饱食度': 1, '/人物/陆知行/生存/水分': 1,
  });
  assert.equal(三小时.人物.陆知行.生存.饱食度, 97);
  assert.equal(三小时.人物.陆知行.生存.水分, 97);
  const 六小时 = await 分开.更新('再过三个小时', { '/记录/时间推进': { 分钟: 180 } });
  assert.equal(六小时.人物.陆知行.生存.饱食度, 94);
  assert.equal(六小时.人物.陆知行.生存.水分, 93);
  const 翌日 = await 分开.更新('再过十八小时', { '/记录/时间推进': { 分钟: 1080 } });
  const 整日 = await 一次.更新('明天再说', { '/记录/时间推进': { 分钟: 1440 } });
  assert.deepEqual(翌日.人物.陆知行.生存, 整日.人物.陆知行.生存);
  assert.equal(翌日.人物.陆知行.生存.饱食度, 75);
  assert.equal(翌日.人物.陆知行.生存.水分, 70);
  assert.match(翌日.记录.结算.报告, /【干粮】/);
});

test('背包能用主角背包和在基地可取用的食水，口粮仍独立结算', async () => {
  const 物 = (名称, 分类, 归属, 位置 = '随身') => ({ 名称, 分类, 归属, 位置, 数量: 2, 单位: '份' });
  const 初 = 初值({ 天数: 90, 时间: '06:00', 当前地点: '青竹' }, { 名称: '青竹', 总人口: 1 }, {
    人物: { 陆知行: { 状态: '在聚落', 位置: '青竹', 生存: { 饱食度: 35, 水分: 65 } }, 沈峥: {} },
    物资: { 库存: { 饼干: 物('饼干', '食物', '陆知行'), 箱水: 物('箱水', '饮水', '陆知行'),
      仓库_食物: 物('公粮', '食物', '聚落', '仓库'), 仓库_水: 物('公用水', '饮水', '聚落', '仓库'),
      沈峥罐头: 物('罐头', '食物', '沈峥') } },
  });
  const 环 = 环境(初);
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_背包食水');
  const 票据 = 服务.查看(初, 0).票据;
  assert.deepEqual([...服务.查看(初, 0).选项.map(项 => 项.键)], ['饼干', '箱水', '仓库_食物', '仓库_水']);
  const 食用 = await 服务.消耗(票据, '仓库_食物');
  assert.equal(食用.恢复, 40);
  const 饮用 = await 服务.消耗(票据, '箱水');
  assert.equal(饮用.恢复, 35);
  await assert.rejects(服务.消耗(票据, '箱水'), /水分已满/);
  await assert.rejects(服务.消耗(票据, '沈峥罐头'), /无法取用/);
  assert.equal(环.末状态().人物.陆知行.生存.饱食度, 75);
  assert.equal(环.末状态().人物.陆知行.生存.水分, 100);
  assert.equal(环.末状态().物资.库存.仓库_食物.数量, 1);
  assert.equal(环.末状态().物资.库存.箱水.数量, 1);
  const 翌日 = await 环.更新('待到第二天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(翌日.物资.库存.仓库_食物.数量, 0);
  assert.equal(翌日.物资.库存.仓库_水.数量, 1);
  assert.equal(翌日.物资.库存.箱水.数量, 1);
  assert.equal(翌日.人物.陆知行.生存.饱食度, 75);
  assert.equal(翌日.人物.陆知行.生存.水分, 75);
  const 门外 = await 环.更新('出城门', { '/世界/当前地点': '青竹·城外' });
  assert.ok(服务.查看(门外, 环.楼.length - 1).选项.some(项 => 项.来源 === '基地仓库'));
  const 外出 = await 环.更新('去野外', { '/世界/当前地点': '树林' });
  assert.ok(服务.查看(外出, 环.楼.length - 1).选项.every(项 => 项.来源 !== '基地仓库'));
});

test('背包选择同场队友后按所选来源扣食水，离队或已满时拒绝消耗', async () => {
  const 物 = (名称, 归属, 分类 = '食物', 位置 = '随身') => ({ 名称, 归属, 分类, 位置, 数量: 2 });
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹' }, {
    人物: { 陆知行: { 状态: '同行', 位置: '青竹' }, 沈峥: { 状态: '同行', 位置: '青竹', 生存: { 饱食度: 32, 水分: 95 } },
      远队友: { 状态: '同行', 位置: '远处' }, 居民: { 状态: '在聚落', 位置: '青竹' } },
    物资: { 库存: { 饼干: 物('饼干', '陆知行'), 罐头: 物('罐头', '陆知行'), 远队粮: 物('远队粮', '远队友'),
      仓库_水: 物('净水', '聚落', '饮水', '仓库'), 班用水: 物('班用水', '陆知行', '饮水') } },
  }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_背包食水');
  const 初 = 环.末状态();
  assert.equal(服务.查看(初, 0).目标, '陆知行');
  const { 票据, 人员, 选项 } = 服务.查看(初, 0, '沈峥');
  assert.deepEqual([...人员], ['陆知行', '沈峥']);
  assert.deepEqual(选项.map(项 => 项.键).join(','), '饼干,罐头,仓库_水,班用水');

  const html = readPackedBottom(卡);
  const [, js] = /<script>([\s\S]*?)<\/script>/.exec(html);
  const 控件 = new Map();
  const 页面 = { document: { querySelector: () => ({ addEventListener: (类型, 回调) => 控件.set(类型, 回调) }) },
    window: {}, getCurrentCharacterId: () => 'fixture-character',
    getCurrentMessageId: () => 0, waitGlobalInitialized: async () => {}, 星陨之后_背包食水: 服务 };
  runInNewContext(packedBottomPrelude(js,
    'globalThis.食水界面 = { 挂背包食水, 读背包食水, 背包食水区 }; });'), 页面);
  const 界面 = 页面.食水界面;
  界面.挂背包食水(() => 界面.读背包食水(环.末状态(), 0));
  await new Promise(resolve => setImmediate(resolve));
  控件.get('change')({ target: { closest: () => ({ value: '沈峥' }) } });
  assert.match(界面.背包食水区(环.末状态()), /value="沈峥" selected.*饱食度 32\/100/);
  await 控件.get('click')({ target: { closest: () => ({ dataset: { xingyunFood: '罐头' } }) } });
  assert.equal(环.末状态().人物.沈峥.生存.饱食度, 72);
  assert.equal(环.末状态().人物.陆知行.生存.饱食度, 100);
  assert.equal(环.末状态().物资.库存.罐头.数量, 1);
  assert.equal((await 服务.消耗(票据, '仓库_水', '食水', '沈峥')).恢复, 5);
  await assert.rejects(服务.消耗(票据, '班用水', '食水', '沈峥'), /水分已满/);
  assert.equal(环.末状态().物资.库存.班用水.数量, 2);
  await assert.rejects(服务.消耗(票据, '饼干', '食水', '居民'), /不在场或已离队/);

  const 编辑 = 环.服务.get('星陨数值编辑');
  const { 会话, 字段 } = 编辑.打开({ 组: '人物资料', 键: ['沈峥'] }, 0);
  编辑.保存(会话, { ...Object.fromEntries(字段.map(f => [f.键, f.当前])), 状态: '在聚落' });
  await assert.rejects(服务.消耗(票据, '罐头', '食水', '沈峥'), /不在场或已离队/);
  assert.equal(服务.查看(环.末状态(), 0, '沈峥').目标, '陆知行');
  assert.equal(环.末状态().物资.库存.罐头.数量, 1);
  await 环.更新('继续', {});
  await assert.rejects(服务.消耗(票据, '饼干'), /聊天或回复分支已变化/);
});

test('食用一份后实时启用下一次点击，饱食度到 100 才禁用该食物', async () => {
  const 键 = '随身_仓库_食物';
  const 初 = 初值({ 当前地点: '江畔' }, { 名称: '江畔' }, {
    全局: { 当前路线: '季伯常' }, 人物: { 季伯常: { 状态: '在聚落', 位置: '江畔', 生存: { 饱食度: 47 } } },
    物资: { 库存: { [键]: { 名称: '仓库_食物', 分类: '食物', 归属: '季伯常', 位置: '随身', 数量: 20, 单位: '份' } } },
  });
  const 环 = 环境(初);
  await 环.就绪;
  let 通知 = 0;
  环.ctx.eventEmit = () => { 通知++; return new Promise(() => {}); };
  const 服务 = 环.服务.get('星陨之后_背包食水');
  const html = readPackedBottom(卡);
  const [, js] = /<script>([\s\S]*?)<\/script>/.exec(html);
  const 事件 = new Map();
  let 按钮, 显示 = '';
  const 页 = { addEventListener: (名, 函数) => 事件.set(名, 函数), querySelectorAll: () => [按钮] };
  const 文档 = { querySelector: () => 页, activeElement: undefined };
  const 上下文 = { document: 文档, window: {}, getCurrentCharacterId: () => 'fixture-character',
    waitGlobalInitialized: async () => 服务, 星陨之后_背包食水: 服务 };
  runInNewContext(packedBottomPrelude(js,
    'globalThis.食水界面 = { 挂背包食水, 读背包食水, 背包食水区 }; });'), 上下文);
  const 界面 = 上下文.食水界面;
  const 渲染 = () => {
    const s = 环.末状态();
    界面.读背包食水(s, 0);
    显示 = 界面.背包食水区(s);
    const 行 = 显示.match(/<button\b[^>]*data-xingyun-food="随身_仓库_食物"[^>]*>/)?.[0] ?? '';
    按钮 = { dataset: { xingyunFood: 键 }, disabled: !行 || /\sdisabled\b/.test(行), focus() { 文档.activeElement = this; } };
  };
  界面.挂背包食水(渲染);
  await new Promise(resolve => setImmediate(resolve));
  const 点一下 = () => 事件.get('click')({ target: { closest: () => 按钮 } });

  assert.equal(按钮.disabled, false);
  按钮.focus();
  点一下();
  点一下();
  assert.match(显示, /饱食度 87\/100/);
  assert.equal(环.末状态().物资.库存[键].数量, 19);
  assert.equal(按钮.disabled, false);
  assert.equal(文档.activeElement, 按钮);

  await 环.发事件('生成开始', 'normal', {}, false);
  渲染();
  assert.equal(按钮.disabled, true);
  assert.match(显示, /role="status">酒馆正在生成聊天回复。/);
  await 环.发事件('生成结束');
  渲染();
  assert.equal(按钮.disabled, false);
  点一下();
  assert.match(显示, /饱食度 100\/100/);
  assert.match(显示, /data-xingyun-food="随身_仓库_食物" disabled title="饱食度已满。"/);
  assert.equal(环.末状态().物资.库存[键].数量, 18);
  点一下();
  assert.equal(环.末状态().物资.库存[键].数量, 18);
  await Promise.resolve();
  assert.equal(通知, 2);
});

test('基地在午夜分别核算食物和水，配给各自补至至少 80', async () => {
  for (const [食物, 水, 饱食度, 水分] of [[2, 1, 80, 42], [1, 2, 28, 80], [2, 2, 80, 80]]) {
    const 初 = 初值({ 天数: 90, 时间: '23:59', 当前地点: '青竹' }, { 名称: '青竹', 总人口: 2 }, {
      人物: { 陆知行: { 状态: '在聚落', 位置: '青竹', 生存: { 饱食度: 28, 水分: 42 } },
        居民: { 状态: '在聚落', 位置: '青竹', 生存: { 饱食度: 95, 水分: 96 } } },
      物资: { 库存: { 仓库_食物: { 分类: '食物', 数量: 食物 }, 仓库_水: { 分类: '饮水', 数量: 水 } } },
    });
    const 后 = await 环境(初).更新('等到零点', { '/记录/时间推进': { 分钟: 1 } });
    assert.equal(后.人物.陆知行.生存.饱食度, 饱食度);
    assert.equal(后.人物.陆知行.生存.水分, 水分);
    assert.equal(后.人物.居民.生存.饱食度, 95);
    assert.equal(后.人物.居民.生存.水分, 96);
  }
});

test('药品集中显示，连续点击逐份消耗并按生命上限恢复', async () => {
  const 药 = { 名称: '急救药', 分类: '药品', 单位: '片', 数量: 2, 说明: '开封后密封保存' };
  const 初 = 初值({ 当前地点: '青竹' }, { 名称: '青竹' }, {
    人物: { 陆知行: { 状态: '在聚落', 位置: '青竹', 能力池: { 生命: 35, 生命上限: 120 } }, 沈峥: {} },
    物资: { 库存: {
      急救药: { ...药, 归属: '陆知行', 位置: '空间储物' },
      备用药: { ...药, 归属: '陆知行', 位置: '随身' },
      私人药: { ...药, 归属: '沈峥', 位置: '随身' },
      仓库_药: { ...药, 归属: '聚落', 位置: '仓库', 数量: 1 },
      金丹: { ...药, 名称: '金丹', 分类: '丹药', 归属: '陆知行', 位置: '随身' },
    } },
  });
  const 环 = 环境(初);
  await 环.就绪;
  const 楼层 = 环.新楼('assistant', '当前回复');
  Object.assign(环.楼[楼层], { swipe_id: 1, swipes: ['另一回复', '当前回复'] });
  const 服务 = 环.服务.get('星陨之后_背包食水');
  const 初票据 = 服务.查看(初, 楼层).票据;
  assert.equal(初票据.状态来源.楼层, 0);
  const html = readPackedBottom(卡);
  const [, js] = /<script>([\s\S]*?)<\/script>/.exec(html);
  let 处理;
  const 页面 = {
    document: { querySelector: () => ({ addEventListener: (_, 回调) => { 处理 = 回调; } }) },
    window: {}, getCurrentCharacterId: () => 'fixture-character',
    getCurrentMessageId: () => 楼层, waitGlobalInitialized: async () => {},
    星陨之后_背包食水: 服务,
  };
  runInNewContext(packedBottomPrelude(js,
    'let 上次; globalThis.测试药品 = { 挂背包食水, 读背包食水, 背包药品区, 背包食水区, 背包页, 库存页 }; });'), 页面);
  const 界面 = 页面.测试药品, 状态 = () => 环.末状态() ?? 初;
  assert.match(界面.背包药品区(初), /data-xingyun-medicine="急救药" disabled/);
  界面.挂背包食水(() => 界面.读背包食水(状态(), 楼层));
  await new Promise(resolve => setImmediate(resolve));
  const 药品区 = () => 界面.背包药品区(状态());
  assert.match(药品区(), /<div class="sec-h">药品<\/div>/);
  assert.match(药品区(), /生命 35\/120/);
  assert.match(药品区(), /data-xingyun-medicine="急救药"\s*>使用 1片（\+40 生命）/);
  assert.match(药品区(), /开封后密封保存/);
  assert.match(药品区(), /data-xingyun-transfer="入库" data-item-key="急救药"/);
  assert.doesNotMatch(药品区(), /data-item-key="仓库_药"|data-xingyun-medicine="仓库_药"/);
  assert.match(界面.库存页(状态(), false), /data-xingyun-transfer="取出" data-item-key="仓库_药"/);
  assert.doesNotMatch(药品区(), /data-xingyun-medicine="私人药"/);
  assert.doesNotMatch(界面.背包页(初) + 界面.背包食水区(初), /data-item-key="(?:急救药|备用药|私人药|仓库_药)"/);
  assert.match(界面.背包页(初), /data-item-key="金丹"/);
  await assert.rejects(服务.消耗(初票据, '金丹', '药品'), /无法取用/);
  await assert.rejects(服务.消耗(初票据, '急救药'), /无法取用/);
  const 点击 = 键 => 处理({ target: { closest: () => ({ dataset: { xingyunMedicine: 键 } }) } });
  await Promise.all([点击('急救药'), 点击('急救药')]);
  assert.equal(状态().人物.陆知行.能力池.生命, 75);
  assert.equal(状态().物资.库存.急救药.数量, 1);
  await 点击('急救药');
  assert.equal(状态().人物.陆知行.能力池.生命, 115);
  assert.equal(状态().物资.库存.急救药, undefined);
  assert.match(药品区(), /data-xingyun-medicine="备用药"\s*>使用 1片（\+5 生命）/);
  await 点击('备用药');
  assert.equal(状态().人物.陆知行.能力池.生命, 120);
  assert.equal(状态().物资.库存.仓库_药.数量, 1);
  assert.equal(状态().物资.资源汇总.药品, 4);
  assert.match(药品区(), /已使用急救药，生命 \+5/);
  assert.match(药品区(), /data-xingyun-medicine="备用药" disabled/);
  await assert.rejects(服务.消耗(初票据, '备用药', '药品'), /生命已满/);
  assert.equal(状态().物资.库存.备用药.数量, 1);
  环.楼[楼层].swipe_id = 0;
  await assert.rejects(服务.消耗(初票据, '备用药', '药品'), /回复分支已变化/);
  assert.equal(初.人物.陆知行.能力池.生命, 35);
  assert.equal(环.请求.length, 0);
});

test('背包和库存的明确转移按钮同步转一份，字段顺序和未返回的通知不影响点击', async () => {
  const 水 = { 名称: '净水', 分类: '饮水', 数量: 2, 单位: '瓶', 说明: '标记 "A&B <2>"' };
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹' }, { 物资: { 库存: {
    水: { ...水, 归属: '陆知行', 位置: '随身' }, 仓库_水: { ...水, 归属: '聚落', 位置: '仓库' },
    队友饼: { 名称: '队友的饼干', 分类: '食物', 归属: '沈峥', 位置: '空间储物' },
    小刀: { 名称: '小刀', 分类: '武器', 归属: '陆知行', 位置: '随身' },
  } } }));
  await 环.就绪;
  const html = readPackedBottom(卡);
  const [, js] = /<script>([\s\S]*?)<\/script>/.exec(html);
  const 控件 = new Map();
  const 页面 = {
    document: { querySelector: () => ({ addEventListener: (类型, 处理) => 控件.set(类型, 处理) }) },
    window: {}, getCurrentCharacterId: () => 'fixture-character',
    getCurrentMessageId: () => 0, waitGlobalInitialized: async () => {},
    星陨之后_物资转移: 环.服务.get('星陨之后_物资转移'), 星陨之后_背包食水: 环.服务.get('星陨之后_背包食水'),
  };
  runInNewContext(packedBottomPrelude(js,
    'let 上次; globalThis.测试转移 = { 挂物资转移, 读物资转移, 物资转移状态, 背包页, 库存页, 挂背包食水, 读背包食水, 背包食水区 }; });'), 页面);
  const 界面 = 页面.测试转移;
  assert.match(界面.背包食水区(环.末状态()), /净水/);
  const 刷新 = () => {
    const s = 环.末状态();
    界面.读物资转移(s, 0);
    界面.读背包食水(s, 0);
  };
  界面.挂背包食水(刷新);
  界面.挂物资转移(刷新);
  await new Promise(resolve => setImmediate(resolve));
  const 刷新队列 = [], 刷新时禁用 = [];
  环.ctx.setTimeout = 回调 => 刷新队列.push(回调);
  环.ctx.eventEmit = () => {
    刷新时禁用.push(页面.星陨之后_物资转移.查看(环.末状态(), 0).禁用);
    return new Promise(() => {});
  };
  assert.match(界面.物资转移状态(), /role="status"/);
  const 背包 = 界面.背包页(环.末状态());
  const 食水 = 界面.背包食水区(环.末状态());
  assert.match(背包, /data-xingyun-transfer="入库" data-item-key="小刀"[^>]*>入库 1个/);
  assert.doesNotMatch(背包, /data-item-key="(?:水|队友饼)"/);
  assert.equal([...食水.matchAll(/data-item-key="水"/g)].length, 1);
  assert.match(食水, /data-xingyun-transfer="入库" data-item-key="水"[^>]*>入库 1瓶/);
  assert.doesNotMatch(食水, /data-xingyun-food="队友饼"/);
  assert.match(界面.库存页(环.末状态(), true), /data-xingyun-transfer="取出" data-item-key="仓库_水"[^>]*>取出 1瓶/);
  assert.match(界面.库存页(环.末状态(), true), /仓库库存汇总.*<b>2<\/b><small>水<\/small>/);
  assert.doesNotMatch(背包 + 食水, /data-item-key="仓库_水"/);
  assert.match(食水, /data-xingyun-food="仓库_水" disabled/);
  const 按钮 = (html, 键, 方向) => {
    const 标记 = html.match(/<button\b[^>]*>/g).find(项 => 项.includes(`data-item-key="${键}"`) && 项.includes(`data-xingyun-transfer="${方向}"`));
    assert.ok(标记);
    const 属性 = Object.fromEntries([...标记.matchAll(/data-([\w-]+)="([^"]*)"/g)].map(([, 名, 值]) => [
      名.replace(/-([a-z])/g, (_, 字母) => 字母.toUpperCase()),
      值.replace(/&(quot|amp|lt|gt);/g, (_, 实体) => ({ quot: '"', amp: '&', lt: '<', gt: '>' })[实体]),
    ]));
    return { dataset: 属性 };
  };
  const 点 = (按钮, transferReason) => 控件.get('click')({ target: { closest: () => ({
    dataset: { ...按钮.dataset, transferReason },
  }) } });
  const 存水 = 按钮(食水, '水', '入库');
  await 环.发事件('生成开始', 'normal', {}, false);
  点(存水, '正在生成或结算。');
  assert.match(界面.物资转移状态(), /正在生成或结算/);
  assert.equal(环.末状态().物资.库存.水.数量, 2);
  await 环.发事件('生成结束');
  const 重排 = 环.末状态();
  重排.物资.库存.水 = Object.fromEntries(Object.entries(重排.物资.库存.水).reverse());
  环.ctx.__星陨结算__.写快照变量({ stat_data: 重排 }, { type: 'message', message_id: 0 });
  assert.equal(点(存水), undefined, '转移的点击处理必须当场完成');
  assert.match(界面.物资转移状态(), /已存入仓库 净水 ×1瓶/);
  assert.equal(环.末状态().物资.库存.水.数量, 1);
  assert.equal(环.末状态().物资.库存.仓库_水.数量, 3);
  assert.match(界面.库存页(环.末状态(), true), /<b>3<\/b><small>水<\/small>/);
  const 取水 = 按钮(界面.库存页(环.末状态(), true), '仓库_水', '取出');
  assert.equal(刷新时禁用.length, 0);
  刷新队列.shift()();
  点(取水);
  assert.equal(环.末状态().物资.库存.水.数量, 2);
  assert.equal(环.末状态().物资.库存.仓库_水.数量, 2);
  assert.equal(环.末状态().物资.资源汇总.水, 4);
  点(取水, '正在生成或结算。');
  assert.equal(环.末状态().物资.库存.仓库_水.数量, 1);
  assert.equal(环.末状态().物资.库存.水.数量, 3);
  assert.match(界面.库存页(环.末状态(), true), /<b>1<\/b><small>水<\/small>/);
  assert.equal(刷新队列.length, 2);
  for (const 刷新 of 刷新队列) 刷新();
  assert.deepEqual(刷新时禁用, ['', '', '']);
  const 换货 = 环.末状态();
  换货.物资.库存.仓库_水.说明 = '另一批次';
  环.ctx.__星陨结算__.写快照变量({ stat_data: 换货 }, { type: 'message', message_id: 0 });
  点(取水);
  assert.match(界面.物资转移状态(), /这项物资已经变更/);
  assert.equal(环.末状态().物资.库存.仓库_水.数量, 1);
  点(按钮(界面.库存页(环.末状态(), true), '仓库_水', '取出'));
  assert.equal(环.末状态().物资.库存.仓库_水.数量, 0);
  const 现行服务 = 页面.星陨之后_物资转移;
  页面.星陨之后_物资转移 = { 查看: 现行服务.查看, 执行: () => assert.fail('界面调用了旧版异步服务') };
  点(存水);
  assert.equal(环.末状态().物资.库存.水.数量, 3);
  页面.星陨之后_物资转移 = 现行服务;
  刷新();
  点(存水);
  assert.equal(环.末状态().物资.库存.水.数量, 2);
  assert.equal(环.请求.length, 0);
});

test('转移保留装备和物资属性，保护不在场队友和旧分支并防止重复取空库存', async () => {
  const 晶核 = { 名称: '晶核', 分类: '晶核', 阶位: 2, 数量: 1, 归属: '聚落', 位置: '仓库' };
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹' }, { 人物: {
    陆知行: { 位置: '青竹', 状态: '在聚落', 装备: { 武器: '刀' } },
    沈峥: { 位置: '野外', 状态: '外出' },
  }, 物资: { 库存: {
    刀: { 名称: '短刀', 分类: '武器', 归属: '陆知行', 位置: '已装备', 耐久: 35, 品质: '蓝' },
    仓库_旧刀: { 名称: '短刀', 分类: '武器', 归属: '聚落', 位置: '仓库', 耐久: 35, 品质: '蓝' },
    远处口粮: { 名称: '口粮', 分类: '食物', 归属: '沈峥', 位置: '随身' },
    仓库_晶核甲: { ...晶核, 晶核来源: '特殊' },
    仓库_晶核乙: { ...晶核, 晶核来源: '非人' },
  } } }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_物资转移');
  const 票据 = 服务.查看(环.末状态(), 0).票据;
  assert.throws(() => 服务.转移一份(票据, '远处口粮', '入库'), /主角背包/);
  服务.转移一份(票据, '刀', '入库');
  assert.equal(环.末状态().人物.陆知行.装备.武器, '无');
  assert.equal(环.末状态().物资.库存.刀.归属, '聚落');
  assert.equal(环.末状态().物资.库存.刀.耐久, 35);
  服务.转移一份(票据, '刀', '取出');
  assert.equal(环.末状态().物资.库存.刀.位置, '随身');
  服务.转移一份(票据, '仓库_旧刀', '取出');
  assert.equal(环.末状态().物资.库存.仓库_旧刀, undefined);
  assert.equal(环.末状态().物资.库存.随身_短刀.耐久, 35);
  assert.equal(环.末状态().物资.库存.刀.数量, 1);
  assert.equal(环.末状态().人物.陆知行.装备.武器, '无');
  服务.转移一份(票据, '仓库_晶核甲', '取出');
  assert.throws(() => 服务.转移一份(票据, '仓库_晶核甲', '取出'), /没有可转移的数量/);
  服务.转移一份(票据, '仓库_晶核乙', '取出');
  const 身上 = Object.entries(环.末状态().物资.库存).filter(([, 物]) => 物.分类 === '晶核' && 物.归属 === '陆知行');
  assert.equal(身上.length, 2);
  assert.deepEqual(身上.map(([, 物]) => [物.晶核来源, 物.数量]), [['特殊', 1], ['非人', 1]]);
  assert.equal(环.末状态().物资.库存.仓库_晶核甲.数量, 0);
  环.楼[0].swipe_id = 1;
  assert.throws(() => 服务.转移一份(票据, '刀', '入库'), /已变化/);
  const 外出 = await 环.更新('离开青竹基地', { '/世界/当前地点': '野外' });
  const 查看 = 服务.查看(外出, 环.楼.length - 1);
  assert.equal(查看.禁用, '');
  assert.equal(查看.项目.刀.方向, '放下');
  assert.throws(() => 服务.转移一份(查看.票据, '刀', '入库'), /回到基地/);
  服务.转移一份(查看.票据, '刀', '放下');
  assert.equal(环.末状态().物资.库存.刀, undefined);
  const 搜刮 = 环.服务.get('星陨之后_搜刮');
  const 地面 = 搜刮.查看(环.末状态(), 环.楼.length - 1);
  assert.equal(地面.点[0].名称, '留在这里的物品');
  await 搜刮.执行(地面.票据, 地面.指纹);
  assert.equal(环.末状态().物资.库存.刀.位置, '随身');
  assert.equal(环.末状态().物资.库存.刀.耐久, 35);
});

test('基地名在地名任意位置时仓库可用，基地外的库存与玩家取用途径只读', async () => {
  const 仓物 = (名称, 分类, 重量 = 0.5) => ({ 名称, 分类, 重量, 数量: 3, 归属: '聚落', 位置: '仓库' });
  const 环 = 环境(初值({ 当前地点: '旧公路·青竹城门外', 天数: 90 }, { 名称: '青竹' }, {
    人物: { 陆知行: { 状态: '同行', 位置: '旧公路·青竹城门外', 能力池: { 生命: 30 } } },
    物资: { 贡献点: { 官方: 10 }, 库存: {
      仓库_药: 仓物('绷带', '药品'), 仓库_干粮: 仓物('豆罐头', '食物'), 仓库_水: 仓物('净水', '饮水'),
      行李: { 名称: '行李', 分类: '其他', 重量: 34.5, 归属: '陆知行', 位置: '随身' },
    } },
  }));
  await 环.就绪;
  const 楼 = () => 环.楼.length - 1;
  const 转移 = 环.服务.get('星陨之后_物资转移'), 食水 = 环.服务.get('星陨之后_背包食水');
  const 查 = () => 转移.查看(环.末状态(), 楼());
  const 点 = (键, 方向) => 转移.转移一份(查().票据, 键, 方向);
  assert.equal(查().项目.仓库_药.禁用, '');
  点('仓库_药', '取出');
  assert.equal(环.末状态().物资.库存.仓库_药.数量, 2);
  assert.throws(() => 点('仓库_干粮', '取出'), /负重不足/);
  const 外出 = await 环.更新('去树林', { '/世界/当前地点': '树林' });
  assert.equal(查().项目.随身_绷带.方向, '放下');
  assert.throws(() => 点('仓库_药', '取出'), /回到基地/);
  const 读食水 = 食水.查看(外出, 楼());
  assert.ok([...读食水.选项, ...读食水.药品].every(项 => 项.来源 !== '基地仓库'));
  await assert.rejects(食水.消耗(读食水.票据, '仓库_药', '药品'), /无法取用/);
  const 编辑 = 环.服务.get('星陨数值编辑');
  assert.throws(() => 编辑.打开({ 组: '仓库数量', 键: ['仓库_药'] }, 楼()), /回到基地/);
  const 交易 = 环.服务.get('星陨之后_背包交易');
  assert.ok(!交易.查看(外出, 楼()).物品.some(项 => 项.键.startsWith('仓库_')));
  const 条款 = { 类型: '交易', 来源: '路商', 给出: [{ 键: '仓库_药', 名称: '绷带', 数量: 1 }],
    获得: [], 结算积分: { 账户: '官方', 变化: -2 } };
  await 环.更新('询问路商报价', { '/记录/物资操作': 条款 });
  const 拒绝 = await 环.更新('确认交易', {});
  assert.equal(拒绝.物资.库存.仓库_药.数量, 2);
  assert.equal(拒绝.物资.贡献点.官方, 10);
  const 拒绝补丁 = await 环.更新('从仓库拿水', { '/记录/物资转移': [{ 方向: '取出', 库存键: '仓库_水', 数量: 1 }],
    '/库存/仓库_水/数量': 2, '/背包/净水': { 名称: '净水', 分类: '饮水', 数量: 1, 归属: '陆知行', 位置: '随身' } });
  assert.equal(拒绝补丁.物资.库存.仓库_水.数量, 3);
  assert.equal(拒绝补丁.物资.库存.净水, undefined);
  assert.match(拒绝补丁.记录.结算.报告, /回到基地/);
  const 旧入库 = await 环.更新('把绷带存入仓库', { '/库存/仓库_药/数量': 3, '/背包/随身_绷带/数量': 0 });
  assert.equal(旧入库.物资.库存.仓库_药.数量, 2);
  assert.equal(旧入库.物资.库存.随身_绷带.数量, 1);
  const 未定位 = 环.末状态();
  未定位.世界.地点待确认 = { 原文: '市场', 候选: ['青竹·市场', '白石·市场'] };
  环.ctx.__星陨结算__.写快照变量({ stat_data: 未定位 }, { type: 'message', message_id: 楼() });
  assert.throws(() => 点('随身_绷带', '放下'), /重新查看地点/);
  assert.throws(() => 点('仓库_水', '取出'), /回到基地/);
});

test('野外背包明确标记放下一件，地面物品跨楼层继承并按原属性捡回', async () => {
  const 物 = (名称, 重量, 说明, 数量 = 1) => ({ 名称, 分类: '材料', 重量, 说明, 数量, 归属: '陆知行', 位置: '随身' });
  const 环 = 环境(初值({ 当前地点: '松林', 天数: 90 }, { 名称: '青竹' }, {
    人物: { 陆知行: { 状态: '同行', 位置: '松林', 装备: { 武器: '旧刀' } } },
    物资: { 库存: { 零件甲: 物('零件', 1, '甲批', 2), 零件乙: 物('零件', 1, '乙批'),
      队伍: { ...物('公用物品', 1, ''), 归属: '队伍' },
      旧刀: { ...物('旧刀', 3, '刀柄有刻痕'), 分类: '武器', 耐久: 32, 品质: '蓝', 位置: '已装备' } } },
  }));
  await 环.就绪;
  const 楼 = () => 环.楼.length - 1;
  const 转移 = 环.服务.get('星陨之后_物资转移'), 搜刮 = 环.服务.get('星陨之后_搜刮');
  const 查 = () => 转移.查看(环.末状态(), 楼());
  const 地面 = () => 搜刮.查看(环.末状态(), 楼());
  const 放下 = 键 => 转移.转移一份(查().票据, 键, '放下', 查().项目[键].签名, 查().地点);
  assert.throws(() => 放下('队伍'), /主角自己/);
  assert.throws(() => 转移.转移一份(查().票据, '零件甲', '放下', 查().项目.零件甲.签名, '另一地点'), /地点已变化/);

  const html = readPackedBottom(卡);
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const 元素 = Object.fromEntries(['#panes', '#loot'].map(键 => [键, {
    hidden: true, addEventListener(_类型, 处理) { this.点击 = 处理; },
  }]));
  const 页面 = { window: { parent: {} }, SillyTavern: { getCurrentChatId: () => '测试存档' },
    getCurrentCharacterId: () => 'fixture-character',
    document: { querySelector: 键 => 元素[键] }, 星陨之后_物资转移: 转移, 星陨之后_搜刮: 搜刮, console };
  runInNewContext(packedBottomPrelude(js,
    'globalThis.物资界面 = { 挂物资转移, 读物资转移, 物资转移按钮, 渲染搜刮面板 }; });'), 页面);
  const 界面 = 页面.物资界面;
  const 渲染 = () => { const s = 环.末状态(); 界面.读物资转移(s, 楼()); 界面.渲染搜刮面板(s, 楼()); };
  界面.挂物资转移(渲染);
  渲染();
  assert.match(界面.物资转移按钮('零件甲', '零件', '入库'), /data-xingyun-transfer="放下"/);
  元素['#panes'].点击({ target: { closest: () => ({ dataset: { itemKey: '零件甲', xingyunTransfer: '放下' } }) } });
  assert.equal(环.末状态().物资.库存.零件甲.数量, 1);
  assert.match(元素['#loot'].innerHTML, /留在这里的物品/);
  assert.equal(地面().负重.当前, 5000);
  放下('零件甲');
  放下('零件乙');
  放下('旧刀');
  assert.equal(环.末状态().人物.陆知行.装备.武器, '无');
  assert.deepEqual([...地面().点[0].物品.map(项 => 项.数量)], [2, 1, 1]);
  const 旧票 = 地面();
  await 环.更新('离开松林', { '/世界/当前地点': '河边' });
  assert.equal(地面().点.length, 0);
  await assert.rejects(搜刮.执行(旧票.票据, 旧票.指纹), /聊天|回复|楼层/);
  await 环.更新('已经回到松林，背着新捡的重物', { '/世界/当前地点': '松林', '/背包/重物': 物('重物', 34, '') });
  const 剩余 = 地面();
  const 选刀 = { 来源: 剩余.点[0].编号, 物品: 剩余.点[0].物品[2].编号 };
  await assert.rejects(搜刮.执行(剩余.票据, 剩余.指纹, 选刀), /负重不足/);
  放下('重物');
  const 新 = 地面();
  await 搜刮.执行(新.票据, 新.指纹, 选刀);
  const 刀 = 环.末状态().物资.库存.旧刀;
  assert.deepEqual([刀.耐久, 刀.说明, 刀.重量, 刀.品质, 刀.位置], [32, '刀柄有刻痕', 3, '蓝', '随身']);
  const 最后 = 地面();
  环.楼.at(-1).swipe_id = 1;
  await assert.rejects(搜刮.执行(最后.票据, 最后.指纹), /聊天|回复|分支/);
});

test('旧地点和缺少快照的当前备选能转移，前序楼和其他备选保持原库存', async () => {
  const 初 = 初值({ 当前地点: '江畔（浦江城）' }, { 名称: '江畔' }, { 人物: {
    陆知行: { 状态: '在聚落', 位置: '江畔二楼小房间' },
  }, 物资: { 库存: { 仓库_食物: { 名称: '公粮', 分类: '食物', 归属: '聚落', 位置: '仓库', 数量: 3 } } } });
  const 环 = 环境(初);
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_物资转移');
  环.楼[0].data.initialized_lorebooks = { 测试世界书: true };
  const 玩家楼 = 环.新楼('user', '整理库存。');
  const 复制状态 = structuredClone(初);
  复制状态.物资.库存.仓库_食物.数量 = 99;
  环.楼[玩家楼].data = { stat_data: 复制状态 };
  const id = 环.新楼('assistant', '<StatusPlaceHolderImpl/>');
  const 旧备选 = { stat_data: structuredClone(初) };
  Object.assign(环.楼[id], { swipes: ['旧备选', '<StatusPlaceHolderImpl/>'], swipe_id: 1, swipe_info: [{ variables: 旧备选 }, {}] });
  const 候选 = 服务.查看(复制状态, id);
  assert.equal(候选.禁用, '');
  assert.equal(候选.票据.页, 1);
  assert.equal(候选.票据.状态来源.楼层, 0);
  服务.转移一份(候选.票据, '仓库_食物', '取出');
  assert.equal(环.末状态().物资.库存.仓库_食物.数量, 2);
  assert.equal(环.末状态().物资.库存.随身_公粮.数量, 1);
  assert.equal(环.楼[0].data.stat_data.物资.库存.仓库_食物.数量, 3);
  assert.equal(环.楼[玩家楼].data.stat_data.物资.库存.仓库_食物.数量, 99);
  assert.deepEqual(环.楼[id].data.initialized_lorebooks, { 测试世界书: true });
  assert.equal(旧备选.stat_data.物资.库存.仓库_食物.数量, 3);
  const 新票据 = 服务.查看(环.末状态(), id).票据;
  assert.equal(新票据.状态来源.楼层, id);
  // 首次写入当前备选后，仍可用同一楼层和备选上的按钮继续取货。
  服务.转移一份(候选.票据, '仓库_食物', '取出');
  assert.equal(环.末状态().物资.库存.仓库_食物.数量, 1);
  assert.equal(环.末状态().物资.库存.随身_公粮.数量, 2);
  服务.转移一份(新票据, '随身_公粮', '入库');
  服务.转移一份(新票据, '随身_公粮', '入库');
  assert.equal(环.末状态().物资.库存.仓库_食物.数量, 3);
});

test('医疗点药品取到零再放回原条目，旧数量和不同单位分开处理', async () => {
  const 药 = { 名称: '简易药品', 分类: '药品', 单位: '盒', 说明: '医疗点配发' };
  const 初 = 初值({ 当前地点: '青竹' }, { 名称: '青竹' }, { 物资: { 库存: {
    医疗物资: { ...药, 数量: 1, 归属: '青竹', 位置: '医疗点' },
    随身药: { ...药, 数量: 2, 单位: '片', 归属: '陆知行', 位置: '随身' },
    水: { 名称: '水', 分类: '材料', 数量: 2, 单位: '桶', 归属: '陆知行', 位置: '随身' },
  } } });
  初.物资.库存.医疗物资.数量 = '1';
  初.物资.库存.随身药.数量 = '2';
  const 环 = 环境(初);
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_物资转移');
  const 查看 = () => 服务.查看(环.末状态(), 0);
  const 库存 = () => 环.末状态().物资.库存;
  const 点 = (键, 方向, 视图 = 查看()) => 服务.转移一份(视图.票据, 键, 方向, 视图.项目[键].签名);

  点('医疗物资', '取出');
  assert.equal(库存().医疗物资.数量, 0);
  assert.equal(库存().随身_简易药品.单位, '盒');
  assert.equal(库存().随身药.数量, '2');
  点('随身_简易药品', '入库');
  assert.equal(库存().随身_简易药品, undefined);
  assert.equal(库存().医疗物资.数量, 1);
  assert.equal(库存().医疗物资.位置, '医疗点');
  assert.equal(库存().医疗物资.归属, '青竹');
  assert.equal(库存().医疗物资.说明, 药.说明);

  const 原按钮 = 查看();
  const 另一物 = 环.末状态();
  另一物.物资.库存.随身药.说明 = '另一批次';
  环.ctx.__星陨结算__.写快照变量({ stat_data: 另一物 }, { type: 'message', message_id: 0 });
  assert.throws(() => 点('随身药', '入库', 原按钮), /物资已经变更/);
  assert.equal(库存().随身药.数量, '2');
  const 新按钮 = 查看();
  点('随身药', '入库', 新按钮);
  点('随身药', '入库', 新按钮);
  assert.equal(库存().随身药, undefined);
  assert.equal(库存().仓库_简易药品.数量, 2);
  assert.equal(库存().仓库_简易药品.单位, '片');
  assert.equal(库存().医疗物资.数量, 1);
  点('水', '入库');
  assert.equal(库存().水.数量, 1);
  assert.equal(库存().仓库_水, undefined);
  assert.equal(库存().仓库_水_2.数量, 1);
});

test('长跳按休整、出发和抵达的节点记账，同一人每阶段只用一处日粮', async () => {
  const 物 = (名称, 分类, 归属, 位置) => ({ 名称, 分类, 归属, 位置, 数量: 10 });
  const 初 = 初值({ 天数: 90, 时间: '06:00', 当前地点: '青竹' }, { 名称: '青竹', 总人口: 1 }, {
    物资: { 库存: { 仓库_食物: 物('基地粮', '食物', '聚落', '仓库'), 仓库_水: 物('基地水', '饮水', '聚落', '仓库'),
      干粮: 物('干粮', '食物', '队伍', '随身'), 净水: 物('净水', '饮水', '队伍', '随身') } },
  });
  const { 更新 } = 环境(初);
  const 到 = await 更新('在青竹休整两天，第三天出发，第五天抵达', {
    '/记录/时间推进': { 分钟: 7200, 节点: [
      { 分钟: 2880, 变化: [{ 路径: '/世界/当前地点', 值: '青竹·城门外' }] },
      { 分钟: 7200, 变化: [{ 路径: '/世界/当前地点', 值: '远处营地' }] },
    ] },
  });
  assert.equal(到.世界.天数, 95);
  assert.equal(到.世界.当前地点, '远处营地');
  assert.equal(到.人物.陆知行.位置, '远处营地');
  assert.equal(到.物资.库存.仓库_食物.数量, 8);
  assert.equal(到.物资.库存.干粮.数量, 7);
});

test('晚到的治疗不能倒推解除尸变，跨日缺少发生时点的旧补丁只推进时间', async () => {
  const 初 = 初值({ 天数: 90, 时间: '06:00' }, {}, { 人物: { 陆知行: { 状态: '同行', 生存: { 感染度: 99 } } } });
  const 环 = 环境(初);
  const 后 = await 环.更新('过两天再治疗', {
    '/记录/时间推进': { 分钟: 2880, 节点: [
      { 分钟: 2880, 变化: [{ 路径: '/人物/陆知行/生存/感染度', 值: 0 }] },
    ] },
  });
  assert.equal(后.人物.陆知行.身体, '尸变');
  assert.equal(后.人物.陆知行.生存.感染度, 100);
  assert.match(后.记录.结算.报告, /跳时节点/);
  const 旧式 = await 环境(初).更新('过两天', { '/记录/时间推进': { 分钟: 2880 }, '/世界/当前地点': '另一个城市' });
  assert.equal(旧式.世界.天数, 92);
  assert.equal(旧式.世界.当前地点, '甲地');
  assert.match(旧式.记录.结算.报告, /缺少发生时点/);
});

test('明确的旧地名可对应到同场，基地内不同房间仍分开，重名等待确认', async () => {
  const 初 = 初值({ 天数: 90, 当前地点: '青竹医务室',
    地点别名: { '青竹·医务室': ['青竹医务室'], '白石·医务室': [] } }, { 名称: '青竹', 总人口: 7 }, {
    人物: { 陆知行: { 状态: '在聚落', 位置: '青竹·医务室' }, 沈峥: { 状态: '在聚落', 位置: '青竹医务室' },
      苏婉: { 状态: '在聚落', 位置: '青竹·市场' } },
  });
  const 环 = 环境(初);
  await 环.就绪;
  const 战斗 = 环.服务.get('星陨之后_战斗');
  const 查看 = (s, 楼) => [...战斗.查看(s, 楼).对手.map(项 => 项.键)];
  assert.ok(查看(初, 0).includes('人物:沈峥'));
  assert.ok(!查看(初, 0).includes('人物:苏婉'));
  const 歧义 = await 环.更新('去医务室', { '/世界/当前地点': '医务室' });
  assert.equal(歧义.世界.当前地点, '青竹医务室');
  assert.deepEqual(歧义.世界.地点待确认.候选, ['青竹·医务室', '白石·医务室']);
  const 市场 = await 环.更新('我去青竹·市场', { '/世界/当前地点': '青竹·市场' });
  assert.equal(市场.人物.陆知行.位置, '青竹·市场');
  assert.equal(市场.世界.地点待确认, undefined);
  assert.ok(!查看(市场, 环.楼.length - 1).includes('人物:沈峥'));
  assert.ok(查看(市场, 环.楼.length - 1).includes('人物:苏婉'));
});

test('内存打包的底栏脚本可解析，模板包含背包和地图的入口', () => {
  const html = readPackedBottom(卡);
  const [, js] = /<script>([\s\S]*?)<\/script>/.exec(html);
  assert.doesNotThrow(() => new Script(js));
  assert.match(js, /背包:\s*\(\)\s*=>\s*背包负重区\(s\)\s*\+\s*背包食水区\(s\)/);
  assert.match(html, /id="loot"[^>]*hidden[^>]*><\/section>\s*<div class="bar" id="bar">/);
  assert.match(js, /data-loot-all[^>]*>一键收取/);
  assert.doesNotMatch(js, /登记新搜刮点|登记搜刮清单/);
  assert.match(js, /data-xingyun-trade="确认"/);
  assert.match(js, /地图页[\s\S]*?地图路段清单\(s\)/);
});

test('搜刮只登记清单，旧聊天拿取与直接库存写入不能领取', async () => {
  const 环 = 环境(初值({ 天数: 90 }));
  const 清单 = { 操作: '查看', 来源: '蓝色木箱', 风险: '卡扣有锈', 清单: [
    { 键: '瓶装水', 名称: '瓶装水', 分类: '饮水', 数量: 2 },
  ] };
  const 问 = await 环.更新('蓝色木箱里有没有水？', { '/记录/搜刮反馈': 清单 });
  assert.equal(问.记录.搜刮点, undefined);
  const 预览 = await 环.更新('把蓝色木箱里的东西全部拿走', {
    '/记录/搜刮反馈': 清单,
    '/物资/库存/假入账': { 名称: '瓶装水', 分类: '饮水', 数量: 2, 归属: '陆知行', 位置: '随身' },
  });
  const [编号] = Object.keys(预览.记录.搜刮点);
  const [水] = 预览.记录.搜刮点[编号].物品;
  assert.equal(预览.记录.待确认搜刮, undefined);
  assert.equal(预览.物资.库存.假入账, undefined);
  assert.equal(水.已取, 0);
  assert.equal(水.重量, 0.5);
  assert.match(预览.记录.结算.报告, /搜刮面板领取/);
  const 旧回复 = await 环.更新('确认拿取「蓝色木箱」', {
    '/记录/搜刮反馈': { 操作: '拿取', 来源: '蓝色木箱', 来源编号: 编号, 拿取: [{ 编号: 水.编号, 数量: 1, 库存键: '水一' }] },
    '/物资/库存/水一': { ...水, 数量: 1, 归属: '陆知行', 位置: '随身' },
  });
  assert.equal(旧回复.物资.库存.水一, undefined);
  assert.equal(旧回复.记录.搜刮点[编号].物品[0].已取, 0);
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const { 票据, 指纹, 点 } = 服务.查看(旧回复, 环.楼.length - 1);
  assert.equal(点[0].风险, '卡扣有锈');
  const 选 = { 来源: 编号, 物品: 水.编号 };
  const 回执 = await 服务.执行(票据, 指纹, 选);
  assert.equal(回执.获得[0].数量, 1);
  await assert.rejects(服务.执行(票据, 指纹, 选), /剩余物品已变化/);
  assert.equal(环.末状态().记录.搜刮点[编号].物品[0].已取, 1);
  assert.equal(环.末状态().物资.资源汇总.水, 1);
  const 离开 = await 环.更新('离开房间', { '/世界/当前地点': '别处' });
  assert.equal(服务.查看(离开, 环.楼.length - 1).点.length, 0);
  await assert.rejects(服务.执行(票据, 指纹, 选), /聊天|分支|回复/);
  const 返回 = await 环.更新('返回原处', { '/世界/当前地点': '甲地' });
  const 返回面板 = 服务.查看(返回, 环.楼.length - 1);
  assert.equal(返回面板.点[0].物品[0].已取, 1);
  环.楼.at(-1).swipe_id = 1;
  await assert.rejects(服务.执行(返回面板.票据, 返回面板.指纹), /聊天|分支|回复/);
  assert.equal(环.末状态().物资.库存.瓶装水.数量, 1);
});

function 搜刮测试面板(环, 字段 = {}) {
  const 脚本 = readPackedBottom(卡).match(/<script>([\s\S]*?)<\/script>/)[1];
  const 监听 = {};
  const 触发 = async (类型, 事件) => { for (const 回调 of 监听[类型] ?? []) await 回调(事件); };
  const 面板 = { hidden: true, addEventListener(类型, 回调) { (监听[类型] ??= []).push(回调); },
    click(事件) { return 触发('click', 事件); }, change(事件) { return 触发('change', 事件); },
    submit(事件) { return 触发('submit', 事件); } };
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 页面 = { window: { parent: {} }, SillyTavern: { getCurrentChatId: () => '测试存档' },
    getCurrentCharacterId: () => 'fixture-character',
    document: { querySelector: () => 面板 }, 星陨之后_搜刮: 服务, console,
    FormData: class { get(名称) { return 字段[名称] ?? ''; } } };
  runInNewContext(packedBottomPrelude(脚本, 'globalThis.搜刮 = { 挂搜刮面板, 渲染搜刮面板 }; });'), 页面);
  const 刷新 = () => 页面.搜刮.渲染搜刮面板(环.末状态(), 环.楼.length - 1);
  页面.搜刮.挂搜刮面板(刷新);
  刷新();
  return { 面板, 刷新, 服务, 查看: () => 服务.查看(环.末状态(), 环.楼.length - 1), 字段 };
}

test('实测搜刮补丁缺操作且分类有别名，八类物品仍在导出面板显示', async () => {
  const 环 = 环境(初值({ 天数: 93, 时间: '15:50' }));
  const 地点 = '湖边会所·二楼储物间';
  const 清单 = [
    ['打火机', '一次性打火机', '杂物', 3, '只', 0.02], ['香烟', '未开封香烟', '杂物', 2, '包', 0.02],
    ['白酒', '玻璃瓶白酒', '饮品', 4, '瓶', 0.5], ['多功能工具钳', '折叠多功能工具钳', '工具', 1, '把', 0.3],
    ['旧毛毯', '旧毛毯', '布料', 2, '条', 1.5], ['应急蜡烛', '应急蜡烛', '杂物', 12, '根', 0.05],
    ['铁皮罐头', '铁皮罐头', '食物', 5, '罐', 0.4], ['防水塑料布', '防水塑料布', '材料', 1, '卷', 1],
  ].map(([键, 名称, 分类, 数量, 单位, 重量]) => ({ 键, 名称, 分类, 数量, 单位, 重量 }));
  const 后 = await 环.更新('我来到湖边的一栋小楼，在里面搜刮一下，看看有什么能拿的东西', {
    '/记录/时间推进': { 分钟: 40 }, '/人物/陆知行/位置': 地点, '/世界/当前地点': 地点,
    '/记录/搜刮反馈': { 来源: '湖边会所二楼储物间', 风险: '无明显威胁，但楼下传来不明动静', 清单 },
  });
  const { 面板, 查看 } = 搜刮测试面板(环), [点] = 查看().点;
  assert.equal(后.世界.时间, '16:30');
  assert.equal(点.地点, 地点);
  assert.equal(点.物品.length, 8);
  assert.equal(点.物品.filter(物 => 物.分类 === '其他').length, 5);
  assert.equal([...面板.innerHTML.matchAll(/data-loot-item=/g)].length, 8);
  assert.deepEqual(后.物资.库存, {});
});

test('搜刮当轮提示只讲事实，库存分类和写入协议留在更新侧', async () => {
  const 环 = 环境();
  await 环.就绪;
  环.新楼('user', '搜刮木箱。');
  const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }];
  await 环.发事件('提示词', { chat, dryRun: false });
  const 当轮 = chat[0].content.split('\n').find(行 => 行.startsWith('【搜刮】'));
  const 常驻 = 卡.data.character_book.entries.find(项 => 项.comment === '[mvu_update]变量更新规则').content;
  const 协议 = 卡.data.character_book.entries.find(项 => 项.comment === '[mvu_update]玩法写入协议').content;
  for (const 提示 of [当轮, 常驻]) assert.ok(提示.includes(库存分类.join('、')));
  assert.doesNotMatch(当轮, /"操作":"查看"|<UpdateVariable/);
  assert.match(协议, /"操作":"查看"/);
});

test('搜刮逐项补默认值，失败条目可见，只有其他可改分类', async () => {
  const 环 = 环境();
  const 清单 = [{ 名称: '钳子' }, { 键: '螺丝', 数量: 2, 分类: '乱写' }, { 名称: '失效条目', 数量: 0 },
    { 名称: '纱布', 分类: '药品', 数量: 3 }];
  await 环.更新('搜刮柜子。屋外有人吗？', { '/记录/搜刮反馈': { 清单 } });
  const { 面板, 服务, 查看 } = 搜刮测试面板(环);
  const 初 = 查看(), [来源] = 初.点, [钳子, 螺丝, 纱布] = 来源.物品;
  const 选择 = 物品 => ({ 来源: 来源.编号, 物品: 物品.编号 });
  assert.equal(来源.名称, '其他');
  assert.deepEqual([钳子.键, 钳子.分类, 钳子.数量, 钳子.重量, 钳子.单位], ['钳子', '其他', 1, 0.5, '件']);
  assert.match(面板.innerHTML, /失效条目未登记/);
  assert.equal([...面板.innerHTML.matchAll(/<select data-loot-category/g)].length, 2);
  await assert.rejects(服务.修改分类(初.票据, 初.指纹, 选择(螺丝), '武器'), /数量为 1/);
  await assert.rejects(服务.修改分类(初.票据, 初.指纹, 选择(纱布), '材料'), /只能更改/);
  await 面板.change({ target: { closest: () => ({ dataset: { lootOrigin: 来源.编号, lootEntry: 钳子.编号 }, value: '工具' }) } });
  const 改后 = 查看();
  assert.equal([...面板.innerHTML.matchAll(/<select data-loot-category/g)].length, 1);
  assert.equal(改后.点[0].物品[0].分类, '工具');
  await assert.rejects(服务.修改分类(改后.票据, 改后.指纹, 选择(钳子), '武器'), /只能更改/);
  await 服务.执行(改后.票据, 改后.指纹, 选择(钳子));
  assert.equal(环.末状态().物资.库存.钳子.分类, '工具');
  const 念头 = await 环.更新('我不想搜刮绿箱。', { '/记录/搜刮反馈': { 来源: '绿箱', 清单 } });
  assert.equal(Object.keys(念头.记录.搜刮点).length, 1);
  assert.equal(念头.记录.搜刮结果, undefined);
});

test('搜刮动作和询问分开判定，纯正文与结构化反馈共用规则', async () => {
  const 反馈 = { '/记录/搜刮反馈': { 操作: '查看', 来源: '木箱', 清单: [{ 名称: '瓶装水' }] } };
  for (const 有单 of [false, true]) {
    for (const 输入 of ['搜刮一下，看看有没有物资', '搜刮一下？', '搜索超市', '搜一下这里', '翻翻周围', '搜查这栋建筑',
      '打开柜子看看里面有什么', '清点战利品', '继续']) {
      const 环 = 环境();
      if (有单) await 环.更新(输入, 反馈, '你从木箱里翻出两瓶瓶装水。');
      else {
        await 环.就绪;
        环.新楼('user', 输入);
        const 正文 = 输入 === '继续' ? '你从木箱里翻出两瓶瓶装水。' : '瓶装水 × 2';
        await 环.发事件('消息', 环.新楼('assistant', 正文), 'normal');
      }
      const { 面板 } = 搜刮测试面板(环);
      assert.match(面板.innerHTML ?? '', 有单 ? /data-loot-item/ : /data-loot-recover/, 输入);
      assert.equal(环.请求.length, 0);
    }
    for (const 输入 of ['能不能搜刮这里？', '箱子里有没有水？', '暂时不搜刮', '如果去超市，搜刮这里会怎么样',
      '搜索附近的幸存者', '查看自己的背包', '不要搜箱子', '是否搜刮？', '如果可以，搜索超市', '搜刮一下，算了不搜了', '不要去，搜刮那里太危险了']) {
      const 环 = 环境();
      await 环.更新(输入, 有单 ? 反馈 : {}, '你从木箱里翻出两瓶瓶装水。');
      assert.equal(搜刮测试面板(环).面板.hidden, true, 输入);
    }
  }
  for (const 正文 of ['瓶装水 × 2', '商店商品：瓶装水 × 2', '队友翻出了瓶装水。', '你从自己的背包里翻出水。', '你回忆起搜出水的那天。', '你没搜到水。', '战利品清单：无', '你可能搜出瓶装水。', '“你搜出了水。”', '背包清单：瓶装水 × 2', '任务奖励：瓶装水 × 2']) {
    const 环 = 环境();
    await 环.更新('继续', {}, 正文);
    assert.equal(搜刮测试面板(环).面板.hidden, true, 正文);
  }
});

test('搜刮结果标题触发补单，保护现场物品且保留独立奖励', async () => {
  const 环 = 环境();
  const 物 = 名称 => ({ 名称, 分类: '材料', 单位: '件', 数量: 1, 重量: 0.1, 归属: '陆知行', 位置: '随身' });
  const 后 = await 环.更新('继续', { '/背包/胶布': 物('胶布'), '/背包/奖章': 物('奖章') },
    '【搜刮结果】\n- 胶布 × 2\n任务奖励：奖章 × 1');
  assert.equal(后.物资.库存.胶布, undefined);
  assert.equal(后.物资.库存.奖章.数量, 1);
  const { 面板, 查看, 服务 } = 搜刮测试面板(环);
  assert.match(面板.innerHTML, /data-loot-recover/);
  环.ctx.window.parent.AutoCardUpdaterAPI = { callAI: async () => JSON.stringify({ 来源: '木箱', 清单: [
    { 名称: '胶布', 证据: '胶布 × 2', 数量: 2 }, { 名称: '奖章', 证据: '奖章 × 1', 数量: 1 }] }) };
  await 服务.补单(查看().票据, 查看().指纹);
  assert.equal(查看().点[0].物品.length, 1);
  await 服务.执行(查看().票据, 查看().指纹);
  assert.equal(环.末状态().物资.库存.胶布.数量, 2);
  assert.equal(环.末状态().物资.库存.奖章.数量, 1);
});

test('正文搜刮补单扣除本轮已入账的同名数量', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹·市场' }, { 名称: '青竹' }, {
    物资: { 库存: { 仓库_胶布: { 名称: '胶布', 分类: '材料', 数量: 2, 重量: 0.1, 归属: '聚落', 位置: '仓库' } } },
  }));
  await 环.更新('从仓库搬货', { '/记录/物资转移': [{ 方向: '取出', 库存键: '仓库_胶布', 数量: 1 }] },
    '你从木箱里翻出胶布 × 2。');
  const { 查看, 服务 } = 搜刮测试面板(环);
  assert.equal(查看().结果.补单.已入账.胶布, 1);
  环.ctx.window.parent.AutoCardUpdaterAPI = { callAI: async () => JSON.stringify({
    来源: '木箱', 清单: [{ 名称: '胶布', 证据: '胶布 × 2', 数量: 2 }],
  }) };
  await 服务.补单(查看().票据, 查看().指纹);
  assert.equal(查看().点[0].物品[0].数量, 1);
});

function 分类函数结果(items, name = 'classify_loot_items') {
  return { content: '', tool_calls: [{ type: 'function', function: { name, arguments: JSON.stringify({ items }) } }] };
}

test('主剧情分类由独立函数核准，待选无法领取，批次枚举只含本批编号', async () => {
  const 环 = 环境(初值(), false);
  await 环.更新('搜刮木箱', { '/记录/搜刮反馈': { 操作: '查看', 来源: '木箱', 清单: [
    { 名称: '罐头', 分类: '食物', 数量: 2, 分类状态: '已确认', 分类已请求: true },
    { 名称: '钳子', 分类: '乱写' }, { 名称: '照片', 分类: '其他' },
  ] } });
  const { 查看, 服务, 面板, 刷新 } = 搜刮测试面板(环);
  assert.ok(查看().点[0].物品.every(物 => 物.分类状态 === '待选' && 物.分类 === '其他' && !物.分类已请求));
  assert.match(面板.innerHTML, /data-loot-all disabled/);
  await assert.rejects(服务.执行(查看().票据, 查看().指纹), /先选择/);
  const 前 = 环.末状态(), 楼数 = 环.楼.length;
  let 调用 = 0;
  环.ctx.generateRaw = async 配置 => {
    调用++;
    assert.equal(配置.json_schema, undefined);
    assert.equal(配置.should_silence, true);
    assert.equal(配置.max_chat_history, 0);
    assert.equal(配置.tool_choice.function.name, 'classify_loot_items');
    const 参数 = 配置.tools[0].function.parameters.properties.items.items.properties;
    assert.deepEqual(Array.from(参数.category.enum), 库存分类);
    assert.deepEqual(Array.from(参数.id.enum), ['L1', 'L2', 'L3']);
    assert.doesNotMatch(配置.ordered_prompts[1].content, /分类|记录|人物/);
    return 分类函数结果([{ id: 'L1', category: '食物' }, { id: 'L2', category: '工具' }, { id: 'L3', category: '其他' }]);
  };
  await 环.ctx.__星陨结算__.自动搜刮分类();
  await 环.ctx.__星陨结算__.自动搜刮分类();
  assert.equal(调用, 1);
  assert.deepEqual(环.末状态().物资, 前.物资);
  assert.deepEqual(环.末状态().世界, 前.世界);
  assert.equal(环.楼.length, 楼数);
  assert.deepEqual(Array.from(查看().点[0].物品, 物 => [物.分类, 物.分类状态]), [['食物', '已确认'], ['工具', '已确认'], ['其他', '已确认']]);
  刷新();
  assert.doesNotMatch(面板.innerHTML, /data-loot-all disabled/);
  await 服务.执行(查看().票据, 查看().指纹);
  assert.equal(环.末状态().物资.库存.罐头.数量, 2);
});

test('函数分类逐项拒绝未知重复越权及堆叠装备，只领取已确认项', async () => {
  const 环 = 环境(初值(), false);
  await 环.更新('搜刮箱子', { '/记录/搜刮反馈': { 清单: [
    { 名称: '水' }, { 名称: '刀', 数量: 3 }, { 名称: '药' }, { 名称: '布' }, { 名称: '照片' },
  ] } });
  环.ctx.generateRaw = async () => 分类函数结果([
    { id: 'L1', category: '饮水' }, { id: 'L2', category: '武器' },
    { id: 'L3', category: '药品' }, { id: 'L3', category: '药品' },
    { id: 'L4', category: '材料', 数量: 100 }, { id: 'L5', category: '纪念品' },
    { id: '不存在', category: '遗物' },
  ]);
  const { 查看, 服务 } = 搜刮测试面板(环);
  await 服务.分类(查看().票据);
  assert.equal(查看().点[0].物品.filter(物 => 物.分类状态 === '已确认').length, 1);
  const 收 = await 服务.执行(查看().票据, 查看().指纹);
  assert.equal(收.待选, 4);
  assert.deepEqual(Object.keys(环.末状态().物资.库存), ['水']);
  const 物 = 查看().点[0].物品.find(物 => 物.名称 === '照片');
  await 服务.修改分类(查看().票据, 查看().指纹, { 来源: 查看().点[0].编号, 物品: 物.编号 }, '其他');
  assert.equal(查看().点[0].物品.find(物 => 物.名称 === '照片').分类状态, '已确认');
});

test('分类函数失败保留清单且自动请求仅一次，主动重试可恢复', async () => {
  const 错误结果 = ['普通文本', 分类函数结果([], 'wrong'), { content: '', tool_calls: [] },
    { tool_calls: [{ function: { name: 'classify_loot_items', arguments: 'invalid' } }] },
    { tool_calls: [...分类函数结果([]).tool_calls, ...分类函数结果([]).tool_calls] }];
  for (const 结果 of 错误结果) {
    const 环 = 环境(初值(), false);
    await 环.更新('搜刮箱子', { '/记录/搜刮反馈': { 清单: [{ 名称: '水', 分类: '饮水' }] } });
    const { 查看, 服务 } = 搜刮测试面板(环);
    let 调用 = 0;
    环.ctx.generateRaw = async () => { 调用++; return 结果; };
    await 环.ctx.__星陨结算__.自动搜刮分类();
    await 环.ctx.__星陨结算__.自动搜刮分类();
    assert.equal(调用, 1);
    assert.equal(查看().点[0].物品[0].分类状态, '待选');
    assert.equal(查看().分类中, false);
    assert.equal(查看().点[0].物品[0].分类已请求, true);
    环.ctx.generateRaw = async () => 分类函数结果([{ id: 'L1', category: '饮水' }]);
    await 服务.分类(查看().票据);
    assert.equal(查看().点[0].物品[0].分类状态, '已确认');
  }
});

test('分类请求防并发，迟到响应不能覆盖手选及其他库存变化', async () => {
  const 环 = 环境(初值(), false);
  await 环.更新('搜刮木箱', { '/记录/搜刮反馈': { 清单: [{ 名称: '水' }, { 名称: '照片' }] } });
  const { 查看, 服务 } = 搜刮测试面板(环);
  let 返回;
  环.ctx.generateRaw = () => new Promise(resolve => { 返回 = resolve; });
  const 请求 = 服务.分类(查看().票据);
  await assert.rejects(服务.分类(查看().票据), /正在分类/);
  await new Promise(resolve => setImmediate(resolve));
  const 首 = 查看().点[0];
  await 服务.修改分类(查看().票据, 查看().指纹, { 来源: 首.编号, 物品: 首.物品[0].编号 }, '工具');
  const 数据 = 环.楼.at(-1).data;
  数据.stat_data.物资.库存.奖章 = { 名称: '奖章', 分类: '其他', 数量: 1 };
  返回(分类函数结果([{ id: 'L1', category: '饮水' }, { id: 'L2', category: '其他' }]));
  await 请求;
  assert.equal(查看().点[0].物品[0].分类, '工具');
  assert.equal(查看().点[0].物品[1].分类状态, '已确认');
  assert.equal(环.末状态().物资.库存.奖章.数量, 1);
});

test('分类超时停止请求，迟到结果无效，待选与尝试标记可保存', async () => {
  const 环 = 环境(初值(), false);
  await 环.更新('搜刮木箱', { '/记录/搜刮反馈': { 清单: [{ 名称: '水' }] } });
  let 超时, 返回, 停止 = [];
  环.ctx.setTimeout = (fn, ms) => { assert.equal(ms, 15000); 超时 = fn; };
  环.ctx.stopGenerationById = id => 停止.push(id);
  环.ctx.generateRaw = () => new Promise(resolve => { 返回 = resolve; });
  const { 查看, 服务 } = 搜刮测试面板(环);
  const 请求 = 服务.分类(查看().票据);
  const 拒绝 = assert.rejects(请求, /超时/);
  await new Promise(resolve => setImmediate(resolve));
  超时();
  await 拒绝;
  返回(分类函数结果([{ id: 'L1', category: '饮水' }]));
  assert.match(停止[0], /^xingyun-loot-category/);
  assert.equal(查看().点[0].物品[0].分类状态, '待选');
  const 保存 = Schema.parse(环.末状态());
  assert.equal(Object.values(保存.记录.搜刮点)[0].物品[0].分类已请求, true);
});

test('多来源和已执行时间节点合并分类，重复调度不重复请求', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹', 天数: 90 }), false);
  const 反馈 = 来源 => ({ 操作: '查看', 来源, 清单: [{ 名称: '水' }] });
  await 环.更新('搜刮青竹到第二天', { '/记录/时间推进': { 分钟: 1440,
    节点: [{ 分钟: 60, 变化: [{ 路径: '/记录/搜刮反馈', 值: [反馈('蓝箱'), 反馈('红箱')] }] }] },
  });
  const { 查看 } = 搜刮测试面板(环);
  assert.equal(查看().点.length, 2);
  const 标识 = 查看().点.flatMap(点 => 点.物品.map(物 => 物.分类标识));
  assert.equal(new Set(标识).size, 2);
  let 次数 = 0;
  环.ctx.generateRaw = async 配置 => {
    次数++;
    const { items } = JSON.parse(配置.ordered_prompts[1].content);
    assert.equal(items.length, 2);
    return 分类函数结果(items.map(物 => ({ id: 物.id, category: '饮水' })));
  };
  await 环.发事件('生成结束');
  for (const 回调 of 环.分类定时.splice(0)) await 回调();
  await new Promise(resolve => setImmediate(resolve));
  await 环.发事件('消息更新', 环.楼.length - 1);
  await 环.ctx.__星陨结算__.自动搜刮分类();
  assert.equal(次数, 1);
  assert.ok(查看().点.every(点 => 点.物品.every(物 => 物.分类状态 === '已确认')));
});

test('地点待确认的物品参与分类，确认地点不会丢失或重做分类', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹', 地图: { '青竹·储物间': {}, '白石·储物间': {} } }), false);
  await 环.更新('去储物间搜刮', { '/记录/搜刮反馈': { 操作: '查看', 来源: '蓝箱', 清单: [{ 名称: '电池' }] } },
    '陆知行来到储物间，翻开蓝箱，搜出了电池。');
  assert.equal(Object.keys(环.末状态().记录.搜刮地点待确认).length, 1);
  const { 查看, 服务 } = 搜刮测试面板(环);
  let 返回;
  环.ctx.generateRaw = () => new Promise(resolve => { 返回 = resolve; });
  const 请求 = 环.ctx.__星陨结算__.自动搜刮分类();
  await new Promise(resolve => setImmediate(resolve));
  const 地点项 = 查看().待确认.find(项 => 项.名称 === '蓝箱');
  await 服务.确认地点(查看().票据, 查看().地点指纹, 地点项.编号, '青竹·储物间');
  返回(分类函数结果([{ id: 'L1', category: '材料' }]));
  await 请求;
  const 物 = Object.values(环.末状态().记录.搜刮点)[0].物品[0];
  assert.equal(物.分类, '材料');
  assert.equal(物.分类状态, '已确认');
  assert.equal(物.分类已请求, true);
});

test('切换聊天或备选后分类结果失效且不会写入旧快照', async () => {
  for (const 类型 of ['聊天', '备选']) {
    const 环 = 环境(初值(), false);
    await 环.更新('搜刮木箱', { '/记录/搜刮反馈': { 清单: [{ 名称: '水' }] } });
    const { 查看, 服务 } = 搜刮测试面板(环);
    let 返回;
    环.ctx.generateRaw = () => new Promise(resolve => { 返回 = resolve; });
    const 请求 = 服务.分类(查看().票据);
    const 拒绝 = assert.rejects(请求, /停止|变化|过期/);
    await new Promise(resolve => setImmediate(resolve));
    if (类型 === '聊天') { 环.ctx.SillyTavern.getCurrentChatId = () => '另一个聊天'; await 环.发事件('切换'); }
    else 环.楼.at(-1).swipe_id = 1;
    返回(分类函数结果([{ id: 'L1', category: '饮水' }]));
    await 拒绝;
    assert.equal(Object.values(环.楼.at(-1).data.stat_data.记录.搜刮点)[0].物品[0].分类状态, '待选');
  }
});

test('补单备用请求使用分类枚举，兼容重试去除Schema且不自动重发', async () => {
  const 环 = 环境();
  await 环.就绪;
  环.新楼('user', '搜刮木箱');
  await 环.发事件('消息', 环.新楼('assistant', '从木箱翻出两瓶水。'), 'normal');
  const { 查看, 服务, 面板, 刷新 } = 搜刮测试面板(环);
  let 次数 = 0;
  环.ctx.generateRaw = async 配置 => {
    次数++;
    if (次数 === 1) {
      assert.equal(配置.tools, undefined);
      assert.deepEqual(Array.from(配置.json_schema.value.properties.清单.items.properties.分类.enum), 库存分类);
      throw Error('不支持 JSON Schema');
    }
    assert.equal(配置.json_schema, undefined);
    return JSON.stringify({ 来源: '木箱', 清单: [{ 名称: '水', 证据: '两瓶水', 数量: 2, 单位: '瓶', 分类: '饮水' }] });
  };
  await 面板.click({ target: { closest: () => ({ dataset: { lootRecover: '' } }) } });
  assert.equal(次数, 1);
  刷新();
  assert.match(面板.innerHTML, /data-loot-compatible/);
  await 服务.补单(查看().票据, 查看().指纹, true);
  assert.equal(次数, 2);
  assert.equal(查看().点[0].物品[0].分类状态, '已确认');
});

test('纯正文搜刮可手动补单，优先 UnbirthDB，证据不足或楼层切换时不写入', async () => {
  const 环 = 环境();
  await 环.就绪;
  环.新楼('user', '搜刮木箱。');
  const 楼层 = 环.新楼('assistant', '从木箱里翻出三瓶水和一把钳子。');
  await 环.发事件('消息', 楼层, 'normal');
  const { 面板, 服务, 查看 } = 搜刮测试面板(环);
  assert.match(面板.innerHTML, /本轮缺少搜刮清单/);
  assert.match(面板.innerHTML, /data-loot-recover/);
  const 补前 = 环.末状态();
  const 回复 = JSON.stringify({ 来源: '木箱', 清单: [
    { 名称: '水', 证据: '三瓶水', 数量: 3, 单位: '瓶', 分类: '饮水', 重量: 99 },
    { 名称: '钳子', 证据: '一把钳子', 数量: 99, 单位: '把' },
    { 名称: '晶核', 证据: '两枚晶核', 分类: '晶核' },
  ] });
  let 回传;
  环.ctx.window.parent.AutoCardUpdaterAPI = { callAI: () => new Promise(resolve => { 回传 = resolve; }) };
  const { 票据, 指纹 } = 查看();
  const 第一次 = 服务.补单(票据, 指纹);
  await assert.rejects(服务.补单(票据, 指纹), /正在补清单/);
  环.楼[楼层].swipe_id = 1;
  回传(回复);
  await assert.rejects(第一次, /变化/);
  assert.deepEqual(环.末状态().物资.库存, 补前.物资.库存);
  环.楼[楼层].swipe_id = 0;
  const 重生成前 = 服务.补单(票据, 指纹);
  await 环.发事件('生成', 'regenerate', {}, false);
  回传(回复);
  await assert.rejects(重生成前, /回复已变化/);
  环.ctx.window.parent.AutoCardUpdaterAPI = { callAI: async () => null };
  环.ctx.generateRaw = async 配置 => { 环.请求.push(配置); return 回复; };
  await 面板.click({ target: { closest: () => ({ dataset: { lootRecover: '' } }) } });
  assert.equal(环.请求[0].should_silence, true);
  assert.equal(环.请求[0].max_chat_history, 0);
  assert.equal(环.楼.length, 楼层 + 1);
  assert.doesNotMatch(面板.innerHTML, /data-loot-recover/);
  assert.deepEqual(环.末状态().世界, 补前.世界);
  assert.deepEqual(环.末状态().物资, 补前.物资);
  const [来源] = 查看().点;
  assert.deepEqual(Array.from(来源.物品, 物 => [物.名称, 物.数量, 物.重量]), [['水', 3, 0.5], ['钳子', 1, 0.5]]);

  await 环.更新('搜刮旁边的柜子', {}, '柜子里有些物资。');
  const 无证据 = 查看();
  await assert.rejects(服务.补单(无证据.票据, 无证据.指纹), /没有可核验的具体物品/);
  assert.equal(查看().结果.补单.地点, 补前.世界.当前地点);
  await 环.更新('搜刮墙角的盒子', { '/记录/搜刮反馈': { 操作: '查看', 来源: '盒子', 清单: [] } });
  assert.match(查看().结果.提示.join(''), /已经搜空/);
  assert.equal(查看().结果.补单, undefined);
});

test('跨日和中断行程只在实际执行的节点登记搜刮', async () => {
  const 环 = 环境(初值({ 天数: 90, 时间: '23:40' }));
  const 反馈 = (来源, 名称) => ({ 操作: '查看', 来源, 清单: [{ 名称 }] });
  const 节点 = (分钟, 值) => ({ 分钟, 变化: [{ 路径: '/记录/搜刮反馈', 值 }] });
  const 箱 = 反馈('通道木箱', '饼干');
  const 新处 = 节点(15, 箱);
  新处.变化.push({ 路径: '/世界/当前地点', 值: '北楼储物间' });
  const 已走 = await 环.更新('去北楼搜刮木箱，然后往南楼找落脚处。', {
    '/记录/搜刮反馈': 箱,
    '/记录/时间推进': { 分钟: 50, 节点: [新处, 节点(16, 箱), { 分钟: 45, 变化: [{ 路径: '/世界/当前地点', 值: '南楼' }] }] },
  });
  assert.equal(已走.世界.当前地点, '南楼');
  assert.equal(已走.世界.时间, '00:30');
  assert.deepEqual(Object.values(已走.记录.搜刮点).map(点 => [点.地点, 点.名称, 点.物品[0].数量]), [['北楼储物间', '通道木箱', 1]]);
  assert.equal(搜刮测试面板(环).查看().点.length, 0);
  const 漏节点 = await 环.更新('搜刮南楼到第二天', {
    '/记录/时间推进': { 分钟: 1440 }, '/记录/搜刮反馈': 反馈('南楼抽屉', '螺丝'),
  });
  assert.match(漏节点.记录.搜刮结果.提示.join(''), /缺少发生时点/);
  assert.equal(漏节点.记录.搜刮结果.补单, undefined);

  const 行程 = 环境(旅途初值());
  const 半途 = await 行程.更新('我们从浦江城经九峰岭到铁港，途中搜刮物资。', {
    '/记录/行程反馈': { 完成路段: 1, 本段经过: 1440, 停在: '断桥旁有两条岔路' },
    '/记录/时间推进': { 分钟: 18720, 节点: [节点(12960, 反馈('路边铁柜', '绳子')), 节点(15840, 反馈('断桥以外', '木料'))] },
  }, '队伍抵达九峰岭，搜刮了路边铁柜。一日后，断桥旁有两条岔路。');
  assert.equal(半途.世界.行程.本段已走, 1440);
  assert.deepEqual(Object.values(半途.记录.搜刮点).map(点 => [点.地点, 点.名称]), [['九峰岭', '路边铁柜']]);
});

test('剧情按库存补丁顺序入包，负重只计算主角随身和装备，阶位变动即时传递', async () => {
  const 物 = (名称, 重量, 数量 = 1, 位置 = '随身', 归属 = '陆知行') => ({ 名称, 分类: '材料', 重量, 数量, 归属, 位置 });
  const 初 = 初值({ 天数: 90 }, {}, {
    物资: { 库存: {
      装甲: { ...物('装甲', 4.5, 1, '已装备'), 分类: '防具' }, 铅块: 物('铅块', 30),
      空间: 物('空间内材料', 1000, 1, '空间储物·戒指'), 队友: 物('队友的材料', 1000, 1, '随身', '沈峥'),
      损失: 物('丢失材料', 1000, 1, '遗失'), 仓库_建材: 物('建材', 1000, 1, '仓库', '聚落'),
    } },
  });
  Object.assign(初.人物.陆知行.实力, { 阶位: 1, 主异能: { 系别ID: 'space', 品级: 'A' } });
  const 环 = 环境(初);
  const 负重 = s => 环.服务.get('星陨之后_搜刮').查看(s, 环.楼.length - 1).负重;
  await 环.就绪;
  assert.equal(负重(环.末状态()).当前, 34500);
  assert.equal(负重(环.末状态()).上限, 35000);
  const 满载 = await 环.更新('拾到一些零件', {
    '/背包/太重': 物('太重的零件', 0.501), '/背包/轻件': 物('轻件', undefined), '/背包/一克': 物('一克', 0.001),
    '/库存/仓库_建材/数量': 12,
  });
  assert.equal(满载.物资.库存.太重, undefined);
  assert.equal(满载.物资.库存.一克, undefined);
  assert.equal(满载.物资.库存.轻件.重量, 0.5);
  assert.equal(满载.物资.库存.仓库_建材.数量, 12);
  assert.equal(负重(满载).当前, 35000);
  assert.match(满载.记录.结算.报告, /负重不足.*一克/);
  const 一阶 = await 环.更新('觉醒', { '/主角/阶位': 1 });
  assert.equal(负重(一阶).上限, 35000);
  const 二阶 = await 环.更新('升到二阶，接过零件', { '/主角/阶位': 2, '/背包/五公斤': 物('一箱零件', 5) });
  assert.equal(负重(二阶).上限, 40000);
  assert.equal(负重(二阶).当前, 40000);
  const 降阶 = await 环.更新('跌落到一阶，这件先不带', { '/主角/阶位': 1, '/背包/一克': 物('一克', 0.001) });
  assert.equal(负重(降阶).剩余, 0);
  assert.equal(降阶.物资.库存.五公斤.数量, 1);
  assert.equal(降阶.物资.库存.一克, undefined);
});

test('离队当轮只警告，下一次剧情结算按需丢弃并可在现场拾回', async () => {
  const 陆 = { 状态: '同行', 位置: '松林', 装备: { 防具: '装甲' } };
  const 随身 = { 归属: '陆知行', 位置: '随身' };
  const 环 = 环境(初值({ 天数: 90, 当前地点: '松林' }, {}, {
    人物: { 陆知行: 陆, 沈峥: { 状态: '在聚落', 位置: '松林' }, 远队友: { 状态: '同行', 位置: '旧址' } },
    物资: { 库存: { 装甲: { ...随身, 名称: '装甲', 分类: '防具', 重量: 34, 位置: '已装备' },
      空间件: { ...随身, 名称: '空间件', 重量: 1000, 位置: '空间储物' },
      他人物: { ...随身, 名称: '他人物', 重量: 1000, 归属: '沈峥' } } },
  }));
  await 环.就绪;
  const 搜刮 = 环.服务.get('星陨之后_搜刮'), 查看 = () => 搜刮.查看(环.末状态(), 环.楼.length - 1);
  assert.equal(查看().负重.上限, 35000);
  const 加入 = await 环.更新('沈峥加入队伍', { '/人物/沈峥/状态': '同行',
    '/背包/零件': { ...随身, 名称: '零件', 分类: '材料', 重量: 1, 数量: 6, 说明: '原厂封条' } });
  assert.equal(查看().负重.上限, 45000);
  assert.equal(查看().负重.当前, 40000);
  assert.equal(加入.物资.库存.零件.数量, 6);
  const 离队 = await 环.更新('沈峥先去河边', { '/人物/沈峥/位置': '河边' });
  const 警告楼 = 环.楼.length - 1;
  assert.equal(离队.记录.结算.背包超重.楼层, 警告楼);
  assert.equal(离队.物资.库存.零件.数量, 6);
  assert.equal(查看().负重.上限, 35000);
  assert.equal(查看().点.length, 0);

  const html = readPackedBottom(卡);
  const [, js] = /<script>([\s\S]*?)<\/script>/.exec(html);
  const 页面 = { window: {}, getCurrentCharacterId: () => 'fixture-character' };
  runInNewContext(packedBottomPrelude(js, 'globalThis.读警告 = 背包结算提示; });'), 页面);
  assert.match(html, /id="backpack-notice" role="status"/);
  assert.match(页面.读警告(离队, 警告楼), /离队超重.*40 kg \/ 35 kg.*超出 5 kg/);

  await 环.发事件('生成', 'continue', {}, false);
  环.楼[警告楼].message += '沈峥转身走开。';
  await 环.发事件('消息', 警告楼, 'continue');
  assert.equal(环.末状态().物资.库存.零件.数量, 6);
  const 结果 = await 环.更新('继续', { '/记录/时间推进': { 分钟: 0 } });
  const 结果楼 = 环.楼.length - 1;
  assert.equal(结果.世界.时间, 离队.世界.时间);
  assert.equal(结果.记录.结算.背包超重, undefined);
  assert.equal(结果.物资.库存.零件.数量, 1);
  assert.equal(结果.人物.陆知行.装备.防具, '装甲');
  assert.equal(查看().负重.当前, 35000);
  assert.match(页面.读警告(结果, 结果楼), /已在松林丢下零件 ×5/);
  assert.equal(查看().点[0].物品[0].地面属性.说明, '原厂封条');

  环.楼[结果楼].swipe_id = 1;
  环.楼[结果楼].data = {};
  await 环.发事件('生成', 'regenerate', {}, false);
  await 环.发事件('消息', 结果楼, 'regenerate');
  await 环.发事件('消息', 结果楼, 'regenerate');
  assert.equal(环.末状态().物资.库存.零件.数量, 1);
  assert.deepEqual(环.末状态().记录.搜刮点, 结果.记录.搜刮点);

  const 归队 = await 环.更新('沈峥归队', { '/人物/沈峥/位置': '松林' });
  const 现场 = 查看();
  assert.equal(现场.负重.上限, 45000);
  assert.equal(归队.记录.结算.背包丢弃, undefined);
  await 搜刮.执行(现场.票据, 现场.指纹);
  assert.equal(环.末状态().物资.库存.零件.数量, 6);
  assert.equal(查看().点.length, 0);
});

test('手动离队超重可通过主动放下或归队解除，旧档超重不会自动丢弃', async () => {
  const 初 = 初值({ 天数: 90, 当前地点: '松林' }, {}, {
    人物: { 陆知行: { 状态: '同行', 位置: '松林' }, 沈峥: { 状态: '同行', 位置: '松林' } },
    物资: { 库存: { 材料: { 名称: '材料', 分类: '材料', 归属: '陆知行', 位置: '随身', 数量: 36, 重量: 1 } } },
  });
  const 旧档 = structuredClone(初);
  旧档.人物.沈峥.状态 = '外出';
  const 旧档结算 = await 环境(旧档).更新('继续', {});
  assert.equal(旧档结算.记录.结算.背包超重, undefined);
  assert.equal(旧档结算.物资.库存.材料.数量, 36);

  for (const 处理 of ['放下', '归队']) {
    const 环 = 环境(structuredClone(初));
    await 环.就绪;
    const 编辑 = 环.服务.get('星陨数值编辑');
    const 改状态 = 状态 => {
      const { 会话, 字段 } = 编辑.打开({ 组: '人物资料', 键: ['沈峥'] }, 0);
      编辑.保存(会话, { ...Object.fromEntries(字段.map(f => [f.键, f.当前])), 状态 });
    };
    改状态('外出');
    assert.equal(环.末状态().记录.结算.背包超重.楼层, 0);
    if (处理 === '放下') {
      const 转移 = 环.服务.get('星陨之后_物资转移'), 视图 = 转移.查看(环.末状态(), 0);
      转移.转移一份(视图.票据, '材料', '放下', 视图.项目.材料.签名, 视图.地点);
    } else 改状态('同行');
    assert.equal(环.末状态().记录.结算.背包超重, undefined);
    const 后 = await 环.更新('继续', {});
    assert.equal(后.物资.库存.材料.数量, 处理 === '放下' ? 35 : 36);
    assert.equal(后.记录.结算.背包丢弃, undefined);
  }
});

test('离队超重先丢随身物品，仍超重时丢装备并清槽', async () => {
  const 随身 = { 归属: '陆知行', 位置: '随身', 数量: 1 };
  const 环 = 环境(初值({ 天数: 90, 当前地点: '松林' }, {}, {
    人物: { 陆知行: { 状态: '同行', 位置: '松林', 装备: { 防具: '装甲' } }, 沈峥: { 状态: '同行', 位置: '松林' } },
    物资: { 库存: { 装甲: { ...随身, 名称: '装甲', 分类: '防具', 重量: 40, 耐久: 78, 位置: '已装备' },
      铆钉: { ...随身, 名称: '铆钉', 分类: '材料', 重量: 0.5 } } },
  }));
  await 环.更新('沈峥离队', { '/人物/沈峥/状态': '外出' });
  const 后 = await 环.更新('继续', {});
  assert.equal(后.人物.陆知行.装备.防具, '无');
  assert.equal(后.物资.库存.装甲, undefined);
  assert.equal(后.物资.库存.铆钉, undefined);
  assert.deepEqual(后.记录.结算.背包丢弃.物品.map(物 => 物.名称), ['铆钉', '装甲']);
  assert.equal(Object.values(后.记录.搜刮点)[0].物品[1].地面属性.耐久, 78);
});

test('丢弃在地点确认后入账，固定种子不受库存条目原顺序影响', async () => {
  const 一堆 = { 分类: '材料', 归属: '陆知行', 位置: '随身', 数量: 20, 重量: 1 };
  let 首次结果;
  for (const 键 of [['硬木', '钢片'], ['钢片', '硬木']]) {
    const 环 = 环境(初值({ 天数: 90, 当前地点: '松林' }, {}, {
      人物: { 陆知行: { 状态: '同行', 位置: '松林' }, 沈峥: { 状态: '同行', 位置: '松林' } },
      物资: { 库存: Object.fromEntries(键.map(名称 => [名称, { ...一堆, 名称 }])) },
    }));
    await 环.更新('沈峥离队', { '/人物/沈峥/状态': '外出' });
    环.楼.at(-1).data.stat_data.世界.地点待确认 = { 原文: '河口', 候选: ['北河口', '南河口'] };
    const 暂停 = await 环.更新('在原处等待', {});
    assert.ok(暂停.记录.结算.背包超重);
    assert.equal(暂停.记录.搜刮点, undefined);
    const 后 = await 环.更新('确认是北河口', { '/世界/当前地点': '北河口' });
    assert.equal(后.记录.结算.背包超重, undefined);
    const 结果 = 后.记录.结算.背包丢弃;
    assert.equal(结果.地点, '北河口');
    assert.equal(结果.物品.length, 1);
    assert.equal(结果.物品[0].数量, 5);
    if (首次结果) assert.deepEqual(结果, 首次结果);
    首次结果 = 结果;
  }
});

test('搜刮面板跨来源按单重领取，拆数量与异重同名堆，拒绝并发和超重点击', async () => {
  const 初 = 初值({ 天数: 90 }, {}, { 物资: { 库存: {
    行囊: { 名称: '行囊', 分类: '材料', 归属: '陆知行', 位置: '随身', 重量: 33.4 },
  } } });
  const 环 = 环境(初);
  const 物 = (键, 名称, 重量, 数量) => ({ 键, 名称, 分类: '材料', 重量, 数量, 单位: '份' });
  const 找讯 = (来源, 清单) => ({ '/记录/搜刮反馈': { 操作: '查看', 来源, 清单 } });
  const 箱 = await 环.更新('翻找红箱', 找讯('红箱', [物('大石头', '大石头', 2, 1), 物('零件', '零件', 0.4, 3)]));
  const 漏写 = await 环.更新('搜刮后屋', { '/背包/误入包': { ...物('误入包', '胶布', 0.1, 1), 归属: '陆知行', 位置: '随身' } });
  assert.equal(漏写.物资.库存.误入包, undefined);
  assert.match(漏写.记录.结算.报告, /缺少来源和清单/);
  const 第二箱 = await 环.更新('搜查蓝箱', 找讯('蓝箱', [物('零件', '零件', 0.2, 4), 物('等重备件', '等重备件', 0.4, 1)]));
  const 楼层 = 环.楼.length - 1;
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 查看 = () => 服务.查看(环.末状态(), 楼层);
  const 初次 = 查看(), [红箱, 蓝箱] = 初次.点;
  assert.equal(红箱.名称, '红箱');
  assert.equal(蓝箱.名称, '蓝箱');
  assert.equal(服务.查看(箱, 楼层 - 4).点.length, 0);
  assert.equal(第二箱.物资.库存.零件, undefined);
  await assert.rejects(服务.执行(初次.票据, 初次.指纹, { 来源: 红箱.编号, 物品: 红箱.物品[0].编号 }), /负重不足/);

  const html = readPackedBottom(卡);
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const 面板 = { hidden: true, addEventListener(_类型, 处理) { this.点击 = 处理; } };
  const 页面 = { window: { parent: {} }, SillyTavern: { getCurrentChatId: () => '测试存档' },
    getCurrentCharacterId: () => 'fixture-character',
    document: { querySelector: () => 面板 }, 星陨之后_搜刮: 服务, console };
  runInNewContext(packedBottomPrelude(js,
    'globalThis.测试搜刮 = { 挂搜刮面板, 渲染搜刮面板 }; });'), 页面);
  const { 挂搜刮面板, 渲染搜刮面板 } = 页面.测试搜刮;
  const 刷新 = () => 渲染搜刮面板(环.末状态(), 楼层);
  挂搜刮面板(刷新);
  刷新();
  assert.equal(面板.hidden, false);
  assert.match(面板.innerHTML.replace(/<[^>]+>/g, ''), /剩余负重 1\.6 kg/);
  assert.match(面板.innerHTML, /aria-label="收取一件零件">\+1<\/button>/);
  const 一键 = () => 面板.点击({ target: { closest: () => ({ dataset: {} }) } });
  await Promise.all([一键(), 一键()]);
  assert.match(面板.innerHTML, /已收取 零件 ×4份、零件 ×2份，放不下的物品留在原处/);
  assert.match(面板.innerHTML.replace(/<[^>]+>/g, ''), /剩余负重 0 kg/);
  const s = 环.末状态();
  assert.deepEqual(Object.values(s.物资.库存).filter(物 => 物.名称 === '零件').map(物 => [物.重量, 物.数量]), [[0.2, 4], [0.4, 2]]);
  assert.equal(s.物资.库存.大石头, undefined);
  assert.equal(s.物资.库存.等重备件, undefined);
  assert.equal(s.记录.搜刮点[红箱.编号].物品[1].已取, 2);
  const 剩下 = 查看();
  await assert.rejects(服务.执行(剩下.票据, 剩下.指纹), /负重不足/);
  渲染搜刮面板(s, -1);
  assert.equal(面板.hidden, true);
});

test('仓库取出、交易及委托超重时回滚，跨日节点逐项接纳独立物品', async () => {
  const 物 = (名称, 重量, 数量 = 1, 归属 = '陆知行', 位置 = '随身') => ({ 名称, 重量, 数量, 归属, 位置, 分类: '材料' });
  const 货 = { 键: '报酬', 名称: '沉重货物', 分类: '材料', 重量: 2, 数量: 1 };
  const 初 = 初值({ 天数: 90, 时间: '06:00', 当前地点: '青竹·市场' }, { 名称: '青竹' }, {
    物资: { 库存: { 行囊: 物('行囊', 34), 付款: 物('票据', 0.5), 仓库_重: 物('沉重货物', 2, 3, '聚落', '仓库') },
      贡献点: { 官方: 10 } },
    委托: { 运货: { 状态: '进行中', 地点: '青竹·市场', 发布者: '路商', 交付物资: [{ 键: '付款', 数量: 1 }],
      报酬物资: [货], 报酬贡献点: { 账户: '官方', 变化: 2 } } },
  });
  const 环 = 环境(初);
  await 环.就绪;
  const 仓库 = 环.服务.get('星陨之后_物资转移');
  const 查看 = () => 仓库.查看(环.末状态(), 环.楼.length - 1);
  const 初查 = 查看();
  assert.throws(() => 仓库.转移一份(初查.票据, '仓库_重', '取出'), /负重不足/);
  assert.equal(环.末状态().物资.库存.仓库_重.数量, 3);
  const 未取 = await 环.更新('从仓库搬货', {
    '/记录/物资转移': [{ 方向: '取出', 库存键: '仓库_重', 数量: 2 }],
    '/库存/仓库_重/数量': 1, '/背包/误写': 物('沉重货物', 2, 2),
  });
  assert.equal(未取.物资.库存.仓库_重.数量, 3);
  assert.equal(未取.物资.库存.误写, undefined);
  assert.match(未取.记录.结算.报告, /物资未转移.*负重不足/);
  const 旧取出 = await 环.更新('从仓库搬货', { '/库存/仓库_重/数量': 2, '/背包/旧搬运': 物('沉重货物', undefined) });
  assert.equal(旧取出.物资.库存.仓库_重.数量, 3);
  assert.equal(旧取出.物资.库存.旧搬运, undefined);
  await 环.更新('向路商询价', { '/记录/物资操作': { 类型: '交易', 来源: '路商', 给出: [{ 键: '付款', 数量: 1 }], 获得: [货],
    结算积分: { 账户: '官方', 变化: -3 } } });
  const 未成交 = await 环.更新('确认交易', {});
  assert.equal(未成交.物资.库存.付款.数量, 1);
  assert.equal(未成交.物资.贡献点.官方, 10);
  assert.equal(未成交.物资.库存.报酬, undefined);
  const 证据 = '路商确认运货要求已完成';
  await 环.更新('运货完成', { '/记录/委托反馈': { 编号: '运货', 操作: '完成', 证据 } }, 证据 + '。');
  const 未交付 = await 环.更新('交付运货委托', { '/记录/委托反馈': { 编号: '运货', 操作: '交付' } });
  assert.equal(未交付.委托.运货.状态, '待交付');
  assert.equal(未交付.物资.库存.付款.数量, 1);
  assert.equal(未交付.物资.贡献点.官方, 10);
  const 走时 = await 环.更新('过两天再搬运和收材料', { '/记录/时间推进': { 分钟: 2880, 节点: [{ 分钟: 2880, 变化: [
    { 路径: '/记录/物资转移', 值: [{ 方向: '取出', 库存键: '仓库_重', 数量: 1 }] },
    { 路径: '/物资/库存/大件', 值: 物('大件', 0.501) },
    { 路径: '/物资/库存/小件', 值: 物('小件', 0.5) },
  ] }] } });
  assert.equal(走时.物资.库存.大件, undefined);
  assert.equal(走时.物资.库存.小件.重量, 0.5);
  assert.equal(走时.物资.库存.仓库_重.数量, 3);
  assert.equal(走时.世界.天数, 92);
  仓库.转移一份(查看().票据, '行囊', '入库');
  仓库.转移一份(查看().票据, '仓库_重', '取出');
  assert.equal(环.末状态().物资.库存.行囊.重量, 34);
  assert.equal(环.末状态().物资.库存.行囊.位置, '仓库');
  assert.equal(环.末状态().物资.库存.随身_沉重货物.重量, 2);
});

test('从空间储物穿戴装备时先校验负重，已经穿戴的装备可照常卸下', async () => {
  const 环 = 环境(初值({ 天数: 90 }, {}, {
    人物: { 陆知行: { 状态: '同行', 位置: '甲地', 装备: { 武器: '旧刀' } } },
    物资: { 库存: {
      旧刀: { 名称: '旧刀', 分类: '武器', 归属: '陆知行', 位置: '已装备', 重量: 1 },
      新刀: { 名称: '新刀', 分类: '武器', 归属: '陆知行', 位置: '空间储物·指环', 重量: 0.5 },
      行囊: { 名称: '行囊', 分类: '材料', 归属: '陆知行', 位置: '随身', 重量: 34 },
    } },
  }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_装备');
  const 票据 = 服务.查看(环.末状态(), 0, '陆知行').票据;
  const 操作 = { 类型: '换装', 人物: '陆知行', 槽位: '武器', 物品: '新刀' };
  await assert.rejects(服务.执行(票据, 操作, 服务.预览(票据, 操作).确认), /负重不足/);
  assert.equal(环.末状态().物资.库存.新刀.位置, '空间储物·指环');
  assert.equal(环.末状态().人物.陆知行.装备.武器, '旧刀');
  const 卸下 = { ...操作, 物品: '无' };
  await 服务.执行(票据, 卸下, 服务.预览(票据, 卸下).确认);
  assert.equal(环.末状态().物资.库存.旧刀.位置, '随身');
});

test('正文登记真实遭遇，倒地者等玩家处置后才生成可领取掉落', async () => {
  const 环 = 环境(初值({ 天数: 90 }));
  const 证据 = '受伤的黑背犬从围墙后扑出';
  const 反馈 = { 操作: '登记', 名称: '黑背犬', 类型: '异兽', 阶位: 2, 品级: 'D', 当前生命: 41, 证据 };
  const 出现 = await 环.更新('查看四周', { '/记录/遭遇反馈': 反馈 }, 证据 + '。');
  const [编号] = Object.keys(出现.记录.遭遇), 犬 = 出现.记录.遭遇[编号];
  assert.equal(犬.对手.能力池.生命, 41);
  assert.equal(犬.对手.能力池.生命上限, 121);
  const 第一次 = 环.楼.at(-1).data.stat_data.记录.遭遇[编号];
  第一次.状态 = '倒地';
  第一次.对手.能力池.生命 = 0;
  const 处置 = { 操作: '处置', 编号, 证据: '黑背犬已被击杀' };
  const 等待 = await 环.更新('先别杀黑背犬', { '/记录/遭遇反馈': 处置 }, 处置.证据 + '。');
  assert.equal(等待.记录.遭遇[编号].状态, '倒地');
  assert.equal(等待.记录.搜刮点, undefined);
  const 已处置 = await 环.更新('击杀黑背犬', { '/记录/遭遇反馈': 处置 }, 处置.证据 + '。');
  assert.equal(已处置.记录.遭遇[编号].状态, '击杀');
  const 掉落 = 已处置.记录.搜刮点['掉落-' + 编号];
  assert.equal(掉落.物品[0].晶核来源, '非人');
  assert.equal(已处置.物资.库存['非人-2阶晶核'], undefined);
  const 再次 = await 环.更新('击杀黑背犬', { '/记录/遭遇反馈': 处置 }, 处置.证据 + '。');
  assert.equal(Object.keys(再次.记录.搜刮点).length, 1);
});

test('模型声明开工不能扣材料或造楼，工程册确认才原子扣料并按人日竣工', async () => {
  const 料 = { 名称: '建材', 分类: '材料', 单位: '份', 数量: 24, 归属: '聚落', 位置: '仓库' };
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 4, 分工: { 工匠: 3 } }, { 物资: { 库存: { 仓库_建材: 料 } } }));
  const 假工单 = { 工期天数: 1, 投入人手: 999, 材料: '无', 完工配置: { 基础日产出: '水+9999' } };
  const 伪造 = await 环.更新('我口头提议建水站', { '/聚落/建造队列/水站': 假工单, '/聚落/设施/水站': { 类型: '净水站' } });
  assert.equal(伪造.物资.库存.仓库_建材.数量, 24);
  assert.equal(伪造.聚落.建造队列.水站, undefined);
  assert.equal(伪造.聚落.设施.水站, undefined);
  const 服务 = 环.服务.get('星陨之后_建筑'), 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  await 服务.提交(看().票据, { 类型: '迁移' });
  const 操作 = { 类型: '建造', 蓝图ID: 'rain', 职业派工: { 工匠: 3 } }, 票据 = 看().票据;
  const 预览 = await 服务.预览(票据, 操作);
  assert.equal(预览.可执行, true);
  assert.equal(预览.总人日, 6);
  assert.equal(预览.预计天数, 2);
  assert.equal(环.末状态().物资.库存.仓库_建材.数量, 24);
  await 服务.提交(票据, 操作);
  assert.equal(环.末状态().物资.库存.仓库_建材.数量, 12);
  await assert.rejects(服务.提交(票据, 操作), /状态已变化/);
  const 首日 = await 环.更新('过一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(Object.values(首日.聚落.建筑系统.工程)[0].已完成人日, 3);
  const 竣工 = await 环.更新('再过一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(Object.values(竣工.聚落.建筑系统.实例)[0].蓝图ID, 'rain');
  assert.equal(Object.keys(竣工.聚落.建筑系统.工程).length, 0);
  assert.equal(竣工.物资.库存.仓库_建材.数量, 12);
  assert.equal(环.请求.length, 0);
});

test('分类材料不限名称和单位，每单位都抵一份建材', async () => {
  const 仓库 = (名称, 单位, 数量 = 30) => ({ 名称, 单位, 数量, 分类: '材料', 归属: '聚落', 位置: '仓库' });
  const 库存 = {
    木: 仓库('木材', '捆', 2),
    布: 仓库('布料', '匹', 2),
    皮: 仓库('兽皮', '张', 2),
    璃: 仓库('玻璃', '把', 3),
    塑: 仓库('塑料', '件', 3),
  };
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 10, 分工: { 工匠: 3 } }, { 物资: { 库存 } }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑'), 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  await 服务.提交(看().票据, { 类型: '迁移' });
  const 原库 = structuredClone(环.末状态().物资.库存), 票据 = 看().票据, 操作 = { 类型: '建造', 蓝图ID: 'rain', 职业派工: { 工匠: 3 } };
  assert.equal((await 服务.预览(票据, 操作)).可执行, true);
  assert.deepEqual(环.末状态().物资.库存, 原库);
  await 服务.提交(票据, 操作);
  const 后 = 环.末状态().物资.库存;
  for (const 键 of Object.keys(库存)) assert.equal(后[键].数量, 0);
  assert.equal(Object.keys(看().系统.工程).length, 1);
});

test('建材数量不足时原子拒绝，燃料和电力不能抵建材', async () => {
  const 仓库 = (名称, 单位, 数量 = 30, 资源ID) => ({ 名称, 单位, 数量, 分类: '材料', 归属: '聚落', 位置: '仓库', ...(资源ID ? { 资源ID } : {}) });
  for (const 库存 of [{ 少: 仓库('建材', '份', 11) }, { 油: 仓库('燃料', '份', 30, '燃料'), 电: 仓库('电力', '桶', 30, '电力') }]) {
    const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 10, 分工: { 工匠: 3 } }, { 物资: { 库存 } }));
    await 环.就绪;
    const 服务 = 环.服务.get('星陨之后_建筑'), 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
    await 服务.提交(看().票据, { 类型: '迁移' });
    const 原库 = structuredClone(环.末状态().物资.库存), 票据 = 看().票据, 操作 = { 类型: '建造', 蓝图ID: 'rain', 职业派工: { 工匠: 3 } };
    assert.equal((await 服务.预览(票据, 操作)).可执行, false);
    await assert.rejects(服务.提交(票据, 操作), /缺少建材/);
    assert.deepEqual(环.末状态().物资.库存, 原库);
    assert.equal(Object.keys(看().系统.工程).length, 0);
  }
});

test('工程册日结固定基础产出按人手民心折算，升级竣工当天仍按旧级运行', async () => {
  const 库存 = { 材: { 名称: '建材', 数量: 24, 单位: '份', 分类: '材料', 归属: '聚落', 位置: '仓库' },
    粮: { 名称: '存粮', 数量: 100, 单位: '份', 分类: '食物', 归属: '聚落', 位置: '仓库' } };
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 5, 民心: 60, 分工: { 工匠: 3 }, 设施: {
    雨棚: { 类型: '雨水收集棚', 等级: 1, 状态: '完好', 基础日产出: '水+20', 所需人手: 2, 投入人手: 2 },
  } }, { 物资: { 库存 } }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑'), 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  await 服务.提交(看().票据, { 类型: '迁移' });
  const ID = Object.keys(看().系统.实例)[0];
  await 服务.提交(看().票据, { 类型: '派工', 实例ID: ID, 职业派工: { 空闲: 2 } });
  await 服务.提交(看().票据, { 类型: '升级', 实例ID: ID, 职业派工: { 工匠: 3 } });
  const 水量 = 状态 => Object.values(状态.物资.库存).filter(项 => 项.分类 === '饮水').reduce((和, 项) => 和 + 项.数量, 0);
  let 后;
  for (let 天 = 1; 天 <= 4; 天++) {
    后 = await 环.更新('继续施工一天', { '/记录/时间推进': { 分钟: 1440 } });
    assert.equal(水量(后), 15 * 天);
    assert.equal(后.聚落.建筑系统.实例[ID].等级, 天 === 4 ? 2 : 1);
  }
  assert.equal(Object.keys(后.聚落.建筑系统.工程).length, 0);
  const 新级 = await 环.更新('看看升级后的日产', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(水量(新级), 60 + Math.floor(40 * 2 / 3) - 5);
  const 同日 = await 环.更新('只查看不推进时间', {});
  assert.equal(水量(同日), 水量(新级));
  assert.equal(同日.聚落.建筑系统.最后结算日, 同日.世界.天数);
});

test('基地新开局须玩家选择方案，空白不赠物资，历史楼层只读', async () => {
  const 料 = { 名称: '建材', 分类: '材料', 单位: '份', 数量: 12, 归属: '聚落', 位置: '仓库' };
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 120, 防御工事: '简易路障',
    建筑开局草案: { 说明: '饥荒中的营地', 规模: '庇护所', 已确认: false } }, { 物资: { 库存: { 建材: 料 } } }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑');
  const 原库 = structuredClone(环.末状态().物资.库存), 面板 = 服务.查看(环.末状态(), 0);
  assert.equal(面板.开局.可初始化, true);
  assert.ok(面板.开局.基础.项目.some(项 => 项.蓝图ID === 'gather'));
  assert.equal(环.末状态().聚落.建筑系统, undefined);
  const 操作 = { 类型: '初始化', 方案: '空白' };
  assert.equal(服务.预览(面板.票据, 操作).可执行, true);
  assert.deepEqual(环.末状态().物资.库存, 原库);
  await 服务.提交(面板.票据, 操作);
  const 系 = 环.末状态().聚落.建筑系统;
  assert.deepEqual(Object.values(系.实例).map(项 => 项.蓝图ID), ['wall']);
  assert.deepEqual(环.末状态().物资.库存, 原库);
  await assert.rejects(服务.提交(面板.票据, 操作), /状态已变化/);
  await 环.更新('看看营地', {});
  assert.equal(服务.查看(环.楼[0].data.stat_data, 0).票据, undefined);
  assert.match(服务.查看(环.楼[0].data.stat_data, 0).只读原因, /历史楼层/);
  assert.equal(环.请求.length, 0);
});

test('工程册迁移保留原材料与工程比例，AI整树覆盖无法改建筑', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 20, 控制者: '浦江议事会',
    特殊建筑: { 修炼室: { 类型: '修炼室', 等级: 2, 状态: '完好' }, 自定义遗迹: { 类型: '未知遗迹', 等级: 9, 状态: '损坏' } },
    建造队列: { 雨水收集棚: { 目标: '设施', 类型: '雨水收集棚', 目标名称: '雨水收集棚', 操作: '新建',
      工期天数: 4, 已进行天数: 2, 投入人手: 3, 材料: '建材30份' } } }, {
      物资: { 库存: { 材: { 名称: '建材', 数量: 12, 单位: '份', 分类: '材料', 归属: '聚落', 位置: '仓库' } } } }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑'), 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  const 票据 = 看().票据;
  assert.equal(看().迁移.需要迁移, true);
  await 服务.提交(票据, { 类型: '迁移' });
  const 原 = structuredClone(环.末状态().聚落.建筑系统);
  const 工 = Object.values(原.工程)[0];
  assert.equal(工.已完成人日, 3);
  assert.equal(工.已付材料[0].数量, 30);
  assert.equal(环.末状态().物资.库存.材.数量, 12);
  assert.ok(原.旧设施['特殊建筑/自定义遗迹']);
  const 新 = await 环.更新('观察营地，不发工程单', {
    '/聚落': { 名称: '被AI替换的基地', 设施: { 水站: { 等级: 999 } }, 建筑系统: { 版本: 999 } },
    '/聚落/建筑系统/工程': {}, '/聚落/特殊建筑/修炼塔': { 等级: 6 }, '/聚落/工事耐久': 0,
    '/聚落/研究/已解锁': ['塔图谱'],
  });
  assert.equal(新.聚落.名称, '青竹');
  assert.deepEqual(新.聚落.建筑系统, 原);
  assert.equal(新.聚落.特殊建筑.修炼塔, undefined);
  assert.equal(新.聚落.工事耐久, 100);
  assert.deepEqual(新.聚落.研究.已解锁, []);
});

test('季伯常工程回执使用当时拥有者，归属变化不追改历史或固定为陆知行', async () => {
  for (const 控制者 of ['陆知行', '浦江议事会', '林秋', '待定']) {
    const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 10, 控制者, 分工: { 工匠: 3 } }, {
      全局: { 当前路线: '季伯常' }, 人物: { 季伯常: { 状态: '同行', 位置: '青竹' } },
      物资: { 库存: { 材: { 名称: '建材', 数量: 24, 单位: '份', 分类: '材料', 归属: '聚落', 位置: '仓库' } } },
    }));
    await 环.就绪;
    const 服务 = 环.服务.get('星陨之后_建筑'), 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
    await 服务.提交(看().票据, { 类型: '迁移' });
    const 对象 = 控制者 === '待定' ? '据点拥有者' : 控制者;
    assert.equal(看().系统.操作记录[0].对象, 对象);
    assert.equal(看().系统.操作记录[0].路线, '季伯常');
    await 环.更新('据点已交给商旅公会管理', { '/聚落/控制者': '商旅公会' });
    await 服务.提交(看().票据, { 类型: '建造', 蓝图ID: 'rain', 职业派工: { 工匠: 3 } });
    const 历史 = 看().系统.操作记录;
    assert.equal(历史[0].对象, 对象);
    assert.equal(历史.at(-1).对象, '商旅公会');
    assert.match(环.末状态().记录.最近事件.at(-1), /向商旅公会推动建设/);
    assert.equal(环.请求.length, 0);
  }
});

test('新工程日结在攻城日截断，不能预领跳过日期的工时', async () => {
  const 环 = 环境(初值({ 当前地点: '青竹' }, { 名称: '青竹', 总人口: 600, 防御工事: '木质围栏', 分工: { 工匠: 3 },
    攻城: { 成为基地日: 2, 下次兽潮日: 3, 下次丧尸潮日: 30 } }, {
      物资: { 库存: { 材: { 名称: '建材', 数量: 24, 单位: '份', 分类: '材料', 归属: '聚落', 位置: '仓库' } } } }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_建筑'), 看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  await 服务.提交(看().票据, { 类型: '迁移' });
  await 服务.提交(看().票据, { 类型: '建造', 蓝图ID: 'rain', 职业派工: { 工匠: 3 } });
  const 后 = await 环.更新('等待十天', { '/记录/时间推进': { 分钟: 10 * 1440 } });
  assert.equal(后.世界.天数, 3);
  assert.equal(后.聚落.建筑系统.最后结算日, 3);
  assert.equal(Object.values(后.聚落.建筑系统.工程)[0].已完成人日, 3);
  assert.ok(!Object.values(后.聚落.建筑系统.实例).some(项 => 项.蓝图ID === 'rain'));
});

test('通讯委托服务可接取和交付，查询保留时钟与原状态，报酬只发一次', async () => {
  const 初 = 初值({ 天数: 80, 当前地点: '青竹·市场' }, { 名称: '青竹', 总人口: 3 }, {
    通讯: { 设备: '手机', 联系人: { 路商: { 所在: '青竹·市场', 方式: '手机' }, 远客: { 所在: '远镇', 方式: '手机' } } },
    委托: { 检查水渠: { 状态: '可接', 地点: '青竹·市场', 发布者: '路商', 内容: '验收水渠', 截止天数: 81,
      报酬: '两瓶水', 报酬物资: [{ 键: '瓶水', 名称: '瓶水', 分类: '饮水', 数量: 2 }] } },
  });
  const 环 = 环境(初);
  const 查 = await 环.更新('现在能联系谁？', { '/记录/时间推进': { 分钟: 1440 }, '/委托/检查水渠/状态': '已完成' });
  assert.equal(查.世界.天数, 80);
  assert.equal(查.委托.检查水渠.状态, '可接');
  const 服务 = 环.服务.get('星陨之后_通讯委托');
  const 视图 = 服务.查看(查, 环.楼.length - 1);
  assert.equal(视图.人.find(项 => 项.名 === '路商').可联系, true);
  assert.equal(视图.人.find(项 => 项.名 === '远客').可联系, false);
  const 新增 = 环.ctx.createChatMessages;
  环.ctx.createChatMessages = async rows => { await 新增(rows); await new Promise(() => {}); };
  await 服务.执行(视图.票据, '接取', '检查水渠');
  assert.equal(服务.查看(环.末状态(), 环.楼.length - 1).忙碌, false);
  assert.equal(环.末状态().委托.检查水渠.状态, '进行中');
  const 证据 = '路商确认水渠验收完成';
  const 完成 = await 环.更新('验收水渠', { '/记录/委托反馈': { 编号: '检查水渠', 操作: '完成', 证据 } }, 证据 + '。');
  assert.equal(完成.委托.检查水渠.状态, '待交付');
  await 服务.执行(服务.查看(完成, 环.楼.length - 1).票据, '交付', '检查水渠');
  assert.equal(环.末状态().委托.检查水渠.状态, '已完成');
  assert.equal(环.末状态().物资.库存.瓶水.数量, 2);
  const 后 = await 环.更新('交付委托「检查水渠」', { '/记录/委托反馈': { 编号: '检查水渠', 操作: '交付' } });
  assert.equal(后.物资.库存.瓶水.数量, 2);
});

test('交易在聊天确认后原子扣付，余额不足时保留原库存', async () => {
  const 初 = 初值({}, {}, { 物资: { 贡献点: { 官方: 10 } } });
  const { 更新 } = 环境(初);
  const 条款 = { 类型: '交易', 来源: '路商', 获得: [{ 键: '瓶装水', 名称: '瓶装水', 分类: '饮水', 数量: 2 }],
    结算积分: { 账户: '官方', 变化: -5 } };
  const 提案 = await 更新('问路商多少钱', { '/记录/物资操作': 条款, '/物资/贡献点/官方': 5 });
  assert.equal(提案.物资.贡献点.官方, 10);
  assert.ok(提案.记录.待确认交易);
  const 完成 = await 更新('确认交易', {});
  assert.equal(完成.物资.贡献点.官方, 5);
  assert.equal(完成.物资.库存.瓶装水.数量, 2);
  assert.equal(完成.物资.交易记录.length, 1);
  const 不够 = await 更新('向路商用6官方买2瓶装水', { '/记录/物资操作': { ...条款, 结算积分: { 账户: '官方', 变化: -6 } } });
  assert.equal(不够.物资.库存.瓶装水.数量, 2);
  assert.equal(不够.物资.贡献点.官方, 5);
  assert.match(不够.记录.结算.报告, /余额不足/);
  const 直写 = await 更新('这笔还没谈好，我考虑买瓶装水', { '/物资/库存/瓶装水/数量': 999 });
  assert.equal(直写.物资.库存.瓶装水.数量, 2);
});

test('报价离场即失效，返场不会复用旧条款，背包确认和聊天共用回执', async () => {
  const 初 = 初值({ 天数: 90, 当前地点: '青竹·市场' }, { 名称: '青竹', 总人口: 3 }, {
    物资: { 贡献点: { 官方: 10 } },
  });
  const 条款 = { 类型: '交易', 来源: '路商', 获得: [{ 键: '净水', 名称: '净水', 分类: '饮水', 数量: 1 }],
    结算积分: { 账户: '官方', 变化: -3 } };
  const 环 = 环境(初);
  const 首 = await 环.更新('问路商净水的报价', { '/记录/物资操作': 条款 });
  assert.equal(首.记录.待确认交易.场景.地点, '青竹·市场');
  const 离开 = await 环.更新('去青竹医务室', { '/世界/当前地点': '青竹·医务室' });
  assert.equal(离开.记录.待确认交易, undefined);
  assert.match(离开.记录.结算.报告, /报价失效/);
  await 环.更新('回青竹市场', { '/世界/当前地点': '青竹·市场' });
  const 旧 = await 环.更新('确认交易', {});
  assert.equal(旧.物资.贡献点.官方, 10);
  assert.equal(旧.物资.库存.净水, undefined);
  const 新 = await 环.更新('重新问路商报价', { '/记录/物资操作': 条款 });
  const 交易 = 环.服务.get('星陨之后_背包交易'), 楼 = 环.楼.length - 1;
  const { 票据, 待 } = 交易.查看(新, 楼);
  assert.equal(待.场景.楼层, 楼);
  const 回执 = await 交易.执行(票据, 待.编号, true);
  assert.equal(await 交易.执行(票据, 待.编号, true), 回执);
  const 后 = await 环.更新('确认交易', {});
  assert.equal(后.物资.贡献点.官方, 7);
  assert.equal(后.物资.库存.净水.数量, 1);
  assert.equal(后.物资.交易记录.length, 1);
});

test('报价变更需要重新确认，改写原报价楼层后旧分支不能成交', async () => {
  const 环 = 环境(初值({ 天数: 90 }, {}, { 物资: { 贡献点: { 官方: 10 } } }));
  const 条款 = { 类型: '交易', 来源: '路商', 获得: [{ 键: '净水', 名称: '净水', 分类: '饮水', 数量: 1 }],
    结算积分: { 账户: '官方', 变化: -3 } };
  await 环.更新('问路商报价', { '/记录/物资操作': 条款 });
  const 新价 = await 环.更新('确认交易', { '/记录/物资操作': { ...条款, 结算积分: { 账户: '官方', 变化: -4 } } });
  assert.equal(新价.物资.贡献点.官方, 10);
  assert.equal(新价.记录.待确认交易.条款.结算积分.变化, -4);
  const 引用 = 新价.记录.待确认交易.场景.楼层;
  环.楼[引用].swipe_id = 1;
  const 旧 = await 环.更新('确认交易', {});
  assert.equal(旧.记录.待确认交易, undefined);
  assert.equal(旧.物资.贡献点.官方, 10);
  assert.match(旧.记录.结算.报告, /分支已变化/);
});

test('搜刮、交易和攻城服务可独立结算，不发起模型请求', async () => {
  const 环 = 环境(初值({ 天数: 90, 当前地点: '青竹·市场' }, { 名称: '青竹', 总人口: 3, 男性人数: 2, 女性人数: 1,
    攻城: { 待处理: { 来袭: { 日期: 90, 类型: '兽潮', 规模: '小股', 需玩家: true } } } }, {
    人物: { 陆知行: { 状态: '同行', 位置: '青竹·市场' }, 路商: { 状态: '在聚落', 位置: '青竹·市场' } },
    物资: { 贡献点: { 官方: 10 } },
    记录: { 搜刮点: { 箱子: { 名称: '箱子', 地点: '青竹·市场', 风险: '', 已打开: true, 物品: [
      { 键: '净水', 编号: '1', 名称: '净水', 分类: '饮水', 数量: 2, 已取: 0 },
    ] } } },
  }));
  await 环.就绪;
  环.ctx.triggerSlash = () => assert.fail('底栏操作不能自动生成');
  const 搜刮 = 环.服务.get('星陨之后_搜刮'), 交易 = 环.服务.get('星陨之后_背包交易'), 攻城 = 环.服务.get('星陨之后_攻城');
  const 查看 = 服务 => 服务.查看(环.末状态(), 环.楼.length - 1);
  assert.equal(环.末状态().物资.库存.净水, undefined);
  const { 点: [箱], 票据, 指纹 } = 查看(搜刮);
  await 搜刮.执行(票据, 指纹, { 来源: 箱.编号, 物品: 箱.物品[0].编号 });
  assert.equal(环.末状态().物资.库存.净水.数量, 1);
  const 剩余 = 查看(搜刮);
  await 搜刮.执行(剩余.票据, 剩余.指纹);
  assert.equal(环.末状态().物资.库存.净水.数量, 2);
  await 交易.登记报价(查看(交易).票据, { 来源: '路商', 给出: [{ 键: '净水', 数量: 1 }],
    获得: [{ 键: '晶核', 名称: '浅蓝晶核', 分类: '晶核', 阶位: 1, 数量: 1, 晶核来源: '非人' }], 结算积分: { 账户: '官方', 变化: -2 } });
  const 报价 = 查看(交易);
  await 交易.执行(报价.票据, 报价.待.编号, true);
  await 交易.执行(报价.票据, 报价.待.编号, true);
  assert.equal(环.末状态().物资.库存.净水.数量, 1);
  assert.equal(环.末状态().物资.库存.晶核.晶核来源, '非人');
  assert.equal(环.末状态().物资.贡献点.官方, 8);
  await 攻城.执行(查看(攻城).票据, '来袭', '守城');
  assert.equal(环.末状态().聚落.攻城.待处理.来袭.决定, '守城');
  const 战果 = { 结果: '击退', 伤亡: '一名守军阵亡', 死亡人数: 1, 工事损失: 10, 男性死亡: 1, 女性死亡: 0 };
  await assert.rejects(攻城.登记战果(查看(攻城).票据, '来袭', { ...战果, 男性死亡: 0 }), /补齐男性死亡/);
  await 攻城.登记战果(查看(攻城).票据, '来袭', 战果);
  await assert.rejects(攻城.登记战果(查看(攻城).票据, '来袭', 战果), /已入账/);
  assert.equal(环.末状态().聚落.总人口, 2);
  assert.equal(环.末状态().聚落.工事耐久, 90);
  assert.equal(环.末状态().聚落.攻城.记录.来袭.结果, '击退');
  assert.equal(环.请求.length, 0);
  assert.equal(环.楼.length, 1);
});

test('MVU 可直接改修炼、背包和库存，阶位升降重算但不再生成旧技能，并保护骰点和战报', async () => {
  const 环 = 环境(初值({ 天数: 97 }, {}, { 人物: { 陆知行: { 位置: '甲地', 实力: { 阶位: 2,
    主异能: { 名称: '烈焰', 系别: '元素系', 小系: '火系', 品级: 'D' } }, 装备: { 武器: '剑' } } },
    物资: { 库存: { 剑: { 名称: '剑', 分类: '武器', 位置: '已装备', 归属: '陆知行', 耐久: 30 } } },
    战斗: { 编号: '旧战斗', 回合: 3, 结果: '胜利', 主角: '陆知行', 对手: { 人物键: '', 名称: '对手', 阶位: 2, 品级: 'F', 能力池: {} } },
  }));
  const 实 = '/人物/陆知行/实力';
  const 升 = await 环.更新('整顿物资并继承火诀', {
    [实 + '/阶位']: 3, [实 + '/修炼进度']: 26, [实 + '/功法']: '火诀', '/修炼/功法品级': 'C',
    '/修炼/契机/传承': { 等级: '普通', 名称: '承袭火诀' }, '/修炼/来源': ['伪造'],
    '/修炼/最近结算': { 编号: '伪造', 主角: '陆知行', 动作: '打坐', 事实: '伪造', 骰点: 1 },
    '/背包/剑/耐久': 77, '/库存/药/名称': '急救药', '/库存/药/分类': '药品', '/库存/药/数量': 3,
    '/库存/药/归属': '陆知行', '/库存/药/位置': '随身', '/战斗/回合': 99, '/人物/陆知行/装备/武器': '不存在',
  });
  assert.equal(升.人物.陆知行.实力.阶位, 3);
  assert.equal(升.人物.陆知行.实力.修炼进度, 26);
  assert.equal(升.修炼.功法品级, 'C');
  assert.equal(升.修炼.契机.传承.名称, '承袭火诀');
  assert.equal(升.修炼.最近结算, undefined);
  assert.equal(升.修炼.来源.length, 0);
  assert.equal(升.人物.陆知行.实力.技能, undefined);
  assert.equal(升.人物.陆知行.能力池.生命上限 > 100, true);
  assert.equal(升.物资.库存.剑.耐久, 77);
  assert.equal(升.物资.库存.药.数量, 3);
  assert.equal(升.人物.陆知行.装备.武器, '剑');
  assert.equal(升.战斗.回合, 3);
  const 拒绝 = await 环.更新('核对修为', { [实 + '/阶位']: 11 });
  assert.equal(拒绝.人物.陆知行.实力.阶位, 3);
  const 降 = await 环.更新('修为回落并把剑收起来', { [实 + '/阶位']: 2, '/物资/库存/剑/位置': '随身' });
  assert.equal(降.人物.陆知行.实力.阶位, 2);
  assert.equal(降.人物.陆知行.能力池.生命上限, 100);
  assert.equal(降.人物.陆知行.实力.技能, undefined);
  assert.equal(降.人物.陆知行.装备.武器, '无');
});

test('交易失败保留独立消耗，同键付款只结算一次', async () => {
  const 初 = 初值({ 天数: 90 }, {}, {
    物资: { 库存: {
      净水: { 名称: '净水', 分类: '饮水', 数量: 2, 归属: '陆知行', 位置: '随身' },
      绷带: { 名称: '绷带', 分类: '药品', 数量: 2, 归属: '陆知行', 位置: '随身' },
    } },
  });
  const 条款 = { 类型: '交易', 来源: '路商', 给出: [{ 键: '净水', 数量: 2 }],
    获得: [{ 键: '小药瓶', 名称: '小药瓶', 分类: '药品', 数量: 1 }] };
  const 环 = 环境(初);
  await 环.更新('问路商怎么换', { '/记录/物资操作': 条款 });
  const 后 = await 环.更新('确认交易', {
    '/物资/库存/净水/数量': 1, '/物资/库存/绷带/数量': 1,
    '/记录/独立物资变动': [{ 键: '净水', 增减: -1, 证据: '队友先用掉了一份净水' }],
  }, '队友先用掉了一份净水。');
  assert.equal(后.物资.库存.净水.数量, 1);
  assert.equal(后.物资.库存.绷带.数量, 1);
  assert.equal(后.物资.库存.小药瓶, undefined);
  assert.match(后.记录.结算.报告, /可用库存不足/);

  const 成功 = 环境(初);
  await 成功.更新('看看路商的条款', { '/记录/物资操作': 条款 });
  const 完成 = await 成功.更新('确认交易', {
    '/物资/库存/净水/数量': 0,
    '/物资/库存/小药瓶': { 名称: '小药瓶', 分类: '药品', 数量: 1, 归属: '陆知行', 位置: '随身' },
  });
  assert.equal(完成.物资.库存.净水, undefined);
  assert.equal(完成.物资.库存.小药瓶.数量, 1);
  assert.equal(完成.物资.交易记录.length, 1);
});

test('时钟校正只更新时钟，随后经过已经结算的日期时不重复扣付', async () => {
  const 水 = { 名称: '饮水', 分类: '饮水', 数量: 20, 归属: '陆知行', 位置: '随身' };
  const 环 = 环境(初值({ 天数: 5 }, {}, { 物资: { 库存: { 水 } }, 记录: { 结算: { 上次结算天数: 5 } } }));
  await 环.就绪;
  const 编辑 = [...环.服务.values()].find(项 => typeof 项.打开 === 'function' && typeof 项.保存 === 'function');
  const { 会话 } = 编辑.打开({ 组: '校正时钟', 键: [] }, 0);
  assert.throws(() => 编辑.保存(会话, { 天数: '3', 时间: '25:06' }), /24 小时/);
  assert.equal(环.末状态().世界.天数, 5);
  编辑.保存(会话, { 天数: '3', 时间: '9:06' });
  assert.equal(环.末状态().世界.时间, '09:06');
  assert.equal(环.末状态().物资.库存.水.数量, 20);
  const 至旧日 = await 环.更新('两天后', { '/记录/时间推进': { 分钟: 2880 } });
  assert.equal(至旧日.世界.天数, 5);
  assert.equal(至旧日.物资.库存.水.数量, 20);
  const 次日 = await 环.更新('再过一天', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(次日.物资.库存.水.数量, 19);
});

test('同日生存阈值即时结算，理智恢复会清除脚本异常，尸变不会回退', async () => {
  const 环 = 环境();
  const 疯 = await 环.更新('查看情况', { '/人物/陆知行/生存/理智': 0 });
  assert.equal(疯.人物.陆知行.异常状态.疯狂.来源, '理智归零');
  const 恢复 = await 环.更新('继续', { '/人物/陆知行/生存/理智': 45 });
  assert.equal(恢复.人物.陆知行.异常状态.疯狂, undefined);
  const 尸变 = await 环.更新('继续', { '/人物/陆知行/生存/感染度': 100 });
  assert.equal(尸变.人物.陆知行.身体, '尸变');
  assert.match(尸变.记录.结算.报告, /尸变/);
  const 再写 = await 环.更新('继续', { '/人物/陆知行/身体': '健全', '/人物/陆知行/生存/感染度': 40 });
  assert.equal(再写.人物.陆知行.身体, '尸变');
  assert.equal(再写.人物.陆知行.生存.感染度, 100);
});

test('新剧情物品统一进入主角背包，首次建档的队友穿戴保持归属', async () => {
  const 初 = 初值({ 当前地点: '渡口' }, {}, { 人物: { 陆知行: { 状态: '同行', 位置: '渡口' } } });
  const 环 = 环境(初);
  const 随身物 = (名称, 归属, 分类 = '材料', 重量 = 1) => ({ 名称, 归属, 分类, 数量: 1, 重量, 位置: '随身' });
  const 后 = await 环.更新('同伴带着护甲加入，收起工具和药品', {
    '/人物/新同伴': { 状态: '同行', 位置: '渡口', 装备: { 防具: '护甲' } },
    '/物资/库存/工具': 随身物('工具', '队伍', '工具'),
    '/物资/库存/药': 随身物('药', '新同伴', '药品'),
    '/物资/库存/护甲': { ...随身物('护甲', '新同伴', '防具'), 位置: '已装备' },
    '/物资/库存/超重物': 随身物('巨石', '新同伴', '材料', 200),
  });
  assert.equal(后.物资.库存.工具.归属, '陆知行');
  assert.equal(后.物资.库存.药.归属, '陆知行');
  assert.equal(后.物资.库存.护甲.归属, '新同伴');
  assert.equal(后.人物.新同伴.装备.防具, '护甲');
  assert.equal(后.物资.库存.超重物, undefined, '不能通过写到队友背包绕过主角负重');
});

test('码头城外算外出，同行人员口粮统一扣主角背包', async () => {
  const 水 = { 分类: '饮水', 名称: '水', 数量: 8, 位置: '随身' };
  const 初 = 初值({ 当前地点: '青竹·城外码头' }, { 名称: '青竹', 总人口: 2 }, {
    人物: { 陆知行: { 位置: '青竹·城外码头', 状态: '同行' }, 队友: { 位置: '青竹·城外码头', 状态: '同行' },
      远客: { 位置: '远方', 状态: '外出' } }, 物资: { 库存: {
      主角水: { ...水, 归属: '陆知行' }, 备用水: { ...水, 归属: '陆知行' }, 仓库_水: { ...水, 归属: '聚落', 位置: '仓库' },
    } },
  });
  const 后 = await 环境(初).更新('扎营一夜', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(后.物资.库存.主角水.数量, 6);
  assert.equal(后.物资.库存.备用水.数量, 8);
  assert.equal(后.物资.库存.仓库_水.数量, 6);
});

test('两条已核验纪要随正文各提交一次，跨线索比较用正文连接发起一次分析', async () => {
  const 纪要 = (编号, 摘要) => ({ 编号, 楼层: 0, 页: 0, 天数: 2, 类型: '约定', 地点: '甲地', 摘要, 来源: '第0楼' });
  const 初 = 初值({}, {}, { 记录: { 纪要: [纪要('XY-0-0-1', '净水协议允许先使用储水池'), 纪要('XY-0-0-2', '北门约定需要在黄昏交接')] } });
  const 环 = 环境(初);
  环.ctx.generateRaw = async 配置 => { 环.请求.push(配置); return '[]'; };
  环.楼[0].message = '净水协议允许先使用储水池。北门约定需要在黄昏交接。';
  await 环.就绪;
  const 提示 = async dryRun => {
    const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }];
    await 环.发事件('提示词', { chat, dryRun });
    return chat[0].content;
  };
  环.新楼('user', '查净水协议');
  assert.match(await 提示(false), /净水协议允许/);
  assert.equal(环.请求.length, 0);
  环.新楼('user', '结合净水协议和北门约定的线索');
  assert.match(await 提示(true), /北门约定需要/);
  assert.equal(环.请求.length, 0);
  await 环.发事件('生成', 'normal', {}, false);
  for (const 内容 of [await 提示(false), await 提示(false)]) {
    assert.match(内容, /在正文中对照这些纪要/);
    assert.equal((内容.match(/净水协议允许/g) ?? []).length, 1);
    assert.equal((内容.match(/北门约定需要/g) ?? []).length, 1);
  }
  assert.equal(环.请求.length, 1);
  assert.equal(环.请求[0].custom_api, undefined);
});

test('未核验的 AM 不进入正文，已核验的原句只在当前备选有效', async () => {
  const 环 = 环境();
  const 证据 = '北门闸机旁有一道旧划痕';
  环.楼[0].message = 证据 + '。';
  环.ctx.window.parent.AutoCardUpdaterAPI = { exportTableAsJson: () => ({
    历史: { name: '纪要表', content: [['编码索引', '纪要', '概览', '地点'], ['AM0001', 证据, '', '北门']] },
  }) };
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_纪要');
  const 提示 = async () => {
    const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]<记忆回溯>旧世界书中未经核验的内容</记忆回溯>' }];
    await 环.发事件('提示词', { chat, dryRun: false });
    return chat[0].content;
  };
  const 读 = 服务.查看(环.末状态(), 0);
  assert.equal(读.条目[0].编号, 'AM0001');
  assert.equal(读.条目[0].核验, undefined);
  环.新楼('user', '查 AM0001');
  assert.doesNotMatch(await 提示(), /旧划痕|未经核验的内容/);
  环.楼.pop();
  await 服务.关联(服务.查看(环.末状态(), 0).票据, 'AM0001', 0, 证据);
  环.新楼('user', '查 AM0001');
  assert.equal(((await 提示()).match(/AM0001/g) ?? []).length, 1);
  环.楼[0].swipe_id = 1;
  环.楼[0].message = '北门经过翻修。';
  assert.doesNotMatch(await 提示(), /AM0001|旧划痕/);
});

test('报价确认先存回执，断线、漏补丁和重生成均只成交一次', async () => {
  const 环 = 环境(初值({}, {}, { 物资: { 贡献点: { 官方: 10 } } }));
  const 条款 = { 类型: '交易', 来源: '路商', 获得: [{ 键: '清水', 名称: '清水', 分类: '饮水', 数量: 2 }],
    结算积分: { 账户: '官方', 变化: -3 } };
  await 环.更新('询价', { '/记录/物资操作': 条款 }, '路商报价。<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable><StatusPlaceHolderImpl/>');
  const 操作楼 = 环.新楼('user', '确认交易');
  for (const 类型 of ['normal', 'regenerate', 'swipe']) await 环.发事件('生成', 类型, {}, false);
  assert.equal(环.末状态().物资.贡献点.官方, 7);
  assert.equal(环.末状态().物资.库存.清水.数量, 2);
  const 回执 = 环.楼[操作楼].data.xingyun_confirmed_operation;
  assert.match(回执.结果, /交易已结算/);
  const 重开 = 环境();
  重开.楼.splice(0, 重开.楼.length, ...JSON.parse(JSON.stringify(环.楼)));
  await 重开.就绪;
  for (const 类型 of ['normal', 'regenerate']) await 重开.发事件('生成', 类型, {}, false);
  assert.equal(重开.末状态().物资.贡献点.官方, 7);
  assert.equal(重开.末状态().物资.库存.清水.数量, 2);
  assert.equal(重开.末状态().物资.交易记录.length, 1);
  const 答复楼 = 环.新楼('assistant', '路商把水递过来。');
  await 环.发事件('消息', 答复楼, 'normal');
  assert.equal(环.末状态().物资.库存.清水.数量, 2);
  环.楼[答复楼].swipe_id = 1;
  环.楼[答复楼].data = {};
  环.楼[答复楼].message = '拿到水后，路商继续招呼其他顾客。';
  await 环.发事件('生成', 'regenerate', {}, false);
  await 环.发事件('消息', 答复楼, 'regenerate');
  assert.equal(环.末状态().物资.贡献点.官方, 7);
  assert.equal(环.末状态().物资.库存.清水.数量, 2);
  assert.equal(环.末状态().物资.交易记录.length, 1);
});

test('同楼续写只落实追加补丁，已经经过的十五分钟不会重算', async () => {
  const 环 = 环境();
  const 块 = (路径, 值) => '<UpdateVariable><JSONPatch>' + JSON.stringify([{ op: 'add', path: 路径, value: 值 }]) + '</JSONPatch></UpdateVariable>';
  const 原补丁 = 块('/记录/时间推进', { 分钟: 15 });
  const 前 = await 环.更新('巡视十五分钟', { '/记录/时间推进': { 分钟: 15 } }, '主角走过一段路。' + 原补丁);
  assert.equal(前.世界.时间, '12:15');
  await 环.发事件('生成', 'continue', {}, false);
  const 尾 = 环.楼.at(-1);
  尾.message += '窗外开始下雨。' + 块('/世界/天气', '小雨');
  const 当前 = { stat_data: structuredClone(前) };
  await 环.发事件('开始', 当前);
  const 命令 = [
    { type: 'set', args: ['/记录/时间推进', '{"分钟":15}'] },
    { type: 'set', args: ['/世界/天气', '"小雨"'] },
  ];
  await 环.发事件('补丁', 当前, 命令, 尾.message);
  assert.equal(命令.length, 1);
  for (const { args: [路径, 值] } of 命令) _.set(当前.stat_data, 环.ctx.__星陨结算__.拆路径(路径), JSON.parse(值));
  await 环.发事件('结束', 当前, { stat_data: 前 });
  尾.data = 当前;
  assert.equal(环.末状态().世界.时间, '12:15');
  assert.equal(环.末状态().世界.天气, '小雨');
});

test('模拟楼层 JSON 序列化往返保留纪要和回执，后续普通楼层只保存引用', async () => {
  const 初 = 初值();
  const 环 = 环境(初);
  const { 写快照变量 } = 环.ctx.__星陨结算__;
  const 选项 = message_id => ({ type: 'message', message_id });
  const 长文 = '第2天：在石桥找到一张旧地图。';
  const s = structuredClone(初);
  s.记录.归档事件 = [长文];
  s.记录.物资回执 = { 已领: '脚本已发放一份净水。' };
  写快照变量({ stat_data: s }, 选项(0));
  const 原记录 = 环.楼[0].data.xingyun_archive;
  assert.equal(Object.keys(原记录).length, 2);
  环.新楼('user', '继续');
  const 后楼 = 环.新楼('assistant', '他们整理装备。');
  写快照变量({ stat_data: s }, 选项(后楼));
  assert.equal(Object.keys(环.楼[后楼].data.xingyun_archive).length, 0);
  assert.equal(环.楼[后楼].data.xingyun_archive_refs.归档事件[0].楼层, 0);
  const 导出 = 环.楼.map(楼 => JSON.stringify(楼)).join('\n');
  const 重开 = 环境(初);
  重开.楼.splice(0, 重开.楼.length, ...导出.split('\n').map(JSON.parse));
  const 重新读 = 重开.ctx.__星陨结算__.读快照变量;
  assert.equal(重新读(选项(后楼)).stat_data.记录.归档事件[0], 长文);
  assert.equal(重新读(选项(后楼)).stat_data.记录.物资回执.已领, s.记录.物资回执.已领);
  重开.楼[0].swipe_id = 1;
  assert.equal(重新读(选项(后楼)).stat_data.记录.归档事件.length, 0);
  assert.equal(重开.末状态().世界.天数, 2);
});

test('历史折叠到展开才初始化老楼的界面，并保持原正文与请求历史', async () => {
  const 事件 = new EventTarget();
  const 类 = () => {
    const 表 = new Set();
    return { add: a => 表.add(a), remove: a => 表.delete(a), contains: a => 表.has(a),
      toggle: (a, v) => { if (v) 表.add(a); else 表.delete(a); } };
  };
  const 历史正文 = '北门的巡逻没有换班。';
  let 按钮, 初始化 = 0, 刷新;
  const 文本 = { classList: 类(), textContent: 历史正文, before: 元素 => { 按钮 = 元素; } };
  const 楼 = { dataset: {}, getAttribute: () => '2', querySelector: 选择 => 选择 === '.mes_text' ? 文本 : 按钮 };
  const 文档 = {
    ...事件, head: { append() {} },
    createElement: () => ({ setAttribute(键, 值) { this[键] = 值; }, remove() {}, addEventListener(键, 回调) { this[键] = 回调; } }),
    querySelectorAll: () => [楼],
    addEventListener: 事件.addEventListener.bind(事件), removeEventListener: 事件.removeEventListener.bind(事件), dispatchEvent: 事件.dispatchEvent.bind(事件),
  };
  const 源 = 名 => stripTypeScriptTypes(readFileSync(new URL(名, import.meta.url), 'utf8')).replace(/^export /gm, '');
  const ctx = { 宿: 文档, 宿窗: { requestAnimationFrame: fn => { 刷新 = fn; return 1; }, cancelAnimationFrame() {} },
    CustomEvent, getLastMessageId: () => 7, getCurrentMessageId: () => 2,
    window: { parent: { document: 文档 }, frameElement: { closest: () => 楼 }, addEventListener() {} },
    初始化: () => { 初始化++; },
  };
  runInNewContext(源('../脚本/状态栏/历史消息折叠.ts') + '\n' + 源('../共用/历史界面.ts') + '\n更新历史折叠(); 挂历史界面(初始化);', ctx);
  刷新();
  assert.equal(楼.dataset.xingyunHistory, 'folded');
  assert.equal(文本.classList.contains('xingyun-history-text-hidden'), true);
  assert.equal(初始化, 0);
  const 环 = 环境();
  await 环.就绪;
  const 请求 = async () => {
    const chat = [{ role: 'system', content: '[XY_MVU_STATE_CONTEXT]' }, { role: 'assistant', content: 历史正文 }];
    await 环.发事件('提示词', { chat, dryRun: false });
    return chat[1].content;
  };
  const 折叠时 = await 请求();
  按钮.click();
  assert.equal(按钮['aria-expanded'], 'true');
  assert.equal(文本.classList.contains('xingyun-history-text-hidden'), false);
  assert.equal(初始化, 1);
  assert.equal(文本.textContent, 历史正文);
  assert.equal(await 请求(), 折叠时);
  按钮.click();
  按钮.click();
  assert.equal(初始化, 1);
});

test('纪要跳过猜测，连续证据复用编号，旧分支保留原纪要', async () => {
  const 环 = 环境();
  const 提案 = 证据 => ({ 类型: '发现', 证据 });
  const 疑 = await 环.更新('推测水源', { '/记录/纪要提案': 提案('可能是地下涌出的水源') }, '可能是地下涌出的水源。');
  assert.equal(疑.记录.纪要.length, 0);
  const 首 = '石碑背面有一条维修记录';
  const 发现 = await 环.更新('擦去浮尘', { '/记录/纪要提案': 提案(首) }, 首 + '。');
  assert.equal(发现.记录.纪要.length, 1);
  const 原 = 发现.记录.纪要[0], 补 = '维修记录标注了北门的水泵';
  const 继续 = await 环.更新('把石碑翻过来', { '/记录/纪要提案': { ...提案(补), 接续编号: 原.编号 } }, 补 + '。');
  assert.equal(继续.记录.纪要.length, 1);
  assert.equal(继续.记录.纪要[0].编号, 原.编号);
  assert.equal(继续.记录.纪要[0].摘要, `${首}；${补}`);
  assert.equal(发现.记录.纪要[0].摘要, 首);
});

test('支线阶段必须匹配在场候选和旧阶段，直接覆盖和传闻不推进', async () => {
  const 初 = 初值({ 天数: 240, 当前地点: '青竹·医务室' }, { 名称: '青竹' }, { 人物: {
    陆知行: { 状态: '同行', 位置: '青竹·医务室' },
    沈曼青: { 状态: '在聚落', 位置: '青竹·医务室', 支线: { 实验站: { 阶段: 2, 备注: '已收到邀请函。' } } },
  } });
  const { 更新 } = 环境(初);
  const 反馈 = { 人物: '沈曼青', 支线: '实验站', 原阶段: 2, 已发生: '沈曼青已经到实验站完成首次交接' };
  const 直接 = await 更新('继续喝茶', { '/人物/沈曼青/支线/实验站/阶段': 5, '/记录/支线反馈': 反馈 });
  assert.equal(直接.人物.沈曼青.支线.实验站.阶段, 2);
  const 错阶段 = await 更新('找沈曼青谈陆文渊的邀请。', { '/记录/支线反馈': { ...反馈, 原阶段: 3 } });
  assert.equal(错阶段.人物.沈曼青.支线.实验站.阶段, 2);
  const 进展 = await 更新('找沈曼青谈陆文渊的邀请。', { '/记录/支线反馈': 反馈 }, '沈曼青已经到实验站完成首次交接。');
  assert.equal(进展.人物.沈曼青.支线.实验站.阶段, 3);
});

test('开局存档以回读为准，本地新版和删除在重新打开时仍有效', async () => {
  const 源 = readFileSync(new URL('../界面/开局页/存档.js', import.meta.url), 'utf8');
  const 本地 = new Map(), 元素 = new Map();
  let 全局 = {
    '星陨之后开局存档·结构2': { 测试: { 时间: '2025-01-01T00:00:00.000Z', 数据: { 旧: true } } },
    '星陨之后开局存档': { 旧局: { 时间: '2024-01-01T00:00:00.000Z', 数据: { 不可覆盖: true } } },
  };
  const 旧存档 = JSON.stringify(全局['星陨之后开局存档']);
  let 失败 = true;
  const 上下文 = {
    选: 键 => { if (!元素.has(键)) 元素.set(键, {}); return 元素.get(键); },
    localStorage: { getItem: 键 => 本地.get(键), setItem: (键, 值) => 本地.set(键, 值) },
    getVariables: () => structuredClone(全局),
    replaceVariables: 值 => { if (失败) throw Error('模拟拒绝'); 全局 = structuredClone(值); },
  };
  const 套件 = '(() => {' + 源 + '\nreturn 存档;})()';
  const 首 = runInNewContext(套件, 上下文);
  assert.equal(await 首.写({ 测试: { 数据: { 新: true } } }), '仅浏览器');
  assert.equal(runInNewContext(套件, 上下文).取().测试.数据.新, true);
  assert.equal(await 首.写({ 测试: { 已删除: true } }), '仅浏览器');
  assert.equal(runInNewContext(套件, 上下文).取().测试, undefined);
  失败 = false;
  await 首.写({});
  assert.equal(全局['星陨之后开局存档·结构2'].测试.已删除, true);
  assert.equal(JSON.stringify(全局['星陨之后开局存档']), 旧存档);
});

const 身体项目 = ['口腔', '阴道', '肛门', '无保护内射'];
const 身体基准 = Object.fromEntries(身体项目.map(项目 => [项目, 20]));
const 身体依据 = (项目, 增加 = 1, 人物 = '苏婉') => Array.from({ length: 增加 }, (_, i) =>
  `${人物}${项目}已发生第${['一', '二', '三', '四'][i]}次独立接触。`).join('');
const 身体申请 = (项目, 增加 = 1, 依据 = 身体依据(项目, 增加), 人物 = '苏婉') => ({ 人物, 项目, 增加, 依据 });
const 身体初值 = ({ 世界 = {}, 人物 = {}, ...其他 } = {}) => 初值(世界, {}, { ...其他, 人物: {
  陆知行: { 性别: '男', 状态: '同行', 位置: 世界.当前地点 ?? '甲地' },
  苏婉: { 性别: '女', 状态: '同行', 位置: 世界.当前地点 ?? '甲地', 生理: { 周期偏移: 0 }, 身体记录: { ...身体基准, 受孕窗风险: 7 } },
  ...人物,
} });
const 身体总值 = (s, 人物 = '苏婉') => 身体项目.map(项目 => s.人物[人物].身体记录[项目]);

test('已建档普通女性NPC四项反馈正常入账并更新最近记录，不依赖固定人物名单', async () => {
  const 名 = '林晓雨';
  const 环 = 环境(身体初值({ 人物: { [名]: { 性别: '女', 年龄: 26, 状态: '同行', 位置: '甲地' } } }));
  const 反馈 = 身体项目.map((项目, i) => ({ 人物: 名, 项目, 对象: '陈明', 地点: '甲地', 依据: `${名}的本轮记录事件${i + 1}已经完成。` }));
  const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': 反馈, '/记录/时间推进': { 分钟: 0 } }, 反馈.map(项 => 项.依据).join(''));
  assert.deepEqual(身体总值(后, 名), [1, 1, 1, 1]);
  assert.match(后.人物[名].身体记录.最近, /第 2 天 12:00\n对象　陈明\n地点　甲地/);
  assert.deepEqual(身体总值(后), [20, 20, 20, 20]);
});

test('同轮新建女性NPC先具名到场后发生事件，首次计数与最近记录立即入账', async () => {
  const 名 = '林晓雨', 环 = 环境(身体初值());
  const 反馈 = 身体项目.map((项目, i) => ({ 人物: 名, 项目, 对象: '陈明', 依据: `${名}完成本轮记录事件${i + 1}。` }));
  const 后 = await 环.更新('继续。', {
    [`/人物/${名}`]: { 性别: '女', 年龄: 26, 状态: '同行', 位置: '甲地', 身体记录: { ...身体基准 } },
    '/记录/身体记录反馈': 反馈, '/记录/时间推进': { 分钟: 0 },
  }, `${名}随后来到甲地。` + 反馈.map(项 => 项.依据).join(''));
  assert.deepEqual(身体总值(后, 名), [1, 1, 1, 1], '新人物的未授权历史总值仍归零，本轮有效事件各加一');
  assert.match(后.人物[名].身体记录.最近, /第 2 天 12:00\n对象　陈明\n地点　甲地/);
  const 重 = await 身体同楼解析(环, 后, { '/记录/身体记录反馈': 反馈 });
  assert.deepEqual(身体总值(重, 名), [1, 1, 1, 1]);
  assert.equal(重.人物[名].身体记录.最近, 后.人物[名].身体记录.最近);
  const 新事件 = { ...反馈[0], 依据: `${名}完成下一轮记录事件。` };
  const 次 = await 环.更新('进入下一轮。', { '/记录/身体记录反馈': [新事件] }, 新事件.依据);
  assert.deepEqual(身体总值(次, 名), [2, 1, 1, 1]);
});

test('已有未知性别NPC本轮补正仅建档，下一轮明确女性后可正常计数', async () => {
  const 名 = '林晓雨';
  const 环 = 环境(身体初值({ 人物: { [名]: { 性别: '未知', 年龄: 26, 状态: '同行', 位置: '甲地' } } }));
  const 反馈 = { 人物: 名, 项目: '口腔', 依据: `${名}完成本轮记录事件。` };
  const 首 = await 环.更新('确认人物资料。', { [`/人物/${名}/性别`]: '女', '/记录/身体记录反馈': [反馈] }, 反馈.依据);
  assert.equal(首.人物[名].性别, '女');
  assert.deepEqual(身体总值(首, 名), [0, 0, 0, 0]);
  assert.equal(首.人物[名].身体记录.最近, '');
  const 次 = await 环.更新('下一轮。', { '/记录/身体记录反馈': [反馈] }, 反馈.依据);
  assert.deepEqual(身体总值(次, 名), [1, 0, 0, 0]);
  assert.match(次.人物[名].身体记录.最近, /时间.*\n对象　未知\n地点　甲地/);
});

test('新建NPC仍排除未知、男性、未出现和阵亡', async () => {
  const 名 = '林晓雨', 事件 = { 人物: 名, 项目: '口腔' };
  for (const [性别, 状态] of [['未知', '同行'], ['男', '同行'], ['女', '未出现'], ['女', '阵亡']]) {
    const 位置 = '甲地', 正文 = '林晓雨。';
    const 后 = await 环境(身体初值()).更新('继续。', {
      [`/人物/${名}`]: { 性别, 年龄: 26, 状态, 位置 }, '/记录/身体记录反馈': [事件],
    }, 正文);
    assert.deepEqual(身体总值(后, 名), [0, 0, 0, 0], `${性别}/${状态}/${正文}`);
    assert.equal(后.人物[名].身体记录.最近, '');
  }
});

test('新建女性NPC按实际时间节点计数，同轮重复不叠加且最近记录使用有效事件时钟', async () => {
  const 名 = '林晓雨', 一 = { 人物: 名, 项目: '口腔', 对象: '陈明', 依据: `${名}完成记录事件一。` };
  const 二 = { ...一, 项目: '阴道', 依据: `${名}完成记录事件二。` };
  const 后 = await 环境(身体初值()).更新('按顺序推进。', {
    [`/人物/${名}`]: { 性别: '女', 年龄: 26, 状态: '外出', 位置: '远镇' },
    '/记录/时间推进': { 分钟: 40, 节点: [
      { 分钟: 10, 变化: [
        { 路径: `/人物/${名}/位置`, 值: '甲地' }, { 路径: `/人物/${名}/状态`, 值: '同行' },
        { 路径: '/记录/身体记录反馈', 值: [一] },
      ] },
      { 分钟: 25, 变化: [{ 路径: '/记录/身体记录反馈', 值: [一, 二] }] },
    ] },
  }, `${名}来到甲地。${一.依据}${二.依据}`);
  assert.deepEqual(身体总值(后, 名), [1, 1, 0, 0]);
  assert.match(后.人物[名].身体记录.最近, /第 2 天 12:25\n对象　陈明\n地点　甲地/);
  assert.equal(后.世界.时间, '12:40');
});

const 欲系初值 = (进度 = 0, 阶 = 0) => 身体初值({ 全局: { 当前路线: '陆知行', 欲系觉醒者: ['季伯常'] }, 人物: {
  季伯常: { 性别: '男', 状态: '在聚落', 位置: '远镇', 实力: { 阶位: 1, 主异能: { 系别ID: 'desire', 品级: '神阶' } } },
  苏婉: { 性别: '女', 状态: '同行', 位置: '甲地', 实力: { 阶位: 阶, 修炼进度: 进度,
    主异能: { 系别ID: 阶 ? 'heal' : '', 品级: 'F' } }, 身体记录: 身体基准 },
} });
const 欲系申请 = 项目 => ({ ...身体申请(项目), 对象: '季伯常' });

test('欲系正式结算收益、首醒和AI重复修为保护，重解析及JSON重开不重抽', async () => {
  const 环 = 环境(欲系初值(98));
  const 事件 = 欲系申请('无保护内射');
  const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': [事件], '/人物/苏婉/实力/修炼进度': 80,
    '/人物/苏婉/实力/阶位': 3 }, 事件.依据);
  assert.equal(后.人物.苏婉.实力.阶位, 1);
  assert.equal(后.人物.苏婉.实力.修炼进度, 4.5);
  assert.ok(['fire','water','ice','thunder','wind','earth','mind','heal','body'].includes(后.人物.苏婉.实力.主异能.系别ID));
  const 原系 = 后.人物.苏婉.实力.主异能.系别ID;
  assert.equal(后.人物.苏婉.能力池.灵气上限, 50);
  const 重 = await 身体同楼解析(环, 后, { '/记录/身体记录反馈': [事件] });
  assert.equal(重.人物.苏婉.实力.修炼进度, 4.5);
  assert.equal(重.人物.苏婉.实力.主异能.系别ID, 原系);
  const 重开 = 环境(欲系初值());
  重开.楼.splice(0, 重开.楼.length, ...JSON.parse(JSON.stringify(环.楼)));
  const 再 = await 身体同楼解析(重开, 重, { '/记录/身体记录反馈': [事件] });
  assert.equal(再.人物.苏婉.实力.修炼进度, 4.5);
  assert.equal(再.人物.苏婉.实力.主异能.系别ID, 原系);
  const 下楼 = await 环.更新('继续下一幕。', { '/记录/身体记录反馈': [欲系申请('口腔')] }, 身体依据('口腔'));
  assert.equal(下楼.人物.苏婉.实力.修炼进度, 7.5);
});

test('欲系跨日节点与续写取高补差，非法与未执行节点不发收益', async () => {
  const 初 = 欲系初值(); Object.assign(初.世界, { 天数: 8, 时间: '23:40' });
  const 环 = 环境(初);
  const 后 = await 环.更新('继续。', { '/记录/时间推进': { 分钟: 50, 节点: [
    { 分钟: 5, 变化: [{ 路径: '/记录/身体记录反馈', 值: [欲系申请('阴道')] }] },
    { 分钟: 30, 变化: [{ 路径: '/记录/身体记录反馈', 值: [欲系申请('无保护内射')] }] },
    { 分钟: 40, 变化: [{ 路径: '/人物/苏婉/身体记录/口腔', 值: 999 },
      { 路径: '/记录/身体记录反馈', 值: [欲系申请('口腔')] }] },
  ] } }, 身体依据('阴道') + 身体依据('无保护内射') + 身体依据('口腔'));
  assert.equal(后.人物.苏婉.实力.修炼进度, 6.5);
  const 续环 = 环境(欲系初值());
  const 块 = 事件 => '<UpdateVariable><JSONPatch>' + JSON.stringify([{ op: 'add', path: '/记录/身体记录反馈', value: [事件] }]) + '</JSONPatch></UpdateVariable>';
  const 首项 = 欲系申请('阴道');
  const 首 = await 续环.更新('继续。', { '/记录/身体记录反馈': [首项] }, 首项.依据 + 块(首项));
  assert.equal(首.人物.苏婉.实力.修炼进度, 5);
  await 续环.发事件('生成', 'continue', {}, false);
  const 另 = 欲系申请('无保护内射'); 续环.楼.at(-1).message += 另.依据 + 块(另);
  const 续 = await 身体同楼解析(续环, 首, [['/记录/身体记录反馈', [首项]], ['/记录/身体记录反馈', [另]]]);
  assert.equal(续.人物.苏婉.实力.修炼进度, 6.5);
});

test('欲系回执越权不生效，普通对象及无事件不增加修为，人工计数不制造收益', async () => {
  const 环 = 环境(欲系初值());
  const 坏 = await 环.更新('继续。', { '/记录/身体记录回执/欲系修为': { 女性: { 苏婉: { 收益: 100 } } } });
  assert.equal(坏.人物.苏婉.实力.修炼进度, 0);
  const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': [{ ...欲系申请('口腔'), 对象: '伴侣' }] }, 身体依据('口腔'));
  assert.equal(后.人物.苏婉.身体记录.口腔, 21);
  assert.equal(后.人物.苏婉.实力.修炼进度, 0);
});

const 身体待补初值 = (值 = 0) => 身体初值({ 开局: { 已完成: true, 待补全明细: 身体项目.map(项目 => ({
  路径: ['人物', '苏婉', '身体记录', 项目], 说明: '苏婉：身体记录', 格式: '整数', 时机: '在场',
})) }, 人物: { 苏婉: { 性别: '女', 状态: '同行', 位置: '甲地', 身体记录: { 口腔: 值 } } } });

test('身体待补不阻塞首次事件，历史初值与事件分开核算并核销指定项目', async () => {
  for (const 初值 of [undefined, 12]) {
    const 环 = 环境(身体待补初值());
    const 事件 = 身体申请('口腔');
    const 后 = await 环.更新('继续。', { ...(初值 === undefined ? {} : { '/人物/苏婉/身体记录/口腔': 初值 }),
      '/记录/身体记录反馈': [事件] }, 事件.依据);
    assert.equal(后.人物.苏婉.身体记录.口腔, (初值 ?? 0) + 1);
    assert.equal(后.开局.待补全明细.length, 3);
    assert.match(后.人物.苏婉.身体记录.最近, /时间/);
    const 重 = await 身体同楼解析(环, 后, { '/记录/身体记录反馈': [事件] });
    assert.equal(重.人物.苏婉.身体记录.口腔, 后.人物.苏婉.身体记录.口腔);
  }
});

test('身体遗留正数不被待补覆盖，无效申请不能关闭零值待补', async () => {
  const 事件 = 身体申请('口腔');
  const 保留 = await 环境(身体待补初值(15)).更新('继续。', { '/人物/苏婉/身体记录/口腔': 3 });
  assert.equal(保留.人物.苏婉.身体记录.口腔, 15);
  assert.equal(保留.开局.待补全明细.length, 3);
  const 拒绝 = await 环境(身体待补初值()).更新('继续。', { '/记录/身体记录反馈': [{ ...事件, 项目: '无效' }] }, '没有对应事件。');
  assert.equal(拒绝.开局.待补全明细.length, 4);
  assert.equal(拒绝.人物.苏婉.身体记录.口腔, 0);
});

test('旧反馈的依据内容不参与AI事件结算', async () => {
  for (const [正文, 依据] of [
    ['“苏婉口腔已发生一次独立接触。”', '苏婉口腔已发生一次独立接触。'],
    ['苏婉口腔已经发生一次独立接触。', '苏婉口腔已发生一次独立接触。'],
    ['苏婉口腔没有发生一次独立接触。', '苏婉口腔已经发生一次独立接触。'],
    ['苏婉阴道已发生一次独立接触。', '苏婉口腔已发生一次独立接触。'],
  ]) {
    const 后 = await 环境(身体初值()).更新('继续。', { '/记录/身体记录反馈': [身体申请('口腔', 1, 依据)] }, 正文);
    assert.equal(后.人物.苏婉.身体记录.口腔, 21);
  }
});

test('反馈无需到场动词、同场地点或摘录，AI可指定最近一次时间', async () => {
  for (const 正文 of ['林晓雨拎着包走进甲地。', '林晓雨坐在窗边。', '林晓雨就在甲地。', '她继续。']) {
    const 后 = await 环境(身体初值()).更新('继续。', {
      '/人物/林晓雨': { 性别: '女', 年龄: 26, 状态: '外出', 位置: '远镇' },
      '/记录/身体记录反馈': [{ 人物: '林晓雨', 项目: '口腔', 对象: '陈明', 地点: '远镇', 时间: '第 2 天 11:50' }],
    }, 正文);
    assert.deepEqual(身体总值(后, '林晓雨'), [1, 0, 0, 0]);
    assert.equal(后.人物.林晓雨.身体记录.最近, '时间　第 2 天 11:50\n对象　陈明\n地点　远镇');
  }
});

test('64条无摘录反馈按人和项目分别入账，不受长正文和细分位置影响', async () => {
  const 人物 = {}, 反馈 = [];
  for (let i = 0; i < 16; i++) {
    const 名 = '女性NPC' + i;
    人物[名] = { 性别: '女', 年龄: 26, 状态: '同行', 位置: '甲地窗边' };
    for (const 项目 of 身体项目) 反馈.push({ 人物: 名, 项目 });
  }
  const 后 = await 环境(身体初值({ 人物 })).更新('继续。', { '/记录/身体记录反馈': 反馈 }, '窗外下雨。'.repeat(4000));
  for (const 名 of Object.keys(人物)) {
    assert.deepEqual(身体总值(后, 名), [1, 1, 1, 1]);
    assert.match(后.人物[名].身体记录.最近, /对象　未知\n地点　甲地/);
  }
});

test('节点按当时状态排除未出现和阵亡，首次正式出现可提交无摘录反馈', async () => {
  const 初 = 身体初值({ 人物: { 林晓雨: { 性别: '女', 年龄: 26, 状态: '未出现' } } });
  const 反馈 = { 路径: '/记录/身体记录反馈', 值: [{ 人物: '林晓雨', 项目: '口腔' }] };
  const 后 = await 环境(初).更新('继续。', { '/记录/时间推进': { 分钟: 40, 节点: [
    { 分钟: 5, 变化: [反馈] },
    { 分钟: 10, 变化: [{ 路径: '/人物/林晓雨/状态', 值: '外出' }, 反馈] },
    { 分钟: 20, 变化: [{ 路径: '/人物/林晓雨/状态', 值: '阵亡' }, { ...反馈, 值: [{ 人物: '林晓雨', 项目: '阴道' }] }] },
  ] } });
  assert.deepEqual(身体总值(后, '林晓雨'), [1, 0, 0, 0]);
  assert.match(后.人物.林晓雨.身体记录.最近, /第 2 天 12:10/);
});

test('身体跨助手楼相同原句独立计数，直写被过滤后仍报告原因', async () => {
  const 环 = 环境(身体初值()), 事件 = 身体申请('口腔');
  await 环.更新('继续。', { '/记录/身体记录反馈': [事件] }, 事件.依据);
  const 后 = await 环.更新('继续下一幕。', { '/记录/身体记录反馈': [事件] }, 事件.依据);
  assert.equal(后.人物.苏婉.身体记录.口腔, 22);
  const 非法 = await 环.更新('继续。', { '/人物/苏婉/身体记录/口腔': 99 });
  assert.equal(非法.人物.苏婉.身体记录.口腔, 22);
  assert.match(非法.记录.结算.报告, /【身体记录】.*只读/);
});

test('身体待补多轮不猜历史，合法初始化不制造最近或受孕风险，节点事件只核销已执行项目', async () => {
  const 环 = 环境(身体待补初值());
  for (let i = 0; i < 2; i++) {
    const 后 = await 环.更新('继续。', {}, '大家在休息。');
    assert.equal(后.开局.待补全明细.length, 4);
    assert.equal(后.人物.苏婉.身体记录.口腔, 0);
    assert.equal(后.人物.苏婉.身体记录.最近, '');
  }
  const 事件 = 身体申请('无保护内射');
  const 补 = await 环.更新('补历史。', { '/人物/苏婉/身体记录/无保护内射': 12 }, '大家在休息。');
  assert.equal(补.人物.苏婉.身体记录.无保护内射, 12);
  assert.equal(补.人物.苏婉.身体记录.受孕窗风险, 0);
  assert.equal(补.人物.苏婉.身体记录.最近, '');
  const 后 = await 环.更新('稍后继续。', { '/记录/时间推进': { 分钟: 10, 节点: [
    { 分钟: 5, 变化: [{ 路径: '/记录/身体记录反馈', 值: [身体申请('口腔'), 事件] }] },
  ] } }, 身体依据('口腔') + 事件.依据);
  assert.equal(后.人物.苏婉.身体记录.口腔, 1);
  assert.equal(后.人物.苏婉.身体记录.无保护内射, 13);
  assert.equal(后.开局.待补全明细.length, 2);
});

test('身体待补节点的到场与跨日风险按实际时点执行，非法节点不核销', async () => {
  const 初 = 身体待补初值();
  Object.assign(初.世界, { 天数: 8, 时间: '23:40' });
  初.人物.苏婉.生理 = { 周期偏移: 0 };
  初.人物.苏婉.状态 = '外出';
  初.人物.苏婉.位置 = '乙地';
  const 事件 = 身体申请('无保护内射');
  const 后 = await 环境(初).更新('继续。', { '/记录/时间推进': { 分钟: 40, 节点: [
    { 分钟: 5, 变化: [{ 路径: '/人物/苏婉/位置', 值: '甲地' },
      { 路径: '/记录/身体记录反馈', 值: [事件] }] },
    { 分钟: 30, 变化: [{ 路径: '/人物/苏婉/身体记录/口腔', 值: 999 },
      { 路径: '/记录/身体记录反馈', 值: [身体申请('口腔')] }] },
  ] } }, '苏婉来到甲地。' + 事件.依据 + 身体依据('口腔'));
  assert.equal(后.人物.苏婉.身体记录.无保护内射, 1);
  assert.equal(后.人物.苏婉.身体记录.口腔, 0);
  assert.equal(后.人物.苏婉.身体记录.受孕窗风险, 0);
  assert.equal(后.开局.待补全明细.length, 3);
  assert.match(后.人物.苏婉.身体记录.最近, /第 8 天 23:45/);
});

test('身体非法反馈被schema清理仍有格式通报，不影响天气和历史总值', async () => {
  for (const 值 of [{ 人物: '苏婉' }, [{ ...身体申请('口腔'), 时间: 1 }], Array(65).fill(身体申请('口腔'))]) {
    const 后 = await 环境(身体初值()).更新('继续。', { '/世界/天气': '阴天', '/记录/身体记录反馈': 值 });
    assert.equal(后.世界.天气, '阴天');
    assert.equal(后.人物.苏婉.身体记录.口腔, 20);
    assert.match(后.记录.结算.报告, /【身体记录】.*格式/);
  }
});

test('身体新旧指纹均能由NPC删除清理，不保留同名新人的旧额度', async () => {
  const 事件 = 身体申请('口腔');
  const 后 = await 环境(身体初值()).更新('继续。', { '/记录/身体记录反馈': [事件] }, 事件.依据);
  const 执 = 后.记录.身体记录回执;
  assert.equal(JSON.parse(执.近期[0])[2], '苏婉');
  执.近期.push(JSON.stringify([2, '甲地', '苏婉', '口腔', '旧格式']));
  const 变量 = { stat_data: 后 };
  登记NPC删除(后, '苏婉', 2, 0, []);
  清理NPC变量(变量, '苏婉', '年龄');
  assert.equal(执.近期.length, 0);
  assert.deepEqual(执.额度, {});
});

test('NPC删除记录经过正式结算保持只读，跨日不复活，同名新人独立初始化', async () => {
  const 初 = 身体初值({ 人物: { 新客: { 性别: '女', 年龄: 26, 状态: '同行', 位置: '甲地', 身体记录: { 口腔: 99 } } } });
  登记NPC删除(初, '新客', 0, 0, []);
  清理NPC变量({ stat_data: 初 }, '新客', '星陨之后·已确认年龄');
  const 环 = 环境(初);
  const 跨日 = await 环.更新('休息到明天。', { '/世界/天数': 初.世界.天数 + 1, '/记录/NPC删除记录': {} });
  assert.equal(跨日.人物.新客, undefined);
  assert.equal(跨日.记录.NPC删除记录.新客.身份版本, 1);
  const 后 = await 环.更新('遇到一名同名新人。', { '/人物/新客': { 性别: '女', 年龄: 21, 状态: '同行', 位置: '甲地', 身份: '大学生' } });
  assert.equal(后.人物.新客.年龄, 21);
  assert.equal(后.人物.新客.身份, '大学生');
  assert.equal(后.人物.新客.身体记录.口腔, 0);
  assert.equal(后.记录.NPC删除记录.新客.身份版本, 1);
  const 再改 = await 环.更新('继续。', { '/人物/新客/年龄': 88 });
  assert.equal(再改.人物.新客.年龄, 21, '重建后恢复年龄保护');
});

test('身体事件无需次数或关键词，固定加一并自动记录时间对象地点', async () => {
  const 环 = 环境(身体初值({ 世界: { 天数: 8, 时间: '22:30' } }));
  const 事件 = { 人物: '苏婉', 项目: '阴道', 对象: '陈明', 地点: '二楼主卧', 依据: '她和他相拥而眠。' };
  const 后 = await 环.更新('继续。', { '/世界/时间': '22:35', '/记录/身体记录反馈': [事件] }, 事件.依据);
  assert.equal(后.人物.苏婉.身体记录.阴道, 21);
  assert.equal(后.人物.苏婉.身体记录.最近, '时间　第 8 天 22:35\n对象　陈明\n地点　二楼主卧');
  const 重析 = await 身体同楼解析(环, 后, { '/记录/身体记录反馈': [{ ...事件, 对象: '另一个人' }] });
  assert.equal(重析.人物.苏婉.身体记录.阴道, 21);
  assert.equal(重析.人物.苏婉.身体记录.最近, 后.人物.苏婉.身体记录.最近);
});

test('身体最近记录保护旧文本及手动编辑，拒绝反馈不覆盖，缺对象地点使用约定值', async () => {
  const 初 = 身体初值();
  初.人物.苏婉.身体记录.最近 = '旧档自由格式，原样保留';
  const 环 = 环境(初);
  const 未变 = await 环.更新('继续。', { '/人物/苏婉/身体记录/最近': '伪造记录' });
  assert.equal(未变.人物.苏婉.身体记录.最近, 初.人物.苏婉.身体记录.最近);
  const 事件 = { 人物: '苏婉', 项目: '阴道', 依据: '她同房了。' };
  const 拒绝 = await 环.更新('继续。', { '/记录/身体记录反馈': [{ ...事件, 增加: -1 }] }, '她正在休息。');
  assert.equal(拒绝.人物.苏婉.身体记录.最近, 初.人物.苏婉.身体记录.最近);
  const 接受 = await 环.更新('继续。', { '/记录/身体记录反馈': [事件] }, 事件.依据);
  assert.equal(接受.人物.苏婉.身体记录.最近, `时间　第 ${接受.世界.天数} 天 ${接受.世界.时间}\n对象　未知\n地点　甲地`);
  const 服务 = 环.服务.get('星陨数值编辑');
  const 表单 = 服务.打开({ 组: '身体记录', 键: ['苏婉'] }, 环.楼.at(-1).message_id);
  const 输入 = Object.fromEntries(表单.字段.map(项 => [项.键, 项.当前]));
  输入.最近 = '玩家校正的记录';
  服务.保存(表单.会话, 输入);
  assert.equal(环.末状态().人物.苏婉.身体记录.最近, 输入.最近);
  const 保留 = await 环.更新('继续。', {});
  assert.equal(保留.人物.苏婉.身体记录.最近, 输入.最近);
});

test('身体记录信任AI判定，不要求事件词姓名或次数词，同批最后有效项目更新最近', async () => {
  const 环 = 环境(身体初值());
  const 事件 = 身体项目.map((项目, i) => ({ 人物: '苏婉', 项目, 对象: `对象${i}`, 地点: '房间', 依据: '她与对方相处。' }));
  const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': 事件 }, '她与对方相处。');
  assert.deepEqual(身体总值(后), [21, 21, 21, 21]);
  assert.match(后.人物.苏婉.身体记录.最近, /对象　对象3\n地点　房间$/);
});

test('身体最近记录按已执行节点先后更新，终点时钟不覆盖事件时钟', async () => {
  const 环 = 环境(身体初值({ 世界: { 天数: 8, 时间: '23:40' } }));
  const 事件 = 项目 => ({ 人物: '苏婉', 项目, 对象: '陈明', 地点: '主卧', 依据: '她和他度过这一晚。' });
  const 后 = await 环.更新('继续。', { '/记录/时间推进': { 分钟: 60, 节点: [
    { 分钟: 5, 变化: [{ 路径: '/记录/身体记录反馈', 值: [事件('口腔')] }] },
    { 分钟: 30, 变化: [{ 路径: '/记录/身体记录反馈', 值: [事件('阴道')] }] },
  ] } }, 事件('口腔').依据);
  assert.deepEqual(身体总值(后), [21, 21, 20, 20]);
  assert.equal(后.世界.时间, '00:40');
  assert.equal(后.人物.苏婉.身体记录.最近, '时间　第 9 天 00:10\n对象　陈明\n地点　主卧');
});
async function 身体同楼解析(环, 原, 变更, 正文 = 环.楼.at(-1).message) {
  const 当前 = { stat_data: structuredClone(原) };
  const 命令 = (Array.isArray(变更) ? 变更 : Object.entries(变更))
    .map(([路径, 值]) => ({ type: 'set', args: [路径, JSON.stringify(值)] }));
  await 环.发事件('开始', 当前);
  await 环.发事件('补丁', 当前, 命令, 正文);
  for (const { args: [路径, 值] } of 命令) _.set(当前.stat_data, 环.ctx.__星陨结算__.拆路径(路径), JSON.parse(值));
  当前.stat_data = Schema.parse(当前.stat_data);
  await 环.发事件('结束', 当前, { stat_data: 原 });
  环.楼.at(-1).data = 当前;
  return 环.末状态();
}

const 键插入 = (父, 键, 值) => ({ type: 'insert', args: [父, JSON.stringify(键), JSON.stringify(值)] });

test('MVU 三参数插入按子键过滤技能与建筑，保留合法反馈和带点号的键', async () => {
  const 环 = 环境(身体初值()), 当前 = { stat_data: 环.末状态() };
  await 环.就绪;
  环.新楼('assistant', '继续。');
  const 保留 = [
    键插入('记录', '基地开局反馈', {}), 键插入('记录', '遭遇反馈', {}),
    键插入('记录', '技能传承.备注', 1), 键插入('聚落', '名称', '甲地'),
    键插入('人物.苏婉.能力池', '体力', 80),
    { type: 'delete', args: ['记录', '"最近事件"'] },
    { type: 'insert', args: ['记录.最近事件', '"技能传承"'] },
  ];
  const 命令 = [...structuredClone(保留),
    键插入('记录', '_技能回执', {}), 键插入('记录', '技能传承', {}),
    键插入('人物.苏婉.实力', '技能', {}), 键插入('人物.苏婉.实力', '主异能', {}),
    键插入('人物.苏婉.能力池', '灵气值', 50), 键插入('聚落', '设施', {}),
    { type: 'set', args: ['记录', '{}'] }, { type: 'set', args: ['人物.苏婉.实力', '{}'] },
    { type: 'delete', args: ['记录', '"技能传承"'] },
    { type: 'delete', args: ['记录', '0'] },
    { type: 'move', args: ['记录._技能回执', '记录.最近事件'] },
    { type: 'move', args: ['记录.最近事件', '人物.苏婉.实力.技能'] },
  ];
  await 环.发事件('开始', 当前);
  await 环.发事件('补丁', 当前, 命令, '继续。');
  assert.deepEqual(命令, 保留);
});

test('MVU 三参数插入同时结算身体记录、最近事件和十五分钟推进', async () => {
  const 环 = 环境(身体初值({ 世界: { 时间: '09:00' } }));
  await 环.就绪;
  for (const [次, 地点] of ['甲地', '乙地'].entries()) {
    const 原 = 环.末状态(), 当前 = { stat_data: structuredClone(原) };
    const 事件 = { 人物: '苏婉', 项目: '口腔', 地点 };
    const 命令 = [
      键插入('["记录"]', '身体记录反馈', [事件, 事件]),
      键插入('["记录"]', '最近事件', [地点]),
      键插入('["记录"]', '时间推进', { 分钟: 15 }),
    ];
    const 正文 = '继续。';
    环.新楼('user', 正文);
    环.新楼('assistant', 正文);
    await 环.发事件('开始', 当前);
    await 环.发事件('补丁', 当前, 命令, 正文);
    assert.equal(命令.length, 3);
    for (const { args: [父, 键, 值] } of 命令) _.get(当前.stat_data, 父)[JSON.parse(键)] = JSON.parse(值);
    当前.stat_data = Schema.parse(当前.stat_data);
    await 环.发事件('结束', 当前, { stat_data: 原 });
    环.楼.at(-1).data = 当前;
    const 后 = 环.末状态();
    assert.equal(后.人物.苏婉.身体记录.口腔, 21 + 次);
    assert.ok(后.人物.苏婉.身体记录.最近.endsWith(地点));
    assert.deepEqual(后.记录.最近事件, [地点]);
    assert.equal(后.世界.时间, 次 ? '09:30' : '09:15');
  }
});

test('身体记录正式事件链兼容旧反馈但每项固定加一，消费反馈并生成脚本回执', async () => {
  for (const 项目 of 身体项目) for (const 增加 of [1, 2, 3]) {
    const 环 = 环境(身体初值());
    const 申请 = 身体申请(项目, 增加);
    const 后 = await 环.更新('继续当前场景。', { '/记录/身体记录反馈': [申请] }, 申请.依据);
    assert.equal(后.人物.苏婉.身体记录[项目], 21, `${项目}+${增加}`);
    for (const 其他 of 身体项目.filter(x => x !== 项目)) assert.equal(后.人物.苏婉.身体记录[其他], 20);
    assert.equal(后.人物.苏婉.身体记录.受孕窗风险, 7);
    assert.equal(后.记录.身体记录反馈, undefined);
    assert.ok(Object.keys(后.记录.身体记录回执 ?? {}).length > 0, '合法增量必须有脚本回执');
    assert.deepEqual(身体总值(环.楼[0].data.stat_data), [20, 20, 20, 20], '不能改写前序楼层');
  }
});

test('身体记录普通及额外解析均按MVU反馈入账，正文不触发自主计数', async () => {
  for (const 额外解析 of [false, true]) {
    const 初 = 身体初值();
    for (const 项目 of 身体项目) 初.人物.苏婉.身体记录[项目] = 0;
    const 环 = 环境(初);
    环.ctx.Mvu.isDuringExtraAnalysis = () => 额外解析;
    const 申请 = 身体项目.map(项目 => 身体申请(项目));
    const 正文 = 申请.map(项 => 项.依据).join('');
    const 后 = await 环.更新('继续当前场景。', { '/记录/身体记录反馈': 申请 }, 正文);
    assert.deepEqual(身体总值(后), [1, 1, 1, 1], `额外解析=${额外解析}`);
    const 重析 = await 身体同楼解析(环, 后, { '/记录/身体记录反馈': 申请 });
    assert.deepEqual(身体总值(重析), [1, 1, 1, 1], '重解析不能重复累计');

    const 补丁 = '<UpdateVariable><JSONPatch>' + JSON.stringify([
      { op: 'add', path: '/记录/身体记录反馈', value: 申请 },
    ]) + '</JSONPatch></UpdateVariable>';
    for (const 消息 of ['苏婉正在休息。', '', 补丁, '<analysis>' + 正文 + '</analysis>']) {
      const 伪证 = 环境(身体初值());
      伪证.ctx.Mvu.isDuringExtraAnalysis = () => 额外解析;
      const 未发生 = await 伪证.更新('继续。', {}, 消息);
      assert.deepEqual(身体总值(未发生), [20, 20, 20, 20]);
      const 入账 = await 身体同楼解析(伪证, 未发生, { '/记录/身体记录反馈': 申请 }, 正文 + 补丁);
      assert.deepEqual(身体总值(入账), [21, 21, 21, 21]);
    }
  }
});

test('身体记录额外解析的跨日节点保留按时点计数', async () => {
  const 环 = 环境(身体初值({ 世界: { 天数: 8, 时间: '23:40' } }));
  环.ctx.Mvu.isDuringExtraAnalysis = () => true;
  const 申请 = 身体申请('无保护内射');
  const 后 = await 环.更新('过一小时。', { '/记录/时间推进': { 分钟: 60, 节点: [
    { 分钟: 30, 变化: [{ 路径: '/记录/身体记录反馈', 值: [申请] }] },
  ] } }, 申请.依据);
  assert.equal(后.世界.天数, 9);
  assert.equal(后.人物.苏婉.身体记录.无保护内射, 21);
  assert.equal(后.人物.苏婉.身体记录.受孕窗风险, 8);
  assert.match(后.人物.苏婉.身体记录.最近, /^时间　第 9 天 00:10\n/);
});

test('身体记录直接设置总值包括旧值加一全部拒绝，其他天气补丁正常', async () => {
  for (const 总值 of [0, 19, 21, 999999]) {
    const 环 = 环境(身体初值());
    const 后 = await 环.更新('继续当前场景。', {
      ...Object.fromEntries(身体项目.map(项目 => [`/人物/苏婉/身体记录/${项目}`, 总值])),
      '/人物/苏婉/身体记录/受孕窗风险': 999,
      '/世界/天气': '雨天',
    }, 身体项目.map(项目 => 身体依据(项目)).join(''));
    assert.deepEqual(身体总值(后), [20, 20, 20, 20], `直接设置${总值}`);
    assert.equal(后.人物.苏婉.身体记录.受孕窗风险, 7);
    assert.equal(后.世界.天气, '雨天');
  }
});

test('身体记录非法增加逐项拒绝且保留同批合法项，不把字符串小数钳成合法整数', async () => {
  const 环 = 环境(身体初值());
  const 依据 = 身体依据('口腔', 3), 好项 = 身体申请('肛门', 2);
  const 反馈 = [-1, 0, 4, 1.5, '2'].map(增加 => 身体申请('口腔', 增加, 依据));
  反馈.push(好项);
  const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': 反馈 }, 依据 + 好项.依据);
  assert.deepEqual(身体总值(后), [20, 20, 21, 20]);
  assert.equal(后.记录.身体记录反馈, undefined);
});

test('身体记录兼容旧摘录且不校验长度和正文来源', async () => {
  const 坏证据 = [
    ['苏婉口腔已发生第一次独立接触。', '苏婉只是坐在窗边。', 1],
    ['苏婉口腔已发生第一次独立接触。', '<think>苏婉口腔已发生第一次独立接触。</think>苏婉坐在窗边。', 1],
    ['苏婉口腔已发生第一次独立接触。', '<UpdateVariable>苏婉口腔已发生第一次独立接触。</UpdateVariable>苏婉坐在窗边。', 1],
    ['他', '他', 1],
    ['苏婉口腔已发生第一次独立接触。' + '证'.repeat(241), '苏婉口腔已发生第一次独立接触。' + '证'.repeat(241), 1],
  ];
  for (const [依据, 正文, 增加] of 坏证据) {
    const 环 = 环境(身体初值());
    const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': [身体申请('口腔', 增加, 依据)] }, 正文);
    assert.deepEqual(身体总值(后), [21, 20, 20, 20], 依据);
    assert.equal(后.记录.身体记录反馈, undefined);
  }
});

test('身体记录保留女性身份限制，外出失散及本轮正式登场均按反馈入账', async () => {
  const 身份 = [
    { 性别: '男', 状态: '同行', 位置: '甲地' },
    { 性别: '女', 状态: '外出', 位置: '远镇' },
    { 性别: '女', 状态: '失散', 位置: '甲地' },
    { 性别: '女', 状态: '未出现', 位置: '甲地' },
    { 性别: '女', 状态: '阵亡', 位置: '甲地' },
  ];
  for (const 人 of 身份) {
    const 环 = 环境(身体初值({ 人物: { 苏婉: { ...人, 身体记录: { ...身体基准 } } } }));
    const 申请 = 身体申请('阴道', 2);
    const 后 = await 环.更新('继续。', { '/人物/苏婉/性别': '女', ...(人.状态 === '未出现' ? { '/人物/苏婉/状态': '同行' } : {}),
      '/记录/身体记录反馈': [申请], '/世界/天气': '阴天' }, 申请.依据);
    const 可用 = 人.性别 === '女' && 人.状态 !== '阵亡';
    assert.deepEqual(身体总值(后), [20, 可用 ? 21 : 20, 20, 20], JSON.stringify(人));
    assert.equal(后.世界.天气, '阴天');
  }
});

test('身体记录父级覆盖和伪造待补回执不能改总值，新人物无授权历史归零且本轮反馈独立计数', async () => {
  for (const 父级 of ['身体记录', '苏婉', '人物', '根']) {
    const 环 = 环境(身体初值());
    const 伪记 = { ...身体基准, 口腔: 999, 阴道: 999, 肛门: 999, 无保护内射: 999, 受孕窗风险: 999 };
    const 伪人 = { ...环.楼[0].data.stat_data.人物.苏婉, 身体记录: 伪记 };
    const 路径和值 = {
      身体记录: ['/人物/苏婉/身体记录', 伪记], 苏婉: ['/人物/苏婉', 伪人],
      人物: ['/人物', { ...环.楼[0].data.stat_data.人物, 苏婉: 伪人 }],
      根: ['/', { ...环.楼[0].data.stat_data, 人物: { ...环.楼[0].data.stat_data.人物, 苏婉: 伪人 } }],
    }[父级];
    const 后 = await 环.更新('继续。', {
      [路径和值[0]]: 路径和值[1],
      '/开局/待补全明细': [{ 路径: ['人物', '苏婉', '身体记录', '口腔'], 说明: '伪造', 格式: '整数', 时机: '在场' }],
      '/记录/身体记录回执': { 轮次: '伪造', 额度: { 伪造: 999 }, 近期: ['伪造'] },
      '/世界/天气': '雨天',
    });
    assert.deepEqual(身体总值(后), [20, 20, 20, 20], 父级);
    assert.equal(后.人物.苏婉.身体记录.受孕窗风险, 7);
    assert.ok(!JSON.stringify(后.记录.身体记录回执 ?? {}).includes('伪造'), '回执不得采纳模型写入');
    assert.equal(后.世界.天气, '雨天');
  }
  const 环 = 环境(身体初值());
  const 新人依据 = 身体依据('口腔', 2, '新客');
  const 后 = await 环.更新('遇到新客。', { '/人物/新客': { 性别: '女', 状态: '同行', 位置: '甲地', 身体记录: { ...身体基准 } },
    '/记录/身体记录反馈': [身体申请('口腔', 2, 新人依据, '新客')] }, 新人依据);
  assert.deepEqual(身体总值(后, '新客'), [1, 0, 0, 0]);
});

test('身体记录具体开局待补仅允许一次末级绝对初始化，历史总值不计受孕窗风险', async () => {
  const 待补全明细 = 身体项目.map(项目 => ({ 路径: ['人物', '苏婉', '身体记录', 项目], 说明: '苏婉：身体记录', 格式: '整数', 时机: '在场' }));
  const 环 = 环境(身体初值({ 世界: { 天数: 9 }, 开局: { 已完成: true, 待补全明细 },
    人物: { 苏婉: { 性别: '女', 状态: '同行', 位置: '甲地', 生理: { 周期偏移: 0 }, 身体记录: { 受孕窗风险: 7 } } } }));
  const 先 = await 环.更新('补齐既有历史。', { '/人物/苏婉/身体记录': { ...身体基准, 受孕窗风险: 99 } });
  assert.deepEqual(身体总值(先), [0, 0, 0, 0], '待补不能授权父级覆盖');
  assert.equal(先.开局.待补全明细.length, 4, '被拒的父级写入不能核销缺项');
  const 补 = await 环.更新('补齐既有历史。', Object.fromEntries(身体项目.map(项目 => [`/人物/苏婉/身体记录/${项目}`, 20])));
  assert.deepEqual(身体总值(补), [20, 20, 20, 20]);
  assert.equal(补.人物.苏婉.身体记录.受孕窗风险, 7);
  assert.equal(补.开局.待补全明细.length, 0);
  const 重写 = await 环.更新('再写一次。', Object.fromEntries(身体项目.map(项目 => [`/人物/苏婉/身体记录/${项目}`, 21])));
  assert.deepEqual(身体总值(重写), [20, 20, 20, 20]);
  const 申请 = 身体申请('无保护内射', 2);
  const 增 = await 环.更新('继续当前场景。', { '/记录/身体记录反馈': [申请] }, 申请.依据);
  assert.equal(增.人物.苏婉.身体记录.无保护内射, 21);
  assert.equal(增.人物.苏婉.身体记录.受孕窗风险, 8);
});

test('身体记录同楼同项目重复去重且累计最多一，其他项目独立额度', async () => {
  const 环 = 环境(身体初值());
  const 两次 = 身体申请('口腔', 2);
  const 第三次 = 身体申请('口腔', 1, '苏婉口腔已发生第三次独立接触。');
  const 第四次 = 身体申请('口腔', 1, '苏婉口腔已发生第四次独立接触。');
  const 别项 = 身体申请('肛门', 3);
  const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': [两次, 两次, 第三次, 第四次, 别项] },
    两次.依据 + 第三次.依据 + 第四次.依据 + 别项.依据);
  assert.deepEqual(身体总值(后), [21, 20, 21, 20]);
  assert.equal(后.记录.身体记录反馈, undefined);
});

test('身体记录受孕风险只计合法无保护内射增量，伪总值和其他项目不会制造风险', async () => {
  const 环 = 环境(身体初值({ 世界: { 天数: 9 } }));
  const 好项 = 身体申请('口腔', 3);
  const 拒绝 = await 环.更新('继续。', { '/人物/苏婉/身体记录/无保护内射': 999,
    '/人物/苏婉/身体记录/受孕窗风险': 999, '/记录/身体记录反馈': [好项, 身体申请('无保护内射', 4, 身体依据('无保护内射', 3))] },
    好项.依据 + 身体依据('无保护内射', 3));
  assert.equal(拒绝.人物.苏婉.身体记录.口腔, 21);
  assert.equal(拒绝.人物.苏婉.身体记录.无保护内射, 20);
  assert.equal(拒绝.人物.苏婉.身体记录.受孕窗风险, 7);
  const 申请 = 身体申请('无保护内射', 3);
  const 合法 = await 环.更新('继续。', { '/记录/身体记录反馈': [申请] }, 申请.依据);
  assert.equal(合法.人物.苏婉.身体记录.无保护内射, 21);
  assert.equal(合法.人物.苏婉.身体记录.受孕窗风险, 8);
});

test('身体记录跨日漏时点拒绝，时间节点按发生日周期计风险且直接节点总值拒绝', async () => {
  const 环 = 环境(身体初值({ 世界: { 天数: 8, 时间: '23:40' } }));
  const 申请 = 身体申请('无保护内射');
  const 漏节点 = await 环.更新('过一小时。', { '/记录/时间推进': { 分钟: 60 }, '/记录/身体记录反馈': [申请] }, 申请.依据);
  assert.equal(漏节点.世界.天数, 9);
  assert.equal(漏节点.人物.苏婉.身体记录.无保护内射, 20);
  assert.equal(漏节点.人物.苏婉.身体记录.受孕窗风险, 7);
  assert.equal(漏节点.记录.身体记录反馈, undefined);

  const 分段 = 环境(身体初值({ 世界: { 天数: 8, 时间: '23:40' } }));
  const 前事 = 身体申请('无保护内射', 1, '第8天23:45，苏婉无保护内射已发生第一次独立接触。');
  const 后事 = 身体申请('无保护内射', 1, '第9天00:10，苏婉无保护内射已发生第二次独立接触。');
  const 结果 = await 分段.更新('按先后经历这段时间。', { '/记录/时间推进': { 分钟: 50, 节点: [
    { 分钟: 5, 变化: [{ 路径: '/记录/身体记录反馈', 值: [前事] }] },
    { 分钟: 25, 变化: 身体项目.map(项目 => ({ 路径: `/人物/苏婉/身体记录/${项目}`, 值: 999 })) },
    { 分钟: 30, 变化: [{ 路径: '/记录/身体记录反馈', 值: [后事] }] },
  ] } }, 前事.依据 + 后事.依据);
  assert.equal(结果.世界.天数, 9);
  assert.equal(结果.世界.时间, '00:30');
  assert.deepEqual(身体总值(结果), [20, 20, 20, 21], JSON.stringify(结果.记录));
  assert.equal(结果.人物.苏婉.身体记录.受孕窗风险, 7, '午夜前已用本楼额度，午夜后同项目不重复增加风险');
  assert.match(结果.人物.苏婉.身体记录.最近, /^时间　第 8 天 23:45\n/);
  assert.equal(结果.记录.身体记录反馈, undefined);
});

test('身体记录时间节点遭遇攻城截断后不能消费未来事件', async () => {
  const 初 = 身体初值({ 世界: { 天数: 2, 当前地点: '青竹' } });
  初.聚落 = Schema.parse({ 聚落: { 名称: '青竹', 总人口: 600, 男性人数: 300, 女性人数: 300, 防御工事: '木质围栏',
    攻城: { 成为基地日: 2, 下次兽潮日: 4, 下次丧尸潮日: 5 } } }).聚落;
  const 环 = 环境(初);
  const 先 = 身体申请('口腔'), 未来 = 身体申请('阴道', 2);
  const 后 = await 环.更新('休整六天。', { '/记录/时间推进': { 分钟: 6 * 1440, 节点: [
    { 分钟: 30, 变化: [{ 路径: '/记录/身体记录反馈', 值: [先] }] },
    { 分钟: 4 * 1440, 变化: [{ 路径: '/记录/身体记录反馈', 值: [未来] }] },
  ] } }, 先.依据 + 未来.依据);
  assert.equal(后.世界.天数, 4);
  assert.equal(后.世界.时间, '00:00');
  assert.deepEqual(身体总值(后), [21, 20, 20, 20]);
  assert.match(后.人物.苏婉.身体记录.最近, /^时间　第 2 天 /);
  assert.equal(后.记录.身体记录反馈, undefined);
});

test('身体记录同楼重解析和续写不能重放，追加证据也不能超过本楼一次', async () => {
  const 环 = 环境(身体初值());
  const 块 = 反馈 => '<UpdateVariable><JSONPatch>' + JSON.stringify([{ op: 'add', path: '/记录/身体记录反馈', value: 反馈 }]) + '</JSONPatch></UpdateVariable>';
  const 两次 = 身体申请('口腔', 2), 原正文 = 两次.依据 + 块([两次]);
  const 首 = await 环.更新('继续。', { '/记录/身体记录反馈': [两次] }, 原正文);
  assert.equal(首.人物.苏婉.身体记录.口腔, 21);
  const 重析 = await 身体同楼解析(环, 首, { '/记录/身体记录反馈': [两次] });
  assert.equal(重析.人物.苏婉.身体记录.口腔, 21);
  await 环.发事件('生成', 'continue', {}, false);
  const 新事 = 身体申请('口腔', 1, '苏婉口腔已发生第三次独立接触。');
  环.楼.at(-1).message += 新事.依据 + 块([新事]);
  const 续 = await 身体同楼解析(环, 重析, [['/记录/身体记录反馈', [两次]], ['/记录/身体记录反馈', [新事]], ['/世界/天气', '雨天']]);
  assert.equal(续.人物.苏婉.身体记录.口腔, 21);
  assert.equal(续.世界.天气, '雨天');
  assert.equal(续.记录.身体记录反馈, undefined);
});

test('身体记录备选分支独立累计且JSON往返后重复解析不会再增', async () => {
  const 初 = 身体初值(), 环 = 环境(初), 首项 = 身体申请('肛门', 2);
  const 首 = await 环.更新('继续。', { '/记录/身体记录反馈': [首项] }, 首项.依据);
  assert.equal(首.人物.苏婉.身体记录.肛门, 21);
  const 尾 = 环.楼.at(-1), 首存档 = structuredClone(尾.data), 首序列 = JSON.stringify(首存档);
  const 另一项 = 身体申请('肛门', 1, '这一备选中苏婉肛门已发生第一次独立接触。');
  Object.assign(尾, { swipe_id: 1, message: 另一项.依据, swipes: [首项.依据, 另一项.依据],
    swipe_info: [{ variables: 首存档 }, { variables: { stat_data: structuredClone(初) } }], data: { stat_data: structuredClone(初) } });
  await 环.发事件('生成', 'regenerate', {}, false);
  const 另 = await 身体同楼解析(环, 初, { '/记录/身体记录反馈': [另一项] });
  assert.equal(另.人物.苏婉.身体记录.肛门, 21);
  assert.equal(JSON.stringify(尾.swipe_info[0].variables), 首序列, '另一备选不得改写原分支');
  const 重开 = 环境(初);
  重开.楼.splice(0, 重开.楼.length, ...JSON.parse(JSON.stringify(环.楼)));
  await 重开.就绪;
  const 重析 = await 身体同楼解析(重开, 重开.末状态(), { '/记录/身体记录反馈': [另一项] });
  assert.equal(重析.人物.苏婉.身体记录.肛门, 21);
  assert.deepEqual(身体总值(重开.楼[0].data.stat_data), [20, 20, 20, 20]);
});

test('身体记录玩家手动编辑总值保留，后续模型直写不能覆盖而合法增量接在手改后', async () => {
  const 环 = 环境(身体初值());
  await 环.就绪;
  const 服务 = 环.服务.get('星陨数值编辑');
  const 表单 = 服务.打开({ 组: '身体记录', 键: ['苏婉'] }, 0);
  const 输入 = Object.fromEntries(表单.字段.map(项 => [项.键, 项.当前]));
  for (const 项目 of 身体项目) 输入[项目] = '40';
  服务.保存(表单.会话, 输入);
  assert.deepEqual(身体总值(环.末状态()), [40, 40, 40, 40]);
  const 直接 = await 环.更新('看看天气。', { '/人物/苏婉/身体记录/口腔': 41, '/世界/天气': '晴天' });
  assert.deepEqual(身体总值(直接), [40, 40, 40, 40]);
  const 申请 = 身体申请('口腔', 2);
  const 后 = await 环.更新('继续。', { '/记录/身体记录反馈': [申请] }, 申请.依据);
  assert.deepEqual(身体总值(后), [41, 40, 40, 40]);
  assert.equal(后.世界.天气, '晴天');
});

test('身体记录世界书同房措辞可作为阴道一次增量的逐字依据', async () => {
  const 环 = 环境(身体初值());
  const 依据 = '苏婉与伴侣在卧室完成了一次同房。';
  const 后 = await 环.更新('继续当前场景。', { '/记录/身体记录反馈': [身体申请('阴道', 1, 依据)] }, 依据);
  assert.deepEqual(身体总值(后), [20, 21, 20, 20]);
  assert.equal(后.记录.身体记录反馈, undefined);
});

test('身体记录初始化不占事件额度，同楼续写首次事件及下一楼各加一次', async () => {
  const 环 = 环境(身体初值({ 开局: { 已完成: true, 待补全明细: [
    { 路径: ['人物', '苏婉', '身体记录', '口腔'], 说明: '苏婉：身体记录', 格式: '整数', 时机: '在场' },
  ] }, 人物: { 苏婉: { 性别: '女', 状态: '同行', 位置: '甲地', 身体记录: {} } } }));
  const 原补丁 = '<UpdateVariable><JSONPatch>' + JSON.stringify([{ op: 'add', path: '/人物/苏婉/身体记录/口腔', value: 20 }]) + '</JSONPatch></UpdateVariable>';
  const 初始 = await 环.更新('补齐既有历史。', { '/人物/苏婉/身体记录/口腔': 20 }, '苏婉的既有历史记录已核对。' + 原补丁);
  assert.equal(初始.人物.苏婉.身体记录.口腔, 20);
  await 环.发事件('生成', 'continue', {}, false);
  const 申请 = 身体申请('口腔');
  环.楼.at(-1).message += 申请.依据 + '<UpdateVariable><JSONPatch>' + JSON.stringify([{ op: 'add', path: '/记录/身体记录反馈', value: [申请] }]) + '</JSONPatch></UpdateVariable>';
  const 续写 = await 身体同楼解析(环, 初始, [['/人物/苏婉/身体记录/口腔', 20], ['/记录/身体记录反馈', [申请]]]);
  assert.equal(续写.人物.苏婉.身体记录.口腔, 21, '初始化是历史基数，续写中的首次真实事件另计一次');
  assert.equal(续写.记录.身体记录反馈, undefined);
  const 重 = await 身体同楼解析(环, 续写, [['/人物/苏婉/身体记录/口腔', 20], ['/记录/身体记录反馈', [申请]]]);
  assert.equal(重.人物.苏婉.身体记录.口腔, 21);
  const 下楼 = await 环.更新('继续下一幕。', { '/记录/身体记录反馈': [申请] }, 申请.依据);
  assert.equal(下楼.人物.苏婉.身体记录.口腔, 22);
});

test('身体记录已用额度和去重回执只读，模型清空或父级覆盖不能恢复本楼额度', async () => {
  const 环 = 环境(身体初值());
  const 申请 = 身体申请('口腔', 3);
  const 首 = await 环.更新('继续。', { '/记录/身体记录反馈': [申请] }, 申请.依据);
  assert.equal(首.人物.苏婉.身体记录.口腔, 21);
  const 原执 = JSON.stringify(首.记录.身体记录回执);
  const 超额 = 身体申请('口腔', 1, '苏婉口腔已发生第四次独立接触。');
  环.楼.at(-1).message += 超额.依据;
  const 后 = await 身体同楼解析(环, 首, {
    '/记录': { ...首.记录, 身体记录回执: { 轮次: JSON.stringify(['测试存档', 2, 0]), 额度: {}, 近期: [] } },
    '/记录/身体记录回执': { 轮次: JSON.stringify(['测试存档', 2, 0]), 额度: {}, 近期: [] },
    '/记录/身体记录反馈': [申请, 超额], '/世界/天气': '雨天',
  });
  assert.equal(后.人物.苏婉.身体记录.口腔, 21);
  assert.equal(JSON.stringify(后.记录.身体记录回执), 原执);
  assert.equal(后.记录.身体记录反馈, undefined);
  assert.equal(后.世界.天气, '雨天');
});

const 请求正文标记 = '<星陨之后·正文职责>', 请求更新标记 = '<星陨之后·变量输出格式>';

async function 发MVU提示(环, { 正文 = false, 更新 = false, 额外 = false, 预览 = false } = {}) {
  if (!额外) await 环.发事件('生成', 'normal', {}, 预览);
  // false 不能证明单模型/完成。此夹具只模拟观察到的标记，不模拟来源接口。
  环.ctx.Mvu.isDuringExtraAnalysis = () => false;
  const chat = [{ role: 'system', content: ['[XY_MVU_STATE_CONTEXT]', 正文 && 请求正文标记, 更新 && 请求更新标记]
    .filter(Boolean).join('\n') }];
  await 环.发事件('提示词', { chat, dryRun: 预览 });
}

function 补丁文本(天气) {
  return `<UpdateVariable><JSONPatch>[{"op":"replace","path":"/世界/天气","value":"${天气}"}]</JSONPatch></UpdateVariable>`;
}

function 天气命令(天气) {
  return { type: 'set', args: ['/世界/天气', JSON.stringify(天气)],
    full_match: `{"op":"replace","path":"/世界/天气","value":"${天气}"}` };
}

async function 执行MVU轮(环, 消息, 命令, 已建) {
  const 原 = 已建?.原 ?? 环.末状态();
  let 楼层 = 已建?.楼层;
  if (楼层 === undefined) {
    环.新楼('user', '看看天气。');
    楼层 = 环.新楼('assistant', 消息);
  }
  const 当前 = { stat_data: structuredClone(原) };
  await 环.发事件('开始', 当前);
  await 环.发事件('补丁', 当前, 命令, 消息);
  for (const { type, args: [路径, 值] } of 命令) {
    if (type === 'add') _.update(当前.stat_data, 环.ctx.__星陨结算__.拆路径(路径), 旧 => Number(旧 ?? 0) + JSON.parse(值));
    else _.set(当前.stat_data, 环.ctx.__星陨结算__.拆路径(路径), JSON.parse(值));
  }
  当前.stat_data = Schema.parse(当前.stat_data);
  await 环.发事件('结束', 当前, { stat_data: 原 });
  // 本地事件夹具整表保存，不代表上游 MVU 的字段白名单写回已通过验收。
  环.ctx.replaceVariables(当前, { type: 'message', message_id: 楼层 });
  if (已建?.消息 !== false) await 环.发事件('消息', 楼层, 'normal');
  return { 楼层, 当前 };
}

test('自加同行女性按对象补全和编辑爱意，保留独立历史与对陆分数', async () => {
  const 路径 = ['人物', '林悦', '情感', '心上人', '陈默', '爱意'];
  const 环 = 环境(初值({ 天数: 90, 当前地点: '青竹' }, {}, {
    开局: { 已完成: true, 同行: ['林悦'], 待补全明细: [{ 路径, 说明: '林悦：对陈默的爱意', 格式: '比例', 时机: '在场' }] },
    人物: { 林悦: { 性别: '女', 状态: '同行', 位置: '青竹', 情感: { 心爱之人: '陈默', 爱意: 15,
      心上人: { 陈默: { 关系: '恋人', 公开: false }, 周宁: { 爱意: 18 } } } } },
  }));
  await 环.就绪;
  const { 当前, 楼层 } = await 执行MVU轮(环, '林悦在场。', [{ type: 'set', args: ['/' + 路径.join('/'), '72'] }]);
  assert.equal(当前.stat_data.人物.林悦.情感.心上人.陈默.爱意, 72);
  assert.equal(当前.stat_data.开局.待补全明细.length, 0);
  const 服务 = 环.服务.get('星陨数值编辑');
  const 表单 = 服务.打开({ 组: '心上人', 键: ['林悦', '陈默'] }, 楼层);
  const 输入 = Object.fromEntries(表单.字段.map(项 => [项.键, 项.当前]));
  服务.保存(表单.会话, { ...输入, 爱意: '60' });
  const 情 = 环.末状态().人物.林悦.情感;
  assert.equal(情.爱意, 15);
  assert.equal(情.心上人.周宁.爱意, 18);
  assert.equal(情.心上人.陈默.爱意, 60);
  assert.equal(情.心上人.陈默.历史最高, 72);
});

test('情感经过正式MVU事件链，delta优先、历史最高维护且每日上涨封顶', async () => {
  const 环 = 环境(初值({ 天数: 90, 当前地点: '青竹' }, {}, { 开局: { 已完成: true, 已结算首轮: true, 待补全明细: [] },
    人物: { 苏婉: { 性别: '女', 状态: '同行', 位置: '青竹', 情感: {
      爱意: 42, 爱意历史最高: 60, 堕落: 37, 堕落日: 90, 堕落当日涨幅: 13,
    } } } }));
  await 环.就绪;
  const 原 = structuredClone(环.末状态());
  const 路 = '/人物/苏婉/情感/';
  const { 当前 } = await 执行MVU轮(环, '她认真表达了自己的想法。', [
    { type: 'set', args: [路+'爱意', '99'] }, { type: 'add', args: [路+'爱意', '3'] },
    { type: 'add', args: [路+'堕落', '5'] }, { type: 'set', args: [路+'爱意历史最高', '100'] },
    { type: 'set', args: ['/世界/天气', '"阴天"'] },
  ]);
  const 情 = 当前.stat_data.人物.苏婉.情感;
  assert.equal(情.爱意, 45); assert.equal(情.爱意历史最高, 60);
  assert.equal(情.堕落, 39); assert.equal(情.堕落当日涨幅, 15);
  assert.equal(当前.stat_data.世界.天气, '阴天');
  assert.equal(原.人物.苏婉.情感.爱意, 42);
  const 后 = await 执行MVU轮(环, '继续当日谈话。', [{ type: 'add', args: [路+'堕落', '5'] }]);
  assert.equal(后.当前.stat_data.人物.苏婉.情感.堕落, 39);
  const 重开 = 环境(JSON.parse(JSON.stringify(后.当前.stat_data)));
  await 重开.就绪;
  const 降 = await 执行MVU轮(重开, '她重新审视了自己的决定。', [{ type: 'add', args: [路+'爱意', '-5'] }]);
  assert.equal(降.当前.stat_data.人物.苏婉.情感.爱意, 40);
  assert.equal(降.当前.stat_data.人物.苏婉.情感.爱意历史最高, 60);
});

test('情感错误写法经过正式事件链，父级明确数值兼容且不能重置日上限', async () => {
  const 环 = 环境(初值({ 天数: 90, 当前地点: '青竹' }, {}, { 开局: { 已完成: true, 已结算首轮: true, 待补全明细: [], 改名: { 季伯常: { 姓: '陈', 名: '安' } } },
    人物: { 苏婉: { 性别: '女', 状态: '同行', 位置: '青竹', 情感: {
      爱意: 42, 爱意历史最高: 60, 堕落: 37, 堕落日: 90, 堕落当日涨幅: 13,
      心上人: { 季伯常: { 爱意: 7, 历史最高: 10, 关系: '暧昧' } },
    } } } }));
  await 环.就绪;
  const 路 = '/人物/苏婉/情感/';
  const 首 = await 执行MVU轮(环, '她认真表达了自己的感受。', [{ type: 'set', args: [路.slice(0,-1), JSON.stringify({
    爱意: '2', 爱意历史最高: 100, 堕落: '2', 堕落日: 999, 堕落当日涨幅: 0, 与陆知行关系: '暧昧',
    心上人: { 陈安: { 爱意: '2', 历史最高: 100, 关系: '暧昧' } },
  })] }]);
  const 情 = 首.当前.stat_data.人物.苏婉.情感;
  assert.equal(情.爱意, 44); assert.equal(情.爱意历史最高, 60); assert.equal(情.堕落, 39);
  assert.equal(情.堕落日, 90); assert.equal(情.堕落当日涨幅, 15); assert.equal(情.与陆知行关系, '暧昧');
  assert.equal(情.心上人.季伯常.爱意, 9); assert.equal(情.心上人.季伯常.历史最高, 10); assert.equal(情.心上人.陈安, undefined);
  const 次 = await 执行MVU轮(环, '随后继续讨论。', [
    { type: 'insert', args: [路+'爱意', '45'] }, { type: 'set', args: [路+'堕落', '99'] },
    { type: 'set', args: [路+'心上人/陈安/爱意', '2'] },
  ]);
  assert.equal(次.当前.stat_data.人物.苏婉.情感.爱意, 45); assert.equal(次.当前.stat_data.人物.苏婉.情感.堕落, 39);
  assert.equal(次.当前.stat_data.人物.苏婉.情感.心上人.季伯常.爱意, 11);
  const 重开 = 环境(JSON.parse(JSON.stringify(次.当前.stat_data)));
  await 重开.就绪;
  const 后 = await 执行MVU轮(重开, '新的回应。', [{ type: 'add', args: [路+'爱意', '"2"'] }]);
  assert.equal(后.当前.stat_data.人物.苏婉.情感.爱意, 47);
});

test('其他保护已拒绝的整个人物覆盖不能借情感兼容重新取得修改许可', async () => {
  const 环 = 环境(初值({ 天数: 90 }, {}, { 开局: { 已完成: true, 已结算首轮: true, 待补全明细: [] },
    人物: { 苏婉: { 性别: '女', 状态: '同行', 情感: { 爱意: 42, 堕落: 37 } } } }));
  await 环.就绪;
  const 人 = structuredClone(环.末状态().人物.苏婉);
  人.情感.爱意 = 2; 人.情感.堕落 = 2;
  const 命令 = [{ type: 'set', args: ['/人物/苏婉', JSON.stringify(人)] }, 天气命令('阴天')];
  const 后 = await 执行MVU轮(环, '天空转阴。', 命令);
  assert.equal(命令.length, 1);
  assert.equal(后.当前.stat_data.人物.苏婉.情感.爱意, 42);
  assert.equal(后.当前.stat_data.人物.苏婉.情感.堕落, 37);
  assert.equal(后.当前.stat_data.世界.天气, '阴天');
});

test('随正文请求保留完整更新，不新增模型请求或改写原文', async () => {
  const 环 = 环境(初值({ 天气: '晴天' }), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true, 更新: true });
  const 命令 = [天气命令('雨天')];
  const { 当前 } = await 执行MVU轮(环, '雨落在屋檐上。\n' + 补丁文本('雨天'), 命令);
  assert.equal(命令.length, 1);
  assert.equal(当前.stat_data.世界.天气, '雨天');
  assert.equal(环.末状态().世界.天气, '雨天');
  assert.equal(环.楼.at(-1).message, '雨落在屋檐上。\n' + 补丁文本('雨天'));
  assert.equal(环.请求.length + 环.分类请求.length, 0);
  assert.ok(!环.警告.some(文本 => /额外更新|多个更新块/.test(文本)));
});

test('分步标记不是来源授权，A+B 都保留并提示核对而不假报防重', async () => {
  const 环 = 环境(初值({ 天气: '晴天' }), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true });
  const 正文 = '雨落在屋檐上。\n' + 补丁文本('雨天');
  const 原 = 环.末状态();
  环.新楼('user', '看看天气。');
  const 楼层 = 环.新楼('assistant', 正文);
  await 发MVU提示(环, { 更新: true, 额外: true });
  环.楼[楼层].message += '\n\n' + 补丁文本('雪天');
  const 命令 = [天气命令('雨天'), 天气命令('雪天')];
  const { 当前 } = await 执行MVU轮(环, 环.楼[楼层].message, 命令, { 原, 楼层 });
  assert.deepEqual(命令.map(项 => 项.full_match), [天气命令('雨天').full_match, 天气命令('雪天').full_match]);
  assert.equal(当前.stat_data.世界.天气, '雪天');
  assert.match(环.警告.at(-1), /多个更新块.*保留 MVU 原更新/);
  assert.match(环.通知[0][0], /未自动防重/);
});

test('额外回包未确认时不武断删除原生命令，也不自动重试', async () => {
  const 环 = 环境(初值({ 天气: '晴天' }), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true });
  const 正文 = '雨落在屋檐上。\n' + 补丁文本('雨天');
  const 原 = 环.末状态();
  环.新楼('user', '看看天气。');
  const 楼层 = 环.新楼('assistant', 正文);
  await 发MVU提示(环, { 更新: true, 额外: true });
  const 命令 = [天气命令('雨天')];
  const { 当前 } = await 执行MVU轮(环, 正文, 命令, { 原, 楼层 });
  assert.equal(命令.length, 1);
  assert.equal(当前.stat_data.世界.天气, '雨天');
  assert.equal(环.请求.length + 环.分类请求.length, 0);
  assert.ok(!环.警告.some(文本 => /未执行变量写入|已确认额外/.test(文本)));
});

test('无法识别请求来源的多个更新块保留原命令并提示核对', async () => {
  const 环 = 环境(初值({ 天气: '晴天' }), false);
  await 环.就绪;
  await 发MVU提示(环);
  const 正文 = 补丁文本('雨天') + '\n另一次更新：\n' + 补丁文本('雪天');
  const 命令 = [天气命令('雨天')];
  const { 当前 } = await 执行MVU轮(环, 正文, 命令);
  assert.equal(命令.length, 1);
  assert.equal(当前.stat_data.世界.天气, '雨天');
  assert.match(环.警告.at(-1), /多个更新块.*保留 MVU 原更新/);
});

test('排版空白和 B 为空数组不触发第二套命令筛选，原生 A 是否执行仍由 MVU 决定', async () => {
  for (const 空补丁 of [false, true]) {
    const 环 = 环境(初值({ 天气: '晴天' }), false);
    await 环.就绪;
    await 发MVU提示(环, { 正文: true });
    const 正文 = '雨落在屋檐上。\n' + 补丁文本('雨天'), 原 = 环.末状态();
    环.新楼('user', '看看天气。');
    const 楼层 = 环.新楼('assistant', 正文);
    await 发MVU提示(环, { 更新: true, 额外: true });
    const 追加 = 空补丁 ? '<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>'
      : '<UpdateVariable><JSONPatch>\n[\n  {\n    "op": "replace",\n    "path": "/世界/天气",\n    "value": "雪天"\n  }\n]\n</JSONPatch></UpdateVariable>';
    环.楼[楼层].message += '\n\n' + 追加;
    const 命令 = [天气命令('雨天'), ...(空补丁 ? [] : [天气命令('雪天')])];
    const { 当前 } = await 执行MVU轮(环, 环.楼[楼层].message, 命令, { 原, 楼层 });
    assert.equal(命令.length, 空补丁 ? 1 : 2);
    assert.equal(当前.stat_data.世界.天气, 空补丁 ? '雨天' : '雪天');
    assert.match(环.警告.at(-1), /多个更新块/);
    assert.equal(环.末状态().世界.天气, 当前.stat_data.世界.天气);
  }
});

test('相同、冲突和同路径多次操作不按路径合并或只取最后一块', async () => {
  const 环 = 环境(初值({ 天气: '晴天' }), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true });
  const 正文 = '雨落在屋檐上。\n' + 补丁文本('雨天'), 原 = 环.末状态();
  环.新楼('user', '看看天气。');
  const 楼层 = 环.新楼('assistant', 正文);
  await 发MVU提示(环, { 更新: true, 额外: true });
  const 雨 = 天气命令('雨天'), 雪 = 天气命令('雪天');
  const 追加 = `<UpdateVariable><JSONPatch>${JSON.stringify([
    { op: 'replace', path: '/世界/天气', value: '雨天' },
    { op: 'replace', path: '/世界/天气', value: '雪天' },
  ])}</JSONPatch></UpdateVariable>`;
  环.楼[楼层].message += '\n\n' + 追加;
  const 命令 = [{ ...雨 }, 雨, 雪];
  const { 当前 } = await 执行MVU轮(环, 环.楼[楼层].message, 命令, { 原, 楼层 });
  assert.deepEqual(命令.map(项 => 项.full_match), [雨.full_match, 雨.full_match, 雪.full_match]);
  assert.equal(命令[1], 雨);
  assert.equal(命令[2], 雪);
  assert.equal(当前.stat_data.世界.天气, '雪天');
});

test('模拟上游失败后解析 A 及重试追加 B，诊断不冒充来源控制接口', async () => {
  const 环 = 环境(初值({ 天气: '晴天' }), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true });
  const 正文 = '雨落在屋檐上。\n' + 补丁文本('雨天'), 原 = 环.末状态();
  环.新楼('user', '看看天气。');
  const 楼层 = 环.新楼('assistant', 正文);
  await 发MVU提示(环, { 更新: true, 额外: true });
  const 失败命令 = [天气命令('雨天')];
  await 执行MVU轮(环, 正文, 失败命令, { 原, 楼层, 消息: false });
  assert.equal(失败命令.length, 1);
  assert.equal(环.末状态().世界.天气, '雨天');
  await 发MVU提示(环, { 更新: true, 额外: true });
  环.楼[楼层].message += '\n\n' + 补丁文本('雪天');
  const 重试命令 = [天气命令('雨天'), 天气命令('雪天')];
  const { 当前 } = await 执行MVU轮(环, 环.楼[楼层].message, 重试命令, { 原, 楼层 });
  assert.deepEqual(重试命令.map(项 => 项.full_match), [天气命令('雨天').full_match, 天气命令('雪天').full_match]);
  assert.equal(当前.stat_data.世界.天气, '雪天');
  assert.ok(当前.xingyun_empty_patch);
});

test('新生成、自动生成与停止不把旧标记变成丢弃原生命令的授权', async () => {
  for (const 打断 of ['manual', 'auto', 'stop']) {
    const 环 = 环境(初值({ 天气: '晴天' }), false);
    await 环.就绪;
    await 发MVU提示(环, { 正文: true });
    const 正文 = '雨落在屋檐上。\n' + 补丁文本('雨天'), 原 = 环.末状态();
    环.新楼('user', '看看天气。');
    const 楼层 = 环.新楼('assistant', 正文);
    await 发MVU提示(环, { 更新: true, 额外: true });
    if (打断 === 'stop') await 环.发事件('停止');
    else await 环.发事件('生成', 'normal', 打断 === 'auto' ? { automatic_trigger: true } : {}, false);
    await 发MVU提示(环, { 更新: true, 额外: true });
    环.楼[楼层].message += '\n\n' + 补丁文本('雪天');
    const 迟到命令 = [天气命令('雨天'), 天气命令('雪天')];
    await 执行MVU轮(环, 环.楼[楼层].message, 迟到命令, { 原, 楼层, 消息: false });
    assert.equal(迟到命令.length, 2, 打断);
    assert.equal(环.末状态().世界.天气, '雪天', 打断);
    await 发MVU提示(环, { 正文: true, 更新: true });
    const 正常命令 = [天气命令('雨天')];
    const { 当前 } = await 执行MVU轮(环, '雨停了。\n' + 补丁文本('雨天'), 正常命令);
    assert.equal(正常命令.length, 1, 打断);
    assert.equal(当前.stat_data.世界.天气, '雨天', 打断);
  }
});

test('请求诊断区分标记组合且不收集正文，预览和旁路不参与诊断', async () => {
  const 环 = 环境(初值(), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true });
  await 发MVU提示(环, { 更新: true, 额外: true, 预览: true });
  await 环.发事件('纯文本', { prompt: '[XY_MVU_STATE_CONTEXT]\n' + 请求更新标记, dryRun: false });
  await 环.发事件('提示词', { chat: [{ role: 'system', content: [{ type: 'text', text: '[XY_MVU_STATE_CONTEXT]' }] },
    { role: 'user', content: '不应记录的正文：' + 请求正文标记 + 请求更新标记 }], dryRun: false });
  const 诊断 = 环.诊断.filter(项 => 项[0] === '[星陨之后·MVU请求]').map(项 => 项[1]);
  assert.deepEqual(诊断.map(项 => 项.标记), ['仅剧情', '仅更新', '无标记']);
  assert.doesNotMatch(JSON.stringify(诊断), /不应记录的正文|陆知行|stat_data/);
  for (const [类型, 选项] of [['quiet', {}], ['impersonate', {}], ['normal', { automatic_trigger: true }], ['normal', { quiet_prompt: '旁路' }]]) {
    await 环.发事件('生成', 类型, 选项, false);
    await 发MVU提示(环, { 正文: true, 更新: true, 额外: true });
  }
  assert.equal(环.诊断.filter(项 => 项[0] === '[星陨之后·MVU请求]').length, 3);
});

test('多次 COMMAND_PARSED 始终应用原有保护，同一回复只提示一次且结束后清理诊断', async () => {
  const 环 = 环境(初值(), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true, 更新: true });
  const 原文 = 补丁文本('雨天') + 补丁文本('雪天');
  环.新楼('user', '看看天气。');
  环.新楼('assistant', 原文);
  const 当前 = { stat_data: structuredClone(环.楼[0].data.stat_data) };
  await 环.发事件('开始', 当前);
  for (let i = 0; i < 2; i++) {
    const 命令 = [{ type: 'set', args: ['/聚落/建筑系统/已初始化', 'true'] }, 天气命令('雨天')];
    await 环.发事件('补丁', 当前, 命令, 原文);
    assert.equal(命令.length, 1);
    assert.equal(命令[0].args[0], '/世界/天气');
  }
  assert.equal(环.通知.length, 1);
  await 环.发事件('结束', 当前, { stat_data: 环.楼[0].data.stat_data });
  const 数量 = 环.诊断.length;
  await 发MVU提示(环, { 正文: true, 更新: true, 额外: true });
  assert.equal(环.诊断.length, 数量);
  for (const 事件 of ['停止', '切换']) {
    await 发MVU提示(环, { 正文: true });
    await 环.发事件(事件);
    const 原数 = 环.诊断.length;
    await 发MVU提示(环, { 更新: true, 额外: true });
    assert.equal(环.诊断.length, 原数);
  }
});

test('无助手结果楼的原生更新和合法空补丁不依赖请求来源标记', async () => {
  const 环 = 环境(初值({ 天气: '晴天' }), false);
  await 环.就绪;
  const 原 = 环.末状态(), 楼层 = 环.新楼('user', '原生手动更新');
  const 命令 = [天气命令('雨天')];
  const { 当前 } = await 执行MVU轮(环, 补丁文本('雨天'), 命令, { 原, 楼层, 消息: false });
  assert.equal(命令.length, 1);
  assert.equal(当前.stat_data.世界.天气, '雨天');
  const 空 = [];
  await 执行MVU轮(环, '<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>', 空);
  assert.equal(空.length, 0);
  assert.equal(环.末状态().世界.天气, '雨天');
  assert.equal(环.通知.length, 0);
});

test('重复增减的实际状态差值仍由原生命令决定，诊断不伪装成自动防重', async () => {
  const 环 = 环境(初值({}, {}, { 物资: { 库存: {
    私水: { 名称: '瓶水', 分类: '饮水', 数量: 3, 归属: '陆知行', 位置: '随身' },
  } } }), false);
  await 环.就绪;
  await 发MVU提示(环, { 正文: true });
  await 发MVU提示(环, { 更新: true, 额外: true });
  const 操作 = { op: 'delta', path: '/物资/库存/私水/数量', value: -1 };
  const 块 = `<UpdateVariable><JSONPatch>${JSON.stringify([操作])}</JSONPatch></UpdateVariable>`;
  const 命令 = [0, 1].map(() => ({ type: 'add', args: [操作.path, '-1'], full_match: JSON.stringify(操作) }));
  const { 当前 } = await 执行MVU轮(环, '喝水。\n' + 块 + '\n' + 块, 命令);
  assert.equal(命令.length, 2);
  assert.equal(当前.stat_data.物资.库存.私水.数量, 1, '3→1 明确暴露未实现强防重，而不是用最后的 set 值掩盖');
  assert.equal(环.通知.length, 1);
});

test('停止续写只清诊断，不丢弃已结算前缀与原有续写状态基准', async () => {
  const 环 = 环境(初值({}, {}, { 物资: { 库存: {
    私水: { 名称: '瓶水', 分类: '饮水', 数量: 3, 归属: '陆知行', 位置: '随身' },
  } } }), false);
  const 原 = 环.末状态();
  const 操作 = { op: 'delta', path: '/物资/库存/私水/数量', value: -1 };
  const 块 = `<UpdateVariable><JSONPatch>${JSON.stringify([操作])}</JSONPatch></UpdateVariable>`;
  await 环.更新('喝一瓶水', { [操作.path]: 2 }, '喝了水。' + 块);
  await 环.发事件('生成', 'continue', {}, false);
  const 尾 = 环.楼.at(-1);
  尾.message += '开始下雨。' + 补丁文本('雨天');
  await 环.发事件('停止');
  const 当前 = { stat_data: structuredClone(原) };
  await 环.发事件('开始', 当前);
  assert.equal(当前.stat_data.物资.库存.私水.数量, 2);
  const 命令 = [{ type: 'add', args: [操作.path, '-1'], full_match: JSON.stringify(操作) }, 天气命令('雨天')];
  await 环.发事件('补丁', 当前, 命令, 尾.message);
  assert.equal(命令.length, 1);
  assert.equal(命令[0].args[0], '/世界/天气');
  assert.equal(当前.stat_data.物资.库存.私水.数量, 2);
  assert.equal(环.通知.length, 0);
});

test('搜刮补单只接收合法晶核阶位和来源，非法或未知字段仍保留晶核待补', async () => {
  const 环 = 环境();
  await 环.就绪;
  const { 读取补单清单 } = 环.ctx.__星陨结算__;
  const 正文 = '木箱里有一枚骨核和一块黑石。';
  const 读 = 物 => 读取补单清单(JSON.stringify({ 来源: '木箱', 清单: [物] }), 正文).清单[0];
  const 基本 = { 名称: '骨核', 证据: '一枚骨核', 分类: '晶核' };
  for (const 阶位 of [0, 12, 1.5, '3', null]) {
    const 物 = 读({ ...基本, 阶位, 晶核来源: '特殊' });
    assert.equal(物.分类, '晶核');
    assert.equal(物.阶位, undefined, `非法阶位 ${String(阶位)} 不应成为可登记资料`);
    assert.equal(物.晶核来源, '特殊');
  }
  for (const 晶核来源 of ['未知', '伪造', null]) {
    const 物 = 读({ ...基本, 阶位: 3, 晶核来源 });
    assert.equal(物.分类, '晶核');
    assert.equal(物.阶位, 3);
    assert.equal(物.晶核来源, undefined, `非法来源 ${String(晶核来源)} 不应成为可登记资料`);
  }
  for (const [阶位, 晶核来源] of [[1, '非人'], [11, '人类已处理'], [6, '人类未处理'], [3, '特殊']]) {
    const 物 = 读({ ...基本, 阶位, 晶核来源 });
    assert.equal(物.阶位, 阶位);
    assert.equal(物.晶核来源, 晶核来源);
  }
  const 黑石 = 读({ 名称: '黑石', 证据: '一块黑石', 分类: '其他', 阶位: 3, 晶核来源: '特殊' });
  assert.equal(黑石.分类, '其他');
  assert.equal('阶位' in 黑石, false);
  assert.equal('晶核来源' in 黑石, false);
});

test('搜刮补单提示与 Schema 要求晶核资料，手填领取后库存保留阶位和来源', async () => {
  const 环 = 环境(初值(), false);
  await 环.就绪;
  环.新楼('user', '搜刮木箱。');
  const 楼层 = 环.新楼('assistant', '从木箱里翻出一枚骨核。');
  await 环.发事件('消息', 楼层, 'normal');
  环.ctx.window.parent.AutoCardUpdaterAPI = { callAI: async () => null };
  let 配置;
  环.ctx.generateRaw = async 参数 => {
    配置 = 参数;
    return JSON.stringify({ 来源: '木箱', 清单: [{ 名称: '骨核', 证据: '一枚骨核', 分类: '晶核',
      数量: 1, 单位: '枚', 重量: null, 阶位: null, 晶核来源: null }] });
  };
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 查看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  await 服务.补单(查看().票据, 查看().指纹);
  const 结构 = 配置.json_schema.value.properties.清单.items;
  assert.deepEqual(Array.from(结构.required), ['名称', '证据', '分类', '数量', '单位', '重量', '阶位', '晶核来源']);
  assert.deepEqual(Array.from(结构.properties.阶位.type), ['integer', 'null']);
  assert.equal(结构.properties.阶位.minimum, 1);
  assert.equal(结构.properties.阶位.maximum, 11);
  assert.deepEqual(Array.from(结构.properties.晶核来源.enum), ['非人', '人类已处理', '人类未处理', '特殊', null]);
  assert.match(配置.ordered_prompts[0].content, /明确是晶核时仍选晶核/);
  assert.match(配置.ordered_prompts[0].content, /阶位和来源.*否则填 null.*不要猜、不要写未知/);
  let [来源] = 查看().点;
  let 骨核 = 来源.物品[0];
  assert.equal(骨核.名称, '骨核');
  assert.equal(骨核.分类, '其他');
  assert.equal(骨核.分类状态, '待选');
  assert.equal(骨核.申报分类, '晶核');
  assert.equal(骨核.阶位, undefined);
  assert.equal(骨核.晶核来源, undefined);
  await 服务.登记晶核(查看().票据, 查看().指纹, { 来源: 来源.编号, 物品: 骨核.编号 }, { 阶位: 3, 晶核来源: '特殊' });
  assert.equal(查看().点[0].物品[0].分类状态, '已确认');
  await 服务.执行(查看().票据, 查看().指纹, { 来源: 来源.编号, 物品: 骨核.编号 });
  const 入包 = Object.values(环.末状态().物资.库存).find(物 => 物.名称 === '骨核');
  assert.ok(入包);
  assert.equal(入包.分类, '晶核');
  assert.equal(入包.阶位, 3);
  assert.equal(入包.晶核来源, '特殊');
});

test('搜刮待补与非法晶核保留申报，手填登记校验指纹并可登记其他待选或已确认物品', async () => {
  const 环 = 环境(初值(), false);
  await 环.就绪;
  await 环.更新('搜刮木箱。', { '/记录/搜刮反馈': { 来源: '木箱', 清单: [
    { 名称: '骨核', 分类: '晶核', 数量: 1, 单位: '枚', 重量: 0.5 },
    { 名称: '木片', 分类: '其他', 数量: 1, 单位: '片', 重量: 0.5 },
    { 名称: '铁钉', 分类: '其他', 数量: 1, 单位: '枚', 重量: 0.5 },
    { 名称: '黑石', 分类: '其他', 数量: 1, 单位: '块', 重量: 0.5 },
    { 名称: '碎晶', 分类: '晶核', 数量: 1, 单位: '枚', 重量: 0.5, 阶位: 12, 晶核来源: '未知' },
  ] } });
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 查看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  const 找 = (视图, 名称) => 视图.点.flatMap(源 => 源.物品).find(物 => 物.名称 === 名称);
  let 视图 = 查看();
  assert.equal(视图.点.length, 1);
  const [来源] = 视图.点;
  const 骨核 = 找(视图, '骨核'), 碎晶 = 找(视图, '碎晶'), 黑石 = 找(视图, '黑石');
  for (const 物 of [骨核, 碎晶]) {
    assert.equal(物.分类, '其他');
    assert.equal(物.分类状态, '待选');
    assert.equal(物.申报分类, '晶核');
    assert.equal(物.阶位, undefined);
    assert.equal(物.晶核来源, undefined);
  }
  assert.equal(黑石.分类状态, '待选');
  assert.equal(黑石.申报分类, undefined);
  assert.match(视图.结果.提示.join(''), /资料不全.*补填阶位和来源/);
  const 未改 = JSON.stringify(视图.点);
  const 甲 = { 来源: 来源.编号, 物品: 骨核.编号 };
  await assert.rejects(服务.执行(视图.票据, 视图.指纹, 甲), /请先选择物品分类/);
  for (const [资料, 提示] of [
    [{ 阶位: 0, 晶核来源: '特殊' }, /须登记阶位（1–11）/],
    [{ 阶位: 12, 晶核来源: '特殊' }, /须登记阶位（1–11）/],
    [{ 阶位: 3.5, 晶核来源: '特殊' }, /须登记阶位（1–11）/],
    [{ 阶位: '3', 晶核来源: '特殊' }, /请填写晶核阶位和来源/],
    [{ 阶位: 3 }, /请填写晶核阶位和来源/],
    [{ 阶位: 3, 晶核来源: '未知' }, /须登记来源/],
    [{ 阶位: 3, 晶核来源: '伪造' }, /须登记来源/],
  ]) await assert.rejects(服务.登记晶核(视图.票据, 视图.指纹, 甲, 资料), 提示);
  await assert.rejects(服务.登记晶核(视图.票据, `${视图.指纹}-过期`, 甲, { 阶位: 3, 晶核来源: '特殊' }),
    /搜刮来源或剩余物品已变化/);
  assert.equal(JSON.stringify(查看().点), 未改);
  await 服务.登记晶核(视图.票据, 视图.指纹, 甲, { 阶位: 3, 晶核来源: '特殊' });
  assert.equal(找(查看(), '骨核').分类, '晶核');
  assert.equal(找(查看(), '骨核').分类状态, '已确认');
  assert.equal(找(查看(), '骨核').申报分类, undefined);
  await assert.rejects(服务.登记晶核(视图.票据, 视图.指纹, 甲, { 阶位: 4, 晶核来源: '非人' }), /已变化/);
  视图 = 查看();
  await 服务.修改分类(视图.票据, 视图.指纹, { 来源: 来源.编号, 物品: 找(视图, '铁钉').编号 }, '其他');
  assert.equal(找(查看(), '铁钉').分类状态, '已确认');
  视图 = 查看();
  await 服务.登记晶核(视图.票据, 视图.指纹, { 来源: 来源.编号, 物品: 找(视图, '铁钉').编号 },
    { 阶位: 5, 晶核来源: '人类已处理' });
  视图 = 查看();
  await 服务.登记晶核(视图.票据, 视图.指纹, { 来源: 来源.编号, 物品: 找(视图, '木片').编号 },
    { 阶位: 2, 晶核来源: '非人' });
  assert.equal(找(查看(), '黑石').分类状态, '待选');
  for (const [名称, 阶位, 晶核来源] of [['骨核', 3, '特殊'], ['铁钉', 5, '人类已处理'], ['木片', 2, '非人']]) {
    const 现在 = 查看(), 物 = 找(现在, 名称);
    assert.equal(物.分类, '晶核');
    assert.equal(物.分类状态, '已确认');
    assert.equal(物.阶位, 阶位);
    assert.equal(物.晶核来源, 晶核来源);
    assert.equal(物.申报分类, undefined);
  }
  for (const [名称, 阶位, 晶核来源] of [['骨核', 3, '特殊'], ['铁钉', 5, '人类已处理'], ['木片', 2, '非人']]) {
    const 现在 = 查看(), 物 = 找(现在, 名称);
    const 回执 = await 服务.执行(现在.票据, 现在.指纹, { 来源: 来源.编号, 物品: 物.编号 });
    assert.equal(回执.获得[0].名称, 名称);
    assert.equal(回执.获得[0].数量, 1);
  }
  const 库存 = Object.values(环.末状态().物资.库存).filter(物 => 物.分类 === '晶核');
  for (const [名称, 阶位, 晶核来源] of [['骨核', 3, '特殊'], ['铁钉', 5, '人类已处理'], ['木片', 2, '非人']]) {
    const 物 = 库存.find(项 => 项.名称 === 名称);
    assert.ok(物, 名称);
    assert.equal(物.阶位, 阶位);
    assert.equal(物.晶核来源, 晶核来源);
  }
});

test('重录搜刮清单沿用待补晶核的申报与已确认晶核的阶位来源', async () => {
  const 环 = 环境(初值(), false);
  await 环.就绪;
  await 环.更新('搜刮木箱。', { '/记录/搜刮反馈': { 来源: '木箱', 清单: [
    { 名称: '骨核', 分类: '晶核', 数量: 1, 单位: '枚', 重量: 0.5 },
  ] } });
  const { 录入搜刮清单 } = 环.ctx.__星陨结算__;
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 查看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  let 当前 = 环.末状态();
  let 点 = Object.values(当前.记录.搜刮点).find(项 => 项.物品.some(物 => 物.名称 === '骨核'));
  let 原物 = 点.物品.find(物 => 物.名称 === '骨核');
  const 定位 = JSON.parse(原物.分类标识)[1];
  let 重录 = 录入搜刮清单([{ 名称: '骨核', 分类: '其他', 数量: 1, 单位: '枚', 重量: 0.5 }], 点, 当前, '剧情', 定位);
  assert.equal(重录.物品.length, 1);
  assert.equal(重录.物品[0].分类, '其他');
  assert.equal(重录.物品[0].分类状态, '待选');
  assert.equal(重录.物品[0].申报分类, '晶核');
  const 前 = 查看();
  await 服务.登记晶核(前.票据, 前.指纹, { 来源: 前.点[0].编号, 物品: 原物.编号 }, { 阶位: 3, 晶核来源: '特殊' });
  当前 = 环.末状态();
  点 = Object.values(当前.记录.搜刮点).find(项 => 项.物品.some(物 => 物.名称 === '骨核'));
  原物 = 点.物品.find(物 => 物.名称 === '骨核');
  重录 = 录入搜刮清单([{ 名称: '骨核', 分类: '其他', 数量: 1, 单位: '枚', 重量: 0.5 }], 点, 当前, '剧情', 定位);
  assert.equal(重录.物品.length, 1);
  assert.equal(重录.物品[0].分类, '晶核');
  assert.equal(重录.物品[0].分类状态, '已确认');
  assert.equal(重录.物品[0].阶位, 3);
  assert.equal(重录.物品[0].晶核来源, '特殊');
  assert.equal(重录.物品[0].申报分类, undefined);
  assert.equal(重录.提示.some(提示 => /资料不全/.test(提示)), false);
});

test('搜刮分类只提交资料齐备的申报晶核，并保留待补晶核的申报', async () => {
  const 环 = 环境(初值(), false);
  await 环.就绪;
  await 环.更新('搜刮木箱。', { '/记录/搜刮反馈': { 来源: '木箱', 清单: [
    { 名称: '明晶', 分类: '晶核', 数量: 1, 单位: '枚', 重量: 0.5, 阶位: 4, 晶核来源: '非人' },
    { 名称: '骨核', 分类: '晶核', 数量: 1, 单位: '枚', 重量: 0.5 },
    { 名称: '黑石', 分类: '其他', 数量: 1, 单位: '块', 重量: 0.5 },
  ] } });
  const 服务 = 环.服务.get('星陨之后_搜刮');
  const 查看 = () => 服务.查看(环.末状态(), 环.楼.length - 1);
  const 找 = 名称 => 查看().点.flatMap(源 => 源.物品).find(物 => 物.名称 === 名称);
  assert.equal(找('骨核').分类状态, '待选');
  assert.equal(找('明晶').分类状态, '待选');
  let 收到;
  环.ctx.generateRaw = async 配置 => {
    收到 = JSON.parse(配置.ordered_prompts[1].content).items;
    return 分类函数结果(收到.map(物 => ({ id: 物.id, category: 物.name === '黑石' ? '材料' : '晶核' })));
  };
  await 服务.分类(查看().票据);
  assert.deepEqual(收到.map(物 => 物.name).sort(), ['明晶', '黑石'].sort());
  assert.equal(找('明晶').分类, '晶核');
  assert.equal(找('明晶').分类状态, '已确认');
  assert.equal(找('明晶').阶位, 4);
  assert.equal(找('明晶').晶核来源, '非人');
  assert.equal(找('黑石').分类, '材料');
  assert.equal(找('黑石').分类状态, '已确认');
  assert.equal(找('骨核').分类, '其他');
  assert.equal(找('骨核').分类状态, '待选');
  assert.equal(找('骨核').申报分类, '晶核');
  assert.equal(找('骨核').阶位, undefined);
});

test('搜刮面板保留待补晶核，补填表单可校验、取消、防重复提交并领取已登记晶核', async () => {
  const 环 = 环境(初值(), false);
  await 环.就绪;
  await 环.更新('搜刮木箱。', { '/记录/搜刮反馈': { 来源: '木箱', 清单: [
    { 名称: '骨核', 分类: '晶核', 数量: 2, 单位: '枚', 重量: 0.5, 阶位: 0, 晶核来源: '未知' },
    { 名称: '黑石', 分类: '其他', 数量: 1, 单位: '块', 重量: 0.5 },
  ] } });
  const { 面板, 刷新, 服务, 查看, 字段 } = 搜刮测试面板(环);
  let 视图 = 查看();
  let [来源] = 视图.点;
  let 骨核 = 视图.点[0].物品.find(物 => 物.名称 === '骨核');
  let 黑石 = 视图.点[0].物品.find(物 => 物.名称 === '黑石');
  assert.equal(骨核.分类状态, '待选');
  assert.equal(骨核.申报分类, '晶核');
  assert.match(面板.innerHTML, /晶核资料待补全：缺少阶位和来源。/);
  assert.equal((面板.innerHTML.match(/<option value="晶核"/g) ?? []).length, 2);
  const 禁用收取 = 面板.innerHTML.match(/<button[^>]*aria-label="收取一件骨核"[^>]*>/)[0];
  assert.ok(禁用收取.includes('disabled'));
  const 未改 = JSON.stringify(视图.点);
  const 黑石选择 = { dataset: { lootOrigin: 来源.编号, lootEntry: 黑石.编号 }, value: '晶核', disabled: false };
  await 面板.change({ target: { closest: sel => sel.includes('data-loot-category') ? 黑石选择 : null } });
  assert.equal(JSON.stringify(查看().点), 未改);
  assert.match(面板.innerHTML, /data-loot-crystal-item="[^"]+"[^>]*aria-label="填写黑石的晶核资料"/);
  assert.match(面板.innerHTML, /data-loot-crystal-edit/);
  assert.equal((面板.innerHTML.match(/<form class="loot-crystal"/g) ?? []).length, 1);
  环.楼.at(-1).swipe_id = 1;
  assert.equal(查看().票据.页, 1);
  刷新();
  assert.doesNotMatch(面板.innerHTML, /class="loot-crystal"/);
  assert.equal(JSON.stringify(查看().点), 未改);
  环.楼.at(-1).swipe_id = 0;
  刷新();
  assert.doesNotMatch(面板.innerHTML, /class="loot-crystal"/);
  const 补填按钮 = 物 => ({ dataset: { lootOrigin: 来源.编号, lootEntry: 物.编号 }, disabled: false,
    hasAttribute: () => false });
  await 面板.click({ target: { closest: sel =>
    sel.includes('data-loot-crystal-edit') || sel.includes('data-loot-crystal-cancel') ? 补填按钮(骨核) : null } });
  assert.match(面板.innerHTML, /aria-label="填写骨核的晶核资料"/);
  assert.match(面板.innerHTML, /aria-label="骨核的晶核阶位" value=""/);
  assert.match(面板.innerHTML, /<option value="" disabled selected>选择来源<\/option>/);
  const 取消 = { ...补填按钮(骨核), hasAttribute: 名 => 名 === 'data-loot-crystal-cancel' };
  await 面板.click({ target: { closest: sel =>
    sel.includes('data-loot-crystal-edit') || sel.includes('data-loot-crystal-cancel') ? 取消 : null } });
  assert.doesNotMatch(面板.innerHTML, /class="loot-crystal"/);
  assert.equal(JSON.stringify(查看().点), 未改);
  await 面板.click({ target: { closest: sel =>
    sel.includes('data-loot-crystal-edit') || sel.includes('data-loot-crystal-cancel') ? 补填按钮(骨核) : null } });
  const 表单 = { dataset: { lootCrystal: 来源.编号, lootCrystalItem: 骨核.编号 } };
  const 提交 = () => 面板.submit({ preventDefault() {}, target: { closest: sel =>
    sel.includes('data-loot-crystal') ? 表单 : null } });
  字段.阶位 = '0';
  字段.晶核来源 = '特殊';
  await 提交();
  assert.equal(查看().点.flatMap(源 => 源.物品).find(物 => 物.名称 === '骨核').分类状态, '待选');
  assert.equal(JSON.stringify(查看().点), 未改);
  assert.match(面板.innerHTML, /须登记阶位（1–11）/);
  assert.match(面板.innerHTML, /aria-label="骨核的晶核阶位" value="0"/);
  assert.match(面板.innerHTML, /<option value="特殊" selected>特殊<\/option>/);
  字段.阶位 = '3';
  const 原登记 = 服务.登记晶核;
  let 调用 = 0;
  服务.登记晶核 = function (...参数) { 调用++; return 原登记.apply(this, 参数); };
  try { await Promise.all([提交(), 提交()]); } finally { 服务.登记晶核 = 原登记; }
  assert.equal(调用, 1);
  assert.equal(JSON.stringify(查看().点) === 未改, false);
  骨核 = 查看().点[0].物品.find(物 => 物.名称 === '骨核');
  assert.equal(骨核.分类, '晶核');
  assert.equal(骨核.分类状态, '已确认');
  assert.equal(骨核.阶位, 3);
  assert.equal(骨核.晶核来源, '特殊');
  assert.doesNotMatch(面板.innerHTML, /class="loot-crystal"/);
  assert.match(面板.innerHTML, /已登记晶核资料，可领取。/);
  assert.match(面板.innerHTML, /<small>晶核<\/small>/);
  const 可收取 = 面板.innerHTML.match(/<button[^>]*aria-label="收取一件骨核"[^>]*>/)[0];
  assert.ok(!可收取.includes('disabled'));
  const 收取按钮 = { dataset: { lootSource: 来源.编号, lootItem: 骨核.编号 }, disabled: false };
  await 面板.click({ target: { closest: sel => sel.includes('data-loot-source') ? 收取按钮 : null } });
  const 入包 = Object.entries(环.末状态().物资.库存).find(([, 物]) => 物.名称 === '骨核');
  assert.ok(入包);
  assert.equal(入包[1].分类, '晶核');
  assert.equal(入包[1].阶位, 3);
  assert.equal(入包[1].晶核来源, '特殊');
  assert.equal(入包[1].数量, 1);
  assert.match(面板.innerHTML, /已收取 骨核 ×1枚/);
});

test('未提交时间推进时普通回复默认增加半小时并保留普通补丁', async () => {
  const 环 = 环境(初值());
  await 环.就绪;
  const 后 = await 环.更新('我看看四周。', { '/世界/天气': '阴天' });
  assert.equal(后.世界.天数, 2);
  assert.equal(后.世界.时间, '12:30');
  assert.equal(后.世界.天气, '阴天');
  assert.equal(后.记录.时间推进, undefined);
  assert.match(后.记录.结算.报告, /【默认时间推进】本轮未提交有效时间推进，系统默认补时 30 分钟；实际经过 30 分钟。当前第 2 天 12:30/);
});

test('显式时间推进保持原分钟，零分钟同样不追加默认补时', async () => {
  for (const [分钟, 时间] of [[0, '12:00'], [15, '12:15'], [120, '14:00']]) {
    const 环 = 环境(初值());
    await 环.就绪;
    const 后 = await 环.更新('按要求经过一段时间。', { '/记录/时间推进': { 分钟 } });
    assert.equal(后.世界.时间, 时间);
    assert.doesNotMatch(后.记录.结算.报告, /【默认时间推进】/);
  }
});

test('无效时间推进回退半小时，普通补丁仍生效', async () => {
  const 环 = 环境(初值());
  await 环.就绪;
  const 后 = await 环.更新('我抬头看天。', { '/世界/天气': '阴天', '/记录/时间推进': { 分钟: 999999999 } });
  assert.equal(后.世界.时间, '12:30');
  assert.equal(后.世界.天气, '阴天');
  assert.match(后.记录.结算.报告, /受事件截停|实际经过 30 分钟/);
});

test('通讯查询未提交时间也默认补时，显式零分钟或正分钟保留时钟', async () => {
  const 默认 = await 环境(初值()).更新('现在能联系谁？', { '/世界/天气': '阴天' });
  assert.equal(默认.世界.时间, '12:30');
  assert.notEqual(默认.世界.天气, '阴天');
  assert.match(默认.记录.结算.报告, /【默认时间推进】/);
  const 零 = await 环境(初值()).更新('现在能联系谁？', { '/记录/时间推进': { 分钟: 0 } });
  assert.equal(零.世界.时间, '12:00');
  assert.doesNotMatch(零.记录.结算.报告, /【默认时间推进】/);
  const 长时 = await 环境(初值()).更新('现在能联系谁？', { '/记录/时间推进': { 分钟: 1440 } });
  assert.equal(长时.世界.天数, 2);
  assert.equal(长时.世界.时间, '12:00');
});

test('默认补时跨午夜进入次日并只记录一次日结', async () => {
  const 默认 = await 环境(初值({ 时间: '23:45' })).更新('继续守夜。', {});
  assert.equal(默认.世界.天数, 3);
  assert.equal(默认.世界.时间, '00:15');
  assert.equal(默认.记录.结算.上次结算天数, 3);
  assert.equal(默认.记录.结算.报告天数, 3);
  assert.equal((默认.记录.结算.报告.match(/【默认时间推进】/g) ?? []).length, 1);
});

test('同一回复消息事件重放不重复追加默认半小时', async () => {
  const 环 = 环境();
  await 环.就绪;
  await 环.更新('我看看四周。', {});
  const 楼层 = 环.楼.length - 1;
  await 环.发事件('消息', 楼层, 'normal');
  assert.equal(环.末状态().世界.时间, '12:30');
  assert.equal((环.末状态().记录.结算.报告.match(/【默认时间推进】/g) ?? []).length, 1);
});

test('同楼续写和重新生成不累计默认补时', async () => {
  const 环 = 环境();
  await 环.就绪;
  const 首 = await 环.更新('我看看四周。', {});
  const 楼层 = 环.楼.length - 1;
  await 环.发事件('生成', 'continue', {}, false);
  环.楼[楼层].message += '窗外开始下雨。';
  const 续写前 = { stat_data: structuredClone(首) };
  await 环.发事件('开始', 续写前);
  await 环.发事件('结束', 续写前, { stat_data: structuredClone(首) });
  assert.equal(环.末状态().世界.时间, '12:30');

  环.楼[楼层].swipe_id = 1;
  环.楼[楼层].data = {};
  环.楼[楼层].message = '另一版回应，窗外晴朗。';
  await 环.发事件('生成', 'regenerate', {}, false);
  await 环.发事件('消息', 楼层, 'regenerate');
  assert.equal(环.末状态().世界.时间, '12:30');
});

test('可信玩家操作结果楼不追加默认补时', async () => {
  const 初 = 初值({ 天数: 90 }, {}, {
    物资: { 库存: { 净水: { 名称: '净水', 分类: '饮水', 数量: 2, 归属: '陆知行', 位置: '随身' } } },
  });
  const 环 = 环境(初);
  await 环.就绪;
  await 环.更新('问路商怎么换', {
    '/记录/时间推进': { 分钟: 0 },
    '/记录/物资操作': { 类型: '交易', 来源: '路商', 给出: [{ 键: '净水', 数量: 2 }],
      获得: [{ 键: '小药瓶', 名称: '小药瓶', 分类: '药品', 数量: 1 }] },
  });
  环.新楼('user', '确认交易');
  await 环.发事件('生成', 'normal', {}, false);
  const 操作前 = 环.末状态();
  assert.equal(操作前.物资.库存.净水, undefined);
  assert.equal(操作前.物资.库存.小药瓶.数量, 1);
  const 楼层 = 环.新楼('assistant', '交易完成。');
  const 当前 = { stat_data: structuredClone(操作前) };
  await 环.发事件('开始', 当前);
  await 环.发事件('补丁', 当前, [], '交易完成。');
  await 环.发事件('结束', 当前, { stat_data: structuredClone(操作前) });
  环.ctx.__星陨结算__.写快照变量(当前, { message_id: 楼层 });
  const 结果 = 环.末状态();
  assert.equal(结果.世界.时间, 操作前.世界.时间);
  assert.doesNotMatch(结果.记录.结算.报告, /【默认时间推进】/);
});

test('战斗与修炼专用结果楼不追加默认补时', async () => {
  for (const 键 of ['xingyun_combat', 'xingyun_cultivation']) {
    const 环 = 环境();
    await 环.就绪;
    const 前 = 环.末状态();
    环.新楼('user', '继续当前行动');
    const 楼层 = 环.新楼('assistant', '专用操作结果。');
    环.楼[楼层].extra = { [键]: { 编号: '操作-1', 回合: 1 } };
    const 当前 = { stat_data: structuredClone(前) };
    await 环.发事件('开始', 当前);
    await 环.发事件('结束', 当前, { stat_data: structuredClone(前) });
    环.ctx.__星陨结算__.写快照变量(当前, { message_id: 楼层 });
    assert.equal(环.末状态().世界.时间, '12:00');
    assert.doesNotMatch(环.末状态().记录.结算.报告, /【默认时间推进】/);
  }
});

test('尚未完成开局时未提交时间也不默认推进', async () => {
  const 初 = 初值();
  初.开局.已完成 = false;
  const 后 = await 环境(初).更新('继续补开局。', {});
  assert.equal(后.世界.时间, '12:00');
  assert.doesNotMatch(后.记录.结算.报告, /【默认时间推进】/);
});


test('AI基地首轮反馈经真实结算入口入账，封堵公共库存旁路并保留个人包', async () => {
  const 初 = 初值({}, { 名称: '工业园', 总人口: 120, 建筑开局草案: { 说明: '缺粮', 已确认: false } },
    { 开局: { 已完成: true, AI基地生成: '待生成' } });
  const 环 = 环境(初);
  const 后 = await 环.更新('开始第一幕', {
    '/记录/基地开局反馈': { 建筑: [{ 蓝图ID: 'gather', 等级: 1, 数量: 1 }], 公共物资: [{ 资源ID: '食物', 数量: 20 }] },
    '/物资/库存/仓库_食物': { 名称: '食物', 分类: '食物', 数量: 999, 归属: '聚落', 位置: '仓库' },
    '/开局/AI基地生成': '非法状态',
  });
  assert.equal(后.开局.AI基地生成, '成功');
  assert.equal(后.物资.库存.仓库_食物, undefined);
  assert.equal(Object.values(后.物资.库存).filter(x => x.归属 === '聚落').reduce((n, x) => n + x.数量, 0), 20);
  assert.equal(后.记录.基地开局反馈, undefined);
  assert.match(后.记录.结算.报告, /基地开局生成完成/);
  assert.ok(Object.values(后.聚落.建筑系统.实例).every(x => x.投入人手 === 0));
  const 再后 = await 环.更新('继续', { '/记录/基地开局反馈': { 建筑: [], 公共物资: [{ 资源ID: '食物', 数量: 100 }] } });
  assert.equal(Object.values(再后.物资.库存).filter(x => x.归属 === '聚落').reduce((n, x) => n + x.数量, 0), 20);
});

test('AI基地漏交一次失败，后续不再受理且工程册仍可手动初始化', async () => {
  const 环 = 环境(初值({}, { 名称: '工业园', 总人口: 120, 建筑开局草案: { 已确认: false } },
    { 开局: { 已完成: true, AI基地生成: '待生成' } }));
  const 后 = await 环.更新('开始', {});
  assert.equal(后.开局.AI基地生成, '失败');
  assert.equal(后.聚落.建筑系统, undefined);
  assert.match(后.记录.结算.报告, /未登记/);
  const 服务 = 环.服务.get('星陨之后_建筑');
  assert.equal(服务.查看(后, 环.楼.length - 1).开局.可初始化, true);
});

test('MVU 批量识别只写本页遭遇，同名合并，手动同名独立，过期响应失效', async () => {
  const 环 = 环境(初值({ 天数: 90 }));
  await 环.就绪;
  const 服务 = 环.服务.get('星陨之后_战斗');
  const 票据 = () => 服务.查看(环.末状态(), 0).票据;
  const 证据 = '黑犬和三只丧尸扑来';
  环.楼[0].message = 证据 + '<UpdateVariable>不可见</UpdateVariable>';
  const 项 = { 操作: '登记', 名称: '黑犬', 类型: '异兽', 阶位: 1, 品级: 'F', 证据 };
  const 回复 = JSON.stringify([{ op: 'add', path: '/记录/遭遇反馈', value: [项, 项, { ...项, 名称: '丧尸', 类型: '丧尸' }, { ...项, 名称: '虚构' }] }]);
  环.ctx.Mvu.invokeExtraModelWithStrategy = async ({ user_input, validate_result }) => {
    assert.equal(JSON.parse(user_input).正文, 证据);
    return validate_result('<UpdateVariable><JSONPatch>' + 回复 + '</JSONPatch></UpdateVariable>');
  };
  const 结果 = await 服务.生成对手(票据());
  assert.equal(结果.新增.length, 2);
  assert.equal(结果.失败.length, 1);
  assert.equal((await 服务.生成对手(票据())).复用.length, 2);
  await 服务.补录(票据(), 项);
  assert.equal(Object.keys(环.末状态().记录.遭遇).length, 3);
  环.ctx.Mvu.invokeExtraModelWithStrategy = async () => { 环.楼[0].swipe_id++; return '[]'; };
  await assert.rejects(服务.生成对手(票据()), /变化/);
});

test('击杀战果落玩家楼，正文追加仅一次，原装备耐久随搜刮保留', async () => {
  const 初 = 初值({ 天数: 90 });
  初.人物.劫匪 = { ...structuredClone(初.人物.陆知行), 状态: '外出', 位置: '甲地', 装备: { 武器: '刀' } };
  初.物资.库存.刀 = { 名称: '短刀', 分类: '武器', 归属: '劫匪', 位置: '已装备', 数量: 1, 单位: '把', 重量: 1, 耐久: 37 };
  初.物资.库存.罐头 = { 名称: '罐头', 分类: '食物', 归属: '劫匪', 位置: '随身', 数量: 2, 单位: '罐', 重量: 0.2 };
  const 环 = 环境(初);
  const 证据 = '劫匪和黑犬扑来';
  const 项 = { 操作: '登记', 名称: '劫匪', 类型: '人类', 证据 };
  await 环.更新('看看', { '/记录/遭遇反馈': [项, { ...项, 名称: '黑犬', 类型: '异兽', 阶位: 1, 品级: 'D' }] }, 证据);
  const s = 环.楼.at(-1).data.stat_data;
  assert.equal(Object.keys(s.记录.遭遇).length, 2);
  const [编号, 敌] = Object.entries(s.记录.遭遇)[0];
  assert.equal(敌.对手.人物键, '劫匪');
  敌.状态 = '倒地';
  敌.对手.能力池.生命 = s.人物.劫匪.能力池.生命 = 0;
  s.战斗 = { 编号: '胜利1', 回合: 1, 主角: '陆知行', 结果: '胜利', 遭遇编号: 编号, 对手: 敌.对手, 战报: [] };
  const 服务 = 环.服务.get('星陨之后_战斗'), 票据 = 服务.查看(s, 2).票据;
  let 次数 = 0;
  环.ctx.triggerSlash = async () => { 次数++; };
  await assert.rejects(服务.发送战果(票据, ''), /处置/);
  await 服务.发送战果(票据, '击杀');
  assert.equal(次数, 1);
  assert.equal(环.楼.at(-1).role, 'user');
  await assert.rejects(服务.发送战果(票据, '击杀'), /变化/);
  const 数据 = 环.末状态();
  assert.equal(数据.人物.劫匪.状态, '阵亡');
  assert.equal(数据.物资.库存.刀, undefined);
  await 环.更新(环.楼.at(-1).message, { '/记录/搜刮反馈': { 操作: '查看', 清单: [
    { 名称: '短刀', 分类: '武器' }, { 名称: '绷带', 分类: '药品' }, { 名称: '假货' }] } }, '从劫匪身上搜出短刀和绷带。');
  const 搜刮 = 环.服务.get('星陨之后_搜刮');
  const 视图 = 搜刮.查看(环.末状态(), 4);
  assert.equal(视图.点[0].物品.length, 3);
  assert.equal(数据.物资.库存.罐头, undefined);
  assert.equal(视图.本战, '掉落-' + 编号);
  await 搜刮.执行(视图.票据, 视图.指纹);
  assert.equal(环.末状态().物资.库存.刀.耐久, 37);
  assert.equal(环.末状态().物资.库存.罐头.数量, 2);
});

test('原楼结算后仅发送一次战果，击杀与保留分流，不重复结算或补时', async () => {
  for (const 处置 of ['击杀', '保留', '']) {
    const 初 = 初值({ 天数: 90 });
    初.人物.陆知行.实力.阶位 = 4;
    const 环 = 环境(初);
    await 环.就绪;
    const 服务 = 环.服务.get('星陨之后_战斗');
    const 票据 = () => 服务.查看(环.末状态(), 环.楼.length - 1).票据;
    环.ctx.Math = Object.assign(Object.create(Math), { random: () => 0.99 });
    const 键 = await 服务.补录(票据(), { 名称: '变异狼', 类型: '异兽', 阶位: 1, 品级: 'D', 当前生命: 1 });
    await 服务.开始(票据(), 键);
    if (!处置) await 服务.终止(票据());
    else {
      await 服务.行动(票据(), '攻击');
      assert.equal(环.末状态().战斗.结果, '胜利');
    }
    const 时间 = 环.末状态().世界.时间;
    assert.equal(环.楼.length, 1);
    assert.equal(环.楼[0].message, '开场');
    await 服务.发送战果(票据(), 处置);
    assert.equal(环.楼.length, 2);
    assert.doesNotMatch(环.楼.at(-1).message, /发动攻击|第\d+回合|战斗行动/);
    const 玩家 = 环.楼.at(-1);
    const 后 = await 环.更新(玩家.message, { '/记录/搜刮反馈': { 操作: '查看', 清单: [{ 名称: '一阶晶核' }, { 名称: '狼皮' }] } }, '发现一阶晶核和狼皮。');
    assert.equal(后.世界.时间, 时间);
    assert.equal(后.战斗.战果已发送, true);
    assert.equal(后.记录.遭遇[键.slice(3)].状态, 处置 === '击杀' ? '击杀' : 处置 === '保留' ? '倒地' : '遭遇');
    const 来源 = Object.values(后.记录.搜刮点 ?? {});
    if (处置 === '击杀') assert.deepEqual(Array.from(来源[0].物品, 项 => 项.名称), ['1阶晶核', '1阶异兽材料', '狼皮']);
    else assert.equal(来源.length, 0);
    await assert.rejects(服务.发送战果(票据(), 处置), /没有待发送/);
  }
});

test('撤退和败北可发送战果，AI 不得自行制造掉落或重复扣血', async () => {
  for (const 结果 of ['撤退', '败北']) {
    const 初 = 初值({ 天数: 90 });
    const 环 = 环境(初);
    await 环.就绪;
    const 服务 = 环.服务.get('星陨之后_战斗');
    const 票据 = () => 服务.查看(环.末状态(), 环.楼.length - 1).票据;
    const 键 = await 服务.补录(票据(), { 名称: '劫匪', 类型: '人类', 阶位: 2, 品级: 'D' });
    await 服务.开始(票据(), 键);
    const 状态 = 环.楼.at(-1).data.stat_data;
    状态.战斗.结果 = 结果;
    const 生命 = 状态.人物.陆知行.能力池.生命 = 结果 === '败北' ? 0 : 35;
    await assert.rejects(服务.发送战果(票据(), '击杀'), /不能处置/);
    await 服务.发送战果(票据(), '');
    const 后 = await 环.更新(环.楼.at(-1).message, { '/人物/陆知行/能力池/生命': 1,
      '/记录/搜刮反馈': { 操作: '查看', 清单: [{ 名称: '猎刀', 数量: 1 }] } }, '发现猎刀。');
    assert.equal(后.记录.搜刮点, undefined);
    assert.equal(后.人物.陆知行.能力池.生命, 生命);
    assert.equal(后.战斗.结果, 结果);
  }
});
