const 情感资料 = JSON.parse(情感剧情资料文本);
const 情感人物编号: Record<string, [number, number]> = {
  沈曼青: [61, 62], 沈清禾: [90, 91], 沈清溪: [92, 93], 苏婉: [94, 95], 沈曼丽: [96, 97], 叶甜: [98, 99],
};
const 情感条目编号 = [60, ...Object.values(情感人物编号).flat()];
let 情感启用条目 = new Set(情感条目编号);
const 情感占位符 = /\[XY_EMOTION_(?:60|61|62|90|91|92|93|94|95|96|97|98|99)\]/g;
const 情感场景词 = /关系|感情|态度|爱意|心上人|堕落|信任|动心|表白|示好|暧昧|亲密|牵手|拥抱|依恋|承诺|背叛|冷战|和好|试探|引诱|诱惑|刺激|骚扰|个人边界|为难|感激|委屈|吃醋|婚姻|夫妻|恋人|伴侣|倾诉|安慰|独处|牵线|实验站的邀约|实验站的交易条件|季伯常的交易条件|赵德华的交易条件/;

function 更新情感开关(表: 可选世界书[][]) {
  const 条目 = 表.flat().filter(项 => 情感条目编号.includes(项.uid));
  // 空表是独立剧情推进调用；没有世界书扫描时沿用默认开关。
  if (条目.length) 情感启用条目 = new Set(条目.filter(项 => !项.disable).map(项 => 项.uid));
}

function 生成情感提示(s: 状态提示记录, 输入: string, 用户楼: number, 类型: string, 开局: boolean) {
  if (开局 || typeof Mvu !== 'undefined' && Mvu.isDuringExtraAnalysis()) return '';
  const 原文 = 人物输入正文(输入), 表 = 改名映射(s);
  const 承接 = 类型 === 'continue' || 剧情承接.test(原文) || 人物追问.test(原文) || /^(?:她|他)[说问答]|(?:问|跟|向|对|安慰|拥抱)[他她]/.test(原文);
  const 上幕 = 承接 && 用户楼 >= 0 ? getChatMessages(`0-${用户楼}`, { role: 'assistant', hide_state: 'unhidden' }).at(-1) : undefined;
  const 文 = [原文, 上幕 && 人物输入正文(上幕.message).slice(-1000)].filter(Boolean).join('\n');
  if (!情感场景词.test(文)) return '';
  const 焦点 = 形成人物焦点(s, 输入, 用户楼, 类型, false).焦点;
  const 承接焦点 = 承接人物焦点(s, 原文, 用户楼, 表);
  if (!焦点.length && 承接焦点) 焦点.push({ 名: 承接焦点.名, 依据: '同场承接' });
  if (!焦点.length && 承接) 焦点.push(...人物候选(s, 文, 表).slice(0, 3));
  const 行: string[] = [];
  for (const { 名 } of 焦点.slice(0, 3)) {
    const 人 = s.人物[名];
    if (人.性别 !== '女' && !Object.hasOwn(情感人物编号, 名) || !人物实际在场(s, 人) ||
      ['阵亡', '未出现'].includes(人.状态) || ['植物人', '尸变'].includes(人.身体)) continue;
    const 情 = 人.情感;
    if (!plain(情)) continue;
    const 个人 = 情感资料.人物[名], 编号 = 情感人物编号[名];
    const 对话 = 文.split(/[。！？!?；;\n]/).filter(句 => {
      const 女 = 人物候选(s, 句, 表).filter(x => x.名 !== s.全局.当前路线 &&
        (s.人物[x.名].性别 === '女' || Object.hasOwn(情感人物编号, x.名)));
      return !女.length || 女.some(x => x.名 === 名);
    }).join('\n');
    const 明确对象 = 人物候选(s, 对话, 表).filter(x => x.名 !== 名).map(x => x.名);
    // 直接对她说话时，发言者是明确的互动方。提问第三者关系则按被点名者取段。
    const 对象们 = [...new Set(明确对象.length ? 明确对象 : /(?:我|向她|对她|跟她|问她|她[说问答])/.test(对话) ? [s.全局.当前路线] : [])];
    const 本人行: string[] = [];
    if (!开局字段待补(s, '人物', 名, '情感', '堕落') && Number.isFinite(情.堕落)) {
      const 段 = 情感阶段(情.堕落);
      本人行.push(情感资料.通用堕落[段]);
      if (个人 && 情感启用条目.has(编号[1])) 本人行.push(个人.堕落[段]);
    }
    for (const 对象 of 对象们) {
      const 陆 = 对象 === '陆知行', 份 = 陆 ? 情 : 情.心上人?.[对象];
      if (!陆 && !情感启用条目.has(60)) continue;
      const 路 = 陆 ? ['人物', 名, '情感', '爱意'] : ['人物', 名, '情感', '心上人', 对象, '爱意'];
      if (开局字段待补(s, ...路)) continue;
      if (!份 || !Number.isFinite(份.爱意)) {
        本人行.push(`面对${对象}，尚无已确认的特殊感情，按既有关系与实际经历回应。`); continue;
      }
      const 段 = 情感阶段(份.爱意), 回落 = 情感回落(份.爱意, num(陆 ? 份.爱意历史最高 : 份.历史最高));
      const 通用 = 回落 ? 情感资料.通用回落[段] : 情感资料.通用爱意[段];
      const 专属 = 陆 && 个人 && 情感启用条目.has(编号[0]) ? (回落 ? 个人.回落[段] : 个人.爱意[段]) : '';
      本人行.push(`面对${对象}，${通用}。${专属 || 个人?.对象修正 || ''}`);
      if (回落) 本人行.push('保留曾经的共同经历，结合已发生的伤害、失望或分离解释当下态度，修复需要实际行动。');
    }
    if (!本人行.length) continue;
    行.push(`人物 ${名}\n${本人行.join('。\n')}。`);
  }
  if (!行.length) return '';
  return 换名(`<星陨之后·当前情感反应>\n${情感资料.共同约束}\n${行.join('\n\n')}\n</星陨之后·当前情感反应>`, 表);
}
