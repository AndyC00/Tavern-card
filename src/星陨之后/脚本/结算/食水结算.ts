function 个人口粮分组(s: 状态提示记录) {
  const 在家: [string, 状态提示记录][] = [], 外出: [string, 状态提示记录][] = [];
  const 场景 = 当前世界场景(s), 有聚落 = num(s.聚落?.总人口, 0) > 0;
  for (const [名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
    if (!plain(人) || 人.身体 === '尸变' || !['同行', '在聚落'].includes(人.状态)) continue;
    const 主角 = 名 === s.全局?.当前路线;
    const 同队 = 主角 || 人.状态 === '同行' &&
      (!有效世界地点(人.位置) || !有效世界地点(场景.地点) || 同场地点(s, 人.位置, 场景.地点));
    const 在聚落 = 有聚落 && (主角 ? 场景.在聚落 : 是基地位置(解析地点(s, 人.位置).地点, 场景.聚落) || 同队 && 场景.在聚落);
    if (在聚落) 在家.push([名, 人]);
    else if (同队 && 人.状态 === '同行') 外出.push([名, 人]);
  }
  return { 在家, 外出 };
}

function 恢复脚本食水(s: 状态提示记录, 前: 状态提示记录 | null) {
  if (!前?.开局?.已完成) return;
  for (const [名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
    if (!plain(人)) continue;
    const 生 = ensure(人, ['生存']), 原 = 前.人物?.[名]?.生存;
    for (const 键 of ['饱食度', '水分'] as const) 生[键] = 原?.[键] ?? 生存初值[键];
    if (原?.食水余数) 生.食水余数 = clone(原.食水余数);
    else delete 生.食水余数;
  }
}

function 记录外出口粮(s: 状态提示记录, 前: 状态提示记录 | null) {
  if (!前?.开局?.已完成) return;
  const 此地 = 当前世界场景(s), 原处 = 当前世界场景(前);
  const 记 = ensure(s, ['记录']);
  if (此地.在聚落 || !此地.聚落 || 此地.聚落 !== 原处.聚落) {
    delete 记.聚落外出口粮;
    return;
  }
  const 外出 = new Set(个人口粮分组(s).外出.map(([名]) => 名));
  const 原人员 = 原处.在聚落 ? 个人口粮分组(前).在家.map(([名]) => 名) : 前.记录?.聚落外出口粮?.人员 ?? [];
  const 人员 = 原人员.filter((名: string) => 外出.has(名));
  if (人员.length) 记.聚落外出口粮 = { 聚落: 此地.聚落, 人员 };
  else delete 记.聚落外出口粮;
}

function 公共口粮人数(s: 状态提示记录) {
  const 外出 = s.记录?.聚落外出口粮;
  return Math.max(0, num(s.聚落?.总人口) - (外出 && 外出.聚落 === s.聚落?.名称 ? 外出.人员.length : 0));
}

function 按分钟消耗食水(s: 状态提示记录, 分钟: number) {
  const { 在家, 外出 } = 个人口粮分组(s);
  const 消耗 = (人员: [string, 状态提示记录][], 日耗: { 饱食度: number; 水分: number }) => {
    for (const [, 人] of 人员) {
      const 生 = ensure(人, ['生存']);
      const 余数 = 生.食水余数 ??= { 饱食度: 0, 水分: 0 };
      for (const 键 of ['饱食度', '水分'] as const) {
        const 总 = num(余数[键]) + 日耗[键] * 分钟;
        生[键] = clamp(num(生[键], 生存初值[键]) - Math.floor(总 / 一日分钟), 0, 100);
        余数[键] = 总 % 一日分钟;
      }
    }
  };
  消耗(在家, { 饱食度: 20, 水分: 25 });
  消耗(外出, { 饱食度: 25, 水分: 30 });
}

function 世界绝对分钟(世: 状态提示记录 | undefined) {
  const 分 = 时间分钟(世?.时间), 日 = 世?.天数;
  return 分 !== null && Number.isSafeInteger(日) ? 日 * 一日分钟 + 分 : undefined;
}

function 结算时间经过(s: 状态提示记录, 原世界: 状态提示记录 | undefined) {
  const 算 = ensure(s, ['记录', '结算']);
  const 天 = num(s.世界?.天数, 1), 原天 = num(原世界?.天数, -1);
  const 上次 = num(算.上次结算天数, -1) < 0 ? 原天 : num(算.上次结算天数, -1);
  let 游标 = Math.max(世界绝对分钟(原世界) ?? Infinity, num(算.食水结算分钟, 0),
    灵气冲击日 * 一日分钟 + 时间分钟(灵气冲击时间)!);
  const 灾后 = 灾变已经发生(s);
  const 消耗到 = (到: number | undefined) => {
    if (到 === undefined || 到 <= 游标 || !灾后) return;
    按分钟消耗食水(s, 到 - 游标);
    游标 = 到;
  };
  if (上次 < 0) { 算.上次结算天数 = 天; 算.报告 = ''; }
  else if (天 > 上次) 换日(s, 上次, 天, 日 => 消耗到(日 * 一日分钟));
  else if (算.报告) 算.报告 = '';
  消耗到(世界绝对分钟(s.世界));
  if (Number.isFinite(游标) && 灾后) 算.食水结算分钟 = 游标;
}
