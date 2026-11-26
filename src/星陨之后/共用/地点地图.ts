type 地点资料 = Record<string, any>;
export type 路段 = { 起: string; 到: string; 方式: '地面' | '行船'; 文: string; 短?: number; 长?: number; 约数?: boolean; 风险?: string;
  状态?: '已确认' | '封锁' | '待确认' };

export const 地区别名: Record<string, string[]> = {
  浦江城: ['外滩', '陆家嘴'], 世纪林: ['世纪公园', '张江'], 大浦江: ['黄浦江', '苏州河'],
  九峰岭: ['佘山', '天马山'], 铁港: ['铁港基地', '宝钢', '吴淞口'], 淀湖渡: ['朱家角', '淀山湖', '放生桥'],
  申城旧区: ['老城厢', '人民广场', '江湾营区'], 赤滩荒原: ['南汇', '临港', '滴水湖'],
  站前: ['虹桥火车站', '虹桥机场'],
};

const 原始路段: 路段[] = [
  { 起: '浦江城', 到: '世纪林', 方式: '地面', 文: '出城即是' },
  { 起: '浦江城', 到: '大浦江', 方式: '地面', 文: '穿城而过' },
  { 起: '浦江城', 到: '站前', 方式: '地面', 文: '5–7 天', 短: 5, 长: 7 },
  { 起: '浦江城', 到: '铁港', 方式: '地面', 文: '10–15 天', 短: 10, 长: 15 },
  { 起: '浦江城', 到: '铁港', 方式: '行船', 文: '顺流约 7 天', 短: 7, 长: 7, 约数: true },
  { 起: '浦江城', 到: '九峰岭', 方式: '地面', 文: '7–10 天', 短: 7, 长: 10 },
  { 起: '浦江城', 到: '赤滩荒原', 方式: '地面', 文: '约半个月至一个月', 短: 15, 长: 30, 约数: true },
  { 起: '浦江城', 到: '淀湖渡', 方式: '地面', 文: '一个多月', 短: 31, 约数: true },
  { 起: '浦江城', 到: '申城旧区', 方式: '地面', 文: '约两到三个月', 短: 60, 长: 90, 约数: true },
  { 起: '九峰岭', 到: '淀湖渡', 方式: '地面', 文: '向西半个多月', 短: 16, 约数: true },
];

export function 有效世界地点(位置: unknown): 位置 is string {
  return typeof 位置 === 'string' && !['', '无', '未知', '待定', '未记录'].includes(位置.trim());
}

const 规范地点文本 = (文本: string) => 文本.normalize('NFKC').trim().replace(/\s*[·・]\s*/g, '·');
const 外部地点 = /城外|基地外|聚落外|门外|外围|外侧|郊外|野外|附近|路上|途中/;

export function 是基地位置(地点: unknown, 聚落: unknown) {
  if (!有效世界地点(地点) || !有效世界地点(聚落)) return false;
  const 位置 = 规范地点文本(地点), 基地 = 规范地点文本(聚落);
  if (位置 === 基地) return true;
  const [归属, ...区域] = 位置.split('·'), 子地 = 区域.join('·');
  return 归属 === 基地 && 有效世界地点(子地) && !外部地点.test(子地);
}

function 识别旧基地地点(s: 地点资料, 文: string, 基地: string) {
  if (!基地 || !文.startsWith(基地)) return;
  const 后缀 = 文.slice(基地.length).trim();
  const 地区 = 后缀.match(/^\(([^()]+)\)$/)?.[1].trim();
  // 旧档有「基地（地区）」和「基地房间」两种写法，解析时保留具体房间。
  if (地区 && !外部地点.test(地区) &&
    (Object.hasOwn(地区别名, 地区) || Object.hasOwn(s.世界?.地图 ?? {}, 地区))) return 基地;
  const 室内 = /(?:楼|室|房间|宿舍|食堂|医疗点|仓库)$/.test(后缀) ||
    Object.hasOwn(s.聚落?.设施 ?? {}, 后缀) || Object.hasOwn(s.聚落?.特殊建筑 ?? {}, 后缀);
  const 全名 = 基地 + '·' + 后缀;
  if (室内 && 是基地位置(全名, 基地)) return 全名;
}

export function 解析地点(s: 地点资料, 原文: unknown) {
  if (!有效世界地点(原文)) return { 地点: '', 候选: [] as string[] };
  const 文 = 规范地点文本(原文);
  const 基地 = 有效世界地点(s.聚落?.名称) ? 规范地点文本(s.聚落.名称) : '';
  const 登记: Record<string, string[]> = s.世界?.地点别名 ?? {};
  if (文.includes('·') || 文 === 基地 || Object.hasOwn(登记, 文) || Object.hasOwn(s.世界?.地图 ?? {}, 文)) return { 地点: 文, 候选: [文] };
  const 人位 = Object.values<地点资料>(s.人物 ?? {}).map(人 => 人?.位置);
  const 地点 = new Set([
    ...Object.keys(s.世界?.地图 ?? {}), ...Object.keys(登记), s.世界?.当前地点, ...人位,
    ...(有效世界地点(基地) ? [基地, ...Object.keys(s.聚落?.设施 ?? {}), ...Object.keys(s.聚落?.特殊建筑 ?? {})]
      .map(名 => 名 === 基地 ? 名 : 基地 + '·' + 名) : []),
  ].filter(有效世界地点).map(规范地点文本));
  const 候选 = [...地点].filter(名 => {
    const 分段 = 名.split('·');
    return 名 === 文 || (Object.hasOwn(登记, 名) ? 登记[名] : []).some(别名 => 有效世界地点(别名) && 规范地点文本(别名) === 文) ||
      分段.length > 1 && (分段.join('') === 文 || 分段.at(-1) === 文);
  });
  const 具体 = 候选.filter(名 => 名 !== 文);
  return { 地点: 具体.length >= 2 ? '' : 具体[0] ?? 识别旧基地地点(s, 文, 基地) ?? 文, 候选: 具体 };
}

export function 读取世界场景(s: 地点资料) {
  const 主角 = s.人物?.[s.全局?.当前路线], 聚落 = s.聚落?.名称;
  const 世界 = 解析地点(s, s.世界?.当前地点), 主位 = 解析地点(s, 主角?.位置);
  const { 地点: 世 } = 世界, { 地点: 人 } = 主位;
  let 地点 = 世 || 人 || s.世界?.当前地点 || 主角?.位置 || '';
  const 包含 = (宽: string, 细: string) => 细.startsWith(宽 + '·') && !宽.includes('·');
  const 冲突 = 世界.候选.length > 1 || 主位.候选.length > 1 || Boolean(世 && 人 && 世 !== 人 && !包含(世, 人) && !包含(人, 世));
  if (世 && 人 && 包含(世, 人)) 地点 = 人;
  const 在聚落 = 是基地位置(地点, 聚落) && (!冲突 || 是基地位置(世, 聚落) && 是基地位置(人, 聚落));
  return { 地点, 聚落, 在聚落, 冲突 };
}

export function 地名包含基地(地点: unknown, 基地: unknown) {
  return 有效世界地点(地点) && 有效世界地点(基地) && 规范地点文本(地点).includes(规范地点文本(基地));
}

export function 物资所在场景(s: 地点资料) {
  const 场景 = 读取世界场景(s);
  if (s.世界?.地点待确认) return { 地点: '', 在基地: false };
  const 原地名 = [s.世界?.当前地点, s.人物?.[s.全局?.当前路线]?.位置].filter(有效世界地点);
  const 在基地 = 原地名.length > 0 && 原地名.every(地名 => {
    const { 地点, 候选 } = 解析地点(s, 地名);
    return 候选.length > 1 ? 候选.every(候 => 地名包含基地(候, 场景.聚落)) :
      地名包含基地(地点, 场景.聚落) || 地名包含基地(地名, 场景.聚落);
  });
  return { 地点: !场景.冲突 && 有效世界地点(场景.地点) ? 场景.地点 : '', 在基地 };
}

export function 同场地点(s: 地点资料, 甲: unknown, 乙: unknown) {
  const 一 = 解析地点(s, 甲).地点, 二 = 解析地点(s, 乙).地点;
  return Boolean(一 && 二 && 一 === 二);
}

export function 人物在场(s: 地点资料, 人: 地点资料 | undefined) {
  if (!人 || !['同行', '在聚落', '外出'].includes(人.状态)) return false;
  const { 地点, 冲突 } = 读取世界场景(s);
  if (冲突) return false;
  if (有效世界地点(地点) && 有效世界地点(人.位置)) return 同场地点(s, 地点, 人.位置);
  return 人.状态 === '同行';
}

export function 同场同行队友(s: 地点资料) {
  const 主角 = s.全局?.当前路线;
  if (!s.人物?.[主角]) return [];
  return Object.keys(s.人物).filter(名 => {
    const 人 = s.人物[名];
    return 名 !== 主角 && 人?.状态 === '同行' && 人物在场(s, 人);
  });
}

export function 地图路段清单(s: 地点资料) {
  const 图 = s.世界?.地图 ?? {};
  const 已知 = (名: string) => ['已知', '已探索'].includes(图[名]?.状态);
  const 位点封锁 = (名: string) => /封锁|封闭|不通|已毁/.test(图[名]?.路线 ?? '');
  const 键 = (段: Pick<路段, '起' | '到' | '方式'>) => JSON.stringify([段.起, 段.到, 段.方式]);
  const 路网 = new Map<string, 路段>();
  for (const 段 of 原始路段) {
    if (!已知(段.起) || !已知(段.到)) continue;
    const 封锁 = 位点封锁(段.起) || 位点封锁(段.到);
    const 未知 = /未知|未确认/.test([图[段.起]?.路线, 图[段.到]?.路线].join(' '));
    路网.set(键(段), { ...段, 状态: 封锁 ? '封锁' : 未知 ? '待确认' : '已确认' });
  }
  for (const 记录 of Object.values<地点资料>(s.世界?.路段 ?? {})) {
    if (!记录 || !['地面', '行船'].includes(记录.方式) || 记录.起 === 记录.到 || !记录.依据?.trim()) continue;
    if (![记录.起, 记录.到].every(已知)) continue;
    const 短 = 记录.最短天数, 长 = 记录.最长天数;
    if (短 !== undefined && 长 !== undefined && 短 > 长) continue;
    const 文 = 短 !== undefined && 长 !== undefined ? `${短 === 长 ? 短 : `${短}–${长}`} 天`
      : 短 !== undefined ? `至少 ${短} 天` : 长 !== undefined ? `至多 ${长} 天` : '耗时未知';
    const 状态 = 位点封锁(记录.起) || 位点封锁(记录.到) ? '封锁' : 记录.状态;
    const 段: 路段 = { 起: 记录.起, 到: 记录.到, 方式: 记录.方式, 文, 短, 长, 风险: 记录.风险, 状态 };
    路网.set(键(段), 段);
  }
  return [...路网.values()];
}
