// Deterministic local simulation, not native-client or player acceptance evidence.
import { pathToFileURL } from 'node:url';
import { 确认建筑开局 } from '../../src/星陨之后/共用/建筑开局.ts';
import { 结算建筑日, 登记建筑居民日账, 提交建筑操作 } from '../../src/星陨之后/共用/建筑引擎.ts';
import { 是聚落库存 } from '../../src/星陨之后/共用/库存.ts';

export function simulateEconomy(population, days = 14, managed = false) {
  let state = 确认建筑开局({ 全局: { 当前路线: '陆知行' }, 世界: { 天数: 90 },
    聚落: { 名称: '经济模拟据点', 控制者: '陆知行', 总人口: population, 民心: 60, 分工: {},
      设施: {}, 特殊建筑: {}, 建造队列: {}, 建筑开局草案: { 已确认: false } },
    物资: { 库存: {} } }, '基础').新状态;
  const buildings = Object.keys(state.聚落.建筑系统.实例).length;
  const results = [];
  const actions = [];
  for (let offset = 1; offset <= days; offset++) {
    const day = 90 + offset;
    state = 结算建筑日(state, day).新状态;
    const shortage = {};
    for (const resource of ['食物', '水']) {
      let left = population;
      for (const [key, item] of Object.entries(state.物资.库存).sort(([a], [b]) => a.localeCompare(b))) {
        if (!是聚落库存(state, key, item) || item.资源ID !== resource || item.单位 !== '份') continue;
        const amount = Math.min(left, item.数量); item.数量 -= amount; left -= amount;
      }
      shortage[resource] = left;
    }
    登记建筑居民日账(state, day, population, shortage);
    const morale = state.聚落.民心;
    state.聚落.民心 = shortage.食物 || shortage.水 ? Math.max(0, morale - 5) : Math.min(70, morale + 1);
    // Explicit QA player actions, not an automatic warehouse feature in the game.
    // These spend actual accumulated materials and use the ordinary work-order calculator.
    const pendingWarehouse = Object.values(state.聚落.建筑系统.工程).some(project => project.蓝图ID === 'warehouse');
    const expansion = managed && !pendingWarehouse ? ({ 900: 1, 8000: 4 }[population] ?? 0) : 0;
    if (expansion) {
      const order = 提交建筑操作(state, { 类型: '建造', 蓝图ID: 'warehouse', 数量: expansion, 人数: expansion * 6 });
      if (order.成功) { state = order.新状态; actions.push({ 天数: day, 动作: `用建材${expansion * 24}份建设公共仓Ⅰ×${expansion}，每座6人施工` }); }
    }
    const ledger = state.聚落.建筑系统.日账[day];
    results.push({ 天数: day, 民心: state.聚落.民心, 资源: ledger.资源,
      运营人数: ledger.运营.reduce((total, item) => total + item.人手, 0),
      停产单元: ledger.运营.filter(item => item.状态 !== '运行').length });
  }
  return { 人口: population, 模拟日数: days, 初始设施数: buildings,
    初始库存: '空库存；不自动领取待领物资；无外部事件', 管理方案: managed ? '明示玩家付费扩仓' : '全程不做管理操作', 操作: actions,
    短缺: results.reduce((total, result) => {
      for (const resource of ['食物', '水']) total[resource] += result.资源[resource].短缺 ?? 0;
      return total;
    }, { 食物: 0, 水: 0 }),
    期末民心: state.聚落.民心,
    期末待领: Object.values(state.聚落.建筑系统.待领产出), 每日: results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const population of [120, 900, 8000, 60000]) for (const managed of [false, true]) {
    const result = simulateEconomy(population, 14, managed);
    console.log(JSON.stringify(result));
  }
}
