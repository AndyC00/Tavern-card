export const 聚落条目分组 = { 聚落规矩: '规矩', 聚落流言: '流言' } as const;
export const 聚落标题上限 = 24;
export const 聚落正文上限 = 96;

export function 是聚落条目组(组: string): 组 is keyof typeof 聚落条目分组 {
  return Object.hasOwn(聚落条目分组, 组);
}

export function 是聚落条目键(键: string) {
  return /^[a-z][a-z0-9_-]{0,63}$/.test(键) && !['__proto__', 'constructor', 'prototype'].includes(键);
}
