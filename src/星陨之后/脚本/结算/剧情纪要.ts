type 纪要来源 = { 楼层: number; 页: number; 证据: string; 正文指纹?: number };
type 纪要记录 = { 编号: string; 楼层: number; 页: number; 天数: number; 类型: string; 地点: string; 摘要: string; 来源: string; 来源楼层?: 纪要来源[] };
type 召回记录 = Pick<纪要记录, '编号' | '类型' | '地点' | '摘要' | '来源'>;
type 旧纪要 = 召回记录 & { 原文: string; 指纹: string };
const 纪要服务名 = '星陨之后_纪要';
const 纪要对照表达 = /冲突|矛盾|谁说的|分别是谁|结合|对照|对比|比对|比较|串联|合起来|来龙去脉/;

function 纪要源有效(源: 纪要来源, 上限: number) {
  if (!Number.isSafeInteger(源.楼层) || 源.楼层 < 0 || 源.楼层 > 上限) return false;
  const 楼 = getChatMessages(源.楼层, { include_swipes: true })[0];
  if (楼?.role !== 'assistant' || 楼.is_hidden || (楼.swipe_id ?? 0) !== 源.页) return false;
  const 正文 = 楼.message.replace(变量块, '');
  return 源.证据 ? 正文.includes(源.证据) : 源.正文指纹 !== undefined && 源.正文指纹 === 报价正文摘要(楼.message);
}

function 归档本轮纪要(s: 状态提示记录, 前: 状态提示记录 | null) {
  const 记 = ensure(s, ['记录']);
  const 提案 = 记.纪要提案;
  delete 记.纪要提案;
  if (!前?.开局?.已完成) return;
  const 旧表 = Array.isArray(前.记录?.纪要) ? 前.记录.纪要 as 纪要记录[] : [];
  记.纪要 = clone(旧表);
  记.外置纪要关联 = clone(前.记录?.外置纪要关联 ?? {});
  const 楼层 = getLastMessageId();
  if (楼层 <= 0) return;
  const 消息 = getChatMessages(楼层, { include_swipes: true })[0];
  if (消息?.role !== 'assistant' || 消息.is_hidden || 消息.extra?.[战斗记录键] || 消息.extra?.[修炼楼层键]) return;
  const 页 = 消息.swipe_id ?? 0;
  const 日 = num(s.世界?.天数, 0);
  const 新事实: string[] = [];
  for (const [名, 人] of Object.entries(s.人物 ?? {}) as [string, 状态提示记录][]) {
    if (新事实.length >= 8) break;
    const 原 = 前.人物?.[名];
    if (原 && ['阵亡', '被俘'].includes(人?.状态) && 人.状态 !== 原.状态) 新事实.push(`${名}${人.状态}`);
    else if (原 && 人?.身体 === '尸变' && 原.身体 !== '尸变') 新事实.push(`${名}尸变`);
    else if (['失散', '失踪', '被俘'].includes(原?.状态) && ['同行', '在聚落'].includes(人?.状态)) 新事实.push(`与${名}重逢`);
  }
  for (const [名, 地] of Object.entries(s.世界?.地图 ?? {}) as [string, 状态提示记录][]) {
    if (新事实.length >= 8) break;
    if (['已知', '已探索'].includes(地?.状态) && !前.世界?.地图?.[名]) 新事实.push('发现地点：' + 名);
  }
  const 正文 = 消息.message.replace(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>/gi, '');
  const 证据 = typeof 提案?.证据 === 'string' ? 提案.证据.trim() : '';
  const 类型 = ['转折', '约定', '发现', '状态变化'].includes(提案?.类型) ? 提案.类型 : '状态变化';
  const 玩家文 = 本轮玩家输入()?.message ?? '';
  const 有承诺证据 = typeof 提案?.玩家证据 === 'string' && 提案.玩家证据.trim().length >= 2 && 玩家文.includes(提案.玩家证据.trim());
  const 有原文证据 = 证据.length >= 6 && 正文.includes(证据) && (类型 !== '约定' || 有承诺证据)
    && !/可能|听说|或许|尚未|犹豫|打算|如果/.test(证据) && !/^(?:问|查|解释|为什么|怎么|回顾|复盘)/.test(玩家文.trim());
  if (有原文证据) {
    新事实.push(证据.slice(0, 160));
  }
  const 地点 = String(s.世界?.当前地点 || '未知').slice(0, 100);
  const 相关旧表 = 旧表.filter(项 => 项.天数 === 日 && 项.地点 === 地点);
  const 摘要 = [...new Set(新事实)].filter(事实 => !相关旧表.some(项 => 项.摘要.includes(事实))).join('；').slice(0, 220);
  if (!摘要) return;
  const 来源 = `第 ${楼层} 楼 · 备选 ${页 + 1}`;
  const 来源楼层 = { 楼层, 页, 证据: 有原文证据 ? 证据 : '', 正文指纹: 报价正文摘要(消息.message) };
  const 接续 = 有原文证据 && 相关旧表.find(项 => 项.编号 === 提案?.接续编号 && 项.类型 === 类型 && 项.楼层 < 楼层 && 楼层 - 项.楼层 <= 4);
  if (接续 && 接续.摘要.length + 摘要.length < 220) {
    const 旧 = 记.纪要.find((项: 纪要记录) => 项.编号 === 接续.编号);
    Object.assign(旧, { 楼层, 页, 摘要: `${接续.摘要}；${摘要}`, 来源: `${接续.来源.split('；')[0]}；${来源}`,
      来源楼层: [...(接续.来源楼层 ?? [{ 楼层: 接续.楼层, 页: 接续.页, 证据: 接续.摘要 }]), 来源楼层] });
    return;
  }
  const 编号 = `XY-${楼层}-${页}-${世界动态散列(摘要).toString(36)}`;
  记.纪要.push({ 编号, 楼层, 页, 天数: 日, 类型, 地点, 摘要, 来源, 来源楼层: [来源楼层] } satisfies 纪要记录);
}

function 读历史纪要(): 旧纪要[] {
  try {
    const API = (window.parent as Window & { AutoCardUpdaterAPI?: { exportTableAsJson(): unknown } })?.AutoCardUpdaterAPI;
    const 导出 = API?.exportTableAsJson();
    const 表格 = typeof 导出 === 'string' ? JSON.parse(导出) : 导出;
    if (!plain(表格)) return [];
    return Object.values(表格).flatMap(表 => {
      if (!plain(表) || !['纪要表', '总结表'].includes(表.name) || !Array.isArray(表.content) || !Array.isArray(表.content[0])) return [];
      const [表头, ...行] = 表.content;
      const 编号位 = 表头.indexOf('编码索引'), 摘要位 = 表头.indexOf('概览'), 正文位 = 表头.indexOf('纪要'), 地点位 = 表头.indexOf('地点');
      return 行.flatMap(项 => {
        if (!Array.isArray(项) || !/^AM\d{4,}$/i.test(String(项[编号位] ?? '').trim())) return [];
        const 编号 = String(项[编号位]).trim().toUpperCase(), 摘要 = String(项[摘要位] || 项[正文位] || '').trim();
        const 地点 = String(项[地点位] ?? ''), 原文 = String(项[正文位] ?? '').trim();
        const 指纹 = 世界动态散列(JSON.stringify([编号, 地点, 摘要, 原文])).toString(36);
        return 摘要 ? [{ 编号, 类型: '旧纪要', 地点, 摘要, 原文, 指纹, 来源: '分支待核对' }] : [];
      });
    });
  } catch {
    return [];
  }
}

function 外置纪要源(s: 状态提示记录, 纪要: 旧纪要, 上限: number) {
  const 关联 = s.记录?.外置纪要关联?.[纪要.编号];
  return 关联?.指纹 === 纪要.指纹 && 关联.聊天 === SillyTavern.getCurrentChatId() && 纪要源有效(关联, 上限) ? 关联 as 纪要来源 : undefined;
}

function 挂纪要服务() {
  initializeGlobal(纪要服务名, {
    查看(s: 状态提示记录, 楼层: number) {
      return { 票据: 装备楼层(楼层, s), 条目: 读历史纪要().map(项 => ({ ...项, 核验: 外置纪要源(s, 项, 楼层) })) };
    },
    async 关联(票据: 装备票据, 编号: string, 楼层: number, 证据: string) {
      return 执行同步操作(() => {
        const { s } = 校验装备楼层(票据), 纪要 = 读历史纪要().filter(项 => 项.编号 === 编号);
        const 片段 = 证据.trim();
        if (纪要.length !== 1 || 片段.length < 6 || ![纪要[0].原文, 纪要[0].摘要].some(文 => 文.includes(片段))) throw Error('请填写纪要与原楼层中一致的原句，至少六个字符。');
        if (!Number.isSafeInteger(楼层) || 楼层 < 0 || 楼层 > 票据.楼层) throw Error('请填写当前分支中的来源楼层。');
        const 页 = getChatMessages(楼层, { include_swipes: true })[0]?.swipe_id ?? 0;
        if (!纪要源有效({ 楼层, 页, 证据: 片段 }, 票据.楼层)) throw Error('当前备选的正文找不到这段原句。');
        const 新 = clone(s);
        ensure(新, ['记录', '外置纪要关联'])[编号] = { 指纹: 纪要[0].指纹, 聊天: 票据.聊天, 楼层, 页, 证据: 片段 };
        const 选项 = { type: 'message', message_id: 票据.楼层 } as const;
        写快照变量({ ...读快照变量(选项), stat_data: 新 }, 选项);
        通知底栏刷新(票据.楼层);
        return `${编号}已关联第 ${楼层} 楼的当前备选。`;
      });
    },
  });
}

function 组装纪要召回(s: 状态提示记录, 输入: string, 楼层: number) {
  const 空 = { 文本: '', 候选: [] as 召回记录[], 需对照: false };
  if (!输入.trim() || /^(继续|下一步|状态|看状态|你好|嗯|好)[。？!！\s]*$/.test(输入.trim())
      || /^\[(系统操作|战斗操作|修炼操作)\]/.test(输入)) return 空;
  const 专名 = [...Object.keys(s.人物 ?? {}), ...Object.keys(s.世界?.地图 ?? {})].filter(名 => 输入.includes(名));
  const 短语 = new Set<string>();
  for (const 段 of 输入.split(/[^\p{L}\p{N}]+/u)) {
    for (let i = 0; i + 3 <= 段.length; i++) 短语.add(段.slice(i, i + 3));
  }
  const 本地 = Array.isArray(s.记录?.纪要) ? (s.记录.纪要 as 纪要记录[]).filter(项 =>
    (项.来源楼层 ?? [{ 楼层: 项.楼层, 页: 项.页, 证据: 项.摘要 }]).every(源 => 纪要源有效(源, 楼层))) : [];
  const 外置 = Object.keys(s.记录?.外置纪要关联 ?? {}).length ? 读历史纪要().flatMap(项 => {
    const 源 = 外置纪要源(s, 项, 楼层);
    return 源 ? [{ ...项, 楼层: 源.楼层, 来源: `第 ${源.楼层} 楼 · 备选 ${源.页 + 1}` }] : [];
  }) : [];
  const 相关 = [...本地, ...外置].filter(项 => !(项.来源楼层 ?? [{ 楼层: 项.楼层 }])
    .some(源 => 是已删除NPC旧资料(s, 项.摘要, 源.楼层, 项.编号))).map(项 => {
    const 搜索 = 项.摘要 + 项.地点;
    const 名 = 专名.filter(词 => 搜索.includes(词));
    const 短 = [...短语].filter(词 => 搜索.includes(词));
    const 显式 = 输入.toUpperCase().includes(项.编号.toUpperCase());
    return { 项, 分: (显式 ? 100 : 0) + 名.length * 4 + 短.length * 2 };
  }).filter(命中 => 命中.分 >= 4).sort((甲, 乙) => 乙.分 - 甲.分);
  const 已选 = 相关.filter((命中, i) => !相关.slice(0, i).some(旧 => 旧.项.编号 === 命中.项.编号 || 旧.项.摘要 === 命中.项.摘要)).slice(0, 4);
  if (!已选.length) return 空;
  const 候选 = 已选.map(项 => 项.项);
  const 需对照 = 候选.length >= 2 && 纪要对照表达.test(输入);
  const 比较 = 需对照 ? '在正文中对照这些纪要，按编号区分已证实的关联和仍需核实的差异。\n' : '';
  const 文本 = '<星陨之后·本轮纪要>\n以本轮已结算状态为准。\n' + 比较 +
    候选.map(项 => 快照JSON(选状态字段(项, ['编号', '地点', '摘要', '来源']))).join('\n') + '\n</星陨之后·本轮纪要>';
  return { 文本, 候选, 需对照 };
}

const 外置纪要标签 = /<(记忆回溯|已发生的事件概览|总结大纲|recall)(?=[\s>])[^>]*>[\s\S]*?<\/\1\s*>/gi;

function 去除外置纪要(文本: string) {
  return 文本.replace(外置纪要标签, '');
}
