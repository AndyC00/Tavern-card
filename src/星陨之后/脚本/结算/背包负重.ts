function 背包负重(s: 状态提示记录, 库?: Record<string, 状态提示记录>) {
  return 计算背包负重(s, 同场同行队友(s), 库);
}

function 维护离队超重警告(s: 状态提示记录, 前: ReturnType<typeof 背包负重>, 楼层: number) {
  const 种子 = JSON.stringify([SillyTavern.getCurrentChatId(), 楼层, 读当前消息页(楼层)?.swipe_id ?? 0]);
  const 负重 = 背包负重(s);
  更新离队超重警告(s, 前, 负重, 楼层, 种子);
  return 负重;
}

function 清除已解除的超重警告(s: 状态提示记录) {
  if (!s.记录?.结算?.背包超重) return;
  const { 当前, 上限 } = 背包负重(s);
  if (当前 <= 上限) delete s.记录.结算.背包超重;
}

function 结算离队超重(s: 状态提示记录, 前: 状态提示记录 | null, 仅查询: boolean) {
  if (!前?.开局?.已完成 || !s.开局?.已完成) return;
  const 楼层 = getLastMessageId(), 楼 = 读当前消息页(楼层);
  if (楼?.role !== 'assistant' || 楼.is_hidden || 楼.extra[战斗记录键] || 楼.extra[修炼楼层键]) return;
  const 算 = ensure(s, ['记录', '结算']);
  // 警告和丢弃清单只沿用同一分支上的脚本状态。
  const 原 = 前.记录?.结算;
  if (原?.背包超重) 算.背包超重 = { ...原.背包超重 };
  else delete 算.背包超重;
  if (原?.背包丢弃?.楼层 === 楼层) 算.背包丢弃 = clone(原.背包丢弃);
  else delete 算.背包丢弃;
  const { 当前, 上限 } = 维护离队超重警告(s, 背包负重(前), 楼层);
  const 待 = 算.背包超重;
  if (!待 || 楼层 <= 待.楼层 || 仅查询 || 读取续写基准()) return;
  const 输入 = 人物输入正文(本轮玩家输入()?.message ?? '').trim();
  if (/^(?:请|帮我)?(?:查看|查询|查一下|看看|看一下|显示)\s*(?:当前)?(?:背包(?:负重|容量|状态)?|负重|库存|饱食度(?:和水分)?|水分)[？?。！!]*$/.test(输入)) return;
  const { 地点 } = 物资所在场景(s);
  if (!地点) return;

  let 超重 = 当前 - 上限;
  const 草稿 = clone(s);
  const 已装备 = new Set(Object.values(草稿.人物?.[当前主角(草稿)]?.装备 ?? {}));
  const 候选 = Object.entries<状态提示记录>(草稿.物资.库存).flatMap(([键, 物]) => {
    if (物品负重克(草稿, 键, 物) <= 0) return [];
    return [{ 键, 物, 穿戴中: (物.位置 ?? '').startsWith('已装备') || 已装备.has(键),
      顺序: 世界动态散列(JSON.stringify([待.种子, 键])) }];
  }).sort((甲, 乙) => Number(甲.穿戴中) - Number(乙.穿戴中) || 甲.顺序 - 乙.顺序 || 甲.键.localeCompare(乙.键, 'zh-Hans'));

  const 物品: { 名称: string; 数量: number; 单位: string }[] = [];
  for (const { 键, 物 } of 候选) {
    if (超重 <= 0) break;
    const 单重 = 物品重量克(物.重量);
    物.数量 = Number(物.数量 ?? 1);
    const 数量 = Math.min(物.数量, Math.ceil(超重 / 单重));
    登记地面物品(草稿, 地点, 键, 物, 数量);
    扣除转移物资(草稿, 键, 数量);
    物品.push({ 名称: 物.名称 || 键, 数量, 单位: 物.单位 || '份' });
    超重 = 背包负重(草稿).当前 - 背包负重(草稿).上限;
  }
  草稿.记录.结算.背包丢弃 = { 楼层, 地点, 物品 };
  delete 草稿.记录.结算.背包超重;
  Object.assign(s, 草稿);
}

function 读取库存顺序(命令: Mvu.CommandInfo[]) {
  const 顺序 = new Set<string>();
  for (const { type, args } of 命令) {
    if (!Array.isArray(args)) continue;
    const [组, 栏, 键] = 拆路径(args[type === 'move' ? 1 : 0]);
    if (组 !== '物资' || 栏 !== '库存') continue;
    if (键) 顺序.add(键);
    else if (type === 'insert' && args.length === 3) 顺序.add(String(args[1]).replace(/^['"]|['"]$/g, ''));
    else if (type === 'set' || type === 'insert') {
      try {
        const 表 = JSON.parse(args.at(-1)!);
        if (plain(表)) Object.keys(表).forEach(键 => 顺序.add(键));
      } catch { /* 变量框架会处理无效补丁 */ }
    }
  }
  return [...顺序];
}

function 校验背包负重(s: 状态提示记录, 库: Record<string, 状态提示记录>) {
  const { 当前, 上限 } = 背包负重(s, 库);
  if (当前 > 上限) throw Error(`背包负重不足（入包后 ${千克文本(当前)}，上限 ${千克文本(上限)}）。`);
}

function 旧式仓库转移来源(s: 状态提示记录, 前库: Record<string, 状态提示记录>, 库: Record<string, 状态提示记录>, 取出 = true) {
  // 旧提示词会提交两条库存补丁。只把数量和物品属性能唯一配对的变化识别为转移。
  const 是仓库 = (键: string, 物: 状态提示记录) => 是聚落库存(s, 键, 物);
  const 主角 = 当前主角(s);
  const 是携带 = (键: string, 物: 状态提示记录) => 可用库存(物) &&
    !是仓库(键, 物) && 物.归属 === 主角 && 随身位置(物.位置);
  const 源位置 = 取出 ? 是仓库 : 是携带, 目标位置 = 取出 ? 是携带 : 是仓库;
  const 移出 = Object.entries(前库).flatMap(([键, 物]) => {
    if (!源位置(键, 物) || 库[键] && !源位置(键, 库[键])) return [];
    const 变动 = num(物.数量) - num(库[键]?.数量);
    return 变动 > 0 ? [{ 键, 物, 数量: 变动 }] : [];
  });
  if (!移出.length) return new Map<string, (typeof 移出)[number]>();
  const 移入 = Object.entries(库).flatMap(([键, 物]) => {
    if (!目标位置(键, 物)) return [];
    const 原量 = 目标位置(键, 前库[键]) ? num(前库[键].数量) : 0;
    const 数量 = num(物.数量) - 原量;
    if (数量 <= 0) return [];
    const 来源 = 移出.filter(项 => 项.数量 === 数量 && 项.物.名称 === 物.名称 && 项.物.分类 === 物.分类 &&
      (项.物.单位 || '个') === (物.单位 || '个') && num(项.物.阶位) === num(物.阶位) &&
      (项.物.品质 || '无') === (物.品质 || '无'));
    return [{ 键, 来源 }];
  });
  const 配对 = new Map<string, (typeof 移出)[number]>();
  for (const { 键, 来源 } of 移入) {
    if (来源.length === 1 && !移入.some(别项 => 别项.键 !== 键 && 别项.来源.includes(来源[0]))) 配对.set(键, 来源[0]);
  }
  return 配对;
}

function 限制剧情入包(s: 状态提示记录, 前库: Record<string, 状态提示记录>, 通报: string[], 顺序: string[]) {
  统一随身归属(s);
  const 库 = s.物资?.库存;
  if (!plain(库)) return;
  const 旧出库 = 旧式仓库转移来源(s, 前库, 库);
  const 仓库可用 = 物资所在场景(s).在基地;
  if (!仓库可用) {
    const 主角 = 当前主角(s);
    const 是携带 = (物: 状态提示记录) => 物.归属 === 主角 && 随身位置(物.位置);
    for (const [键, 来源] of [...旧出库, ...旧式仓库转移来源(s, 前库, 库, false)]) {
      通报.push(`【物资未转移】「${来源.物.名称 || 键}」须回到基地后操作仓库。`);
      if (Object.hasOwn(前库, 键)) 库[键] = clone(前库[键]);
      else delete 库[键];
      库[来源.键] = clone(来源.物);
    }
    for (const [键, 原] of Object.entries(前库)) {
      const 新 = 库[键];
      if (!可用库存(原) || !可用库存(新) || 原.归属 === 新.归属 && 原.位置 === 新.位置) continue;
      if (是聚落库存(s, 键, 原) && 是携带(新) || 是聚落库存(s, 键, 新) && 是携带(原)) {
        库[键] = clone(原);
        通报.push(`【物资未转移】「${原.名称 || 键}」须回到基地后操作仓库。`);
      }
    }
    旧出库.clear();
  }
  const 入包: { 键: string; 原?: 状态提示记录; 新: 状态提示记录; 增重: number }[] = [];
  let 已重 = 0;
  for (const 键 of new Set([...顺序, ...Object.keys(库)])) {
    if (!Object.hasOwn(库, 键)) continue;
    const 原 = Object.hasOwn(前库, 键) ? 前库[键] : undefined;
    const 新 = 库[键];
    if (可用库存(新)) {
      if (新.位置?.includes('空间储物') && !原?.位置?.includes('空间储物')) 新.位置 = '随身';
      const 来源 = 旧出库.get(键);
      const 同一物品 = 原 && 新.名称 === 原.名称 && 新.分类 === 原.分类 ? 原 : undefined;
      新.重量 = 物品重量克((同一物品 ?? 来源?.物 ?? 新).重量) / 1000;
    }
    const 原重 = 物品负重克(s, 键, 原);
    const 新重 = 物品负重克(s, 键, 新);
    已重 += Math.min(原重, 新重);
    if (新重 > 原重) 入包.push({ 键, 原, 新, 增重: 新重 - 原重 });
  }
  const { 上限 } = 背包负重(s, {});
  for (const { 键, 原, 新, 增重 } of 入包) {
    const 来源 = 旧出库.get(键);
    const 异重 = 来源 && 物品重量克(来源.物.重量) !== 物品重量克(新.重量);
    if (!异重 && 已重 + 增重 <= 上限) {
      已重 += 增重;
      continue;
    }
    if (原) 库[键] = clone(原);
    else delete 库[键];
    if (来源) {
      if (plain(库[来源.键])) 库[来源.键].数量 = 来源.物.数量;
      else 库[来源.键] = clone(来源.物);
    }
    通报.push(异重 ? `【物资未转移】「${新.名称 || 键}」单件重量不同，请分开登记。` :
      `【背包负重不足】「${新.名称 || 键}」未入包（需要 ${千克文本(增重)}，剩余 ${千克文本(Math.max(0, 上限 - 已重))}）。`);
  }
}
