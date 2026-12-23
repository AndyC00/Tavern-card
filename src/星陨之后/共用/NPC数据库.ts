type 人物表 = { name: string; uid?: string; content: unknown[][] };
type 数据库身份 = { chatId: string; characterId: unknown; isolationKey: string };
export type NPC数据库API = {
  exportTableAsJson(): unknown;
  getTableHistoryContext(): 数据库身份;
  deleteRow(表: string, 行: number): Promise<boolean>;
  refreshDataAndWorldbook(): Promise<unknown>;
};
export type NPC数据库行 = { 表键: string; 表名: string; 指纹: string; 别称: string[] };

export function 查NPC数据库行(原: unknown, 名: string): NPC数据库行[] {
  const 数据 = typeof 原 === 'string' ? JSON.parse(原) : 原;
  const 人物表们 = Object.entries(数据 as Record<string, 人物表>).filter(([表键, 表]) =>
    ['女性角色表', '重要角色表'].includes(表.name) || ['sheet_xy_women', 'sheet_xy_npc'].includes(表.uid ?? 表键));
  const 其他称呼 = new Set(人物表们.flatMap(([, 表]) => {
    const [头, ...行] = 表.content, 姓名位 = 头.indexOf('姓名'), 别称位 = 头.indexOf('别称');
    return 行.filter(项 => 项[姓名位] !== 名).flatMap(项 => [String(项[姓名位]), ...String(项[别称位] ?? '').split(/[、,，\/\n]/).map(词 => 词.trim())]);
  }));
  return 人物表们.flatMap(([表键, 表]) => {
    if (!['女性角色表', '重要角色表'].includes(表.name) && !['sheet_xy_women', 'sheet_xy_npc'].includes(表.uid ?? 表键)) return [];
    const [头, ...行] = 表.content, 姓名位 = 头.indexOf('姓名'), 别称位 = 头.indexOf('别称');
    if (姓名位 < 0) throw Error('人物表缺少姓名列');
    return 行.filter(项 => 项[姓名位] === 名).map(项 => ({ 表键, 表名: 表.name, 指纹: JSON.stringify(项),
      别称: 别称位 >= 0 && typeof 项[别称位] === 'string' ? String(项[别称位]).split(/[、,，\/\n]/).map(词 => 词.trim()).filter(词 => 词 && !其他称呼.has(词)) : [] }));
  });
}

// 调用前由界面检测插件的公开能力。旧版本不回退为整表导入。
export const 删除NPC数据库行 = async (API: NPC数据库API, 目标: NPC数据库行[], 有效: () => boolean): Promise<string> => {
  const 身份 = JSON.stringify(API.getTableHistoryContext());
  const 核对 = () => { if (!有效() || 身份 !== JSON.stringify(API.getTableHistoryContext())) throw Error('聊天或数据库来源已变化，已停止清理'); };
  let 数 = 0;
  for (const 项 of 目标) {
    核对();
    const 原 = API.exportTableAsJson();
    const 表们 = typeof 原 === 'string' ? JSON.parse(原) : 原;
    const 表 = 表们[项.表键] as 人物表;
    const 索引 = 表.content.findIndex((行, i) => i > 0 && JSON.stringify(行) === 项.指纹);
    if (索引 < 0) throw Error('人物档案已变化，未删除新的或被修改的档案');
    if (!await API.deleteRow(项.表名, 索引)) throw Error('数据库删除失败，部分旧档案可能仍在');
    数++;
  }
  核对();
  if (await API.refreshDataAndWorldbook() === false) throw Error('数据库索引刷新失败');
  核对();
  const 原 = API.exportTableAsJson(), 数据 = typeof 原 === 'string' ? JSON.parse(原) : 原;
  for (const 项 of 目标) if ((数据 as Record<string, 人物表>)[项.表键].content.some(行 => JSON.stringify(行) === 项.指纹)) throw Error('数据库仍有旧人物档案');
  return 数 ? `数据库档案已清理（${数}条），索引已刷新。` : '数据库没有该人物档案，索引已刷新。';
};
