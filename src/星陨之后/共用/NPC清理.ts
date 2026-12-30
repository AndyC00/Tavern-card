type NPC状态 = Record<string, any>;
export type NPC删除身份 = { 删除楼层: number; 删除备选: number; 删除天数: number; 身份版本: number; 历史别称: string[]; 旧事件: string[]; 旧纪要?: string[] };

export function NPC身份版本(s: NPC状态, 名: string): number {
  return s.记录?.NPC删除记录?.[名]?.身份版本 ?? 0;
}

const 姓名列表 = (文: string) => 文.split(/[、,，\/\n]/).map(项 => 项.trim());
const 含姓名 = (文: unknown, 名: string) => typeof 文 === 'string' && 姓名列表(文).includes(名);
const NPC文本命中 = (s: NPC状态, 名: string, 词: string, 文: string) => {
  const 其他姓名 = Object.keys(s.人物 ?? {}).filter(人 => 人 !== 名 && 人.includes(词)).sort((a, b) => b.length - a.length);
  return 其他姓名.reduce((结果, 人) => 结果.split(人).join(''), 文).includes(词);
};

export function NPC删除阻塞(s: NPC状态, 名: string): string[] {
  const 阻塞: string[] = [];
  if (s.战斗?.对手?.人物键 === 名 && s.战斗.结果 === '交战中') 阻塞.push('请先完成与该人物的战斗');
  for (const 项 of Object.values<NPC状态>(s.记录?.遭遇 ?? {})) {
    if (项.对手?.人物键 === 名 && ['遭遇', '倒地'].includes(项.状态)) 阻塞.push('请先完成该人物的遭遇及战后处置');
  }
  for (const [键, 项] of Object.entries<NPC状态>(s.委托 ?? {})) {
    if (项.发布者 === 名 && ['可接', '进行中', '待交付'].includes(项.状态)) 阻塞.push(`未完成委托「${键}」`);
  }
  for (const [人名, 人] of Object.entries<NPC状态>(s.人物 ?? {})) {
    for (const [键, 约] of Object.entries<NPC状态>(人.情感?.契约 ?? {})) {
      if (约.状态 === '进行中' && (人名 === 名 || 约.立约者 === 名)) 阻塞.push(`有效契约「${键}」`);
    }
  }
  for (const [键, 物] of Object.entries<NPC状态>(s.物资?.库存 ?? {})) {
    if (物.归属 === 名 && 物.数量 > 0) 阻塞.push(`个人物资「${物.名称 || 键}」×${物.数量}`);
  }
  return 阻塞;
}

// 只处理明确的结构化引用，保留其他人物的数值和历史正文。
export function 清理NPC状态(s: NPC状态, 名: string): number {
  let 数 = 0;
  const 删 = (表: NPC状态, 键: string) => { if (Object.hasOwn(表, 键)) { delete 表[键]; 数++; } };
  for (const [人名, 人] of Object.entries<NPC状态>(s.人物 ?? {})) {
    if (人名 === 名) continue;
    const 情 = 人.情感 ?? {};
    删(情.心上人 ?? {}, 名);
    if (情.心爱之人 === 名) { 情.心爱之人 = '无'; 数++; }
    for (const 表 of [情, 人]) if (含姓名(表.名分伴侣, 名)) {
      表.名分伴侣 = 姓名列表(表.名分伴侣).filter(项 => 项 !== 名).join('、') || '无'; 数++;
    }
    if (人.忠诚?.效忠对象 === 名) { 人.忠诚.效忠对象 = '已删除人物'; 数++; }
    if (人.怀孕?.父亲 === 名) { 人.怀孕.父亲 = '未知'; 数++; }
    for (const 约 of Object.values<NPC状态>(情.契约 ?? {})) if (约.立约者 === 名) { 约.立约者 = '已删除人物'; 数++; }
    if (typeof 人.身体记录?.最近 === 'string') {
      人.身体记录.最近 = 人.身体记录.最近.split('\n').map((行: string) => 行 === `对象　${名}` ? '对象　已删除人物' : 行).join('\n');
    }
  }
  删(s.人物 ?? {}, 名);
  删(s.通讯?.联系人 ?? {}, 名);
  if (Array.isArray(s.全局?.欲系知情者)) s.全局.欲系知情者 = s.全局.欲系知情者.filter((项: string) => !项.split('→').map(词 => 词.trim()).includes(名));
  if (Array.isArray(s.开局?.待补全明细)) s.开局.待补全明细 = s.开局.待补全明细.filter((项: NPC状态) => !(项.路径[0] === '人物' && 项.路径[1] === 名));
  const 记 = s.记录 ?? {};
  if (Array.isArray(记.身体记录反馈)) 记.身体记录反馈 = 记.身体记录反馈.filter((项: NPC状态) => 项.人物 !== 名 && 项.对象 !== 名);
  if (记.支线反馈?.人物 === 名) delete 记.支线反馈;
  if (记.遭遇反馈?.人物键 === 名) delete 记.遭遇反馈;
  if (记.待确认交易?.场景?.对象 === 名) delete 记.待确认交易;
  if (Array.isArray(记.聚落外出口粮?.人员)) 记.聚落外出口粮.人员 = 记.聚落外出口粮.人员.filter((人: string) => 人 !== 名);
  const 执 = 记.身体记录回执;
  if (执) {
    const 指向 = (文: string, 位: number) => { try { return JSON.parse(文)[位] === 名; } catch { return false; } };
    for (const 键 of Object.keys(执.额度)) if (指向(键, 0)) delete 执.额度[键];
    执.近期 = 执.近期.filter((文: string) => !指向(文, 2));
    if (执.欲系修为) {
      delete 执.欲系修为.女性[名];
      delete 执.欲系修为.对象[名];
      for (const 键 of Object.keys(执.欲系修为.分组)) if (指向(键, 0) || 指向(键, 1)) delete 执.欲系修为.分组[键];
    }
  }
  // 本轮参考使用整个旧状态产生，删除后需重新计算。
  delete 记.剧情参考;
  if (s.战斗?.对手?.人物键 === 名) delete s.战斗;
  for (const [键, 项] of Object.entries<NPC状态>(记.遭遇 ?? {})) if (项.对手?.人物键 === 名) delete 记.遭遇[键];
  return 数;
}

export function 清理NPC变量(变量: NPC状态, 名: string, 年龄键: string): void {
  delete (变量[年龄键] ?? {})[名];
  for (const 键 of ['stat_data', 'display_data', 'delta_data']) if (typeof 变量[键] === 'object' && 变量[键]) 清理NPC状态(变量[键], 名);
}

export function 登记NPC删除(s: NPC状态, 名: string, 楼层: number, 页: number, 别称: string[]): void {
  const 版本 = NPC身份版本(s, 名) + 1;
  s.记录 ??= {};
  s.记录.NPC删除记录 ??= {};
  const 旧 = s.记录.NPC删除记录[名] as NPC删除身份 | undefined;
  s.记录.NPC删除记录[名] = { 删除楼层: 楼层, 删除备选: 页, 删除天数: s.世界.天数, 身份版本: 版本,
    历史别称: [...new Set([...(旧?.历史别称 ?? []), ...别称])],
    旧纪要: [...new Set([...(旧?.旧纪要 ?? []), ...(s.记录.纪要 ?? []).map((项: NPC状态) => 项.编号), ...Object.keys(s.记录.外置纪要关联 ?? {})])],
    旧事件: [...new Set([...(旧?.旧事件 ?? []), ...(s.记录.最近事件 ?? []).filter((文: string) => NPC文本命中(s, 名, 名, 文))])] };
}

export function 是已删除NPC旧资料(s: NPC状态, 文: string, 来源楼层 = -1, 编号 = ''): boolean {
  return Object.entries<NPC删除身份>(s.记录?.NPC删除记录 ?? {}).some(([名, 记]) => {
    // 没有来源楼层的事件仅按删除当时保存的原文识别。
    if (来源楼层 < 0) return 记.旧事件.includes(文);
    if (来源楼层 === 记.删除楼层 && 编号 && 记.旧纪要 && !记.旧纪要.includes(编号)) return false;
    return 来源楼层 <= 记.删除楼层 && [名, ...记.历史别称].some(词 => NPC文本命中(s, 名, 词, 文));
  });
}

export function NPC图片存储键(s: NPC状态, 聊天: string, 名: string, 类别: string): string[] {
  const 版本 = NPC身份版本(s, 名);
  return 版本 ? [类别, 名, 聊天, String(版本)] : [类别, 名];
}
