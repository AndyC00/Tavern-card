import { 基地开局生成提示 } from '../../共用/AI基地提示.ts'; // @inline
import { 建筑事实摘要 } from '../../共用/建筑引擎.ts'; // @inline
declare const 取人物外貌: typeof import('../../共用/外貌资料.ts').取人物外貌;

type 状态提示记录 = Record<string, any>;

const MVU提示标记 = {
  状态: '[XY_MVU_STATE_CONTEXT]',
  开局: '[XY_MVU_OPENING_CONTEXT]',
  开局写入: '[XY_MVU_OPENING_UPDATE_CONTEXT]',
  通报: '[XY_MVU_DAILY_CONTEXT]',
  世界动态: '[XY_WORLD_DYNAMICS_CONTEXT]',
  人物与支线: '[XY_MVU_CHARACTER_CONTEXT]',
} as const;
const MVU提示键 = Object.keys(MVU提示标记) as (keyof typeof MVU提示标记)[];
const 剧情推进人物标记 = '[XY_MVU_PLOT_CHARACTER_CONTEXT]';
const 变量块 = /<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>/gi;

function 精简状态值(值: unknown): unknown {
  if (typeof 值 === 'string') return 值.trim() ? 值 : undefined;
  if (typeof 值 === 'number' && Number.isFinite(值) || typeof 值 === 'boolean') return 值;
  if (Array.isArray(值)) {
    const 结果 = 值.map(精简状态值).filter(项 => 项 !== undefined);
    return 结果.length ? 结果 : undefined;
  }
  if (!plain(值)) return undefined;
  const 结果 = Object.entries(值).flatMap(([键, 子值]) => {
    const 处理后 = 键.startsWith('_') ? undefined : 精简状态值(子值);
    return 处理后 === undefined ? [] : [[键, 处理后]];
  });
  return 结果.length ? Object.fromEntries(结果) : undefined;
}

function 选状态字段(值: 状态提示记录 | undefined, 字段: string[]) {
  return Object.fromEntries(字段.map(键 => [键, 值?.[键]]));
}

function 快照JSON(值: unknown) {
  return JSON.stringify(值).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function 生成状态提示(s: 状态提示记录, 输入: string, 有世界动态 = false, 选中人物?: ReturnType<typeof 形成人物焦点>) {
  const 主角 = s.全局.当前路线;
  const 世 = s.世界;
  const 人物 = s.人物 ?? {};
  const 主 = 人物[主角];
  const 聚 = s.聚落;
  const 表 = 改名映射(s);
  const 此地 = 当前世界场景(s).地点;
  const 命中 = (键?: string) => Boolean(键 && 键 !== '无' && (输入.includes(键) || 输入.includes(换名(键, 表))));
  const 人物清单 = Object.entries(人物).filter(([, 人]) => plain(人)) as [string, 状态提示记录][];
  const 场内 = (人: 状态提示记录) => 人物实际在场(s, 人);
  const 人物命中 = (名: string) => 选中人物 ? 选中人物.焦点.some(项 => 项.名 === 名) : 命中(名);
  const 在场人物 = 人物清单.filter(([名, 人]) => 名 !== 主角 && 场内(人));
  const 点名人物 = 人物清单.filter(([名, 人]) => 名 !== 主角 && !场内(人) && 人物命中(名));
  const 远处人物 = 人物清单.filter(([名, 人]) => 名 !== 主角 && !场内(人) && !人物命中(名));
  const 相关人物 = [...点名人物, ...在场人物].filter(([名, 人]) => !选中人物 || (人物命中(名) && 场内(人)));

  const 抬头 = '<星陨之后·当前变量>\n仅列本轮相关状态；未列出的条目维持原状。';
  const 落款 = '\n</星陨之后·当前变量>';
  const 行 = [抬头];
  const 加 = (路径: string, 值: unknown) => {
    const 精简 = 精简状态值(值);
    if (精简 !== undefined) 行.push(路径 + ' ' + 快照JSON(精简));
  };
  const 人物路径 = (名: string) => '人物[' + 快照JSON(名) + ']';
  const 人物概要 = (名: string, 人: 状态提示记录) => 加(人物路径(名), {
    ...选状态字段(人, ['状态', '位置', '身体']),
    能力池: 选状态字段(人.能力池, ['生命', '生命上限', '体力', '体力上限', '精神力', '精神力上限', '灵气值', '灵气上限']),
    生存: 选状态字段(人.生存, ['理智', '感染度']),
    派生: 选状态字段(人.派生, ['感染抗性', '生存惩罚', '倒地']),
    实力: {
      ...选状态字段(人.实力, ['阶位', '修炼进度', '突破感应', '功法']),
      主异能: 选状态字段(人.实力?.主异能, ['名称', '品级']),
    },
  });
  const 状态条目 = (名: string, 人: 状态提示记录) => {
    for (const 字段 of ['伤势', '异常状态']) {
      for (const [键, 内容] of Object.entries(人[字段] ?? {})) 加(`${人物路径(名)}.${字段}[${快照JSON(键)}]`, 内容);
    }
  };

  加('全局', 选状态字段(s.全局, ['当前路线', '欲系觉醒者']));
  加('世界', { ...选状态字段(世, ['天数', '时间', '时段', '天气', '灵气浓度', '当前世界最高阶', '危险等级']), 当前地点: 此地 });
  if (主) 人物概要(主角, 主);
  if (/修炼|突破|感悟|功法|机缘/.test(输入) && 主) {
    加(`${人物路径(主角)}.实力.规则感悟`, 主.实力?.规则感悟);
    加('修炼', 选状态字段(s.修炼, ['功法品级', '契机', '已学功法']));
  }
  if (s.战斗?.结果) {
    加('战斗', { ...选状态字段(s.战斗, ['回合', '主角', '结果']), 对手: 选状态字段(s.战斗.对手, ['名称', '阶位', '品级']),
      对手生命: s.战斗.对手?.能力池?.生命 });
  }
  const 待交易 = s.记录?.待确认交易;
  if (待交易?.条款) {
    const 精简条款 = (表: 物资手续项[]) => 表.map(项 => [项.名称 || 项.键, 项.数量]);
    加('待确认交易', { 编号: 待交易.编号, 对象: 待交易.条款.来源, 给出: 精简条款(待交易.条款.给出 ?? []),
      获得: 精简条款(待交易.条款.获得 ?? []), 贡献点: 待交易.条款.结算积分, 提示: '回复确认交易或取消交易' });
  }

  for (const [名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
    if (人.药效?.驻颜) 加(名 + '驻颜', '永久驻颜，真实年龄保持原值');
    if (num(人.药效?.灵气稳定至) > (世界绝对分钟(s.世界) ?? Infinity)) 加(名 + '灵气稳定', '灵气稳定剂持续生效，只有剧情表现，不改变战斗或突破数值');
  }
  const 库存 = Object.entries(s.物资?.库存 ?? {}).filter((项): 项 is [string, 状态提示记录] => 可用库存(项[1]) && Number(项[1].数量 ?? 1) > 0);
  if (主) {
    const { 当前, 上限, 剩余 } = 背包负重(s);
    加('主角背包负重（kg）', { 当前: 当前 / 1000, 上限: 上限 / 1000, 剩余: 剩余 / 1000 });
  }
  const 装备 = Object.values(主?.装备 ?? {}).filter(键 => 键 && 键 !== '无');
  const 本轮仓库 = /仓库|公共库存|聚落物资|入库|出库/.test(输入);
  const 看全库 = /盘点|库存清单|仓库(?:里)?有什么|查看(?:库存|仓库)|查(?:看)?公共库存/.test(输入);
  const 资源词 = { 食物: /食物|食粮|口粮|干粮|食材|吃的/, 水: /饮水|净水|喝水|取水|用水|拿水|缺水|桶水/, 药品: /药品|用药|拿药|取药/, 燃料: /燃料|发电|汽油|柴油/, 电力: /电力|供电|停电/, 建材: /建材|建筑材料|修建/ };
  const 相关物品 = 库存.map(([键, 物]) => {
    const 类 = 资源归类(物);
    const 公共 = 是聚落库存(s, 键, 物);
    const 随身 = 物.归属 === 主角 && 随身位置(物.位置);
    const 点名 = 命中(键) || 命中(物.名称);
    const 分 = 点名 ? 5 : 类 && 资源词[类]?.test(输入) && (本轮仓库 ? 公共 : 随身 || 公共) ? 4
      : 装备.includes(键) || 装备.includes(物.名称) ? 3 : 看全库 && 公共 ? 2 : 随身 ? 1 : 0;
    return { 键, 物, 分 };
  }).sort((甲, 乙) => 乙.分 - 甲.分);
  const 添加物品 = (键: string, 原物: 状态提示记录) => { const 物 = 物品展示资料(原物); return 加(`物资.库存[${快照JSON(键)}]`, { ...选状态字段(物, ['名称', '分类', '数量', '单位', '归属', '位置', '阶位', '品质', '耐久', '晶核来源', '功法品级']),
      重量: 物品重量克(物.重量) / 1000, 说明: 物.说明, 特性: 物.特性, 已鉴定: 物.已鉴定 }); };
  for (const { 键, 物, 分 } of 相关物品) if (分 > 1) 添加物品(键, 物);

  加('全局.欲系知情者', s.全局.欲系知情者);
  if (表.length) 加('显示名映射', Object.fromEntries(表.filter(([原]) => 原 === '陆知行' || 原 === '季伯常')));
  加('世界.威胁对比', 世.威胁对比);
  加('记录.当前目标', s.记录?.当前目标);
  if (聚?.名称 && 聚.名称 !== '无') {
    加('建设事实（只读）', 建筑事实摘要(s));
    加('聚落', 选状态字段(聚, ['名称', '类型', '控制者', '总人口', '男性人数', '女性人数', '觉醒者人数', '民心', '防御工事', '工事耐久']));
    if (聚.攻城?.成为基地日 > 0) 加('聚落.攻城', 选状态字段(聚.攻城, [
      '成为基地日', '下次兽潮日', '下次丧尸潮日', '预计兽潮规模', '预计丧尸潮规模', '已摸清兽潮', '已摸清丧尸潮',
    ]));
  }

  for (const [名, 人] of 点名人物) {
    if (选中人物 && 失散状态.includes(人.状态)) 加(人物路径(名), 选状态字段(人, ['状态']));
    else 人物概要(名, 人);
  }
  加('物资.资源汇总', s.物资?.资源汇总 ?? 汇总库存(库存.map(项 => 项[1])));
  加('物资.贡献点', s.物资?.贡献点);
  加(`${人物路径(主角)}.装备`, 主?.装备);
  if (主) 状态条目(主角, 主);
  for (const [名, 人] of 在场人物) 人物概要(名, 人);
  for (const [名, 人] of 相关人物) {
    const 路 = 人物路径(名);
    状态条目(名, 人);
    加(路 + '.性别', 人.性别 || '未知');
    if (人.性别 !== '男') 加(路 + '.外在.固有外貌', 取人物外貌(名, 人.外在));
    加(路 + '.情感', 隐藏情感数值(选状态字段(人.情感, ['亲属身份', '与陆知行关系', '与陆知行关系公开', '心爱之人', '心上人', '名分伴侣', '契约'])));
    const 忠诚 = 人.性别 !== '女' ? 人.忠诚 : undefined;
    加(路 + '.忠诚', 忠诚);
    for (const 字段 of ['名分伴侣', '当前行动', '内心话']) 加(路 + '.' + 字段, 人[字段]);
    if (!选中人物) 加(路 + '.支线', 人.支线);
    if (人.怀孕?.状态 && 人.怀孕.状态 !== '无') 加(路 + '.怀孕', 人.怀孕);
    if (人.状态 === '阵亡') 加(路 + '.死亡', 人.死亡);
    if (['失散', '失踪', '被俘'].includes(人.状态)) 加(路 + '.暗线', 人.暗线);
  }
  for (const [地区, 条目] of Object.entries(世.地图 ?? {})) {
    if (命中(地区) || 有效世界地点(此地) && 此地.includes(地区)) {
      加(`世界.地图[${快照JSON(地区)}]`, 有世界动态
        ? 选状态字段(条目 as 状态提示记录, ['类型', '灵气浓度', '状态', '资源'])
        : 条目);
    }
  }
  for (const [路径, 条目] of [
    ['聚落.设施', 聚?.设施], ['聚落.特殊建筑', 聚?.特殊建筑], ['聚落.建造队列', 聚?.建造队列],
    ['通讯.联系人', s.通讯?.联系人], ['委托', s.委托], ['势力', s.势力],
  ] as const) {
    for (const [键, 值] of Object.entries(条目 ?? {})) {
      if (!命中(键)) continue;
      const 已注入势力 = 有世界动态 && 路径 === '势力' && 已知势力钟.has(键);
      const 数据 = 值 as 状态提示记录;
      加(`${路径}[${快照JSON(键)}]`, 已注入势力 ? 选状态字段(数据, ['备注'])
        : 路径 === '通讯.联系人' ? { ...数据, ...联系可达(s, 键, 数据) } : 数据);
    }
  }
  for (const { 键, 物 } of 相关物品.filter(项 => 项.分 === 1).slice(0, 8)) 添加物品(键, 物);
  for (const [名, 人] of 远处人物) 加(人物路径(名), 选状态字段(人,
    选中人物 && 失散状态.includes(人.状态) ? ['状态'] : ['状态', '位置']));
  if (Array.isArray(s.记录?.最近事件)) 加('记录.最近事件', s.记录.最近事件.filter(文 => !是已删除NPC旧资料(s, 文)).slice(-3));
  return 行.join('\n') + 落款;
}

function 状态提示起点(类型: string, 楼层: number, 角色?: string) {
  return (类型 === 'regenerate' || 类型 === 'swipe') && 角色 === 'assistant' ? 楼层 - 1 : 楼层;
}

function 读取MVU提示(上限: number, 聊天: string, 类型: string, 需要世界动态: boolean, 需要人物: boolean, 预览: boolean, 使用旧聚落入口 = false) {
  const s = 读状态楼层(上限)?.状态;
  if (!s || !['陆知行', '季伯常'].includes(s.全局?.当前路线) || !Number.isInteger(s.世界?.天数)) return null;
  const 消息 = getChatMessages(上限);
  const 用户 = !消息[0]?.is_hidden && 消息[0]?.role === 'user'
    ? 消息[0] : getChatMessages(`0-${上限}`, { role: 'user', hide_state: 'unhidden' }).at(-1);
  const 本轮输入 = 剧情推进原文(用户?.message ?? '');
  const 本轮回执 = 用户 && 读取操作回执(用户.message_id)?.回执;
  const 明细 = 读开局缺项(s);
  const 组 = new Map<string, string[]>();
  for (const 项 of 明细) {
    const [, 名] = 项.路径;
    if (!开局补全是否适用(s, 项, 灾变已经发生(s), 项.路径[0] === '人物' && 世界动态点名(s, 本轮输入, 名))) continue;
    const 路径 = '/' + 项.路径.map(键 => 键.replace(/~/g, '~0').replace(/\//g, '~1')).join('/');
    const 已有 = 组.get(项.说明) ?? [];
    组.set(项.说明, [...已有, 路径]);
  }
  const AI基地待生成 = s.开局?.AI基地生成 === '待生成' && !s.开局?.已结算首轮;
  if (AI基地待生成) 组.set('提交首轮基地配置', ['/记录/基地开局反馈']);
  const 清单 = 明细.length || Array.isArray(s.开局?.待补全明细)
    ? [...组.keys()]
    : s.开局?.已完成 && Array.isArray(s.开局.待补全) ? s.开局.待补全.filter(项 => typeof 项 === 'string' && 项.trim()) : [];
  const 报告 = s.记录?.结算;
  const 通报 = 报告?.报告天数 === s.世界.天数 && typeof 报告.报告 === 'string' ? 报告.报告.trim() : '';
  const 上一幕 = getChatMessages(`0-${上限}`, { role: 'assistant', hide_state: 'unhidden' }).at(-1);
  const 最近助手 = 上一幕?.message_id;
  const 最近修炼 = s.修炼?.最近结算;
  const 修炼页 = 最近助手 !== undefined && 最近修炼?.楼层 === 最近助手 ? 读当前消息页(最近助手) : undefined;
  const 修炼回执 = 最近修炼 && 修炼页 && 最近修炼.页 === 修炼页.swipe_id ?
    `【本地修炼已结算】${最近修炼.事实} ${最近修炼.正文 ?? ''} 同笔进度、耗时和物资已入账。` : '';
  const 开局 = !s.开局?.已结算首轮 && (最近助手 ?? 0) === 0;
  const 人物 = 需要人物 ? 形成人物焦点(s, 本轮输入, 用户?.message_id ?? -1, 类型, 开局) : undefined;
  if (人物?.正文 && !预览) console.debug?.('[星陨之后·人物与支线]', {
    楼层: 用户?.message_id, 命中: 人物.焦点, 专题: 人物.专题.map(文 => 文.split('：')[0]),
    支线: 人物.支线 ? { 名称: `${人物.支线.人}·${人物.支线.键}`, 依据: 人物.支线.依据 } : undefined, 字符: 人物.正文.length,
  });
  let 世界动态 = '';
  if (需要世界动态) {
    const 前 = Number.isInteger(最近助手) ? 读状态楼层(最近助手! - 1)?.状态 : undefined;
    const { 提示, 推荐 } = 生成世界动态(s, 前, {
      聊天, 类型, 玩家楼层: 用户?.message_id ?? -1, 输入: 本轮输入,
      开局, 通报,
    });
    世界动态 = 提示;
    if (!预览 && 推荐) 待保存世界推荐 = { 聊天, 回复楼层: 上限 + 1, 推荐 };
  }
  const 召回 = 组装纪要召回(s, 本轮输入, 上限);
  const 玩家正文 = 人物输入正文(本轮输入);
  const 承接上一幕 = 类型 === 'continue' || 剧情承接.test(玩家正文) || 人物追问.test(玩家正文);
  const 承接正文 = 承接上一幕 && 上一幕 ? 人物输入正文(上一幕.message).slice(-1000) : '';
  const 聚落 = 生成聚落提示(s.聚落, 玩家正文, 承接正文, 使用旧聚落入口);
  return {
    状态: [本轮回执 && `【玩家操作回执】${本轮回执.结果}。正文承接该回执，保留已处理的库存、时间和阶段。`, 修炼回执, 通讯委托摘要(s, 人物输入正文(本轮输入)), 地点待确认提示(s), 灵气冲击剧情提示(s), 行程剧情提示(s, 本轮输入, 用户?.message_id ?? -1), 跳时剧情提示(s, 本轮输入), 搜刮剧情提示(s, 本轮输入), 遭遇剧情提示(s),
      生成状态提示(s, 本轮输入, 需要世界动态, 人物), 聚落.规矩, 聚落.流言, 召回.文本].filter(Boolean).join('\n'),
    聚落,
    开局: 清单.length ? [(开局 ? '本局首幕' : '开局遗留的补项，继续当前场景'), ...清单.map(项 => '- ' + 项)].join('\n') : '',
    开局写入: 组.size ? [(开局 ? '本局首幕' : '开局遗留的补项，继续当前场景'), AI基地待生成 ? 基地开局生成提示(s) : '',
      ...[...组].map(([说明, 路径]) => '- ' + 说明 + ' → ' + 路径.join('、'))].join('\n') : '',
    通报,
    成长: 欲系成长提示(s, 类型, 用户?.message_id ?? -1),
    情感: 生成情感提示(s, 本轮输入, 用户?.message_id ?? -1, 类型, 开局),
    世界动态,
    人物与支线: 人物?.正文 ?? '',
    玩家: 用户 && { 聊天, 楼层: 用户.message_id, 原文: 本轮输入 },
    召回,
    改名: 改名映射(s),
  };
}

function 含聚落提示标记(文本: string) {
  return 聚落提示字段列表.some(字段 => 文本.includes(聚落提示标记[字段]));
}

function 含MVU提示标记(文本: string) {
  return 文本.includes(剧情推进人物标记) || /\[XY_EMOTION_\d+\]/.test(文本) || MVU提示键.some(键 => 文本.includes(MVU提示标记[键])) || 含聚落提示标记(文本);
}

function 剧情背景有筛选结果(文本: string) {
  return /<背景设定>[\s\S]*?<星陨之后·人物与支线>[\s\S]*?<\/星陨之后·人物与支线>[\s\S]*?<\/背景设定>/.test(文本);
}

function 修改请求消息文本(消息: SillyTavern.SendingMessage, 替换: (文本: string) => string) {
  if (typeof 消息.content === 'string') 消息.content = 替换(消息.content);
  else if (Array.isArray(消息.content)) 消息.content = 消息.content.map(项 =>
    'text' in 项 && typeof 项.text === 'string' ? { ...项, text: 替换(项.text) } : 项,
  );
}

function 替换MVU提示(内容: ReturnType<typeof 读取MVU提示>, 已有筛选 = false, 有状态标记 = false) {
  const 已注入 = new Set<keyof typeof MVU提示标记>();
  const 已注入聚落 = new Set<聚落提示字段>();
  if (已有筛选) 已注入.add('人物与支线');
  return (文本: string) => {
    文本 = 文本.replace(情感占位符, '');
    文本 = 文本.replaceAll(剧情推进人物标记, MVU提示标记.人物与支线);
    for (const 字段 of 聚落提示字段列表) 文本 = 文本.replaceAll(聚落提示标记[字段], () => {
      if (有状态标记 || 已注入聚落.has(字段)) return '';
      已注入聚落.add(字段);
      return 内容?.聚落[字段] ?? '';
    });
    // 将可选通知的整个条目一起移除，避免留下空标题和常驻说明。
    文本 = 文本.replace(/<星陨之后·(开局补全|开局写入|换日结算)>[\s\S]*?<\/星陨之后·\1>/g, (块, 名) => {
      const 键 = 名 === '开局补全' ? '开局' : 名 === '开局写入' ? '开局写入' : '通报';
      if (!块.includes(MVU提示标记[键])) return 块;
      if (!内容?.[键] || 已注入.has(键)) return '';
      已注入.add(键);
      return 块.replace(MVU提示标记[键], () => 内容[键]);
    });
    for (const 键 of ['状态', '世界动态', '人物与支线'] as const) 文本 = 文本.replaceAll(MVU提示标记[键], () => {
      if (!内容 || 已注入.has(键)) return '';
      已注入.add(键);
      return 内容[键];
    });
    return 文本.replaceAll(MVU提示标记.开局, '').replaceAll(MVU提示标记.开局写入, '').replaceAll(MVU提示标记.通报, '');
  };
}

function 剔除纯文本历史变量(提示: string, 历史: Pick<ChatMessage, 'role' | 'message'>[]) {
  const 助手块 = new Set<string>();
  const 其他块 = new Set<string>();
  const 归一 = (块: string) => 块.replace(/\s+/g, ' ').trim();
  for (const 消息 of 历史) {
    const 容器 = 消息.role === 'assistant' ? 助手块 : 其他块;
    for (const 块 of 消息.message.match(变量块) ?? []) 容器.add(归一(块));
  }
  return 提示.replace(/<星陨之后·变量输出格式>[\s\S]*?<\/星陨之后·变量输出格式>|<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>/gi, 块 => {
    if (块.startsWith('<星陨之后·变量输出格式>')) return 块;
    const 签名 = 归一(块);
    return 助手块.has(签名) && !其他块.has(签名) ? '' : 块;
  });
}

function 挂MVU状态提示() {
  let 限制: { 聊天: string; 楼层: number } | undefined;
  let 生成类型 = 'normal';
  let 记录本轮参考 = false;
  const 可记录参考 = (预览: boolean) => !预览 && 记录本轮参考 && !(typeof Mvu !== 'undefined' && Mvu.isDuringExtraAnalysis());
  const 清除限制 = () => { 限制 = undefined; };
  const 提示楼层 = (聊天: string) => {
    const 末 = getLastMessageId();
    return 限制?.聊天 === 聊天 ? Math.min(限制.楼层, 末) : 末;
  };
  let 已报告: string | undefined;
  const 读取 = (需要世界动态: boolean, 需要人物: boolean, 预览: boolean, 使用旧聚落入口: boolean) => {
    const 聊天 = SillyTavern.getCurrentChatId();
    const 楼层 = 提示楼层(聊天);
    try {
      const 内容 = 楼层 >= 0 ? 读取MVU提示(楼层, 聊天, 生成类型, 需要世界动态, 需要人物, 预览, 使用旧聚落入口) : null;
      if (内容) return 内容;
      if (已报告 !== 聊天) console.warn('[星陨之后·MVU提示] 当前分支没有可用状态。');
    } catch (error) {
      if (已报告 !== 聊天) console.warn('[星陨之后·MVU提示] 读取状态失败。', error);
    }
    已报告 = 聊天;
    return null;
  };
  const 挂载 = [
    eventOn(tavern_events.GENERATION_AFTER_COMMANDS, (类型, 选项, 预览) => {
      if (预览) return;
      清除限制();
      生成类型 = 类型 || 'normal';
      记录本轮参考 = ['normal', 'regenerate', 'swipe'].includes(生成类型) && !选项?.automatic_trigger && !选项?.quiet_prompt;
      待保存世界推荐 = undefined;
      if (类型 !== 'regenerate' && 类型 !== 'swipe') return;
      const 末 = getLastMessageId();
      限制 = { 聊天: SillyTavern.getCurrentChatId(), 楼层: 状态提示起点(类型, 末, getChatMessages(末)[0]?.role) };
    }),
    eventOn(tavern_events.GENERATION_ENDED, () => { 清除限制(); 记录本轮参考 = false; }),
    eventOn(tavern_events.GENERATION_STOPPED, () => { 清除限制(); 记录本轮参考 = false; 待保存世界推荐 = undefined; }),
    eventOn(tavern_events.CHAT_CHANGED, () => { 清除限制(); 记录本轮参考 = false; 待保存世界推荐 = undefined; 生成类型 = 'normal'; }),
    eventMakeFirst(tavern_events.WORLDINFO_ENTRIES_LOADED, ({ globalLore, characterLore, chatLore, personaLore }) => {
      try {
        调整本轮世界书([globalLore, characterLore, chatLore, personaLore], 提示楼层(SillyTavern.getCurrentChatId()), 生成类型);
      } catch (error) {
        console.warn('[星陨之后·世界书] 本轮筛选失败，沿用原条目设置。', error);
      }
    }),
    eventMakeFirst(tavern_events.CHAT_COMPLETION_PROMPT_READY, ({ chat, dryRun }) => {
      const 提取 = (消息: SillyTavern.SendingMessage) => typeof 消息.content === 'string'
        ? [消息.content]
        : (消息.content ?? []).flatMap(项 => 'text' in 项 && typeof 项.text === 'string' ? [项.text] : []);
      for (const 消息 of chat) if (消息.role === 'system') 修改请求消息文本(消息, 去除外置纪要);
      const 系统文本 = chat.filter(消息 => 消息.role === 'system').flatMap(提取);
      if (!系统文本.some(含MVU提示标记)) return;
      const 有状态标记 = 系统文本.some(文本 => 文本.includes(MVU提示标记.状态));
      const 剧情推进 = 系统文本.some(文 => 文.includes(剧情推进人物标记));
      const 已有筛选 = 剧情推进 && chat.some(消息 => 提取(消息).some(剧情背景有筛选结果));
      const 内容 = 读取(系统文本.some(文本 => 文本.includes(MVU提示标记.世界动态)),
        !已有筛选 && (剧情推进 || 系统文本.some(文本 => 文本.includes(MVU提示标记.人物与支线))), dryRun,
        !有状态标记 && 系统文本.some(含聚落提示标记));
      const 替换 = 替换MVU提示(内容, 已有筛选, 有状态标记);
      if (内容?.情感 && 系统文本.some(文 => 文.includes(正文职责标记) || 文.includes(剧情推进人物标记)) &&
        !系统文本.some(文 => 文.includes('<星陨之后·当前情感反应>'))) chat.push({ role: 'system', content: 内容.情感 });
      if (记录本轮参考 && 内容?.成长 && 系统文本.some(文 => 文.includes(正文职责标记) || 文.includes(剧情推进人物标记)) &&
        !系统文本.some(文 => 文.includes('<星陨之后·修为变化承接>'))) chat.push({ role: 'system', content: 内容.成长 });
      let 已放入状态 = false;
      for (const 消息 of chat) {
        if (消息.role !== 'system') continue;
        修改请求消息文本(消息, 文本 => {
          const 结果 = 替换(文本);
          if (内容 && 文本.includes(MVU提示标记.状态) && 结果.includes(内容.状态)) 已放入状态 = true;
          return 换请求显示名(结果, 内容?.改名);
        });
      }
      if (!已放入状态) return;
      for (const 消息 of chat) {
        if (消息.role === 'assistant') 修改请求消息文本(消息, 文本 => 换请求显示名(文本.replace(变量块, ''), 内容?.改名));
        if (消息.role === 'user') 修改请求消息文本(消息, 剧情推进原文);
      }
      if (可记录参考(dryRun) && !剧情推进 && 内容?.玩家 && !chat.some(消息 => 消息.role === 'system' && 提取(消息).some(文本 => 文本.startsWith(剧情参考标题)))) {
        const 位置 = chat.findLastIndex(消息 => 消息.role === 'user');
        if (位置 >= 0) {
          const 参考 = 记录剧情参考(内容.玩家, 内容.召回, 生成类型 === 'normal');
          if (参考) chat.splice(位置, 0, { role: 'system', content: 参考 });
        }
      }
      记录MVU请求(chat.filter(消息 => 消息.role === 'system').flatMap(消息 => {
        if (typeof 消息.content === 'string') return [消息.content];
        return (消息.content ?? []).flatMap(项 => 'text' in 项 && typeof 项.text === 'string' ? [项.text] : []);
      }).join('\n'), dryRun);
    }),
    eventMakeFirst(tavern_events.GENERATE_AFTER_COMBINE_PROMPTS, 数据 => {
      if (typeof 数据.prompt !== 'string' || !含MVU提示标记(数据.prompt)) return;
      const 剧情推进 = 数据.prompt.includes(剧情推进人物标记);
      const 已有筛选 = 剧情推进 && 剧情背景有筛选结果(数据.prompt);
      const 有状态标记 = 数据.prompt.includes(MVU提示标记.状态);
      const 内容 = 读取(数据.prompt.includes(MVU提示标记.世界动态), !已有筛选 &&
        (剧情推进 || 数据.prompt.includes(MVU提示标记.人物与支线)), 数据.dryRun,
        !有状态标记 && 含聚落提示标记(数据.prompt));
      const 末 = getLastMessageId();
      const 纯文本 = 内容 && 有状态标记 && 末 >= 0 && 数据.prompt.includes('<UpdateVariable')
        ? 剔除纯文本历史变量(数据.prompt, getChatMessages(`0-${末}`))
        : 数据.prompt;
      数据.prompt = 换请求显示名(替换MVU提示(内容, 已有筛选, 有状态标记)(去除外置纪要(纯文本)), 内容?.改名);
      if (内容?.情感 && (纯文本.includes(正文职责标记) || 纯文本.includes(剧情推进人物标记)) &&
        !数据.prompt.includes('<星陨之后·当前情感反应>')) 数据.prompt += '\n' + 内容.情感;
      if (记录本轮参考 && 内容?.成长 && (纯文本.includes(正文职责标记) || 纯文本.includes(剧情推进人物标记)) &&
        !数据.prompt.includes('<星陨之后·修为变化承接>')) 数据.prompt += '\n' + 内容.成长;
      if (可记录参考(数据.dryRun) && !剧情推进 && 有状态标记 && 内容?.玩家 && !数据.prompt.includes(剧情参考标题)) {
        const 参考 = 记录剧情参考(内容.玩家, 内容.召回, 生成类型 === 'normal');
        if (参考) 数据.prompt += '\n\n' + 参考;
      }
      记录MVU请求(数据.prompt, 数据.dryRun);
    }),
  ];
  $(window).one('pagehide', () => 挂载.forEach(监听 => 监听.stop()));
}
