// @inline-module
import { 获取建筑蓝图, 建筑等级配置 } from './建筑目录.ts'; // @inline
import { 是聚落库存, 随身位置 } from './库存.ts'; // @inline
import { 预览职业迁移 } from './职业迁移.ts'; // @inline
import { 建筑允许职业, 读取建筑职业账 } from './建筑派工.ts'; // @inline

const 建筑服务待迁移 = (s: any) => {
  const 系统 = s?.聚落?.建筑系统;
  return 系统?.版本 !== 2 || 预览职业迁移(s).需要迁移
    || [...Object.values<any>(系统.实例 ?? {}), ...Object.values<any>(系统.工程 ?? {})]
      .some(项 => !项 || 项.职业派工 === undefined);
};

const 建筑能力人员可用 = (s: any, 项: any) => {
  const 允许 = 建筑允许职业(项.蓝图ID), 当前 = 项.职业派工, 实际 = 项.实际职业人手;
  const 合法明细 = (表: any) => 表 && typeof 表 === 'object' && !Array.isArray(表)
    && Object.entries<any>(表).every(([职业, 人数]) => 允许.includes(职业) && Number.isSafeInteger(人数) && 人数 >= 0);
  if (!合法明细(当前) || !合法明细(实际)) return false;
  const 账 = 读取建筑职业账(s);
  let 可用人数 = 0;
  for (const [职业, 人数] of Object.entries<number>(当前)) {
    const 池 = 账.职业[职业];
    // 暂停、损坏、断供及施工岗位仍占人口池；不能把同一职业重复借给服务。
    if (人数 > 0 && (!池 || 池.运营占用 + 池.施工占用 > 池.总量)) return false;
    可用人数 += Math.min(人数, 实际[职业] ?? 0);
  }
  return 可用人数 > 0;
};

/** 只从可信目录和脚本实例取能力。显示名、兼容表的效果文本不能授予能力。 */
export function 可用建筑能力(s: any, 能力: string) {
  const 系统 = s?.聚落?.建筑系统;
  const 今日 = s?.世界?.天数;
  // v1 只供玩家预览迁移；兼容镜像和旧运行记录都不能授予能力。
  if (建筑服务待迁移(s) || !Number.isSafeInteger(今日) || 今日 < 1
    || !系统.实例 || typeof 系统.实例 !== 'object' || Array.isArray(系统.实例)) return [];
  return Object.entries<any>(系统.实例).flatMap(([ID, 项]) => {
    if (!项 || 项.状态 !== '完好') return [];
    // 日末竣工不提前领取次日能力；升级日沿用旧级，新建与修缮当日无效。
    const 等级 = Number.isSafeInteger(项.生效日) && 今日 < 项.生效日 ? 项.前等级 : 项.等级;
    if (!Number.isSafeInteger(等级) || 等级 < 1) return [];
    const 蓝图 = 获取建筑蓝图(项.蓝图ID), 配置 = 建筑等级配置(项.蓝图ID, 等级);
    const 数值 = 配置?.效果?.[能力];
    if (!蓝图 || 蓝图.锁定原因 || !配置 || typeof 数值 !== 'number' || 数值 <= 0) return [];
    // 需人员或运行耗材的设施必须已经在当天完成运营结算，不能仅因建成而免费供能。
    if ((配置.所需人手 > 0 || Object.keys(配置.日耗).length > 0)
      && (项.运行状态 !== '运行' || 项.运行日 !== 今日)) return [];
    // 当日运行记录是历史快照；释放/人口伤亡后不能靠旧记录继续提供服务。
    // 新职业上岗则须在新的运营日进入实际职业人手，不在此补发产出或扣料。
    if (配置.所需人手 > 0 && !建筑能力人员可用(s, 项)) return [];
    return [{ ID, 蓝图ID: 蓝图.ID, 名称: 项.名称 || 蓝图.名称, 等级, 数值 }];
  });
}

export const 建筑研究费用: Record<string, number> = Object.freeze({ 修炼室: 20, 灵田: 40, 灵能通信: 80, 塔图谱: 120 });

export function 建筑能力选项(s: any) {
  const 系统 = s?.聚落?.建筑系统 ?? {}, 库 = s?.物资?.库存 ?? {};
  const 绑定 = Array.isArray(系统.远端绑定) ? 系统.远端绑定.filter((x: unknown) => typeof x === 'string') : [];
  const 通信上限 = Math.max(0, ...可用建筑能力(s, '远端联系').map(项 => 项.数值));
  const 远端候选 = [...new Set(Object.values<any>(s?.通讯?.联系人 ?? {}).map(人 => 人?.所在)
    .filter(地 => typeof 地 === 'string' && 地 && !['未知', '无', '待定', s?.聚落?.名称].includes(地)))];
  const 鉴定 = Object.entries<any>(系统.隐藏遗物 ?? {}).flatMap(([键, 项]) => {
    const 物 = 库[键];
    return 物?.分类 === '遗物' && Number(物.数量) > 0 && 物.位置 !== '遗失'
      && (是聚落库存(s, 键, 物) || 随身位置(物.位置) && [s?.全局?.当前路线, '队伍'].includes(物.归属))
      && typeof 项?.资料 === 'string' && 项.资料.trim() && 项.来源回执 && !系统.已鉴定?.[键]
      ? [{ 键, 名称: 物.名称 || 键 }] : [];
  });
  const 锚点 = Object.entries<any>(系统.已激活锚点 ?? {}).flatMap(([ID, 项]) =>
    typeof 项?.地点 === 'string' && 项.地点 && 项.来源回执 ? [{ ID, 地点: 项.地点 }] : []);
  const 研究可用 = 可用建筑能力(s, '研究点').length > 0;
  const 研究选项 = Object.entries(建筑研究费用).map(([技术, 成本]) => {
    const 已解锁 = Array.isArray(系统.已解锁) && 系统.已解锁.includes(技术);
    const 原因 = 已解锁 ? '已经解锁' : !研究可用 ? '研究院尚未运行' : (系统.研究点 ?? 0) < 成本 ? `还差${成本 - (系统.研究点 ?? 0)}研究点` : '';
    return { 技术, 成本, 已解锁, 原因 };
  });
  return { 鉴定: 获取建筑蓝图('identify')?.锁定原因 ? [] : 鉴定,
    锚点: 获取建筑蓝图('teleport')?.锁定原因 ? [] : 锚点,
    绑定, 远端候选, 通信上限, 预警: 建筑威胁预警(s),
    研究点: 系统.研究点 ?? 0, 研究选项, 鉴定结果: 系统.已鉴定 ?? {} };
}

/** 候选资料由可信脚本登记，动作不得携带或重定义鉴定结果、锚点坐标。 */
export function 执行建筑能力(s: any, 操作: { 类型: string; 目标: string }, 环境: { 在基地: boolean }) {
  const 失败 = (原因: string) => ({ 成功: false, 原因 });
  if (!s?.开局?.已完成) return 失败('请先完成开局和建筑初始化。');
  if (建筑服务待迁移(s)) return 失败('请先确认职业与建筑派工迁移。');
  if (!环境.在基地) return 失败('请返回据点后使用建筑服务。');
  if (s.战斗?.结果 === '交战中') return 失败('交战中无法使用建筑服务。');
  if (!操作 || typeof 操作.目标 !== 'string' || !操作.目标) return 失败('请选择有效目标。');
  const 能力蓝图 = 操作.类型 === '鉴定' ? 'identify' : 操作.类型 === '传送' ? 'teleport' : '';
  const 锁定 = 能力蓝图 && 获取建筑蓝图(能力蓝图)?.锁定原因;
  if (锁定) return 失败(锁定);
  const 选项 = 建筑能力选项(s), 新状态 = JSON.parse(JSON.stringify(s)), 系统 = 新状态.聚落.建筑系统;
  let 事实 = '';
  if (操作.类型 === '研究') {
    const 项 = 选项.研究选项.find(项 => 项.技术 === 操作.目标);
    if (!项) return 失败('只能研究目录内的技术。');
    if (项.原因) return 失败(项.原因);
    if (!Number.isSafeInteger(系统.研究点) || 系统.研究点 < 项.成本) return 失败('研究点记录无效或不足。');
    系统.研究点 -= 项.成本;
    系统.已解锁 = [...(Array.isArray(系统.已解锁) ? 系统.已解锁 : []), 项.技术];
    事实 = `消耗${项.成本}研究点，已解锁「${项.技术}」。`;
  } else if (操作.类型 === '绑定远端') {
    if (!选项.远端候选.includes(操作.目标)) return 失败('只能绑定已知联系人的远端据点。');
    if (选项.绑定.includes(操作.目标)) return 失败('该远端据点已经绑定。');
    if (选项.绑定.length >= 选项.通信上限) return 失败('灵能塔当前可用联系数不足，请先解绑或升级。');
    系统.远端绑定 = [...选项.绑定, 操作.目标];
    事实 = `已绑定远端据点「${操作.目标}」。`;
  } else if (操作.类型 === '解绑远端') {
    if (!选项.绑定.includes(操作.目标)) return 失败('该据点未绑定。');
    系统.远端绑定 = 选项.绑定.filter(地 => 地 !== 操作.目标);
    事实 = `已解绑远端据点「${操作.目标}」。`;
  } else if (操作.类型 === '鉴定') {
    if (!选项.鉴定.some(项 => 项.键 === 操作.目标)) return 失败('没有可验证的未揭示遗物资料，或物品已不在手中。');
    const 上限 = Math.max(0, ...可用建筑能力(s, '鉴定名额').map(项 => 项.数值));
    const 今日 = s.世界?.天数;
    const 额度 = 系统.鉴定额度?.天数 === 今日 ? 系统.鉴定额度.已用 : 0;
    if (!Number.isSafeInteger(额度) || 额度 < 0 || 额度 >= 上限) return 失败('今日鉴定名额已用完，或鉴定所未运行。');
    const 项 = 系统.隐藏遗物[操作.目标];
    系统.已鉴定 ??= {};
    系统.已鉴定[操作.目标] = { 资料: 项.资料, 来源回执: 项.来源回执, 天数: 今日 };
    系统.鉴定额度 = { 天数: 今日, 已用: 额度 + 1 };
    事实 = `鉴定完成：${项.资料}`;
  } else if (操作.类型 === '传送') {
    const 上限 = Math.max(0, ...可用建筑能力(s, '锚点').map(项 => 项.数值));
    if (!上限) return 失败('残阵驿站尚未运行。');
    const 目标 = 选项.锚点.find(项 => 项.ID === 操作.目标);
    if (!目标) return 失败('目的地必须是已经激活的可信锚点。');
    if (选项.锚点.indexOf(目标) >= 上限) return 失败('目的地超过当前可维护锚点数量。');
    const 核 = Object.entries<any>(新状态.物资?.库存 ?? {}).find(([键, 物]) =>
      是聚落库存(新状态, 键, 物) && 物.分类 === '晶核' && 物.阶位 === 3 && 物.单位 === '枚'
      && Number.isSafeInteger(物.数量) && 物.数量 >= 1);
    if (!核) return 失败('公共仓库需要一枚三阶晶核。');
    核[1].数量 -= 1;
    // 宿主必须将此结果与10分钟时间结算、同场队伍移动原子提交，不得仅保存扣款。
    return { 成功: true, 新状态, 事实: `消耗一枚三阶晶核，传送至「${目标.地点}」，耗时10分钟。`,
      传送: { 地点: 目标.地点, 分钟: 10 } };
  } else return 失败('未知的建筑能力操作。');
  return { 成功: true, 新状态, 事实 };
}

/** 仅揭示已排定且在有效测候窗口内的事件，不生成、提前或改变任何攻城。 */
export function 建筑威胁预警(s: any) {
  const 窗口 = Math.max(0, ...可用建筑能力(s, '预警天数').map(项 => 项.数值));
  const 今日 = Number(s?.世界?.天数), 攻城 = s?.聚落?.攻城;
  if (!窗口 || !Number.isSafeInteger(今日) || !攻城) return [];
  return [['兽潮', 攻城.下次兽潮日], ['丧尸潮', 攻城.下次丧尸潮日]].flatMap(([类型, 日期]) => {
    const 天数 = Number(日期);
    return Number.isSafeInteger(天数) && 天数 >= 今日 && 天数 - 今日 <= 窗口
      ? [{ 类型, 天数, 剩余天数: 天数 - 今日 }] : [];
  });
}
