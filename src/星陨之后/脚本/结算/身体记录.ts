type 身体记录项目 = '口腔' | '阴道' | '肛门' | '无保护内射';
type 身体记录申请 = { 人物: string; 项目: 身体记录项目; 增加?: number; 对象?: string; 地点?: string; 依据: string };
type 身体记录回执 = { 轮次: string; 额度: Record<string, number>; 近期: string[]; 欲系修为?: 欲系修为回执 };
type 身体记录上下文 = { 前: 状态提示记录; 正文: string; 初始化: Set<string>; 匹配依据?: ReturnType<typeof 创建身体依据匹配> };
const 身体记录项目表: 身体记录项目[] = ['口腔', '阴道', '肛门', '无保护内射'];
const 身体记录数值上界 = 999999999;

function 是身体记录申请(值: unknown): 值 is 身体记录申请 {
  if (!plain(值)) return false;
  return typeof 值.人物 === 'string' && 值.人物.trim().length > 0 &&
    身体记录项目表.includes(值.项目) &&
    (值.增加 === undefined || Number.isInteger(值.增加) && 值.增加 >= 1 && 值.增加 <= 3) &&
    (值.对象 === undefined || typeof 值.对象 === 'string') &&
    (值.地点 === undefined || typeof 值.地点 === 'string') &&
    typeof 值.依据 === 'string' && 值.依据.trim().length >= 2 && 值.依据.trim().length <= 240;
}

function 身体记录初始化项(前: 状态提示记录, 路径: string[]) {
  const 项 = 读开局缺项(前).find(项 => _.isEqual(项.路径, 路径));
  if (!项 || (前.人物?.[路径[1]]?.身体记录?.[路径[3]] ?? 0) > 0 || 路径.length !== 4 || 路径[0] !== '人物' || 路径[2] !== '身体记录' ||
    !身体记录项目表.includes(路径[3] as 身体记录项目)) return;
  const 输入 = 本轮玩家输入()?.message ?? '';
  if (开局补全是否适用(前, 项, 灾变已经发生(前), 世界动态点名(前, 输入, 路径[1]))) return 项;
}

// 在改道之后过滤；不把 set(old+1) 误当成合法增量。
function 过滤身体记录命令(commands: Mvu.CommandInfo[], 前: 状态提示记录, 通报: string[] = []) {
  const 受限 = (路: string[], 命令: Mvu.CommandInfo) => {
    if (!路.length) return true;
    if (路[0] === '记录') return 路.length === 1 || 路[1] === '身体记录回执';
    if (路[0] !== '人物') return false;
    if (路.length === 1) return true;
    if (路.length === 2) return Object.hasOwn(前.人物 ?? {}, 路[1]);
    if (路[2] !== '身体记录') return false;
    if (路.length === 3) return true;
    if (![...身体记录项目表, '受孕窗风险', '最近'].includes(路[3])) return false;
    const 项 = 身体记录初始化项(前, 路);
    if (项 && (命令.type === 'set' || 命令.type === 'insert')) {
      try {
        const 值 = JSON.parse(命令.args.at(-1)!);
        if (校验补全值(项, 值)) return false;
      } catch { /* 无效初始化保持只读。 */ }
    }
    return true;
  };
  for (let i = commands.length - 1; i >= 0; i--) {
    const 命令 = commands[i];
    const 路径们 = 命令.type === 'move' ? 命令.args.slice(0, 2) : 命令.args.slice(0, 1);
    if (命令.type === 'insert' && 命令.args.length === 3 || 命令.type === 'delete' && 命令.args.length === 2) {
      try {
        const 键 = JSON.parse(命令.args[1]);
        路径们[0] = 合路径([...拆路径(路径们[0]), String(键)]);
      } catch { 路径们[0] = 合路径([...拆路径(路径们[0]), String(命令.args[1]).replace(/^['"]|['"]$/g, '')]); }
    }
    if (路径们.some(路径 => 受限(拆路径(路径), 命令))) {
      通报.push('【身体记录】累计值、最近与回执只读，直接修改或父级覆盖已忽略；请提交身体记录反馈。');
      commands.splice(i, 1);
    } else if (_.isEqual(拆路径(路径们[0]), ['记录', '身体记录反馈']) && ['set', 'insert'].includes(命令.type)) {
      try {
        const 值 = JSON.parse(命令.args.at(-1)!);
        if (!Array.isArray(值) || 值.length > 64 || !值.every(是身体记录申请)) 通报.push('【身体记录】申请格式或数量无效，请提交最多64项合法事件数组。');
      } catch { 通报.push('【身体记录】事件值不是合法JSON。'); }
    }
  }
}

function 当前身体记录轮次() {
  const 楼 = getLastMessageId(), 消息 = 读当前消息页(楼);
  return JSON.stringify([楼 < 0 ? '' : SillyTavern.getCurrentChatId(), 楼, 消息?.swipe_id ?? 0]);
}

function 核销身体待补(s: 状态提示记录, 键们: Set<string>) {
  保存开局缺项(s, 读开局缺项(s).filter(项 => !(项.路径.length === 4 && 项.路径[0] === '人物' &&
    项.路径[2] === '身体记录' && 键们.has(JSON.stringify([项.路径[1], 项.路径[3]])))));
}

function 保护身体记录(s: 状态提示记录, 前: 状态提示记录, 写入: 开局写入内容[], 通报: string[]) {
  const 初始化 = new Set<string>();
  for (const 名 of new Set([...Object.keys(前.人物 ?? {}), ...Object.keys(s.人物 ?? {})])) {
    const 原 = 前.人物?.[名];
    // 已有记录不能借删除人物后重建、或改性别绕过保护。
    if (plain(原) && !plain(s.人物?.[名])) ensure(s, ['人物'])[名] = clone(原);
    const 人 = s.人物[名], 记 = ensure(人, ['身体记录']);
    for (const 项目 of 身体记录项目表) {
      const 路径 = ['人物', 名, '身体记录', 项目];
      const 项 = 身体记录初始化项(前, 路径);
      const 候选 = 写入.filter(写 => _.isEqual(写.路径, 路径)).at(-1);
      const 键 = JSON.stringify([名, 项目]);
      if (项 && 候选 && 校验补全值(项, 候选.值) && 记[项目] === 候选.值) {
        初始化.add(键);
      } else {
        const 旧值 = 原?.身体记录?.[项目] ?? 0;
        if (记[项目] !== 旧值) 通报.push(`【身体记录】${名}的${项目}总值只读，已保留原值。`);
        记[项目] = 旧值;
        if (旧值 > 0 && 开局字段待补(前, ...路径)) {
          初始化.add(键);
          通报.push(`【身体记录】${名}的${项目}已保留现有累计值并解除遗留待补。`);
        }
      }
    }
    记.受孕窗风险 = 原?.身体记录?.受孕窗风险 ?? 0;
    记.最近 = _.get(前, ['人物', 名, '身体记录', '最近'], '');
  }
  const 轮次 = 当前身体记录轮次(), 原执 = 前.记录?.身体记录回执;
  const 回执: 身体记录回执 = {
    轮次, 额度: 原执?.轮次 === 轮次 ? clone(原执.额度) : {}, 近期: clone(原执?.近期 ?? []),
  };
  ensure(s, ['记录']).身体记录回执 = 回执;
  核销身体待补(s, 初始化);
  return 初始化;
}

function 身体记录有效依据(s: 状态提示记录, 前: 状态提示记录, 申请: 身体记录申请, 正文: string,
  场景: 状态提示记录, 匹配: ReturnType<ReturnType<typeof 创建身体依据匹配>>) {
  const { 人物: 名 } = 申请;
  const 原 = 前.人物?.[名], 人 = 场景.人物?.[名];
  const 女性 = plain(原) && (原.性别 === '女' || 原.性别 !== '男' && 已知人物.includes(名) && !已知男.includes(名));
  if (!plain(原)) return '未找到已建档人物';
  if (!女性 || ['阵亡', '未出现'].includes(原.状态)) return '前状态身份或状态不符合记录条件';
  if (!plain(人) || ['阵亡', '未出现'].includes(人.状态)) return '事件时人物状态不符合记录条件';
  if (typeof 匹配 === 'string') return 匹配;
  const 输入 = 人物输入正文(本轮玩家输入()?.message ?? '');
  const 独立 = /暗线|切换视角|独立场景|镜头转向/.test(输入) && 世界动态点名(s, 输入, 名);
  if (独立) return;
  if (!人物实际在场(场景, 人)) return '事件时人物未确认在场';
  if (人物实际在场(前, 原)) return;
  if (['失散', '失踪', '被俘'].includes(原.状态) || !身体具名到场(场景, 前, 名, 正文, 匹配.起点)) {
    return '缺少先于事件的具名到场依据，单改位置不能授权';
  }
}

function 结算身体记录反馈(s: 状态提示记录, 前: 状态提示记录, 反馈: unknown, 正文: string,
  初始化: Set<string>, 通报: string[], 场景 = s, 匹配依据 = 创建身体依据匹配(正文, Object.keys(前.人物 ?? {}))) {
  if (!Array.isArray(反馈) || 反馈.length > 64) {
    if (反馈 !== undefined) 通报.push('【身体记录】申请格式或数量无效，未入账。');
    return;
  }
  const 回执: 身体记录回执 = s.记录.身体记录回执;
  for (const 申请 of 反馈) {
    if (!是身体记录申请(申请)) { 通报.push('【身体记录】事件格式无效，未入账。'); continue; }
    const 键 = JSON.stringify([申请.人物, 申请.项目]);
    const 指纹 = JSON.stringify([回执.轮次, 人物场景地点(场景), 申请.人物, 申请.项目, 身体标准化(申请.依据)]);
    if (回执.近期.some(旧 => 旧.normalize('NFKC') === 指纹)) continue;
    const 拒绝 = 身体记录有效依据(s, 前, 申请, 正文, 场景, 匹配依据(申请.依据));
    if (拒绝) { 通报.push(`【身体记录】${申请.人物}的${申请.项目}${拒绝}，未入账。`); continue; }
    const 记 = s.人物[申请.人物].身体记录, 已用 = 回执.额度[键] ?? 0;
    if (已用 >= 1 || 记[申请.项目] >= 身体记录数值上界) {
      通报.push(`【身体记录】${申请.人物}的${申请.项目}${已用 >= 1 ? '本楼额度已用' : '已达数值上界'}，未入账。`); continue;
    }
    if (开局字段待补(s, '人物', 申请.人物, '身体记录', 申请.项目)) {
      核销身体待补(s, new Set([键]));
      初始化.add(键);
      通报.push(`【身体记录】${申请.人物}的${申请.项目}历史初值尚未补齐，已沿用现有数值计入本次事件。`);
    }
    记[申请.项目] += 1;
    const { 对象 = '', 地点 = '' } = 申请;
    记.最近 = `时间　第 ${s.世界.天数} 天 ${s.世界.时间}\n对象　${对象.trim() || '未知'}\n地点　${地点.trim() || 人物场景地点(场景)}`;
    回执.额度[键] = 1;
    回执.近期 = [...回执.近期, 指纹].slice(-64);
    结算欲系事件(s, 前, 申请, 通报);
    if (申请.项目 === '无保护内射' && 生理(s.人物[申请.人物], 申请.人物, s.世界.天数).生理期 === '受孕窗') {
      记.受孕窗风险 = Math.min(身体记录数值上界, 记.受孕窗风险 + 1);
    }
  }
}
