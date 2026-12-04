// @inline-module
import { 职业名称列表, 派工职业列表, 读取职业人口 } from './职业.ts'; // @inline

type 职业迁移记录 = Record<string, any>;
// 旧职业名只在一次性迁移边界出现，运行时不能把它们当作正式人口池。
const 职业旧键映射 = { 采集: '女仆', 狩猎: '妓女', 巡逻: '陪酒女', 守卫: '战斗人员', 农夫: '食物收集' } as const;
const 职业迁移对象 = (值: unknown): 值 is 职业迁移记录 => !!值 && typeof 值 === 'object' && !Array.isArray(值);
const 职业迁移复制 = <T>(值: T): T => JSON.parse(JSON.stringify(值));
const 职业迁移聚落 = (stat: 职业迁移记录) => 职业迁移对象(stat?.聚落) ? stat.聚落 : stat;
function 职业映射分工(原: 职业迁移记录) {
  const 新 = { ...原 };
  for (const [旧, 名] of Object.entries(职业旧键映射)) {
    if (Object.hasOwn(原, 旧) && !Object.hasOwn(原, 名)) 新[名] = 原[旧];
    delete 新[旧];
  }
  return 新;
}
function 职业迁移条目(聚落: 职业迁移记录) {
  return [
    ...Object.entries(聚落.设施 ?? {}).map(([ID, 值]) => ({ 类型: '设施', ID, 值 })),
    ...Object.entries(聚落.建造队列 ?? {}).map(([ID, 值]) => ({ 类型: '建造队列', ID, 值 })),
    ...Object.entries(聚落.建筑系统?.实例 ?? {}).map(([ID, 值]) => ({ 类型: '实例', ID, 值 })),
    ...Object.entries(聚落.建筑系统?.工程 ?? {}).map(([ID, 值]) => ({ 类型: '工程', ID, 值 })),
  ].filter(项 => 职业迁移对象(项.值)) as { 类型: string; ID: string; 值: 职业迁移记录 }[];
}
export function 预览职业迁移(stat: 职业迁移记录) {
  const 聚落 = 职业迁移聚落(stat) ?? {};
  const 原 = 职业迁移对象(聚落.分工) ? 聚落.分工 : {};
  const 警告: string[] = [];
  const 职业改名 = Object.entries(职业旧键映射).filter(([旧]) => Object.hasOwn(原, 旧))
    .map(([旧名, 新名]) => ({ 旧名, 新名, 人数: 原[旧名], 采用人数: Object.hasOwn(原, 新名) ? 原[新名] : 原[旧名] }));
  for (const 项 of 职业改名) if (Object.hasOwn(原, 项.新名)) 警告.push(`${项.旧名}与${项.新名}并存：保留新键 ${String(项.采用人数)} 人，不相加；旧值 ${String(项.人数)} 已备份。`);
  const 分工 = 职业映射分工(原);
  const 新聚落 = { ...聚落, 分工 };
  const 新状态 = 职业迁移对象(stat?.聚落) ? { ...stat, 聚落: 新聚落 } : 新聚落;
  const 读取 = 读取职业人口(新状态);
  分工.空闲 = 读取.分工.空闲;
  警告.push(...读取.错误);
  for (const 键 of Object.keys(分工)) if (!(派工职业列表 as readonly string[]).includes(键)) 警告.push(`未识别职业「${键}」保留原记录，不计入运行人口。`);
  const 建议职业派工: { 实例: Record<string, unknown>; 工程: Record<string, unknown> } = { 实例: {}, 工程: {} };
  const 岗位改名: { 类型: string; ID: string; 旧名: string; 新名: string }[] = [];
  let 明细需迁移 = false;
  for (const { 类型, ID, 值 } of 职业迁移条目(聚落)) {
    if (Object.hasOwn(职业旧键映射, 值.投入岗位)) 岗位改名.push({ 类型, ID, 旧名: 值.投入岗位, 新名: 职业旧键映射[值.投入岗位 as keyof typeof 职业旧键映射] });
    for (const 键 of ['职业派工', '实际职业人手']) if (职业迁移对象(值[键])) {
      if (Object.keys(职业旧键映射).some(旧 => Object.hasOwn(值[键], 旧))) 明细需迁移 = true;
      if (键 === '职业派工' && (类型 === '实例' || 类型 === '工程')) 建议职业派工[类型][ID] = 职业映射分工(值[键]);
    }
  }
  return { 需要迁移: !!职业改名.length || !!岗位改名.length || 明细需迁移, 分工, 警告, 职业改名, 岗位改名, 建议职业派工,
    女性已确认: 读取.女性已确认, 有效分工: 读取.分工, 职业名称列表: [...职业名称列表] };
}

export function 确认职业迁移(stat: 职业迁移记录) {
  const 预览 = 预览职业迁移(stat);
  const 新状态 = 职业迁移复制(stat);
  const 聚落 = 职业迁移聚落(新状态);
  const 事实: string[] = [];
  if (!预览.需要迁移) return { 成功: true, 新状态, 事实, 预览 };
  // 完整快照只写一次；再次确认不会用已经映射的数据覆盖最初原值。
  聚落.职业迁移备份 ??= 职业迁移复制({ 分工: 聚落.分工 ?? {}, 设施: 聚落.设施 ?? {}, 建造队列: 聚落.建造队列 ?? {}, 建筑系统: 聚落.建筑系统 ?? null });
  聚落.分工 = 职业映射分工(职业迁移对象(聚落.分工) ? 聚落.分工 : {});
  聚落.分工.空闲 = 预览.有效分工.空闲;
  for (const { 值 } of 职业迁移条目(聚落)) {
    if (Object.hasOwn(职业旧键映射, 值.投入岗位)) 值.投入岗位 = 职业旧键映射[值.投入岗位 as keyof typeof 职业旧键映射];
    for (const 键 of ['职业派工', '实际职业人手']) if (职业迁移对象(值[键])) 值[键] = 职业映射分工(值[键]);
  }
  聚落.职业迁移版本 = 1;
  事实.push('已备份旧职业记录并确认迁移为正式职业键；新旧并存时保留新键，不相加。');
  事实.push(...预览.警告);
  return { 成功: true, 新状态, 事实, 预览 };
}
