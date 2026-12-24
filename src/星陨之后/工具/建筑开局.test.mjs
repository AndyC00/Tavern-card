import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Schema } from '../schema.ts';
import { 开局补全明细, 读开局缺项 } from '../共用/开局补全.ts';
import { 预览建筑开局, 确认建筑开局 } from '../共用/建筑开局.ts';
import { 预览建筑收支, 提交建筑操作 } from '../共用/建筑引擎.ts';
import { 建筑等级配置, 获取建筑蓝图 } from '../共用/建筑目录.ts';
import { 结算建筑日, 登记建筑居民日账, 结算建筑民心, 读取建筑仓储 } from '../共用/建筑引擎.ts';
import { 扣除聚落资源, 读取聚落资源数量 } from '../共用/库存.ts';

for (const [人口, 粮, 水, 料, 药, 仓容, 补建] of [
  [120, 120, 140, 36, 6, 1000, 1],
  [900, 900, 1260, 60, 18, 5000, 1],
  [8000, 7960, 11060, 108, 80, 36900, 1],
  [60000, 60060, 84000, 240, 600, 266500, 2],
]) test(`标准开局 ${人口} 人：前五日有粮、七日有水，补岗和建设后自给`, () => {
  const 原 = 开局(人口);
  原.聚落.建筑开局草案.方案 = '标准';
  const 预 = 预览建筑开局(原, '标准');
  const 结果 = 确认建筑开局(原, '标准');
  assert.equal(结果.成功, true, 结果.原因);
  const 初 = 结果.新状态;
  assert.equal(确认建筑开局(初, '标准').成功, false);
  assert.equal(读取建筑仓储(初).容量.份, 仓容);
  assert.deepEqual(['食物', '水', '建材', '药品'].map(id => 读取聚落资源数量(初, id)), [粮, 水, 料, 药]);
  assert.deepEqual(预.收支, 预览建筑收支(初, 人口));
  const 操作 = (状态, 指令) => {
    const r = 提交建筑操作(状态, 指令);
    assert.equal(r.成功, true, r.原因);
    return r.新状态;
  };
  for (const 管理 of [false, true]) {
    let s = structuredClone(初);
    for (let 天 = 1; 天 <= (管理 ? 14 : 8); 天++) {
      if (管理 && 天 === 3) s = 操作(s, { 类型: '建造', 蓝图ID: 'gather', 数量: 补建, 职业派工: { 空闲: 3 * 补建 } });
      if (管理 && [3, 5].includes(天)) {
        for (const [蓝图ID, 职业] of [['gather', '食物收集'], ['rain', '空闲']]) {
          const 人数 = Object.values(s.聚落.建筑系统.实例).filter(x => x.蓝图ID === 蓝图ID)
            .reduce((sum, x) => sum + 建筑等级配置(蓝图ID, x.等级).所需人手, 0);
          if (职业 === '食物收集') s.聚落.分工.食物收集 = 人数;
          s = 操作(s, { 类型: '批量派工', 蓝图ID, 人数, 职业派工: { [职业]: 人数 } });
        }
      }
      const 日 = 90 + 天;
      s = 结算建筑日(s, 日).新状态;
      const 缺 = { 食物: 扣除聚落资源(s, '食物', 人口), 水: 扣除聚落资源(s, '水', 人口) };
      登记建筑居民日账(s, 日, 人口, 缺);
      结算建筑民心(s, 日, 缺);
      assert.equal(缺.食物 > 0, !管理 && 天 >= 6);
      assert.equal(缺.水 > 0, !管理 && 天 >= 8);
      assert.deepEqual(读取建筑仓储(s).待领, []);
      s.聚落.建筑系统.日账 = {};
    }
    if (管理) assert.equal(预览建筑收支(s, 人口).可撑天数, null);
  }
});

test('标准补给只补公共库存差额，不改随身物品，旧草案不能领取', () => {
  const s = 开局();
  assert.equal(确认建筑开局(s, '标准').成功, false);
  s.聚落.建筑开局草案.方案 = '标准';
  s.物资.库存.仓库_食物 = { 名称: '食物', 数量: 50, 单位: '份', 位置: '仓库', 归属: '聚落' };
  s.物资.库存.随身水 = { 名称: '水', 数量: 20, 单位: '份', 位置: '随身', 归属: '陆知行' };
  const 前 = structuredClone(s);
  const 结果 = 确认建筑开局(Schema.parse(s), '标准');
  assert.equal(结果.成功, true, 结果.原因);
  const 后 = Schema.parse(结果.新状态);
  assert.equal(读取聚落资源数量(后, '食物'), 120);
  assert.equal(读取聚落资源数量(后, '水'), 140);
  assert.equal(后.物资.库存.随身水.数量, 20);
  assert.equal(确认建筑开局(后, '标准').成功, false);
  assert.deepEqual(s, 前);
});

function 开局(人口 = 120) {
  return { 世界: { 天数: 90 }, 聚落: { 名称: '临江据点', 控制者: '议事会', 总人口: 人口, 民心: 60,
    防御工事: '木质围栏', 工事耐久: 73, 设施: {}, 特殊建筑: {}, 建造队列: {},
    建筑开局草案: { 说明: '饥荒；想修一座塔', 规模: '基地', 已确认: false } },
    物资: { 库存: { 空粮袋: { 名称: '食物', 数量: 0, 归属: '聚落', 位置: '仓库' } } } };
}

test('新旧开局待补均不给AI建筑、科技、工事及分工写入权', () => {
  assert.deepEqual(开局补全明细(['聚落：设施与人员分工', '聚落：按玩家描述建立特殊建筑——塔']), []);
  const 状态 = { 开局: { 已完成: true, 待补全明细: ['设施', '特殊建筑', '研究', '防御工事', '建筑系统', '分工', '控制者'].map(键 => ({ 路径: ['聚落', 键] })) } };
  assert.deepEqual(读开局缺项(状态).map(x => x.路径[1]), ['控制者']);
  const 源码 = readFileSync(new URL('../界面/开局页/生成开局状态.js', import.meta.url), 'utf8');
  assert.ok(!源码.includes('待.push(`聚落：按玩家描述建立特殊建筑'));
  assert.ok(源码.includes('聚落.建筑开局草案'));
});

test('旧档schema不凭空启用建筑系统，草案及引擎结构往返保留', () => {
  assert.equal(Schema.parse({}).聚落.建筑系统, undefined);
  const 初始 = 确认建筑开局(开局(), '基础').新状态;
  初始.聚落.建筑系统.待领产出 = { 水: { 资源ID: '水', 名称: '净水', 单位: '份', 数量: 23 } };
  const 已读 = Schema.parse(初始);
  assert.equal(已读.聚落.建筑系统.待领产出.水.数量, 23);
  assert.deepEqual(已读.聚落.建筑系统, Schema.parse(已读).聚落.建筑系统);
  assert.equal(已读.聚落.建筑开局草案.已确认, true);
  assert.equal(Object.keys(已读.聚落.建筑系统.实例).length, Object.keys(初始.聚落.建筑系统.实例).length);
});

test('基础存量只在确认时登记，不产生库存或特殊建筑，不能重复领取', () => {
  const 状态 = 开局(), 原 = structuredClone(状态);
  const 预览 = 预览建筑开局(状态);
  assert.equal(预览.可执行, true);
  assert.deepEqual(状态, 原);
  assert.ok(预览.说明.some(x => x.includes('饥荒')));
  const 结果 = 确认建筑开局(状态);
  assert.equal(结果.成功, true);
  assert.deepEqual(结果.新状态.物资, 状态.物资);
  assert.equal(结果.新状态.聚落.控制者, '议事会');
  assert.equal(结果.新状态.聚落.工事耐久, 73);
  assert.deepEqual(结果.新状态.聚落.特殊建筑, {});
  assert.equal(确认建筑开局(结果.新状态).成功, false);
});

test('饥荒可空白起步且不取消玩家原选工事，旧档不允许免费登记', () => {
  const 状态 = 开局();
  const 结果 = 确认建筑开局(状态, '空白');
  assert.equal(结果.成功, true);
  assert.equal(Object.keys(结果.新状态.聚落.建筑系统.实例).length, 1);
  assert.equal(结果.新状态.聚落.防御工事, '木质围栏');
  delete 状态.聚落.建筑开局草案;
  assert.equal(确认建筑开局(状态).成功, false);
});

test('从庇护所到城市的预览按人口扩容，满员需求不超过人口', () => {
  for (const 人口 of [120, 900, 8000, 60000]) {
    const 预览 = 预览建筑开局(开局(人口));
    assert.equal(预览.可执行, true);
    assert.ok(预览.人手 <= 人口);
    assert.ok(预览.项目.find(x => x.蓝图ID === 'rain').数量 > 0);
    assert.ok(预览.项目.find(x => x.蓝图ID === 'gather').数量 > 0);
  }
});

test('新开局仅通用设施从空闲派工，不能凭空创建食物收集或工匠', () => {
  const 状态 = 开局(), 前 = structuredClone(状态);
  const 预览 = 预览建筑开局(状态), 结果 = 确认建筑开局(状态);
  assert.equal(结果.成功, true, 结果.原因);
  assert.deepEqual(状态, 前);
  assert.equal(结果.新状态.聚落.建筑系统.版本, 2);
  assert.equal(结果.新状态.聚落.分工, undefined);
  for (const 项 of Object.values(结果.新状态.聚落.建筑系统.实例)) {
    const 人数 = 建筑等级配置(项.蓝图ID, 项.等级).所需人手;
    if (获取建筑蓝图(项.蓝图ID).允许职业 === '全部') {
      assert.equal(项.投入人手, 人数);
      assert.deepEqual(项.职业派工, 人数 ? { 空闲: 人数 } : {});
    } else {
      assert.equal(项.投入人手, 0);
      assert.deepEqual(项.职业派工, {});
    }
  }
  assert.equal(预览.收支.资源.find(x => x.资源ID === '食物').产出, 0);
  assert.ok(预览.收支.资源.find(x => x.资源ID === '水').产出 >= 120);
  assert.ok(预览.说明.some(x => x.includes('不会虚构')));
});

test('已确认职业也不代替开局后明确建筑派工，预览与确认结果一致', () => {
  const 状态 = 开局();
  状态.聚落.分工 = { 食物收集: 20, 工匠: 3 };
  const 预览 = 预览建筑开局(状态);
  let s = 确认建筑开局(状态).新状态;
  assert.deepEqual(s.聚落.分工, 状态.聚落.分工);
  assert.deepEqual(预览.收支, 预览建筑收支(s, 120));
  const gather = Object.values(s.聚落.建筑系统.实例).filter(x => x.蓝图ID === 'gather');
  assert.ok(gather.every(x => x.投入人手 === 0));
  const 人数 = gather.reduce((sum, x) => sum + 建筑等级配置(x.蓝图ID, x.等级).所需人手, 0);
  const 派 = 提交建筑操作(s, { 类型: '批量派工', 蓝图ID: 'gather', 人数, 职业派工: { 食物收集: 人数 } });
  assert.equal(派.成功, true, 派.原因); s = 派.新状态;
  assert.ok(预览建筑收支(s, 120).资源.find(x => x.资源ID === '食物').产出 >= 120);
});
