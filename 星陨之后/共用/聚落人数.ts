type 人口分项 = { 男性人数: number; 女性人数: number };
type 人口输入 = Partial<Record<'总人口' | keyof 人口分项, unknown>>;

const 读聚落人数 = (值: unknown) => {
  if (typeof 值 !== 'number' && (typeof 值 !== 'string' || !值.trim())) return undefined;
  const 人数 = Number(值);
  return Number.isSafeInteger(人数) && 人数 >= 0 && 人数 <= 999999999 ? 人数 : undefined;
};

export function 待补全聚落人口(待补全: unknown) {
  return Array.isArray(待补全) && 待补全.some(项 => typeof 项 === 'string'
    && 项.startsWith('聚落：') && 项.includes('男女计数'));
}

export function 读取聚落人口(当前: 人口输入, 待补全?: unknown) {
  const 总人口 = 读聚落人数(当前.总人口);
  const 男性人数 = 读聚落人数(当前.男性人数), 女性人数 = 读聚落人数(当前.女性人数);
  const 分项 = 总人口 !== undefined && 男性人数 !== undefined && 女性人数 !== undefined
    && 男性人数 + 女性人数 === 总人口 && !待补全聚落人口(待补全)
    ? { 男性人数, 女性人数 } : null;
  return { 总人口: 总人口 ?? 0, 分项 };
}

export function 补全变动人口分项(当前: 人口输入, 上轮?: 人口输入, 上轮待补全?: unknown): 人口分项 | null {
  if (读取聚落人口(当前).分项 || !上轮) return null;
  const 上轮人数 = 读取聚落人口(上轮, 上轮待补全);
  const 旧 = 上轮人数.分项;
  const 总人口 = 读聚落人数(当前.总人口);
  if (!旧 || 上轮人数.总人口 === 0 || 总人口 === undefined) return null;
  const 男 = 读聚落人数(当前.男性人数), 女 = 读聚落人数(当前.女性人数);
  if (男 !== undefined && 男 <= 总人口 && 男 !== 旧.男性人数 && 女 === 旧.女性人数) {
    return { 男性人数: 男, 女性人数: 总人口 - 男 };
  }
  if (女 !== undefined && 女 <= 总人口 && 女 !== 旧.女性人数 && 男 === 旧.男性人数) {
    return { 男性人数: 总人口 - 女, 女性人数: 女 };
  }
  return null;
}
