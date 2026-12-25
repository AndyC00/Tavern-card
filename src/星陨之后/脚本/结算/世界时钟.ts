const 一日分钟 = 1440;
const 时间推进上限 = 一日分钟 * 36600;
const 默认推进分钟 = 30;
const 灵气冲击日 = 1;
const 灵气冲击时间 = '11:50';
type 游戏时钟 = { 天数: number; 时间: string; 时段: string };

function 时间分钟(时间: unknown) {
  const 匹配 = typeof 时间 === 'string' && /^(\d{1,2}):([0-5]\d)$/.exec(时间);
  return 匹配 && Number(匹配[1]) <= 23 ? Number(匹配[1]) * 60 + Number(匹配[2]) : null;
}

function 按分钟推进(世界: 状态提示记录 | undefined, 经过: number): 游戏时钟 | undefined {
  const 原分钟 = 时间分钟(世界?.时间), 原天 = 世界?.天数;
  if (原分钟 === null || !Number.isSafeInteger(原天) || !Number.isSafeInteger(经过) || 经过 < 0 || 经过 > 时间推进上限) return;
  const 分钟 = 原分钟 + 经过, 日内 = 分钟 % 一日分钟;
  const 时间 = `${String(Math.floor(日内 / 60)).padStart(2, '0')}:${String(日内 % 60).padStart(2, '0')}`;
  return { 天数: 原天 + Math.floor(分钟 / 一日分钟), 时间, 时段: 世界时段(时间, '') };
}

function 是有效时间推进分钟(分钟: unknown) {
  return Number.isSafeInteger(分钟) && Number(分钟) >= 0 && Number(分钟) <= 时间推进上限;
}

function 已提交时间推进(s: 状态提示记录, 前: 状态提示记录 | null) {
  if (是有效时间推进分钟(s.记录?.时间推进?.分钟)) return true;
  if (!前?.世界) return false;
  const 原 = 世界绝对分钟(前.世界), 目标 = 读取推进目标(clone(s), 前);
  return 原 !== undefined && 目标 !== undefined && 世界绝对分钟(目标) !== 原;
}

function 读取推进目标(s: 状态提示记录, 前: 状态提示记录 | null) {
  const 经过 = s.记录?.时间推进?.分钟;
  if (s.记录) delete s.记录.时间推进;
  if (!s.世界 || !前?.世界) return;
  if (Number.isSafeInteger(经过)) return 按分钟推进(前.世界, 经过) ?? 按分钟推进(前.世界, 0);
  const 从 = 时间分钟(前.世界.时间), 到 = 时间分钟(s.世界.时间);
  if (从 === null || 到 === null) {
    const 时间 = s.世界.时间;
    return { 天数: s.世界.天数, 时间, 时段: 世界时段(时间, s.世界.时段) };
  }
  const 天差 = s.世界.天数 - 前.世界.天数;
  if (天差 < 0) return 按分钟推进(前.世界, 0);
  const 差 = 天差 * 一日分钟 + 到 - 从;
  return 按分钟推进(前.世界, 差 < 0 && 天差 === 0 ? 差 + 一日分钟 : 差) ?? 按分钟推进(前.世界, 0);
}

function 距灵气冲击(s: 状态提示记录) {
  if (!s.开局?.已完成 || !['灾变前一天', '陨石当天'].includes(s.开局.时间点) || 灾变已经发生(s)) return;
  const 日 = s.世界?.天数, 分 = 时间分钟(s.世界?.时间);
  if (!Number.isSafeInteger(日) || 分 === null) return;
  return Math.max(0, (灵气冲击日 - 日) * 一日分钟 + 时间分钟(灵气冲击时间)! - 分);
}

function 比较灵气冲击时钟(时钟: 游戏时钟) {
  const 分 = 时间分钟(时钟.时间);
  if (分 === null) return;
  return (时钟.天数 - 灵气冲击日) * 一日分钟 + 分 - 时间分钟(灵气冲击时间)!;
}

function 是灵气冲击现场(s: 状态提示记录, 前: 状态提示记录 | null) {
  if (!前?.世界 || !灾变已经发生(s)) return false;
  return !灾变已经发生(前) || 前.开局?.灵气冲击已发生 === true &&
    前.世界.天数 === 灵气冲击日 && 前.世界.时间 === 灵气冲击时间;
}

function 灵气冲击剧情提示(s: 状态提示记录) {
  const 剩余 = 距灵气冲击(s);
  if (剩余 === undefined) return '';
  return `【灵气冲击时钟】第 ${灵气冲击日} 天 ${灵气冲击时间} 触发，距今 ${剩余} 分钟。角色事先不知情。时间到达时正文写冲击现场并停下，本轮时间至多经过 ${剩余} 分钟，取消本轮剩余快进。冲击前维持现代世界。`;
}

function 触发灵气冲击(s: 状态提示记录) {
  s.开局.灵气冲击已发生 = true;
  Object.assign(s.世界, { 天数: 灵气冲击日, 时间: 灵气冲击时间,
    时段: 世界时段(灵气冲击时间, ''), 灵气浓度: '普通' });
  Object.assign(ensure(s.世界, ['威胁对比']), { 周边最强丧尸: 1, 周边最强异兽: 1 });
  Object.assign(ensure(s, ['通讯']), { 设备: '无', 范围: '仅身边' });
  const 记 = ensure(s, ['记录']);
  记.最近事件 = [...(Array.isArray(记.最近事件) ? 记.最近事件 : []), '第1天 11:50：陨石落下，灵气冲击席卷全球。'];
}

function 恢复灾前状态(s: 状态提示记录, 前: 状态提示记录) {
  s.开局.灵气冲击已发生 = false;
  s.世界.灵气浓度 = 前.世界.灵气浓度 ?? '稀薄';
  Object.assign(ensure(s.世界, ['威胁对比']), { 周边最强丧尸: 0, 周边最强异兽: 0 });
  Object.assign(ensure(s, ['通讯']), { 设备: 前.通讯?.设备 ?? '手机', 范围: 前.通讯?.范围 ?? '正常（灾变前）' });
  for (const [名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
    if (!plain(人?.实力)) continue;
    const 原 = 前.人物?.[名]?.实力;
    Object.assign(人.实力, { 阶位: 0, 主异能: clone(原?.主异能 ?? { 名称: '无', 品级: 'F' }), 副异能: {} });
  }
}

function 跳时剧情提示(s: 状态提示记录, 输入: string) {
  const 文 = 输入.normalize('NFKC').trim();
  const 选择 = 本轮攻城决定(s, { message: 文, message_id: -1 });
  const 等待 = 待决定攻城(s).filter(([编号]) => 编号 !== 选择?.编号);
  if (等待.length) return `【攻城待决定】${等待.map(([编号]) => 编号).join('、')}。正文停在当前时间，允许查询、讨论，以及明确选择守城、撤离、交给守军或等待。`;
  if (!文 || /^(?:先不|不要|不想|如果|假如|能不能)|[？?]/.test(文)) return '';
  const 指定日 = /(?:快进|跳到|跳转)\s*(?:到|至)?\s*第\s*(\d+)\s*天/.exec(文);
  const 经过日 = /(?:跳过|快进|等待|休整|休息|闭关)\s*(\d+)\s*(天|周|星期|个月|年)/.exec(文) ?? /^(\d+)\s*(天|周|星期|个月|年)后/.exec(文);
  const 当天 = s.世界.天数;
  let 目标日 = 指定日 ? Number(指定日[1]) : 当天;
  if (!指定日 && 经过日) {
    const 数量 = Number(经过日[1]), 单位 = 经过日[2];
    if (单位 === '个月') {
      const 日历 = 末日日期(当天), 月数 = 日历.月 - 1 + 数量;
      const 月 = 月数 % 12, 年差 = Math.floor(月数 / 12);
      目标日 += 年差 * 365 + 末日月长.slice(0, 月).reduce((和, 天) => 和 + 天, 0)
        + Math.min(日历.日, 末日月长[月]) - 1 - 日历.年内;
    } else 目标日 += 数量 * (单位 === '天' ? 1 : 单位 === '年' ? 365 : 7);
  }
  if (!Number.isSafeInteger(目标日) || 目标日 <= 当天) return '';
  const 阻断 = 攻城阻断日(s, 目标日, 选择?.编号);
  if (阻断 === undefined) return '';
  return 阻断 <= 当天 ? '【本轮跳时】当前攻城尚待应对。正文停在玩家作决定的时刻。'
    : `【本轮跳时】第 ${阻断} 天有需要玩家决定的攻城。正文只写到事件来临，停在玩家作决定前。本次剩余时间作废。`;
}
