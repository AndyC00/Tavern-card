const 物资转移服务名 = '星陨之后_物资转移';
type 物资转移方向 = '入库' | '取出' | '放下';
type 剧情物资转移 = { 方向: Exclude<物资转移方向, '放下'>; 库存键: string; 数量: number };
type 物资操作票据 = 装备票据 & { 状态来源: { 楼层: number; 页: number; 正文: string } };

function 是剧情物资转移(项: unknown): 项 is 剧情物资转移 {
  if (!plain(项)) return false;
  const { 方向, 库存键, 数量 } = 项 as 剧情物资转移;
  return (方向 === '取出' || 方向 === '入库') &&
    typeof 库存键 === 'string' && 库存键.trim().length > 0 && 库存键.length <= 100 &&
    !['__proto__', 'constructor', 'prototype'].includes(库存键) &&
    Number.isSafeInteger(数量) && 数量 > 0 && 数量 <= 999999999;
}

function 读物资操作档案(楼层: number) {
  if (楼层 < 0 || 楼层 !== getLastMessageId()) return;
  const 消息 = 读当前消息页(楼层);
  if (消息?.role !== 'assistant' || 消息.is_hidden) return;
  const 选项 = { type: 'message', message_id: 楼层 } as const;
  let mv = 读快照变量(选项);
  let 来源楼 = 楼层;
  if (!mv.stat_data) {
    const 原 = getVariables(选项) ?? {};
    // 缺少状态的新备选从前序楼继承。已有但是失效的快照引用仍交给原结算逻辑处理。
    if (原.stat_data || 原.xingyun_snapshot_ref || 原.xingyun_confirmed_operation) return;
    const 上楼 = 读物资状态楼层(楼层 - 1);
    if (!上楼) return;
    来源楼 = 上楼.选项.message_id;
    mv = { ..._.pick(读快照变量(上楼.选项), ['initialized_lorebooks', 'schema']), ...原, stat_data: 上楼.状态 };
  }
  const 来源 = 来源楼 === 楼层 ? 消息 : 读当前消息页(来源楼);
  const 票据 = 装备楼层(楼层, mv.stat_data);
  if (!票据 || !来源) return;
  return {
    mv, s: mv.stat_data,
    票据: { ...票据, 状态来源: { 楼层: 来源楼, 页: 来源.swipe_id ?? 0, 正文: 来源.message } } satisfies 物资操作票据,
  };
}

function 校验物资操作档案(票据: 物资操作票据) {
  const 档案 = 读物资操作档案(票据.楼层);
  if (!档案) throw Error('聊天或回复分支已变化，请重新操作。');
  const { 状态来源: 原来源, ...原位置 } = 票据;
  const { 状态来源: 当前来源, ...当前位置 } = 档案.票据;
  // 第一次操作会为当前备选建立快照。同一备选上的旧按钮继续使用最新状态。
  if (!_.isEqual(当前位置, 原位置) || (当前来源.楼层 !== 票据.楼层 && !_.isEqual(当前来源, 原来源))) {
    throw Error('聊天或回复分支已变化，请重新操作。');
  }
  return 档案;
}

function 可转移范围(s: 状态提示记录) {
  const 主角 = 当前主角(s), 人 = s.人物?.[主角];
  const 禁用 = !s.开局?.已完成 || !人 ? '完成开局后可以转移物品。'
    : ['失散', '失踪', '被俘', '阵亡', '未出现'].includes(人.状态) || ['尸变', '植物人'].includes(人.身体) ? '主角目前无法操作仓库。' : '';
  const 人员 = new Set([主角]);
  return { 主角, 人员, 禁用 };
}

function 转移件数(物: 状态提示记录) {
  const 原 = 物.数量;
  return typeof 原 === 'string' && /^\d+$/.test(原.trim()) ? Number(原) : 原;
}

function 转移物品属性(键: string, 物: 状态提示记录) {
  return { ..._.omit(物, ['数量', '归属', '位置']), 名称: 物.名称 || 键, 重量: 物品重量克(物.重量) / 1000 };
}

function 转移物品签名(键: string, 物: 状态提示记录) {
  return { 归属: 物.归属, 位置: 物.位置, 属性: 转移物品属性(键, 物) };
}

function 日结仓库键(键: string) {
  return 键.startsWith('仓库_') && Object.hasOwn(仓库项, 键.slice('仓库_'.length));
}

function 转移物品限制(s: 状态提示记录, 键: string, 物: 状态提示记录, 方向: 物资转移方向, 人员: Set<string>,
  场景: ReturnType<typeof 物资所在场景>) {
  if (方向 !== '放下' && !场景.在基地) return '回到基地后可操作仓库。';
  if (方向 === '放下' && (场景.在基地 || !场景.地点)) return '当前无法在这里放下物品，请重新查看地点。';
  if (排队鉴定所(s, 键)) return '该遗物正在鉴定队列中，请先取消排队。';
  if (!可用库存(物) || !(资源归类(物) === '建材' ? Number.isFinite(转移件数(物)) : Number.isSafeInteger(转移件数(物))) || 转移件数(物) < 1) return '这项物资已没有可转移的数量。';
  if ((方向 === '取出') !== 是聚落库存(s, 键, 物)) return '物品已移动，请重新查看。';
  if (方向 === '放下' && (物.归属 !== 当前主角(s) || !随身位置(物.位置))) return '只能放下主角自己的随身物品。';
  if (方向 === '入库' && (!人员.has(物.归属 ?? '') || !随身位置(物.位置))) return '只能存入主角背包中的物品，队友装备请先卸下。';
  if (方向 !== '取出' && s.战斗?.结果 === '交战中' &&
    (物.位置 === '已装备' || Object.values(s.人物?.[物.归属]?.装备 ?? {}).includes(键))) return '战斗结束后才能移动已穿戴的装备。';
  return '';
}

function 查看物资转移(s: 状态提示记录, 楼层: number) {
  const 档案 = 读物资操作档案(楼层);
  const 票据 = 档案?.票据;
  s = 档案?.s ?? s;
  const 范围 = 可转移范围(s), 场景 = 物资所在场景(s);
  const 禁用 = 脚本操作锁定() ? '正在生成或结算。' : 楼层 !== getLastMessageId() ? '请在最新楼层转移物品。'
    : !票据 ? '当前回复还没有可保存的状态。' : 范围.禁用;
  const 项目 = Object.fromEntries(Object.entries<状态提示记录>(s.物资?.库存 ?? {}).map(([键, 物]) => {
    const 方向: 物资转移方向 = 是聚落库存(s, 键, 物) ? '取出' : 场景.在基地 ? '入库' : '放下';
    return [键, { 方向, 签名: 可用库存(物) ? 转移物品签名(键, 物) : undefined, 禁用: 禁用 || 转移物品限制(s, 键, 物, 方向, 范围.人员, 场景) }] as const;
  }));
  return { 票据, 项目, 禁用, 地点: 场景.地点 };
}

function 扣除转移物资(s: 状态提示记录, 键: string, 数量: number, 保留条目 = false) {
  const 库 = s.物资.库存, 源 = 库[键];
  源.数量 = 十分位(转移件数(源) - 数量);
  if (源.数量) return;
  if (!保留条目) delete 库[键];
  for (const 人 of Object.values<状态提示记录>(s.人物 ?? {})) {
    for (const 槽 of 装备槽位) if (人.装备?.[槽] === 键) 人.装备[槽] = '无';
  }
}

function 试算物资转移(s: 状态提示记录, 键: string, 方向: 物资转移方向, 数量: number, 签名?: ReturnType<typeof 转移物品签名>) {
  if (方向 !== '入库' && 方向 !== '取出' && 方向 !== '放下') throw Error('物资转移方向无效。');
  const { 主角, 人员, 禁用 } = 可转移范围(s);
  if (禁用) throw Error(禁用);
  const 原库存 = s.物资?.库存 ?? {};
  const 原物 = Object.hasOwn(原库存, 键) ? 原库存[键] : undefined;
  const 场景 = 物资所在场景(s);
  const 错误 = 转移物品限制(s, 键, 原物, 方向, 人员, 场景);
  if (错误) throw Error(错误);
  if (!Number.isSafeInteger(数量) || 数量 < 1 || 数量 > 转移件数(原物) || 物品装备分类(原物.分类) && 数量 !== 1) {
    throw Error('转移数量超过可用库存，或独立装备需要逐件转移。');
  }
  if (签名 !== undefined && !_.isEqual(签名, 转移物品签名(键, 原物))) throw Error('这项物资已经变更，请重新查看。');

  const 新 = clone(s), 库: Record<string, 状态提示记录> = 新.物资.库存, 源 = 库[键];
  const 名称 = 源.名称 || 键, 单位 = 源.单位 || '份';
  if (方向 === '放下') {
    登记地面物品(新, 场景.地点, 键, 源, 数量);
    扣除转移物资(新, 键, 数量);
    新.物资.资源汇总 = 汇总库存(Object.values(库));
    return { 新, 名称, 单位 };
  }
  const 存入 = 方向 === '入库', 归属 = 存入 ? '聚落' : 主角, 位置 = 存入 ? '仓库' : '随身';
  const 源属性 = 转移物品属性(键, 源);
  const 源数量 = 转移件数(源);
  // 装备保留独立键。可堆叠的物品只有全部属性一致，才会合并。
  let 目标键 = 独立物品分类(源.分类) ? undefined : Object.keys(库).find(候选 => {
    const 物 = 库[候选];
    if (候选 === 键 || !可用库存(物)) return false;
    const 目标数量 = 转移件数(物);
    return (存入 ? 是聚落库存(新, 候选, 物) : 物.归属 === 主角 && 物.位置 === '随身' && !是聚落库存(新, 候选, 物)) &&
      (资源归类(物) === '建材' ? Number.isFinite(目标数量) : Number.isSafeInteger(目标数量)) && 目标数量 >= 0 && 目标数量 + 数量 <= 999999999 &&
      _.isEqual(源属性, 转移物品属性(候选, 物));
  });
  // 固定仓库条目和设施存量保留原键，方便最后一份也能归还原处。
  const 保留仓库条目 = !存入 && (日结仓库键(键) || !物品装备分类(源.分类));
  if (!目标键 && 源数量 === 数量 && !保留仓库条目 && (存入 || !键.startsWith('仓库_'))) 目标键 = 键;
  if (!目标键) {
    const 前缀 = `${位置}_${名称}`;
    目标键 = 前缀;
    for (let 序 = 2; Object.hasOwn(库, 目标键) || 日结仓库键(目标键); 序++) 目标键 = `${前缀}_${序}`;
  }

  扣除转移物资(新, 键, 数量, 保留仓库条目);
  const 目标 = 库[目标键];
  if (目标) 目标.数量 = 十分位(转移件数(目标) + 数量);
  else 库[目标键] = { ...源属性, 数量, 归属, 位置 };
  if (!存入) 校验背包负重(新, 库);
  新.物资.资源汇总 = 汇总库存(Object.values(库));
  return { 新, 名称, 单位 };
}

function 执行物资转移(票据: 物资操作票据, 键: string, 方向: 物资转移方向, 签名?: ReturnType<typeof 转移物品签名>, 地点?: string) {
  if (脚本操作锁定()) throw Error('当前正在生成或结算，请稍候。');
  const { s, mv } = 校验物资操作档案(票据);
  if (方向 === '放下' && 地点 !== undefined && 地点 !== 物资所在场景(s).地点) throw Error('地点已变化，请重新查看。');
  const { 新, 名称, 单位 } = 试算物资转移(s, 键, 方向, 1, 签名);
  清除已解除的超重警告(新);
  const 选项 = { type: 'message', message_id: 票据.楼层 } as const;
  const 写入: Record<string, unknown> = { ...mv, stat_data: 新 };
  delete 写入.xingyun_confirmed_operation;
  写快照变量(写入, 选项);
  // 当前界面先同步读回新数量，其他界面随后再接收刷新事件。
  setTimeout(() => {
    void eventEmit(数值编辑事件, 票据.楼层).catch(error => console.warn('[星陨之后·物资转移] 刷新事件失败', error));
  }, 0);
  return { 名称, 单位 };
}

function 挂物资转移服务() {
  initializeGlobal(物资转移服务名, { 查看: 查看物资转移, 转移一份: 执行物资转移 });
}

function 保护剧情转移库存(s: 状态提示记录, 前库: Record<string, 状态提示记录>, 申请: 剧情物资转移[]) {
  if (!申请.length) return;
  const 库 = ensure(s, ['物资', '库存']);
  for (const { 方向, 库存键 } of 申请) {
    if (!Object.hasOwn(前库, 库存键)) continue;
    const 源 = 前库[库存键];
    for (const [键, 物] of Object.entries<状态提示记录>(库)) {
      if (键 === 库存键 || !可用库存(物)) continue;
      if (物.名称 !== 源.名称 || 物.分类 !== 源.分类 ||
        num(物.数量) <= num(前库[键]?.数量) || (方向 === '入库' ? !是聚落库存(s, 键, 物) : !物品负重克(s, 键, 物))) continue;
      if (Object.hasOwn(前库, 键)) 库[键] = clone(前库[键]);
      else delete 库[键];
    }
    库[库存键] = clone(源);
  }
}

function 结算剧情转移(s: 状态提示记录, 申请: 剧情物资转移[], 通报: string[]) {
  for (const { 方向, 库存键, 数量 } of 申请) {
    try {
      const { 新, 名称, 单位 } = 试算物资转移(s, 库存键, 方向, 数量);
      Object.assign(s.物资, 新.物资);
      for (const [名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
        if (人.装备) 人.装备 = 新.人物[名].装备;
      }
      通报.push(`【物资转移】${方向}「${名称}」×${数量}${单位}。`);
    } catch (error) {
      通报.push(`【物资未转移】「${库存键}」${(error as Error).message}`);
    }
  }
}
