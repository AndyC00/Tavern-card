const 空补丁结算键 = 'xingyun_empty_patch';
const 正式回复类型 = ['normal', 'regenerate', 'swipe', 'continue', 'appendFinal'];
let 继续基准: { 聊天: string; 楼层: number; 页: number; 正文: string; 变量: ReturnType<typeof Mvu.getMvuData> } | undefined;

function 读取续写基准() {
  if (!继续基准 || 继续基准.聊天 !== SillyTavern.getCurrentChatId() || 继续基准.楼层 !== getLastMessageId()) return;
  const 楼 = 读当前消息页(继续基准.楼层);
  if (楼?.role === 'assistant' && !楼.is_hidden && (楼.swipe_id ?? 0) === 继续基准.页) return 继续基准;
}

function 补丁块(正文: string) {
  return [...正文.matchAll(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>/gi)].map(项 => 项[0]);
}

function 剧情补丁命令(块: string) {
  const 匹配 = 块.match(/<JSONPatch>([\s\S]*?)<\/JSONPatch>/i);
  if (!匹配) return [];
  try {
    const 条目 = JSON.parse(匹配[1]);
    return Array.isArray(条目) ? 条目.filter(项 => ['add', 'replace', 'remove', 'move', 'delta'].includes(项?.op) &&
      typeof 项.path === 'string') : [];
  } catch { return []; }
}

function 已有续写块(原文: string) {
  const 基准 = 读取续写基准();
  if (!基准) return [];
  const 原 = 补丁块(基准.正文), 新 = 补丁块(原文);
  return 原.every((块, i) => 块 === 新[i]) ? 原 : [];
}

function 略过已结算续写命令(commands: Mvu.CommandInfo[], 原文: string) {
  const 原块 = 已有续写块(原文);
  if (!原块.length) return;
  let 个数 = 原块.reduce((合, 块) => 合 + 剧情补丁命令(块).length, 0);
  if (!个数) {
    const 原 = 原块.join('\n');
    while (个数 < commands.length && commands[个数].full_match && 原.includes(commands[个数].full_match)) 个数++;
  }
  if (补丁块(原文).length === 原块.length) commands.splice(0);
  else if (个数 > 0) commands.splice(0, 个数);
}

function 空补丁落点(楼层: number) {
  if (楼层 <= 0 || 楼层 !== getLastMessageId()) return;
  const 消息 = 读当前消息页(楼层);
  if (消息?.role !== 'assistant' || 消息.is_hidden) return;
  const 签名 = JSON.stringify([SillyTavern.getCurrentChatId(), 楼层, 消息.swipe_id ?? 0,
    世界动态散列(消息.message.replace(/\s*<StatusPlaceHolderImpl\s*\/>\s*$/i, '').trimEnd())]);
  return { 签名, 消息 };
}

function 标记空补丁结算(变量: Record<string, unknown>, 原文: string) {
  if (!原文) return;
  const 落点 = 空补丁落点(getLastMessageId());
  if (落点) 变量[空补丁结算键] = 落点.签名;
}

function 挂空补丁结算() {
  if (!tavern_events.MESSAGE_RECEIVED) return;
  eventOn(tavern_events.GENERATION_AFTER_COMMANDS, (类型, _选项, 预览) => {
    if (预览) return;
    继续基准 = undefined;
    if (类型 !== 'continue' && 类型 !== 'appendFinal') return;
    const 楼层 = getLastMessageId();
    const 消息 = 读当前消息页(楼层);
    if (消息?.role !== 'assistant') return;
    const 档 = 读状态楼层(楼层);
    const 变量 = 档 && { ...Mvu.getMvuData(档.选项), stat_data: 档.状态 };
    if (变量?.stat_data?.开局?.已完成) 继续基准 = { 聊天: SillyTavern.getCurrentChatId(), 楼层,
      页: 消息.swipe_id ?? 0, 正文: 消息.message, 变量: clone(变量) };
  });

  eventMakeLast(tavern_events.MESSAGE_RECEIVED, async (楼层, 类型) => {
    if (!正式回复类型.includes(类型) || Mvu.isDuringExtraAnalysis()) return;
    const 落点 = 空补丁落点(楼层);
    if (!落点) return;
    const 选项 = { type: 'message', message_id: 楼层 } as const;
    const 当前 = getVariables(选项);
    if (当前[空补丁结算键] === 落点.签名) return;
    const 新补丁 = 补丁块(落点.消息.message).slice(已有续写块(落点.消息.message).length);
    const 上楼 = 读状态楼层(楼层 - 1);
    const 基准 = 读取续写基准()?.变量 ?? (上楼 && { ...Mvu.getMvuData(上楼.选项), stat_data: 上楼.状态 });
    if (!基准?.stat_data?.开局?.已完成) return;
    try {
      const 数据 = { ...clone(基准), ...当前, stat_data: clone(基准.stat_data), [空补丁结算键]: 落点.签名 };
      delete 数据[确定操作键];
      const 待补丁 = 新补丁.filter(块 => 剧情补丁命令(块).length || /_\.(?:set|add|insert|remove|assign)\(/i.test(块));
      let 新 = 数据;
      if (待补丁.length && typeof Mvu.parseMessage === 'function') {
        新 = await Mvu.parseMessage(待补丁.join('\n'), 数据) ?? 数据;
      } else 结算(数据, 基准.stat_data, [], [], [], 落点.消息.message);
      if (空补丁落点(楼层)?.签名 === 落点.签名) {
        写快照变量({ ...新, [空补丁结算键]: 落点.签名 }, 选项);
        调度搜刮分类(新.stat_data);
      }
    } catch (error) {
      console.error('[星陨之后·结算] 空补丁继承失败', error);
    }
  });
}
