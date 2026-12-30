import assert from 'node:assert/strict';
import test from 'node:test';
import { Schema } from '../schema.ts';
import { 处理AI基地开局 } from '../共用/AI基地开局.ts';
import { 预览建筑开局 } from '../共用/建筑开局.ts';
import { 读取聚落资源数量 } from '../共用/库存.ts';

import { 基地开局生成提示 } from '../共用/AI基地提示.ts';

const 起局 = () => Schema.parse({ 世界: { 天数: 400 }, 开局: { 已完成: true, AI基地生成: '待生成' },
  聚落: { 名称: '工业园', 总人口: 120, 防御工事: '木质围栏', 建筑开局草案: { 说明: '缺粮', 已确认: false } } });
const 配置 = () => ({ 建筑: [{ 蓝图ID: 'warehouse', 等级: 1, 数量: 1 }], 公共物资: [{ 资源ID: '建材', 数量: 600 }] });

test('整份入账、零派工、保留工事及个人背包，schema往返且不能重领', () => {
  const 前 = 起局();
  前.物资.库存.个人 = { 名称: '水', 数量: 2, 归属: '陆知行', 位置: '随身' };
  const 原 = structuredClone(前), r = 处理AI基地开局(前, 前, 配置());
  assert.deepEqual(前, 原);
  assert.equal(r.新状态.开局.AI基地生成, '成功');
  assert.equal(读取聚落资源数量(r.新状态, '建材'), 600);
  assert.deepEqual(r.新状态.物资.库存.个人, 前.物资.库存.个人);
  assert.equal(Object.values(r.新状态.聚落.建筑系统.实例).filter(x => x.蓝图ID === 'wall').length, 1);
  assert.ok(Object.values(r.新状态.聚落.建筑系统.实例).every(x => x.投入人手 === 0 && !Object.keys(x.职业派工).length));
  const 已 = Schema.parse(r.新状态);
  assert.equal(已.开局.AI基地生成, '成功');
  assert.equal(处理AI基地开局(已, 已, 配置()).已处理, false);
});

for (const [名称, 反馈] of [
  ['漏交', undefined], ['缺清单', { 建筑: [] }],
  ['非法蓝图', { 建筑: [{ 蓝图ID: '__proto__', 等级: 1, 数量: 1 }], 公共物资: [] }],
  ['非法等级', { 建筑: [{ 蓝图ID: 'gather', 等级: 99, 数量: 1 }], 公共物资: [] }],
  ['缺前置', { 建筑: [{ 蓝图ID: 'water', 等级: 1, 数量: 1 }], 公共物资: [] }],
  ['缺环境', { 建筑: [{ 蓝图ID: 'fish', 等级: 1, 数量: 1 }], 公共物资: [] }],
  ['超仓容', { 建筑: [], 公共物资: [{ 资源ID: '食物', 数量: 501 }] }],
  ['同单位合计超容', { 建筑: [], 公共物资: [{ 资源ID: '食物', 数量: 300 }, { 资源ID: '水', 数量: 300 }] }],
  ['非法资源', { 建筑: [], 公共物资: [{ 资源ID: '未知', 数量: 1 }] }],
  ['晶核缺阶位', { 建筑: [], 公共物资: [{ 资源ID: '晶核', 数量: 1 }] }],
]) test(`${名称}整份拒绝且保留手动方案`, () => {
  const 前 = 起局(), r = 处理AI基地开局(前, 前, 反馈);
  assert.equal(r.新状态.开局.AI基地生成, '失败');
  assert.equal(r.新状态.聚落.建筑系统, undefined);
  assert.deepEqual(r.新状态.物资, 前.物资);
  assert.equal(预览建筑开局(r.新状态).可执行, true);
  assert.equal(处理AI基地开局(r.新状态, r.新状态, 配置()).已处理, false);
});

test('同批前置不依赖提交顺序，空配置与各单位独立容量可用', () => {
  const 前 = 起局();
  const r = 处理AI基地开局(前, 前, { 建筑: [
    { 蓝图ID: 'water', 等级: 1, 数量: 1 }, { 蓝图ID: 'power', 等级: 1, 数量: 1 },
    { 蓝图ID: 'salvage', 等级: 1, 数量: 1 }, { 蓝图ID: 'rain', 等级: 1, 数量: 1 },
  ], 公共物资: [] });
  assert.equal(r.新状态.开局.AI基地生成, '成功', r.报告);
  assert.equal(处理AI基地开局(前, 前, { 建筑: [], 公共物资: [] }).新状态.开局.AI基地生成, '成功');
  assert.equal(处理AI基地开局(前, 前, { 建筑: [], 公共物资: [
    { 资源ID: '食物', 数量: 500 }, { 资源ID: '晶核', 阶位: 11, 数量: 500 },
  ] }).新状态.开局.AI基地生成, '成功');
});

test('旧局、首轮后与已手动确认无发放入口，提示明确物资优先', () => {
  const 前 = 起局();
  delete 前.开局.AI基地生成;
  assert.equal(处理AI基地开局(前, 前, 配置()).已处理, false);
  前.开局.AI基地生成 = '待生成'; 前.开局.已结算首轮 = true;
  assert.equal(处理AI基地开局(前, 前, 配置()).已处理, false);
  前.开局.已结算首轮 = false; 前.聚落.建筑开局草案.已确认 = true;
  assert.equal(处理AI基地开局(前, 前, 配置()).新状态.聚落.建筑系统, undefined);
  assert.match(基地开局生成提示(前), /明确填写的公共物资优先/);
});
