type 世界推荐 = { 类别: string; 编号: string; 玩家楼层: number };
type 世界动态输入 = {
  聊天: string; 类型: string; 玩家楼层: number; 输入: string; 开局: boolean; 通报: string;
};
const 世界动态上限 = 1600;
const 灾前地标 = [
  { 词: /婚礼|江景酒店|婚车/, 文: '婚礼酒店在上海外滩江边。' },
  { 词: /陆家|陆知行家|别墅|世纪公园/, 文: '陆家住在浦东世纪公园旁的独栋别墅。' },
  { 词: /赵德华|沈曼丽|豫园/, 文: '赵德华与沈曼丽住在豫园附近。' },
  { 词: /沈峥|叶甜|张江/, 文: '沈峥与叶甜住在张江的一个新小区。' },
  { 词: /苏婉|娘家/, 文: '苏婉婚前住在娘家，结婚当天从娘家出嫁。' },
];
type 路段 = import('../../共用/地点地图').路段;
type 地理资料 = { 地区: string; 行: string[]; 路线?: 路段[]; 未知路段?: string };

function 灾变已经发生(s: 状态提示记录) {
  if (typeof s.开局?.灵气冲击已发生 === 'boolean') return s.开局.灵气冲击已发生;
  if (s.世界?.天数 !== 1) return s.世界?.天数 > 1;
  const 威胁 = s.世界?.威胁对比;
  return 威胁?.周边最强异兽 > 0 || 威胁?.周边最强丧尸 > 0;
}

function 当前世界场景(s: 状态提示记录) {
  return 读取世界场景(s);
}

function 世界动态散列(文本: string) {
  let 值 = 2166136261;
  for (const 字 of 文本) 值 = Math.imul(值 ^ 字.codePointAt(0)!, 16777619);
  return 值 >>> 0;
}

function 世界动态点名(s: 状态提示记录, 输入: string, 名: string) {
  if (输入.includes(名)) return true;
  const 改名 = 改名映射(s).find(([原]) => 原 === 名)?.[1];
  return Boolean(改名 && 输入.includes(改名));
}

function 随机事件推荐(s: 状态提示记录, c: 世界动态输入, 灾后: boolean, 场景: ReturnType<typeof 当前世界场景>) {
  if (c.玩家楼层 < 0 || !['normal', 'swipe', 'regenerate'].includes(c.类型) || c.开局
    || /【攻城(?:来袭)?】/.test(c.通报) || s.战斗?.结果 === '交战中'
    || /攻击|迎战|交手|逃命|紧急|抢救|立刻|马上|亲密|别打岔|先别推进/.test(c.输入)) return null;
  const 上次 = s.记录?.最近事件推荐 as 世界推荐 | undefined;
  if (上次?.玩家楼层 === c.玩家楼层) return null;
  const 种子 = `${c.聊天}\n${c.玩家楼层}\n${c.输入.trim()}`;
  if (世界动态散列(种子 + ':触发') % 100 >= 25) return null;
  const 候选: { 类别: string; 编号: string; 文: string }[] = [];
  const 收集 = (类别: string, 表: [number, string][]) => {
    if (上次?.类别 === 类别 && c.玩家楼层 - 上次.玩家楼层 <= 2) return;
    表.forEach(([起, 文], i) => {
      if (起 > s.世界.天数) return;
      if (/种公|尸婴/.test(文) && 时下种公?.状态 !== '活跃') return;
      if (/丧尸潮|兽潮/.test(文) && !/【攻城(?:来袭)?】/.test(c.通报)) return;
      候选.push({ 类别, 编号: `${类别}-${i + 1}`, 文 });
    });
  };
  const 首领 = 势力_表.find(项 => 项.名 === '种公');
  const 时下种公 = 灾后 && 首领 ? 计算势力钟(首领, s.势力?.种公, s.世界.天数, s.世界.天数) : null;
  if (!灾后) 收集('灾变前日常', 事件_灾变前.map(文 => [0, 文]));
  else {
    const 人物 = Object.entries(s.人物 ?? {}) as [string, 状态提示记录][];
    if (人物.some(([, 人]) => 人?.状态 === '失散')) 收集('寻人', 事件_寻人);
    if (场景.在聚落) 收集('聚落', 事件_聚落);
    else if (有效世界地点(场景.地点)) 收集('野外', 事件_野外);
    if (场景.在聚落 || 有效世界地点(场景.地点)) 收集('外来', 事件_外来);
    if (人物.some(([名, 人]) => 名 !== s.全局.当前路线 && 人?.性别 === '女' &&
      ['同行', '在聚落'].includes(人.状态) && (人.位置 === 场景.地点 || 场景.在聚落 && 人.状态 === '在聚落'))) {
      收集('人物', 事件_她们);
    }
    收集('天象', 事件_天象);
  }
  if (!候选.length) return null;
  const { 类别, 编号, 文 } = 候选[世界动态散列(种子 + ':候选') % 候选.length];
  return { 记录: { 类别, 编号, 玩家楼层: c.玩家楼层 }, 行: `可选征兆（${类别}）：${文} 只把它当作线索，出现与否随场景，后果留给之后的剧情。` };
}

function 世界时段(时间: unknown, 现值: string) {
  const 匹配 = typeof 时间 === 'string' && 时间.match(/^(\d{1,2}):([0-5]\d)$/);
  if (!匹配 || +匹配[1] > 23) return 现值;
  const 小时 = +匹配[1];
  return 小时 < 4 || 小时 >= 23 ? '深夜' : 小时 < 5 ? '黎明前' : 小时 < 8 ? '清晨'
    : 小时 < 11 ? '上午' : 小时 < 13 ? '正午' : 小时 < 17 ? '下午' : 小时 < 19 ? '黄昏' : '夜晚';
}

function 当前人物日程(s: 状态提示记录, 输入: string, 场景: ReturnType<typeof 当前世界场景>) {
  if (!场景.在聚落 || s.战斗?.结果 === '交战中') return [];
  const 时段 = 世界时段(s.世界.时间, s.世界.时段);
  const 表: Record<string, Record<string, string>> = 日程_表;
  return Object.entries(表).flatMap(([名, 日程]) => {
    const 人 = s.人物?.[名];
    if (名 === s.全局.当前路线 || !人 || !['同行', '在聚落'].includes(人.状态) ||
      人.身体 && 人.身体 !== '健全' || 人.能力池?.生命 === 0 || Object.keys(人.异常状态 ?? {}).length ||
      Object.values(人.伤势 ?? {}).some(伤 => plain(伤) && ['重伤', '致残', '致命'].includes(伤.等级))) return [];
    if (有效世界地点(人.位置) && 人.位置 !== 场景.地点 && !人.位置.includes(场景.聚落)) return [];
    const 活动 = 人.当前行动?.trim() || 日程[时段];
    return 活动 ? [{ 名, 活动, 点名: 世界动态点名(s, 输入, 名) }] : [];
  }).sort((甲, 乙) => Number(乙.点名) - Number(甲.点名)).slice(0, 3).map(项 => `${项.名}：${项.活动}`);
}

function 年表摘要(天: number, 灾后: boolean, 前天: number | undefined, 输入: string) {
  if (!灾后) return [天 === 0 ? '灾变前一天，现代上海。' : '婚礼当天，灵气冲击尚未发生。'];
  const 时代 = 年表_时代.find(项 => 项.起 <= 天 && 天 <= 项.止);
  const 最近 = 年表_大事.filter(([日, 文]) => Number(日) <= 天 &&
    (Number(日) > (前天 ?? 天 - 1) || 里程碑相关(String(文), 输入))).at(-1);
  const 将至 = /年表|未来|征兆|接下来|预兆/.test(输入)
    ? 年表_大事.find(([日, 文]) => Number(日) > 天 && Number(日) <= 天 + 60 &&
      (/年表|未来|征兆|预兆/.test(输入) || 里程碑相关(String(文), 输入)))
    : undefined;
  return [
    时代 ? `时代：${时代.名}。${时代.状态[0]}` : '',
    最近 ? `世界里程碑（约第 ${最近[0]} 天）：${最近[1]}`
      : 将至 ? `可铺垫约 ${Number(将至[0]) - 天} 天后的变化，角色尚未知晓：${将至[1]}` : '',
  ].filter(Boolean);
}

function 里程碑相关(文: string, 输入: string) {
  return ['灵气手环', '灵能塔', '官方贡献点', '新陆路', '富士山', '巴黎', '日本', '远古遗迹', '晶核'].some(
    词 => 文.includes(词) && 输入.includes(词),
  );
}

function 季节摘要(天: number, 灾后: boolean, 场景: ReturnType<typeof 当前世界场景>) {
  const { 年, 月, 日, 季节, 年内, 旬 } = 末日日期(天);
  const 节日 = 季节_节日.flatMap(([m, d, 名]) => {
    const 差 = (末日月长.slice(0, Number(m) - 1).reduce((总, 长) => 总 + 长, 0) + Number(d) - 1 - 年内 + 365) % 365;
    return 差 <= 7 && (!String(名).startsWith('灾变纪念日') || 天 + 差 >= 366) ? [{ 差, 名 }] : [];
  }).sort((甲, 乙) => 甲.差 - 乙.差);
  const 影响: Record<string, string[]> = 季节_影响;
  const 影响项 = 灾后 ? 影响[季节][场景.在聚落 && 季节 === '春' ? 3 : !场景.在聚落 && 季节 === '秋' ? 1 : 0] : '';
  return `${年 > 0 ? `灾变第 ${年} 年，` : ''}${月}月${日}日，${旬}，${季节}季。${影响项}${节日.length ? '临近节日：' + 节日.map(x => `${x.名}（${x.差 ? x.差 + ' 天后' : '当天'}）`).join('、') + '。' : ''}`;
}

function 地名匹配(文本: string, 地图: 状态提示记录, 登记: Record<string, string[]> = {}) {
  const 名单 = new Set([...Object.keys(地区别名), ...Object.keys(地图)]);
  const 命中 = [...名单].flatMap(名 => [名, ...(地区别名[名] ?? []), ...(登记[名] ?? [])].flatMap(别名 => {
    if (!有效世界地点(别名)) return [];
    const 位 = 文本.indexOf(别名);
    return 位 >= 0 ? [{ 名, 别名, 位 }] : [];
  })).sort((甲, 乙) => 甲.位 - 乙.位 || 乙.别名.length - 甲.别名.length);
  return 命中.filter((项, i) => !命中.some((已选, j) => j < i &&
    已选.位 <= 项.位 && 已选.位 + 已选.别名.length >= 项.位 + 项.别名.length && 已选.别名 !== 项.别名));
}

function 查找路段(路网: 路段[], 起: string, 到: string, 求安全 = false) {
  const 已访问 = new Set<string>();
  const 待查: { 地点: string; 路线: 路段[]; 代价: number }[] = [{ 地点: 起, 路线: [], 代价: 0 }];
  const 路段代价 = (段: 路段) => 求安全
    ? (段.风险 === '高' ? 10000 : 段.风险 === '中' ? 100 : 段.风险 === '低' ? 1 : 1000) + (段.长 ?? 段.短 ?? 100) / 100
    : 段.长 ?? (段.短 === undefined ? 10000 : 1000 + 段.短);
  while (待查.length) {
    待查.sort((甲, 乙) => 乙.代价 - 甲.代价 || 乙.路线.length - 甲.路线.length);
    const 当前 = 待查.pop()!;
    if (已访问.has(当前.地点)) continue;
    已访问.add(当前.地点);
    if (当前.地点 === 到) return 当前.路线;
    for (const 段 of 路网) {
      if (段.起 !== 当前.地点 || 已访问.has(段.到)) continue;
      待查.push({ 地点: 段.到, 路线: [...当前.路线, 段], 代价: 当前.代价 + 路段代价(段) });
    }
  }
  return null;
}

function 地理摘要(s: 状态提示记录, 输入: string, 此地: string, 灾后: boolean): 地理资料 {
  if (!灾后) {
    const 地标 = 灾前地标.find(项 => 项.词.test(此地 + ' ' + 输入));
    return { 地区: '', 行: [地标?.文 ?? '现代上海，沿用灾变前的地名与交通。'] };
  }
  const 地图 = s.世界.地图 ?? {};
  const 登记 = s.世界.地点别名 ?? {};
  const 此地候选 = [...new Set(地名匹配(此地, 地图, 登记).map(项 => 项.名))];
  const 地区 = 此地候选.length === 1 ? 此地候选[0] : '';
  const 资料 = 地区 && 地图[地区];
  const 默认风险 = 地区 ? 地图表.find(([名]) => 名 === 地区)?.[2]?.风险 : undefined;
  const 风险 = 资料 && 资料.风险 !== '未知' ? (资料.风险 || 默认风险) : undefined;
  const 行 = 地区 ? [`当前地区：${地区}${风险 ? '，风险：' + 风险 : ''}。`] : [];
  const 名字 = 地名匹配(输入, 地图, 登记);
  const 问行程 = /怎么走|怎么去|路线|路程|多远|多久|几天|前往|出发|回程|返程|经过|途经/.test(输入)
    || 名字.some(({ 位 }) => /(?:去|往|到|回|经)\s*$/.test(输入.slice(0, 位)));
  if (!问行程) return { 地区, 行 };
  const 有歧义 = 名字.some((项, i) => 名字.some((另项, j) => i < j && 另项.名 !== 项.名 && 另项.位 === 项.位));
  if (有歧义) return { 地区, 行: [...行, '路线未知：地名有歧义，需要确认。'] };
  const 提及 = 名字.filter((项, i) => 项.名 !== 名字[i - 1]?.名);
  if (提及.length === 1) {
    const [{ 位, 别名 }] = 提及;
    const 前文 = 输入.slice(0, 位);
    const 后文 = 输入.slice(位 + 别名.length);
    if (/(?:从|由|经|离开)\s*$/.test(前文) || /(?:从|自|由)[^。？！]*(?:到|前往|返回|去|往)\s*$/.test(前文) ||
      /^\s*(?:到|前往|返回|去|往|回|途经|经过)\s*[^？?\s]/.test(后文)) {
      return { 地区, 行: [...行, '路线未知：起点、目的地或途经地点尚未确认。'] };
    }
  }
  const 连接 = 提及.slice(1).map((项, i) => 输入.slice(提及[i].位 + 提及[i].别名.length, 项.位));
  if (连接.some(词 => !/到|去|往|经|返|回|→/.test(词)) ||
    连接.some((词, i) => /经/.test(词) && 连接.slice(0, i).some(上段 => /到|去|往|返|回/.test(上段)))) {
    return { 地区, 行: [...行, '路线未知：需要确认目的地或途经顺序。'] };
  }
  const 询问 = 提及.map(项 => 项.名);
  const 有起点 = 询问[0] === 地区 || (连接.length > 0 && !/(?:途经|经由|经过|先去|先到)\s*$/.test(输入.slice(0, 提及[0].位)));
  const 节点 = 有起点 ? 询问 : [地区, ...询问];
  if (节点.length < 2 || 节点.some(名 => !名)) return { 地区, 行: [...行, '路线未知：需要确认起点和目的地。'] };
  const 方式 = /行船|坐船|乘船|划船|水路/.test(输入) ? '行船' : '地面';
  const 路网 = 地图路段清单(s).filter(段 => 段.方式 === 方式 && 段.状态 === '已确认');
  const 路线: 路段[] = [];
  for (let i = 1; i < 节点.length; i++) {
    const 路 = 查找路段(路网, 节点[i - 1], 节点[i], /安全|避开|绕过|危险最少/.test(输入));
    if (!路) {
      const 未知路段 = `${节点[i - 1]} → ${节点[i]}：${方式}路线或耗时未登记。`;
      return { 地区, 行: [...行, 未知路段], 路线, 未知路段 };
    }
    路线.push(...路);
  }
  const 分段 = 路线.map(段 => `${段.起}→${段.到} ${段.文}${段.风险 && 段.风险 !== '未知' ? '（风险' + 段.风险 + '）' : ''}`).join('；');
  let 总耗时 = '';
  if (路线.length > 1) {
    const 有下限 = 路线.every(段 => 段.短 !== undefined);
    const 有上限 = 路线.every(段 => 段.长 !== undefined);
    const 短 = 路线.reduce((总, 段) => 总 + (段.短 ?? 0), 0);
    const 长 = 路线.reduce((总, 段) => 总 + (段.长 ?? 0), 0);
    总耗时 = 有下限 && 有上限 ? `。合计${路线.some(段 => 段.约数) ? '约' : ''} ${短 === 长 ? 短 : `${短}–${长}`} 天`
      : 有下限 ? `。合计约 ${短} 天起，上限未确认` : '。总耗时未确认';
  }
  return { 地区, 行: [...行, `已知${方式}路线：${分段}${总耗时}。`], 路线 };
}

let 待保存世界推荐: { 聊天: string; 回复楼层: number; 推荐: 世界推荐 } | undefined;

function 结算世界推荐(s: 状态提示记录, 前: 状态提示记录 | null) {
  const 记 = s.记录 ??= {};
  const 待保存 = 待保存世界推荐;
  if (待保存 && 待保存.聊天 === SillyTavern.getCurrentChatId() && 待保存.回复楼层 === getLastMessageId()
    && getChatMessages(待保存.回复楼层)[0]?.role === 'assistant') {
    记.最近事件推荐 = { ...待保存.推荐 };
  } else if (前?.记录?.最近事件推荐) 记.最近事件推荐 = { ...前.记录.最近事件推荐 };
  else delete 记.最近事件推荐;
}

function 生成世界动态(s: 状态提示记录, 前: 状态提示记录 | undefined, c: 世界动态输入) {
  const 天 = s.世界.天数;
  const 灾后 = 灾变已经发生(s);
  const 场景 = 当前世界场景(s);
  const 地理 = 地理摘要(s, c.输入, 场景.地点, 灾后);
  const 事件 = 随机事件推荐(s, c, 灾后, 场景);
  const 势力 = 灾后 ? 势力动态(s, 前, c.输入, 地理.地区) : [];
  const 日程 = 灾后 ? 当前人物日程(s, c.输入, 场景) : [];
  const 年表 = 年表摘要(天, 灾后, 前?.世界?.天数, c.输入);
  const 抬头 = '<星陨之后·世界动态>';
  const 落款 = '\n</星陨之后·世界动态>';
  let 提示 = 抬头;
  let 推荐已注入 = false;
  for (const 内容 of [...地理.行, ...势力, ...年表, 季节摘要(天, 灾后, 场景), ...日程, 事件?.行]) {
    if (!内容) continue;
    const 行 = '\n' + 内容.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
    if (提示.length + 行.length + 落款.length > 世界动态上限) continue;
    提示 += 行;
    if (内容 === 事件?.行) 推荐已注入 = true;
  }
  return { 提示: 提示 + 落款, 推荐: 推荐已注入 ? 事件?.记录 : undefined };
}
