type 可选世界书 = SillyTavern.FlattenedWorldInfoEntry & { world: string };

const 世界书等级 = /修炼|打坐|突破|升阶|进阶|觉醒|阶位|战力|实力|品级|晶核|[零一二三四五六七八九十0-9]+阶|觉醒级|精英级|统领级|领主级|君主级|王级|皇级|圣级|帝级|至尊级|丧尸|异兽|交手|迎战|攻击|围猎|战斗|出手/;
const 世界书感情 = /心上人|心爱之人|爱意|堕落|感情|关系|喜欢|动心|追求|表白|示好|暧昧|亲密|拥抱|牵手|约会|独处|倾诉|安慰|照顾|保护|救命|信任|吃醋|婚约|婚礼|夫妻|恋人|伴侣|丈夫|妻子|分手|离婚|复合|旧情|冷落|拒绝|背叛/;
const 世界书新关系 = /动心|追求|表白|示爱|示好|约会|暧昧|心上人|另一个|陌生人|新.{0,4}(?:对象|伴侣)/;
const 世界书互动 = /说|问|聊|谈|找|陪|邀|见|答|跟|交谈|接触|照料|关心|送.+(?:她|他)|对(?:她|他)/;
const 世界书忠心 = /忠心|忠诚|忠于|效忠|招募|收编|收留|说服|交给|交代|委派|吩咐|分配|赏罚|并肩|救命|提拔|重用|投靠|转投|背叛|拉拢|离心|立场|服从|认可|误会|信任|失望/;
const 世界书失散 = /失散|失踪|被俘|寻人|找人|打听|下落|暗线|重逢|找回|团聚|遗物|名册|人质|(?:找|寻).{0,12}(?:家人|同伴)/;
const 世界书过时 = /快进|跳过|[一二三四五六七八九十数两几\d]+[天周月年](?:以)?后|过了[一二三四五六七八九十数两几\d]+[天周月年]|时间流逝|岁月流逝/;
const 世界书核心女性 = new Set(['沈曼青', '沈清禾', '沈清溪', '苏婉', '沈曼丽', '叶甜']);
const 世界书规则标签: Record<number, string> = {
  3: '阶位', 59: '爱意与堕落总控', 60: '对他人的爱意', 63: '路线规则',
  65: '开局与失散', 101: '忠心', 118: '开局与失散', 119: '变量更新细则',
};

function 拆世界书段落(正文: string) {
  const 尾 = 正文.lastIndexOf('\n</');
  const 标题 = [...正文.slice(0, 尾).matchAll(/^【[^\n]+】[ \t]*$/gm)];
  if (尾 < 0 || !标题.length) return null;
  return {
    首: 正文.slice(0, 标题[0].index).trimEnd(),
    尾: 正文.slice(尾 + 1),
    段: 标题.map((项, i) => 正文.slice(项.index, 标题[i + 1]?.index ?? 尾).trimEnd()),
  };
}

function 拼世界书段落(分段: NonNullable<ReturnType<typeof 拆世界书段落>>, 段: string[]) {
  return [分段.首, ...段, 分段.尾].join('\n\n');
}

function 世界书关系短版(正文: string) {
  const 分段 = 拆世界书段落(正文);
  if (!分段 || 分段.段.length !== 8) return 正文;
  const [定义, , , 关系, , 变化] = 分段.段;
  return 拼世界书段落(分段, [
    定义,
    关系.split('\n').filter(行 => /^(?:【|[1237]\. )/.test(行)).join('\n'),
    变化.split('\n').filter(行 => /^(?:【|1\. |[ \t]+(?:堕落按|[-] 一场连续的))/.test(行)).join('\n'),
  ]);
}

function 世界书当前路线(正文: string, 主角: string) {
  const 分段 = 拆世界书段落(正文);
  if (!分段 || 分段.段.length !== 4) return 正文;
  const [共同, 主角作为, 陆知行, 季伯常] = 分段.段;
  return 拼世界书段落(分段, [共同, 主角作为, 主角 === '陆知行' ? 陆知行 : 季伯常]);
}

function 世界书数值段(数值: unknown) {
  return typeof 数值 === 'number' && Number.isFinite(数值) ? Math.min(5, Math.max(0, Math.floor(数值 / 20))) : undefined;
}

function 世界书他人爱意(正文: string, 相关女性: [string, 状态提示记录][], 对象: Set<string>, 新关系: boolean) {
  const 分段 = 拆世界书段落(正文);
  if (!分段 || 分段.段.length !== 9 || !相关女性.length) return 正文;
  const 分值 = new Set<number>();
  let 需回落 = false;
  for (const [, 人] of 相关女性) {
    const 关系 = Object.entries(人.情感?.心上人 ?? {}).filter(([名, 项]) => 名 !== '陆知行' && plain(项)) as [string, 状态提示记录][];
    const 当前对象 = 关系.filter(([名]) => 对象.has(名));
    for (const [, 项] of 当前对象.length || 新关系 ? 当前对象 : 关系) {
      const 当前 = 世界书数值段(项.爱意);
      const 历史 = 世界书数值段(项.历史最高);
      if (当前 === undefined) return 正文;
      分值.add(当前);
      if (历史 !== undefined && 历史 > 当前) 需回落 = true;
    }
    if (新关系 || !关系.length) 分值.add(0);
  }
  if (!分值.size) return 正文;
  const [回落, 偏好, 各人] = 分段.段.slice(6);
  const 名单 = new Set(相关女性.map(([名]) => 名));
  const 修正 = 各人.split('\n').filter(行 => 行.startsWith('【') || 名单.has(/^- ([^：]+)：/.exec(行)?.[1] ?? ''));
  return 拼世界书段落(分段, [
    ...分段.段.slice(0, 6).filter((_, i) => 分值.has(i)),
    ...(需回落 ? [回落] : []), 偏好, ...(修正.length > 1 ? [修正.join('\n')] : []),
  ]);
}

function 世界书当前忠心(正文: string, 相关男性: [string, 状态提示记录][], 含新成员: boolean) {
  const 分段 = 拆世界书段落(正文);
  if (!分段 || 分段.段.length !== 5 || !相关男性.length || 含新成员) return 正文;
  const [定义, 分档, 变化, 各人, 写法] = 分段.段;
  const 数值 = 相关男性.map(([, 人]) => 世界书数值段(人.忠诚?.忠心));
  const 档位行 = 分档.split('\n').filter(行 => /^\| \d/.test(行));
  if (数值.includes(undefined) || 档位行.length !== 6) return 正文;
  const 当前档 = new Set(档位行.filter((_, i) => 数值.includes(i)));
  const 名单 = new Set([...相关男性.map(([名]) => 名), '其他男性']);
  return 拼世界书段落(分段, [
    定义,
    分档.split('\n').filter(行 => !/^\| \d/.test(行) || 当前档.has(行)).join('\n'),
    变化,
    各人.split('\n').filter(行 => 行.startsWith('【') || 名单.has(/^\d+\. ([^（：]+)/.exec(行)?.[1] ?? '')).join('\n'),
    写法,
  ]);
}

function 选择变量更新细则(s: 状态提示记录, 文: string, 焦点: Set<string>, 线索: {
  找人: boolean; 情感: boolean; 忠心: boolean; 阶位: boolean;
}) {
  const 场景 = 当前世界场景(s);
  const 跨时段 = 世界书过时.test(文) || /过夜|睡到|休整|长途|(?:半天|\d+小时)/.test(文);
  const 交战 = s.战斗?.结果 === '交战中';
  const 待决攻城 = 场景.在聚落 && 未完成攻城(s, true).length > 0;
  const 接洽 = /交易|搜刮|搜寻物资|战利品|换购|采购|买下|卖出|售卖|物资回执|商队|贡献点/.test(文);
  const 物资结算 = 接洽 || Boolean(s.记录?.待确认交易);
  const 点名势力 = 势力_表.some(项 => [项.名, 项.全称].some(名 => 名 && 文.includes(名)));
  const 待互动势力 = 列出势力动态(s, undefined, 文, 场景.地点).some(项 => 项.可互动);
  const 相关伤患 = [...焦点].some(名 => Object.keys(s.人物?.[名]?.伤势 ?? {}).length || Object.keys(s.人物?.[名]?.异常状态 ?? {}).length);
  const 细则场景: Record<string, boolean> = {
    '通用、职责与时间': 跨时段,
    '人物建档与状态': /建档|新.{0,4}(?:伙伴|同伴|人物|队员)|招募|陌生人|加入队伍|阵亡|身亡|死亡|复查身份/.test(文),
    '能力池与伤势': 交战 || 相关伤患 || /受伤|伤势|包扎|治伤|伤口|异常状态|消耗体力|力竭|虚弱|治疗|负伤/.test(文),
    '生存、感染与理智': 跨时段 || /饥饿|饱食|解渴|喝水|进食|吃饭|加餐|缺水|断粮|口粮|感染|污染|抓伤|咬伤|尸变|理智|惨剧|威压|精神攻击|安神/.test(文),
    '修炼与技能': 线索.阶位 && (交战 || /修炼|觉醒|进阶|跃升|突破|功法|武技|技能|异能|规则感悟|实力|阶位|品级/.test(文)),
    '衣着与行动': /衣着|衣裳|衣服|外套|衬衫|换衣|穿上|披上|脱下|撕破|弄脏|穿戴|鞋袜/.test(文),
    '身体记录与怀孕': /身体|身体记录反馈|口腔|阴道|肛门|内射|受孕|怀孕|孕期|孕妇|分娩|临盆|验孕|胎儿|生理期|避孕|亲密|同房/.test(文),
    '支线与暗线': 线索.找人 || /支线|暗线|失散|失踪|被俘|下落|线索|近况|调查|追查|重逢|归队|唤醒|实验站/.test(文),
    '情感与契约': 线索.情感 || /心上人|名分伴侣|契约|欲系知情|立约|违约/.test(文),
    '忠诚与效忠': 线索.忠心,
    '威胁与攻城': 待决攻城 || /攻城|丧尸潮|兽潮|双潮|守城|清缴|威胁对比|城内最强|工事损失/.test(文),
    '聚落人口与民心': 待决攻城 || /人口|居民人数|男女人数|民心|工事|扩建|接收.{0,6}(?:居民|难民)|居民.{0,6}(?:加入|离开|伤亡)|建立.{0,4}(?:聚落|基地)|驻地迁移/.test(文),
    '设施与建造': /设施|建造|新建|开工|完工|施工|升级建筑|改建|派工|人手|岗位|日产出|发电|供电|能源|生产线/.test(文),
    '地图与路线': /地图|路段|路线|行程|捷径|岔路|封锁|绕道|出发|出城|回城|探索|侦察|渡河|行船|到访/.test(文),
    '聚落规矩与流言': /规矩|流言|谣言|辟谣|颁布|废止|传开|公开审判/.test(文),
    '库存与装备': 交战 || 物资结算 || /物资|库存|装备|仓库|物品|食物|口粮|补给|喝水|吃药|加餐|包扎|弹药|晶核|耐久|出城|回城|维修/.test(文),
    '搜刮与交易': 物资结算,
    '势力反馈': 点名势力 || 待互动势力 || /势力|结盟|决裂|归附|谈判|战书|重创|投靠/.test(文),
    '通讯与委托': /通讯|联络|联系|广播|无线电|对讲机|传讯|委托|悬赏|任务.{0,5}(?:接受|完成|失败)/.test(文),
    '近期事件与纪要': /纪要|约定|承诺|结盟|重逢|突破|新发现|立下|改变目标|取消目标|重要转折/.test(文),
  };
  return (正文: string) => {
    const 分段 = 拆世界书段落(正文);
    if (!分段) return 正文;
    const 标题 = (段: string) => 段.slice(1, 段.indexOf('】'));
    const 选中 = 分段.段.filter(段 => 细则场景[标题(段)] !== false);
    return 选中.length ? 拼世界书段落(分段, 选中) : '';
  };
}

function 选择世界书规则(楼层: number, 类型: string) {
  const s = 楼层 >= 0 ? 读状态楼层(楼层)?.状态 : undefined;
  const 主角 = s?.全局?.当前路线;
  if (!s || !['陆知行', '季伯常'].includes(主角) || !Number.isInteger(s.世界?.天数)) return null;
  const 用户 = getChatMessages(`0-${楼层}`, { role: 'user', hide_state: 'unhidden' }).at(-1);
  const 助手 = getChatMessages(`0-${楼层}`, { role: 'assistant', hide_state: 'unhidden' }).at(-1);
  const 输入 = 人物输入正文(用户?.message ?? '');
  const 承接 = 类型 === 'continue' || 剧情承接.test(输入) || 人物追问.test(输入) || /(?:他|她)(?:说|了|的|吧|呢|[，。？！\s]|$)/.test(输入);
  const 上文 = 承接 && (助手?.message_id ?? 0) > 0 ? 人物输入正文(助手?.message ?? '').slice(-1000) : '';
  const 文 = [输入, 上文].join('\n');
  const 改名 = 改名映射(s);
  const 人物 = Object.entries(s.人物 ?? {}).filter(([, 人]) => plain(人)) as [string, 状态提示记录][];
  const 焦点 = new Set([...人物候选(s, 输入, 改名), ...人物候选(s, 上文, 改名)].map(({ 名 }) => 名));
  const 承接人物 = 承接人物焦点(s, 输入, 用户?.message_id ?? -1, 改名);
  if (承接人物) 焦点.add(承接人物.名);
  const 在场 = 人物.filter(([, 人]) => 人物实际在场(s, 人));
  const 相关 = 人物.filter(([名]) => 焦点.has(名));
  const 同场互动 = 世界书互动.test(输入) || 承接;
  const 是女性 = ([名, 人]: [string, 状态提示记录]) => 人.性别 === '女' || 世界书核心女性.has(名);
  const 是男性 = (项: [string, 状态提示记录]) => !是女性(项) && (项[1].性别 === '男' || plain(项[1].忠诚));
  const 失散 = 人物.filter(([, 人]) => 失散状态.includes(人.状态));
  const 缺项 = 读开局缺项(s);
  const 补项 = 缺项.some(项 => 开局补全是否适用(s, 项, 灾变已经发生(s), 焦点.has(项.路径[1])));
  const 旧补项 = !Array.isArray(s.开局?.待补全明细) && !缺项.length && Array.isArray(s.开局?.待补全) &&
    s.开局.待补全.some((项: unknown) => typeof 项 === 'string' && 项.trim());
  const 首轮 = !s.开局?.已结算首轮 && (助手?.message_id ?? 0) === 0;
  const 开局 = !s.开局?.已完成 || 首轮 || Boolean(旧补项) || 补项 || s.世界.天数 === 0 ||
    (['灾变前一天', '陨石当天'].includes(s.开局?.时间点) && s.世界.天数 === 1) || /(?:回顾|重看|回忆|复盘).{0,8}开局/.test(输入);
  const 找人 = 世界书失散.test(文) || 失散.some(([名]) => 焦点.has(名)) ||
    (失散.length > 0 && 世界书过时.test(文));
  const 女性焦点 = 相关.filter(是女性);
  const 明确感情 = 世界书感情.test(文);
  const 关系场景 = 明确感情 || (同场互动 && 女性焦点.length > 0);
  const 女性 = 女性焦点.length ? 女性焦点 : 关系场景 ? 在场.filter(是女性) : [];
  const 女性姓名 = new Set(女性.map(([名]) => 名));
  const 明确对象 = [...焦点].filter(名 => !女性姓名.has(名));
  const 候选对象 = new Set((明确对象.length ? 明确对象 : [主角, ...(同场互动 ? 在场.map(([名]) => 名) : [])])
    .filter(名 => 名 !== '陆知行' && !女性姓名.has(名)));
  const 现有对象 = 女性.some(([, 人]) => Object.keys(人.情感?.心上人 ?? {}).some(名 => 名 !== '陆知行' && 候选对象.has(名)));
  const 可能新关系 = 明确感情 && 女性.some(([, 人]) => [...候选对象].some(对象 => !Object.hasOwn(人.情感?.心上人 ?? {}, 对象))) ||
    (明确对象.length === 0 && 女性.length > 0 && 世界书新关系.test(文));
  const 他人感情 = 开局 || /心上人|对他人的爱意/.test(文) || (关系场景 && (现有对象 || 可能新关系));
  const 男性焦点 = 相关.filter(是男性).filter(([名]) => 名 !== 主角);
  const 男性 = 男性焦点.length ? 男性焦点 : 在场.filter(是男性).filter(([名]) => 名 !== 主角);
  const 忠心场景 = 开局 || 世界书忠心.test(文) || (同场互动 && 男性焦点.some(([, 人]) => plain(人.忠诚)));
  const 阶位场景 = 开局 || 世界书等级.test(文) || /交战中/.test(s.战斗?.结果 ?? '');

  return (条目: 可选世界书) => {
    switch (条目.uid) {
      case 3: return 阶位场景 ? 条目.content : '';
      case 59: return 开局 || 明确感情 || 他人感情 ? 条目.content : 世界书关系短版(条目.content);
      case 60: return 他人感情 ? (开局 ? 条目.content : 世界书他人爱意(条目.content, 女性, 候选对象, 可能新关系)) : '';
      case 63: return 世界书当前路线(条目.content, 主角);
      case 65: return 开局 ? 条目.content : '';
      case 101: return 忠心场景 ? (开局 ? 条目.content : 世界书当前忠心(条目.content, 男性, /招募|收编|收留/.test(文))) : '';
      case 118: return !开局 && 找人 ? 条目.content : '';
      case 119: return 开局 ? 条目.content : 选择变量更新细则(s, 文, 焦点, {
        找人, 情感: 明确感情 || 他人感情, 忠心: 忠心场景, 阶位: 阶位场景,
      })(条目.content);
      default: return 条目.content;
    }
  };
}

function 调整本轮世界书(世界书: 可选世界书[][], 楼层: number, 类型: string) {
  for (const 表 of 世界书) {
    for (const [i, 条目] of 表.entries()) {
      const content = 去除外置纪要(条目.content ?? '');
      if (content !== 条目.content && typeof 条目.content === 'string') {
        表[i] = { ...条目, content, disable: 条目.disable || !content.trim() };
      }
    }
  }
  const 是本卡规则 = (条目: 可选世界书) => !条目.disable && Object.hasOwn(世界书规则标签, 条目.uid) &&
    条目.content.startsWith(`<星陨之后·${世界书规则标签[条目.uid]}>`);
  if (!世界书.some(表 => 表.some(是本卡规则))) return;
  const 选正文 = 选择世界书规则(楼层, 类型);
  for (const 表 of 世界书) {
    for (const [i, 条目] of 表.entries()) {
      if (!是本卡规则(条目)) continue;
      const content = 选正文 ? 选正文(条目) : 条目.uid === 118 ? '' : 条目.content;
      // 只替换当前扫描用的条目。原条目的顺序、位置、预算和手动禁用设置依然有效。
      表[i] = { ...条目, content, constant: Boolean(content), disable: !content };
    }
  }
}
