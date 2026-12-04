// @inline-module
import { 读取聚落人口 } from './聚落人数.ts'; // @inline

export const 职业名称列表 = ['女仆', '妓女', '陪酒女', '战斗人员', '食物收集', '工匠', '研究员', '医护'] as const;
export const 派工职业列表 = [...职业名称列表, '空闲'] as const;
export const 女性限定职业 = ['女仆', '妓女', '陪酒女'] as const;

type 职业记录 = Record<string, any>;
const 职业对象 = (值: unknown): 值 is 职业记录 => !!值 && typeof 值 === 'object' && !Array.isArray(值);
const 职业聚落 = (stat: 职业记录) => 职业对象(stat?.聚落) ? stat.聚落 : stat;
const 职业人数 = (值: unknown): number | undefined => {
  if (typeof 值 !== 'number' && (typeof 值 !== 'string' || !/^\d+$/.test(值.trim()))) return undefined;
  const 数 = Number(值);
  return Number.isSafeInteger(数) && 数 >= 0 && 数 <= 999999999 ? 数 : undefined;
};
const 职业合计 = (分工: Record<string, number>, 名单: readonly string[] = 职业名称列表) => 名单.reduce((数, 名) => 数 + (分工[名] ?? 0), 0);

// 最大余数法；稳定同余时以正式职业顺序优先，不因对象键序改变结果。
function 职业比例缩减(分工: Record<string, number>, 名单: readonly string[], 上限: number) {
  const 总数 = 职业合计(分工, 名单);
  if (总数 <= 上限) return;
  const 排序 = 名单.map((名, 序) => {
    const 积 = BigInt(分工[名] ?? 0) * BigInt(上限);
    const 整数 = Number(积 / BigInt(总数));
    分工[名] = 整数;
    return { 名, 序, 余: 积 % BigInt(总数), 整数 };
  });
  let 余位 = 上限 - 排序.reduce((数, 项) => 数 + 项.整数, 0);
  排序.sort((甲, 乙) => 甲.余 === 乙.余 ? 甲.序 - 乙.序 : 甲.余 > 乙.余 ? -1 : 1);
  for (const 项 of 排序) if (余位-- > 0) 分工[项.名]++;
}

/** 只读取正式键。原始记录即使超额或性别未确认，也不会在读取时被写坏。 */
export function 读取职业人口(stat: 职业记录): { 总人口: number; 分工: Record<string, number>; 女性已确认: boolean; 错误: string[] } {
  const 聚落 = 职业聚落(stat) ?? {};
  const 人口 = 读取聚落人口(聚落, stat?.开局?.待补全);
  const 女性已确认 = !!人口.分项;
  const 原 = 职业对象(聚落.分工) ? 聚落.分工 : {};
  const 错误: string[] = [];
  const 分工: Record<string, number> = {};
  for (const 名 of 职业名称列表) {
    分工[名] = 职业人数(原[名]) ?? 0;
    if (原[名] !== undefined && 职业人数(原[名]) === undefined) 错误.push(`${名}人数不是有效非负整数，暂不计入可用人口。`);
  }
  const 女性合计 = 职业合计(分工, 女性限定职业);
  if (!女性已确认) {
    if (女性合计) 错误.push('男女计数尚未确认，女性限定职业暂不可用；原分工记录已保留。');
    for (const 名 of 女性限定职业) 分工[名] = 0;
  } else if (女性合计 > 人口.分项!.女性人数) {
    错误.push(`女性限定职业合计 ${女性合计} 人，超过已确认女性 ${人口.分项!.女性人数} 人；有效职业池按比例缩减。`);
    职业比例缩减(分工, 女性限定职业, 人口.分项!.女性人数);
  }
  const 已分配 = 职业合计(分工);
  if (已分配 > 人口.总人口) {
    错误.push(`职业合计 ${已分配} 人，超过总人口 ${人口.总人口} 人；有效职业池按比例缩减。`);
    职业比例缩减(分工, 职业名称列表, 人口.总人口);
  }
  分工.空闲 = 人口.总人口 - 职业合计(分工);
  return { 总人口: 人口.总人口, 分工, 女性已确认, 错误 };
}

export function 校验职业分工(stat: 职业记录, 输入: Record<string, unknown>): { 分工: Record<string, number>; 已分配: number; 空闲: number } {
  if (!职业对象(输入)) throw Error('请填写有效的职业分工。');
  for (const 键 of Object.keys(输入)) if (!(派工职业列表 as readonly string[]).includes(键)) throw Error(`未知职业「${键}」，请先预览并确认职业迁移。`);
  const 聚落 = 职业聚落(stat) ?? {};
  const 人口 = 读取聚落人口(聚落, stat?.开局?.待补全);
  const 分工: Record<string, number> = {};
  for (const 名 of 职业名称列表) {
    const 值 = 输入[名] === undefined ? 0 : 输入[名];
    const 数 = 职业人数(值);
    if (数 === undefined) throw Error(`${名}人数须是 0–999999999 的整数。`);
    分工[名] = 数;
  }
  const 已分配 = 职业合计(分工);
  if (已分配 > 人口.总人口) throw Error(`已分配 ${已分配} 人，超过总人口 ${人口.总人口} 人。请减少职业人数。`);
  const 女性合计 = 职业合计(分工, 女性限定职业);
  if (女性合计 && !人口.分项) throw Error('请先确认男女人数，再分配女仆、妓女、陪酒女。');
  if (女性合计 > (人口.分项?.女性人数 ?? 0)) throw Error(`女性限定职业合计 ${女性合计} 人，超过已确认女性 ${人口.分项?.女性人数 ?? 0} 人。`);
  const 空闲 = 人口.总人口 - 已分配;
  分工.空闲 = 空闲;
  return { 分工, 已分配, 空闲 };
}

/** 实际人口下降后的修复入口；未知性别不清除原女性岗位记录。 */
export function 规范职业人口(stat: 职业记录): { 事实: string[] } {
  const 聚落 = 职业聚落(stat);
  if (!职业对象(聚落) || !职业对象(聚落.分工)) return { 事实: [] };
  const 读取 = 读取职业人口(stat);
  const 原 = 聚落.分工;
  const 事实: string[] = [];
  const 改动 = 职业名称列表.filter(名 => (读取.女性已确认 || !(女性限定职业 as readonly string[]).includes(名))
    && 职业人数(原[名]) !== undefined && 职业人数(原[名]) !== 读取.分工[名]);
  if (改动.length) {
    const 前 = JSON.parse(JSON.stringify(原));
    for (const 名 of 改动) 原[名] = 读取.分工[名];
    事实.push(...读取.错误.filter(项 => 项.includes('按比例缩减')));
    const 记录 = Array.isArray(聚落.职业人口调整记录) ? 聚落.职业人口调整记录 : [];
    记录.push({ 总人口: 读取.总人口, 男性人数: 聚落.男性人数, 女性人数: 聚落.女性人数, 调整前: 前, 调整后: { ...原 }, 事实: [...事实] });
    聚落.职业人口调整记录 = 记录;
  }
  原.空闲 = 读取.分工.空闲;
  return { 事实 };
}
