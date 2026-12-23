// @inline-module
import { 能力池初值, 能力池配对 } from './生存初值.ts'; // @inline

export const 一阶灵气上限 = 50;
export const 突破后上限 = (上限: number) => Math.ceil(上限 * 11 / 10);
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
