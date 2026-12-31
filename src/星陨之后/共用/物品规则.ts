// @inline-module
export const 十分位 = (值: number) => Math.round(值 * 10) / 10;
export const 建材数量文本 = (值: number) => 十分位(值).toFixed(1);
export const 独立物品分类 = (分类: string) => ['武器', '防具', '饰品', '空间物品', '遗物'].includes(分类);
export const 空间负重克 = (品质: string) => [5, 5, 10, 20, 35, 55, 80][Math.max(0, ['无', '白', '绿', '蓝', '紫', '金', '彩'].indexOf(品质))] * 1000;
export const 分解建材数量 = (重量: number) => Math.max(0.1, 十分位(重量 * 0.1));

/** 仅在实际获得新物品时调用，原有遗物在第一次操作时补齐一次。 */
export function 固定遗物资料(物: any) {
  if (物.分类 !== '遗物') return 物;
  物.阶位 = Math.max(1, Math.min(11, Math.trunc(Number(物.阶位) || 1)));
  if (!['白', '绿', '蓝', '紫', '金', '彩'].includes(物.品质)) 物.品质 = '白';
  物.特性 ??= 物.说明 || '未记载';
  物.已鉴定 ??= false;
  return 物;
}

export function 物品展示资料(物: any) {
  if (物.分类 !== '遗物') return 物;
  if (物.已鉴定) return { ...物, 说明: [...new Set([物.说明, 物.特性].filter(Boolean))].join('；') };
  return { ...物, 阶位: 0, 品质: '无', 特性: '', 说明: '未鉴定遗物，阶位、品质与特性尚未揭示。' };
}

export function 排队鉴定所(s: any, 键: string): string | undefined {
  return Object.entries<any>(s.聚落?.建筑系统?.实例 ?? {}).find(([, 项]) =>
    项.蓝图ID === 'identify' && 项.鉴定队列?.some((条: any) => 条.物品 === 键))?.[0];
}

/** 由建筑逐日日结调用，运行状态已按当日派工及供给核准。 */
export function 结算遗物鉴定(s: any, 日: number, 事实: string[]) {
  for (const 所 of Object.values<any>(s.聚落.建筑系统.实例)) {
    if (所.蓝图ID !== 'identify' || 所.运行日 !== 日 || 所.运行状态 !== '运行' || 所.最后鉴定日 >= 日) continue;
    const 队列 = 所.鉴定队列 ?? [];
    // 无效队首只清理，不消耗当天的一个名额。
    while (队列.length) {
      const 条 = 队列[0], 物 = s.物资?.库存?.[条.物品];
      if (条.提交日 >= 日) break;
      if (!物 || 物.分类 !== '遗物' || 物.数量 !== 1 || 物.位置 !== '仓库' || 物.已鉴定) { 队列.shift(); continue; }
      固定遗物资料(物);
      物.已鉴定 = true;
      所.最后鉴定日 = 日;
      队列.shift();
      事实.push(`【遗物鉴定完成】${物.名称}：${物.阶位}阶·${物.品质}，${物.特性}。剩余${队列.length}件。`);
      break;
    }
  }
}
