const 剧情参考键 = 'xingyun_plot_reference';
const 剧情参考标题 = '【星陨之后·本轮参考】';
const 剧情推进时限 = 15_000;

type 剧情补充 = { 依据: string[]; 内容: string; 待核实: boolean };
type 剧情连接 = 'UnbirthDB' | '正文 AI';
type 剧情参考 = {
  纪要: 召回记录[];
  结果: '跳过' | '不可用' | '成功' | '失败';
  补充: 剧情补充[];
  耗时?: number;
  连接?: 剧情连接;
};
type 剧情请求位置 = { 聊天: string; 楼层: number; 原文: string };
type 剧情补充结果 = Omit<剧情参考, '纪要'> & { 指令?: string };
type 剧情数据库接口 = { callAI?: (消息: RolePrompt[]) => Promise<string | null> };

let 待接收剧情补充: { 位置: 剧情请求位置; 依据: Set<string>; 结果?: 剧情补充结果 } | undefined;
let 待保存剧情参考: { 位置: 剧情请求位置; 记录: 剧情参考 } | undefined;
let 取消剧情补充: (() => void) | undefined;

function 剧情推进原文(文本: string) {
  const 旧版 = /^以下是用户本轮输入与剧情推进助手的分析（仅供正文 AI 参考）：\s*<本轮用户输入>\r?\n([\s\S]*?)\r?\n<\/本轮用户输入>\s*以上是用户本轮输入，以下是剧情推进助手的场景分析结果。/;
  return 旧版.exec(文本)?.[1] ?? 文本;
}

function 剧情推进意图(输入: string) {
  const 文 = 人物输入正文(输入);
  if (!文 || /^\[(?:系统操作|战斗操作|修炼操作)\]/.test(文)
      || /(?:别|不要|不用|无需|不必)(?:再)?(?:调用|让)?(?:剧情推进助手|助手分析|分析)/.test(文)) return;
  if (/^(?:[【\[]剧情推进[】\]]|(?:请|帮我|请你)?(?:让)?(?:剧情推进助手|助手)[：:\s，,]*(?:请|帮我)?(?:分析|解释|核对|对照)|(?:请你|请|帮我)分析|分析一下)/.test(文)) return '明确';
  if (纪要对照表达.test(文)) return '对照';
}

function 准备剧情推进(输入: string, 来自输入框 = false) {
  const 原文 = 剧情推进原文(输入);
  const 意图 = 剧情推进意图(原文);
  if (!意图) return null;
  const 末 = getLastMessageId();
  const s = 读状态楼层(末)?.状态;
  if (!s?.开局?.已完成) return null;
  const 召回 = 组装纪要召回(s, 原文, 末);
  if (意图 === '对照' && !召回.需对照) return null;

  const 尾楼 = getChatMessages(末)[0];
  const 已入楼 = !来自输入框 && 尾楼?.role === 'user' && !尾楼.is_hidden && 尾楼.message.trim() === 原文.trim();
  const 楼层 = 已入楼 ? 末 : 末 + 1;
  const 聊天 = SillyTavern.getCurrentChatId();
  const 待 = 待接收剧情补充;
  if (待?.位置.聊天 === 聊天 && 待.位置.楼层 === 楼层 && 待.位置.原文 === 原文.trim()) return null;
  const 上幕 = getChatMessages(`0-${末}`, { role: 'assistant', hide_state: 'unhidden' }).at(-1);
  const 人物 = 形成人物焦点(s, 原文, 楼层, 'normal', false)?.正文;
  const 日结 = s.记录?.结算;
  const 最近修炼 = s.修炼?.最近结算;
  const 战斗 = s.战斗 && 选状态字段(s.战斗, ['结果', '回合', '对手']);
  const 资料: Record<string, unknown> = {
    当前状态: { 主角: 当前主角(s), 地点: 当前世界场景(s).地点, 天数: s.世界?.天数, 时间: s.世界?.时间, 天气: s.世界?.天气 },
    ...(人物 && { 人物与支线: 人物 }),
    当前情感反应: 生成情感提示(s, 原文, 楼层, 'normal', false),
    ...(日结?.报告天数 === s.世界?.天数 && 日结?.报告 && { 换日结算: String(日结.报告).slice(0, 450) }),
    ...(战斗?.结果 && { 战斗结果: { ...战斗, 对手: 战斗.对手?.名称 } }),
    ...(最近修炼 && 上幕 && 最近修炼.楼层 === 上幕.message_id && 最近修炼.页 === 读当前消息页(上幕.message_id)?.swipe_id
      && { 修炼结算: 最近修炼.事实 }),
    ...(上幕 && 上幕.message_id > 0 && { 上一幕: 人物输入正文(上幕.message).slice(-650) }),
    ...Object.fromEntries(召回.候选.map(项 => [项.编号, 选状态字段(项, ['地点', '摘要', '来源'])])),
  };
  const 票据 = { 位置: { 聊天, 楼层, 原文: 原文.trim() }, 依据: new Set(Object.keys(资料)) };
  待接收剧情补充 = 票据;
  return { 票据, 资料: 快照JSON(资料) };
}

function 接收剧情补充(票据: unknown, 输出: string | null, 耗时: number, 指令?: string, 连接?: 剧情连接) {
  const 待 = 待接收剧情补充;
  if (!待 || 票据 !== 待 || 待.位置.聊天 !== SillyTavern.getCurrentChatId()) return;
  let 补充: 剧情补充[] = [];
  let 结果: 剧情参考['结果'] = '失败';
  try {
    if (输出) {
      const 数据 = JSON.parse(输出.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i, '$1'));
      const 格式 = z.array(z.object({ 依据: z.array(z.string().trim().min(1)).min(1).max(4),
        内容: z.string().trim().min(1).max(180), 待核实: z.boolean() }).strict()).max(3);
      补充 = 格式.parse(数据);
      if (!补充.every(项 => 项.依据.every(键 => 待.依据.has(键)))) throw Error('补充引用不存在的资料');
      结果 = '成功';
    }
  } catch (error) {
    补充 = [];
    console.warn('[星陨之后·剧情推进] 补充未通过校验，本轮继续正文。', error instanceof SyntaxError ? 'JSON 无效' : '格式或依据无效');
  }
  待.结果 = { 结果, 补充, 耗时: Math.max(0, Math.round(耗时)), 指令: 指令?.trim().slice(0, 350), 连接 };
}

async function 请求剧情补充(计划: NonNullable<ReturnType<typeof 准备剧情推进>>, 数据库: 剧情数据库接口 | undefined, signal?: AbortSignal) {
  const 开始 = performance.now();
  const 消息: RolePrompt[] = [
    { role: 'system', content: 剧情推进系统提示.trim() },
    { role: 'user', content: 剧情推进用户提示.trim().replace(/\$XY_CONTEXT|\$8/g, 标记 => 标记 === '$8' ? 计划.票据.位置.原文 : 计划.资料) },
  ];
  let 连接: 剧情连接 | undefined;
  let 已停止 = false;
  let 解除等待!: (返回值: null) => void;
  const 已结束 = new Promise<null>(resolve => { 解除等待 = resolve; });
  const 停止 = () => {
    已停止 = true;
    解除等待(null);
  };
  const 发送 = async () => {
    if (typeof 数据库?.callAI === 'function') {
      连接 = 'UnbirthDB';
      try {
        const 输出 = await 数据库.callAI(消息);
        if (输出?.trim()) return 输出;
      } catch {
        console.warn('[星陨之后·剧情推进] UnbirthDB 连接不可用。');
      }
    }
    if (已停止) return null;
    连接 = '正文 AI';
    return await generateRaw({ ordered_prompts: 消息, should_silence: true, max_chat_history: 0 });
  };
  取消剧情补充 = 停止;
  signal?.addEventListener('abort', 停止, { once: true });
  const 定时 = setTimeout(停止, 剧情推进时限);
  let 输出: string | null = null;
  try {
    输出 = await Promise.race([发送(), 已结束]);
  } catch {
    console.warn('[星陨之后·剧情推进] 补充请求失败，本轮继续正文。');
  } finally {
    clearTimeout(定时);
    signal?.removeEventListener('abort', 停止);
    if (取消剧情补充 === 停止) 取消剧情补充 = undefined;
  }
  if (!signal?.aborted) 接收剧情补充(计划.票据, 输出, performance.now() - 开始, 剧情推进注入指令, 连接);
}

function 记录剧情参考(玩家: 剧情请求位置, 召回: ReturnType<typeof 组装纪要召回>, 可用补充: boolean) {
  const 待 = 待接收剧情补充;
  const 原文 = 玩家.原文.trim();
  const 此轮 = 可用补充 && 待?.位置.聊天 === 玩家.聊天 && 待.位置.楼层 === 玩家.楼层 && 待.位置.原文 === 原文 ? 待 : undefined;
  if (此轮 && !此轮.结果) return '';
  const 意图 = 可用补充 ? 剧情推进意图(原文) : undefined;
  const 详情: 剧情补充结果 = 此轮?.结果 ?? { 结果: 意图 === '明确' || (意图 === '对照' && 召回.需对照) ? '不可用' : '跳过', 补充: [] };
  const { 指令, ...记录 } = 详情;
  待保存剧情参考 = { 位置: 玩家, 记录: { 纪要: 召回.候选, ...记录 } };
  return 记录.补充.length ? `${剧情参考标题}\n${指令 || '以玩家原文和已结算状态为准，待核实项保持待核实。'}\n${快照JSON(记录.补充)}` : '';
}

function 挂剧情推进() {
  const 宿 = (window.parent ?? window) as Window & { xingyunPlotBridge?: object; AutoCardUpdaterAPI?: 剧情数据库接口 };
  const 接口 = { prepare: 准备剧情推进, complete: 接收剧情补充 };
  宿.xingyunPlotBridge = 接口;
  const 清除 = () => {
    待接收剧情补充 = undefined;
    待保存剧情参考 = undefined;
    取消剧情补充?.();
  };
  const 监听 = [
    eventOn('xingyun_npc_deleted', 清除),
    eventMakeLast(tavern_events.GENERATION_AFTER_COMMANDS, async (类型, 选项, 预览) => {
      if (类型 !== 'normal' || 预览 || 选项?.automatic_trigger || 选项?.quiet_prompt || 选项?.signal?.aborted
          || Mvu.isDuringExtraAnalysis() || 取消剧情补充) return;
      const 输入框 = String($('#send_textarea').val() ?? '').trim();
      const 尾楼 = getChatMessages(getLastMessageId())[0];
      const 输入 = 输入框 || (尾楼?.role === 'user' && !尾楼.is_hidden ? 尾楼.message : '');
      if (剧情推进原文(输入) !== 输入) return;
      const 计划 = 准备剧情推进(输入, Boolean(输入框));
      if (计划) await 请求剧情补充(计划, 宿.AutoCardUpdaterAPI, 选项?.signal);
    }),
    eventOn(tavern_events.GENERATION_ENDED, 清除),
    eventOn(tavern_events.CHAT_CHANGED, 清除),
    eventOn(tavern_events.GENERATION_STOPPED, 清除),
    eventOn(tavern_events.MESSAGE_RECEIVED, async 楼层 => {
      const 待 = 待保存剧情参考;
      if (!待 || 待.位置.聊天 !== SillyTavern.getCurrentChatId() || 楼层 !== 待.位置.楼层 + 1) return;
      const 玩家 = getChatMessages(待.位置.楼层)[0], 回复 = getChatMessages(楼层)[0];
      if (玩家?.role !== 'user' || 剧情推进原文(玩家.message) !== 待.位置.原文 || 回复?.role !== 'assistant') return;
      清除();
      try {
        await setChatMessages([{ message_id: 楼层, message: 回复.message, extra: { ...回复.extra, [剧情参考键]: 待.记录 } }], { refresh: 'none' });
      } catch (error) { console.warn('[星陨之后·剧情推进] 本轮参考保存失败。', error); }
    }),
  ];
  $(window).one('pagehide', () => {
    if (宿.xingyunPlotBridge === 接口) delete 宿.xingyunPlotBridge;
    监听.forEach(项 => 项.stop());
    清除();
  });
}
