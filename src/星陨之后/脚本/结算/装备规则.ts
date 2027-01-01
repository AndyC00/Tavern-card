const 装备槽位 = ['武器', '防具', '饰品1', '饰品2'] as const;
type 装备槽 = typeof 装备槽位[number];
type 装备分类 = '武器' | '防具' | '饰品' | '空间物品';
type 装备库存项 = 库存条目 & { 品质?: string; 耐久?: number; 单位?: string };
type 战斗装备项 = { 键: string; 名称: string; 加成: number; 耐久: number };
type 战斗装备 = Partial<Record<装备槽, 战斗装备项>>;
type 装备战报 = {
  物品键: string; 名称: string; 槽位: 装备槽; 加成: number; 耐久前: number; 耐久后: number;
};

const 槽位分类: Record<装备槽, 装备分类> = { 武器: '武器', 防具: '防具', 饰品1: '饰品', 饰品2: '饰品' };
const 装备品序 = ['白', '绿', '蓝', '紫', '金', '彩'];
const 装备维修材料 = {
  武器: { 标签: '金属、木材、兽骨、爪牙、筋腱', 名称: /金属|钢|铁|铜|铝|合金|木材|木料|木板|兽骨|骨骼|骨片|兽爪|利爪|爪牙|兽牙|獠牙|筋腱/ },
  防具: { 标签: '金属、皮革、皮毛、鳞甲、甲壳、蛛丝', 名称: /金属|钢|铁|铜|铝|合金|皮革|皮毛|兽皮|鳞甲|鳞片|甲壳|蛛丝/ },
  饰品: { 标签: '金属、玉石、宝石、灵矿', 名称: /金属|钢|铁|铜|铝|合金|玉石|灵玉|宝石|灵矿/ },
};

function 物品装备分类(分类?: string): 分类 is 装备分类 {
  return Boolean(分类 && (分类 === '空间物品' || Object.hasOwn(装备维修材料, 分类)));
}

function 装备件数(物: 装备库存项) {
  const 数量 = Number(物.数量);
  return Number.isSafeInteger(数量) && 数量 > 0 ? 数量 : 0;
}

function 装备品质档(物: 装备库存项) {
  return Math.max(0, 装备品序.indexOf(物.品质 ?? ''));
}

function 装备耐久(物: 装备库存项) {
  return 战斗数值(物.耐久 ?? 100, 0, 100);
}

function 个人装备(库存: Record<string, 装备库存项>, 名: string, 键: unknown, 分类?: 装备分类) {
  if (typeof 键 !== 'string' || 键 === '无' || !Object.hasOwn(库存, 键) || 键.startsWith('仓库_')) return;
  const 物 = 库存[键];
  if (可用库存(物) && 物品装备分类(物.分类) && (!分类 || 物.分类 === 分类 || 分类 === '饰品' && 物.分类 === '空间物品') &&
    物.归属 === 名 && 随身位置(物.位置) && 装备件数(物) > 0) return 物;
}

function 背包可穿装备(s: 战斗资料, 键: string, 分类?: 装备分类) {
  const 物 = s.物资?.库存?.[键];
  if (主角闲置物品(s, 键, 物) && 物品装备分类(物.分类) && (!分类 || 物.分类 === 分类 || 分类 === '饰品' && 物.分类 === '空间物品') && 装备件数(物) > 0) return 物;
}

function 统一随身归属(s: 战斗资料) {
  const 主角 = 当前主角(s);
  if (!s.人物?.[主角]) return;
  const 反馈 = s.记录?.遭遇反馈;
  const 敌方 = new Set(Object.values<实际遭遇>(s.记录?.遭遇 ?? {}).filter(项 => 项.状态 !== '击杀').map(项 => 项.对手.人物键));
  for (const 项 of Array.isArray(反馈) ? 反馈 : [反馈]) {
    if (项?.操作 === '登记') 敌方.add(项.人物键 || 项.名称);
  }
  const 已装 = new Set(Object.entries<战斗资料>(s.人物).flatMap(([名, 人]) => 读取装备槽(人, 名, s.物资?.库存 ?? {}).map(项 => 项.键)));
  for (const [键, 物] of Object.entries<装备库存项>(s.物资?.库存 ?? {})) {
    if (物.归属 && 敌方.has(物.归属) && Object.hasOwn(s.人物, 物.归属)) continue;
    if (可用库存(物) && 随身位置(物.位置) && !是聚落库存(s, 键, 物) && !已装.has(键)) 物.归属 = 主角;
  }
}

function 读取装备槽(人物: 战斗资料, 名: string, 库存: Record<string, 装备库存项>) {
  const 已用 = new Set<string>();
  return 装备槽位.flatMap(槽位 => {
    const 键 = 人物.装备?.[槽位];
    const 物 = 个人装备(库存, 名, 键, 槽位分类[槽位]);
    if (!物 || 物.位置?.includes('空间储物') || 已用.has(键)) return [];
    已用.add(键);
    return [{ 槽位, 键: 键 as string, 物 }];
  });
}

function 单件装备(库存: Record<string, 装备库存项>, 键: string, 物: 装备库存项) {
  if (装备件数(物) === 1) return 键;
  let 序 = 1;
  while (Object.hasOwn(库存, `装备_${键}_${序}`)) 序++;
  const 单件键 = `装备_${键}_${序}`;
  库存[单件键] = { ...物, 数量: 1 };
  物.数量 = 装备件数(物) - 1;
  // 旧档可能把整堆标为已装备，拆出的那件继承穿戴位置。
  if (物.位置 === '已装备') 物.位置 = '随身';
  return 单件键;
}

function 战斗装备加成(槽位: 装备槽, 物: 装备库存项, 人物阶位: number) {
  if (物.分类 === '空间物品' || !装备耐久(物)) return 0;
  const 阶 = 战斗数值(物.阶位, 0, 11);
  const 品 = 装备品质档(物);
  const 发挥 = [1, 0.6, 0.3, 0.1][Math.min(3, Math.max(0, 阶 - 人物阶位))];
  if (槽位 === '武器') return Math.min(35, 10 + 2 * 阶 + 3 * 品) * 发挥;
  if (槽位 === '防具') return Math.min(30, 8 + 阶 + 2 * 品) * 发挥;
  return Math.floor((2 + Math.floor(阶 / 2) + 品) * 发挥);
}

function 准备参战装备(s: 战斗资料, 单位: 战斗单位) {
  const 人 = s.人物?.[单位.人物键];
  const 库存 = s.物资?.库存 ?? {};
  if (!人) return;
  单位.装备 = {};
  const 已装 = 读取装备槽(人, 单位.人物键, 库存);
  人.装备 = Object.fromEntries(装备槽位.map(槽 => [槽, '无']));
  for (const { 槽位, 键, 物 } of 已装) {
    const 单件键 = 单件装备(库存, 键, 物);
    人.装备[槽位] = 单件键;
    库存[单件键].位置 = '已装备';
    单位.装备[槽位] = {
      键: 单件键, 名称: 物.名称 || 键, 加成: 战斗装备加成(槽位, 物, 单位.阶位), 耐久: 装备耐久(物),
    };
  }
}

function 保护装备状态(s: 战斗资料, 前?: 战斗资料) {
  const 库存: Record<string, 装备库存项> = s.物资?.库存 ?? {};
  const 前库存 = 前?.物资?.库存 ?? {};
  const 已装 = new Set<string>();
  for (const [名, 人] of Object.entries(s.人物 ?? {}) as [string, 战斗资料][]) {
    if (!plain(人)) continue;
    if (前?.人物 && Object.hasOwn(前.人物, 名)) 人.装备 = clone(前.人物[名]?.装备 ?? {});
    if (!plain(人.装备)) continue;
    const 有效 = 读取装备槽(人, 名, 库存).filter(({ 键, 物 }) => 前库存[键]?.位置 !== '已装备' || 物.位置 === '已装备');
    人.装备 = Object.fromEntries(装备槽位.map(槽 => [槽, 有效.find(项 => 项.槽位 === 槽)?.键 ?? '无']));
    for (const { 键, 物 } of 有效) {
      已装.add(键);
      物.位置 = '已装备';
    }
  }
  for (const [键, 物] of Object.entries(库存)) {
    if (物品装备分类(物?.分类) && 物.位置 === '已装备' && !已装.has(键)) {
      物.位置 = 是聚落库存(s, 键, 物) ? '仓库' : '随身';
    }
  }
}
