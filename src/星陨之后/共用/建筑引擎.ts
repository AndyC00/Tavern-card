// @inline-module
// @ts-nocheck
import { 建筑蓝图表, 获取建筑蓝图, 建筑等级配置, 建筑目录版本, 建筑资源规格 } from './建筑目录.ts'; // @inline
import { 是聚落库存 } from './库存.ts'; // @inline
const 建筑复制 = value => JSON.parse(JSON.stringify(value));
const 建筑整数 = value => Number.isSafeInteger(value) && value >= 0;
const 建筑工事名 = ['无', '简易路障', '木质围栏', '石墙', '城墙', '加固城墙'];
export function 初始化建筑系统(stat) {
  const 新状态 = 建筑复制(stat);
  新状态.聚落 ??= {};
  新状态.聚落.建筑系统 ??= {
    版本: 1,
    目录版本: 建筑目录版本,
    实例: {},
    工程: {},
    已解锁: [],
    环境: {},
    最后结算日: Number(stat.世界?.天数) || 0,
    序号: 0,
    回执: {},
    研究点: 0,
    待领产出: {},
  };
  return 新状态;
}
export function 读取建筑系统(stat) {
  return stat.聚落?.建筑系统 ? 建筑复制(stat.聚落.建筑系统) : null;
}
function 建筑仓库计数(stat) {
  const 数 = {};
  for (const [键, 物] of Object.entries(stat.物资?.库存 ?? {}))
    if (建筑公共物品(stat, 键, 物)) {
      const 单位 = 物.单位 ?? '份';
      if (['__proto__', 'constructor', 'prototype'].includes(单位)) continue;
      数[单位] = (数[单位] ?? 0) + 物.数量;
    }
  return 数;
}
export function 读取建筑仓储(stat) {
  const 系 = stat.聚落?.建筑系统,
    已用 = 建筑仓库计数(stat),
    容量 = {};
  const 扩容 = Object.values(系?.实例 ?? {})
    .filter(x => x.蓝图ID === 'warehouse' && x.状态 === '完好')
    .reduce((sum, x) => sum + (建筑等级配置('warehouse', x.等级)?.效果.周转容量 ?? 0), 0);
  const 待领 = Object.entries(系?.待领产出 ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, x]) => x)
    .filter(x => x.数量 > 0)
    .map(建筑复制);
  for (const 单位 of new Set(['份', '件', '枚', ...Object.keys(已用), ...待领.map(x => x.单位)])) {
    if (['__proto__', 'constructor', 'prototype'].includes(单位)) continue;
    容量[单位] = 200 + 扩容;
  }
  return { 容量, 已用, 待领 };
}
function 建筑容量入库(stat, 料, 暂存 = true) {
  const 仓 = 读取建筑仓储(stat),
    余量 = Math.max(0, (仓.容量[料.单位] ?? 200) - (仓.已用[料.单位] ?? 0)),
    实入 = Math.min(料.数量, 余量),
    溢出 = 料.数量 - 实入;
  if (实入 > 0) 建筑入料(stat, { ...料, 数量: 实入 });
  if (溢出 > 0 && 暂存) {
    const 系 = stat.聚落.建筑系统;
    系.待领产出 ??= {};
    const 键 = `${料.资源ID}_${料.阶位 ?? 0}_${料.单位}`;
    系.待领产出[键] ??= { ...料, 数量: 0 };
    系.待领产出[键].数量 += 溢出;
  }
  return { 实入, 溢出 };
}
function 建筑公共物品(stat, 键, 物) {
  return 是聚落库存(stat, 键, 物) && Number.isFinite(物.数量) && 物.数量 > 0;
}
function 建筑匹配材料(stat, 键, 物, 料) {
  if (!建筑公共物品(stat, 键, 物) || (物.单位 ?? '份') !== 料.单位) return false;
  if (料.阶位 !== undefined && Number(物.阶位) !== 料.阶位) return false;
  return (
    物.资源ID === 料.资源ID ||
    (料.资源ID === '晶核'
      ? 物.分类 === '晶核'
      : 物.名称 === 料.名称 ||
        (料.资源ID === '水' && 物.名称 === '净水') ||
        (料.资源ID === '食物' && 物.名称 === '存粮'))
  );
}
function 建筑扣料(stat, 材料) {
  const 库 = stat.物资?.库存 ?? {};
  for (const 料 of 材料) {
    let 余 = 料.数量;
    for (const [键, 物] of Object.entries(库).sort(([a], [b]) => a.localeCompare(b))) {
      if (!建筑匹配材料(stat, 键, 物, 料)) continue;
      const 扣 = Math.min(余, 物.数量);
      物.数量 -= 扣;
      余 -= 扣;
      if (!余) break;
    }
    if (余 > 0) return `缺少${料.名称}${余}${料.单位}${料.阶位 !== undefined ? `（${料.阶位}阶）` : ''}`;
  }
  return '';
}
function 建筑入料(stat, 料) {
  stat.物资 ??= {};
  stat.物资.库存 ??= {};
  const 库 = stat.物资.库存;
  const 原键 = `建筑_${料.资源ID}_${料.阶位 ?? 0}_${料.单位}`;
  let 键 = 原键, 序 = 0;
  // 名称、归属或位置可能被剧情变更：只复用仍是同一公共资源的条目。
  const 同一公共资源 = (候选键, 物) => 是聚落库存(stat, 候选键, 物)
    && 物.名称 === 料.名称 && (物.单位 ?? '份') === 料.单位
    && Number(物.阶位 ?? 0) === Number(料.阶位 ?? 0)
    && (物.资源ID === undefined || 物.资源ID === 料.资源ID)
    && Number.isFinite(物.数量) && 物.数量 >= 0;
  while (Object.hasOwn(库, 键) && !同一公共资源(键, 库[键])) 键 = `${原键}_${++序}`;
  if (!Object.hasOwn(库, 键))
    库[键] = {
      ...建筑资源规格(料.资源ID),
      名称: 料.名称,
      单位: 料.单位,
      阶位: 料.阶位 ?? 0,
      分类:
        料.资源ID === '食物'
          ? '食物'
          : 料.资源ID === '水'
            ? '饮水'
            : 料.资源ID === '药品'
              ? '药品'
              : 料.资源ID === '晶核'
                ? '晶核'
                : '材料',
      数量: 0,
      归属: '聚落',
      位置: '仓库',
      耐久: 100,
      重量: 0,
      品质: '无',
      说明: '建筑系统公共库存',
    };
  库[键].数量 += 料.数量;
}
function 建筑前置错误(stat, 系统, 蓝图) {
  if (蓝图.锁定原因) return 蓝图.锁定原因;
  for (const [ID, 级] of 蓝图.前置)
    if (!Object.values(系统.实例).some(x => x.蓝图ID === ID && x.等级 >= 级 && x.状态 === '完好'))
      return `需要${获取建筑蓝图(ID).名称} ${级}级`;
  if (
    蓝图.任选前置 &&
    !蓝图.任选前置.some(([ID, 级]) =>
      Object.values(系统.实例).some(x => x.蓝图ID === ID && x.等级 >= 级 && x.状态 === '完好'),
    )
  )
    return `需要${蓝图.任选前置.map(([ID, 级]) => `${获取建筑蓝图(ID).名称}${级}级`).join('或')}`;
  if (蓝图.技术 && !系统.已解锁.includes(蓝图.技术)) return `需要已验证技术或图纸：${蓝图.技术}`;
  if (蓝图.环境 && !系统.环境[蓝图.环境]) return `需要确认：${蓝图.环境}`;
  if (蓝图.最早天数 && (Number(stat.世界?.天数) || 0) < 蓝图.最早天数)
    return `尚未到达技术开放时间（第${蓝图.最早天数}天）`;
  return '';
}
export function 建筑可用劳动力(stat) {
  const 总人口 = Math.max(0, Math.floor(Number(stat.聚落?.总人口) || 0));
  const 独立岗位人数 = Object.entries(stat.聚落?.分工 ?? {})
    .filter(([键]) => 键 !== '空闲')
    .reduce((sum, [, 值]) => sum + Math.max(0, Math.floor(Number(值) || 0)), 0);
  return { 总人口, 独立岗位人数, 可用人数: Math.max(0, 总人口 - 独立岗位人数) };
}
export function 预览建筑操作(stat, 操作) {
  const 预览 = 建筑操作原始预览(stat, 操作),
    劳动力 = 建筑可用劳动力(stat),
    系 = stat.聚落?.建筑系统;
  const 运营已派人数 = Object.values(系?.实例 ?? {})
    .filter(x => x.状态 === '完好')
    .reduce((sum, x) => sum + Math.min(x.投入人手, 建筑等级配置(x.蓝图ID, x.等级)?.所需人手 ?? 0), 0);
  const 施工已派人数 = Object.values(系?.工程 ?? {})
    .filter(x => x.状态 === '施工中' && x.ID !== 操作?.工程ID)
    .reduce((sum, x) => sum + x.投入人数, 0);
  const 施工可用人数 = Math.max(0, 劳动力.可用人数 - 运营已派人数 - 施工已派人数);
  const 实到 = Math.min(预览.投入人数 ?? 0, 施工可用人数);
  return {
    ...预览,
    劳动力: { ...劳动力, 运营已派人数, 施工已派人数, 施工可用人数 },
    ...(['建造', '升级', '修缮'].includes(操作?.类型)
      ? { 预计实到人数: 实到, 预计天数: 实到 ? Math.ceil(预览.总人日 / 实到) : null }
      : {}),
  };
}
function 建筑操作原始预览(stat, 操作) {
  const 错 = 原因 => ({ 可执行: false, 原因, 材料: [], 总人日: 0, 最大施工人数: 0, 投入人数: 0, 预计天数: null });
  if (!操作 || typeof 操作 !== 'object') return 错('操作无效');
  if (
    操作.操作ID !== undefined &&
    (typeof 操作.操作ID !== 'string' ||
      !操作.操作ID ||
      操作.操作ID.length > 200 ||
      ['__proto__', 'constructor', 'prototype'].includes(操作.操作ID))
  )
    return 错('操作编号无效');
  const 系统 = 读取建筑系统(stat);
  if (!系统) return 错('请先确认旧档迁移或初始化基地');
  if (!stat.聚落?.名称 || stat.聚落.名称 === '无') return 错('尚无据点');
  const 实例 = 系统.实例[操作.实例ID],
    工程 = 系统.工程[操作.工程ID];
  const 类型 = 操作.类型,
    蓝图 = 获取建筑蓝图(
      ['建造', '批量派工', '批量施工派工'].includes(类型) ? 操作.蓝图ID : (实例?.蓝图ID ?? 工程?.蓝图ID),
    );
  if (类型 === '领取产出') {
    const 候选 = 读取建筑仓储(stat).待领.filter(
      x => (!操作.资源ID || x.资源ID === 操作.资源ID) && (!操作.单位 || x.单位 === 操作.单位),
    );
    if (!候选.length) return 错('没有符合条件的待领产出');
    const 暂 = 建筑复制(stat);
    let 可领 = 0;
    const 领取 = [];
    for (const 料 of 候选) {
      const r = 建筑容量入库(暂, 料, false);
      可领 += r.实入;
      领取.push({ ...料, 数量: r.实入 });
    }
    if (!可领) return 错('仓库已满，请先消耗库存或扩建公共仓');
    return { 可执行: true, 原因: '', 材料: [], 领取 };
  }
  if (!蓝图) return 错('未找到目录建筑');
  if (['批量派工', '批量施工派工'].includes(类型)) {
    const 列 = Object.values(类型 === '批量派工' ? 系统.实例 : 系统.工程).filter(x => x.蓝图ID === 蓝图.ID);
    if (!列.length) return 错('没有符合条件的建筑或工程');
    const 上限 = 列.reduce(
      (sum, x) => sum + (类型 === '批量派工' ? (建筑等级配置(x.蓝图ID, x.等级)?.所需人手 ?? 0) : x.最大施工人数),
      0,
    );
    if (!建筑整数(操作.人数) || 操作.人数 > 上限) return 错(`总派工人数须为0到${上限}的整数`);
    return { 可执行: true, 原因: '', 蓝图, 材料: [], 投入人数: 操作.人数, 最大施工人数: 上限, 影响数量: 列.length };
  }
  if (['建造', '升级', '修缮'].includes(类型)) {
    if (类型 !== '建造' && !实例) return 错('建筑不存在');
    const 数量 = 类型 === '建造' ? (操作.数量 ?? 1) : 1;
    if (!建筑整数(数量) || 数量 < 1 || 数量 > 10000) return 错('建设数量须为1到10000的整数');
    if (
      类型 === '建造' &&
      蓝图.唯一 &&
      (数量 !== 1 ||
        Object.values(系统.实例).some(x => x.蓝图ID === 蓝图.ID) ||
        Object.values(系统.工程).some(x => x.蓝图ID === 蓝图.ID))
    )
      return 错('此建筑每个据点限一座');
    if (实例 && Object.values(系统.工程).some(x => x.实例ID === 实例.ID)) return 错('该建筑已有工程');
    if (类型 === '升级' && 实例.状态 !== '完好') return 错('请先修缮损坏建筑');
    if (类型 === '修缮' && 实例.状态 === '完好' && (实例.耐久 ?? 100) >= 100) return 错('建筑无需修缮');
    const 等级 = 类型 === '建造' ? 1 : 类型 === '升级' ? 实例.等级 + 1 : 实例.等级;
    const 配置 = 建筑等级配置(蓝图.ID, 等级);
    if (!配置) return 错('已达到最大等级或等级无效');
    const 前置 = 建筑前置错误(stat, 系统, 蓝图);
    if (前置 && 类型 !== '修缮') return 错(前置);
    const 比例 = 类型 === '修缮' ? Math.max(0.1, (100 - Math.min(100, 实例.耐久 ?? 0)) / 100) : 1;
    const 材料 = 配置.材料.map(x => ({ ...x, 数量: Math.ceil(x.数量 * 比例) * 数量 }));
    const 总人日 = Math.ceil(配置.总人日 * 比例) * 数量,
      人数 = 操作.人数 ?? 配置.最大施工人数;
    if (!建筑整数(人数) || 人数 > 配置.最大施工人数 * 数量) return 错('施工人数超出上限或无效');
    const 缺 = 建筑扣料(建筑复制(stat), 材料);
    if (缺) return { ...错(缺), 蓝图, 配置, 材料, 总人日, 最大施工人数: 配置.最大施工人数 * 数量, 投入人数: 人数 };
    return {
      可执行: true,
      原因: '',
      蓝图,
      配置,
      材料,
      总人日,
      数量,
      最大施工人数: 配置.最大施工人数 * 数量,
      投入人数: 人数,
      预计天数: 人数 ? Math.ceil(总人日 / 人数) : null,
    };
  }
  if (类型 === '派工') {
    if (!实例) return 错('建筑不存在');
    const 配置 = 建筑等级配置(蓝图.ID, 实例.等级);
    if (!建筑整数(操作.人数) || 操作.人数 > 配置.所需人手) return 错('运营人数超出上限或无效');
    return { 可执行: true, 原因: '', 蓝图, 配置, 材料: [], 投入人数: 操作.人数 };
  }
  if (!工程) return 错('工程不存在');
  if (!['施工派工', '暂停', '复工', '取消', '调序'].includes(类型)) return 错('不支持的操作');
  if (类型 === '施工派工' && (!建筑整数(操作.人数) || 操作.人数 > 工程.最大施工人数))
    return 错('施工人数超出上限或无效');
  if (类型 === '调序' && (!建筑整数(操作.优先级) || 操作.优先级 > 100000)) return 错('优先级无效');
  const 退款 =
    类型 === '取消'
      ? 工程.已付材料.map(x => ({ ...x, 数量: Math.floor(x.数量 * Math.max(0, 1 - 工程.已完成人日 / 工程.总人日)) }))
      : [];
  return {
    可执行: true,
    原因: '',
    蓝图,
    材料: [],
    退款,
    总人日: 工程.总人日,
    最大施工人数: 工程.最大施工人数,
    投入人数: 操作.人数 ?? 工程.投入人数,
    预计天数: 工程.投入人数 ? Math.ceil((工程.总人日 - 工程.已完成人日) / 工程.投入人数) : null,
  };
}
export function 同步建筑镜像(stat) {
  return 建筑镜像(stat);
}
function 建筑镜像(stat) {
  const 系统 = stat.聚落.建筑系统,
    聚 = stat.聚落;
  聚.设施 ??= {};
  聚.特殊建筑 ??= {};
  聚.建造队列 = {};
  for (const [键, 项] of Object.entries(聚.设施)) if (项.建筑实例ID) delete 聚.设施[键];
  for (const [键, 项] of Object.entries(聚.特殊建筑)) if (项.建筑实例ID) delete 聚.特殊建筑[键];
  const 文 = 表 =>
    Object.entries(表)
      .map(([k, v]) => `${建筑资源规格(k).名称}+${v}`)
      .join('，');
  for (const 实例 of Object.values(系统.实例)) {
    const 蓝图 = 获取建筑蓝图(实例.蓝图ID),
      配 = 建筑等级配置(实例.蓝图ID, 实例.等级);
    if (!配) continue;
    if (蓝图.ID === 'wall') {
      聚.防御工事 = 建筑工事名[实例.等级];
      聚.工事耐久 = 实例.耐久;
      continue;
    }
    const 表 = 蓝图.池 === '特殊' ? 聚.特殊建筑 : 聚.设施;
    表[实例.ID] = {
      建筑实例ID: 实例.ID,
      蓝图ID: 蓝图.ID,
      名称: 实例.名称,
      类型: 蓝图.名称,
      等级: 实例.等级,
      状态: 实例.状态,
      效果: Object.entries(配.效果)
        .map(([k, v]) => `${k} ${v}`)
        .join('；'),
      基础日产出: 文(配.产出),
      日耗: 文(配.日耗),
      所需人手: 配.所需人手,
      投入人手: 实例.投入人手,
      投入岗位: '自动',
    };
  }
  for (const 工 of Object.values(系统.工程))
    聚.建造队列[工.ID] = {
      目标: 获取建筑蓝图(工.蓝图ID).池 === '特殊' ? '特殊建筑' : '设施',
      目标名称: 工.实例ID,
      类型: 获取建筑蓝图(工.蓝图ID).名称,
      操作: 工.类型,
      投入人手: 工.投入人数,
      投入岗位: '工匠',
      工期天数: 工.总人日,
      已进行天数: 工.已完成人日,
      工期余量: 0,
      材料: '脚本工程：已支付',
      工程ID: 工.ID,
    };
}
export function 提交建筑操作(stat, 操作) {
  const 系统 = 读取建筑系统(stat);
  if (操作?.操作ID && 系统?.回执 && Object.hasOwn(系统.回执, 操作.操作ID))
    return { 成功: true, 重复: true, 新状态: 建筑复制(stat), 事实: 系统.回执[操作.操作ID], 预览: null };
  const 预览 = 预览建筑操作(stat, 操作);
  if (!预览.可执行) return { 成功: false, 原因: 预览.原因, 新状态: 建筑复制(stat), 预览, 事实: [] };
  const 新状态 = 建筑复制(stat),
    系 = 新状态.聚落.建筑系统,
    类型 = 操作.类型,
    事实 = [];
  if (['建造', '升级', '修缮'].includes(类型)) {
    建筑扣料(新状态, 预览.材料);
    const 数量 = 预览.数量 ?? 1;
    // 单元各自有工单，保证部分竣工和取消均精确、不创造批量加速。
    let 剩人数 = 预览.投入人数;
    for (let i = 0; i < 数量; i++) {
      const ID = `工程-${++系.序号}`,
        实例ID = 类型 === '建造' ? `建筑-${系.序号}` : 操作.实例ID;
      const 上限 = 预览.配置.最大施工人数,
        人数 = Math.min(上限, 剩人数);
      剩人数 -= 人数;
      系.工程[ID] = {
        ID,
        实例ID,
        蓝图ID: 预览.蓝图.ID,
        类型,
        目标等级: 预览.配置.等级,
        总人日: 预览.总人日 / 数量,
        已完成人日: 0,
        投入人数: 人数,
        最大施工人数: 上限,
        状态: '施工中',
        优先级: 系.序号,
        已付材料: 预览.材料.map(x => ({ ...x, 数量: x.数量 / 数量 })),
        开工日: Number(stat.世界?.天数) || 0,
        目录版本: 建筑目录版本,
      };
    }
    事实.push(`${预览.蓝图.名称}：${类型}工程已登记，${预览.总人日}人日。`);
  } else if (类型 === '领取产出') {
    for (const [键, 料] of Object.entries(系.待领产出 ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
      if ((操作.资源ID && 料.资源ID !== 操作.资源ID) || (操作.单位 && 料.单位 !== 操作.单位)) continue;
      const { 实入 } = 建筑容量入库(新状态, 料, false);
      料.数量 -= 实入;
      if (实入) 事实.push(`已领取${料.名称}${实入}${料.单位}。`);
      if (料.数量 <= 0) delete 系.待领产出[键];
    }
  } else if (['批量派工', '批量施工派工'].includes(类型)) {
    const 列 = Object.values(类型 === '批量派工' ? 系.实例 : 系.工程)
      .filter(x => x.蓝图ID === 操作.蓝图ID)
      .sort((a, b) => a.ID.localeCompare(b.ID));
    let 余 = 操作.人数;
    for (const 项 of 列) {
      const 上限 = 类型 === '批量派工' ? 建筑等级配置(项.蓝图ID, 项.等级).所需人手 : 项.最大施工人数,
        人数 = Math.min(余, 上限);
      余 -= 人数;
      if (类型 === '批量派工') 项.投入人手 = 人数;
      else 项.投入人数 = 人数;
    }
    事实.push(`${预览.蓝图.名称} ${列.length}个单元已${类型}，合计${操作.人数}人。`);
  } else if (类型 === '派工') {
    系.实例[操作.实例ID].投入人手 = 操作.人数;
    事实.push(`运营派工已设为${操作.人数}人。`);
  } else {
    const 工 = 系.工程[操作.工程ID];
    if (类型 === '施工派工') 工.投入人数 = 操作.人数;
    if (类型 === '暂停') 工.状态 = '暂停';
    if (类型 === '复工') 工.状态 = '施工中';
    if (类型 === '调序') 工.优先级 = 操作.优先级;
    if (类型 === '取消') {
      for (const 料 of 预览.退款)
        if (料.数量) {
          const { 溢出 } = 建筑容量入库(新状态, 料);
          if (溢出) 事实.push(`退款${料.名称}${溢出}${料.单位}暂存待领，未损失。`);
        }
      delete 系.工程[工.ID];
    }
    事实.push(`工程${类型}已确认。`);
  }
  if (操作.操作ID) {
    系.回执[操作.操作ID] = 事实;
    const 键 = Object.keys(系.回执);
    for (const k of 键.slice(0, -200)) delete 系.回执[k];
  }
  建筑镜像(新状态);
  return { 成功: true, 原因: '', 新状态, 预览, 事实 };
}
function 建筑运营日(新状态, 日, 事实, 账 = {}) {
  const 系 = 新状态.聚落?.建筑系统;
  let 余额 = 建筑可用劳动力(新状态).可用人数;
  if (!系) return { 余额, 账 };
  const 记 = (ID, 项, n) => {
    账[ID] ??= { ...建筑资源规格(ID), 基础产出: 0, 产出: 0, 入库: 0, 待领: 0, 运行耗材: 0 };
    账[ID][项] += n;
  };
  const 民 = Number(新状态.聚落.民心) || 0,
    系数 = 民 >= 80 ? 1.2 : 民 >= 60 ? 1 : 民 >= 40 ? 0.9 : 民 >= 20 ? 0.75 : 0.5;
  const 顺序 = ID => (ID === 'fuel' ? 0 : ID === 'power' ? 1 : ID === 'rain' || ID === 'water' ? 2 : 3);
  for (const 实例 of Object.values(系.实例).sort(
    (a, b) => 顺序(a.蓝图ID) - 顺序(b.蓝图ID) || a.ID.localeCompare(b.ID),
  )) {
    const 配 = 建筑等级配置(实例.蓝图ID, 实例.等级);
    实例.运行日 = 日;
    实例.运行状态 = '损坏';
    实例.实际人手 = 0;
    if (!配 || 实例.状态 !== '完好') continue;
    for (const [ID, n] of Object.entries(配.产出)) 记(ID, '基础产出', n);
    const 实到 = Math.min(余额, 实例.投入人手, 配.所需人手);
    余额 -= 实到;
    实例.实际人手 = 实到;
    if (配.所需人手 && !实到) {
      实例.运行状态 = '缺员';
      事实.push(`${实例.名称}缺员停产。`);
      continue;
    }
    const 耗 = Object.entries(配.日耗).map(([ID, n]) => ({ ...建筑资源规格(ID), 数量: n }));
    const 暂 = { 物资: { ...(新状态.物资 ?? {}), 库存: 建筑复制(新状态.物资?.库存 ?? {}) } },
      缺 = 建筑扣料(暂, 耗);
    if (缺) {
      实例.运行状态 = '缺耗材';
      事实.push(`${实例.名称}停产：${缺}`);
      continue;
    }
    实例.运行状态 = '运行';
    新状态.物资 = 暂.物资;
    for (const 料 of 耗) {
      记(料.资源ID, '运行耗材', 料.数量);
      事实.push(`${实例.名称}运行消耗${料.名称}${料.数量}${料.单位}。`);
    }
    const 比 = 配.所需人手 ? 实到 / 配.所需人手 : 1;
    for (const [ID, n] of Object.entries(配.产出)) {
      const 量 = Math.floor(n * 比 * 系数);
      if (量) {
        const { 实入, 溢出 } = 建筑容量入库(新状态, { ...建筑资源规格(ID), 数量: 量 });
        记(ID, '产出', 量);
        记(ID, '入库', 实入);
        记(ID, '待领', 溢出);
        事实.push(
          `${实例.名称}产出${建筑资源规格(ID).名称}${量}${建筑资源规格(ID).单位}（入库${实入}${溢出 ? `，待领${溢出}` : ''}）。`,
        );
      }
    }
    if (配.效果.研究点) 系.研究点 += Math.floor(配.效果.研究点 * 比 * 系数);
  }
  return { 余额, 账 };
}
export function 预览建筑收支(stat, 居民口粮人数 = 0) {
  const 新状态 = 建筑复制(stat),
    事实 = [],
    账 = {},
    口粮人数 = Math.max(0, Math.floor(Number(居民口粮人数) || 0));
  建筑运营日(新状态, (Number(stat.世界?.天数) || 0) + 1, 事实, 账);
  for (const ID of ['食物', '水'])
    账[ID] ??= { ...建筑资源规格(ID), 基础产出: 0, 产出: 0, 入库: 0, 待领: 0, 运行耗材: 0 };
  const 资源 = Object.values(账)
    .sort((a, b) => a.资源ID.localeCompare(b.资源ID))
    .map(项 => {
      const 库存 = Object.values(stat.物资?.库存 ?? {})
        .filter(
          物 =>
            建筑匹配材料(物, 项) ||
            (建筑公共物品(物) &&
              (物.单位 ?? '份') === 项.单位 &&
              ((项.资源ID === '食物' && 物.分类 === '食物') || (项.资源ID === '水' && 物.分类 === '饮水'))),
        )
        .reduce((sum, 物) => sum + 物.数量, 0);
      const 居民消耗 = ['食物', '水'].includes(项.资源ID) ? 口粮人数 : 0,
        净额 = 项.入库 - 项.运行耗材 - 居民消耗;
      const 可撑天数 = 库存 + 净额 < 0 ? 0 : 净额 < 0 ? Math.floor(库存 / -净额) : null;
      return { ...项, 库存, 居民消耗, 净额, 可撑天数 };
    });
  const 粮水 = 资源.filter(x => ['食物', '水'].includes(x.资源ID) && x.可撑天数 !== null).map(x => x.可撑天数);
  const 床位 = Object.values(stat.聚落?.建筑系统?.实例 ?? {})
    .filter(x => x.状态 === '完好')
    .reduce((sum, x) => sum + (建筑等级配置(x.蓝图ID, x.等级)?.效果.床位 ?? 0), 0);
  return {
    资源,
    可撑天数: 粮水.length ? Math.min(...粮水) : null,
    口粮人数,
    劳动力: 建筑可用劳动力(stat),
    床位,
    仓储: 读取建筑仓储(stat),
    停产: 事实.filter(x => x.includes('停产')),
    事实,
    说明: '按当前人手、民心、供能与仓容估算；待领不算可用库存，未来施工、民心变化和断供可能改变收支。',
  };
}
export function 结算建筑日(stat, 日) {
  const 新状态 = 建筑复制(stat),
    系 = 新状态.聚落?.建筑系统,
    事实 = [];
  if (!系 || !建筑整数(日) || 日 <= 系.最后结算日) return { 新状态, 事实 };
  // 每次只允许下一日，避免调用方跳过中间居民消耗和攻城。
  if (日 !== 系.最后结算日 + 1) return { 新状态, 事实: ['建筑日结拒绝跳日：须逐日结算。'], 错误: '须逐日结算' };
  const 运营 = 建筑运营日(新状态, 日, 事实);
  let 余额 = 运营.余额;
  for (const 工 of Object.values(系.工程).sort((a, b) => a.优先级 - b.优先级 || a.ID.localeCompare(b.ID))) {
    if (工.状态 !== '施工中' || 日 <= 工.开工日) continue;
    const 实到 = Math.min(余额, 工.投入人数, 工.最大施工人数);
    余额 -= 实到;
    工.已完成人日 = Math.min(工.总人日, 工.已完成人日 + 实到);
    if (工.已完成人日 < 工.总人日) continue;
    const 原 = 系.实例[工.实例ID];
    if ((工.类型 === '建造' && 原) || (工.类型 !== '建造' && !原)) {
      工.状态 = '暂停';
      事实.push(`${工.ID}目标冲突，已暂停。`);
      continue;
    }
    系.实例[工.实例ID] = {
      ...(原 ?? {}),
      ID: 工.实例ID,
      蓝图ID: 工.蓝图ID,
      名称: 原?.名称 ?? 获取建筑蓝图(工.蓝图ID).名称,
      等级: 工.目标等级,
      状态: '完好',
      耐久: 100,
      投入人手: 原?.投入人手 ?? 0,
    };
    delete 系.工程[工.ID];
    事实.push(`${系.实例[工.实例ID].名称}${工.类型}竣工，明日起生效。`);
  }
  系.最后结算日 = 日;
  建筑镜像(新状态);
  return { 新状态, 事实, 收支账: 运营.账 };
}
function 建筑旧工程映射(stat, 键, 项) {
  const 名 = 项.目标名称 || 键;
  const 蓝图 = 建筑蓝图表.find(x => x.名称 === 项.类型 || x.名称 === 名);
  if (!蓝图 || 蓝图.锁定原因 || !['建造', '新建', '升级', undefined, ''].includes(项.操作)) return null;
  const 类型 = 项.操作 === '升级' ? '升级' : '建造';
  const 表 = 项.目标 === '特殊建筑' ? '特殊建筑' : '设施',
    原 = stat.聚落?.[表]?.[名];
  if ((类型 === '升级' && !原) || (类型 === '建造' && 原)) return null;
  const 目标等级 = 类型 === '升级' ? Number(原.等级) + 1 : 1,
    配 = 建筑等级配置(蓝图.ID, 目标等级);
  const 天 = Number(项.工期天数),
    进度 = Number(项.已进行天数 ?? 0) + Number(项.工期余量 ?? 0);
  if (!配 || !Number.isFinite(天) || 天 <= 0 || !Number.isFinite(进度) || 进度 < 0 || 进度 > 天) return null;
  const 材料 = String(项.材料 ?? '')
    .split(/[,，;；、]/)
    .map(段 => {
      const m = /^(建材|通用建材|燃料|电力|药品|标准机件)\s*(?:[+＋]\s*)?(\d+)\s*(份|件)?$/.exec(段.trim());
      if (!m || Number(m[2]) <= 0) return null;
      const ID = m[1] === '通用建材' ? '建材' : m[1] === '标准机件' ? '机件' : m[1],
        规格 = 建筑资源规格(ID);
      if (m[3] && m[3] !== 规格.单位) return null;
      return { ...规格, 数量: Number(m[2]) };
    });
  if (!材料.length || 材料.some(x => !x)) return null;
  return {
    蓝图ID: 蓝图.ID,
    名称: 名,
    类型,
    目标等级,
    总人日: 配.总人日,
    已完成人日: Math.min(配.总人日, Math.floor((配.总人日 * 进度) / 天)),
    最大施工人数: 配.最大施工人数,
    投入人数: Math.min(配.最大施工人数, Math.max(0, Math.floor(Number(项.投入人手) || 0))),
    已付材料: 材料,
  };
}
export function 预览建筑迁移(stat) {
  const 建筑 = [],
    工程 = [],
    警告 = [];
  if (stat.聚落?.建筑系统) return { 需要迁移: false, 建筑, 工程, 警告 };
  for (const 表 of ['设施', '特殊建筑'])
    for (const [键, 项] of Object.entries(stat.聚落?.[表] ?? {})) {
      const 蓝图 = 建筑蓝图表.find(
        x =>
          x.名称 === 项.类型 ||
          x.名称 === 键 ||
          (x.ID === 'hospital' && (项.类型 === '医院' || 键 === '医院')) ||
          (x.ID === 'teleport' && (项.类型 === '传送阵' || 键 === '传送阵')),
      );
      const 有效 = 蓝图 && Number.isSafeInteger(项.等级) && 项.等级 >= 1 && 项.等级 <= 蓝图.最大等级;
      建筑.push({ 键, 表, 蓝图ID: 有效 ? 蓝图.ID : null, 等级: 项.等级, 名称: 键 });
      if (!有效) 警告.push(`${键}无法自动匹配，保留旧设施且暂停自动运营。`);
    }
  for (const [键, 项] of Object.entries(stat.聚落?.建造队列 ?? {})) {
    const 映射 = 建筑旧工程映射(stat, 键, 项);
    工程.push({ 键, 原工程: 建筑复制(项), 映射 });
    if (!映射) 警告.push(`${键}为无法安全映射的旧工程，保留付款记录并冻结待确认，不重复扣款。`);
  }
  return { 需要迁移: true, 建筑, 工程, 警告 };
}
export function 迁移建筑旧档(stat) {
  const 预览 = 预览建筑迁移(stat);
  if (!预览.需要迁移) return { 成功: true, 新状态: 建筑复制(stat), 事实: [], 预览 };
  const 新状态 = 初始化建筑系统(stat),
    系 = 新状态.聚落.建筑系统;
  系.迁移备份 = 建筑复制({
    设施: stat.聚落?.设施 ?? {},
    特殊建筑: stat.聚落?.特殊建筑 ?? {},
    建造队列: stat.聚落?.建造队列 ?? {},
  });
  系.旧设施 = {};
  系.旧工程 = 建筑复制(stat.聚落?.建造队列 ?? {});
  for (const 项 of 预览.建筑) {
    const 原 = stat.聚落[项.表][项.键];
    if (!项.蓝图ID) {
      系.旧设施[`${项.表}/${项.键}`] = 建筑复制(原);
      continue;
    }
    const 蓝图 = 获取建筑蓝图(项.蓝图ID);
    if (蓝图.唯一 && Object.values(系.实例).some(x => x.蓝图ID === 蓝图.ID)) {
      系.旧设施[`${项.表}/${项.键}`] = 建筑复制(原);
      continue;
    }
    const ID = `建筑-${++系.序号}`,
      配 = 建筑等级配置(项.蓝图ID, 项.等级);
    系.实例[ID] = {
      ID,
      蓝图ID: 项.蓝图ID,
      名称: 项.名称,
      等级: 项.等级,
      状态: 原.状态 === '完好' ? '完好' : '损坏',
      耐久: 原.状态 === '完好' ? 100 : 0,
      投入人手: Math.min(配.所需人手, Math.max(0, Math.floor(Number(原.投入人手) || 0))),
    };
  }
  const 工事 = 建筑工事名.indexOf(stat.聚落?.防御工事);
  if (工事 > 0 && !Object.values(系.实例).some(x => x.蓝图ID === 'wall')) {
    const ID = `建筑-${++系.序号}`;
    系.实例[ID] = {
      ID,
      蓝图ID: 'wall',
      名称: '聚落工事',
      等级: 工事,
      状态: '完好',
      耐久: Math.max(0, Math.min(100, Number(stat.聚落.工事耐久) || 0)),
      投入人手: 0,
    };
  }
  for (const 旧 of 预览.工程) {
    const 映射 = 旧.映射;
    if (!映射) continue;
    const 目标 = Object.values(系.实例).find(x => x.名称 === 映射.名称 && x.蓝图ID === 映射.蓝图ID);
    if (映射.类型 === '升级' && !目标) continue;
    const 蓝图 = 获取建筑蓝图(映射.蓝图ID);
    if (
      映射.类型 === '建造' &&
      蓝图.唯一 &&
      (Object.values(系.实例).some(x => x.蓝图ID === 蓝图.ID) || Object.values(系.工程).some(x => x.蓝图ID === 蓝图.ID))
    )
      continue;
    if (目标 && Object.values(系.工程).some(x => x.实例ID === 目标.ID)) continue;
    const ID = `工程-${++系.序号}`,
      实例ID = 目标?.ID ?? `建筑-${系.序号}`;
    系.工程[ID] = {
      ...映射,
      ID,
      实例ID,
      状态: '施工中',
      优先级: 系.序号,
      开工日: Number(stat.世界?.天数) || 0,
      目录版本: 建筑目录版本,
      迁移来源: 旧.键,
    };
    delete 系.旧工程[旧.键];
  }
  // 旧数据完整留在备份，但不再混入可信目录运营。
  新状态.聚落.设施 = {};
  新状态.聚落.特殊建筑 = {};
  建筑镜像(新状态);
  return { 成功: true, 新状态, 事实: ['建筑系统迁移已确认。', ...预览.警告], 预览 };
}
