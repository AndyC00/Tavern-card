import { 能力池初值, 能力池配对 } from './生存初值.ts'; // @inline

export const 一阶灵气上限 = 50;
export const 突破后上限 = (上限: number) => Math.ceil(上限 * 11 / 10);
export const 修炼技能来源 = '修炼突破';
export const 品级上限 = { F: 4, E: 5, D: 6, C: 7, B: 8, A: 9, S: 10, SS: 10, SSS: 10, 神阶: 11 } as const;

export function 开局阶位数值(阶位: number) {
  const 池 = { ...能力池初值 };
  for (let 阶 = 1; 阶 <= 阶位; 阶++) {
    for (const [当前, 上限] of 能力池配对) {
      池[当前] = 池[上限] = 阶 === 1 && 上限 === '灵气上限' ? 一阶灵气上限 : 突破后上限(池[上限]);
    }
  }
  return { 池, 五维: { 力量: 10, 智力: 10, 体质: 10 + 阶位, 精神: 10, 敏捷: 10 }, 修炼进度: 0 };
}

export function 发突破技能(人: Record<string, any>, 目标: number) {
  const 技能 = 人.实力.技能 ??= {};
  const 获得: string[] = [];
  const 异能 = [人.实力.主异能, ...Object.values(人.实力.副异能 ?? {})].filter(项 =>
    typeof 项?.名称 === 'string' && !['', '无', '未知', '待定'].includes(项.名称.trim()));
  for (const [序, 项] of 异能.entries()) {
    const 名 = `${项.名称}·${目标}阶技`;
    let 键 = 名;
    if (Object.hasOwn(技能, 键)) 键 += `（${序 + 1}）`;
    while (Object.hasOwn(技能, 键)) 键 += '·';
    技能[键] = { 类型: '异能招式', 所属异能: 项.名称, 技能阶位: 目标, 熟练度: '入门', 来源: 修炼技能来源 };
    获得.push(键);
  }
  return 获得;
}

export function 发开局技能(人: Record<string, any>) {
  for (let 阶 = 1; 阶 <= 人.实力.阶位; 阶++) 发突破技能(人, 阶);
}
