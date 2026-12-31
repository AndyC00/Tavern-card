import assert from 'node:assert/strict';
import test from 'node:test';
import { Schema } from '../schema.ts';
import * as 引擎 from '../共用/建筑引擎.ts';
import * as 目录 from '../共用/建筑目录.ts';
import { 汇总库存, 资源归类, 读取聚落资源数量, 扣除聚落资源 } from '../共用/库存.ts';
const A = { ...引擎, ...目录 }, plain = x => JSON.parse(JSON.stringify(x));
function 初始() {
  return A.初始化建筑系统({
    世界: { 天数: 0 },
    聚落: { 名称: '测试聚落', 总人口: 120, 民心: 60, 分工: { 食物收集: 20, 工匠: 20, 研究员: 10, 医护: 10, 战斗人员: 10 }, 设施: {}, 特殊建筑: {}, 建造队列: {} },
    物资: { 库存: { 材: { 名称: '建材', 数量: 120, 单位: '份', 归属: '聚落', 位置: '仓库' } } },
  });
}
function 下单(s, a) {
  const r = A.提交建筑操作(s, a);
  assert.equal(r.成功, true, r.原因);
  return r.新状态;
}
function 跨日(s, 日) {
  const r = A.结算建筑日(s, 日);
  assert.equal(r.错误, undefined);
  r.新状态.世界.天数 = 日;
  return r.新状态;
}

test('小数建材跨库存凑整支付施工，尾数保留，仓容按十分位汇总', () => {
  const s = 初始();
  s.物资.库存 = {
    a: { 名称: '建材', 分类: '材料', 数量: 0.1, 单位: '份', 归属: '聚落', 位置: '仓库' },
    b: { 名称: '建材', 分类: '材料', 数量: 0.2, 单位: '份', 归属: '聚落', 位置: '仓库' },
    c: { 名称: '建材', 分类: '材料', 数量: 12.4, 单位: '份', 归属: '聚落', 位置: '仓库' },
  };
  assert.equal(A.读取建筑仓储(s).已用.份, 12.7);
  const 结果 = A.提交建筑操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 0, 职业派工: {} });
  assert.equal(结果.成功, true, 结果.原因);
  assert.equal(结果.新状态.物资.库存.a.数量, 0);
  assert.equal(结果.新状态.物资.库存.b.数量, 0);
  assert.equal(结果.新状态.物资.库存.c.数量, 0.7);
  assert.equal(s.物资.库存.c.数量, 12.4);
});
function 建成(s, ID, 级 = 1, 人数 = 0) {
  const 系 = s.聚落.建筑系统;
  const id = `现成-${ID}`;
  const 职业 = A.获取建筑蓝图(ID).允许职业 === '全部' ? '空闲' : A.获取建筑蓝图(ID).允许职业[0];
  系.实例[id] = { ID: id, 蓝图ID: ID, 名称: ID, 等级: 级, 状态: '完好', 耐久: 100, 投入人手: 人数, 职业派工: 人数 ? { [职业]: 人数 } : {} };
  return id;
}
test('25项双池、稳定ID与逐级有效配方', () => {
  assert.equal(A.建筑蓝图表.length, 25);
  assert.equal(new Set(A.建筑蓝图表.map(x => x.ID)).size, 25);
  for (const b of A.建筑蓝图表)
    for (let l = 1; l <= b.最大等级; l++) {
      const c = A.建筑等级配置(b.ID, l);
      assert.ok(c.总人日 > 0);
      assert.ok(c.最大施工人数 > 0);
      assert.ok(c.材料.every(x => Number.isSafeInteger(x.数量) && x.数量 > 0));
    }
  assert.equal(A.建筑等级配置('rain', 4), null);
  const visit = (ID, stack = []) => {
    assert.ok(!stack.includes(ID), `前置循环：${[...stack, ID].join(' → ')}`);
    const blueprint = A.获取建筑蓝图(ID);
    for (const [dependency] of [...blueprint.前置, ...(blueprint.任选前置 ?? [])]) visit(dependency, [...stack, ID]);
  };
  for (const blueprint of A.建筑蓝图表) visit(blueprint.ID);
});
test('拆除累计各级造价后按耐久取整，零耐久可拆，预览不写入', () => {
  for (const 耐久 of [100, 75, 33, 0]) {
    const s = 初始(), ID = 建成(s, 'warehouse', 3);
    s.聚落.建筑系统.实例[ID].耐久 = 耐久;
    const 原 = plain(s), 操作 = { 类型: '拆除', 实例ID: ID, 操作ID: `拆-${耐久}` };
    const 预 = A.预览建筑决策(s, 操作);
    assert.equal(预.可执行, true, 预.原因);
    assert.deepEqual(s, 原);
    const r = A.提交建筑操作(s, 操作);
    assert.equal(r.成功, true, r.原因);
    assert.equal(r.新状态.聚落.建筑系统.实例[ID], undefined);
    assert.equal(读取聚落资源数量(r.新状态, '建材'), 120 + Math.floor(144 * 耐久 / 100));
    assert.deepEqual(A.提交建筑操作(r.新状态, 操作).新状态, r.新状态);
    assert.deepEqual(s, 原);
  }
});
test('特殊建筑晶核独立累计折损，已竣工未生效也按实际等级退款', () => {
  const s = 初始(), ID = 建成(s, 'tower', 2), 项 = s.聚落.建筑系统.实例[ID];
  Object.assign(项, { 耐久: 75, 生效日: 1, 前等级: 1 });
  const 预 = A.预览建筑操作(s, { 类型: '拆除', 实例ID: ID });
  const 核 = [1, 2].map(级 => A.建筑等级配置('tower', 级).材料.find(x => x.资源ID === '晶核'));
  assert.equal(预.退款.find(x => x.资源ID === '晶核').数量, Math.floor((核[0].数量 + 核[1].数量) * .75));
  assert.equal(预.退款.find(x => x.资源ID === '晶核').阶位, 核[0].阶位);
});
test('拆除自动取消升级或修缮及暂停工程，独立退款释放人手且保留同名实例', () => {
  for (const 类型 of ['升级', '修缮']) {
    let s = 初始(), ID = 建成(s, 'warehouse', 2);
    if (类型 === '修缮') Object.assign(s.聚落.建筑系统.实例[ID], { 耐久: 80, 状态: '损坏' });
    s = 下单(s, { 类型, 实例ID: ID, 人数: 2, 职业派工: { 空闲: 2 } });
    const 工 = Object.values(s.聚落.建筑系统.工程)[0];
    工.已完成人日 = 工.总人日 / 2; 工.状态 = '暂停';
    s.聚落.建筑系统.实例.另一座 = { ...s.聚落.建筑系统.实例[ID], ID: '另一座' };
    const 库 = 读取聚落资源数量(s, '建材'), 原 = plain(s);
    const r = A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID });
    assert.equal(r.成功, true, r.原因);
    assert.deepEqual(s, 原);
    assert.equal(Object.keys(r.新状态.聚落.建筑系统.工程).length, 0);
    assert.equal(r.预览.拆除明细.释放施工人数, 2);
    assert.equal(读取聚落资源数量(r.新状态, '建材'), 库 + Math.floor(72 * (类型 === '修缮' ? .8 : 1)) + Math.floor(工.已付材料[0].数量 / 2));
    assert.deepEqual(r.新状态.聚落.建筑系统.实例.另一座, s.聚落.建筑系统.实例.另一座);
  }
});
test('拆除后仓容含全部退款，满仓边界可拆，超容整笔拒绝不转待领', () => {
  for (const 量 of [476, 477, 501]) {
    const s = 初始(), ID = 建成(s, 'warehouse');
    s.物资.库存.材.数量 = 量;
    const 原 = plain(s), r = A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID });
    assert.equal(r.成功, 量 === 476);
    if (!r.成功) { assert.deepEqual(r.新状态, 原); assert.match(r.原因, /超出/); }
    assert.deepEqual(s, 原);
    assert.deepEqual(r.新状态.聚落.建筑系统.待领产出, {});
  }
});
test('拆工事清除兼容镜像，拆前置保留已建与工程，灵能塔绑定超限拒绝', () => {
  let s = 初始(), ID = 建成(s, 'wall', 2);
  s.聚落.防御工事 = '木质围栏'; s.聚落.工事耐久 = 100;
  let r = A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID });
  assert.equal(r.成功, true, r.原因);
  assert.equal(r.新状态.聚落.防御工事, '无'); assert.equal(r.新状态.聚落.工事耐久, 0);
  s = 初始(); ID = 建成(s, 'warehouse'); 建成(s, 'workshop');
  const 预 = A.预览建筑操作(s, { 类型: '拆除', 实例ID: ID });
  assert.equal(预.可执行, true); assert.ok(预.拆除明细.受影响蓝图.length);
  s = 初始(); ID = 建成(s, 'signal'); s.聚落.建筑系统.远端绑定 = ['北站'];
  r = A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID });
  assert.equal(r.成功, false); assert.match(r.原因, /手动解绑/);
  s.聚落.建筑系统.远端绑定 = [];
  assert.equal(A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID }).成功, true);
});
test('合并退款超容时升级工程及人员原样保留，晶核单位独立检查', () => {
  let s = 初始(), ID = 建成(s, 'warehouse', 2);
  s = 下单(s, { 类型: '升级', 实例ID: ID, 人数: 2, 职业派工: { 空闲: 2 } });
  s.物资.库存.材.数量 = 400;
  const 原 = plain(s), r = A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID });
  assert.equal(r.成功, false); assert.deepEqual(r.新状态, 原); assert.deepEqual(s, 原);
  s = 初始(); ID = 建成(s, 'tower', 2);
  A.建筑入料(s, { 资源ID: '晶核', 名称: '晶核', 阶位: 2, 单位: '枚', 数量: 500 });
  const 核 = A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID });
  assert.equal(核.成功, false); assert.match(核.原因, /枚/);
});
test('拆除后不再跨日产出或保留设施镜像，未知目标拒绝', () => {
  const s = 初始(), ID = 建成(s, 'rain', 1, 2);
  A.同步建筑镜像(s);
  assert.ok(s.聚落.设施[ID]);
  const r = A.提交建筑操作(s, { 类型: '拆除', 实例ID: ID, 退款: [{ 数量: 999999 }] });
  assert.equal(r.成功, true, r.原因);
  assert.equal(r.新状态.聚落.设施[ID], undefined);
  assert.equal(读取聚落资源数量(r.新状态, '建材'), 132);
  const 后 = 跨日(r.新状态, 1);
  assert.equal(读取聚落资源数量(后, '水'), 0);
  assert.equal(A.提交建筑操作(后, { 类型: '拆除', 实例ID: ID }).成功, false);
});
test('12人日派4人三天，派6人两天；不改输入', () => {
  for (const [人数, 天] of [
    [4, 3],
    [6, 2],
  ]) {
    let s = 初始(),
      before = JSON.stringify(s);
    const r = A.提交建筑操作(s, { 类型: '建造', 蓝图ID: 'housing', 人数, 职业派工: { 空闲: 人数 } });
    assert.equal(JSON.stringify(s), before);
    assert.equal(r.成功, true, r.原因);
    s = r.新状态;
    for (let d = 1; d <= 天; d++) s = 跨日(s, d);
    assert.equal(Object.keys(s.聚落.建筑系统.工程).length, 0);
    assert.equal(Object.keys(s.聚落.建筑系统.实例).length, 1);
  }
});
test('未分类的旧建材缺量、错单位、个人库存均不可付款，完全原子', () => {
  for (const extra of [{ 数量: 11 }, { 单位: '根' }, { 归属: '玩家', 位置: '随身' }]) {
    const s = 初始();
    Object.assign(s.物资.库存.材, extra);
    const before = JSON.stringify(s);
    const r = A.提交建筑操作(s, { 类型: '建造', 蓝图ID: 'rain' });
    assert.equal(r.成功, false);
    assert.equal(JSON.stringify(s), before);
    assert.equal(JSON.stringify(r.新状态), before);
  }
});
test('前置、环境、科技和满级均被强校验', () => {
  const s = 初始();
  assert.equal(A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'fish' }).可执行, false);
  assert.equal(A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'power' }).可执行, false);
  const id = 建成(s, 'rain', 3);
  assert.equal(A.预览建筑操作(s, { 类型: '升级', 实例ID: id }).可执行, false);
  assert.equal(A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'spirit-farm' }).可执行, false);
});
test('工程暂停、复工、取消退款随进度减少，无重复退款', () => {
  let s = 下单(初始(), { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } });
  const id = Object.keys(s.聚落.建筑系统.工程)[0];
  s = 跨日(s, 1);
  s = 下单(s, { 类型: '暂停', 工程ID: id });
  s = 跨日(s, 2);
  assert.equal(s.聚落.建筑系统.工程[id].已完成人日, 3);
  const p = A.预览建筑操作(s, { 类型: '取消', 工程ID: id });
  assert.equal(p.退款[0].数量, 6);
  s = 下单(s, { 类型: '取消', 工程ID: id });
  assert.equal(A.提交建筑操作(s, { 类型: '取消', 工程ID: id }).成功, false);
});
test('运营与施工共用人口：超额提交拒绝，真实人口下降后运营优先收缩施工', () => {
  let s = 初始();
  s.聚落.总人口 = 5;
  s.聚落.分工 = {};
  建成(s, 'rain', 1, 2);
  s = 下单(s, { 类型: '建造', 蓝图ID: 'salvage', 人数: 3, 职业派工: { 空闲: 3 } });
  const 前 = structuredClone(s);
  assert.equal(A.提交建筑操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 空闲: 1 } }).成功, false);
  assert.deepEqual(s, 前);
  s.聚落.总人口 = 3;
  s = 跨日(s, 1);
  const 工 = Object.values(s.聚落.建筑系统.工程)[0];
  assert.equal(工.已完成人日, 1);
  assert.deepEqual(工.职业派工, { 空闲: 1 });
  assert.equal(工.投入人数, 1);
  const 水 = Object.values(s.物资.库存)
    .filter(x => x.资源ID === '水')
    .reduce((n, x) => n + x.数量, 0);
  assert.equal(水, 20);
  const r = A.结算建筑日(s, 1);
  assert.equal(JSON.stringify(r.新状态), JSON.stringify(s));
  assert.equal(A.结算建筑日(s, 3).错误, '须逐日结算');
});
test('开工日不倒算、竣工后才出现且默认未派驻', () => {
  let s = 下单(初始(), { 类型: '建造', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } });
  s = 跨日(s, 1);
  assert.equal(Object.keys(s.聚落.建筑系统.实例).length, 0);
  s = 跨日(s, 2);
  const it = Object.values(s.聚落.建筑系统.实例)[0];
  assert.equal(it.投入人手, 0);
  assert.deepEqual(it.职业派工, {});
  assert.equal(
    Object.values(s.物资.库存).some(x => x.资源ID === '水'),
    false,
  );
});
test('升级保留旧级运营，固定新等级，重复工单拒绝', () => {
  let s = 初始(),
    id = 建成(s, 'rain', 1, 2);
  s = 下单(s, { 类型: '升级', 实例ID: id, 人数: 3, 职业派工: { 空闲: 3 } });
  assert.equal(A.预览建筑操作(s, { 类型: '升级', 实例ID: id }).可执行, false);
  s = 跨日(s, 1);
  assert.equal(s.聚落.建筑系统.实例[id].等级, 1);
  for (let d = 2; d <= 4; d++) s = 跨日(s, d);
  assert.equal(s.聚落.建筑系统.实例[id].等级, 2);
});
test('耗材不足不会消耗部分物资或运行能力', () => {
  let s = 初始();
  建成(s, 'water', 1, 3);
  s = 跨日(s, 1);
  assert.equal(s.聚落.建筑系统.实例['现成-water'].运行状态, '缺耗材');
  assert.equal(
    Object.values(s.物资.库存).some(x => x.资源ID === '水'),
    false,
  );
});
test('操作ID重放不重复扣料建单', () => {
  let s = 初始(),
    a = { 类型: '建造', 蓝图ID: 'rain', 操作ID: '唯一' };
  s = 下单(s, a);
  const before = JSON.stringify(s);
  s = 下单(s, a);
  assert.equal(JSON.stringify(s), before);
});
test('批量独立工单，唯一建筑不许批量和重复', () => {
  let s = 下单(初始(), { 类型: '建造', 蓝图ID: 'rain', 数量: 3, 人数: 9, 职业派工: { 空闲: 9 } });
  assert.equal(Object.keys(s.聚落.建筑系统.工程).length, 3);
  assert.equal(
    Object.values(s.聚落.建筑系统.工程).reduce((n, x) => n + x.投入人数, 0),
    9,
  );
  assert.equal(A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'wall', 数量: 2 }).可执行, false);
});
test('已识别旧工程按原比例迁移且保留实际旧付款退款额', () => {
  const s = {
    世界: { 天数: 7 },
    聚落: {
      名称: '旧基地',
      总人口: 20,
      分工: {},
      设施: {},
      特殊建筑: {},
      建造队列: {
        雨水收集棚: { 类型: '雨水收集棚', 目标: '设施', 工期天数: 4, 已进行天数: 2, 投入人手: 99, 材料: '建材30份' },
      },
    },
    物资: { 库存: {} },
  };
  const r = A.迁移建筑旧档(s);
  assert.equal(r.成功, true);
  const 工 = Object.values(r.新状态.聚落.建筑系统.工程)[0];
  assert.equal(工.已完成人日, 3);
  assert.equal(工.总人日, 6);
  assert.equal(工.投入人数, 3);
  assert.equal(工.已付材料[0].数量, 30);
  assert.equal(A.预览建筑操作(r.新状态, { 类型: '取消', 工程ID: 工.ID }).退款[0].数量, 15);
  assert.equal(Object.keys(r.新状态.聚落.建筑系统.旧工程).length, 0);
});
test('基础容量按单位分栏，旧库存超量不删且新产出待领', () => {
  let s = 初始();
  s.物资.库存.材.数量 = 10000;
  建成(s, 'rain', 1, 2);
  s = 跨日(s, 1);
  assert.equal(s.物资.库存.材.数量, 10000);
  const 仓 = A.读取建筑仓储(s);
  assert.equal(仓.容量.份, 500);
  assert.equal(仓.已用.份, 10000);
  assert.equal(仓.待领[0].数量, 20);
  assert.equal(A.预览建筑操作(s, { 类型: '领取产出' }).可执行, false);
  s.物资.库存.材.数量 = 490;
  s = 下单(s, { 类型: '领取产出' });
  assert.equal(A.读取建筑仓储(s).已用.份, 500);
  assert.equal(A.读取建筑仓储(s).待领[0].数量, 10);
  assert.equal(A.读取建筑仓储(s).容量.件, 500);
});
test('公共仓扩容与待领领取不创造或删除资源', () => {
  let s = 初始();
  s.物资.库存.材.数量 = 500;
  建成(s, 'rain', 1, 2);
  s = 跨日(s, 1);
  建成(s, 'warehouse', 2);
  s = 下单(s, { 类型: '领取产出' });
  const 仓 = A.读取建筑仓储(s);
  assert.equal(仓.容量.份, 1400);
  assert.equal(仓.已用.份, 520);
  assert.equal(仓.待领.length, 0);
  assert.equal(A.提交建筑操作(s, { 类型: '领取产出' }).成功, false);
});
test('取消退款超容完整暂存而不丢失', () => {
  let s = 下单(初始(), { 类型: '建造', 蓝图ID: 'rain', 人数: 0 });
  const id = Object.keys(s.聚落.建筑系统.工程)[0];
  s.物资.库存.材.数量 = 500;
  s = 下单(s, { 类型: '取消', 工程ID: id });
  assert.equal(A.读取建筑仓储(s).待领[0].数量, 12);
  assert.equal(s.物资.库存.材.数量, 500);
});
test('批量派工按单元满员，施工批量设置总额不突破上限', () => {
  let s = 初始();
  建成(s, 'rain', 1, 0);
  s.聚落.建筑系统.实例.第二座 = { ...s.聚落.建筑系统.实例['现成-rain'], ID: '第二座' };
  s = 下单(s, { 类型: '批量派工', 蓝图ID: 'rain', 人数: 3, 职业派工: { 空闲: 3 } });
  assert.deepEqual(
    Object.values(s.聚落.建筑系统.实例)
      .map(x => x.投入人手)
      .sort(),
    [1, 2],
  );
  s = 下单(s, { 类型: '建造', 蓝图ID: 'rain', 数量: 2, 人数: 0 });
  s = 下单(s, { 类型: '批量施工派工', 蓝图ID: 'rain', 人数: 5, 职业派工: { 空闲: 5 } });
  assert.deepEqual(
    Object.values(s.聚落.建筑系统.工程)
      .map(x => x.投入人数)
      .sort(),
    [2, 3],
  );
  assert.equal(A.预览建筑操作(s, { 类型: '批量施工派工', 蓝图ID: 'rain', 人数: 7, 职业派工: { 空闲: 7 } }).可执行, false);
});
test('鉴定所在研究院后可建，传送仍然锁定', () => {
  const s = 初始();
  建成(s, 'research', 3);
  建成(s, 'power', 3);
  s.聚落.建筑系统.环境 = { 已发现遗迹: true, 已发现残阵: true };
  assert.equal(A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'identify' }).可执行, true);
  for (const id of ['teleport']) {
    const p = A.预览建筑操作(s, { 类型: '建造', 蓝图ID: id });
    assert.equal(p.可执行, false);
    assert.match(p.原因, /尚未开放/);
  }
});
test('正式职业均可施工但不重复占用，空闲只由人口减职业合计得出', () => {
  let s = 初始();
  s.聚落.总人口 = 10;
  s.聚落.分工 = { 战斗人员: 7, 工匠: 1, 空闲: 999 };
  const id = 建成(s, 'rain', 1, 2);
  s = 下单(s, { 类型: '建造', 蓝图ID: 'salvage', 人数: 3, 职业派工: { 战斗人员: 3 } });
  const p = A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 1, 职业派工: { 空闲: 1 } });
  assert.equal(p.可执行, false);
  assert.equal(p.劳动力.职业.空闲.总量, 2);
  assert.equal(p.劳动力.职业.空闲.可派, 0);
  s = 跨日(s, 1);
  assert.equal(s.聚落.建筑系统.实例[id].实际人手, 2);
  assert.equal(Object.values(s.聚落.建筑系统.工程)[0].已完成人日, 3);
});
test('灵田允许任一二级水源建筑，但仍须技术', () => {
  for (const id of ['rain', 'water']) {
    const s = 初始();
    建成(s, id, 2);
    assert.equal(A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'spirit-farm' }).可执行, false);
    s.聚落.建筑系统.已解锁.push('灵田');
    assert.equal(A.预览建筑操作(s, { 类型: '建造', 蓝图ID: 'spirit-farm' }).可执行, true);
  }
});
test('收支与日结共用产耗计算，预览不推进工程或改变输入', () => {
  const s = 初始();
  s.物资.库存.材.数量 = 0;
  s.物资.库存.油 = { 名称: '燃料', 单位: '份', 数量: 10, 位置: '仓库', 归属: '聚落' };
  s.物资.库存.粮 = { 名称: '存粮', 分类: '食物', 单位: '份', 数量: 30, 位置: '仓库', 归属: '聚落' };
  建成(s, 'power', 1, 2);
  建成(s, 'water', 1, 3);
  建成(s, 'housing', 2);
  const before = JSON.stringify(s),
    p = A.预览建筑收支(s, 10),
    r = A.结算建筑日(s, 1);
  assert.equal(JSON.stringify(s), before);
  const 水 = p.资源.find(x => x.资源ID === '水'),
    电 = p.资源.find(x => x.资源ID === '电力'),
    粮 = p.资源.find(x => x.资源ID === '食物');
  assert.equal(水.产出, 60);
  assert.equal(水.居民消耗, 10);
  assert.equal(水.净额, 50);
  assert.equal(电.运行耗材, 1);
  assert.equal(电.产出, 6);
  assert.equal(粮.可撑天数, 3);
  assert.equal(p.床位, 80);
  assert.equal(p.可撑天数, 3);
  assert.equal(r.收支账.水.产出, 水.产出);
  assert.equal(r.收支账.电力.运行耗材, 电.运行耗材);
  assert.ok(r.事实.some(x => x.includes('运行消耗燃料1份')));
});
test('收支待领不算可用，缺员基础产出不冒充实产', () => {
  let s = 初始();
  s.物资.库存.材.数量 = 1000;
  建成(s, 'rain', 1, 2);
  let p = A.预览建筑收支(s, 1);
  assert.equal(p.资源.find(x => x.资源ID === '水').入库, 0);
  assert.equal(p.资源.find(x => x.资源ID === '水').待领, 20);
  assert.equal(p.可撑天数, 0);
  s.聚落.建筑系统.实例['现成-rain'].投入人手 = 0;
  s.聚落.建筑系统.实例['现成-rain'].职业派工 = {};
  p = A.预览建筑收支(s, 1);
  assert.equal(p.资源.find(x => x.资源ID === '水').基础产出, 20);
  assert.equal(p.资源.find(x => x.资源ID === '水').产出, 0);
  assert.ok(p.停产.length);
});
test('经过真实Schema.parse的旧新建工程可迁移，已开放鉴定工程保留', () => {
  const s = Schema.parse({
    世界: { 天数: 7 },
    聚落: {
      名称: '旧营',
      建造队列: {
        雨水收集棚: {
          类型: '雨水收集棚',
          目标: '设施',
          操作: '新建',
          工期天数: 4,
          已进行天数: 2,
          投入人手: 3,
          材料: '建材30份',
        },
        遗物鉴定所: {
          类型: '遗物鉴定所',
          目标: '特殊建筑',
          操作: '新建',
          工期天数: 4,
          已进行天数: 2,
          投入人手: 3,
          材料: '建材30份',
        },
      },
    },
  });
  assert.equal(s.聚落.建造队列.雨水收集棚.操作, '新建');
  const r = A.迁移建筑旧档(s);
  assert.equal(Object.values(r.新状态.聚落.建筑系统.工程).length, 2);
  assert.equal(Object.values(r.新状态.聚落.建筑系统.工程)[0].已完成人日, 3);
  assert.ok(Object.values(r.新状态.聚落.建筑系统.工程).some(x => x.蓝图ID === 'identify'));
});
test('医院各级固定药品生产及电耗', () => {
  for (let l = 1; l <= 4; l++) {
    const c = A.建筑等级配置('hospital', l);
    assert.equal(c.产出.药品, 8 * l);
    assert.equal(c.日耗.电力, l);
    assert.equal(c.所需人手, 2 + l);
  }
});
test('迁移完整备份未知建筑、旧工单不重扣，重复迁移幂等', () => {
  const s = {
    世界: { 天数: 9 },
    聚落: {
      名称: '旧营',
      设施: {
        雨水收集棚: { 类型: '雨水收集棚', 等级: 1, 状态: '完好', 投入人手: 1 },
        未知: { 类型: '神殿', 等级: 99 },
      },
      特殊建筑: {},
      建造队列: { 施工: { 材料: '建材30', 工期天数: 3, 已进行天数: 1 } },
      防御工事: '木质围栏',
      工事耐久: 70,
    },
    物资: { 库存: {} },
  };
  const r = A.迁移建筑旧档(s);
  assert.equal(Object.keys(r.新状态.聚落.建筑系统.实例).length, 2);
  assert.ok(r.新状态.聚落.建筑系统.旧设施['设施/未知']);
  assert.ok(r.新状态.聚落.建筑系统.旧工程.施工);
  assert.deepEqual(plain(r.新状态.物资), s.物资);
  assert.equal(JSON.stringify(A.迁移建筑旧档(r.新状态).新状态), JSON.stringify(r.新状态));
});
test('分类材料按原始数量计入建材，燃料电力仍为各自专属资源', () => {
  const 五份 = ['木材 捆', '布料 匹', '兽皮 张', '玻璃 把', '塑料 件'].map(x => {
    const [名称, 单位] = x.split(' ');
    return { 名称, 单位, 分类: '材料', 数量: 1, 归属: '聚落', 位置: '仓库' };
  });
  assert.deepEqual(五份.map(资源归类), Array(5).fill('建材'));
  assert.equal(汇总库存(五份).建材, 5);
  const s = { 聚落: { 名称: '测试聚落' }, 物资: { 库存: Object.fromEntries(五份.map((物, 序) => [`材料_${序}`, 物])) } };
  assert.equal(读取聚落资源数量(s, '建材'), 5);
  assert.equal(扣除聚落资源(s, '建材', 5), 0);
  assert.ok(Object.values(s.物资.库存).every(x => x.数量 === 0));
  const 专用 = 汇总库存([
    { 名称: '燃料', 资源ID: '燃料', 分类: '材料', 单位: '份', 数量: 8 },
    { 名称: '供电', 资源ID: '电力', 分类: '材料', 单位: '桶', 数量: 9 },
  ]);
  assert.deepEqual({ 建材: 专用.建材, 燃料: 专用.燃料, 电力: 专用.电力 }, { 建材: 0, 燃料: 8, 电力: 9 });
});

test('经营手册按施工核料展示可用建材，机件只计实际入库部分', () => {
  const s=初始(), 库=s.物资.库存;
  库.材.数量=74;
  库.钉={...库.材,名称:'铁钉',分类:'材料',数量:17,单位:'枚'};
  库.油={...库.材,名称:'燃料',分类:'材料'};
  s.聚落.建筑系统.实例.坊={ID:'坊',蓝图ID:'workshop',名称:'工匠坊',等级:1,状态:'完好',职业派工:{工匠:3},投入人手:3};
  const 表=()=>A.预览建筑收支(s,20).可用建材;
  assert.equal(表().库存,91);
  assert.equal(表().净额,-2);
  assert.equal(A.预览建筑决策(s,{类型:'建造',蓝图ID:'rain',人数:0},20).库存变化[0].扣前,表().库存);
  库.箱={...库.材,名称:'箱子',单位:'件',数量:500};
  assert.equal(表().净额,-4);
  assert.equal(库.材.数量,74);
  assert.equal(A.预览建筑操作(s,{类型:'建造',蓝图ID:'rain',数量:10}).受限类别,'缺少物资');
  assert.equal(A.预览建筑操作(s,{类型:'建造',蓝图ID:'power'}).受限类别,'缺少前置');
});
