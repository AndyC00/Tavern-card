import assert from 'node:assert/strict';
import test from 'node:test';
import { Schema } from '../schema.ts';
import { 职业名称列表, 派工职业列表, 读取职业人口, 校验职业分工, 规范职业人口 } from '../共用/职业.ts';
import { 预览职业迁移, 确认职业迁移 } from '../共用/职业迁移.ts';
import { 建筑蓝图表, 获取建筑蓝图, 建筑等级配置 } from '../共用/建筑目录.ts';
import { 建筑派工合计, 读取建筑职业账 } from '../共用/建筑派工.ts';
import {
  初始化建筑系统, 提交建筑操作, 预览建筑操作, 预览建筑决策, 结算建筑日,
  预览建筑收支, 登记建筑居民日账, 结算建筑民心, 收缩建筑职业派工,
  预览建筑迁移, 迁移建筑旧档,
} from '../共用/建筑引擎.ts';

const 娱乐 = [['tavern', '陪酒女'], ['maid-cafe', '女仆'], ['brothel', '妓女']];
function 初始(总人口 = 200, 分工 = { 女仆: 20, 妓女: 20, 陪酒女: 20, 战斗人员: 10, 食物收集: 20, 工匠: 20, 研究员: 10, 医护: 10 }) {
  return 初始化建筑系统({ 世界: { 天数: 0 }, 聚落: { 名称: '职业测试基地', 总人口,
    男性人数: Math.floor(总人口 * 0.4), 女性人数: 总人口 - Math.floor(总人口 * 0.4), 民心: 60, 分工 },
    物资: { 库存: { 建材: { 名称: '建材', 资源ID: '建材', 单位: '份', 数量: 120, 归属: '聚落', 位置: '仓库' } } } });
}
function 实例(s, 蓝图ID, 等级 = 1, ID = 蓝图ID) {
  s.聚落.建筑系统.实例[ID] = { ID, 蓝图ID, 名称: 获取建筑蓝图(蓝图ID).名称, 等级,
    状态: '完好', 耐久: 100, 投入人手: 0, 职业派工: {} };
  return ID;
}
function 操作(s, op) {
  const r = 提交建筑操作(s, op); assert.equal(r.成功, true, r.原因); return r.新状态;
}
function 派(s, ID, 职业派工) {
  return 操作(s, { 类型: '派工', 实例ID: ID, 人数: 建筑派工合计(职业派工), 职业派工 });
}
function 拒绝(s, op, 原因) {
  const 前 = structuredClone(s), p = 预览建筑操作(s, op), r = 提交建筑操作(s, op);
  assert.equal(p.可执行, false); assert.equal(r.成功, false);
  if (原因) assert.match(r.原因, 原因);
  assert.deepEqual(s, 前); assert.deepEqual(r.新状态, 前);
}
function 口粮(s, 日, 人数) {
  const 短缺 = {};
  for (const 资源ID of ['食物', '水']) {
    let 余 = 人数;
    for (const 物 of Object.values(s.物资.库存)) if (物.资源ID === 资源ID && 物.归属 === '聚落' && 物.位置 === '仓库') {
      const 扣 = Math.min(余, 物.数量); 物.数量 -= 扣; 余 -= 扣;
    }
    短缺[资源ID] = 余;
  }
  登记建筑居民日账(s, 日, 人数, 短缺);
  return { 短缺, 民心: 结算建筑民心(s, 日, 短缺) };
}

test('正式八职业加派工空闲；25蓝图准入表只含正式键', () => {
  assert.deepEqual([...职业名称列表], ['女仆', '妓女', '陪酒女', '战斗人员', '食物收集', '工匠', '研究员', '医护']);
  assert.deepEqual([...派工职业列表], [...职业名称列表, '空闲']);
  assert.equal(建筑蓝图表.length, 25);
  for (const b of 建筑蓝图表) {
    assert.ok(b.允许职业 === '全部' || Array.isArray(b.允许职业));
    if (Array.isArray(b.允许职业)) assert.ok(b.允许职业.every(x => 职业名称列表.includes(x)));
  }
  for (const [ID, 职业] of 娱乐) assert.deepEqual(获取建筑蓝图(ID).允许职业, [职业]);
});

test('职业分工总和及女性三岗合计强校验，空闲不能伪造人口', () => {
  const s = 初始(10, {}); s.聚落.男性人数 = 6; s.聚落.女性人数 = 4;
  assert.throws(() => 校验职业分工(s, { 食物收集: 6, 工匠: 5 }), /超过总人口/);
  assert.throws(() => 校验职业分工(s, { 女仆: 2, 妓女: 2, 陪酒女: 1 }), /女性限定职业合计/);
  const 合法 = 校验职业分工(s, { 女仆: 2, 妓女: 1, 陪酒女: 1, 战斗人员: 2, 空闲: 999 });
  assert.equal(合法.已分配, 6); assert.equal(合法.空闲, 4); assert.equal(合法.分工.空闲, 4);
  assert.throws(() => 校验职业分工(s, { 工匠: -1 }), /整数/);
  assert.throws(() => 校验职业分工(s, { 医护: 1.5 }), /整数/);
  assert.throws(() => 校验职业分工(s, { 不存在职业: 1 }), /未知职业/);
});

test('未知、失配或待补的男女人数均不能派女性限定职业，读取保留原档', () => {
  for (const 模式 of ['缺失', '失配', '待补']) {
    const s = 初始(10, { 女仆: 2, 妓女: 2, 陪酒女: 2, 工匠: 1 });
    if (模式 === '缺失') delete s.聚落.女性人数;
    if (模式 === '失配') s.聚落.男性人数 = 0;
    if (模式 === '待补') s.开局 = { 待补全: ['聚落：男女计数'] };
    const 前 = structuredClone(s), 池 = 读取职业人口(s);
    assert.equal(池.女性已确认, false);
    for (const 职业 of ['女仆', '妓女', '陪酒女']) assert.equal(池.分工[职业], 0);
    assert.equal(池.分工.工匠, 1); assert.equal(池.分工.空闲, 9);
    assert.throws(() => 校验职业分工(s, { 女仆: 1 }), /先确认男女人数/);
    assert.deepEqual(s, 前);
    实例(s, 'tavern'); 拒绝(s, { 类型: '派工', 实例ID: 'tavern', 人数: 1, 职业派工: { 陪酒女: 1 } }, /可派0人/);
  }
});

test('人口下降按固定职业顺序比例缩减，女性合计不超女性且不随键序漂移', () => {
  const s = 初始(7, { 女仆: 3, 妓女: 3, 陪酒女: 3, 工匠: 3, 战斗人员: 3 });
  s.聚落.男性人数 = 3; s.聚落.女性人数 = 4;
  const 反序 = structuredClone(s); 反序.聚落.分工 = Object.fromEntries(Object.entries(s.聚落.分工).reverse());
  const a = 读取职业人口(s), b = 读取职业人口(反序);
  assert.deepEqual(a.分工, b.分工);
  assert.equal(Object.values(a.分工).reduce((sum, x) => sum + x, 0), 7);
  assert.ok(a.分工.女仆 + a.分工.妓女 + a.分工.陪酒女 <= 4);
  const 结果 = 规范职业人口(s);
  assert.ok(结果.事实.length > 0); assert.equal(s.聚落.职业人口调整记录.length, 1);
  const 一次 = structuredClone(s); 规范职业人口(s); assert.deepEqual(s, 一次);
});

test('娱乐三建筑每级20/40/60人、食水40/80/120，无日耗，民心贡献1/2/3', () => {
  for (const [ID] of 娱乐) for (let 等级 = 1; 等级 <= 3; 等级++) {
    const 配 = 建筑等级配置(ID, 等级);
    assert.equal(配.所需人手, 20 * 等级);
    assert.deepEqual(配.产出, { 食物: 40 * 等级, 水: 40 * 等级 });
    assert.deepEqual(配.日耗, {}); assert.equal(配.效果.民心贡献, 等级);
  }
});

test('运营准入不能被实例名称、投入岗位或总人数绕过，施工允许正式全部职业', () => {
  for (const [ID, 职业] of 娱乐) {
    const s = 初始(); 实例(s, ID);
    Object.assign(s.聚落.建筑系统.实例[ID], { 名称: '通用建筑', 投入岗位: 职业 });
    for (const 非法职业 of ['空闲', '工匠', ...娱乐.map(x => x[1]).filter(x => x !== 职业)])
      拒绝(s, { 类型: '派工', 实例ID: ID, 人数: 1, 职业派工: { [非法职业]: 1 } }, /不允许/);
    const 合法 = 派(s, ID, { [职业]: 20 });
    assert.deepEqual(合法.聚落.建筑系统.实例[ID].职业派工, { [职业]: 20 });
  }
  let s = 初始();
  for (const 职业 of 派工职业列表) {
    const 建 = 提交建筑操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { [职业]: 1 } });
    assert.equal(建.成功, true, `${职业}: ${建.原因}`);
  }
});

test('女仆可运营所有已开放的非专属岗位，锁定建筑仍拒绝派工', () => {
  for (const 蓝图 of 建筑蓝图表) {
    if (!蓝图.运行人手 || ['tavern', 'brothel'].includes(蓝图.ID)) continue;
    const s = 初始(10, { 女仆: 1 });
    const id = 实例(s, 蓝图.ID);
    if (蓝图.锁定原因) {
      拒绝(s, { 类型: '派工', 实例ID: id, 人数: 1, 职业派工: { 女仆: 1 } }, /尚未开放/);
    } else {
      const 结果 = 派(s, id, { 女仆: 1 });
      assert.deepEqual(结果.聚落.建筑系统.实例[id].职业派工, { 女仆: 1 }, 蓝图.ID);
    }
  }
});

test('批量运营中的女仆参与日结，不能再被施工重复占用', () => {
  const s = 初始(10, { 女仆: 3, 食物收集: 1 });
  实例(s, 'gather', 1, '甲');
  实例(s, 'gather', 1, '乙');
  const 已派 = 操作(s, { 类型: '批量派工', 蓝图ID: 'gather', 人数: 4, 职业派工: { 女仆: 3, 食物收集: 1 } });
  拒绝(已派, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 女仆: 1 } }, /女仆可派0人/);
  const 日后 = 结算建筑日(已派, 1).新状态;
  const 设施 = Object.values(日后.聚落.建筑系统.实例);
  assert.equal(设施.reduce((和, 项) => 和 + (项.实际职业人手.女仆 ?? 0), 0), 3);
  assert.ok(设施.every(项 => 项.运行状态 === '运行'));
});

test('旧档缺少岗位明细时优先原职业，再以女仆补缺', () => {
  const s = 初始(10, { 女仆: 2, 食物收集: 1 });
  实例(s, 'gather');
  s.聚落.建筑系统.版本 = 1;
  const 站 = s.聚落.建筑系统.实例.gather;
  站.投入人手 = 2;
  delete 站.职业派工;
  assert.deepEqual(预览建筑迁移(s).建议职业派工.实例.gather, { 食物收集: 1, 女仆: 1 });
});

test('所有正人数入口必须提供职业明细，零人释放兼容；明细和合计不符拒绝', () => {
  let s = 初始(); 实例(s, 'rain');
  s = 操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 0 });
  const 工程ID = Object.keys(s.聚落.建筑系统.工程)[0];
  for (const op of [
    { 类型: '建造', 蓝图ID: 'rain' }, { 类型: '升级', 实例ID: 'rain' },
    { 类型: '批量升级', 蓝图ID: 'rain', 数量: 1 },
    { 类型: '派工', 实例ID: 'rain' }, { 类型: '批量派工', 蓝图ID: 'rain' },
    { 类型: '施工派工', 工程ID }, { 类型: '批量施工派工', 蓝图ID: 'rain' },
  ]) 拒绝(s, { ...op, 人数: 1 }, /职业/);
  拒绝(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 2, 职业派工: { 空闲: 1 } }, /不一致/);
  拒绝(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 空闲: 0.5 } }, /非负整数/);
  拒绝(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 不存在职业: 1 } }, /未知派工职业/);
  s = 派(s, 'rain', { 工匠: 2 });
  s = 操作(s, { 类型: '派工', 实例ID: 'rain', 人数: 0 });
  assert.deepEqual(s.聚落.建筑系统.实例.rain.职业派工, {});
  assert.equal(s.聚落.建筑系统.实例.rain.投入人手, 0);
});

test('v2实例及工程总人数不再推定职业派工，缺少明细不产生收益或进度', () => {
  let s = 初始(); 实例(s, 'rain');
  s = 操作(s, { 类型: '建造', 蓝图ID: 'housing', 人数: 3, 职业派工: { 空闲: 3 } });
  const 工程ID = Object.keys(s.聚落.建筑系统.工程)[0];
  s.聚落.建筑系统.实例.rain.投入人手 = 2; delete s.聚落.建筑系统.实例.rain.职业派工;
  delete s.聚落.建筑系统.工程[工程ID].职业派工;
  const p = 预览建筑收支(s), r = 结算建筑日(s, 1);
  assert.equal(p.资源.find(x => x.资源ID === '水').产出, 0);
  assert.equal(r.错误, '等待迁移'); assert.deepEqual(r.新状态, s);
  assert.equal(r.新状态.聚落.建筑系统.工程[工程ID].已完成人日, 0);
  s.聚落.建筑系统.实例.rain.职业派工 = {};
  s.聚落.建筑系统.工程[工程ID].职业派工 = {};
  const 空明细 = 结算建筑日(s, 1);
  assert.equal(空明细.新状态.聚落.建筑系统.工程[工程ID].已完成人日, 0);
  assert.equal(空明细.新状态.聚落.建筑系统.实例.rain.实际人手, 0);
  assert.equal(空明细.收支账.水.产出, 0);
});

test('运营、施工重复占用同职业直接拒绝，替换本实例派工不重复扣余额', () => {
  let s = 初始(10, { 工匠: 3 }); 实例(s, 'rain'); 实例(s, 'rain', 1, '第二座');
  s = 派(s, 'rain', { 工匠: 2 });
  s = 派(s, 'rain', { 工匠: 2 });
  assert.equal(读取建筑职业账(s).职业.工匠.可派, 1);
  拒绝(s, { 类型: '派工', 实例ID: '第二座', 人数: 2, 职业派工: { 工匠: 2 } }, /可派1人/);
  拒绝(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 2, 职业派工: { 工匠: 2 } }, /可派1人/);
  s = 操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 工匠: 1 } });
  const 账 = 读取建筑职业账(s).职业.工匠;
  assert.deepEqual(账, { 总量: 3, 运营占用: 2, 施工占用: 1, 可派: 0 });
});

test('暂停、损坏及缺耗材都继续预留职业岗位，只有释放或取消才归还', () => {
  for (const 状态 of ['暂停', '损坏', '缺耗材']) {
    let s = 初始(10, { 工匠: 2 }); 实例(s, 状态 === '缺耗材' ? 'power' : 'rain');
    const ID = 状态 === '缺耗材' ? 'power' : 'rain'; s = 派(s, ID, { 工匠: 2 });
    if (状态 !== '缺耗材') s.聚落.建筑系统.实例[ID].状态 = 状态;
    s = 结算建筑日(s, 1).新状态;
    assert.equal(s.聚落.建筑系统.实例[ID].运行状态, 状态);
    assert.equal(读取建筑职业账(s).职业.工匠.可派, 0);
    拒绝(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 工匠: 1 } }, /可派0人/);
    s = 操作(s, { 类型: '派工', 实例ID: ID, 人数: 0 });
    assert.equal(读取建筑职业账(s).职业.工匠.可派, 2);
  }
  let s = 操作(初始(10, { 工匠: 3 }), { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 工匠: 3 } });
  const 工程ID = Object.keys(s.聚落.建筑系统.工程)[0];
  s = 操作(s, { 类型: '暂停', 工程ID });
  assert.equal(读取建筑职业账(s).职业.工匠.可派, 0);
  s = 操作(s, { 类型: '取消', 工程ID });
  assert.equal(读取建筑职业账(s).职业.工匠.可派, 3);
});

test('批量职业派工按稳定实例ID和正式职业顺序分取，不受输入对象键序影响', () => {
  const s = 初始(); for (const ID of ['丙', '甲', '乙']) 实例(s, 'rain', 1, ID);
  const reverse = structuredClone(s); reverse.聚落.建筑系统.实例 = Object.fromEntries(Object.entries(reverse.聚落.建筑系统.实例).reverse());
  const op = { 类型: '批量派工', 蓝图ID: 'rain', 人数: 6, 职业派工: { 空闲: 3, 研究员: 1, 工匠: 2 } };
  const a = 操作(s, op), b = 操作(reverse, { ...op, 职业派工: { 工匠: 2, 研究员: 1, 空闲: 3 } });
  const 派工 = x => Object.fromEntries(Object.values(x.聚落.建筑系统.实例).sort((a, b) => a.ID.localeCompare(b.ID)).map(x => [x.ID, x.职业派工]));
  assert.deepEqual(派工(a), 派工(b));
  assert.deepEqual(Object.values(派工(a)), [{ 工匠: 2 }, { 研究员: 1, 空闲: 1 }, { 空闲: 2 }]);
  assert.equal(读取建筑职业账(a).运营已派人数, 6);
});

test('批量施工派工逐单保存职业明细，上限和职业余额独立强校验', () => {
  const s = 初始(10, { 工匠: 3, 医护: 2 });
  const op = { 类型: '建造', 蓝图ID: 'rain', 数量: 3, 人数: 7, 职业派工: { 空闲: 2, 医护: 2, 工匠: 3 } };
  const a = 操作(s, op), 工程 = Object.values(a.聚落.建筑系统.工程);
  assert.deepEqual(工程.map(x => x.职业派工), [{ 工匠: 3 }, { 医护: 2, 空闲: 1 }, { 空闲: 1 }]);
  assert.ok(工程.every(x => x.投入人数 === 建筑派工合计(x.职业派工)));
  拒绝(a, { 类型: '批量施工派工', 蓝图ID: 'rain', 人数: 10, 职业派工: { 空闲: 5, 工匠: 3, 医护: 2 } }, /0到9/);
  拒绝(a, { 类型: '批量施工派工', 蓝图ID: 'rain', 人数: 4, 职业派工: { 工匠: 4 } }, /可派3人/);
});

test('同职业原子转派释放原岗位再占施工，异职业不能借总人数偷换', () => {
  let s = 初始(4, { 工匠: 2 }); 实例(s, 'rain'); s = 派(s, 'rain', { 工匠: 2 });
  const 正确 = { 类型: '建造', 蓝图ID: 'housing', 人数: 2, 职业派工: { 工匠: 2 }, 转派: { 蓝图ID: 'rain', 人数: 2, 职业派工: { 工匠: 2 } } };
  const 预 = 预览建筑决策(s, 正确); assert.equal(预.可执行, true, 预.原因);
  assert.deepEqual(预.生产损失, [{ 资源ID: '水', 单位: '份', 数量: 20 }]);
  拒绝(s, { ...正确, 职业派工: { 空闲: 2 } }, /对应职业/);
  拒绝(s, { ...正确, 转派: { 蓝图ID: 'rain', 人数: 2 } }, /职业/);
  const 不足 = structuredClone(s); 不足.物资.库存.建材.数量 = 0; 拒绝(不足, 正确, /缺少/);
  const 结果 = 操作(s, 正确), 账 = 读取建筑职业账(结果).职业.工匠;
  assert.equal(结果.聚落.建筑系统.实例.rain.投入人手, 0);
  assert.deepEqual(账, { 总量: 2, 运营占用: 0, 施工占用: 2, 可派: 0 });
});

test('人口真实下降后同职业运营优先于施工，修复不会自动补派或创造人口', () => {
  let s = 初始(5, { 工匠: 5 }); 实例(s, 'rain'); s = 派(s, 'rain', { 工匠: 2 });
  s = 操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 工匠: 3 } });
  s.聚落.总人口 = 3; s.聚落.男性人数 = 1; s.聚落.女性人数 = 2;
  规范职业人口(s); const 结果 = 收缩建筑职业派工(s);
  const 工 = Object.values(s.聚落.建筑系统.工程)[0];
  assert.equal(s.聚落.分工.工匠, 3); assert.ok(结果.事实.length > 0);
  assert.deepEqual(s.聚落.建筑系统.实例.rain.职业派工, { 工匠: 2 }); assert.deepEqual(工.职业派工, { 工匠: 1 });
  assert.equal(读取建筑职业账(s).职业.工匠.可派, 0);
  s.聚落.总人口 = 10; s.聚落.女性人数 = 9; 收缩建筑职业派工(s);
  assert.equal(工.投入人数, 1); assert.equal(s.聚落.分工.工匠, 3);
});

test('职业迁移新旧冲突保留新值而非相加，岗位及明细一并改名且备份幂等', () => {
  const s = 初始(100, { 采集: 9, 女仆: 2, 狩猎: 8, 妓女: 3, 巡逻: 7, 陪酒女: 4, 守卫: 6, 战斗人员: 5, 农夫: 5, 食物收集: 6 });
  实例(s, 'maid-cafe'); Object.assign(s.聚落.建筑系统.实例['maid-cafe'], { 投入岗位: '采集', 投入人手: 2, 职业派工: { 采集: 9, 女仆: 2 }, 实际职业人手: { 采集: 9, 女仆: 2 } });
  const 前 = structuredClone(s), 预 = 预览职业迁移(s);
  assert.deepEqual(s, 前); assert.equal(预.需要迁移, true); assert.equal(预.警告.filter(x => x.includes('并存')).length, 5);
  const r = 确认职业迁移(s), 聚 = r.新状态.聚落;
  for (const [新, 数] of [['女仆', 2], ['妓女', 3], ['陪酒女', 4], ['战斗人员', 5], ['食物收集', 6]]) assert.equal(聚.分工[新], 数);
  for (const 旧 of ['采集', '狩猎', '巡逻', '守卫', '农夫']) assert.equal(Object.hasOwn(聚.分工, 旧), false);
  assert.equal(聚.建筑系统.实例['maid-cafe'].投入岗位, '女仆');
  assert.deepEqual(聚.建筑系统.实例['maid-cafe'].职业派工, { 女仆: 2 });
  assert.deepEqual(聚.建筑系统.实例['maid-cafe'].实际职业人手, { 女仆: 2 });
  assert.deepEqual(聚.职业迁移备份.分工, 前.聚落.分工);
  assert.deepEqual(确认职业迁移(r.新状态).新状态, r.新状态); assert.deepEqual(s, 前);
});

test('v1建筑迁移预览明示合法派工缺口，不创造女性职业、不重扣材料或重置工程进度', () => {
  const s = 初始(10, { 食物收集: 2, 工匠: 1 }); 实例(s, 'gather'); 实例(s, 'tavern');
  Object.assign(s.聚落.建筑系统, { 版本: 1, 最后结算日: 0, 工程: {
    旧工程: { ID: '旧工程', 实例ID: '未来住宅', 蓝图ID: 'housing', 名称: '旧住宅', 类型: '建造', 状态: '施工中', 目标等级: 1,
      投入人数: 3, 最大施工人数: 6, 总人日: 12, 已完成人日: 5, 优先级: 1, 开工日: 0, 已付材料: [{ 资源ID: '建材', 名称: '建材', 单位: '份', 数量: 24 }] },
  } });
  Object.assign(s.聚落.建筑系统.实例.gather, { 投入人手: 2 }); delete s.聚落.建筑系统.实例.gather.职业派工;
  Object.assign(s.聚落.建筑系统.实例.tavern, { 投入人手: 20 }); delete s.聚落.建筑系统.实例.tavern.职业派工;
  delete s.聚落.女性人数;
  const 前 = structuredClone(s), 预 = 预览建筑迁移(s);
  assert.deepEqual(s, 前); assert.equal(预.可执行, true);
  assert.deepEqual(预.建议职业派工.实例.gather, { 食物收集: 2 });
  assert.deepEqual(预.建议职业派工.实例.tavern, {});
  assert.ok(预.派工缺口.some(x => x.ID === 'tavern' && x.缺口 === 20));
  const r = 迁移建筑旧档(s); assert.equal(r.成功, true, r.原因);
  assert.equal(r.新状态.聚落.建筑系统.版本, 2); assert.deepEqual(r.新状态.物资, 前.物资);
  assert.equal(r.新状态.聚落.建筑系统.工程.旧工程.已完成人日, 5);
  assert.deepEqual(r.新状态.聚落.建筑系统.工程.旧工程.已付材料, 前.聚落.建筑系统.工程.旧工程.已付材料);
  assert.deepEqual(r.新状态.聚落.分工, { ...前.聚落.分工, 空闲: 7 });
  assert.deepEqual(迁移建筑旧档(r.新状态).新状态, r.新状态);
  const 非法 = 迁移建筑旧档(s, { 迁移派工: { 实例: { tavern: { 陪酒女: 1 } } } });
  assert.equal(非法.成功, false); assert.deepEqual(非法.新状态, 前);
});

test('娱乐按成功运营比例合计后取整，不逐座取整，饱食后才奖励且重复结算幂等', () => {
  let s = 初始(); s.物资.库存 = {};
  实例(s, 'tavern'); 实例(s, 'maid-cafe');
  s = 派(s, 'tavern', { 陪酒女: 12 }); s = 派(s, 'maid-cafe', { 女仆: 12 });
  const 前 = structuredClone(s), p = 预览建筑收支(s, 20); assert.deepEqual(s, 前);
  const r = 结算建筑日(s, 1); s = r.新状态;
  assert.equal(s.聚落.民心, 60); assert.equal(s.聚落.建筑系统.日账[1].民心贡献, 1.2);
  for (const 资源ID of ['食物', '水']) {
    const 预 = p.资源.find(x => x.资源ID === 资源ID);
    assert.equal(预.产出, 48); assert.equal(r.收支账[资源ID].产出, 预.产出);
  }
  const { 短缺, 民心 } = 口粮(s, 1, 20);
  assert.deepEqual(短缺, { 食物: 0, 水: 0 }); assert.equal(民心.经营奖励, 1); assert.equal(民心.基础变化, 1);
  assert.deepEqual(民心, p.民心预测); assert.equal(s.聚落.民心, 62);
  const 一次 = structuredClone(s); 结算建筑民心(s, 1, { 食物: 999 }); assert.deepEqual(s, 一次);
  const 往返 = Schema.parse(s); 结算建筑民心(往返, 1, {}); assert.equal(往返.聚落.民心, 62);
});

test('娱乐民心每日最多+3且上限100，自然恢复只到70不把高民心降回70', () => {
  let s = 初始(300, { 女仆: 60, 妓女: 60, 陪酒女: 60 }); s.物资.库存 = {};
  s.聚落.男性人数 = 120; s.聚落.女性人数 = 180;
  for (const [ID, 职业] of 娱乐) { 实例(s, ID, 3); s = 派(s, ID, { [职业]: 60 }); }
  for (const [初值, 期望, 自然] of [[60, 64, 1], [70, 73, 0], [80, 83, 0], [99, 100, 0]]) {
    const 档 = structuredClone(s); 档.聚落.民心 = 初值;
    const 日 = 结算建筑日(档, 1).新状态, 民 = 结算建筑民心(日, 1, {});
    assert.equal(日.聚落.建筑系统.日账[1].民心贡献, 9);
    assert.equal(民.经营奖励, 3); assert.equal(民.基础变化, 自然); assert.equal(日.聚落.民心, 期望);
  }
});

test('饥荒食物或水任一短缺即-5，不发娱乐奖励，低民心不为负', () => {
  for (const 初值 of [3, 60, 80]) for (const 短缺 of [{ 食物: 1 }, { 水: 1 }, { 食物: 2, 水: 2 }]) {
    let s = 初始(); s.聚落.民心 = 初值; 实例(s, 'tavern'); s = 派(s, 'tavern', { 陪酒女: 20 });
    s = 结算建筑日(s, 1).新状态; const 民 = 结算建筑民心(s, 1, 短缺);
    assert.equal(民.经营奖励, 0); assert.equal(s.聚落.民心, Math.max(0, 初值 - 5));
    assert.equal(民.基础变化, -Math.min(5, 初值));
  }
});

test('缺员、暂停、损坏娱乐建筑不发经营奖励，未成功运营不计贡献', () => {
  for (const 状态 of ['缺员', '暂停', '损坏']) {
    let s = 初始(); 实例(s, 'tavern');
    if (状态 !== '缺员') { s = 派(s, 'tavern', { 陪酒女: 20 }); s.聚落.建筑系统.实例.tavern.状态 = 状态; }
    s = 结算建筑日(s, 1).新状态;
    assert.equal(s.聚落.建筑系统.实例.tavern.运行状态, 状态);
    assert.equal(s.聚落.建筑系统.日账[1].民心贡献, 0);
    assert.equal(结算建筑民心(s, 1, {}).经营奖励, 0); assert.equal(s.聚落.民心, 61);
  }
});

test('仓满食水产出完整待领、不算口粮；预测与日账一致且饥荒不奖励', () => {
  let s = 初始(); s.物资.库存.建材.数量 = 200;
  实例(s, 'tavern'); s = 派(s, 'tavern', { 陪酒女: 20 });
  const p = 预览建筑收支(s, 1), r = 结算建筑日(s, 1); s = r.新状态;
  for (const 资源ID of ['食物', '水']) {
    const 预 = p.资源.find(x => x.资源ID === 资源ID);
    assert.equal(预.产出, 40); assert.equal(预.入库, 0); assert.equal(预.待领, 40);
    assert.equal(r.收支账[资源ID].产出, 40); assert.equal(r.收支账[资源ID].待领, 40);
  }
  const { 短缺, 民心 } = 口粮(s, 1, 1);
  assert.deepEqual(短缺, { 食物: 1, 水: 1 }); assert.deepEqual(民心, p.民心预测);
  assert.equal(s.聚落.民心, 55); assert.equal(民心.经营奖励, 0);
  assert.equal(Object.values(s.聚落.建筑系统.待领产出).reduce((sum, x) => sum + x.数量, 0), 80);
});
