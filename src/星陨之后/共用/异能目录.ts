// @inline-module
// 轻量身份表：开局、编辑与技能投影只接受明确 ID 或完整匹配的标准别名。
export const 异能系别ID = ['fire', 'water', 'ice', 'thunder', 'wind', 'earth', 'all', 'space', 'time', 'mind', 'heal', 'body', 'desire'] as const;
export type 异能ID = typeof 异能系别ID[number];
export type 标准觉醒系名 = '火' | '水' | '冰' | '雷' | '风' | '土' | '全元素' | '空间' | '时间' | '精神' | '治愈' | '强化' | '欲';
type 异能定义 = { 系别ID: 异能ID; 名称: 标准觉醒系名; 系别: string; 小系: string; 别名: readonly string[] };
export type 标准异能 = { 系别ID: 异能ID | ''; 名称: string; 系别: string; 小系: string; 品级: string; 品级进度: number };

const 异能表: readonly 异能定义[] = [
  { 系别ID: 'fire', 名称: '火', 系别: '元素系', 小系: '火系', 别名: ['火系', '烈焰'] },
  { 系别ID: 'water', 名称: '水', 系别: '元素系', 小系: '水系', 别名: ['水系'] },
  { 系别ID: 'ice', 名称: '冰', 系别: '元素系', 小系: '冰系', 别名: ['冰系', '寒冰'] },
  { 系别ID: 'thunder', 名称: '雷', 系别: '元素系', 小系: '雷系', 别名: ['雷系'] },
  { 系别ID: 'wind', 名称: '风', 系别: '元素系', 小系: '风系', 别名: ['风系'] },
  { 系别ID: 'earth', 名称: '土', 系别: '元素系', 小系: '土系', 别名: ['土系'] },
  { 系别ID: 'all', 名称: '全元素', 系别: '元素系', 小系: '全元素', 别名: ['全元素系'] },
  { 系别ID: 'space', 名称: '空间', 系别: '空间系', 小系: '', 别名: ['空间系'] },
  { 系别ID: 'time', 名称: '时间', 系别: '时间系', 小系: '', 别名: ['时间系'] },
  { 系别ID: 'mind', 名称: '精神', 系别: '精神系', 小系: '', 别名: ['精神系'] },
  { 系别ID: 'heal', 名称: '治愈', 系别: '治愈系', 小系: '天使', 别名: ['治愈系', '天使'] },
  { 系别ID: 'body', 名称: '强化', 系别: '强化系', 小系: '肉身强化', 别名: ['强化系', '肉身强化'] },
  { 系别ID: 'desire', 名称: '欲', 系别: '欲系', 小系: '', 别名: ['欲系'] },
];
const 标准品级 = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', '神阶'];

export function 读取异能目录() {
  return 异能表.map(({ 别名, ...定义 }) => ({ ...定义 }));
}

export function 查找标准异能(输入: unknown) {
  if (typeof 输入 !== 'string') return;
  const 值 = 输入.normalize('NFKC').trim();
  const 定义 = 异能表.find(项 => 项.系别ID === 值 || 项.名称 === 值 || 项.别名.includes(值));
  if (定义) return { 系别ID: 定义.系别ID, 名称: 定义.名称, 系别: 定义.系别, 小系: 定义.小系 };
}

export function 异能编辑选项(允许欲系: boolean): string[] {
  return ['', ...异能系别ID.filter(ID => 允许欲系 || ID !== 'desire')];
}

export function 拥有欲系资格(原键: string, 名单: readonly string[], 身份版本 = 0): boolean {
  return ['陆知行', '季伯常'].includes(原键) && 名单.includes(原键) && 身份版本 === 0;
}

export function 规范异能(输入: Record<string, any>, 允许欲系 = false): 标准异能 | undefined {
  const 有ID = Object.hasOwn(输入, '系别ID');
  if (有ID && 输入.系别ID === '') return { 系别ID: '', 名称: '无', 系别: '', 小系: '', 品级: 'F', 品级进度: 0 };
  const 定义 = 有ID ? 异能表.find(项 => 项.系别ID === 输入.系别ID)
    : [输入.小系, 输入.名称, 输入.系别].map(查找标准异能).find(Boolean);
  if (!定义 || 定义.系别ID === 'desire' && !允许欲系) return;
  const 品级 = 输入.品级 ?? 'F', 品级进度 = 输入.品级进度 ?? 0;
  if (!标准品级.includes(品级) || 品级 === '神阶' && (定义.系别ID !== 'desire' || !允许欲系)) return;
  if (!Number.isFinite(品级进度) || 品级进度 < 0 || 品级进度 > 100) return;
  return { 系别ID: 定义.系别ID, 名称: 定义.名称, 系别: 定义.系别, 小系: 定义.小系, 品级, 品级进度 };
}
