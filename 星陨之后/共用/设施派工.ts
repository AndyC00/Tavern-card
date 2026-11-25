type 设施记录 = { 投入人手?: unknown; 所需人手?: unknown; 基础日产出?: unknown; 状态?: unknown; 日耗?: unknown };
type 设施派工来源 = { 总人口?: unknown; 设施?: Record<string, 设施记录> };

function 设施人数(值: unknown) {
  const 人数 = typeof 值 === 'number' || typeof 值 === 'string' ? Number(值) : 0;
  return Number.isSafeInteger(人数) ? Math.max(0, 人数) : 0;
}

export function 设施资源表(值: unknown) {
  const 表 = new Map<string, number>();
  for (const [, 原名, 数量] of String(值 ?? '').matchAll(/([^\s+＋,，;；、0-9]+)\s*[+＋]?\s*(\d+(?:\.\d+)?)/g)) {
    const 资源 = /粮|食/.test(原名) ? '食物' : /水/.test(原名) ? '水' : /药/.test(原名) ? '药品'
      : /^(电|电力|供电|发电)$/.test(原名) ? '电力' : /燃料|电池|煤|油/.test(原名) ? '燃料'
        : /建材|木|石|砖|钢/.test(原名) ? '建材' : 原名;
    const 数 = Number(数量), 合计 = (表.get(资源) ?? 0) + 数;
    if (Number.isFinite(合计)) 表.set(资源, 合计);
  }
  return 表;
}

export function 读取设施派工(聚: 设施派工来源) {
  const 设施 = new Map(Object.entries(聚.设施 ?? {}).flatMap(([键, 记录]) => {
    if (!记录 || typeof 记录 !== 'object' || Array.isArray(记录)) return [];
    const 上限 = 设施人数(记录.所需人手), 原人手 = 设施人数(记录.投入人手);
    const 产出 = 设施资源表(记录.基础日产出);
    const 优先 = ['食物', '水', '电力', '燃料'].some(资源 => (产出.get(资源) ?? 0) > 0);
    const 项 = { 记录, 上限, 原人手, 人手: Math.min(原人手, 上限), 产出, 优先 };
    return [[键, 项] as const];
  }));
  let 剩余 = 设施人数(聚.总人口);
  const 顺序 = [...设施].sort(([甲名, 甲], [乙名, 乙]) => Number(乙.优先) - Number(甲.优先) || 甲名.localeCompare(乙名, 'zh-Hans'));
  for (const [, 项] of 顺序) {
    项.人手 = Math.min(项.人手, 剩余);
    剩余 -= 项.人手;
  }
  return { 设施, 剩余 };
}

export function 写入设施派工(派工: ReturnType<typeof 读取设施派工>) {
  for (const { 记录, 人手 } of 派工.设施.values()) {
    if (记录.投入人手 !== 人手) 记录.投入人手 = 人手;
  }
}

export function 设施人手比例(人手: number, 上限: number) {
  return 上限 > 0 ? 人手 / 上限 : 1;
}
