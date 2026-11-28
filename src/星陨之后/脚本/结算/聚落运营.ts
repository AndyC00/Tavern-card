import { 设施资源表, 读取设施派工, 写入设施派工, 设施人手比例 } from '../../共用/设施派工.ts'; // @inline

// 攻城伤亡也使用这份岗位顺序，不属于已移除的旧施工分配器。
const 居民岗位 = ['采集', '狩猎', '守卫', '巡逻', '农夫', '工匠', '研究员', '医护'] as const;

function 结算聚落派工(聚: 状态提示记录) {
  const 派工 = 读取设施派工(聚);
  写入设施派工(派工);
  const 缺口 = [...派工.设施].flatMap(([键, { 记录, 原人手, 人手, 上限 }]) => {
    const 差 = Math.min(原人手, 上限) - 人手;
    return 记录.状态 === '完好' && 差 > 0 ? [`${键}少 ${差} 人`] : [];
  });
  return { 设施: 派工.设施, 缺口 };
}

function 仓库可用量(s: 状态提示记录, 资: string) {
  return 聚落库存(s).reduce((和, [, 物]) => 和 + (资源归类(物) === 资 || 物.名称 === 资 ? num(物.数量, 0) : 0), 0);
}

function 设施日结(s: 状态提示记录, 民: number, 人手: ReturnType<typeof 结算聚落派工>, 停产: Set<string>) {
  const 设施 = [...人手.设施].flatMap(([键, { 记录, 人手, 上限, 产出 }]) => {
    if (记录.状态 !== '完好') return [];
    const 人手比例 = 设施人手比例(人手, 上限);
    if (人手比例 <= 0) { 停产.add(键 + '（缺员）'); return []; }
    return [{ 键, 人手比例, 产: 产出, 耗: 设施资源表(记录.日耗) }];
  }).sort((甲, 乙) => Number(Boolean(乙.产.get('电力')) && !乙.耗.get('电力')) - Number(Boolean(甲.产.get('电力')) && !甲.耗.get('电力'))
    || Number(Boolean(乙.产.get('水') || 乙.产.get('食物'))) - Number(Boolean(甲.产.get('水') || 甲.产.get('食物')))
    || 甲.键.localeCompare(乙.键, 'zh-Hans'));
  const 当日缺: Record<string, number> = {};
  const 记缺 = (资: string, 数: number) => { 当日缺[资] = (当日缺[资] ?? 0) + 数; };
  for (const { 键, 人手比例, 产, 耗 } of 设施) {
    const 缺资 = [...耗].flatMap(([资, 数]) => {
      const 存量 = 仓库可用量(s, 资);
      return 存量 < 数 ? [[资, 数 - 存量] as const] : [];
    });
    if (缺资.length) {
      停产.add(键 + '（缺' + 缺资.map(([资]) => 资).join('、') + '）');
      for (const [资, 数] of 缺资) 记缺(资, 数);
      continue;
    }
    for (const [资, 数] of 耗) 出库(s, 资, 数);
    for (const [资, 数] of 产) {
      const 实产 = Math.floor(数 * 人手比例 * 民心系数(民));
      if (实产 > 0) 入库(s, 资, 实产);
    }
  }
  return 当日缺;
}
