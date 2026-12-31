import { 可用建筑能力 } from '../../共用/建筑能力.ts'; // @inline

const 遗物建筑动作 = ['鉴定入队', '取消鉴定', '遗物铸造'];
function 遗物建筑选项(s: 状态提示记录) {
  return Object.entries<状态提示记录>(s.物资?.库存 ?? {}).flatMap(([键, 物]) => {
    if (物.分类 !== '遗物' || !可用库存(物) || num(物.数量) < 1 ||
      !(是聚落库存(s, 键, 物) || 主角闲置物品(s, 键, 物))) return [];
    const 显 = 物品展示资料(物);
    return [{ 键, 名称: 物.名称 || 键, 阶位: 显.阶位, 品质: 显.品质, 特性: 显.特性, 已鉴定: !!物.已鉴定,
      重量: 物品重量克(物.重量) / 1000, 数量: 物.数量, 来源: 是聚落库存(s, 键, 物) ? '公共仓库' : '主角背包', 排队: 排队鉴定所(s, 键) }];
  });
}

function 校验遗物建筑(s: 状态提示记录, 操作: any) {
  if (!物资所在场景(s).在基地) throw Error('返回基地后才能操作遗物。');
  if (s.战斗?.结果 === '交战中') throw Error('战斗结束后才能操作。');
  const 所 = s.聚落?.建筑系统?.实例?.[操作.实例ID];
  const 能力 = 操作.类型 === '遗物铸造' ? '遗物铸造' : '遗物鉴定';
  if (!所 || 所.蓝图ID !== (操作.类型 === '遗物铸造' ? 'workshop' : 'identify')) throw Error('建筑类型不符。');
  if (操作.类型 !== '取消鉴定' && !可用建筑能力(s, 能力).some(项 => 项.ID === 操作.实例ID)) throw Error('建筑今日未正常运行，需满足当日派工和供给。');
  return 所;
}

function 拆出单件遗物(s: 状态提示记录, 键: string) {
  const 物 = 可操作物品(s, 键);
  if (物.分类 !== '遗物') throw Error('请选择遗物。');
  固定遗物资料(物);
  if (物.数量 === 1) return 键;
  const 单键 = `遗物-${crypto.randomUUID()}`;
  s.物资.库存[单键] = { ...clone(物), 数量: 1 };
  物.数量--;
  return 单键;
}

function 计算遗物建筑操作(s: 状态提示记录, 操作: any) {
  const 新 = clone(s), 所 = 校验遗物建筑(新, 操作);
  所.鉴定队列 ??= [];
  if (操作.类型 === '取消鉴定') {
    if (!所.鉴定队列.some(条 => 条.物品 === 操作.目标)) throw Error('该物品已经不在鉴定队列中。');
    所.鉴定队列 = 所.鉴定队列.filter(条 => 条.物品 !== 操作.目标);
    return { 成功: true, 新状态: 新, 事实: ['已取消鉴定，遗物留在公共仓库。'] };
  }
  if (操作.类型 === '鉴定入队') {
    if (!Array.isArray(操作.物品) || !操作.物品.length || new Set(操作.物品).size !== 操作.物品.length) throw Error('请选择不重复的遗物。');
    for (const 原键 of 操作.物品) {
      const 键 = 拆出单件遗物(新, 原键), 物 = 新.物资.库存[键];
      if (物.已鉴定) throw Error('已鉴定遗物不能再次排队。');
      物.归属 = '聚落'; 物.位置 = '仓库';
      所.鉴定队列.push({ 物品: 键, 提交日: 新.世界.天数 });
    }
    校验公共仓容(新);
    return { 成功: true, 新状态: 新, 事实: [`已按所选顺序加入${操作.物品.length}件遗物，每个运营日跨日鉴定一件，排队物品已入仓锁定。`] };
  }
  if (操作.类型 !== '遗物铸造' || !['武器', '防具', '饰品'].includes(操作.分类)) throw Error('铸造类型无效。');
  const 物 = 可操作物品(新, 操作.目标);
  if (物.分类 !== '遗物') throw Error('请选择遗物。');
  固定遗物资料(物);
  return { 成功: true, 新状态: 新, 事实: [`消耗一件${物.名称}铸造${操作.分类}，产物进入公共仓库。${物.已鉴定 ? `上限${物.阶位}阶·${物.品质}。` : '盲铸，实际属性揭晓前不可预览。'}`] };
}

function 预览遗物建筑(票据: any, 操作: any) {
  try { const 结果 = 计算遗物建筑操作(校验建筑票据(票据).s, 操作); return { 可执行: true, 说明: 结果.事实 }; }
  catch (error) { return { 可执行: false, 原因: (error as Error).message }; }
}

async function 提交遗物建筑(票据: any, 操作: any) {
  const { s } = 执行同步操作(() => 校验建筑票据(票据));
  let 结果 = 计算遗物建筑操作(s, 操作);
  if (操作.类型 === '遗物铸造') {
    const 物 = 结果.新状态.物资.库存[操作.目标];
    const 品质 = ['白', '绿', '蓝', '紫', '金', '彩'];
    const 允许品质 = 品质.slice(0, 品质.indexOf(物.品质) + 1);
    const 值 = await 请求物品函数('forge_relic_equipment', '根据遗物特性铸造指定类型装备，阶位品质不超过原料，说明不含额外数值技能',
      { 遗物: 物, 分类: 操作.分类 }, {
        name: { type: 'string', minLength: 1, maxLength: 100 }, tier: { type: 'integer', minimum: 1, maximum: 物.阶位 },
        quality: { type: 'string', enum: 允许品质 }, weight: { type: 'number', exclusiveMinimum: 0 },
        description: { type: 'string', minLength: 1, maxLength: 600 },
      });
    if (typeof 值.name !== 'string' || !值.name.trim() || 值.name.length > 100 ||
      typeof 值.description !== 'string' || !值.description.trim() || 值.description.length > 600 ||
      !Number.isInteger(值.tier) || 值.tier < 1 || 值.tier > 物.阶位 || !允许品质.includes(值.quality) ||
      typeof 值.weight !== 'number' || !Number.isFinite(值.weight) || 值.weight <= 0 || !Number.isSafeInteger(Math.round(值.weight * 1000))) throw Error('装备属性越界，未消耗遗物。');
    结果 = 计算遗物建筑操作(校验建筑票据(票据).s, 操作);
    const 新 = 结果.新状态, 单键 = 拆出单件遗物(新, 操作.目标);
    扣除转移物资(新, 单键, 1);
    const 装备 = { 名称: 修炼纯文本(值.name, 100), 分类: 操作.分类, 阶位: 值.tier, 品质: 值.quality,
      重量: 物品重量克(值.weight) / 1000, 说明: 修炼纯文本(值.description, 600), 数量: 1, 单位: '件', 耐久: 100, 归属: '聚落', 位置: '仓库' };
    if (!装备.名称 || !装备.说明) throw Error('装备名称或说明无效，未消耗遗物。');
    新.物资.库存[`铸造-${crypto.randomUUID()}`] = 装备;
    校验公共仓容(新);
    结果.事实 = [`铸造完成：${装备.名称}（${装备.阶位}阶·${装备.品质}·${装备.重量}kg），已存入公共仓库。${装备.说明}`];
  }
  return 执行同步操作(() => {
    const { mv } = 校验建筑票据(票据), 新 = 结果.新状态;
    const 系 = 新.聚落.建筑系统;
    系.操作记录 = [...(系.操作记录 ?? []), { 天数: 新.世界.天数, 路线: 新.全局.当前路线, 类型: 操作.类型, 事实: 结果.事实 }].slice(-100);
    保存物品操作(票据, mv, 新);
    return 结果;
  });
}
