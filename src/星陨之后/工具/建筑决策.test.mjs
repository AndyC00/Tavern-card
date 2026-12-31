import assert from 'node:assert/strict';
import test from 'node:test';
import { 初始化建筑系统, 提交建筑操作, 预览建筑决策, 结算建筑日, 登记建筑居民日账, 建筑事实摘要, 读取建筑仓储, 预测建筑工期 } from '../共用/建筑引擎.ts';
import { 建筑等级配置 } from '../共用/建筑目录.ts';
import { Schema } from '../schema.ts';

function 开始(人口 = 120) {
  return 初始化建筑系统({ 全局: { 当前路线: '季伯常' }, 世界: { 天数: 0 },
    聚落: { 名称: '测试据点', 控制者: '浦江议事会', 总人口: 人口, 民心: 60, 分工: {} },
    物资: { 库存: { 材: { 名称: '建材', 单位: '份', 数量: 120, 归属: '聚落', 位置: '仓库' } } } });
}
function 实例(s, ID, 蓝图ID, 等级, 人数 = 0) {
  s.聚落.建筑系统.实例[ID] = { ID, 蓝图ID, 等级, 名称: 蓝图ID, 投入人手: 人数, 职业派工: 人数 ? { 空闲: 人数 } : {}, 状态: '完好', 耐久: 100 };
}

test('转派与施工在同一快照提交，报价准确显示失去的生产且不修改原档', () => {
  const s = 开始(4); 实例(s, '取水', 'rain', 1, 2);
  const 操作 = { 类型: '建造', 蓝图ID: 'housing', 人数: 4, 职业派工: { 空闲: 4 }, 转派: { 蓝图ID: 'rain', 人数: 2, 职业派工: { 空闲: 2 } } };
  const 前 = structuredClone(s), 预 = 预览建筑决策(s, 操作, 0);
  assert.deepEqual(s, 前);
  assert.deepEqual(预.生产损失, [{ 资源ID: '水', 单位: '份', 数量: 20 }]);
  assert.deepEqual(预.库存变化.map(x => [x.扣前, x.扣后]), [[120, 96]]);
  assert.equal(预.预计完工日, 3);
  const 提交 = 提交建筑操作(s, 操作);
  assert.equal(提交.成功, true);
  assert.equal(提交.新状态.聚落.建筑系统.实例.取水.投入人手, 0);
  assert.deepEqual(提交.新状态.聚落.建筑系统.实例.取水.职业派工, {});
  const 首日 = 结算建筑日(提交.新状态, 1);
  assert.equal(Object.values(首日.新状态.聚落.建筑系统.工程)[0].已完成人日, 4);
  assert.equal(首日.收支账.水.产出, 0);
  s.物资.库存.材.数量 = 1;
  const 不足 = 提交建筑操作(s, 操作);
  assert.equal(不足.成功, false);
  assert.equal(不足.新状态.聚落.建筑系统.实例.取水.投入人手, 2);
});

test('批量升级逐座完整付料计工，任一不足全部回滚，操作回执可防重放', () => {
  const s = 开始(); 实例(s, '一号', 'rain', 1, 2); 实例(s, '二号', 'rain', 1, 2);
  const op = { 类型: '批量升级', 蓝图ID: 'rain', 数量: 2, 人数: 6, 职业派工: { 空闲: 6 }, 优先级: 7, 操作ID: '批升' };
  const 预 = 预览建筑决策(s, op);
  assert.equal(预.材料[0].数量, 48); assert.equal(预.总人日, 24); assert.equal(预.预计完工日, 4);
  const r = 提交建筑操作(s, op); assert.equal(r.成功, true);
  assert.equal(r.新状态.物资.库存.材.数量, 72);
  assert.deepEqual(Object.values(r.新状态.聚落.建筑系统.工程).map(x => [x.总人日, x.投入人数, x.优先级]), [[12, 3, 7], [12, 3, 7]]);
  assert.deepEqual(提交建筑操作(r.新状态, op).新状态, r.新状态);
  s.物资.库存.材.数量 = 40;
  const fail = 提交建筑操作(s, op); assert.equal(fail.成功, false); assert.deepEqual(fail.新状态, s);
});

test('三人口派六施工直接拒绝；足够人口的真实队列预测与逐日日结一致', () => {
  const limited = 开始(3), original = structuredClone(limited);
  const excess = { 类型: '建造', 蓝图ID: 'rain', 数量: 2, 人数: 6, 职业派工: { 空闲: 6 } };
  assert.equal(预览建筑决策(limited, excess).可执行, false);
  assert.equal(提交建筑操作(limited, excess).成功, false);
  assert.deepEqual(limited, original);
  const s = 开始(6);
  const p = 预览建筑决策(s, excess);
  assert.equal(p.预计完工日, 2);
  assert.deepEqual(p.完工.map(x => x.天数), [2, 2]);
  const queued = 提交建筑操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 }, 优先级: 10 }).新状态;
  const priority = 预览建筑决策(queued, { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 }, 优先级: 0 });
  assert.equal(priority.预计实到人数, 3); assert.equal(priority.预计天数, 2);
  const next = 提交建筑操作(queued, { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 }, 优先级: 0 }).新状态;
  const before = structuredClone(next), dates = Object.values(预测建筑工期(next)).map(x => x.预计完工日).sort();
  assert.deepEqual(dates, [2, 2]); assert.deepEqual(next, before);
  let settled = 结算建筑日(next, 1).新状态;
  assert.equal(Object.keys(settled.聚落.建筑系统.工程).length, 2);
  settled = 结算建筑日(settled, 2).新状态;
  assert.equal(Object.keys(settled.聚落.建筑系统.工程).length, 0);
  assert.equal(Object.keys(settled.聚落.建筑系统.实例).length, 2);
  for (const project of Object.values(next.聚落.建筑系统.工程)) project.状态 = '暂停';
  assert.ok(Object.values(预测建筑工期(next)).every(x => x.预计完工日 === null));
});

test('完工报价区分当前未派运营与满员假设，不在预览中擅自改派', () => {
  const s = 开始(), before = structuredClone(s);
  const p = 预览建筑决策(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } });
  assert.equal(p.完工后收支.find(x => x.资源ID === '水').产出, 0);
  assert.equal(p.满员运营假设.所需人手, 2);
  assert.equal(p.满员运营假设.资源.find(x => x.资源ID === '水').产出, 20);
  assert.deepEqual(s, before);
});

test('日账分开记生产、运营、居民及施工；居民登记不重复扣库存', () => {
  const s = 开始(); 实例(s, '取水', 'rain', 1, 2);
  const r = 结算建筑日(s, 1).新状态, 物 = structuredClone(r.物资);
  登记建筑居民日账(r, 1, 10, { 食物: 10 });
  登记建筑居民日账(r, 1, 20, {});
  assert.deepEqual(r.物资, 物);
  const 账 = r.聚落.建筑系统.日账[1];
  assert.equal(账.资源.水.产出, 20); assert.equal(账.资源.水.居民消耗, 10); assert.equal(账.资源.水.净额, 10);
  assert.equal(账.资源.食物.短缺, 10); assert.equal(账.资源.食物.居民消耗, 0);
  assert.deepEqual(结算建筑日(r, 1).新状态, r);
});

test('工单历史对象不随拥有者变化；Schema往返后只读摘要仍保留来源', () => {
  let s = 提交建筑操作(开始(), { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } }).新状态;
  s.聚落.控制者 = '新议会';
  s = 结算建筑日(s, 1).新状态; s = 结算建筑日(s, 2).新状态;
  const 摘要 = 建筑事实摘要(Schema.parse(s));
  assert.equal(摘要.当前拥有者, '新议会');
  assert.equal(摘要.最近竣工[0].提案对象, '浦江议事会');
  assert.equal(摘要.最近竣工[0].生效日, 3);
});

test('新仓和仓库升级不能在完成日提前使用容量；占位建筑效果为空', () => {
  const s = 开始(); 实例(s, '仓', 'warehouse', 2);
  Object.assign(s.聚落.建筑系统.实例.仓, { 生效日: 1, 前等级: 1 });
  assert.equal(读取建筑仓储(s).容量.份, 1000);
  s.世界.天数 = 1; assert.equal(读取建筑仓储(s).容量.份, 1400);
  for (let 等级 = 1; 等级 <= 3; 等级++) { assert.deepEqual(建筑等级配置('teleport', 等级).效果, {}); assert.deepEqual(建筑等级配置('identify', 等级).效果, { 遗物鉴定: 1 }); }
});

test('取消剩余1/6人日精确退2份材料，不因浮点减法少退一份', () => {
  let s = 提交建筑操作(开始(), { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 空闲: 1 } }).新状态;
  for (let day = 1; day <= 5; day++) s = 结算建筑日(s, day).新状态;
  const id = Object.keys(s.聚落.建筑系统.工程)[0];
  const p = 预览建筑决策(s, { 类型: '取消', 工程ID: id });
  assert.equal(p.退款[0].数量, 2);
});
