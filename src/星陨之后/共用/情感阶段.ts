// 阶段只在本地计算，不保存到 MVU，也不发送给模型。
export function 情感阶段(值: number) {
  return Math.min(19, Math.max(0, Math.floor(值 / 5)));
}

export function 情感回落(当前: number, 最高: number) {
  return 情感阶段(当前) < 情感阶段(最高);
}

export function 隐藏情感数值(情: Record<string, any> = {}) {
  const { 爱意, 爱意历史最高, 堕落, 堕落历史最高, 堕落日, 堕落当日涨幅, 心上人, ...事实 } = 情;
  if (心上人) 事实.心上人 = Object.fromEntries(Object.entries<Record<string, any>>(心上人).map(([名, 项]) => {
    const { 爱意, 历史最高, ...关系 } = 项;
    return [名, 关系];
  }));
  return 事实;
}
