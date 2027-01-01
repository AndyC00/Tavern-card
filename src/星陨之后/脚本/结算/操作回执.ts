const 确定操作键 = 'xingyun_confirmed_operation';
type 确定操作回执 = {
  操作: '交易' | '搜刮' | '攻城' | '委托' | '修炼' | '用药' | '战果';
  掉落编号?: string;
  编号: string; 结果: string; 指令: string; 来源: number; 来源页: number; 来源正文: number;
  用药人物?: string; 药效保护?: string[][]; 条款?: 物资条款; 物品?: 物资手续项[]; 委托操作?: '接取' | '交付';
};

function 读取操作回执(楼层: number) {
  const 消息 = 读当前消息页(楼层);
  if (消息?.role !== 'user' || 消息.is_hidden) return;
  const 数据 = getVariables({ type: 'message', message_id: 楼层 });
  const 回执 = 数据[确定操作键] as 确定操作回执 | undefined;
  if (!回执 || 消息.message !== 回执.指令 || 回执.来源 >= 楼层) return;
  const 来源 = 读当前消息页(回执.来源);
  if (!来源 || 来源.is_hidden || (来源.swipe_id ?? 0) !== 回执.来源页 || 报价正文摘要(来源.message) !== 回执.来源正文) return;
  return { 回执, 数据: 恢复快照档案(数据, 楼层) };
}

function 玩家操作回执() {
  const 玩家 = 本轮玩家输入();
  const 楼 = getLastMessageId();
  return 玩家 && 玩家.message_id >= 楼 - 1 ? 读取操作回执(玩家.message_id) : undefined;
}

function 将确认操作入账(s: 状态提示记录, 指令: string, 玩家楼: number) {
  const 文 = 人物输入正文(指令), 记 = ensure(s, ['记录']);
  const 交易 = 记.待确认交易 as 交易报价 | undefined;
  if (交易 && 玩家确认交易(文, 交易.编号)) {
    const 回执 = { 操作: '交易', 编号: 交易.编号, 条款: 交易.条款 } as const;
    try { return { ...回执, 结果: '交易已结算。' + 成交报价(s, 交易) }; }
    catch (error) { return { ...回执, 结果: '交易暂缓。' + (error as Error).message }; }
  }
  const 攻城 = 本轮攻城决定(s, { message: 指令, message_id: 玩家楼 });
  if (攻城) {
    Object.assign(s.聚落.攻城.待处理[攻城.编号], { 决定: 攻城.决定, 应对楼层: 玩家楼 });
    return { 操作: '攻城', 编号: 攻城.编号, 结果: `${攻城.编号}已决定${攻城.决定}，等待实际战果。` } as const;
  }
  const 委托 = /^(接取|交付)(?:委托)?\s*[「"](.+?)[」"]\s*[。.!]?$/.exec(文);
  if (委托 && Object.hasOwn(s.委托 ?? {}, 委托[2])) {
    const 委托操作 = 委托[1] as '接取' | '交付';
    const 项 = s.委托[委托[2]];
    const 回执 = { 操作: '委托', 编号: 委托[2], 委托操作,
      条款: { 类型: '交易', 来源: 项.发布者, 给出: 项.交付物资 ?? [], 获得: 项.报酬物资 ?? [], 结算积分: 项.报酬贡献点 } } as const;
    try { return { ...回执, 结果: 办理委托(s, 回执.编号, 委托操作) }; }
    catch (error) { return { ...回执, 结果: '委托暂缓。' + (error as Error).message }; }
  }
  const 打坐 = /^(?:开始)?(?:打坐(?:修炼)?|修炼打坐)(?:\s*使用「([^」]+)」)?[。.!]?$/.exec(文);
  const 用物 = /^(?:修炼\s*)?(?:使用|吸收)「([^」]+)」(?:修炼)?[。.!]?$/.exec(文);
  const 物 = 用物 && s.物资?.库存?.[用物[1]];
  const 修炼: 修炼动作 | undefined = 打坐 ? { 类型: '打坐', 设施: 打坐[1] }
    : 物?.分类 === '晶核' ? { 类型: '晶核', 物品: 用物![1] }
    : 物?.名称?.includes('聚气丹') ? { 类型: '聚气丹', 物品: 用物![1] } : undefined;
  if (!修炼) return;
  const 编号 = `修炼-${玩家楼}-${世界动态散列(文)}`;
  const 回执 = { 操作: '修炼', 编号, 物品: 修炼.物品 ? [{ 键: 修炼.物品, 名称: 物.名称, 分类: 物.分类, 数量: 1 }] : [] } as const;
  try {
    const { 新, 事实, 骰点, 成功率 } = 计算修炼(s, 修炼);
    记录脚本行动(新, 修炼.类型);
    ensure(新, ['修炼']).最近结算 = { 编号, 主角: 当前主角(s), 动作: 修炼.类型, 事实, 骰点, 成功率, 续写: false };
    Object.assign(s, 新);
    return { ...回执, 结果: 事实 };
  } catch (error) { return { ...回执, 结果: '修炼暂缓。' + (error as Error).message }; }
}

function 保存玩家操作(楼层: number, 指令: string) {
  if (!新版聊天可写()) return;
  const 已有 = 读取操作回执(楼层);
  if (已有) return 已有.回执;
  const 玩家 = getChatMessages(楼层)[0], 上档 = 读状态楼层(楼层 - 1), 来源 = 上档 && 读当前消息页(上档.选项.message_id);
  if (!来源 || !上档.状态?.开局?.已完成 || 玩家?.role !== 'user' || 玩家.is_hidden || 玩家.message !== 指令) return;
  const s = clone(上档.状态);
  const 结果 = 将确认操作入账(s, 指令, 楼层);
  if (!结果) return;
  清除已解除的超重警告(s);
  派生全部(s);
  const 回执: 确定操作回执 = { ...结果, 指令, 来源: 上档.选项.message_id, 来源页: 来源.swipe_id ?? 0, 来源正文: 报价正文摘要(来源.message) };
  const 选项 = { type: 'message', message_id: 楼层 } as const;
  if (!新版聊天可写()) return;
  写快照变量({ ...getVariables(选项), stat_data: s, [确定操作键]: 回执 }, 选项);
  return 回执;
}

function 挂玩家操作结算() {
  eventOn(tavern_events.GENERATION_AFTER_COMMANDS, (类型, _选项, 预览) => {
    if (预览 || 聊天写入中() || !['normal', 'regenerate', 'swipe'].includes(类型) || Mvu.isDuringExtraAnalysis()) return;
    const 末 = getLastMessageId(), 当楼 = getChatMessages(末)[0];
    const 玩家楼 = 末 - (当楼?.role === 'assistant' ? 1 : 0);
    const 玩家 = getChatMessages(玩家楼)[0];
    if (玩家?.role === 'user' && !玩家.is_hidden && 玩家楼 > 0) 保存玩家操作(玩家楼, 玩家.message);
  });
}

async function 触发已提交操作(票据: 装备票据, 指令: string) {
  const 楼 = 票据.楼层 + 1;
  if (SillyTavern.getCurrentChatId() !== 票据.聊天 || getLastMessageId() !== 楼 || getChatMessages(楼)[0]?.message !== 指令) return;
  try { await triggerSlash('/trigger await=true'); }
  catch (error) { console.warn('[星陨之后·玩家操作] 生成中断，回执已写入玩家楼层', error); }
}

async function 写入玩家指令(票据: 装备票据, 指令: string) {
  const 楼 = 票据.楼层 + 1;
  const 原页有效 = () => {
    const 原 = 读当前消息页(票据.楼层);
    return 同一场地(票据, 票据.版本) && 原?.swipe_id === 票据.页 && 原.message === 票据.正文;
  };
  const 已写入 = () => {
    const 玩家 = 读当前消息页(楼);
    return 原页有效() && getLastMessageId() === 楼 && 玩家?.role === 'user' && !玩家.is_hidden && 玩家.message === 指令;
  };
  await 等待读回写入(() => createChatMessages([{ role: 'user', message: 指令 }]), 已写入,
    () => 原页有效() && getLastMessageId() === 票据.楼层);
  if (!已写入()) throw Error('无法确认玩家指令已写入，请查看最新楼层。');
}

async function 提交确定操作指令(票据: 装备票据, 指令: string) {
  await 写入玩家指令(票据, 指令);
  const 回执 = 保存玩家操作(票据.楼层 + 1, 指令);
  if (!回执) throw Error('操作楼已写入，请核对本轮的指令和条件。');
  return 回执.结果;
}

function 通知底栏刷新(楼层: number) {
  void Promise.resolve().then(() => eventEmit(数值编辑事件, 楼层))
    .catch(error => console.warn('[星陨之后·底栏] 刷新通知失败', error));
}

async function 执行底栏变更<T>(票据: 装备票据, 变更: (状态: 状态提示记录) => T) {
  return 执行同步操作(() => {
    const { mv, s } = 校验装备楼层(票据);
    if (!s.开局?.已完成 || !s.人物?.[当前主角(s)]) throw Error('完成开局后可操作。');
    const 新 = clone(s);
    const 结果 = 变更(新);
    清除已解除的超重警告(新);
    派生全部(新);
    修炼感应(新);
    写快照变量({ ...mv, stat_data: 新 }, { type: 'message', message_id: 票据.楼层 });
    通知底栏刷新(票据.楼层);
    return 结果;
  });
}

async function 创建操作结果楼(票据: 战斗票据, 版本: number, data: BattleMvuData, 指令: string, 正文: string,
  extra: Record<string, any>, 操作: { 类型: '战斗' | '修炼'; 编号: string; 回合?: number }) {
  const 楼层 = 票据.楼层 + 1, 结果楼 = 楼层 + 1;
  const 原文 = 读当前消息页(票据.楼层)?.message;
  const 原页有效 = () => {
    if (!同一场地(票据, 版本)) return false;
    const 当前 = 读当前消息页(票据.楼层);
    return Boolean(当前 && !当前.is_hidden && (当前.swipe_id ?? 0) === 票据.页 && 当前.message === 原文);
  };
  const 是本次 = (楼: number, 角色: 'user' | 'assistant') => {
    const 消息 = 读当前消息页(楼);
    return 消息?.role === 角色 && !消息.is_hidden && (消息.swipe_id ?? 0) === 0 &&
      (角色 !== 'user' || 消息.message === 指令) && Object.entries(extra).every(([键, 值]) =>
      消息.extra?.[键]?.编号 === 值.编号 && 消息.extra?.[键]?.回合 === 值.回合);
  };
  if (!原页有效()) return false;
  const 用户 = { role: 'user' as const, message: 指令, data: 压缩快照档案(data, 楼层), extra };
  const 引用 = 引用操作快照({ ...操作, 楼层, 指令 });
  const 助手 = { role: 'assistant' as const, message: 正文, data: 引用, extra };
  const 已写全 = () => 原页有效() && getLastMessageId() === 结果楼 && 是本次(楼层, 'user') && 是本次(结果楼, 'assistant');
  const 可等待 = () => 原页有效() && getLastMessageId() <= 结果楼 && (getLastMessageId() < 楼层 || 是本次(楼层, 'user')) &&
    (getLastMessageId() < 结果楼 || 是本次(结果楼, 'assistant'));
  let 写入错误: unknown;
  try { await 等待读回写入(() => createChatMessages([用户, 助手]), 已写全, 可等待); }
  catch (error) { 写入错误 = error; }
  if (!原页有效()) return false;
  if (写入错误 instanceof 楼层读回超时) throw 写入错误;
  if (getLastMessageId() === 楼层 && 是本次(楼层, 'user')) {
    await 等待读回写入(() => createChatMessages([助手]), 已写全, 可等待);
  } else if (写入错误 && !已写全()) throw 写入错误;
  if (!已写全()) return false;
  const 用户选项 = { type: 'message', message_id: 楼层 } as const;
  if (!_.isEqual(读快照变量(用户选项).stat_data, data.stat_data)) 写快照变量(data, 用户选项);
  const 助手选项 = { type: 'message', message_id: 结果楼 } as const;
  if (!_.isEqual(getVariables(助手选项).xingyun_snapshot_ref, 引用.xingyun_snapshot_ref) || getVariables(助手选项).stat_data) {
    replaceVariables(引用, 助手选项);
  }
  return _.isEqual(读快照变量(助手选项).stat_data, data.stat_data);
}

class 楼层读回超时 extends Error {
  constructor() { super('聊天楼层写入尚未确认，请查看最新楼层。'); }
}

async function 等待读回写入(写: () => Promise<void>, 已写全: () => boolean, 可等待: () => boolean) {
  let 停止检查 = false;
  // 酒馆助手先追加楼层，再等待界面刷新和消息事件。
  const 写入 = 写().catch(error => {
    if (停止检查 || 已写全()) console.warn('[星陨之后·操作] 楼层写入后的刷新失败', error);
    else throw error;
  });
  const 读回 = async () => {
    const 截止 = Date.now() + 2000;
    while (!停止检查 && 可等待() && !已写全()) {
      if (Date.now() >= 截止) throw new 楼层读回超时();
      await new Promise<void>(resolve => setTimeout(resolve, 25));
    }
  };
  try { await Promise.race([写入, 读回()]); }
  finally { 停止检查 = true; }
}

function 恢复末尾操作楼() {
  if (!新版聊天可写()) return;
  const 楼层 = getLastMessageId(), 引用 = 读操作楼引用(楼层);
  if (!引用 || 脚本操作锁定()) return;
  void 执行聊天楼层操作(async 版本 => {
    const 票据 = { 聊天: SillyTavern.getCurrentChatId(), 楼层, 页: 0 };
    const { stat_data: s } = 读快照变量({ type: 'message', message_id: 楼层 });
    const 用户 = 读当前消息页(楼层);
    const 修炼 = 引用.类型 === '修炼', 键 = 修炼 ? 修炼楼层键 : 战斗记录键;
    const 最近 = 修炼 ? s.修炼.最近结算 : s.战斗;
    const 事实 = 修炼 ? 修炼记录文本(最近.事实) : (() => {
      const 文 = 战斗正文事实(s, 最近, 转义战斗名称);
      return 文.动作 + 文.结尾 + '\n\n' + 战斗占位;
    })();
    const 已追加 = () => {
      const 结果 = getLastMessageId() === 楼层 + 1 && 读当前消息页(楼层 + 1);
      return Boolean(结果 && 结果.role === 'assistant' && 结果.extra?.[键]?.编号 === 引用.编号 && 结果.extra[键].回合 === 引用.回合);
    };
    await 等待读回写入(() => createChatMessages([{ role: 'assistant', message: 事实, data: 引用操作快照(引用), extra: { [键]: 用户?.extra[键] } }]),
      已追加, () => 同一场地(票据, 版本) && (getLastMessageId() === 楼层 || 已追加()));
  }).catch(error => console.warn('[星陨之后·操作] 恢复结果楼失败', error));
}
