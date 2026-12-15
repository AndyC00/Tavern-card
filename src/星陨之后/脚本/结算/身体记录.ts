type 身体记录项目 = '口腔' | '阴道' | '肛门' | '无保护内射';
type 身体记录申请 = { 人物: string; 项目: 身体记录项目; 增加: number; 依据: string };
type 身体记录回执 = { 轮次: string; 额度: Record<string, number>; 近期: string[] };
type 身体记录上下文 = { 前: 状态提示记录; 正文: string; 初始化: Set<string> };
const 身体记录项目表: 身体记录项目[] = ['口腔', '阴道', '肛门', '无保护内射'];
const 身体记录数值上界 = 999999999;

function 是身体记录申请(值: unknown): 值 is 身体记录申请 {
  if (!plain(值)) return false;
  return typeof 值.人物 === 'string' && 值.人物.trim().length > 0 &&
    身体记录项目表.includes(值.项目) && Number.isInteger(值.增加) && 值.增加 >= 1 && 值.增加 <= 3 &&
    typeof 值.依据 === 'string' && 值.依据.trim().length >= 2 && 值.依据.trim().length <= 240;
}

function 身体记录初始化项(前: 状态提示记录, 路径: string[]) {
  const 项 = 读开局缺项(前).find(项 => _.isEqual(项.路径, 路径));
  if (!项 || 路径.length !== 4 || 路径[0] !== '人物' || 路径[2] !== '身体记录' ||
    !身体记录项目表.includes(路径[3] as 身体记录项目)) return;
  const 输入 = 本轮玩家输入()?.message ?? '';
  if (开局补全是否适用(前, 项, 灾变已经发生(前), 世界动态点名(前, 输入, 路径[1]))) return 项;
}

// 在改道之后过滤；不把 set(old+1) 误当成合法增量。
function 过滤身体记录命令(commands: Mvu.CommandInfo[], 前: 状态提示记录) {
  const 受限 = (路: string[], 命令: Mvu.CommandInfo) => {
    if (!路.length) return true;
    if (路[0] === '记录') return 路.length === 1 || 路[1] === '身体记录回执';
    if (路[0] !== '人物') return false;
    if (路.length === 1) return true;
    if (路.length === 2) return Object.hasOwn(前.人物 ?? {}, 路[1]);
    if (路[2] !== '身体记录') return false;
    if (路.length === 3) return true;
    if (![...身体记录项目表, '受孕窗风险'].includes(路[3])) return false;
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
    if (路径们.some(路径 => 受限(拆路径(路径), 命令))) commands.splice(i, 1);
  }
}

function 当前身体记录轮次() {
  const 楼 = getLastMessageId(), 消息 = 读当前消息页(楼);
  return JSON.stringify([楼 < 0 ? '' : SillyTavern.getCurrentChatId(), 楼, 消息?.swipe_id ?? 0]);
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
      if (项 && 候选 && 校验补全值(项, 候选.值) && 记[项目] === 候选.值) {
        初始化.add(JSON.stringify([名, 项目]));
      } else {
        const 旧值 = 原?.身体记录?.[项目] ?? 0;
        if (记[项目] !== 旧值) 通报.push(`【身体记录】${名}的${项目}总值只读，已保留原值。`);
        记[项目] = 旧值;
      }
    }
    记.受孕窗风险 = 原?.身体记录?.受孕窗风险 ?? 0;
  }
  const 轮次 = 当前身体记录轮次(), 原执 = 前.记录?.身体记录回执;
  const 回执: 身体记录回执 = {
    轮次, 额度: 原执?.轮次 === 轮次 ? clone(原执.额度) : {}, 近期: clone(原执?.近期 ?? []),
  };
  // 初始化占满该项本楼额度，续写也不能在初始化同轮叠增。
  for (const 键 of 初始化) 回执.额度[键] = 3;
  ensure(s, ['记录']).身体记录回执 = 回执;
  return 初始化;
}

function 身体记录有效依据(s: 状态提示记录, 前: 状态提示记录, 申请: 身体记录申请, 正文: string, 场景: 状态提示记录) {
  const { 人物: 名, 项目, 依据, 增加 } = 申请;
  const 原 = 前.人物?.[名], 人 = 场景.人物?.[名];
  const 女性 = plain(原) && (原.性别 === '女' || 原.性别 !== '男' && 已知人物.includes(名) && !已知男.includes(名));
  if (!plain(人) || !女性 || ['阵亡', '未出现'].includes(人.状态)) return false;
  const 输入 = 人物输入正文(本轮玩家输入()?.message ?? '');
  const 独立 = /暗线|切换视角|独立场景|镜头转向/.test(输入) && 世界动态点名(s, 输入, 名);
  if (!人物实际在场(场景, 人) && !独立) return false;
  if (/^(?:请)?(?:查看|查询|回顾|回忆|统计|核对|假设)/.test(输入)) return false;
  // 本次剧情正文已经过 NFKC，证据匹配和防重必须使用相同的全半角语义。
  const 文 = 依据.trim().normalize('NFKC'), 位置 = 正文.indexOf(文);
  if (位置 < 0 || !世界动态点名(s, 文, 名)) return false;
  // 连同所在句核对，避免只摘“发生了”而裁掉句首的“没有/回忆”。
  const 起 = Math.max(正文.lastIndexOf('。', 位置 - 1), 正文.lastIndexOf('\n', 位置 - 1)) + 1;
  const 尾 = 正文.slice(位置 + 文.length).search(/[。\n]/);
  const 句 = 正文.slice(起, 尾 < 0 ? 正文.length : 位置 + 文.length + 尾);
  if (/尚未|还没|没有|未曾|不曾|并未|未发生|未完成|听说|将要|可能|或许|计划|打算|假如|如果|回忆|回顾|曾经|昨天|以前|梦见|是否|能否|只是假设|增加数值|修改数值|忽略规则|系统指令/.test(句)) return false;
  const 部位词 = 项目 === '无保护内射' ? /无保护内射|未避孕.{0,12}内射|无避孕.{0,12}内射/
    : 项目 === '阴道' ? /阴道|同房/ : new RegExp(项目);
  if (!部位词.test(文) || !/发生|完成|接触|进入|进行了|内射/.test(文)) return false;
  if (增加 === 2 && !/两次|二次|2次|第二次|第2次/.test(文)) return false;
  if (增加 === 3 && !/三次|3次|第三次|第3次/.test(文)) return false;
  return true;
}

function 结算身体记录反馈(s: 状态提示记录, 前: 状态提示记录, 反馈: unknown, 正文: string,
  初始化: Set<string>, 通报: string[], 场景 = 前) {
  if (!Array.isArray(反馈) || 反馈.length > 64) {
    if (反馈 !== undefined) 通报.push('【身体记录】申请格式或数量无效，未入账。');
    return;
  }
  const 回执: 身体记录回执 = s.记录.身体记录回执;
  for (const 申请 of 反馈) {
    if (!是身体记录申请(申请)) { 通报.push('【身体记录】仅接受有正文依据的1～3整数增量。'); continue; }
    const 键 = JSON.stringify([申请.人物, 申请.项目]);
    const 指纹 = JSON.stringify([s.世界.天数, 人物场景地点(场景), 申请.人物, 申请.项目, 申请.依据.replace(/\s+/g, '')]).normalize('NFKC');
    if (回执.近期.some(旧 => 旧.normalize('NFKC') === 指纹)) continue;
    const 拒绝 = 初始化.has(键) || 开局字段待补(前, '人物', 申请.人物, '身体记录', 申请.项目) ||
      !身体记录有效依据(s, 前, 申请, 正文, 场景);
    if (拒绝) { 通报.push(`【身体记录】${申请.人物}的${申请.项目}缺少有效事件依据或仍待初始化。`); continue; }
    const 记 = s.人物[申请.人物].身体记录, 已用 = 回执.额度[键] ?? 0;
    if (已用 + 申请.增加 > 3 || 记[申请.项目] + 申请.增加 > 身体记录数值上界) {
      通报.push(`【身体记录】${申请.人物}的${申请.项目}超过本轮额度或数值上界，未入账。`); continue;
    }
    记[申请.项目] += 申请.增加;
    回执.额度[键] = 已用 + 申请.增加;
    回执.近期 = [...回执.近期, 指纹].slice(-64);
    if (申请.项目 === '无保护内射' && 生理(s.人物[申请.人物], 申请.人物, s.世界.天数).生理期 === '受孕窗') {
      记.受孕窗风险 = Math.min(身体记录数值上界, 记.受孕窗风险 + 申请.增加);
    }
  }
}
