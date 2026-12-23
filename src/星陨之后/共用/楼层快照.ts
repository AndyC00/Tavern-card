export const 末楼 = () => typeof getLastMessageId === 'function' ? getLastMessageId() : -1;

const 快照引用键 = 'xingyun_snapshot_ref';
const 存档内容键 = 'xingyun_archive';
const 存档引用键 = 'xingyun_archive_refs';
const 操作存档键 = 'xingyun_confirmed_operation';
type 楼层变量选项 = { type: 'message'; message_id: number };
type 档案键 = { 楼层: number; 页: number; 键: string };
type 档案引用 = { 纪要?: 档案键[]; 归档事件?: 档案键[]; 物资回执?: Record<string, 档案键> };
type 操作快照引用 = { 楼层: number; 指令: string; 编号: string; 类型: '战斗' | '修炼'; 回合?: number; 结果页?: number };

export const 旧局停写提示 = '请使用旧版继续，或新建聊天；新版不会写入此旧版聊天。';

// 只读原始开局归档，不扫描历史，也不接受调用者或当轮模型提交的版本。
export function 新版聊天可写() {
  if (末楼() < 0) return false;
  const 原档 = getVariables({ type: 'message', message_id: 0 }).stat_data;
  return 原档?.开局?.已完成 === true && 原档.全局?.结构版本 === 2;
}

export function 校验新版聊天() {
  if (!新版聊天可写()) throw Error(旧局停写提示);
}

function 快照指纹(文: string) {
  let 值 = 2166136261;
  for (const 字 of 文) 值 = Math.imul(值 ^ 字.codePointAt(0)!, 16777619);
  return (值 >>> 0).toString(36);
}

export function 读当前消息页(楼层: number) {
  if (typeof getChatMessages !== 'function' || 楼层 > 末楼() || 楼层 < 0) return;
  const 消息 = getChatMessages(楼层)[0] as (ChatMessage & { swipe_id?: number }) | undefined;
  if (!消息) return;
  const 页 = 消息.swipe_id ?? getChatMessages(楼层, { include_swipes: true })[0]?.swipe_id ?? 0;
  return { ...消息, swipe_id: 页, extra: 消息.extra?.extra ?? 消息.extra ?? {} };
}

export function 读状态编辑票据(楼层: number) {
  const 消息 = 读当前消息页(楼层);
  if (消息) return { 楼层, 聊天: SillyTavern.getCurrentChatId(), 末楼: 末楼(), 页: 消息.swipe_id, 消息: 消息.message };
}

export function 快照正文指纹(文: string) {
  return parseInt(快照指纹(文.replace(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>/gi, '')
    .replace(/<StatusPlaceHolderImpl\s*\/>/gi, '').trim()), 36);
}

function 原始楼变量(楼层: number) {
  return getVariables({ type: 'message', message_id: 楼层 }) ?? {};
}

export function 读操作楼引用(楼层: number): 操作快照引用 | undefined {
  const 玩家 = 读当前消息页(楼层);
  if (玩家?.role !== 'user' || 玩家.is_hidden) return;
  const 状态 = 原始楼变量(楼层).stat_data;
  for (const [类型, 键, 前缀] of [
    ['修炼', 'xingyun_cultivation', '[修炼操作]'],
    ['战斗', 'xingyun_combat', '[战斗操作]'],
    ['战斗', 'xingyun_combat', '[系统操作]'],
  ] as const) {
    const 标记 = 玩家.extra?.[键];
    if (!标记?.编号 || !玩家.message.startsWith(前缀)) continue;
    const 记录 = 类型 === '修炼' ? 状态?.修炼?.最近结算 : 状态?.战斗;
    if (记录?.编号 === 标记.编号 && 记录.回合 === 标记.回合) return { 楼层, 指令: 玩家.message, 编号: 标记.编号, 回合: 标记.回合, 类型 };
  }
}

function 恢复操作引用(楼层: number): 操作快照引用 | undefined {
  const 结果 = 读当前消息页(楼层);
  if (结果?.role !== 'assistant' || 结果.is_hidden || (结果.swipe_id ?? 0) !== 0) return;
  const 引用 = 读操作楼引用(楼层 - 1);
  if (!引用) return;
  const 标记 = 结果.extra?.[引用.类型 === '修炼' ? 'xingyun_cultivation' : 'xingyun_combat'];
  if (标记?.编号 === 引用.编号 && 标记.回合 === 引用.回合) return 引用;
}

function 读快照原值(楼层: number): ReturnType<typeof getVariables> | undefined {
  const 数据 = 原始楼变量(楼层);
  const 操作 = 数据[操作存档键];
  if (操作) {
    const 玩家 = 读当前消息页(楼层), 来源 = 读当前消息页(操作.来源);
    if (玩家?.role !== 'user' || 玩家.is_hidden || 玩家.message !== 操作.指令 || 操作.来源 >= 楼层 ||
      !来源 || 来源.is_hidden || (来源.swipe_id ?? 0) !== 操作.来源页 || 快照正文指纹(来源.message) !== 操作.来源正文) return;
  }
  if (数据.stat_data && Object.keys(数据.stat_data).length) return 数据;
  const 引用 = 数据[快照引用键] as 操作快照引用 | undefined ?? 恢复操作引用(楼层);
  if (!引用 || 引用.楼层 !== 楼层 - 1) return;
  const 结果 = 读当前消息页(楼层), 玩家 = 读当前消息页(引用.楼层);
  if (结果?.role !== 'assistant' || 结果.is_hidden || (结果.swipe_id ?? 0) !== (引用.结果页 ?? 0) ||
    玩家?.role !== 'user' || 玩家.is_hidden || 玩家.message !== 引用.指令) return;
  const 来源 = 原始楼变量(引用.楼层);
  const 状态 = 来源.stat_data;
  if (引用.类型 === '战斗' && (状态?.战斗?.编号 !== 引用.编号 || 状态.战斗.回合 !== 引用.回合)) return;
  if (引用.类型 === '修炼' && 状态?.修炼?.最近结算?.编号 !== 引用.编号) return;
  if (引用.类型 === '修炼' && 结果.extra?.xingyun_cultivation?.续写 === true) {
    return { ...来源, [快照引用键]: 引用, stat_data: { ...状态,
      修炼: { ...状态.修炼, 最近结算: { ...状态.修炼.最近结算, 续写: true } } } };
  }
  return { ...来源, [快照引用键]: 引用 };
}

function 读档案(引用: 档案键, 读取: Map<number, Record<string, any>>, 上限: number) {
  if (!引用 || 引用.楼层 > 上限 || 引用.楼层 < 0) return;
  if (!读取.has(引用.楼层)) {
    const 楼 = 读当前消息页(引用.楼层);
    if (!楼 || 楼.is_hidden || (楼.swipe_id ?? 0) !== 引用.页) return;
    读取.set(引用.楼层, 原始楼变量(引用.楼层)[存档内容键] ?? {});
  }
  return 读取.get(引用.楼层)?.[引用.键];
}

export function 恢复快照档案(数据: Record<string, any>, 楼层: number) {
  const 引用 = 数据[存档引用键] as 档案引用 | undefined;
  if (!引用 || !数据.stat_data) return 数据;
  const 读取 = new Map<number, Record<string, any>>();
  const 记录 = { ...数据.stat_data.记录 };
  for (const 类 of ['纪要', '归档事件'] as const) {
    if (引用[类]) 记录[类] = 引用[类].map(项 => 读档案(项, 读取, 楼层)).filter(项 => 项 !== undefined);
  }
  if (引用.物资回执) {
    记录.物资回执 = Object.fromEntries(Object.entries(引用.物资回执).flatMap(([编号, 项]) => {
      const 值 = 读档案(项, 读取, 楼层);
      return 值 === undefined ? [] : [[编号, 值]];
    }));
  }
  return { ...数据, stat_data: { ...数据.stat_data, 记录 } };
}

export function 读快照变量(选项: 楼层变量选项): Record<string, any> {
  const 数据 = 读快照原值(选项.message_id);
  return 数据 ? 恢复快照档案(数据, 选项.message_id) : {};
}

export function 压缩快照档案(数据: Record<string, any>, 楼层: number) {
  if (!数据.stat_data?.记录) return 数据;
  let 上次: 档案引用 | undefined;
  for (let 上楼 = 楼层 - 1; 上楼 >= 0; 上楼--) {
    const 前 = 读快照原值(上楼);
    if (!前) continue;
    上次 = 前[存档引用键];
    break;
  }
  const 当前 = 楼层 <= 末楼() ? 原始楼变量(楼层) : {};
  const 已存 = { ...(当前[存档内容键] ?? {}) };
  const 本页 = 读当前消息页(楼层)?.swipe_id ?? 0;
  const 候选 = new Map<string, 档案键>();
  for (const 引用 of [...上次?.纪要 ?? [], ...上次?.归档事件 ?? [], ...Object.values(上次?.物资回执 ?? {})]) 候选.set(引用.键, 引用);
  const 当楼引用 = 当前[存档引用键];
  for (const 引用 of [...当楼引用?.纪要 ?? [], ...当楼引用?.归档事件 ?? [], ...Object.values<档案键>(当楼引用?.物资回执 ?? {})]) 候选.set(引用.键, 引用);
  const 读取 = new Map<number, Record<string, any>>();
  const 存 = (类: string, 值: unknown, 编号 = '') => {
    const 文 = JSON.stringify(值);
    let 键 = `${类}-${编号}-${文.length}-${快照指纹(文)}`;
    const 前 = 候选.get(键);
    if (前 && JSON.stringify(读档案(前, 读取, 楼层)) === 文) return 前;
    while (Object.hasOwn(已存, 键) && JSON.stringify(已存[键]) !== 文) 键 += '-1';
    已存[键] = 值;
    return { 楼层, 页: 本页, 键 };
  };
  const 记录 = { ...数据.stat_data.记录 };
  const refs: 档案引用 = {};
  if (Array.isArray(记录.纪要)) { refs.纪要 = 记录.纪要.map(项 => 存('纪要', 项, 项.编号)); delete 记录.纪要; }
  if (Array.isArray(记录.归档事件)) { refs.归档事件 = 记录.归档事件.map(项 => 存('事件', 项)); delete 记录.归档事件; }
  if (记录.物资回执 && typeof 记录.物资回执 === 'object') {
    refs.物资回执 = Object.fromEntries(Object.entries(记录.物资回执).map(([编号, 项]) => [编号, 存('回执', 项, 编号)]));
    delete 记录.物资回执;
  }
  const 新 = { ...数据, stat_data: { ...数据.stat_data, 记录 }, [存档内容键]: 已存, [存档引用键]: refs };
  for (const 键 of ['display_data', 'delta_data']) {
    if (!数据[键]?.记录) continue;
    const 剩余 = { ...数据[键].记录 };
    for (const 类 of ['纪要', '归档事件', '物资回执']) delete 剩余[类];
    新[键] = { ...数据[键], 记录: 剩余 };
  }
  delete 新[快照引用键];
  return 新;
}

export function 写快照变量(数据: Record<string, any>, 选项: 楼层变量选项) {
  校验新版聊天();
  replaceVariables(压缩快照档案(数据, 选项.message_id), 选项);
}

export function 引用操作快照(引用: 操作快照引用) {
  return { [快照引用键]: 引用 };
}

export function 读状态楼层(起点 = 末楼(), 选取?: (楼层: number, 数据: Record<string, any>) => boolean) {
  if (typeof getVariables !== 'function' || !Number.isInteger(起点)) return null;
  for (let id = 起点; id >= 0; id--) {
    const 选项 = { type: 'message', message_id: id } as const;
    try {
      const 数据 = 读快照变量(选项), 状态 = 数据.stat_data;
      if (状态 && typeof 状态 === 'object' && !Array.isArray(状态) && Object.keys(状态).length && (!选取 || 选取(id, 数据))) return { 选项, 状态 };
    } catch {
      // 楼层可能已删除，继续向前找。
    }
  }
  return null;
}

export function 读物资状态楼层(起点: number) {
  return 读状态楼层(起点, (楼层, 数据) => {
    const 消息 = 读当前消息页(楼层);
    // 普通玩家楼层可能带着其他备选复制来的状态。只接受当前回复或已验证的玩家结算。
    return Boolean(消息 && !消息.is_hidden && (消息.role === 'assistant' || 消息.role === 'user' && 数据[操作存档键]));
  });
}
