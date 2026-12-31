import { 建材数量文本, 物品展示资料 } from '../共用/物品规则.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { 可用建筑能力, 执行建筑能力 } from '../共用/建筑能力.ts';
import { 聚落库存, 汇总库存 } from '../共用/库存.ts';

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const transpile = path => ts.transpileModule(source(path), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const 当前世界场景 = s => ({ 在聚落: true, 地点: '青竹基地', 聚落: '青竹基地', ...s.测试场景 });
const { 修炼环境 } = new Function('可用建筑能力', '当前世界场景',
  `${transpile('脚本/结算/修炼判定.ts')}; return { 修炼环境 };`)(可用建筑能力, 当前世界场景);
const { 联系可达 } = new Function('可用建筑能力', '当前世界场景', '人物在场', '同场地点', '灾变已经发生',
  `${transpile('脚本/结算/通讯委托.ts')}; return { 联系可达 };`)(可用建筑能力, 当前世界场景, () => false, () => false, () => true);
const { 库存页 } = new Function('数值编辑属性', '物资所在场景', '聚落库存', '汇总库存', 'num', 'esc', '物资转移按钮', '建材数量文本', '物品展示资料', '物品操作按钮', '资源归类',
  `${source('界面/底部状态栏/页签视图.js')}; return { 库存页 };`)(
  (可编辑, 组) => 可编辑 ? ` data-edit="${组}"` : '', () => ({ 在基地: true }), 聚落库存, 汇总库存,
  (n, fallback = 0) => Number.isFinite(Number(n)) ? Number(n) : fallback, String, () => '', 建材数量文本, 物品展示资料, () => '', 物 => 物.分类 === '材料' ? '建材' : null);

function 状态(版本 = 2) {
  return { 开局: { 已完成: true }, 世界: { 天数: 20, 灵气浓度: '普通' }, 人物: {},
    聚落: { 名称: '青竹基地', 总人口: 20, 分工: { 工匠: 4, 研究员: 3 },
      特殊建筑: { 显示塔: { 类型: '修炼塔', 等级: 3, 状态: '完好', 效果: '修炼倍率+999' } },
      设施: { 显示信号塔: { 类型: '灵能塔', 等级: 3, 状态: '完好' } },
      建筑系统: { 版本, 实例: {
        塔: { ID: '塔', 蓝图ID: 'tower', 名称: '可信塔', 等级: 2, 状态: '完好', 职业派工: {} },
        信号: { ID: '信号', 蓝图ID: 'signal', 名称: '灵能塔', 等级: 1, 状态: '完好',
          职业派工: { 工匠: 2 }, 实际职业人手: { 工匠: 2 }, 运行日: 20, 运行状态: '运行' },
        研究: { ID: '研究', 蓝图ID: 'research', 名称: '研究院', 等级: 1, 状态: '完好',
          职业派工: { 研究员: 3 }, 实际职业人手: { 研究员: 3 }, 运行日: 20, 运行状态: '运行' },
      }, 工程: {}, 研究点: 120, 已解锁: [], 远端绑定: ['远城', '港口'] } },
    通讯: { 设备: '低级手环', 灵能塔覆盖: true,
      联系人: { 甲: { 所在: '远城', 方式: '低级手环', 已确认覆盖: true }, 乙: { 所在: '港口', 方式: '灵能塔', 已确认覆盖: true } } },
    物资: { 库存: { 公材: { 名称: '建材', 数量: 10, 归属: '聚落', 位置: '仓库' } } } };
}

test('v1待迁移冻结能力，旧运行日、兼容显示表与研究点均不能绕过', () => {
  const s = 状态(1), before = structuredClone(s);
  for (const 能力 of ['修炼倍率', '远端联系', '研究点']) assert.deepEqual(可用建筑能力(s, 能力), []);
  for (const 操作 of [{ 类型: '研究', 目标: '修炼室' }, { 类型: '绑定远端', 目标: '远城' }]) {
    const 结果 = 执行建筑能力(s, 操作, { 在基地: true });
    assert.equal(结果.成功, false);
    assert.match(结果.原因, /迁移/);
  }
  const 修炼 = 修炼环境(s, '显示塔');
  assert.equal(修炼.倍率, 1);
  assert.equal(修炼.名称, '普通');
  assert.equal(修炼.缺失, true);
  assert.deepEqual(修炼.建筑, []);
  assert.equal(联系可达(s, '甲').可联系, false);
  assert.deepEqual(s, before);
});

test('没有可信v2实例时，兼容修炼塔和全局覆盖标记不能冒充本地建筑能力', () => {
  const s = 状态();
  delete s.聚落.建筑系统;
  assert.equal(修炼环境(s, '显示塔').缺失, true);
  assert.equal(联系可达(s, '甲').可联系, false);
  s.聚落.建筑系统 = { 版本: 2, 实例: {} };
  assert.equal(修炼环境(s, '显示塔').缺失, true);
  assert.equal(联系可达(s, '甲').可联系, false);
});

test('仅改成v2但未完成实例或工程职业明细迁移时，全部建筑服务仍冻结', () => {
  const s = 状态();
  delete s.聚落.建筑系统.实例.信号.职业派工;
  assert.deepEqual(可用建筑能力(s, '修炼倍率'), []);
  assert.equal(联系可达(s, '甲').可联系, false);
  assert.equal(执行建筑能力(s, { 类型: '研究', 目标: '修炼室' }, { 在基地: true }).成功, false);
  s.聚落.建筑系统.实例.信号.职业派工 = { 工匠: 2 };
  s.聚落.建筑系统.工程.旧明细 = { ID: '旧明细', 蓝图ID: 'rain' };
  assert.deepEqual(可用建筑能力(s, '修炼倍率'), []);
  s.聚落.建筑系统.工程.旧明细.职业派工 = {};
  assert.equal(可用建筑能力(s, '修炼倍率').length, 1);
});

test('v2修炼按可信蓝图加成，设施损坏、暂停或外出都不能借用', () => {
  const s = 状态();
  assert.ok(Math.abs(修炼环境(s, '塔').倍率 - 2.4) < 1e-10);
  assert.equal(修炼环境(s, '显示塔').缺失, true);
  for (const 状态 of ['损坏', '暂停']) {
    s.聚落.建筑系统.实例.塔.状态 = 状态;
    assert.equal(修炼环境(s, '塔').缺失, true);
  }
  s.聚落.建筑系统.实例.塔.状态 = '完好';
  s.测试场景 = { 在聚落: false, 地点: '荒野' };
  assert.equal(修炼环境(s, '塔').缺失, true);
});

test('v2运营服务只承认当日真实运行，人员与耗材失败不能用昨日记录续供', () => {
  const s = 状态();
  assert.equal(联系可达(s, '甲').可联系, true);
  assert.equal(可用建筑能力(s, '研究点').length, 1);
  assert.equal(执行建筑能力(s, { 类型: '研究', 目标: '修炼室' }, { 在基地: true }).成功, true);
  for (const 运行状态 of ['缺员', '缺耗材', '暂停', '损坏']) {
    s.聚落.建筑系统.实例.信号.运行状态 = 运行状态;
    s.聚落.建筑系统.实例.研究.运行状态 = 运行状态;
    assert.equal(联系可达(s, '甲').可联系, false, 运行状态);
    assert.deepEqual(可用建筑能力(s, '研究点'), []);
    assert.equal(执行建筑能力(s, { 类型: '研究', 目标: '修炼室' }, { 在基地: true }).成功, false);
  }
  s.聚落.建筑系统.实例.信号.运行状态 = '运行';
  s.世界.天数++;
  assert.equal(联系可达(s, '甲').可联系, false);
  delete s.世界.天数;
  delete s.聚落.建筑系统.实例.信号.运行日;
  assert.deepEqual(可用建筑能力(s, '远端联系'), []);
});

test('当前派工须合法且人口池足额，历史实到快照不能给释放或新职业免费服务', () => {
  const 情形 = [
    s => { s.聚落.建筑系统.实例.信号.职业派工 = {}; },
    s => { s.聚落.建筑系统.实例.信号.职业派工 = { 战斗人员: 2 }; },
    s => { s.聚落.建筑系统.实例.信号.职业派工 = { 工匠: 1.5 }; },
    s => { s.聚落.建筑系统.实例.信号.实际职业人手 = {}; },
    s => { s.聚落.分工.工匠 = 1; },
    s => { s.聚落.建筑系统.实例.信号.职业派工 = { 研究员: 2 }; },
    s => { s.聚落.建筑系统.工程.占用 = { ID: '占用', 蓝图ID: 'rain', 状态: '暂停', 职业派工: { 工匠: 3 } }; },
  ];
  for (const 修改 of 情形) {
    const s = 状态();
    修改(s);
    const before = structuredClone(s);
    assert.deepEqual(可用建筑能力(s, '远端联系'), []);
    assert.equal(联系可达(s, '甲').可联系, false);
    assert.deepEqual(s, before);
  }
  const s = 状态(), 实到快照 = structuredClone(s.聚落.建筑系统.实例.信号.实际职业人手);
  s.聚落.建筑系统.实例.信号.职业派工 = {};
  assert.equal(联系可达(s, '甲').可联系, false);
  s.聚落.建筑系统.实例.信号.职业派工 = { 工匠: 1 };
  assert.equal(联系可达(s, '甲').可联系, true);
  assert.deepEqual(s.聚落.建筑系统.实例.信号.实际职业人手, 实到快照);
});

test('远端绑定受当天服务上限约束，保留绑定不代表停产或降级仍能联系', () => {
  const s = 状态();
  assert.equal(联系可达(s, '甲').可联系, true);
  assert.equal(联系可达(s, '乙').可联系, false);
  s.聚落.建筑系统.实例.信号.等级 = 2;
  assert.equal(联系可达(s, '乙').可联系, true);
  s.聚落.建筑系统.实例.信号.状态 = '暂停';
  assert.equal(联系可达(s, '甲').可联系, false);
  assert.equal(联系可达(s, '乙').可联系, false);
});

test('迁移冻结不误禁非建筑设备或聚落外已确认的外部通信覆盖', () => {
  const s = 状态(1);
  s.通讯.设备 = '高级手环';
  assert.equal(联系可达(s, '甲').可联系, true);
  s.通讯.设备 = '低级手环';
  s.测试场景 = { 在聚落: false, 地点: '外部城镇' };
  assert.equal(联系可达(s, '甲').可联系, true);
  s.通讯.灵能塔覆盖 = false;
  assert.equal(联系可达(s, '甲').可联系, false);
});

for (const 版本 of [1, 2]) test(`v${版本}公共仓UI禁止直接编辑数量，人口正常编辑且版本提示一致`, () => {
  const html = 库存页(状态(版本), true);
  assert.doesNotMatch(html, /data-edit="仓库数量"/);
  assert.match(html, /data-edit="人口"/);
  assert.match(html, /公共库存由可信操作结算/);
  assert.equal(html.includes('职业与建筑派工待迁移'), 版本 === 1);
});
