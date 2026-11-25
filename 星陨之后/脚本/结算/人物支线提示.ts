type 人物焦点 = { 名: string; 依据: '点名' | '昵称' | '称呼' | '同场承接' | '同场交谈' | '专属线索' };
type 支线命中 = { 人: string; 键: string; 文: string; 依据: '相关线索' | '同场追问' | '结果回顾'; 重逢后?: boolean };
const 人物提示上限 = 1800;
const 失散状态 = ['失散', '失踪', '被俘'];
const 人物追问 = /追问|继续问|接着问|问问(?:他|她)|问(?:他|她)|跟(?:他|她)继续|继续查|接着查|刚才的线索/;
const 剧情承接 = /^(?:(?:请)?(?:继续|接着|然后|后来呢|接下来呢|往下写|嗯|好)[。！？?!…\s]*|(?:请)?(?:继续|接着)?问(?:问)?[他她][。！？?!…\s]*)$/;
const 阻止推进 = /(?:别|不要|不准|暂不|不必|先不|我不|不打算|不想)(?:再|去|查|启动|提及|推进|触发|展开|调查|打听|找|谈|问|碰|管|聊|考虑)/;

function 人物提示短句(值: unknown, 上限 = 120) {
  if (typeof 值 !== 'string') return '';
  const 文 = 值.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!有效世界地点(文) || 文 === '未记录') return '';
  return 文.length > 上限 ? 文.slice(0, 上限 - 1) + '…' : 文;
}

function 人物输入正文(输入: string) {
  return 剧情推进原文(输入).replace(变量块, '').replace(/```[\s\S]*?```|<[^>]+>/g, '').trim().normalize('NFKC');
}

function 人物场景地点(s: 状态提示记录) {
  return 当前世界场景(s).地点;
}

function 人物实际在场(s: 状态提示记录, 人: 状态提示记录 | undefined) {
  return 人物在场(s, 人);
}

function 人物词位置(文: string, 词: string) {
  const 位置: number[] = [];
  for (let i = 文.indexOf(词); i >= 0; i = 文.indexOf(词, i + 词.length)) {
    const 前 = 文[i - 1] ?? '';
    const 后 = 文[i + 词.length] ?? '';
    if (/^[\p{Script=Latin}\p{Number}]+$/u.test(词) && /[\p{Script=Latin}\p{Number}]/u.test(前 + 后)) continue;
    位置.push(i);
  }
  return 位置;
}

function 点出人物(s: 状态提示记录, 文: string, 表: string[][]) {
  const 候选 = Object.keys(s.人物 ?? {}).filter(名 => 名.trim() && 名 !== '无' && plain(s.人物[名]));
  const 命中 = 候选.flatMap(名 => {
    const 昵称 = 人物档案[名]?.昵称 ?? [];
    const 别名 = 表.filter(([原]) => 原 === 名 || 昵称.includes(原));
    const 称呼表 = [[名, '点名'], ...昵称.map(词 => [词, '昵称']),
      ...别名.map(([原, 词]) => [词, 原 === 名 ? '点名' : '昵称'])] as [string, '点名' | '昵称'][];
    return 称呼表.flatMap(([词, 依据]) => 词.length >= 2 ? 人物词位置(文, 词).map(位 => ({ 名, 词, 位, 依据 })) : []);
  }).sort((甲, 乙) => 乙.词.length - 甲.词.length || 甲.位 - 乙.位);
  const 可靠 = 命中.filter((项, i) => !命中.some((参照, j) =>
    (j < i || 参照.词 === 项.词 && 参照.名 !== 项.名) &&
    参照.位 < 项.位 + 项.词.length && 项.位 < 参照.位 + 参照.词.length));
  const 结果 = new Map<string, 人物焦点>();
  for (const { 名, 依据 } of 可靠.sort((甲, 乙) => Number(乙.依据 === '点名') - Number(甲.依据 === '点名') || 甲.位 - 乙.位)) {
    if (!结果.has(名)) 结果.set(名, { 名, 依据 });
  }
  return [...结果.values()];
}

function 人物候选(s: 状态提示记录, 文: string, 表: string[][]) {
  const 点名 = 点出人物(s, 文, 表);
  const 主 = s.全局.当前路线;
  const 引语 = 文.match(/^([^“「”」]{1,50})(?:“|「)([^”」]*)/);
  const 说话者 = 引语?.[1].match(/^(.+?)(?:说|问|喊|叫)[：:\s]*$/);
  const 署名 = 说话者 ? 点出人物(s, 说话者[1], 表) : [];
  const 称呼文 = 署名.length === 1 && 引语 ? 引语[2] : 文;
  const 称呼者 = 署名.length === 1 ? 署名[0].名 : 主;
  const 关系表 = 人物称呼[称呼者] ?? {};
  const 称呼 = Object.entries(关系表).flatMap(([名, 词表]) => {
    if (!s.人物?.[名] || 点名.some(项 => 项.名 === 名) || !人物实际在场(s, s.人物[名])) return [];
    return 词表.flatMap(词 => 人物词位置(称呼文, 词).filter(i => {
      const 左 = 称呼文.slice(0, i);
      const 后 = 称呼文[i + 词.length] ?? '';
      if (/(?:[他她你]的|别人的|陌生人的|那人的)$/.test(左)) return false;
      if (词.length > 1) return true;
      return (!左 || /[爸找问喊请叫和陪见对跟让向、，。？！“「\s]$/.test(左)) && 后 !== 词;
    }).map(位 => ({ 名, 词, 位 })));
  });
  const 唯一 = [...new Set(称呼.filter(项 => !称呼.some(长称呼 =>
    长称呼.词.length > 项.词.length && 长称呼.位 <= 项.位 &&
    长称呼.位 + 长称呼.词.length >= 项.位 + 项.词.length)).map(项 => 项.名))];
  if (唯一.length === 1) 点名.push({ 名: 唯一[0], 依据: '称呼' });
  return 点名;
}

function 承接人物焦点(s: 状态提示记录, 文: string, 用户楼: number, 表: string[][]) {
  if (用户楼 < 1 || (!剧情承接.test(文) && !人物追问.test(文))) return null;
  const 此地 = 人物场景地点(s);
  if (!有效世界地点(此地)) return null;
  const 历史 = getChatMessages(`${Math.max(0, 用户楼 - 12)}-${用户楼 - 1}`, { role: 'user', hide_state: 'unhidden' });
  for (const 消息 of 历史.slice(-4).reverse()) {
    const 当时 = 读状态楼层(消息.message_id)?.状态;
    if (!当时?.全局 || !当时?.世界 || 当时.全局.当前路线 !== s.全局.当前路线 || 人物场景地点(当时) !== 此地) return null;
    const 前文 = 人物输入正文(消息.message);
    const 对象 = 人物候选(当时, 前文, 表).filter(x => x.名 !== s.全局.当前路线);
    if (对象.length === 1 && /问|谈|找|跟|向|对|听|聊|接触|联系/.test(前文) &&
      对象[0].名 in (s.人物 ?? {}) && 人物实际在场(s, s.人物[对象[0].名])) {
      return { 名: 对象[0].名, 前文 };
    }
    if (对象.length || (!剧情承接.test(前文) && !人物追问.test(前文))) return null;
  }
  return null;
}

function 支线当前情境(s: 状态提示记录, 定义: 支线资料, 阶段: number, 重逢候选 = false) {
  const { 人, 键, 聚落, 势力 } = 定义;
  if (!灾变已经发生(s) || 人 === s.全局.当前路线 || !重逢候选 && !人物实际在场(s, s.人物[人])) return false;
  if (['植物人', '尸变'].includes(s.人物[人].身体)) return false;
  if (阶段 === 5) return true;
  if (聚落 && !当前世界场景(s).在聚落) return false;
  if (势力) {
    const 档案 = 势力_表.find(x => x.名 === 势力);
    if (!档案 || 计算势力钟(档案, s.势力?.[势力], s.世界.天数, s.世界.天数).状态 !== '活跃') return false;
  }
  if (键 === '牵线') {
    const 当事人 = s.人物[人].情感?.心爱之人;
    if (!s.人物[当事人] || !人物实际在场(s, s.人物[当事人])) return false;
  }
  if (键 === '唤醒' && !['健全', '植物人'].includes(s.人物.沈峥?.身体)) return false;
  if (键 === '归队' && 阶段 >= 2 && s.世界.天数 < 势力_表.find(x => x.名 === '十七区')!.出现) return false;
  return true;
}

const 支线明确专名: Record<string, RegExp> = {
  实验站: /陆文渊|启明生物/, 归队: /雷骁|旧部呼号/, 水: /水之使者/, 圣女: /苏婉的圣女支线/,
};

function 选择支线(s: 状态提示记录, 文: string, 焦点: 人物焦点[], 承接: ReturnType<typeof 承接人物焦点>, 表: string[][]) {
  if (!文 || 阻止推进.test(文) || s.战斗?.结果 === '交战中') return undefined;
  const 语句 = 文.split(/[。！？!?；;\n]/).filter(Boolean);
  return 人物支线表.flatMap(定义 => {
    const { 人, 键 } = 定义;
    const NPC = s.人物?.[人];
    if (!NPC) return [];
    const 记录 = NPC.支线?.[键];
    const 阶段 = clamp(Math.trunc(num(记录?.阶段)), 0, 5);
    const 重逢后 = 阶段 < 5 && 失散状态.includes(NPC.状态) && !/传闻|听说|回顾|回忆|假设|如果/.test(文) &&
      /去找|找到|寻找|找回|搜救|营救|救回|重逢/.test(文) && 焦点.some(项 => 项.名 === 人);
    if (!支线当前情境(s, 定义, 阶段, 重逢后)) return [];
    const 版本 = 键 === '唤醒' && s.人物.沈峥?.身体 === '健全' ? 叶甜家庭支线 : 定义;
    const 变体 = 版本 === 叶甜家庭支线 ? '（家）' : '';
    const 线索命中 = (句: string) => 版本.线索.test(句) || 版本.线索.test(归名串(句, 反名(s))) || 句.includes(`「${键}」支线`);
    const 追溯 = /回顾|回想|复盘|后来怎么样|结局|之前的结果|已经发生/.test(文);
    const 直接 = 语句.find(句 => {
      if (!线索命中(句) || !/查|问|谈|找|看|核实|处理|调查|接触|联系|听|提起|追|回顾|回想|复盘|了解|结局|怎么样|回应|跟进/.test(句)) return false;
      const 命中 = 人物候选(s, 句, 表);
      return 命中.some(项 => 项.名 === 人) || (!命中.length &&
        (焦点.filter(项 => 项.名 !== s.全局.当前路线).length === 1 && 焦点.some(项 => 项.名 === 人) || 支线明确专名[键]?.test(句)));
    });
    const 顺接 = 阶段 > 0 && 承接?.名 === 人 && 人物追问.test(文) && 线索命中(承接.前文);
    if (!直接 && !顺接 || 重逢后 && (!直接 || 追溯) || 阶段 === 5 && !(直接 && 追溯)) return [];
    const 备注 = 人物提示短句(记录?.备注, 96);
    const 内容 = 阶段 === 0 ? `阶段 0，尚未开始。可选征兆：${版本.开场}`
      : 阶段 === 5 ? `已结束。${备注 || '没有已记录的结果。'}`
      : `阶段 ${阶段}，${版本.阶段[阶段 - 1]}${备注 ? ' 已记：' + 备注 : ''}`;
    const 依据: 支线命中['依据'] = 阶段 === 5 ? '结果回顾' : 直接 ? '相关线索' : '同场追问';
    const 条件 = 重逢后 ? '仅在本轮实际重逢后承接这条线索，见面与支线进展分别登记。' : '';
    return [{ 人, 键, 文: `支线：${人}·${键}${变体}。${条件}${内容}`, 依据, 重逢后, 排序: 重逢后 ? 1.5 : 直接 ? 2 : 1 }];
  }).sort((甲, 乙) => 乙.排序 - 甲.排序)[0];
}

function 人物专题摘要(s: 状态提示记录, 名: string, 文: string, 表: string[][]) {
  const 人 = s.人物[名];
  if (失散状态.includes(人.状态) || ['未出现', '阵亡'].includes(人.状态)) return [];
  const 句子 = 文.split(/[。！？!?；;\n]/).filter(句 => {
    const 对象 = 人物候选(s, 句, 表);
    return 对象.length === 0 || 对象.some(x => x.名 === 名);
  }).join(' ');
  const 资料: string[] = [];
  if (/异能|能力|技能|招式|战力|会什么|灵气|阶位/.test(句子)) {
    const 枝 = 人.实力;
    const 观测者 = s.全局.当前路线;
    const 知情 = 名 === 观测者 || s.全局.欲系知情者?.includes(`${观测者}→${名}`);
    const 名称 = (技: 状态提示记录) => {
      if (!技 || /欲系/.test(`${技.名称 ?? ''}${技.系别 ?? ''}`) && !知情) return '';
      const 名字 = 人物提示短句(技.名称, 24);
      return 名字 ? `${名字}${技.品级 ? '（' + 人物提示短句(技.品级, 8) + '）' : ''}` : '';
    };
    const 项目 = [名称(枝?.主异能), ...Object.values(枝?.副异能 ?? {}).slice(0, 2).map(技 => 名称(技 as 状态提示记录))].filter(Boolean);
    const 技能 = Object.keys(枝?.技能 ?? {}).filter(技 => 句子.includes(技)).slice(0, 2).map(技 => 人物提示短句(技, 24)).filter(Boolean);
    const 细节 = 人物能力细节[名];
    const 已觉醒 = num(枝?.阶位) > 0 && 灾变已经发生(s);
    资料.push(`${名}·能力：${项目.concat(技能).join('、') || '暂无可确认的能力资料'}。${
      已觉醒 && 细节?.对应.test(项目.join('、')) ? 细节.文 : ''}`);
  }
  if (/穿着|打扮|衣着|换衣|衣服|外套|服装|穿什么|衣橱/.test(句子)) {
    const 衣着 = Object.values(人.外在?.衣着 ?? {}).map(项 => 人物提示短句(项, 35)).filter(Boolean);
    const 偏好 = /偏爱|喜欢|衣橱|换衣|什么风格/.test(句子) ? 人物衣着偏好[名] : '';
    资料.push(`${名}·衣着：${衣着.join('、') || '暂无可确认的衣着记录'}。${偏好 ? '穿衣偏好：' + 偏好 : ''}`);
  }
  if (/关系|感情|态度|爱意|忠心|信任|心上人|堕落|伴侣|和好|冷战/.test(句子) && 名 !== s.全局.当前路线) {
    const 情 = 人.情感;
    const 分段 = (n: number) => Math.min(6, 1 + Math.floor(clamp(n, 0, 100) / 20));
    const 当前 = [
      Number.isFinite(情?.爱意) ? `爱意第 ${分段(情.爱意)} 段${分段(情.爱意) < 分段(情.爱意历史最高) ? '（回落）' : ''}` : '',
      Number.isFinite(情?.堕落) ? `堕落第 ${分段(情.堕落)} 段` : '',
      人物提示短句(情?.与陆知行关系) ? `与陆知行的关系为${人物提示短句(情.与陆知行关系, 24)}` : '',
      Number.isFinite(人.忠诚?.忠心) && 人.性别 === '男'
        ? `忠心${['离心', '貌合神离', '观望', '可靠', '死忠', '誓死效忠'][分段(人.忠诚.忠心) - 1]}` : '',
    ].filter(Boolean);
    资料.push(`${名}·关系：${当前.join('，') || '暂无可确认的关系记录'}。供叙事参考。`);
  }
  return 资料;
}

function 形成人物焦点(s: 状态提示记录, 输入: string, 用户楼: number, 生成类型: string, 开局: boolean) {
  const 空 = { 正文: '', 焦点: [] as 人物焦点[], 专题: [] as string[], 支线: undefined as 支线命中 | undefined };
  if (开局) return 空;
  const 文 = 人物输入正文(输入);
  if (!文 || /^\[系统操作\]/.test(文)) return 空;
  const 主 = s.全局.当前路线;
  const 表 = 改名映射(s);
  if (生成类型 === 'continue' && 用户楼 >= 0) {
    const 发言时 = 读状态楼层(用户楼)?.状态;
    if (发言时?.全局 && 发言时.世界 && 人物场景地点(发言时) !== 人物场景地点(s)) return 空;
  }
  const 在场者 = Object.entries(s.人物 ?? {}).filter(([名, 人]) => 名 !== 主 && plain(人) && 人物实际在场(s, 人));
  const 点名 = 人物候选(s, 文, 表);
  const 是人物专题 = /异能|能力|技能|招式|战力|会什么|灵气|阶位|穿着|衣着|打扮|换衣|衣服|外套|服装|穿什么|衣橱/.test(文);
  let 焦点 = 点名.filter(项 => 项.名 !== 主 || 是人物专题);
  const 承接 = 焦点.length ? null : 承接人物焦点(s, 文, 用户楼, 表);
  if (承接) 焦点.push({ 名: 承接.名, 依据: '同场承接' });
  if (!焦点.length && !剧情承接.test(文) && !人物追问.test(文) && /对话|交谈|搭话|打个招呼|说几句/.test(文) && 在场者.length === 1) {
    焦点.push({ 名: 在场者[0][0], 依据: '同场交谈' });
  }

  const 支线 = 生成类型 === 'continue' ? undefined : 选择支线(s, 文, 焦点, 承接, 表);
  if (支线 && !焦点.some(项 => 项.名 === 支线.人)) 焦点.unshift({ 名: 支线.人, 依据: '专属线索' });
  焦点 = 焦点.slice(0, 3);
  if (!焦点.length) return 空;

  const 专题 = 焦点.flatMap(({ 名 }) => 人物专题摘要(s, 名, 文, 表)).slice(0, 2);
  const 明细 = 焦点.map(({ 名 }) => {
    const 人 = s.人物[名];
    const 字面名 = 人物提示短句(名, 48);
    if (名 === 主) return `人物：${字面名}（当前主角，由玩家控制）。`;
    if (失散状态.includes(人.状态)) {
      const 线索 = 人物提示短句(人.已知线索, 140);
      return `人物：${字面名}（不在场）。${线索 ? '主角已知线索：' + 线索 : '暂无主角已知的下落线索。'}`;
    }
    if (['阵亡', '未出现'].includes(人.状态)) return `人物：${字面名}（${人.状态}，不在场）。`;
    const 人设 = 人物档案[名]?.人设 ?? 人物提示短句(人.身份);
    return `人物：${字面名}（${人物实际在场(s, 人) ? '在场' : '不在场'}）。${人物提示短句(人设, 160)}`;
  });

  const 抬头 = '<星陨之后·人物与支线>';
  const 落款 = '\n</星陨之后·人物与支线>';
  const 名单 = 焦点.filter(({ 名 }) => 名 !== 主 && 人物实际在场(s, s.人物[名])).map(({ 名 }) => 名);
  const 在场 = 在场者.map(([名]) => 名).slice(0, 12);
  const 显示列表 = (人选: string[]) => 人选.map(名 => 人物提示短句(换名(名, 表), 48)).filter(Boolean).join('、');
  let 正文 = `${抬头}\n焦点 NPC：${显示列表(名单) || '无'}。\n在场：${显示列表([主, ...在场])}。`;
  for (const 行 of [...明细, ...专题, 支线?.文]) {
    if (!行) continue;
    const 显示 = 人物提示短句(换名(行, 表), 人物提示上限);
    if (正文.length + 显示.length + 落款.length + 1 <= 人物提示上限) 正文 += '\n' + 显示;
  }
  return { 正文: 正文 + 落款, 焦点, 专题, 支线 };
}
