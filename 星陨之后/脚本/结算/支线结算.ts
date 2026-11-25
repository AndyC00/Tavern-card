function 本轮玩家输入() {
  const 末 = getLastMessageId();
  const 玩家 = 末 >= 0 ? getChatMessages(`0-${末}`, { role: 'user', hide_state: 'unhidden' }).filter(m => m.role === 'user').at(-1) : undefined;
  return 玩家 && { ...玩家, message: 剧情推进原文(玩家.message) };
}

function 结算人物支线(s: 状态提示记录, 前: 状态提示记录 | null) {
  const 反馈 = s.记录?.支线反馈;
  if (s.记录) delete s.记录.支线反馈;
  if (!前?.开局?.已完成) return;
  const 主 = 前.全局?.当前路线;
  for (const [名, 人] of Object.entries(s.人物 ?? {}) as [string, 状态提示记录][]) {
    if (!plain(人) || 名 === 主) continue;
    const 旧支线 = 前.人物?.[名]?.支线 ?? {};
    const 表 = ensure(人, ['支线']);
    for (const 键 of new Set([...Object.keys(旧支线), ...Object.keys(表)])) {
      if (开局字段待补(前, '人物', 名, '支线', 键, '阶段')) continue;
      if (旧支线[键]) 表[键] = clone(旧支线[键]);
      else delete 表[键];
    }
  }
  if (!反馈 || 反馈.人物 === 主 || !反馈.已发生?.trim()) return;
  const 名 = 反馈.人物, 键 = 反馈.支线, 人 = s.人物?.[名];
  const 定义 = 人物支线表.find(项 => 项.人 === 名 && 项.键 === 键);
  if (!plain(人) || !定义 || ['阵亡', '未出现'].includes(人.状态) || ['植物人', '尸变'].includes(人.身体) ||
      开局字段待补(前, '人物', 名, '支线', 键, '阶段')) return;
  const 原 = 前.人物?.[名]?.支线?.[键];
  const 阶段 = num(原?.阶段, 0);
  if (阶段 >= 5 || 阶段 !== 反馈.原阶段 || !灾变已经发生(s) || s.战斗?.结果 === '交战中') return;
  const 用户 = 本轮玩家输入(), 文本 = 用户?.message ?? '';
  const 当前消息 = getChatMessages(getLastMessageId())[0];
  const 事实 = 反馈.已发生.trim();
  if (当前消息?.role !== 'assistant' || 当前消息.is_hidden ||
    !当前消息.message.replace(变量块, '').includes(事实) || /尚未|听说|将要|可能|或许|计划|打算|假如/.test(事实)) return;
  const 隐线 = 反馈.暗线 === true;
  if (隐线) {
    if (!失散状态.includes(人.状态) || !/暗线|切换视角|独立场景|镜头转向/.test(文本) || !世界动态点名(s, 文本, 名)
      || 人.暗线?.近况 === 前.人物?.[名]?.暗线?.近况 || !人.暗线?.近况?.trim()) return;
    if (定义.势力) {
      const 势力 = 势力_表.find(项 => 项.名 === 定义.势力);
      if (!势力 || 计算势力钟(势力, s.势力?.[势力.名], s.世界.天数, s.世界.天数).状态 !== '活跃') return;
    }
  } else {
    if (!支线当前情境(s, 定义, 阶段)) return;
    const 候选 = 形成人物焦点(前, 文本, 用户?.message_id ?? -1, 'normal', false).支线;
    if (候选?.人 !== 名 || 候选.键 !== 键 || 候选.依据 === '结果回顾') return;
    if (候选.重逢后) {
      const 重逢 = 反馈.重逢证据?.trim(), 正文 = 当前消息.message.replace(变量块, '');
      if (!重逢 || 重逢 === 事实 || !正文.includes(重逢) || /听说|可能|没有|未见|如果/.test(重逢) ||
        !(定义.线索.test(事实) || 支线明确专名[键]?.test(事实))) return;
    }
  }
  ensure(人, ['支线'])[键] = { 阶段: 阶段 + 1, 备注: 隐线 ? 原?.备注 ?? '' : 事实.slice(0, 240) };
}
