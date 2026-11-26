import { 设施资源表, 读取设施派工, 写入设施派工, 设施人手比例 } from '../../共用/设施派工.ts'; // @inline

const 居民岗位 = ['采集', '狩猎', '守卫', '巡逻', '农夫', '工匠', '研究员', '医护'] as const;
type 居民岗位名 = typeof 居民岗位[number];

function 施工岗位(工程: 状态提示记录): 居民岗位名 | undefined {
  const 岗位 = 工程.投入岗位;
  if (!岗位 || 岗位 === '自动') return '工匠';
  return 居民岗位.includes(岗位) ? 岗位 : undefined;
}

function 结算聚落派工(聚: 状态提示记录) {
  const 派工 = 读取设施派工(聚);
  写入设施派工(派工);
  const 工作 = Object.entries(聚.建造队列 ?? {}).sort(([甲], [乙]) => 甲.localeCompare(乙, 'zh-Hans'));
  const 额度 = Object.fromEntries(居民岗位.map(岗 => [岗, Math.max(0, num(聚.分工?.[岗]))]));
  let 人口余额 = 派工.剩余;
  const 建造 = new Map<string, number>();
  const 缺口 = [...派工.设施].flatMap(([键, { 记录, 原人手, 人手, 上限 }]) => {
    const 差 = Math.min(原人手, 上限) - 人手;
    return 记录.状态 === '完好' && 差 > 0 ? [`${键}少 ${差} 人`] : [];
  });
  for (const [键, 项] of 工作) {
    if (!plain(项)) continue;
    const 需求 = Math.max(0, num(项.投入人手)), 岗位 = 施工岗位(项);
    const 实到 = 岗位 ? Math.min(需求, 额度[岗位], 人口余额) : 0;
    if (岗位) 额度[岗位] -= 实到;
    人口余额 -= 实到;
    建造.set(键, 实到);
    if (实到 < 需求) 缺口.push(`${键}少 ${需求 - 实到} 人`);
  }
  return { 设施: 派工.设施, 建造, 缺口 };
}

function 仓库可用量(s: 状态提示记录, 资: string) {
  return 聚落库存(s).reduce((和, [, 物]) => 和 + (资源归类(物) === 资 || 物.名称 === 资 ? num(物.数量, 0) : 0), 0);
}

function 扣施工材料(s: 状态提示记录, 材料: string) {
  const 分项 = 材料.split(/[,，;；、]/).map(列 => {
    const 匹配 = /^(.*?)\s*(?:[+＋]\s*|\s+)(\d+)\s*([\p{Script=Han}a-zA-Z]*)$/u.exec(列.trim())
      ?? /^([^+＋\d]+?)(\d+)\s*([\p{Script=Han}a-zA-Z]*)$/u.exec(列.trim());
    const 名 = 匹配?.[1].trim() ?? '', 数 = Number(匹配?.[2]), 单位 = 匹配?.[3] ?? '';
    return { 名, 数, 单位, 通用: 名 === '建材' || 名 === '通用建材' };
  });
  if (分项.some(({ 名, 数 }) => !名 || /[+＋]$/.test(名) || !Number.isSafeInteger(数) || 数 <= 0)) return '材料用量待确认';
  分项.sort((甲, 乙) => Number(甲.通用) - Number(乙.通用));
  for (const { 名, 数, 单位, 通用 } of 分项) {
    const 公共 = 聚落库存(s);
    const 指定键 = 公共.find(([键]) => 键 === 名);
    const 候选 = 通用 ? 公共.filter(([, 物]) => 资源归类(物) === '建材')
      : 指定键 ? [指定键] : 公共.filter(([, 物]) => 物.名称 === 名);
    const 正数 = 候选.filter(([, 物]) => num(物.数量) > 0);
    const 单位组 = new Set(正数.map(([, 物]) => 物.单位 ?? '份'));
    if (!单位 && 单位组.size > 1) return `${名}有多个库存单位，请标明施工单位`;
    const 可扣 = 正数.filter(([, 物]) => !单位 || (物.单位 ?? '份') === 单位);
    const 合计 = 可扣.reduce((和, [, 物]) => 和 + num(物.数量), 0);
    if (合计 < 数) {
      const 说明 = 单位 && [...单位组].some(库存单位 => 库存单位 !== 单位) ? '，其他库存单位待核对' : '';
      return `公共库存缺${名} ${数 - 合计}${单位}${说明}`;
    }
    let 余 = 数;
    for (const [键, 物] of 可扣) {
      const 扣 = Math.min(余, num(物.数量));
      物.数量 = num(物.数量) - 扣;
      余 -= 扣;
      if (!物.数量 && !键.startsWith('仓库_')) delete s.物资.库存[键];
      if (!余) break;
    }
  }
  return '';
}

function 登记施工(s: 状态提示记录, 前: 状态提示记录 | null, 报: string[]) {
  if (!前?.开局?.已完成 || !plain(s.聚落?.建造队列)) return;
  const 队列 = s.聚落.建造队列;
  const 已开工 = 前.聚落?.建造队列 ?? {};
  for (const [名, 项] of Object.entries(队列) as [string, 状态提示记录][]) {
    if (Object.hasOwn(已开工, 名)) {
      项.已进行天数 = 已开工[名].已进行天数 ?? 0;
      项.工期余量 = 已开工[名].工期余量 ?? 0;
      continue;
    }
    const 材料 = String(项.材料 ?? '').trim();
    if (材料 && 材料 !== '无') {
      const 暂算 = { ...s, 物资: { ...s.物资, 库存: clone(s.物资?.库存 ?? {}) } };
      const 缺项 = 扣施工材料(暂算, 材料);
      if (缺项) {
        报.push(`【施工未开工】${名}，${缺项}。`);
        delete 队列[名];
        continue;
      }
      ensure(s, ['物资']).库存 = 暂算.物资.库存;
    }
    项.已进行天数 = 0;
    项.工期余量 = 0;
  }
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

function 逐日建造(s: 状态提示记录, 人手: ReturnType<typeof 结算聚落派工>, 报: string[], 大事: string[]) {
  const 聚 = s.聚落;
  let 设施变更 = false;
  for (const [名, 项] of Object.entries(聚.建造队列 ?? {}) as [string, 状态提示记录][]) {
    if (!plain(项) || !(人手.建造.get(名) ?? 0)) continue;
    const 工期 = num(项.工期天数, 1);
    const 比例 = Math.min(1, (人手.建造.get(名) ?? 0) / Math.max(1, num(项.投入人手, 1)));
    const 进度 = Math.min(工期, num(项.已进行天数, 0) + num(项.工期余量, 0) + 比例);
    项.已进行天数 = Math.min(工期, Math.floor(进度 + 1e-8));
    项.工期余量 = Math.max(0, 进度 - 项.已进行天数);
    if (项.已进行天数 < 工期) continue;
    const 表 = 项.目标 === '特殊建筑' ? '特殊建筑' : '设施';
    const 名称 = typeof 项.目标名称 === 'string' && 项.目标名称.trim() ? 项.目标名称.trim() : 名;
    const 建筑 = ensure(聚, [表]), 原 = 建筑[名称], 升级 = 项.操作 === '升级';
    if (Boolean(原) !== 升级) {
      const 冲突 = `【施工待确认】${名称}${升级 ? '不存在，无法升级' : '已有同名建筑'}。`;
      if (!报.includes(冲突)) 报.push(冲突);
      continue;
    }
    const 配置 = plain(项.完工配置) ? 项.完工配置 : {};
    const 初始 = 表 === '设施'
      ? { 类型: 项.类型 || 名称, 等级: 1, 基础日产出: '', 日耗: '', 所需人手: 0, 投入人手: 0, 投入岗位: '自动' }
      : { 类型: 项.类型 || 名称, 等级: 1, 效果: '' };
    const 字段 = [...Object.keys(初始), '状态'];
    const 有效配置 = Object.fromEntries(Object.entries(配置).filter(([键, 值]) => 字段.includes(键)
      && (typeof 初始[键] === 'number' ? Number.isSafeInteger(值) && Number(值) >= 0 : typeof 值 === 'string')));
    建筑[名称] = { ...初始, ...原, ...有效配置, 等级: 升级 ? Math.max(num(原.等级, 1) + 1, num(有效配置.等级, 1)) : Math.max(1, num(有效配置.等级, 1)), 状态: '完好' };
    if (表 === '设施') 设施变更 = true;
    delete 聚.建造队列[名];
    报.push(`【竣工】${名称}${升级 ? '升级完成' : '建造完成'}，从明天起按新配置运行。`);
    大事.push(名称 + '竣工');
  }
  if (设施变更) 写入设施派工(读取设施派工(聚));
}
