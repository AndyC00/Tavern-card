type 时间节点变化 = { 路径: string; 值?: unknown; 增减?: number };
type 时间节点 = { 分钟: number; 变化: 时间节点变化[] };
const 时间节点人物字段 = ['位置', '状态', '身体', '伤势'] as const;
const 时间节点生存字段 = ['感染度', '理智'] as const;
const 时间节点人口字段 = ['总人口', '男性人数', '女性人数', '觉醒者人数', '普通人人数'] as const;

function 是时间节点搜刮(变: 时间节点变化) {
  return _.isEqual(拆路径(变.路径), 搜刮反馈路径);
}

function 读取时间节点(s: 状态提示记录) {
  const 推进 = s.记录?.时间推进;
  const 原始 = 推进?.节点;
  if (!Array.isArray(原始)) return [];
  return (原始 as 时间节点[]).filter(项 => Number.isSafeInteger(项.分钟) && 项.分钟 >= 0 &&
    项.分钟 <= 推进.分钟 && Array.isArray(项.变化)).sort((甲, 乙) => 甲.分钟 - 乙.分钟);
}

function 还原跨日终点补丁(s: 状态提示记录, 前: 状态提示记录) {
  let 有变化 = s.世界.当前地点 !== 前.世界.当前地点;
  s.世界.当前地点 = 前.世界.当前地点;
  const 聚 = ensure(s, ['聚落']);
  for (const 键 of 时间节点人口字段) {
    if (聚[键] !== 前.聚落?.[键]) 有变化 = true;
    聚[键] = 前.聚落?.[键];
  }
  const 物资 = ensure(s, ['物资']);
  if (!_.isEqual(物资.库存, 前.物资?.库存)) 有变化 = true;
  物资.库存 = clone(前.物资?.库存 ?? {});
  for (const [名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
    const 原 = 前.人物?.[名];
    if (!plain(原)) continue;
    for (const 字段 of 时间节点人物字段) {
      if (!_.isEqual(人[字段], 原[字段])) 有变化 = true;
      人[字段] = clone(原[字段]);
    }
    const 生 = ensure(人, ['生存']);
    for (const 字段 of 时间节点生存字段) {
      if (生[字段] !== 原.生存?.[字段]) 有变化 = true;
      生[字段] = 原.生存?.[字段];
    }
  }
  return 有变化;
}

function 写时间节点变化(s: 状态提示记录, 变: 时间节点变化) {
  const 路 = 拆路径(变.路径), [组, 名, 字段, 子, ...余] = 路;
  if (路.some((键: string) => ['__proto__', 'constructor', 'prototype'].includes(键))) return false;
  const 数值 = () => 变.增减 === undefined ? 变.值 : num(get(s, 路)) + 变.增减;
  if (组 === '世界' && 名 === '当前地点' && 路.length === 2 && 有效世界地点(变.值)) {
    const 主 = s.人物?.[当前主角(s)];
    if (主 && (主.状态 === '阵亡' || 主.身体 === '尸变')) return false;
    const 此地 = 当前世界场景(s).地点, 到 = 解析地点(s, 变.值).地点;
    if (!到) return false;
    s.世界.当前地点 = 到;
    delete s.世界.地点待确认;
    for (const [人名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
      if (人名 === 当前主角(s) || 人.状态 === '同行' && 人.身体 !== '尸变' &&
        (!有效世界地点(人.位置) || 同场地点(s, 人.位置, 此地))) 人.位置 = 到;
    }
    return true;
  }
  if (组 === '人物' && Object.hasOwn(s.人物 ?? {}, 名)) {
    const 人 = s.人物[名];
    if (人.状态 === '阵亡' || 人.身体 === '尸变') return false;
    if (路.length === 3 && 字段 === '位置' && 有效世界地点(变.值)) {
      const 到 = 解析地点(s, 变.值).地点;
      if (!到) return false;
      人.位置 = 到;
      if (名 === 当前主角(s)) s.世界.当前地点 = 到;
      return true;
    }
    if (路.length === 3 && 字段 === '状态' && ['同行', '在聚落', '外出', '失散', '失踪', '被俘', '阵亡'].includes(String(变.值))) {
      人.状态 = 变.值; return true;
    }
    if (路.length === 4 && 字段 === '生存' && 时间节点生存字段.some(键 => 键 === 子)) {
      const 值 = 数值();
      if (typeof 值 !== 'number' || !Number.isSafeInteger(值)) return false;
      ensure(人, ['生存'])[子] = clamp(值, 0, 100);
      return true;
    }
    if (路.length === 4 && 字段 === '伤势') {
      const 伤 = ensure(人, ['伤势']);
      if (变.值 === null && Object.hasOwn(伤, 子)) { delete 伤[子]; return true; }
      if (plain(变.值) && ['轻伤', '中伤', '重伤', '致残', '致命'].includes(变.值.等级)) {
        伤[子] = { ...clone(变.值), 受伤天数: s.世界.天数 }; return true;
      }
    }
  }
  if (组 === '聚落' && 路.length === 2 && 时间节点人口字段.some(键 => 键 === 名)) {
    const 值 = 数值();
    if (typeof 值 !== 'number' || !Number.isSafeInteger(值) || 值 < 0 || 值 > 999999999) return false;
    ensure(s, ['聚落'])[名] = 值;
    return true;
  }
  if (组 === '物资' && 名 === '库存' && !余.length) {
    const 库 = ensure(s, ['物资', '库存']);
    if ((s.开局?.AI基地生成 || s.聚落?.建筑系统) &&
      (是聚落库存(s, 字段, 库[字段]) || 是聚落库存(s, 字段, 变.值))) return false;
    if (路.length === 4 && 子 === '数量' && Object.hasOwn(库, 字段) && Number.isSafeInteger(变.增减)) {
      const 值 = num(库[字段].数量) + 变.增减!;
      if (值 < 0 || 值 > 999999999) return false;
      库[字段].数量 = 值; return true;
    }
    if (路.length === 3 && !Object.hasOwn(库, 字段) && plain(变.值) && typeof 变.值.名称 === 'string' &&
      typeof 变.值.分类 === 'string' && Number.isSafeInteger(变.值.数量) && 变.值.数量 > 0 && 变.值.数量 <= 999999999) {
      库[字段] = clone(变.值); return true;
    }
  }
  return false;
}

function 结算时间节点(s: 状态提示记录, 前: 状态提示记录, 目标: 游戏时钟, 节点: 时间节点[], 通报: string[], 身体?: 身体记录上下文) {
  const 起点: 游戏时钟 = { 天数: 前.世界.天数, 时间: 前.世界.时间, 时段: 前.世界.时段 };
  let 上段 = 起点;
  const 日结报告: string[] = [];
  const 已落实 = new Set<时间节点>();
  const 玩家 = 本轮玩家输入();
  for (const 项 of [...节点, null]) {
    const 下段 = 项 ? 按分钟推进(起点, 项.分钟) : 目标;
    if (!下段) continue;
    if (待决定攻城(s).length) {
      通报.push('【跳时结束】时间停在待玩家决定的攻城，后续节点取消。');
      break;
    }
    Object.assign(s.世界, 下段);
    结算时间经过(s, 上段);
    const 日结 = s.记录?.结算?.报告;
    if (日结) 日结报告.push(日结);
    if (世界绝对分钟(s.世界) !== 世界绝对分钟(下段) || 待决定攻城(s).length) {
      通报.push('【跳时结束】时间停在待玩家决定的攻城，后续节点取消。');
      break;
    }
    上段 = 下段;
    if (!项) continue;
    const 候选 = clone(s);
    const 转移 = 项.变化.filter(变 => _.isEqual(拆路径(变.路径), ['记录', '物资转移']));
    const 搜刮 = 项.变化.filter(是时间节点搜刮);
    const 身体反馈 = 项.变化.filter(变 => _.isEqual(拆路径(变.路径), ['记录', '身体记录反馈']));
    const 其余 = 项.变化.filter(变 => !转移.includes(变) && !搜刮.includes(变) && !身体反馈.includes(变));
    if (转移.some(变 => !Array.isArray(变.值) || 变.值.length > 16 || !变.值.every(是剧情物资转移)) ||
      !其余.every(变 => 写时间节点变化(候选, 变))) {
      通报.push(`【跳时节点】第 ${项.分钟} 分钟的变化无法按当时状态入账。`);
      continue;
    }
    const 申请 = 转移.flatMap(变 => 变.值 as 剧情物资转移[]);
    if (身体) for (const 变 of 身体反馈) {
      结算身体记录反馈(候选, 身体.前, 变.值, 身体.正文, 身体.初始化, 通报, 候选, 身体.匹配依据);
    }
    const 前库 = s.物资?.库存 ?? {};
    if (玩家 && 玩家操作回执()?.回执.操作 !== '搜刮') {
      for (const 变 of 搜刮) 处理本轮搜刮反馈(候选, s, 通报, 玩家, 变.值, false, undefined, 项.分钟);
    }
    保护剧情转移库存(候选, 前库, 申请);
    const 库存顺序 = 其余.map(变 => 拆路径(变.路径)).filter(路 => 路[0] === '物资' && 路[1] === '库存').map(路 => 路[2]);
    保护装备状态(候选, s);
    限制剧情入包(候选, 前库, 通报, 库存顺序);
    结算剧情转移(候选, 申请, 通报);
    if (plain(候选.聚落)) Object.assign(候选.聚落, 补全变动人口分项(候选.聚落, s.聚落, s.开局?.待补全));
    同步职业与建筑派工(候选, 通报);
    记录外出口粮(候选, s);
    清理失效报价(候选, 通报);
    Object.assign(s, 候选);
    已落实.add(项);
    const 临界 = 同步生存临界(s, null, 通报);
    if (临界.大事.length) ensure(s, ['记录']).最近事件 = [...(s.记录?.最近事件 ?? []), `第${s.世界.天数}天：${临界.大事.join('；')}`];
  }
  const 算 = ensure(s, ['记录', '结算']);
  算.报告 = 日结报告.join('\n');
  if (日结报告.length) 算.报告天数 = s.世界.天数;
  return 已落实;
}
