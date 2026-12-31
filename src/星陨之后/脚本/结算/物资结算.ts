type 物资手续项 = { 键: string; 数量: number; 来源总量?: number; 名称?: string; 分类?: import('../../共用/库存.ts').物品分类值; 单位?: string; 阶位?: number; 品质?: string;
  说明?: string; 特性?: string; 重量?: number; 晶核来源?: string; 功法品级?: string };
type 物资条款 = { 类型: '交易' | '搜刮'; 来源: string; 给出: 物资手续项[]; 获得: 物资手续项[];
  结算积分?: { 账户: '领地' | '官方'; 变化: number } };
type 交易场景 = { 聊天: string; 楼层: number; 页: number; 正文: number; 地点: string; 对象: string };
type 交易报价 = { 编号: string; 条款: 物资条款; 场景?: 交易场景 };
type 独立物资变动 = { 键: string; 增减: number; 证据: string };

function 校验登记物资(输入: 物资手续项, 需属性: boolean): 物资手续项 {
  const 名称 = 修炼纯文本(输入.名称 ?? '', 100);
  const 键 = 修炼纯文本(输入.键, 100) || 名称;
  const { 分类, 数量, 阶位, 品质, 晶核来源, 功法品级 } = 输入;
  if (!键 || ['__proto__', 'constructor', 'prototype'].includes(键) || !Number.isSafeInteger(数量) || 数量 < 1) {
    throw Error('请填写有效物品和正整数数量。');
  }
  if (需属性 && (!名称 || !是物品分类(分类)) || 阶位 !== undefined && (!Number.isInteger(阶位) || 阶位 < 0 || 阶位 > 11) ||
    品质 !== undefined && !库存品质.includes(品质) || 晶核来源 !== undefined && !['非人', '人类已处理', '人类未处理', '特殊', '未知'].includes(晶核来源) ||
    功法品级 !== undefined && !品级序.slice(0, 9).includes(功法品级)) throw Error('请核对物品属性。');
  const 重量 = 输入.重量 === undefined ? undefined : 物品重量克(输入.重量) / 1000;
  return { 说明: 修炼纯文本(输入.说明 ?? '', 600), 特性: 修炼纯文本(输入.特性 ?? '', 600) || undefined, 键, 数量, 名称: 名称 || undefined, 分类, 单位: 修炼纯文本(输入.单位 ?? '', 12) || undefined, 阶位, 品质, 重量, 晶核来源, 功法品级 };
}

function 晶核获得问题(项: 物资手续项) {
  if (项.分类 !== '晶核') return '';
  if (!Number.isInteger(项.阶位) || 项.阶位! < 1 || 项.阶位! > 11) return `晶核「${项.名称 || 项.键}」须登记阶位（1–11）。`;
  if (!['非人', '人类已处理', '人类未处理', '特殊'].includes(项.晶核来源 ?? '')) {
    return `晶核「${项.名称 || 项.键}」须登记来源（非人、人类已处理、人类未处理或特殊），不能以“未知”入库。`;
  }
  return '';
}

function 玩家确认交易(输入: string, 编号: string) {
  const 文 = 输入.trim();
  if (/[？?]|不要|不买|不想|取消|拒绝|先不|考虑|如果|假如/.test(文)) return false;
  return /^(?:确认(?:交易)?|成交|同意(?:交易)?|按这个(?:价格)?(?:买|卖|成交)?)(?:[。！!\s]*)$/.test(文) ||
    (文.includes(编号) && /^(?:确认|同意|成交)/.test(文));
}

function 玩家明确交易(条款: 物资条款, 输入: string, s: 状态提示记录) {
  const 文 = 输入.normalize('NFKC');
  if (!/买|卖|换|成交|交易/.test(文) || /不要|不买|不想|取消|考虑|如果|假如|多少钱|能不能|要不要/.test(文) ||
      !文.includes(条款.来源)) return false;
  const 项目 = [...条款.给出, ...条款.获得];
  const 数量匹配 = (数: number, 名: string) => new RegExp('(?:^|[^0-9])' + 数 + '\\s*(?:个|份|枚|桶|件|点|盒|把|袋|瓶)?\\s*' + _.escapeRegExp(名)).test(文);
  return 项目.length > 0 && 项目.every(项 => {
    const 名 = 项.名称 || s.物资?.库存?.[项.键]?.名称 || 项.键;
    return 数量匹配(项.数量, 名);
  }) && (!条款.结算积分 || 数量匹配(Math.abs(条款.结算积分.变化), 条款.结算积分.账户));
}

function 应用物资条款(s: 状态提示记录, 条款: 物资条款) {
  if (!条款.给出.length && !条款.获得.length && !条款.结算积分?.变化) throw Error('交易内容为空。');
  if (条款.类型 === '搜刮' && (条款.给出.length || 条款.结算积分)) throw Error('搜刮不应产生付款。');
  const 主 = 当前主角(s);
  const 库 = clone(s.物资?.库存 ?? {}) as 状态提示记录;
  const 贡献点 = clone(s.物资?.贡献点 ?? {}) as 状态提示记录;
  const 能用仓库 = 物资所在场景(s).在基地;
  const 验证物键 = (键: string) => typeof 键 === 'string' && 键.trim() && !['__proto__', 'constructor', 'prototype'].includes(键);
  const 看物 = (键: string) => Object.hasOwn(库, 键) ? 库[键] : undefined;
  const 可用 = (键: string, 物: 状态提示记录) => 可用库存(物) &&
    (是聚落库存(s, 键, 物) ? 能用仓库 : 主角背包物品(s, 键, 物));
  for (const { 键, 数量 } of 条款.给出) {
    const 物 = 看物(键);
    if (排队鉴定所(s, 键)) throw Error('该遗物正在等待鉴定，请先取消排队。');
    if (!验证物键(键) || !Number.isSafeInteger(数量) || 数量 <= 0 || !可用(键, 物) || num(物.数量) < 数量) {
      throw Error(`「${键}」的可用库存不足。`);
    }
    if ((物.数量 -= 数量) === 0) delete 库[键];
  }
  let 有计重获得 = false;
  for (const 项 of 条款.获得) {
    const { 键, 数量 } = 项;
    if (!验证物键(键) || !Number.isSafeInteger(数量) || 数量 <= 0) throw Error('获得项目缺少有效物品键或数量。');
    const 原 = 看物(键);
    if (原) {
      const 原晶核问题 = 晶核获得问题({ ...原, 键, 数量: 1 });
      if (原晶核问题) throw Error(`现有${原晶核问题}请先在修炼页补全资料，再合并这笔新晶核。`);
    }
    const 资料问题 = 晶核获得问题({ ...项, 分类: 项.分类 ?? 原?.分类 });
    if (资料问题) throw Error(资料问题);
    if (原) {
      if (!可用(键, 原) || 项.名称 && 项.名称 !== 原.名称 || 项.分类 && 项.分类 !== 原.分类 ||
        项.说明 && 项.说明 !== 原.说明 || 项.特性 && 项.特性 !== 原.特性 ||
        项.晶核来源 && 项.晶核来源 !== 原.晶核来源 || 项.功法品级 && 项.功法品级 !== 原.功法品级 ||
        项.阶位 !== undefined && 项.阶位 !== 原.阶位 ||
        项.重量 !== undefined && 物品重量克(项.重量) !== 物品重量克(原.重量)) throw Error(`「${键}」与现有库存条目不一致。`);
      if (独立物品分类(原.分类)) throw Error(`装备「${键}」需要独立的库存键。`);
    } else {
      if (!项.名称 || !项.分类 || 键.startsWith('仓库_') || 独立物品分类(项.分类) && 数量 !== 1) {
        throw Error(`「${键}」缺少新物品的必要资料或需要独立键。`);
      }
      库[键] = { 名称: 项.名称, 分类: 项.分类, 单位: 项.单位 ?? '个', 数量: 0, 阶位: 项.阶位 ?? 0,
        品质: 项.品质 ?? '无', 归属: 主, 位置: '随身', 耐久: 100, 说明: 项.说明 || '', ...(项.特性 ? { 特性: 项.特性 } : {}), 重量: 物品重量克(项.重量) / 1000,
        ...(项.晶核来源 ? { 晶核来源: 项.晶核来源 } : {}), ...(项.功法品级 ? { 功法品级: 项.功法品级 } : {}) };
    }
    固定遗物资料(库[键]);
    库[键].数量 = num(库[键].数量) + 数量;
    if (库[键].数量 > 999999999) throw Error('库存数量超过上限。');
    if (物品负重克(s, 键, 库[键])) 有计重获得 = true;
  }
  if (有计重获得) 校验背包负重(s, 库);
  if (条款.结算积分) {
    const { 账户, 变化 } = 条款.结算积分;
    if (!['领地', '官方'].includes(账户) || !Number.isSafeInteger(变化)) throw Error('贡献点格式有误。');
    const 余 = num(贡献点[账户]) + 变化;
    if (余 < 0 || 余 > 999999999) throw Error('贡献点余额不足或超过上限。');
    贡献点[账户] = 余;
  }
  Object.assign(ensure(s, ['物资']), { 库存: 库, 贡献点 });
}

function 报价正文摘要(原文: string) {
  return 快照正文指纹(原文);
}

function 交易对象在场(s: 状态提示记录, 对象: string) {
  const 人 = s.人物?.[对象];
  if (人) return 人物实际在场(s, 人) && 人.身体 !== '尸变';
  return !['离开', '覆灭'].includes(s.势力?.[对象]?.状态);
}

function 当前交易场景(s: 状态提示记录, 对象: string): 交易场景 | undefined {
  const 场地 = 当前世界场景(s), 楼层 = getLastMessageId();
  const 消息 = 读当前消息页(楼层);
  if (场地.冲突 || !有效世界地点(场地.地点) || 消息?.role !== 'assistant' || !交易对象在场(s, 对象)) return;
  return { 聊天: SillyTavern.getCurrentChatId(), 楼层, 页: 消息.swipe_id ?? 0,
    正文: 报价正文摘要(消息.message), 地点: 场地.地点, 对象 };
}

function 报价校验(s: 状态提示记录, 待: 交易报价) {
  const 场景 = 待.场景;
  if (!场景) return '旧报价缺少场景记录，请向原交易对象重新询价。';
  const 位置 = 当前世界场景(s);
  if (位置.冲突 || !同场地点(s, 位置.地点, 场景.地点) || 场景.对象 !== 待.条款.来源 || !交易对象在场(s, 场景.对象)) {
    return '已离开交易现场，或交易对象已经离开。';
  }
  if (SillyTavern.getCurrentChatId() !== 场景.聊天 || 场景.楼层 > getLastMessageId()) return '报价属于其他聊天或回复分支。';
  const 消息 = 读当前消息页(场景.楼层);
  if (消息?.role !== 'assistant' || (消息.swipe_id ?? 0) !== 场景.页 || 报价正文摘要(消息.message) !== 场景.正文) return '原报价所在的回复分支已变化。';
  return '';
}

function 清理失效报价(s: 状态提示记录, 通报: string[], 撤销?: string) {
  const 待 = s.记录?.待确认交易 as 交易报价 | undefined;
  if (!待?.场景) return 待;
  const 失效 = 撤销 === 待.编号 ? '交易对象已撤销报价。' : 报价校验(s, 待);
  if (!失效) return 待;
  delete s.记录.待确认交易;
  通报.push(`【报价失效】${失效}请重新询价。`);
}

function 成交报价(s: 状态提示记录, 待: 交易报价) {
  const 记 = ensure(s, ['记录']), 原回执 = 记.物资回执?.[待.编号];
  if (原回执) return 原回执 as string;
  const 失效 = 报价校验(s, 待);
  if (失效) throw Error(失效);
  应用物资条款(s, 待.条款);
  const 描述 = (表: 物资手续项[]) => 表.map(物 => `${物.名称 || 物.键} ×${物.数量}`).join('、') || '无';
  const 点 = 待.条款.结算积分;
  const 回执 = `${待.条款.来源}｜给出 ${描述(待.条款.给出)} → 获得 ${描述(待.条款.获得)}${点 ? `，${点.账户}贡献点 ${点.变化}` : ''}`;
  ensure(记, ['物资回执'])[待.编号] = 回执;
  s.物资.交易记录 = [...(s.物资.交易记录 ?? []), `第${s.世界.天数}天｜${当前世界场景(s).地点}｜${回执}`];
  if (记.待确认交易?.编号 === 待.编号) delete 记.待确认交易;
  return 回执;
}

function 分离交易变动(s: 状态提示记录, 前: 状态提示记录, 条款: 物资条款, 输入: string, 独立动作: 独立物资变动[]) {
  const 变更 = new Map<string, number>();
  for (const 项 of 条款.给出) 变更.set(项.键, (变更.get(项.键) ?? 0) - 项.数量);
  for (const 项 of 条款.获得) 变更.set(项.键, (变更.get(项.键) ?? 0) + 项.数量);
  const 物资 = ensure(s, ['物资']), 库 = ensure(物资, ['库存']), 前库 = 前.物资?.库存 ?? {};
  const 正文 = (getChatMessages(getLastMessageId())[0]?.message ?? '').replace(变量块, '');
  const 核对: string[] = [];
  for (const [键, 交易量] of 变更) {
    if (['__proto__', 'constructor', 'prototype'].includes(键)) continue;
    const 原 = 前库[键], 新 = 库[键], 已改 = num(新?.数量) - num(原?.数量);
    const 独立 = 独立动作.filter(项 => 项.键 === 键 && 正文.includes(项.证据));
    if (独立.length && 原) {
      const 数量 = num(原.数量) + 独立.reduce((合, 项) => 合 + 项.增减, 0);
      if (数量 >= 0 && 数量 <= 999999999) {
        if (!数量 && !键.startsWith('仓库_')) delete 库[键];
        else 库[键] = { ...(新 ?? 原), 数量 };
        continue;
      }
      核对.push(键);
    } else {
      if (!已改 || Math.sign(已改) !== Math.sign(交易量)) continue;
      if (已改 < 0 && Math.abs(已改) < Math.abs(交易量) && /喝|吃|用药|包扎|烧掉|赠送/.test(输入) &&
        (输入.includes(键) || 原?.名称 && 输入.includes(原.名称))) continue;
      if (已改 !== 交易量) 核对.push(键);
    }
    if (原) 库[键] = clone(原);
    else delete 库[键];
  }
  const 点 = 条款.结算积分;
  if (点) {
    const 账 = ensure(物资, ['贡献点']), 原 = num(前.物资?.贡献点?.[点.账户]), 差 = num(账[点.账户]) - 原;
    if (差 && Math.sign(差) === Math.sign(点.变化)) {
      if (差 !== 点.变化) 核对.push(点.账户 + '贡献点');
      账[点.账户] = 原;
    }
  }
  return 核对;
}

function 保护无条款交易(s: 状态提示记录, 前: 状态提示记录, 输入: string, 通报: string[]) {
  if (!/买|卖|询价|报价|交易|成交|易货/.test(输入)) return;
  const 库 = ensure(s, ['物资', '库存']), 原库 = 前.物资?.库存 ?? {};
  const 相关 = (键: string, 物: 状态提示记录 | undefined) => 输入.includes(键) || Boolean(物?.名称 && 输入.includes(物.名称));
  const 受影响: string[] = [];
  for (const 键 of new Set([...Object.keys(库), ...Object.keys(原库)])) {
    const 原 = 原库[键], 新 = 库[键];
    if (num(新?.数量) === num(原?.数量) || !相关(键, 新 ?? 原)) continue;
    if (num(新?.数量) < num(原?.数量) && /喝|吃|用药|包扎|烧掉|赠送/.test(输入)) continue;
    if (原) 库[键] = clone(原);
    else delete 库[键];
    受影响.push(键);
  }
  if (受影响.length) 通报.push(`【物资待核对】${受影响.join('、')}的交易变化缺少已确认条款。`);
}

function 结算物资操作(s: 状态提示记录, 前: 状态提示记录 | null, 通报: string[], 顺序: string[], 搜刮时点?: 搜刮时点, 剧情地点?: 剧情地点记录) {
  保护装备状态(s, 前 ?? undefined);
  if (!前?.开局?.已完成) {
    if (s.记录) {
      delete s.记录.搜刮反馈;
      delete s.记录.搜刮结果;
      delete s.记录.搜刮点;
      if (前?.记录?.搜刮点) s.记录.搜刮点 = clone(前.记录.搜刮点);
    }
    限制剧情入包(s, 前?.物资?.库存 ?? {}, 通报, 顺序);
    return;
  }
  const 记 = ensure(s, ['记录']), 原 = 前.记录 ?? {};
  const 申请 = 记.物资操作 as 物资条款 | undefined;
  const 转移 = Array.isArray(记.物资转移) ? 记.物资转移.filter(是剧情物资转移) : [];
  const 撤销 = 记.撤销报价, 独立动作 = (记.独立物资变动 ?? []) as 独立物资变动[];
  delete 记.物资操作;
  delete 记.物资转移;
  delete 记.撤销报价;
  delete 记.独立物资变动;
  for (const 键 of ['待确认交易', '物资回执', '已搜刮']) {
    if (原[键] === undefined) delete 记[键];
    else 记[键] = clone(原[键]);
  }
  ensure(s, ['物资']).交易记录 = clone(前.物资?.交易记录 ?? []);
  const 用户 = 本轮玩家输入(), 输入 = 用户?.message ?? '';
  const 已结算 = 玩家操作回执()?.回执;
  if (已结算?.条款 && (已结算.操作 === '交易' || 已结算.委托操作 === '交付')) {
    分离交易变动(s, 前, 已结算.条款, 输入, 独立动作);
  }
  if (已结算?.操作 === '搜刮') {
    保护搜刮库存(s, 前, 已结算.物品 ?? []);
    结算搜刮(s, 前, 通报, undefined);
  } else 结算搜刮(s, 前, 通报, 用户, 申请?.类型 === '搜刮' ? 申请 : undefined, 搜刮时点, 剧情地点);
  if (已结算?.操作 === '修炼') {
    const 库 = ensure(s, ['物资', '库存']);
    for (const { 键 } of 已结算.物品 ?? []) {
      if (Object.hasOwn(前.物资?.库存 ?? {}, 键)) 库[键] = clone(前.物资.库存[键]);
      else delete 库[键];
    }
  }
  const 成交 = 准备剧情交易(s, 前, 通报, 申请, 撤销, 独立动作, 用户, 已结算);
  const 前库 = 前.物资?.库存 ?? {};
  保护剧情转移库存(s, 前库, 转移);
  限制剧情入包(s, 前库, 通报, 顺序);
  结算剧情转移(s, 转移, 通报);
  if (成交) {
    try { 通报.push('【交易已结算】' + 成交报价(s, 成交)); }
    catch (error) { 通报.push(`【交易未结算】${(error as Error).message}`); }
  }
  const 补单 = 记.搜刮结果?.补单 as 搜刮补单 | undefined;
  if (补单?.证据 && !补单.已入账) {
    const 新增 = new Map<string, number>();
    for (const [键, 项] of Object.entries<状态提示记录>(s.物资.库存)) {
      const 名称 = 项.名称 || 键;
      const 增量 = num(项.数量) - num(前库[键]?.数量);
      if (增量 > 0 && 补单.证据.includes(名称)) 新增.set(名称, (新增.get(名称) ?? 0) + 增量);
    }
    补单.已入账 = Object.fromEntries(新增);
  }
}

function 准备剧情交易(s: 状态提示记录, 前: 状态提示记录, 通报: string[], 申请: 物资条款 | undefined,
  撤销: string | undefined, 独立动作: 独立物资变动[], 用户: ReturnType<typeof 本轮玩家输入>, 已结算: 确定操作回执 | undefined) {
  const 记 = ensure(s, ['记录']), 输入 = 用户?.message ?? '';
  let 待 = 清理失效报价(s, 通报, 撤销);
  if (已结算?.操作 === '交易' || 已结算?.操作 === '搜刮') return;
  if (申请?.类型 === '搜刮') return;
  if (/^(取消|拒绝|先不买)(?:交易)?[。！!\s]*$/.test(输入.trim())) {
    delete 记.待确认交易;
    if (待) 通报.push('【交易】已取消。');
    return;
  }
  if (待 && 申请?.来源 === 待.条款.来源 && !_.isEqual(申请, 待.条款)) {
    delete 记.待确认交易;
    待 = undefined;
    通报.push('【报价变更】请按新条款重新确认。');
  }
  const 确认 = 待 && 玩家确认交易(输入, 待.编号);
  const 条款 = 确认 && 待.场景 ? 待.条款 : 申请;
  if (确认 && !待.场景 && !申请) { 通报.push('【交易】旧报价缺少场景记录，请重新询价。'); return; }
  if (!条款) { 保护无条款交易(s, 前, 输入, 通报); return; }
  if (!用户 || !条款.来源 || ['__proto__', 'constructor', 'prototype'].includes(条款.来源)) return;
  const 现有确认 = 确认 && Boolean(待.场景);
  const 编号 = 现有确认 ? 待.编号 : `交易-${用户.message_id}-${世界动态散列(JSON.stringify(条款)).toString(36)}`;
  if (记.物资回执?.[编号]) return;
  const 核对 = 分离交易变动(s, 前, 条款, 输入, 独立动作);
  if (核对.length) {
    通报.push(`【物资待核对】${核对.join('、')}同时包含交易和直接变更，请确认各笔用量。`);
    return;
  }
  const 新场景 = 现有确认 ? 待.场景 : 当前交易场景(s, 条款.来源);
  if (!新场景) { 通报.push('【交易未成立】无法确认交易对象在当前场景。'); return; }
  const 报价: 交易报价 = { 编号, 条款: clone(条款), 场景: 新场景 };
  if (现有确认 || 玩家明确交易(条款, 输入, 前)) return 报价;
  记.待确认交易 = 报价;
  通报.push(`【待确认交易】${编号}，可在背包确认或回复“确认交易”。`);
}
