type 修炼事件 = { 类型: '契机' | '感悟' | '功法'; 来源编号: string; 名称: string; 证据: string;
  等级?: 契机等级; 系别?: string; 品级?: string; 主角: string; 楼层: number; 页: number; 地点: string };

function 是已登记唯一来源(s: 状态提示记录, 来源: string) {
  const 遗迹 = s.世界?.地图?.[来源];
  const 搜刮点 = s.记录?.搜刮点?.[来源];
  const 物品 = 修炼可取物(s, 来源);
  return Boolean(遗迹?.类型 === '遗迹' && ['已知', '已探索'].includes(遗迹.状态) ||
    搜刮点?.已打开 && 同场搜刮点(s, 搜刮点) && /传承|遗迹/.test(搜刮点.名称) ||
    物品 && ['遗物', '功法秘籍'].includes(物品.分类));
}

function 结算修炼事件(s: 状态提示记录, 前: 状态提示记录 | null, 通报: string[]) {
  if (!前?.开局?.已完成) return;
  const 记 = ensure(s, ['记录']), 提案 = 记.修炼事件反馈 as Omit<修炼事件, '楼层' | '页' | '主角' | '地点'> | undefined;
  delete 记.修炼事件反馈;
  if (前.记录?.修炼事件) 记.修炼事件 = clone(前.记录.修炼事件);
  else delete 记.修炼事件;
  if (!提案 || !灾变已经发生(s)) return;
  const 楼层 = getLastMessageId(), 消息 = 读当前消息页(楼层);
  const 正文 = 消息?.role === 'assistant' ? 消息.message.replace(变量块, '') : '';
  const 用户 = 人物输入正文(本轮玩家输入()?.message ?? '');
  const 主角 = 当前主角(s), 显名 = 换名(主角, 改名映射(s));
  if (!主角 || !正文.includes(提案.证据) || /旁观|回顾|回忆|复述|查询|如果|假如|传闻|据说|尚未/.test(提案.证据) ||
    !/获得|参悟|领悟|习得|传承|顿悟|完成.*试炼|掌握/.test(提案.证据) ||
    ![主角, 显名, '主角'].some(名 => 提案.证据.includes(名)) &&
      !/^(?:我|主角)(?:来|亲自|要)?(?:参悟|领悟|修炼|领受|习练|学习|接受传承)/.test(用户)) return;
  if (提案.类型 === '契机' && (!提案.等级 || 提案.等级 === '唯一' && !是已登记唯一来源(s, 提案.来源编号)) ||
    提案.类型 === '感悟' && (!提案.系别 || !提案.证据.includes(提案.系别)) ||
    提案.类型 === '功法' && (!提案.品级 || !提案.证据.includes(提案.名称))) return;
  const 归源 = 提案.来源编号.normalize('NFKC').trim();
  const 编号 = `成果-${世界动态散列([主角, 提案.类型, 归源].join('\n')).toString(36)}`;
  const 表 = ensure(记, ['修炼事件']);
  if (表[编号]) return;
  表[编号] = { ...提案, 来源编号: 归源, 主角, 楼层, 页: 消息.swipe_id ?? 0, 地点: 当前世界场景(s).地点 };
  通报.push(`【修炼成果】${提案.名称}，可在修炼页领取。`);
}

function 读取可领修炼事件(s: 状态提示记录, 上限: number) {
  const 案 = 读修炼案(s);
  return Object.entries<修炼事件>(s.记录?.修炼事件 ?? {}).flatMap(([编号, 事件]) => {
    if (事件.主角 !== 当前主角(s) || 事件.楼层 > 上限 || 案.来源.includes('事件:' + 编号) ||
      案.来源.includes(`剧情:${事件.楼层}:${事件.页}`)) return [];
    const 消息 = 读当前消息页(事件.楼层);
    return 消息?.role === 'assistant' && !消息.is_hidden && (消息.swipe_id ?? 0) === 事件.页 &&
      消息.message?.replace(变量块, '').includes(事件.证据) ? [{ 编号, ...事件 }] : [];
  });
}

function 可用功法(s: 状态提示记录) {
  const 案 = 读修炼案(s), 主 = s.人物?.[当前主角(s)], 名称 = 主?.实力?.功法;
  const 表 = new Map<string, string>();
  for (const [名, 条] of Object.entries(案.已学功法 ?? {})) 表.set(名, 条.品级);
  for (const 键 of Object.keys(s.物资?.库存 ?? {})) {
    const 物 = 修炼可取物(s, 键);
    if (物?.分类 === '功法秘籍' && 物.名称 && 品级序.slice(0, 9).includes(物.功法品级) && !表.has(物.名称)) 表.set(物.名称, 物.功法品级);
  }
  if (名称 && 名称 !== '无' && 案.功法品级 && !表.has(名称)) 表.set(名称, 案.功法品级);
  return [...表].map(([名称, 品级]) => ({ 名称, 品级 }));
}
