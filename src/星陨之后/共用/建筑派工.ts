// @inline-module
// @ts-nocheck
import { 派工职业列表, 读取职业人口 } from './职业.ts'; // @inline
import { 获取建筑蓝图, 建筑等级配置 } from './建筑目录.ts'; // @inline
import { 预览职业迁移 } from './职业迁移.ts'; // @inline

export function 建筑派工合计(表 = {}) {
  return 派工职业列表.reduce((和, 职业) => 和 + (Number.isSafeInteger(表?.[职业]) && 表[职业] > 0 ? 表[职业] : 0), 0);
}
export function 建筑派工输入(表, 人数) {
  if (表 === undefined) {
    if (人数 === 0 || 人数 === undefined) return {};
    throw Error('请按职业填写派工明细，不能仅提交总人数。');
  }
  if (!表 || typeof 表 !== 'object' || Array.isArray(表)) throw Error('职业派工明细无效。');
  const 新 = {};
  for (const [职业, 数] of Object.entries(表)) {
    if (!派工职业列表.includes(职业)) throw Error(`未知派工职业：${职业}`);
    if (!Number.isSafeInteger(数) || 数 < 0) throw Error(`${职业}派工人数须为非负整数。`);
    if (数) 新[职业] = 数;
  }
  const 总数 = 建筑派工合计(新);
  if (!Number.isSafeInteger(总数)) throw Error('派工总人数超出范围。');
  if (人数 !== undefined && 人数 !== 总数) throw Error('派工总人数与职业明细不一致。');
  return 新;
}
export function 建筑允许职业(ID, 施工 = false) {
  const 蓝图 = 获取建筑蓝图(ID);
  if (!蓝图) return [];
  return 施工 || 蓝图.允许职业 === '全部' ? [...派工职业列表] : [...(蓝图.允许职业 ?? [])];
}
export function 读取建筑职业账(stat, 排除 = {}) {
  const 人口 = 读取职业人口(stat), 系 = stat.聚落?.建筑系统;
  const 职业 = Object.fromEntries(派工职业列表.map(键 => [键, { 总量: 人口.分工[键] ?? 0, 运营占用: 0, 施工占用: 0, 可派: 0 }]));
  // 损坏、暂停、断供都保留岗位；只有明确释放或取消才归还。
  for (const [表, 字段, 排除键] of [['实例', '运营占用', '排除实例'], ['工程', '施工占用', '排除工程']])
    for (const 项 of Object.values(系?.[表] ?? {})) {
      if ((排除[排除键] ?? []).includes(项.ID)) continue;
      for (const 键 of 派工职业列表) 职业[键][字段] += 建筑派工合计({ [键]: 项.职业派工?.[键] });
    }
  for (const 项 of Object.values(职业)) 项.可派 = Math.max(0, 项.总量 - 项.运营占用 - 项.施工占用);
  const 合计 = 字段 => Object.values(职业).reduce((和, 项) => 和 + 项[字段], 0);
  return { 总人口: 人口.总人口, 独立岗位人数: 0, 可用人数: 合计('总量'),
    运营已派人数: 合计('运营占用'), 施工已派人数: 合计('施工占用'), 施工可用人数: 合计('可派'),
    女性已确认: 人口.女性已确认, 错误: 人口.错误, 职业 };
}
export function 校验建筑职业派工(stat, 明细, 选项) {
  const 表 = 建筑派工输入(明细), 允许 = 建筑允许职业(选项.蓝图ID, 选项.施工),
    账 = 读取建筑职业账(stat, 选项), 总数 = 建筑派工合计(表);
  if (总数 && 获取建筑蓝图(选项.蓝图ID)?.锁定原因) throw Error('该建筑尚未开放，不能派工。');
  if (总数 > 选项.上限) throw Error(`派工人数不得超过${选项.上限}人。`);
  for (const [职业, 人数] of Object.entries(表)) {
    if (!允许.includes(职业)) throw Error(`${获取建筑蓝图(选项.蓝图ID)?.名称 ?? '建筑'}不允许${职业}运营。`);
    if (人数 > 账.职业[职业].可派) throw Error(`${职业}可派${账.职业[职业].可派}人，不足${人数}人；请先释放已有岗位。`);
  }
  return 表;
}
export function 分取建筑职业派工(余额, 上限, 顺序 = 派工职业列表) {
  const 表 = {};
  for (const 职业 of 顺序) {
    const 数 = Math.min(余额[职业] ?? 0, 上限);
    if (数) { 表[职业] = 数; 余额[职业] -= 数; 上限 -= 数; }
  }
  return 表;
}
export function 建筑运营顺序(a, b) {
  const 顺序 = ID => ID === 'fuel' ? 0 : ID === 'power' ? 1 : ID === 'rain' || ID === 'water' ? 2 : 3;
  return 顺序(a.蓝图ID) - 顺序(b.蓝图ID) || a.ID.localeCompare(b.ID);
}
/** 人口真实变化后收缩预留，不增派、不改变职业人口。运营先于施工。 */
export function 收缩建筑职业派工(stat) {
  const 系 = stat.聚落?.建筑系统, 事实 = [];
  // 未确认迁移时不能补空明细/清旧键，否则会抹掉迁移依据并使下一次检测误判已完成。
  if (!系 || 系.版本 !== 2 || 预览职业迁移(stat).需要迁移
    || [...Object.values(系.实例 ?? {}), ...Object.values(系.工程 ?? {})].some(x => x.职业派工 === undefined)) return { 事实 };
  const 余额 = { ...读取职业人口(stat).分工 };
  for (const 表名 of ['实例', '工程']) {
    const 施工 = 表名 === '工程';
    const 列 = Object.values(系[表名] ?? {}).sort(施工 ? (a, b) => a.优先级 - b.优先级 || a.ID.localeCompare(b.ID) : 建筑运营顺序);
    for (const 项 of 列) {
      const 原 = 项.职业派工 ?? {}, 新 = {}, 允许 = 建筑允许职业(项.蓝图ID, 施工),
        配 = 建筑等级配置(项.蓝图ID, 施工 ? 项.目标等级 : 项.等级);
      let 上限 = 获取建筑蓝图(项.蓝图ID)?.锁定原因 ? 0 : 施工 ? (项.最大施工人数 ?? 0) : (配?.所需人手 ?? 0);
      for (const 职业 of 派工职业列表) {
        const 需求 = Number.isSafeInteger(原[职业]) ? Math.max(0, 原[职业]) : 0;
        const 数 = 允许.includes(职业) ? Math.min(需求, 余额[职业] ?? 0, 上限) : 0;
        if (数) { 新[职业] = 数; 余额[职业] -= 数; 上限 -= 数; }
      }
      if (JSON.stringify(原) !== JSON.stringify(新)) {
        事实.push(`${项.名称 ?? 项.ID}职业派工由${建筑派工合计(原)}人调整为${建筑派工合计(新)}人。`);
        项.派工调整前 = JSON.parse(JSON.stringify(原));
      }
      项.职业派工 = 新;
      项[施工 ? '投入人数' : '投入人手'] = 建筑派工合计(新);
    }
  }
  return { 事实 };
}
