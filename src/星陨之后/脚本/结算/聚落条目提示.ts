const 聚落提示标记 = {
  规矩: '[XY_SETTLEMENT_RULES_CONTEXT]',
  流言: '[XY_SETTLEMENT_RUMOURS_CONTEXT]',
} as const;
type 聚落提示字段 = keyof typeof 聚落提示标记;
type 聚落提示条目 = { 标题: string; 正文: string };
const 聚落提示字段列表 = ['规矩', '流言'] as const;
const 聚落话题 = {
  规矩: /规矩|基地.{0,8}(?:规定|规则)|聚落.{0,8}(?:规定|规则)|哪些规定|什么规定|守则|城规|禁令|条例|张贴告示|颁布新规|宣布新规|废止旧规/,
  流言: /流言|传闻|谣言|在传什么|听到什么消息|辟谣/,
};
const 聚落提示格式 = (文本: string) => 文本.normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

function 生成聚落提示(聚落: 状态提示记录 | undefined, 输入: string, 承接: string, 全量 = false) {
  const 提示: Partial<Record<聚落提示字段, string>> = {};
  if (!聚落?.名称 || 聚落.名称 === '无') return 提示;
  const 文 = [输入, 承接].filter(Boolean);
  const 规范 = 文.map(聚落提示格式);
  const 片段 = new Set<string>();
  for (const 文本 of 文) {
    for (const 词 of 文本.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
      for (let i = 0; i + 4 <= 词.length; i++) 片段.add(词.slice(i, i + 4));
    }
  }
  const 关键词 = [...片段];
  for (const 字段 of 聚落提示字段列表) {
    const 列出全部 = 全量 || 聚落话题[字段].test(输入);
    const 列表 = Object.entries<聚落提示条目>(聚落[字段] ?? {})
      .filter(([键, 项]) => 是聚落条目键(键) && typeof 项?.标题 === 'string' && 项.标题.trim() &&
        typeof 项.正文 === 'string' && 项.正文.trim())
      .map(([键, 项]) => {
        const 标题 = 聚落提示格式(项.标题), 正文 = 聚落提示格式(项.正文);
        const 点名 = 文.some(话题 => 话题.includes(键)) || 标题 && 规范.some(话题 => 话题.includes(标题));
        const 摘录 = 正文 && (规范.some(话题 => 话题.includes(正文)) ||
          关键词.some(词 => 正文.includes(词)));
        return { 键, 项, 匹配: 点名 ? 2 : 摘录 ? 1 : 0 };
      });
    if (字段 === '流言') 列表.reverse();
    const 入选 = 列表.filter(项 => 列出全部 || 项.匹配).sort((甲, 乙) => 乙.匹配 - 甲.匹配);
    if (!列出全部 && !入选.length) continue;
    const 标头 = `【${聚落.名称}·聚落${字段}${字段 === '流言' ? '（未证实）' : ''}】`;
    提示[字段] = [标头, ...入选.map(({ 键, 项 }) =>
      `[${键}] ${项.标题.trim()}：${项.正文.trim()}`), ...(!入选.length ? ['暂无登记。'] : [])].join('\n');
  }
  return 提示;
}
