import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { sourceBundle } from './source-bundle.mjs';

test('browser fixture loader preserves recursive profession imports and renamed dispatch exports', async () => {
  const context = { structuredClone };
  runInNewContext(await sourceBundle(['共用/建筑目录.ts', '共用/建筑引擎.ts']), context);
  const state = context.初始化建筑系统({ 世界: { 天数: 0 }, 聚落: { 名称: '测试据点', 总人口: 20, 分工: {} },
    物资: { 库存: { 材料: { 名称: '建材', 数量: 120, 单位: '份', 归属: '聚落', 位置: '仓库' } } } });
  assert.equal(context.建筑蓝图表.length, 25);
  assert.equal(state.聚落.建筑系统.版本, 2);
  const result = context.提交建筑操作(state, { 类型: '建造', 蓝图ID: 'rain', 数量: 2, 人数: 6, 职业派工: { 空闲: 6 } });
  assert.equal(result.成功, true, result.原因);
  assert.deepEqual(JSON.parse(JSON.stringify(Object.values(result.新状态.聚落.建筑系统.工程).map(item => item.职业派工))), [{ 空闲: 3 }, { 空闲: 3 }]);
  assert.equal(context.收缩建筑职业派工(result.新状态).事实.length, 0);
  assert.equal(context.预览建筑操作(result.新状态, { 类型: '建造', 蓝图ID: 'rain', 人数: 15, 职业派工: { 空闲: 15 } }).可执行, false);
  assert.equal(state.物资.库存.材料.数量, 120);
});

test('browser fixture loader evaluates building UI and actual service in module scopes', async () => {
  const context = {};
  runInNewContext(await sourceBundle(['共用/建筑界面.ts', '脚本/结算/建筑服务.ts'],
    (source, url) => source + (decodeURIComponent(url.pathname).endsWith('/建筑服务.ts') ? '\nexport { 查看建筑, 预览建筑 };' : '')), context);
  assert.equal(typeof context.创建建筑界面, 'function');
  assert.equal(typeof context.查看建筑, 'function');
  assert.equal(typeof context.预览建筑, 'function');
});
