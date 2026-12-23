type 战斗资料 = Record<string, any>;
type 战斗票据 = { 聊天: string; 楼层: number; 页: number; 编号?: string; 回合?: number };
type 对手选项 = { 键: string; 单位: 战斗单位; 招式?: 感染招式 };

const 战斗占位 = '<StatusPlaceHolderImpl/>';
const 战斗记录键 = 'xingyun_combat';
let 聊天写入: { 聊天: string; 到期: number } | undefined;
let 普通生成中 = false;
let 战斗聊天版本 = 0;
const 正在续写结果 = new Set<string>();

function 当前主角(s: 战斗资料) {
  const 名 = s.全局?.当前路线;
  return 名 === '陆知行' || 名 === '季伯常' ? 名 : '';
}

function 临时对手(名称: string, 阶位: number, 品级: string): 战斗单位 {
  const 池 = 开局阶位数值(阶位).池;
  return {
    人物键: '', 名称, 阶位, 品级,
    能力池: { 生命: 池.生命上限, 生命上限: 池.生命上限, 体力: 池.体力上限, 体力上限: 池.体力上限,
      灵气值: 池.灵气上限, 灵气上限: 池.灵气上限 },
  };
}

function 可选对手(s: 战斗资料): 对手选项[] {
  const 主角 = 当前主角(s);
  const 对手: 对手选项[] = [];
  for (const [编号, 遭遇] of Object.entries<实际遭遇>(s.记录?.遭遇 ?? {})) {
    if (遭遇.状态 !== '遭遇' || !遭遇在场(s, 遭遇)) continue;
    const 单位 = 读取遭遇对手(s, 遭遇);
    if (单位.能力池.生命 > 0) 对手.push({ 键: '遭遇:' + 编号, 单位, 招式: 遭遇.招式 });
  }
  for (const [名, 人] of Object.entries(s.人物 ?? {}) as [string, 战斗资料][]) {
    if (名 === 主角 || 战斗受限(人) || !人物实际在场(s, 人) || 对手.some(项 => 项.单位.人物键 === 名)) continue;
    const 单位 = 读取战斗单位(名, 人);
    对手.push({ 键: '人物:' + 名, 单位 });
  }
  if (s.世界 && 灾变已经发生(s) && Number(s.世界?.当前世界最高阶) >= 1) {
    for (const 名称 of ['丧尸', '异兽']) {
      const 威胁 = num(s.世界?.威胁对比?.['周边最强' + 名称]);
      if (威胁 < 1) continue;
      const 阶位 = 战斗数值(威胁, 1, Number(s.世界.当前世界最高阶));
      对手.push({
        键: '预设:' + 名称,
        单位: 临时对手(名称, 阶位, 名称 === '丧尸' ? 'F' : 'D'),
      });
    }
  }
  return 对手;
}

function 战斗受限(人: 战斗资料 | undefined) {
  if (!人 || num(人.能力池?.生命) <= 0) return '人物已倒地或缺少能力池。';
  if (['阵亡', '失散', '失踪', '被俘', '未出现'].includes(人.状态) || ['植物人', '尸变'].includes(人.身体)) return '人物当前不能参战。';
  return '';
}

function 已学战斗技能(人物: 战斗资料) {
  return Object.keys(人物.实力?.技能 ?? {}).filter(名称 => 人物.实力.技能[名称]?.类型 !== '生活技能');
}

function 旧内嵌战斗技能(主角: string, 人: 战斗资料) {
  return Object.fromEntries(已学战斗技能(人).flatMap(名 => {
    const 配置 = 人.实力?.技能?.[名]?.战斗配置;
    return 配置 && ['攻击', '防御'].includes(配置.类型) &&
      [配置.体力, 配置.灵气].every(n => Number.isSafeInteger(n) && n >= 0) &&
      配置.体力 + 配置.灵气 > 0 ? [[名, 配置 as 战斗技能]] : [];
  }));
}

function 读取战斗动作(主角: 战斗单位, 人: 战斗资料, 觉醒目录 = false, 欲系名单: readonly string[] = [], 身份版本 = 0) {
  if (觉醒目录) {
    const 觉醒技能 = 读取觉醒技能(人, 主角.人物键, 欲系名单, 身份版本).flatMap(技能 => {
      const 报价 = 觉醒技能战斗报价(技能);
      if (!报价) return [];
      const 动作: 战斗动作 = { 名称: 技能.名称, ...报价, 技能: true, 技能编号: 技能.编号,
        技能熟练: 技能.熟练.名称, 技能经验: 技能.经验, ...(技能.熟练.下一档 === undefined ? {} : { 技能下一档: 技能.熟练.下一档 }),
        技能经验系数: 技能.经验系数,
        ...(技能.系 === '精神' ? { 判定属性: '精神' as const } : {}) };
      return [{ 键: '觉醒技能:' + 技能.编号, 动作 }];
    });
    return [...Object.entries(基础战斗动作).map(([键, 动作]) => ({ 键, 动作 })), ...觉醒技能];
  }
  const 登记 = 旧内嵌战斗技能(主角.人物键, 人);
  return [
    ...Object.entries(基础战斗动作).map(([键, 动作]) => ({ 键, 动作 })),
    ...Object.entries(登记).map(([名, 配置]) => {
      const 数据 = 人.实力.技能[名];
      const 熟练 = Math.max(0, ['入门', '熟练', '精通', '大成', '圆满'].indexOf(数据.熟练度));
      const 动作: 战斗动作 = { 名称: 名, ...配置, 技能: true, 阶位: 战斗数值(数据.技能阶位, 1, 11), 熟练 };
      return { 键: '技能:' + 名, 动作 };
    }),
  ];
}

function 临时对手本命(名称: string) {
  const 映射: readonly [RegExp, string][] = [
    [/魅|欲/, '欲'], [/治愈|医疗|牧师|僧/, '治愈'],
    [/时光|回响/, '时间'], [/虚空|裂隙/, '空间'], [/精神|魂|梦|幻/, '精神'],
    [/风|岚|飓/, '风'], [/雷|电/, '雷'], [/冰|霜|雪|寒/, '冰'],
    [/火|焰|炎|熔|燃|焚/, '火'], [/水|潮|浪|海|河/, '水'], [/土|岩|石|沙|山/, '土'],
    [/尸|兽|狼|虎|熊|蟒|蛮|巨/, '强化'],
  ];
  return { 阶位: 0, 主异能: { 小系: 映射.find(([词]) => 词.test(名称))?.[1] ?? '' } };
}

function 对手固定招式(s: 战斗资料, 敌: 战斗单位, 人: 战斗资料) {
  const 危重 = num(敌.能力池.生命) <= num(敌.能力池.生命上限) * .4;
  const 顺序 = 危重 ? ['恢复', '防御', '攻击'] : ['攻击', '防御', '恢复'];
  return 读取战斗动作(敌, 人, true, s.全局?.欲系觉醒者, s.记录?.NPC删除记录?.[敌.人物键]?.身份版本 ?? 0)
    .filter(项 => 项.动作.技能 && 顺序.includes(项.动作.类型))
    .map(项 => 项.动作)
    .sort((左, 右) => 顺序.indexOf(左.类型) - 顺序.indexOf(右.类型) ||
      ((右.指定伤害 ?? 0) + (右.指定防护 ?? 0) + (右.治疗 ?? 0)) - ((左.指定伤害 ?? 0) + (左.指定防护 ?? 0) + (左.治疗 ?? 0)));
}

function 战斗定位(楼层: number, s: 战斗资料): 战斗票据 | undefined {
  if (!新版聊天可写() || 楼层 < 0 || 楼层 !== getLastMessageId()) return;
  const 消息 = 读当前消息页(楼层);
  if (消息?.role !== 'assistant' || 消息.is_hidden) return;
  return {
    聊天: SillyTavern.getCurrentChatId(), 楼层, 页: 消息.swipe_id ?? 0,
    编号: s.战斗?.编号, 回合: s.战斗?.回合,
  };
}

function 查看战斗(s: 战斗资料, 楼层: number) {
  if (!新版聊天可写()) return { 提示: 旧局停写提示 };
  const 名 = 当前主角(s);
  const 人 = s.人物?.[名];
  const 票据 = 战斗定位(楼层, s);
  const 战斗 = s.战斗 as 战斗状态 | undefined;
  if (!人 || !s.开局?.已完成) return { 提示: '完成开局后可使用战斗页。', 战斗 };
  const 缺项 = 开局待补操作(s, '战斗');
  if (缺项 && 战斗?.结果 !== '交战中') return { 提示: 缺项, 战斗 };
  const 主角 = 读取战斗单位(名, 人);
  const 锁定 = 脚本操作锁定();
  const 预定义技能 = s.全局?.结构版本 === 2;
  const 动作 = 票据 && 战斗?.结果 === '交战中'
    ? 读取战斗动作(主角, 人, 预定义技能, s.全局?.欲系觉醒者, s.记录?.NPC删除记录?.[名]?.身份版本 ?? 0).map(({ 键, 动作 }) => {
        const 连携就绪 = Boolean(动作.连携 && 战斗?.状态?.上招?.主角 === 动作.连携.前置);
        const 基础预览 = 战斗技能强度(主角, 动作);
        return {
          ...动作, 键, 连携就绪,
          预览: { ...基础预览, 伤害比例: 基础预览.伤害比例 + (连携就绪 ? 动作.连携!.伤害 : 0) },
          禁用原因: 战斗受限(人) || (主角.能力池.生命 <= 0 ? '主角已倒地'
            : 主角.能力池.体力 < 动作.体力 ? '体力不足'
            : 主角.能力池.灵气值 < 动作.灵气 ? '灵气不足'
            : 动作.类型 === '恢复' && (战斗?.状态?.已恢复 ?? 0) >= 战斗恢复上限(主角.阶位) ? '本场恢复次数已用尽' : ''),
        };
      })
    : [];
  const 记录 = 票据 && getChatMessages(楼层)[0]?.extra?.[战斗记录键];
  return {
    战斗, 主角, 票据, 锁定, 动作, 预定义: 预定义技能,
    恢复次数: { 已用: 战斗?.状态?.已恢复 ?? 0, 上限: 战斗恢复上限(主角.阶位) },
    可重写: Boolean(战斗?.回合 && 记录?.编号 === 战斗.编号 && 记录?.回合 === 战斗.回合),
    续写失败: Boolean(记录?.续写失败),
    开战禁用: 战斗受限(人),
    对手: 票据 && 战斗?.结果 !== '交战中' && !战斗受限(人) ? 可选对手(s) : [],
  };
}

function 校验战斗楼层(票据: 战斗票据) {
  校验新版聊天();
  const mv = 读快照变量({ type: 'message', message_id: 票据.楼层 });
  const s = mv?.stat_data;
  const 当前 = s && 战斗定位(票据.楼层, s);
  if (!当前 || 当前.聊天 !== 票据.聊天 || 当前.页 !== 票据.页 || 当前.编号 !== 票据.编号 || 当前.回合 !== 票据.回合) {
    throw Error('聊天或战斗回合已变化，请从最新状态栏操作。');
  }
  return { mv, s };
}

async function 执行战斗操作(票据: 战斗票据, 操作: (mv: BattleMvuData, s: 战斗资料, 版本: number) => Promise<void>) {
  return 执行聊天楼层操作(版本 => {
    const { mv, s } = 校验战斗楼层(票据);
    return 操作(mv, s, 版本);
  });
}

function 聊天写入中() {
  if (聊天写入 && (聊天写入.聊天 !== SillyTavern.getCurrentChatId() || Date.now() >= 聊天写入.到期)) {
    聊天写入 = undefined;
    战斗聊天版本++;
  }
  return Boolean(聊天写入);
}

function 脚本繁忙原因() {
  if (普通生成中) return '酒馆正在生成聊天回复。';
  if (Mvu.isDuringExtraAnalysis()) return 'MVU 正在解析变量。';
  return 聊天写入中() ? '正在写入聊天楼层。' : '';
}

function 脚本操作锁定() { return Boolean(脚本繁忙原因()); }

function 执行同步操作<T>(操作: () => T): T {
  校验新版聊天();
  if (脚本操作锁定()) throw Error('当前正在生成或结算，请稍候。');
  return 操作();
}

async function 执行聊天楼层操作<T>(操作: (版本: number) => Promise<T>) {
  校验新版聊天();
  if (脚本操作锁定()) throw Error('当前正在生成或结算，请稍候。');
  const 锁 = 聊天写入 = { 聊天: SillyTavern.getCurrentChatId(), 到期: Date.now() + 6000 };
  try {
    return await 操作(战斗聊天版本);
  } finally {
    if (聊天写入 === 锁) {
      聊天写入 = undefined;
      通知底栏刷新(getLastMessageId());
    }
  }
}

async function 执行结果续写<T>(票据: Pick<战斗票据, '聊天' | '楼层' | '页'>, 续写: (版本: number) => Promise<T>) {
  校验新版聊天();
  if (脚本操作锁定()) throw Error('当前正在生成或结算，请稍候。');
  const 版本 = 战斗聊天版本;
  const 键 = JSON.stringify([版本, 票据.聊天, 票据.楼层, 票据.页]);
  if (正在续写结果.has(键)) throw Error('这次结果正在续写。');
  正在续写结果.add(键);
  try { return await 续写(版本); }
  finally { 正在续写结果.delete(键); }
}

type BattleMvuData = ReturnType<typeof Mvu.getMvuData>;

function 战斗记录(战斗: 战斗状态, 续写失败 = false) {
  return { [战斗记录键]: { 编号: 战斗.编号, 回合: 战斗.回合, 续写失败 } };
}

function 同一场地(票据: 战斗票据, 版本: number) {
  聊天写入中();
  return 战斗聊天版本 === 版本 && SillyTavern.getCurrentChatId() === 票据.聊天;
}

function 校验战斗落点(票据: 战斗票据, 版本: number, 楼层: number, 战斗: 战斗状态) {
  if (!同一场地(票据, 版本) || getLastMessageId() !== 楼层) return false;
  const 消息 = 读当前消息页(楼层);
  const 记录 = 消息?.extra?.[战斗记录键];
  return 消息?.role === 'assistant' && 记录?.编号 === 战斗.编号 && 记录?.回合 === 战斗.回合;
}

function 落战斗能力池(s: 战斗资料, 单位: 战斗单位) {
  const 池 = s.人物?.[单位.人物键]?.能力池;
  if (!单位.人物键 || !池) return;
  for (const 键 of ['生命', '体力', '灵气值'] as const) 池[键] = 单位.能力池[键];
}

function 转义战斗名称(名称: string) {
  return _.escape(名称).replace(/[\\`*_[\]~]/g, '\\$&').replace(/[{}]/g, 字 => 字 === '{' ? '&#123;' : '&#125;');
}

function 战斗正文事实(s: 战斗资料, 战斗: 战斗状态, 格式化 = (名称: string) => 名称) {
  const 表 = 改名映射(s);
  const 主名 = 格式化(换名(战斗.主角, 表));
  const 敌名 = 格式化(战斗.对手.人物键 ? 换名(战斗.对手.名称, 表) : 战斗.对手.名称);
  const 动作 = 战斗.战报.map(步 => {
    const 主动 = 步.行动者 === '主角';
    const 谁 = 主动 ? 主名 : 敌名;
    const 目标 = 主动 ? 敌名 : 主名;
    const 资源 = [步.体力 && `体力${步.体力 > 0 ? '+' : ''}${步.体力}`, 步.灵气 && `灵气${步.灵气}`].filter(Boolean).join('、');
    const 装备 = (步.装备 ?? []).map(项 => {
      const 使用者 = 项.槽位 === '防具' ? 目标 : 谁;
      return `${使用者}的${格式化(项.名称)}发挥了效果${项.耐久后 === 0 ? '后损坏' : ''}`;
    }).join('、');
    const 效果 = [
      步.治疗 && `${谁}治疗生命+${步.治疗}`,
      步.再生 && `${谁}再生生命+${步.再生}`,
      步.灼烧 && `${谁}灼烧生命-${步.灼烧}`,
      步.吸血 && `${谁}汲取生命+${步.吸血}`,
      步.自损 && `${谁}自损生命-${步.自损}`,
      步.返还体力 && `${谁}返还体力+${步.返还体力}`,
      步.返还灵气 && `${谁}返还灵气+${步.返还灵气}`,
      步.连携 && `${谁}触发连携「${步.连携}」`,
      ...(步.异常 ?? []).map(现象 => `${谁}${现象}`),
      步.感染 && `${目标}感染+${步.感染}`,
      步.反噬 && `${谁}反噬生命-${步.反噬}`,
      步.格挡 && `${谁}以格挡额外减伤${步.格挡}%`,
    ].filter(Boolean).join('、');
    return `${谁}使用${步.行动}，${步.判定}${步.伤害 ? `，${目标}生命-${步.伤害}` : ''}${效果 ? `，${效果}` : ''}${资源 ? `，${资源}` : ''}${装备 ? `，${装备}` : ''}。`;
  }).join('');
  const 结尾 = {
    交战中: '双方仍在交战，等待玩家选择。',
    胜利: `${敌名}倒地，战斗结束。`,
    败北: 战斗.结束原因 ? `${战斗.结束原因}，战斗结束。` : `${主名}倒地，战斗结束。`,
    撤退: `${主名}已脱离，战斗结束。`,
    中断: `战斗已中断。${战斗.结束原因 ?? ''}`,
  }[战斗.结果];
  return { 主名, 敌名, 动作, 结尾 };
}

async function 续写战斗(票据: 战斗票据, 版本: number, 楼层: number, s: 战斗资料, 战斗: 战斗状态) {
  if (!校验战斗落点(票据, 版本, 楼层, 战斗)) return;
  const 原回复 = 读当前消息页(楼层);
  const 事实 = 战斗正文事实(s, 战斗);
  const 逃脱 = 战斗.最后动作 === '逃脱' ? `本次主角尝试逃脱，${战斗.结果 === '撤退' ? '已经成功' : '未能成功'}。承接逃脱的成败与损耗。` : '';
  const 输入 = `地点：${String(s.世界?.当前地点 || '当前场景').slice(0, 60)}。主角：${事实.主名}。对手：${事实.敌名}。${逃脱}${事实.动作}${事实.结尾}`;
  const 指令 = '用第三人称写两到四句，承接给定战果，描写对手和环境。主角台词、内心和新的自愿行动由玩家提供。倒地者仍可获救。写到玩家可接手时停笔，只输出正文。';
  const 同页 = () => {
    const 当前 = 读当前消息页(楼层);
    return !脚本操作锁定() && 校验战斗落点(票据, 版本, 楼层, 战斗) &&
      (当前?.swipe_id ?? 0) === (原回复?.swipe_id ?? 0) && 当前?.message === 原回复?.message;
  };
  try {
    const raw = await generateRaw({
      user_input: 输入,
      ordered_prompts: [{ role: 'system', content: 指令 }, 'user_input'],
      max_chat_history: 0,
      overrides: { chat_history: { with_depth_entries: false, author_note: '', prompts: [] } },
      should_stream: false,
    });
    if (!同页()) return;
    const 正文 = raw
      .replace(/<(think|thought|analysis)>[\s\S]*?<\/\1>/gi, '')
      .replace(/<(?:StatusPlaceHolderImpl\s*\/|\/?(?:UpdateVariable|JSONPatch|Analysis|think|thought|recall|supplement)\b)[^>]*>[\s\S]*$/i, '')
      .trim();
    if (!正文) throw Error('未收到可用的战斗正文。');
    const 消息 = getChatMessages(楼层)[0];
    await setChatMessages([{ message_id: 楼层, swipe_id: 原回复?.swipe_id ?? 0, message: 正文 + '\n\n' + 战斗占位, extra: { ...消息.extra, ...战斗记录(战斗) } }]);
  } catch (error) {
    console.warn('[星陨之后·战斗] 正文生成失败', error);
    if (!同页()) return;
    const 消息 = getChatMessages(楼层)[0];
    await setChatMessages([{ message_id: 楼层, swipe_id: 原回复?.swipe_id ?? 0, message: 消息.message, extra: { ...消息.extra, ...战斗记录(战斗, true) } }]);
  }
}

function 开始战斗(票据: 战斗票据, 对手键: string, 自定义名称?: string) {
  return 执行战斗操作(票据, async (mv, s, 版本) => {
    if (!s.开局?.已完成 || s.战斗?.结果 === '交战中') throw Error('当前无法开启新战斗。');
    const 缺项 = 开局待补操作(s, '战斗');
    if (缺项) throw Error(缺项);
    const 主角 = 当前主角(s);
    const 受限 = 战斗受限(s.人物?.[主角]);
    if (受限) throw Error(受限);
    let 对手: 战斗单位 | undefined;
    if (对手键 === '自定义') {
      const 名称 = typeof 自定义名称 === 'string' ? 自定义名称.replace(/[\r\n\u2028\u2029]+/g, ' ').trim() : '';
      if (!名称) throw Error('请输入敌人名称。');
      对手 = 临时对手(名称, 战斗数值(s.人物[主角].实力?.阶位, 0, 11), 'F');
    } else {
      对手 = 可选对手(s).find(项 => 项.键 === 对手键)?.单位;
    }
    if (!对手) throw Error('这个对手已不在可选列表。');
    const 名 = 转义战斗名称(对手.人物键 ? 换名(对手.名称, 改名映射(s)) : 对手.名称);
    const 遭遇编号 = 对手键.startsWith('遭遇:') ? 对手键.slice('遭遇:'.length) : undefined;
const 战斗: 战斗状态 = { 编号: crypto.randomUUID(), 回合: 0, 主角, 对手, 结果: '交战中', 战报: [], 状态: { 主角: {}, 对手: {} }, 契机对手: Boolean(遭遇编号), 遭遇编号,
      地点: 当前世界场景(s).地点 };
    const 新 = clone(s);
    新.战斗 = 战斗;
    记录脚本行动(新, '与' + 对手.名称 + '交战');
    const data = { ...mv, stat_data: 新 };
    const 楼层 = 票据.楼层 + 1;
    // MVU 会跳过不足 5 字的助手占位。先建楼，再同时写入战斗变量和可渲染的底栏。
    const 同一战斗 = () => 校验战斗落点(票据, 版本, 楼层, 战斗);
    await 等待读回写入(() => createChatMessages([{ role: 'assistant', message: '开战中…', extra: 战斗记录(战斗) }]),
      同一战斗, () => 同一场地(票据, 版本) && (getLastMessageId() === 票据.楼层 || 同一战斗()));
    if (!同一战斗()) throw Error('开战楼层已变化，请从最新状态栏操作。');
    const message = `与${名}的战斗开始。\n\n${战斗占位}`;
    const 读回完成 = () => 同一战斗() && getChatMessages(楼层)[0]?.message === message &&
      读快照变量({ type: 'message', message_id: 楼层 }).stat_data?.战斗?.编号 === 战斗.编号;
    await 等待读回写入(() => setChatMessages([{ message_id: 楼层, message, data: 压缩快照档案(data, 楼层) }]), 读回完成, 同一战斗);
    if (同一战斗() && !读回完成()) {
      throw Error('开战状态未写入，请从最新状态栏重试。');
    }
  });
}

function 执行战斗回合(票据: 战斗票据, 动作键: string) {
  return 执行战斗操作(票据, async (mv, s, 版本) => {
    const 原战斗 = s.战斗 as 战斗状态 | undefined;
    if (原战斗?.结果 !== '交战中' || 原战斗.主角 !== 当前主角(s)) throw Error('当前没有可操作的战斗。');
    const 主角人物 = s.人物?.[原战斗.主角];
    if (!主角人物) throw Error('找不到主角的状态。');
    const 主角 = 读取战斗单位(原战斗.主角, 主角人物);
    const 预定义技能 = s.全局?.结构版本 === 2;
    const 动作 = 读取战斗动作(主角, 主角人物, 预定义技能, s.全局?.欲系觉醒者, s.记录?.NPC删除记录?.[原战斗.主角]?.身份版本 ?? 0).find(项 => 项.键 === (动作键 === '逃脱' ? '撤退' : 动作键))?.动作;
    if (!动作 || 战斗受限(主角人物) || !可执行战斗动作(主角, 动作) ||
      (动作.类型 === '恢复' && (原战斗.状态?.已恢复 ?? 0) >= 战斗恢复上限(主角.阶位))) throw Error('这个动作当前不可用。');
    const 对手键 = 原战斗.对手.人物键;
    const 对手人物 = 对手键 && s.人物?.[对手键];
    const 遭遇 = 原战斗.遭遇编号 && s.记录?.遭遇?.[原战斗.遭遇编号] as 实际遭遇 | undefined;
    if (原战斗.遭遇编号 && (!遭遇 || !遭遇在场(s, 遭遇) || 遭遇.状态 !== '遭遇')) throw Error('对手已不在原交战现场。');
    const 对手 = 对手人物 ? 读取战斗单位(对手键, 对手人物) : clone(原战斗.对手);
    const 新状态 = clone(s);
    准备参战装备(新状态, 主角);
    准备参战装备(新状态, 对手);
    const 对手本命 = 对手人物 || (预定义技能 ? { 实力: { ...临时对手本命(对手.名称), 阶位: 对手.阶位 } } : undefined);
    const 敌方招式: 战斗动作[] = [];
    if (遭遇?.招式) 敌方招式.push({ ...基础战斗动作.攻击, 名称: 遭遇.招式, 附带: 遭遇.招式 });
    if (对手本命) 敌方招式.push(...(预定义技能
      ? 对手固定招式(s, 对手, 对手本命)
      : 读取战斗动作(对手, 对手人物, false, s.全局?.欲系觉醒者).filter(项 => 项.动作.技能 && 项.动作.类型 === '攻击').map(项 => 项.动作)));
const 判定 = 结算单挑(主角, 对手, 动作, undefined, 敌方招式, 原战斗.状态);
    const 玩家战报 = 判定.战报.find(步 => 步.行动者 === '主角');
    if (预定义技能 && 动作.技能编号 && 玩家战报) {
      const 原经验 = 主角人物.实力?._技能进度?.[动作.技能编号]?.经验;
      const 新经验 = 结算觉醒经验(原经验, {
        有效: 玩家战报.技能效果 === true,
        大成功: 玩家战报.判定 === '大成功' && 玩家战报.技能效果 === true,
        完成攻击: 动作.类型 === '攻击' && ['失败', '大失败'].includes(玩家战报.判定),
      }, 动作.技能经验系数);
      if (新经验 > 规范技能经验(原经验)) {
        const 新主角 = 新状态.人物[原战斗.主角];
        新主角.实力._技能进度 = { ...(新主角.实力._技能进度 ?? {}), [动作.技能编号]: { 经验: 新经验 } };
      }
    }
    for (const 步 of 判定.战报) {
      for (const 项 of 步.装备 ?? []) {
        新状态.物资.库存[项.物品键].耐久 = 项.耐久后;
      }
    }
    delete 对手.装备;
    const 战斗: 战斗状态 = { ...原战斗, 回合: 原战斗.回合 + 1, 对手, ...判定, 最后动作: 动作.名称 };
    新状态.战斗 = 战斗;
    记录脚本行动(新状态, 动作.名称);
    落战斗能力池(新状态, 主角);
    落战斗能力池(新状态, 对手);
    应用战斗附带(新状态, 战斗);
    保存遭遇战况(新状态, 战斗);
    派生全部(新状态);
    结算战斗契机(新状态, 战斗, 主角);
    const data = { ...mv, stat_data: 新状态 };
    const 事实 = 战斗正文事实(新状态, 战斗, 转义战斗名称);
    const 结果文本 = 事实.动作 + 事实.结尾 + '\n\n' + 战斗占位;
    const 成功 = await 创建操作结果楼(票据, 版本, data, `[战斗操作] ${事实.主名}：${动作.名称}（${事实.敌名}）`, 结果文本,
      战斗记录(战斗), { 类型: '战斗', 编号: 战斗.编号, 回合: 战斗.回合 });
    if (!成功 && 同一场地(票据, 版本)) throw Error('无法确认战斗结果楼，请重新查看最新楼层。');
  });
}

function 强制终止战斗(票据: 战斗票据) {
  return 执行战斗操作(票据, async (mv, s, 版本) => {
    const 原战 = s.战斗 as 战斗状态 | undefined;
    if (原战?.结果 !== '交战中') throw Error('当前没有正在进行的战斗。');
    const 战斗: 战斗状态 = { ...原战, 结果: '中断', 结束原因: '玩家强制终止', 最后动作: '强制终止' };
    const 新 = { ...s, 战斗 }, 数据 = { ...mv, stat_data: 新 };
    await 创建操作结果楼(票据, 版本, 数据, '[系统操作] 强制终止战斗。',
      '战斗已中断。已结算的损耗仍然有效。\n\n' + 战斗占位, 战斗记录(战斗), { 类型: '战斗', 编号: 战斗.编号, 回合: 战斗.回合 });
  });
}

function 重写战斗正文(票据: 战斗票据) {
  return 执行结果续写(票据, async 版本 => {
    const { s } = 校验战斗楼层(票据);
    const 战斗 = s.战斗 as 战斗状态 | undefined;
    if (!战斗?.回合 || !校验战斗落点(票据, 版本, 票据.楼层, 战斗)) throw Error('没有可重写的战斗正文。');
    await 续写战斗(票据, 版本, 票据.楼层, s, 战斗);
  });
}

function 恢复脚本战斗(s: 战斗资料, 前: 战斗资料) {
  const 主角 = 当前主角(前);
  const 新技 = s.人物?.[主角]?.实力?.技能;
  for (const [键, 技] of Object.entries(新技 ?? {}) as [string, 战斗资料][]) {
    if (!plain(技)) continue;
    const 配置 = 前.人物?.[主角]?.实力?.技能?.[键]?.战斗配置;
    if (配置) 技.战斗配置 = clone(配置);
    else delete 技.战斗配置;
  }
  const 战斗 = 前.战斗 as 战斗状态 | undefined;
  if (!战斗) {
    delete s.战斗;
    return;
  }
  s.战斗 = clone(战斗);
  if (战斗.结果 === '交战中') {
    const 原地点 = 战斗.地点 || 当前世界场景(前).地点, 新地点 = 当前世界场景(s).地点;
    const 对手 = 战斗.对手.人物键;
    const 新主 = s.人物?.[战斗.主角], 新敌 = 对手 && s.人物?.[对手];
    const 换场 = 有效世界地点(原地点) && 有效世界地点(新地点) && !同场地点(s, 原地点, 新地点);
    const 不能交战 = (人: 战斗资料 | undefined) => !人 || ['阵亡', '失散', '失踪', '被俘', '未出现'].includes(人.状态) ||
      ['植物人', '尸变'].includes(人.身体);
    if (换场 || 不能交战(新主) || 对手 && 不能交战(新敌)) {
      s.战斗.结果 = '中断';
      s.战斗.结束原因 = 换场 ? '剧情已经离开交战现场' : '参战者已无法继续交战';
      return;
    }
  }
  const 尾 = getChatMessages(-1)[0];
  const 玩家楼 = 尾?.role === 'user' ? 尾 : getChatMessages(-2)[0];
  const 记录 = 玩家楼?.role === 'user' && 玩家楼.extra?.[战斗记录键];
  const 重写当回合 = 记录?.编号 === 战斗.编号 && 记录?.回合 === 战斗.回合;
  if (战斗.结果 !== '交战中' && !重写当回合) return;
  for (const 名 of [战斗.主角, 战斗.对手.人物键].filter(Boolean)) {
    const 原 = 前.人物?.[名];
    if (!原) continue;
    if (重写当回合) for (const { 键, 物 } of 读取装备槽(原, 名, 前.物资?.库存 ?? {})) {
      ensure(s, ['物资', '库存'])[键] = clone(物);
      if (plain(s.人物?.[名])) s.人物[名].装备 = clone(原.装备);
    }
    const 人 = s.人物?.[名];
    if (!人 || typeof 人 !== 'object') {
      ensure(s, ['人物'])[名] = clone(原);
      continue;
    }
    人.能力池 = clone(原.能力池);
    人.身体 = 原.身体;
    人.伤势 = clone(原.伤势);
    if (原.生存) ensure(人, ['生存']).感染度 = 原.生存.感染度;
    人.状态 = 原.状态;
    人.死亡 = clone(原.死亡);
  }
}

function 挂战斗服务() {
  initializeGlobal(战斗服务名, { 查看: 查看战斗, 开始: 开始战斗, 补录: 补录实际遭遇, 行动: 执行战斗回合, 终止: 强制终止战斗, 重写: 重写战斗正文 });
  const 停止 = [
    eventOn(tavern_events.GENERATION_STARTED, (_类型, _设置, dryRun) => {
      if (dryRun) return;
      if (聊天写入中() && SillyTavern.stopGeneration?.()) return;
      普通生成中 = true;
    }),
    eventOn(tavern_events.GENERATION_ENDED, () => { 普通生成中 = false; }),
    eventOn(tavern_events.GENERATION_STOPPED, () => { 普通生成中 = false; }),
    eventOn(tavern_events.CHAT_CHANGED, () => { 战斗聊天版本++; 聊天写入 = undefined; 普通生成中 = false; 恢复末尾操作楼(); }),
  ];
  $(window).one('pagehide', () => {
    战斗聊天版本++;
    for (const 监听 of 停止) 监听.stop();
  });
  console.info('[星陨之后·战斗] 已挂载');
}
