import { 十分位, 空间负重克 } from './物品规则.ts'; // @inline
type 库存条目 = {
  名称?: string;
  分类?: 物品分类值;
  资源ID?: string;
  归属?: string;
  位置?: string;
  数量?: number;
  单位?: string;
  重量?: number;
  阶位?: number; 品质?: string;
};

type 库存状态 = {
  全局?: { 当前路线?: string };
  聚落?: { 名称?: string };
  人物?: Record<string, { 实力?: { 阶位?: number }; 装备?: Record<string, string> }>;
  物资?: { 库存?: Record<string, 库存条目> };
};

export const 库存分类 = ['材料', '食物', '饮水', '药品', '丹药', '药剂', '晶核', '武器', '防具', '饰品', '工具', '空间物品', '功法秘籍', '遗物', '其他'] as const;
export type 物品分类值 = typeof 库存分类[number];
export function 是物品分类(值: unknown): 值 is 物品分类值 {
  return typeof 值 === 'string' && (库存分类 as readonly string[]).includes(值);
}
export const 库存品质 = ['无', '白', '绿', '蓝', '紫', '金', '彩'];
export const 默认物品重量 = 0.5;

export function 物品重量克(值: unknown) {
  const 数值 = typeof 值 === 'number' || typeof 值 === 'string' ? Number(值) : NaN;
  const 克 = Math.max(1, Math.round(数值 * 1000));
  return 数值 > 0 && Number.isSafeInteger(克) ? 克 : 默认物品重量 * 1000;
}

export const 千克文本 = (克: number) => `${克 / 1000} kg`;

export const 可用库存 = (物品: unknown): 物品 is 库存条目 =>
  Boolean(物品 && typeof 物品 === 'object' && !Array.isArray(物品) && (物品 as 库存条目).位置 !== '遗失');

export const 随身位置 = (位置?: string) => /随身|已装备|空间储物/.test(位置 ?? '');

export function 物品已穿戴(状态: 库存状态, 键: string, 物品: 库存条目) {
  return 物品.位置 === '已装备' || Object.values(状态.人物 ?? {}).some(人 => Object.values(人.装备 ?? {}).includes(键));
}

export function 主角背包物品(状态: 库存状态, 键: string, 物品: unknown): 物品 is 库存条目 {
  return 可用库存(物品) && Boolean(状态.全局?.当前路线) && 物品.归属 === 状态.全局?.当前路线 &&
    随身位置(物品.位置) && !是聚落库存(状态, 键, 物品);
}

export function 主角闲置物品(状态: 库存状态, 键: string, 物品: unknown): 物品 is 库存条目 {
  return 主角背包物品(状态, 键, 物品) && !物品已穿戴(状态, 键, 物品);
}

export function 是聚落库存(状态: 库存状态, 键: string, 物品: 库存条目) {
  if (!可用库存(物品)) return false;
  const 归属 = String(物品.归属 ?? '').trim();
  if (键.startsWith('仓库_') || 归属 === '聚落') return true;
  const 聚落名 = String(状态.聚落?.名称 ?? '').trim();
  return Boolean(聚落名 && 聚落名 !== '无' && 归属 === 聚落名
    && !Object.hasOwn(状态.人物 ?? {}, 归属) && !随身位置(物品.位置));
}

export function 聚落库存(状态: 库存状态) {
  return Object.entries(状态.物资?.库存 ?? {}).filter(([键, 物品]) => 是聚落库存(状态, 键, 物品));
}

export function 物品负重克(状态: 库存状态, 键: string, 物品: unknown) {
  const 主角 = 状态.全局?.当前路线;
  if (!主角 || !可用库存(物品) || 物品.归属 !== 主角 || 是聚落库存(状态, 键, 物品) ||
    !/^(随身|已装备)/.test(物品.位置 ?? '') || 物品.位置?.includes('空间储物')) return 0;
  const 数量 = Number(物品.数量 ?? 1);
  return Number.isFinite(数量) && 数量 > 0 ? 物品重量克(物品.重量) * 数量 : 0;
}

export function 计算背包负重(状态: 库存状态, 同行: number | string[], 库存 = 状态.物资?.库存 ?? {}) {
  const 阶位 = Number(状态.人物?.[状态.全局?.当前路线 ?? '']?.实力?.阶位 ?? 0);
  const 同行人数 = Array.isArray(同行) ? 同行.length : 同行;
  const 名单 = [状态.全局?.当前路线, ...(Array.isArray(同行) ? 同行 : [])];
  const 已算 = new Set<string>();
  const 空间加成 = 名单.reduce((总, 名) => 总 + ['饰品1', '饰品2'].reduce((和, 槽) => {
    const 键 = 状态.人物?.[名 ?? '']?.装备?.[槽];
    const 物 = 键 && 库存[键];
    if (!键 || !物 || 已算.has(键) || 物.分类 !== '空间物品' || 物.归属 !== 名 || 物.位置 !== '已装备' || Number(物.数量) !== 1) return 和;
    已算.add(键);
    return 和 + 空间负重克(物.品质 ?? '无');
  }, 0), 0);
  const 上限 = 空间加成 + 35000 + Math.max(0, (Number.isFinite(阶位) ? Math.trunc(阶位) : 0) - 1) * 5000 + 同行人数 * 10000;
  const 当前 = Object.entries(库存).reduce((总, [键, 物品]) => 总 + 物品负重克(状态, 键, 物品), 0);
  return { 当前, 上限, 空间加成, 剩余: Math.max(0, 上限 - 当前), 同行人数 };
}

type 负重结果 = ReturnType<typeof 计算背包负重>;
type 离队超重状态 = { 开局?: { 已完成?: boolean }; 记录?: { 结算?: { 背包超重?: { 楼层: number; 种子: string } } } };

export function 更新离队超重警告(s: 离队超重状态, 前: 负重结果, 后: 负重结果, 楼层: number, 种子: string) {
  if (!s.开局?.已完成) return;
  const 结算 = s.记录?.结算;
  if (后.当前 <= 后.上限) {
    if (结算) delete 结算.背包超重;
    return;
  }
  if (结算?.背包超重 || 后.上限 >= 前.上限) return;
  ((s.记录 ??= {}).结算 ??= {}).背包超重 = { 楼层, 种子 };
}

export function 资源归类(物品: 库存条目) {
  const 名 = String(物品.名称 ?? ''), 类 = 物品.分类;
  if (类 === '食物') return '食物';
  if (类 === '饮水') return '水';
  if (类 === '药品') return '药品';
  if (类 === '材料' && (物品.资源ID === '电力' || /^(电力|供电)$/.test(名))) return '电力';
  if ((类 === '材料' && 物品.资源ID === '燃料') || /燃料|汽油|柴油|煤|木柴|柴火|电池/.test(名)) return '燃料';
  if (类 === '材料') return '建材';
  return null;
}

/** 口粮预测与实际换日使用相同分类及公共归属规则，不将食品当成施工材料。 */
export function 读取聚落资源数量(状态: 库存状态, 资源: string) {
  return 聚落库存(状态).filter(([, 物]) => 资源归类(物) === 资源 || 物.名称 === 资源)
    .reduce((和, [, 物]) => 和 + Math.max(0, Number(物.数量) || 0), 0);
}

/** 扣除公共资源，返回短缺量；优先标准仓库项，保留其零数量条目。 */
export function 扣除聚落资源(状态: 库存状态, 资源: string, 数量: number) {
  let 剩余 = Math.max(0, Number(数量) || 0);
  const 库 = 状态.物资?.库存 ?? {};
  const 候选 = 聚落库存(状态).filter(([, 物]) => 资源归类(物) === 资源 || 物.名称 === 资源)
    .sort(([甲], [乙]) => Number(乙 === '仓库_' + 资源) - Number(甲 === '仓库_' + 资源));
  for (const [键, 物] of 候选) {
    if (!剩余) break;
    const 可用 = Math.max(0, Number(物.数量) || 0), 扣 = Math.min(剩余, 可用);
    物.数量 = 十分位(可用 - 扣); 剩余 = 十分位(剩余 - 扣);
    if (物.数量 <= 0 && !键.startsWith('仓库_')) delete 库[键];
  }
  return 剩余;
}

export function 汇总库存(库存: Iterable<库存条目>) {
  const 晶核 = ['一阶', '二阶', '三阶', '四阶', '五阶及以上'] as const;
  const 汇总 = { 食物: 0, 水: 0, 药品: 0, 燃料: 0, 电力: 0, 建材: 0, 晶核: { 一阶: 0, 二阶: 0, 三阶: 0, 四阶: 0, 五阶及以上: 0 } };
  for (const 物品 of 库存) {
    if (!可用库存(物品)) continue;
    const 数量 = Number(物品.数量 ?? 0);
    if (!Number.isFinite(数量)) continue;
    if (物品.分类 === '晶核') {
      const 阶 = Number(物品.阶位 ?? 1);
      const 索引 = Number.isFinite(阶) ? Math.max(0, Math.min(4, Math.trunc(阶) - 1)) : 0;
      汇总.晶核[晶核[索引]] += 数量;
      continue;
    }
    const 资源 = 资源归类(物品);
    if (资源) 汇总[资源] = 十分位(汇总[资源] + 数量);
  }
  return 汇总;
}
