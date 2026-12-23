type 修炼票据 = { 聊天: string; 楼层: number; 页: number; 结果?: string };
type 晶核原资料 = { 名称: string; 分类: string; 数量: number; 归属: string; 位置: string; 阶位: number; 来源: string };
type 修炼登记 =
  | { 类型: '功法'; 名称: string }
  | { 类型: '晶核来源'; 物品: string; 来源: string }
  | { 类型: '补全晶核' | '修档晶核'; 物品: string; 原: 晶核原资料; 阶位?: number; 来源?: string }
  | { 类型: '晶核已处理'; 物品: string; 原: 晶核原资料 }
  | { 类型: '事件'; 编号: string }
  | { 类型: '修档唯一'; 名称: string }
  | { 类型: '修档功法'; 名称: string; 品级: string };
const 修炼楼层键 = 'xingyun_cultivation';
const 能力上限键 = ['生命上限', '体力上限', '精神力上限', '灵气上限'];
const 晶核来源值 = ['非人', '人类已处理', '人类未处理', '特殊', '未知'];

function 读晶核原资料(物: 状态提示记录): 晶核原资料 {
  return { 名称: String(物.名称 ?? ''), 分类: String(物.分类 ?? ''), 数量: num(物.数量),
    归属: String(物.归属 ?? ''), 位置: String(物.位置 ?? ''), 阶位: num(物.阶位), 来源: String(物.晶核来源 ?? '未知') };
}

function 结算战斗契机(s: 状态提示记录, 战斗: 战斗状态, 主: 战斗单位) {
  if (战斗.结果 !== '胜利' || !战斗.遭遇编号 || !s.记录?.遭遇?.[战斗.遭遇编号] ||
    主.阶位 < 1 || 战斗.对手.阶位 < 主.阶位 || !s.世界 || !灾变已经发生(s)) return;
  const 案 = s.修炼 = 读修炼案(s);
  const 键 = `遭遇:${战斗.遭遇编号}`;
  if (案.来源.includes(键)) return;
  const 等级 = 战斗.对手.阶位 > 主.阶位 && 主.能力池.生命 <= 主.能力池.生命上限 / 4 ? '重大' : '普通';
  案.来源.push(键);
  案.契机[键] = { 等级, 名称: `战胜${战斗.对手.名称}` };
  修炼感应(s);
}

function 修炼定位(楼层: number, s: 状态提示记录): 修炼票据 | undefined {
  if (楼层 < 0 || 楼层 !== getLastMessageId()) return;
  const 消息 = 读当前消息页(楼层);
  if (消息?.role !== 'assistant' || 消息.is_hidden) return;
  return { 聊天: SillyTavern.getCurrentChatId(), 楼层, 页: 消息.swipe_id ?? 0, 结果: 读修炼案(s).最近结算?.编号 };
}

function 查看修炼(s: 状态提示记录, 楼层: number) {
  const 名 = 当前主角(s), 人 = s.人物?.[名];
  const 实 = 人?.实力;
  const 案 = 读修炼案(s), 阶 = num(实?.阶位);
  const 票据 = 修炼定位(楼层, s);
  const 最近 = 案.最近结算;
  const 物品 = Object.keys(s.物资?.库存 ?? {}).flatMap(键 => {
    const 物 = 修炼可取物(s, 键);
    const 类型 = 修炼物类型(物);
    if (!物 || !类型) return [];
    return [{ 键, 名称: 物.名称 || 键, 类型, 数量: 物.数量, 阶位: 物.阶位, 来源: 物.晶核来源 ?? '未知',
      位置: 物.位置 ?? '', 归属: 物.归属 ?? '', 问题: 类型 === '晶核' ? 修炼晶核问题(物, 阶) : [],
      禁用: 修炼物禁用(物, 类型, 阶), 原资料: 读晶核原资料(物) }];
  });
  const 缘 = Object.entries(案.契机).map(([键, 条]) => ({ 键, ...条 }));
  const 标记 = 票据 && 读当前消息页(楼层)?.extra[修炼楼层键];
  const 繁忙 = 脚本繁忙原因();
  return { 名, 阶, 进度: num(实?.修炼进度), 感应: 实?.突破感应 ?? '未到', 上限: 阶位修炼上限(s, 名), 票据,
    功法: 实?.功法 ?? '无', 品级: 案.功法品级, 功法可登记: 可用功法(s), 成果: 读取可领修炼事件(s, 楼层),
    主规则: 修炼主规则(s, 名), 时钟: s.世界?.时间, 环境: 修炼环境(s), 物品, 契机: 缘, 最近,
    可续写: Boolean(最近 && 票据 && !最近.续写 && (本楼修炼结果(最近, 票据) || 标记?.编号 === 最近.编号 && !标记.续写)),
    禁用: 修炼资格(s), 锁定: Boolean(繁忙), 繁忙,
  };
}

function 校验修炼楼层(票据: 修炼票据) {
  const mv = 读快照变量({ type: 'message', message_id: 票据.楼层 });
  const s = mv?.stat_data;
  const 今 = s && 修炼定位(票据.楼层, s);
  if (!今 || 今.聊天 !== 票据.聊天 || 今.页 !== 票据.页 || 今.结果 !== 票据.结果) throw Error('聊天或楼层已变化，请回到最新修炼页。');
  return { mv, s };
}

function 修炼纯文本(值: string, 上限 = 120) {
  return String(值 ?? '').replace(/[<>\r\n\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 上限);
}

function 登记修炼成果(s: 状态提示记录, 票据: 修炼票据, 登记: 修炼登记) {
  const 新 = clone(s) as 状态提示记录;
  const 案 = 新.修炼 = 读修炼案(新);
  const 主 = 当前主角(s);
  const 人 = 新.人物[主];
  if (登记.类型 === '修档唯一' || 登记.类型 === '修档功法') {
    if (!新.开局?.已完成 || !人) throw Error('完成开局后才可修档。');
    const 名称 = 修炼纯文本(登记.名称, 60);
    if (!名称 || 名称 === '无' || ['__proto__', 'constructor', 'prototype'].includes(名称)) throw Error('请输入有效名称。');
    if (登记.类型 === '修档唯一') {
      const 键 = '修档唯一:' + 名称.normalize('NFKC');
      if (案.来源.includes(键)) throw Error('该唯一机缘已修档补发。');
      案.来源.push(键);
      案.契机[键] = { 名称, 等级: '唯一', 来源: '玩家修正', 楼层: 票据.楼层 };
      修炼感应(新);
      return { 新, 事实: `玩家修正：补发唯一机缘「${名称}」。` };
    }
    const 有物 = Object.keys(s.物资?.库存 ?? {}).some(键 => {
      const 物 = 修炼可取物(s, 键);
      return 物?.分类 === '功法秘籍' && 物.名称 === 名称;
    });
    if (!品级序.slice(0, 9).includes(登记.品级) || !有物 && 人.实力.功法 !== 名称 && !Object.hasOwn(案.已学功法 ?? {}, 名称)) {
      throw Error('修档需要已有功法或当前可取用的秘籍。');
    }
    (案.已学功法 ??= {})[名称] = { 品级: 登记.品级, 来源: '玩家修正' };
    if (人.实力.功法 === 名称) 案.功法品级 = 登记.品级;
    return { 新, 事实: `玩家修正：功法「${名称}」登记为${登记.品级}级。` };
  }
  const 禁用 = 修炼资格(s);
  if (禁用) throw Error(禁用);
  if (登记.类型 === '功法') {
    const 名 = 修炼纯文本(登记.名称, 60);
    const 功法 = 可用功法(s).find(项 => 项.名称 === 名);
    if (!功法 || ['__proto__', 'constructor', 'prototype'].includes(名)) throw Error('请选择已有品级记录的功法。');
    if (人.实力.功法 === 名 && 案.功法品级 === 功法.品级) throw Error('这门功法已登记。');
    const 表 = 案.已学功法 ??= {};
    const 原 = 人.实力.功法;
    if (原 && 原 !== '无' && 案.功法品级 && !Object.hasOwn(表, 原)) 表[原] = { 品级: 案.功法品级, 来源: '旧档' };
    表[名] ??= { 品级: 功法.品级, 来源: '秘籍' };
    人.实力.功法 = 名;
    案.功法品级 = 功法.品级;
    return { 新, 事实: `已换用功法${名}（${功法.品级}级）。` };
  }
  if (登记.类型 === '补全晶核' || 登记.类型 === '修档晶核' || 登记.类型 === '晶核已处理') {
    if (!新.开局?.已完成 || !人) throw Error('完成开局后才可补充或修正晶核资料。');
    const 物 = 修炼可取物(新, 登记.物品);
    if (!物 || 修炼物类型(物) !== '晶核') throw Error('这组晶核已不可取用，请重新打开修炼页核对。');
    if (!plain(登记.原) || JSON.stringify(读晶核原资料(物)) !== JSON.stringify(登记.原)) {
      throw Error('晶核资料、数量或位置已变化，请重新打开修炼页核对。');
    }
    const 旧 = 读晶核原资料(物);
    let 新阶 = 旧.阶位, 新源 = 旧.来源;
    const 填阶 = (值: unknown, 标: string) => {
      if (typeof 值 !== 'number' || !Number.isSafeInteger(值) || 值 < 1 || 值 > 11) throw Error(标);
      return 值;
    };
    const 填源 = (值: unknown) => {
      if (typeof 值 !== 'string' || !晶核来源值.includes(值)) throw Error('请选择有效的晶核来源。');
      return 值;
    };
    if (登记.类型 === '修档晶核') {
      if (登记.阶位 !== undefined) 新阶 = 填阶(登记.阶位, '阶位须为 1–11 的整数。');
      if (登记.来源 !== undefined) 新源 = 填源(登记.来源);
    } else if (登记.类型 === '补全晶核') {
      if (旧.阶位 >= 1 && 登记.阶位 !== undefined && 登记.阶位 !== 旧.阶位) throw Error('已有阶位只能用「手动修正」更改。');
      if (旧.来源 !== '未知' && 登记.来源 !== undefined && 登记.来源 !== 旧.来源) throw Error('已有来源只能用「手动修正」更改。');
      if (旧.阶位 < 1) 新阶 = 填阶(登记.阶位, '请填写 1–11 的整数阶位。');
      if (旧.来源 === '未知') {
        if (登记.来源 === undefined) throw Error('请选择晶核来源。');
        新源 = 填源(登记.来源);
        if (新源 === '未知') throw Error('请选择已确认的晶核来源。');
      }
    } else {
      if (旧.来源 !== '人类未处理') throw Error('只有来源登记为「人类未处理」的晶核可确认已处理。');
      新源 = '人类已处理';
    }
    if (新阶 === 旧.阶位 && 新源 === 旧.来源) throw Error('没有需要保存的晶核资料变更。');
    物.阶位 = 新阶;
    物.晶核来源 = 新源;
    const 动作 = 登记.类型 === '补全晶核' ? '补全' : 登记.类型 === '修档晶核' ? '手动修正' : '确认';
    return { 新, 事实: `已${动作}晶核「${修炼纯文本(物.名称 || 登记.物品, 60)}」：阶位 ${旧.阶位 || '未登记'} → ${新阶 || '未登记'}，` +
      `来源 ${旧.来源} → ${新源}；整组 ${旧.数量} 枚，位置 ${修炼纯文本(物.位置 || '未登记', 60)}。` };
  }
  if (登记.类型 === '晶核来源') {
    const 物 = 修炼可取物(新, 登记.物品);
    const 原 = 物?.晶核来源 ?? '未知';
    if (修炼物类型(物) !== '晶核' || !['非人', '人类已处理', '人类未处理'].includes(登记.来源) ||
      (原 !== '未知' && !(原 === '人类未处理' && 登记.来源 === '人类已处理'))) throw Error('只可确认未知来源，或登记人类晶核已处理。');
    物!.晶核来源 = 登记.来源;
    return { 新, 事实: `已登记${物!.名称 || '晶核'}的来源为${登记.来源}。` };
  }
  if (登记.类型 !== '事件') throw Error('请选择已登记的剧情成果。');
  const 键 = '事件:' + 登记.编号;
  if (案.来源.includes(键)) throw Error('这项成果已领取。');
  const 事件 = 读取可领修炼事件(s, 票据.楼层).find(项 => 项.编号 === 登记.编号);
  if (!事件) throw Error('这项成果尚未登记，或原剧情分支已经变化。');
  案.来源.push(键);
  if (事件.类型 === '契机' && 事件.等级) {
    案.契机[键] = { 名称: 事件.名称, 等级: 事件.等级, 来源: '剧情', 楼层: 事件.楼层 };
    修炼感应(新);
    return { 新, 事实: `已领取${事件.等级}契机「${事件.名称}」。` };
  }
  if (事件.类型 === '功法' && 事件.品级 && !['__proto__', 'constructor', 'prototype'].includes(事件.名称)) {
    (案.已学功法 ??= {})[事件.名称] ??= { 品级: 事件.品级, 来源: 键 };
    return { 新, 事实: `已领悟功法「${事件.名称}」（${案.已学功法[事件.名称].品级}级）。` };
  }
  if (事件.类型 !== '感悟') throw Error('这项成果资料不完整。');
  const 系 = 规范修炼系别(修炼纯文本(事件.系别 ?? '', 24));
  const 主规则 = 修炼主规则(s, 主);
  const 阶 = num(人.实力.阶位);
  if (!系 || 系 === '无' || 阶 < 6 || (系 !== 主规则 && (阶 < 8 || 修炼特殊路线(s, 主)))) {
    throw Error('六阶可领悟主规则，八阶起可领悟其他规则。');
  }
  const 原档 = 规则修炼档位(人).get(系) ?? -1;
  if (原档 >= 4) throw Error('这条规则已圆满。');
  const 规则 = ensure(人, ['实力', '规则感悟']);
  for (const [原键, 条] of Object.entries(规则)) if (plain(条) && 规范修炼系别(条.系别 || 原键) === 系) delete 规则[原键];
  if (['__proto__', 'prototype', 'constructor'].includes(系)) throw Error('请填写可用的规则系别。');
  规则[系] = { 系别: 系, 档位: 修炼规则档[原档 + 1], 主规则: 系 === 主规则 };
  return { 新, 事实: `${系}之规则提升至${规则[系].档位}。` };
}

function 修炼记录文本(事实: string, 正文 = '') {
  return `${正文 ? 正文 + '\n\n' : ''}[修炼结果] ${转义战斗名称(事实)}\n\n${战斗占位}`;
}

function 本楼修炼结果(结果: 修炼案['最近结算'], 票据: Pick<修炼票据, '楼层' | '页'>) {
  return 结果?.楼层 === 票据.楼层 && 结果.页 === 票据.页;
}

function 写入修炼快照(票据: 修炼票据, mv: BattleMvuData, 新: 状态提示记录) {
  const 选项 = { type: 'message', message_id: 票据.楼层 } as const;
  const 数据: Record<string, unknown> = { ...mv, stat_data: 新 };
  delete 数据[确定操作键];
  写快照变量(数据, 选项);
  通知底栏刷新(票据.楼层);
}

function 保存修炼(票据: 修炼票据, mv: BattleMvuData,
  结果: { 新: 状态提示记录; 事实: string; 骰点?: number; 成功率?: number }, 动作: string) {
  const 案 = 结果.新.修炼 = 读修炼案(结果.新);
  案.最近结算 = { 编号: crypto.randomUUID(), 主角: 当前主角(结果.新), 动作,
    事实: 修炼纯文本(结果.事实), 骰点: 结果.骰点, 成功率: 结果.成功率, 楼层: 票据.楼层, 页: 票据.页, 续写: false };
  写入修炼快照(票据, mv, 结果.新);
}

function 执行修炼(票据: 修炼票据, 动作: 修炼动作, 确认: string) {
  return 执行同步操作(() => {
    const { mv, s } = 校验修炼楼层(票据);
    const 已核对 = 预览修炼(s, 动作);
    if (确认 !== JSON.stringify(已核对)) throw Error('修炼条件已变化，请重新确认。');
    const 结果 = 计算修炼(s, 动作);
    const 行动 = 动作.类型 === '突破' ? `${已核对.模式}突破` : 动作.类型;
    记录脚本行动(结果.新, 行动);
    保存修炼(票据, mv, 结果, 行动);
  });
}

function 执行修炼登记(票据: 修炼票据, 登记: 修炼登记) {
  return 执行同步操作(() => {
    const { mv, s } = 校验修炼楼层(票据);
    const 结果 = 登记修炼成果(s, 票据, 登记);
    if (登记.类型 === '补全晶核' || 登记.类型 === '修档晶核' || 登记.类型 === '晶核已处理') {
      写入修炼快照(票据, mv, 结果.新);
      return 结果.事实;
    }
    保存修炼(票据, mv, 结果, `登记${登记.类型}`);
  });
}

function 续写修炼(票据: 修炼票据) {
  return 执行结果续写(票据, async 版本 => {
    const { s } = 校验修炼楼层(票据);
    const 最近 = 读修炼案(s).最近结算;
    const 消息 = 读当前消息页(票据.楼层);
    const 原标记 = 消息?.extra[修炼楼层键];
    const 本楼 = 本楼修炼结果(最近, 票据);
    if (!最近 || 最近.续写 || !本楼 && (原标记?.编号 !== 最近.编号 || 原标记.续写)) throw Error('这次结果没有可续写的内容。');
    const raw = await generateRaw({
      user_input: `地点 ${修炼纯文本(s.世界?.当前地点, 60)}。${最近.事实}`,
      ordered_prompts: [{ role: 'system', content: '用简短第三人称正文承接给定的修炼结果，写客观变化和场景反应。主角的新台词、内心和决定由玩家提供。保留既定结果，写到玩家可接手时停笔。' }, 'user_input'],
      max_chat_history: 0,
      overrides: { chat_history: { with_depth_entries: false, author_note: '', prompts: [] } },
      should_stream: false,
    });
    if (!同一场地(票据, 版本)) return;
    const 当前 = 读当前消息页(票据.楼层);
    if (脚本操作锁定() || 票据.楼层 !== getLastMessageId() || 当前?.role !== 'assistant' || 当前.is_hidden ||
      当前.swipe_id !== 票据.页 || 当前.message !== 消息?.message) return;
    const mv = 读快照变量({ type: 'message', message_id: 票据.楼层 });
    const 最新 = mv.stat_data && 读修炼案(mv.stat_data).最近结算;
    if (最新?.编号 !== 最近.编号 || 最新.续写 || !本楼 && 当前.extra[修炼楼层键]?.编号 !== 最近.编号) return;
    const 正文 = raw.replace(/<(think|thought|analysis)>[\s\S]*?<\/\1>/gi, '')
      .replace(/<(?:StatusPlaceHolderImpl\s*\/|\/?(?:UpdateVariable|JSONPatch|Analysis|think|thought|recall|supplement)\b)[^>]*>[\s\S]*$/i, '').trim();
    if (!正文) throw Error('未收到可用正文，修炼结果已保存。');
    if (本楼) {
      const 新 = clone(mv.stat_data);
      Object.assign(新.修炼.最近结算, { 正文: 正文.slice(0, 1200), 续写: true });
      写入修炼快照(票据, mv, 新);
      return;
    }
    await setChatMessages([{ message_id: 票据.楼层, swipe_id: 票据.页, message: 修炼记录文本(最近.事实, 正文),
      extra: { ...当前.extra, [修炼楼层键]: { ...原标记, 续写: true } } }]);
  });
}

function 恢复脚本修炼(s: 状态提示记录, 前: 状态提示记录 | null) {
  if (s.修炼 || 前?.修炼) {
    const 曾 = 读修炼案(前 ?? {}), 案 = s.修炼 = s.修炼 ? 读修炼案(s) : clone(曾);
    案.来源 = clone(曾.来源);
    案.上次突破日 = 曾.上次突破日;
    案.最近结算 = clone(曾.最近结算);
    for (const [键, 条] of Object.entries(案.契机)) {
      if (Object.hasOwn(曾.契机, 键)) continue;
      if (曾.来源.includes(键) || /^(?:遭遇:|事件:|修档唯一:)/.test(键) ||
        条.等级 === '唯一' && !是已登记唯一来源(s, 条.来源 || 键)) delete 案.契机[键];
    }
    const 功法 = s.人物?.[当前主角(s)]?.实力?.功法;
    const 旧功法 = 前?.人物?.[当前主角(s)]?.实力?.功法;
    if (!功法 || 功法 === '无') delete 案.功法品级;
    else if (功法 !== 旧功法 && 案.功法品级 === 曾.功法品级) {
      delete 案.功法品级;
      案.功法品级 = 可用功法(s).find(项 => 项.名称 === 功法)?.品级;
    }
  }
}

function 恢复脚本实力(s: 状态提示记录, 前: 状态提示记录 | null) {
  const 名 = 当前主角(s);
  const 未开局 = !前?.开局?.已完成;
  const 冲击现场 = 是灵气冲击现场(s, 前);
  for (const [人名, 人] of Object.entries(s.人物 ?? {})) {
    if (!plain(人) || !plain(人.实力)) continue;
    const 旧人 = 前?.人物?.[人名];
    const 上限 = 冲击现场 && num(旧人?.实力?.阶位) === 0 ? 1 : 阶位修炼上限(s, 人名);
    const 旧阶 = num(旧人?.实力?.阶位), 阶 = Math.max(0, Math.trunc(num(人.实力.阶位)));
    if (未开局 || !旧人 || 冲击现场 && !旧阶) 人.实力.阶位 = Math.min(阶, 上限);
    else if (阶 > 上限 && 阶 !== 旧阶) 人.实力.阶位 = Math.min(旧阶, 上限);
    else 人.实力.阶位 = 阶;
    if (人名 === 名 && !未开局 && !(冲击现场 && 旧人?.实力?.阶位 === 0)) {
      const 池 = ensure(人, ['能力池']);
      for (const 键 of 能力上限键) {
        if (旧人?.能力池?.[键] !== undefined && !开局字段待补(前, '人物', 名, '能力池', 键)) 池[键] = 旧人.能力池[键];
      }
    }
    if (s.全局?.结构版本 === 2) { delete 人.实力.技能; continue; }
    const 技能 = ensure(人.实力, ['技能']);
    for (const [键, 技] of Object.entries(技能)) {
      if (plain(技) && 技.来源 === 修炼技能来源 && 旧人?.实力?.技能?.[键]?.来源 !== 修炼技能来源) delete 技能[键];
    }
    for (const [键, 技] of Object.entries(旧人?.实力?.技能 ?? {})) {
      if (plain(技) && 技.来源 === 修炼技能来源) 技能[键] = clone(技);
    }
  }
}

function 应用剧情阶位变化(s: 状态提示记录, 前: 状态提示记录 | null) {
  if (!前?.开局?.已完成) return;
  const 冲击 = 是灵气冲击现场(s, 前);
  for (const [名, 人] of Object.entries(s.人物 ?? {})) {
    const 原 = 前.人物?.[名];
    if (!plain(人) || !plain(人.实力) || !plain(原?.实力)) continue;
    const 原阶 = num(原.实力.阶位), 阶 = num(人.实力.阶位);
    if (阶 === 原阶 || 冲击 && 原阶 === 0 || 开局字段待补(前, '人物', 名, '实力', '阶位')) continue;
    const 池 = ensure(人, ['能力池']), 旧标准 = 开局阶位数值(原阶).池, 新标准 = 开局阶位数值(阶).池;
    for (const [当前, 上限] of 能力池配对) {
      const 差 = 新标准[上限] - 旧标准[上限];
      池[上限] = Math.max(0, num(原.能力池?.[上限], 旧标准[上限]) + 差);
      池[当前] = clamp(num(池[当前]), 0, 池[上限]);
    }
    const 五 = ensure(人.实力, ['五维']);
    五.体质 = Math.max(0, num(原.实力.五维?.体质, 10 + 原阶) + 阶 - 原阶);
    if (s.全局?.结构版本 === 2) { delete 人.实力.技能; continue; }
    const 技能 = ensure(人.实力, ['技能']);
    for (const [键, 技] of Object.entries(技能)) {
      if (plain(技) && 技.来源 === 修炼技能来源 && num(技.技能阶位) > 阶) delete 技能[键];
    }
    for (let 新阶 = 原阶 + 1; 新阶 <= 阶; 新阶++) 发突破技能(人, 新阶);
  }
}

/** 保护层暂存的标准首醒身份，只有时钟真正走到冲击现场、旧阶为零且未授系时才生效。 */
function 投影首醒身份(s: 状态提示记录, 前: 状态提示记录 | null) {
  if (!前 || s.全局?.结构版本 !== 2 || 前.全局?.结构版本 !== 2) return;
  for (const [名, 人] of Object.entries(s.人物 ?? {})) {
    const 原 = 前.人物?.[名];
    if (!plain(人?.实力) || !plain(原?.实力) || num(原.实力.阶位) !== 0 || num(人.实力.阶位) <= 0) continue;
    const 允许欲系 = 拥有欲系资格(名, 前.全局?.欲系觉醒者 ?? [], 前.记录?.NPC删除记录?.[名]?.身份版本 ?? 0);
    const 原身份 = 规范异能(原.实力.主异能 ?? {}, 允许欲系) ?? 规范异能({ 系别ID: '' });
    if (原身份.系别ID) continue;
    if (是灵气冲击现场(s, 前) && 首醒身份(原.实力, 人.实力, 允许欲系)) continue;
    // 未到现场或候选身份不合法时，连同模型写入的阶位、池与五维一并还原，不能借首醒补满。
    人.实力 = clone(原.实力);
    if (plain(原.能力池)) 人.能力池 = clone(原.能力池);
  }
}

function 正在重生成修炼结果(前: 状态提示记录 | null) {
  const 编号 = 前?.修炼?.最近结算?.编号;
  if (!编号) return false;
  const 末 = getLastMessageId(), 尾 = 读当前消息页(末);
  const 用户 = 尾?.role === 'user' ? 尾 : 读当前消息页(末 - 1);
  return 用户?.role === 'user' && 用户.extra?.[修炼楼层键]?.编号 === 编号;
}

function 挂修炼服务() {
  initializeGlobal('星陨之后_修炼', { 查看: 查看修炼, 预览: 预览修炼, 执行: 执行修炼, 登记: 执行修炼登记, 续写: 续写修炼 });
  console.info('[星陨之后·修炼] 已挂载');
}
