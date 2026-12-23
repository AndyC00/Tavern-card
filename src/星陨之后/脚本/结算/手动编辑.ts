import { 数值编辑规格, 数值编辑事件, 数值编辑服务名, 校验整数输入, 人口分组, 校验人口分组 } from '../../共用/数值编辑字段.ts'; // @inline
import { 读状态楼层, 读物资状态楼层, 末楼, 读快照变量, 写快照变量, 压缩快照档案, 恢复快照档案, 引用操作快照, 读操作楼引用, 读当前消息页, 读状态编辑票据, 快照正文指纹, 新版聊天可写, 校验新版聊天, 旧局停写提示 } from '../../共用/楼层快照.ts'; // @inline
import { 解析外貌, 取人物外貌 } from '../../共用/外貌资料.ts'; // @inline
import { 派工职业列表, 读取职业人口, 校验职业分工 } from '../../共用/职业.ts'; // @inline
import { 预览职业迁移 } from '../../共用/职业迁移.ts'; // @inline
import { 规范异能, 拥有欲系资格 } from '../../共用/异能目录.ts'; // @inline
import { 投影阶位资源 } from '../../共用/觉醒投影.ts'; // @inline
import type { 编辑字段, 编辑目标, 编辑会话, 编辑表单, 数值编辑服务, 状态编辑票据 } from '../../共用/数值编辑字段';

type 快照记录 = Record<string, any>;
type 编辑值 = string | number | boolean | string[] | undefined;
declare const plain: (值: unknown) => 值 is 快照记录;
declare const 年龄变量: string;
declare const 已确认年龄: () => Record<string, number>;
declare const 标准年龄: (值: unknown) => number;
declare const 汇总库存: (库存: Iterable<any>) => unknown;
declare const 是聚落库存: (状态: 快照记录, 键: string, 物品: any) => boolean;
declare const 派生人物: (人: 快照记录, 名: string, 天: number) => void;
declare const 派生世界: (状态: 快照记录) => void;
declare const 读取聚落人口: (当前: any, 待补全?: unknown) => { 总人口: number; 分项: unknown };
declare const 聚落类型: (基地: 快照记录) => string;
declare const 校验女性名分伴侣: typeof import('../../共用/名分伴侣').校验女性名分伴侣;
declare const 阶位修炼上限: (状态: 快照记录, 名: string) => number;

const 自有 = (对象: unknown, 键: string) =>
  对象 && typeof 对象 === 'object' && Object.hasOwn(对象, 键) ? (对象 as 快照记录)[键] : undefined;
const 路径值 = (根: unknown, 路径: string[]) => 路径.reduce(自有, 根);
function 写字段(根: 快照记录, 路径: string[], 值: Record<string, 编辑值>) {
  let 节点 = 根;
  for (const 键 of 路径) {
    const 子项 = 自有(节点, 键);
    if (子项 === undefined) 节点[键] = {};
    else if (!plain(子项)) throw Error('该记录的结构已变化，请重新打开。');
    节点 = 节点[键];
  }
  for (const [键, 内容] of Object.entries(值)) {
    if (内容 === undefined) delete 节点[键];
    else 节点[键] = 内容;
  }
}

const 录入文字 = (值: unknown) => Array.isArray(值) ? 值.join('\n') : typeof 值 === 'boolean' ? (值 ? '是' : '否') : String(值 ?? '');
function 输入值(键: string, 规则: 编辑字段, 输入: string): 编辑值 {
  if (typeof 输入 !== 'string') throw Error(`请填写${规则.名称}。`);
  const 值 = 输入.trim();
  if (规则.类型 === '整数') {
    if (规则.可空 && !值) return undefined;
    return 校验整数输入(规则, 值);
  }
  if (规则.类型 === '选项' && !规则.选项?.includes(值)) throw Error(`请选择有效的${规则.名称}。`);
  if (规则.字数上限 !== undefined && (!值 || 值.length > 规则.字数上限)) throw Error(`${规则.名称}须为 1–${规则.字数上限} 字。`);
  if (键 === '公开') return 值 === '是';
  if (规则.类型 === '清单') return 值.split(/\r?\n/).map(项 => 项.trim()).filter(Boolean);
  return 值;
}

function 读编辑内容(stat: 快照记录, 目标: 编辑目标) {
  const 标准异能 = ['主异能', '副异能'].includes(目标.组) && stat.全局.结构版本 === 2
    ? { 允许欲系: 拥有欲系资格(目标.键[0], stat.全局.欲系觉醒者,
      路径值(stat, ['记录', 'NPC删除记录', 目标.键[0], '身份版本'])) } : undefined;
  const 规格 = 数值编辑规格(目标.组, 目标.键, 目标.新建, 标准异能);
  if (!规格) throw Error('该字段无法编辑。');
  const { 路径, 必有 } = 规格;
  const 记录 = 路径值(stat, 路径);
  if (目标.新建 && 记录 !== undefined) throw Error('该条目已存在，请重新打开。');
  const 人物记录 = 路径[0] === '人物' ? 路径值(stat, 路径.slice(0, 2)) : null;
  const 人物 = plain(人物记录) ? 人物记录 : null;
  if (路径[0] === '人物' && (!人物 || 人物.状态 === '未出现')) throw Error('人物记录已变化。');
  if ((路径[0] === '聚落' || 路径[0] === '物资') && (!stat.聚落?.名称 || stat.聚落.名称 === '无')) throw Error('当前没有可编辑的基地。');
  const 外貌 = 目标.组 === '固有外貌' ? 取人物外貌(目标.键[0], 人物?.外在) : null;
  if (!外貌 && (必有 || 记录 !== undefined) && !plain(记录)) throw Error('该记录已变化。');
  const 异能 = 标准异能 ? 规范异能(记录 ?? {}, 标准异能.允许欲系) : undefined;
  if (目标.组 === '仓库数量') {
    if (stat.聚落?.建筑系统) throw Error('公共库存由可信日结与物资操作维护，请使用交易、搜刮领取或明确转移。');
    if (!物资所在场景(stat).在基地) throw Error('回到基地后可操作仓库。');
    if (!是聚落库存(stat, 目标.键[0], 记录)) throw Error('物品已不在公共库存中。');
  }
  const 未确认 = 目标.组 === '人口' && !读取聚落人口(记录, stat.开局?.待补全).分项;
  const 职业人口 = ['人口', '分工'].includes(目标.组) ? 读取职业人口(stat) : undefined;
  if (目标.组 === '分工' && 预览职业迁移(stat).需要迁移) throw Error('旧职业记录尚未确认迁移，请先到工程册预览并确认职业迁移。');
  const 分工总人口 = 目标.组 === '分工' ? 职业人口!.总人口 : undefined;
  const 分工女性已确认 = 目标.组 === '分工' ? 职业人口!.女性已确认 : undefined;
  const 分工女性人数 = 分工女性已确认 ? Number(stat.聚落.女性人数) : undefined;
  const 年龄 = 目标.组 === '年龄' ? 已确认年龄()[目标.键[0]] : undefined;
  const 字段 = Object.entries(规格.字段).map(([键, 规则]) => {
    const 原 = 自有(记录, 键);
    const 未知人数 = 未确认 && (键 === '男性人数' || 键 === '女性人数');
    const 值 = 标准异能 && 键 === '系别ID' ? 异能?.系别ID ?? ''
      : 标准异能 ? 原 : 外貌 ? 自有(外貌, 键) : 键 === '年龄' ? 标准年龄(年龄) || 标准年龄(原) || '' : 原;
    const 当前 = 未知人数 ? '' : 录入文字(值 ?? 规则.默认);
    return { 键, 规则, 当前, 原 };
  });
  const 原值 = JSON.stringify([
    人物?.状态, 人物 ? null : stat.聚落?.名称, 年龄, 外貌 ? 记录 : null, 分工总人口, 字段.map(f => [f.原, f.当前]),
    职业人口 ? [stat.聚落.总人口, stat.聚落.男性人数, stat.聚落.女性人数, 职业人口.女性已确认,
      stat.开局?.待补全, stat.聚落.分工, stat.聚落.建筑系统?.实例, stat.聚落.建筑系统?.工程] : null,
    标准异能 ? [记录, 标准异能.允许欲系, 路径值(stat, ['记录', 'NPC删除记录', 目标.键[0], '身份版本'])] : null,
  ]);
  return { 路径, 字段, 原值, 分工总人口, 分工女性人数, 分工女性已确认, 标准异能, 异能需纠错: 标准异能 && !异能 };
}

function 编辑中的消息(楼层: number) {
  校验新版聊天();
  const 楼 = 读状态楼层();
  const 票据 = 读状态编辑票据(楼层);
  if (楼?.选项.message_id !== 楼层 || !票据) throw Error('请从当前最新的状态楼层打开编辑。');
  return 票据;
}

function 校验编辑中的消息(票据: 状态编辑票据) {
  const 当前 = 编辑中的消息(票据.楼层);
  if (当前.聊天 !== 票据.聊天 || 当前.末楼 !== 票据.末楼 || 当前.页 !== 票据.页 || 当前.消息 !== 票据.消息) {
    throw Error('聊天、楼层或回复分支已变化，请重新操作。');
  }
}
function 打开手动编辑(目标: 编辑目标, 楼层: number): 编辑表单 {
  const 消息 = 编辑中的消息(楼层);
  const 条目 = 是聚落条目组(目标.组);
  目标 = 条目 && Array.isArray(目标.键) && 目标.键.length === 0
    ? { 组: 目标.组, 键: [`m-${crypto.randomUUID()}`], 新建: true }
    : { 组: 目标.组, 键: 目标.键 };
  const stat = 读快照变量({ type: 'message', message_id: 楼层 }).stat_data;
  校验预定义技能编辑(stat, 目标);
  const 内容 = 读编辑内容(stat, 目标);
  const 标识 = 条目 ? [] : 目标.键.filter((_, i) => 目标.组 !== '能力池' || i === 0);
  return {
    会话: { ...消息, 目标, 楼层, 原值: 内容.原值 },
    标题: 目标.组 === '校正时钟' ? '校正时钟（只修正日期和时间）'
      : [(目标.新建 ? '新增' : '编辑') + (目标.组 === '分工' ? '人员分工' : 目标.组), ...标识].join(' · '),
    字段: 内容.字段,
    分工总人口: 内容.分工总人口,
    分工女性人数: 内容.分工女性人数,
    分工女性已确认: 内容.分工女性已确认,
    可删除: 条目 && !目标.新建,
  };
}

function 校验组合(目标: 编辑目标, 值: Record<string, 编辑值>) {
  const { 组 } = 目标;
  if (组 === '能力池') {
    const [当前, 上限] = Object.values(值) as number[];
    if (当前 > 上限) throw Error('当前值不能超过上限。');
  }
  if (组 === '人口') {
    for (const 分组 of 人口分组) {
      const [甲, 乙] = 分组.字段;
      校验人口分组(值.总人口, 值[甲], 值[乙], 分组);
    }
  }
  if (组 === '基地资料' && (!值.名称 || 值.名称 === '无')) throw Error('请输入基地名称。');
  if (组 === '建造' && Number(值.已进行天数) > Number(值.工期天数)) throw Error('已进行天数不能超过工期。');
}

function 校验预定义技能编辑(stat: 快照记录, 目标: 编辑目标) {
  if (stat.全局?.结构版本 !== 2) return;
  if (['技能', '自定义能力'].includes(目标.组)) {
    throw Error('预定义觉醒版本由觉醒系、阶位和目录管理技能，不能录入、改写或删除。');
  }
}

function 校验编辑保留建筑派工(stat: 快照记录, 分工: Record<string, number>) {
  const 系统 = stat.聚落?.建筑系统;
  const 占用: Record<string, number> = Object.fromEntries(派工职业列表.map(名 => [名, 0]));
  for (const 条目 of [...Object.values(系统?.实例 ?? {}), ...Object.values(系统?.工程 ?? {})] as 快照记录[]) {
    if (!plain(条目?.职业派工)) continue;
    for (const [名, 值] of Object.entries(条目.职业派工)) {
      if (!(派工职业列表 as readonly string[]).includes(名)) throw Error('建筑存在尚未迁移的职业派工，请先在工程册确认迁移或释放。');
      if (!Number.isSafeInteger(值) || Number(值) < 0) throw Error('建筑职业派工记录异常，请先在工程册释放或修复。');
      占用[名] += Number(值);
    }
  }
  for (const 名 of 派工职业列表) if (占用[名] > (分工[名] ?? 0)) {
    throw Error(`${名}已有建筑/工程派工 ${占用[名]} 人，新人口池仅 ${分工[名] ?? 0} 人。请先在工程册释放职业派工，再保存。`);
  }
}

function 同步基地名称(stat: 快照记录, 新名: string) {
  const 旧名 = stat.聚落.名称 as string;
  // 沿用现有分类规则，先把仍以旧聚落名登记的公共物资固定到聚落归属。
  for (const [键, 物品] of Object.entries(stat.物资?.库存 ?? {})) {
    if (是聚落库存(stat, 键, 物品) && (物品 as 快照记录).归属 === 旧名) (物品 as 快照记录).归属 = '聚落';
  }
  const 改 = (地点: unknown) => typeof 地点 === 'string'
    && (地点 === 旧名 || ['·', '：', '-', '/', '—'].some(符 => 地点.startsWith(旧名 + 符)))
    ? 新名 + 地点.slice(旧名.length) : 地点;
  const 更新地点 = (记录: any, 字段: string) => {
    if (typeof 记录?.[字段] === 'string') 记录[字段] = 改(记录[字段]);
  };
  更新地点(stat.世界, '当前地点');
  for (const 人 of Object.values(stat.人物 ?? {})) {
    更新地点(人, '位置');
    更新地点((人 as 快照记录)?.暗线, '所在');
  }
  for (const 联系人 of Object.values(stat.通讯?.联系人 ?? {})) 更新地点(联系人, '所在');
}

function 手动派生(stat: 快照记录, 目标: 编辑目标, 新值: Record<string, 编辑值>, 路径: string[], 原身体?: string) {
  const { 组, 键 } = 目标;
  const 人 = 路径[0] === '人物' ? stat.人物[键[0]] : null;
  if (组 === '情感' && 新值.爱意 !== undefined) 人.情感.爱意历史最高 = Math.max(Number(人.情感.爱意历史最高) || 0, 人.情感.爱意);
  if (组 === '忠心' && 新值.忠心 !== undefined) 人.忠诚.忠心历史最高 = Math.max(Number(人.忠诚.忠心历史最高) || 0, 人.忠诚.忠心);
  if (组 === '心上人' && 新值.爱意 !== undefined) {
    const 对象 = 人.情感.心上人[键[1]];
    对象.历史最高 = Math.max(Number(对象.历史最高) || 0, 对象.爱意);
  }
  if (stat.开局?.已完成 && 读开局缺项(stat).length) {
    const 写入 = Object.entries(新值).map(([字段, 值]) => ({ 路径: [...路径, 字段], 值 }));
    核销开局缺项(stat, stat, 写入, false);
  }
  if (组 === '人口' || 组 === '工事') stat.聚落.类型 = 聚落类型(stat.聚落);
  if (组 === '仓库数量') stat.物资.资源汇总 = 汇总库存(Object.values(stat.物资.库存));
  if (组 === '校正时钟') {
    const 时钟 = 按分钟推进(stat.世界, 0);
    if (!时钟) throw Error('请输入有效的 24 小时时间，例如 08:00。');
    Object.assign(stat.世界, 时钟);
    const 记 = ensure(stat, ['记录', '结算']);
    记.上次结算天数 = Math.max(num(记.上次结算天数, -1), 时钟.天数);
    记.食水结算分钟 = Math.max(num(记.食水结算分钟, 0), 世界绝对分钟(时钟) ?? 0);
    记.报告天数 = 时钟.天数;
    记.报告 = '【时钟校正】只修正日期和时间。';
  }
  if (组 === '生存' || 组 === '人物资料' && 新值.身体 !== undefined) {
    const 临界 = 同步生存临界({ 人物: { [键[0]]: 人 } }, { 人物: { [键[0]]: { 身体: 原身体 } } });
    if (临界.报.length) {
      const 结算 = ensure(stat, ['记录', '结算']);
      结算.报告天数 = stat.世界.天数;
      结算.报告 = 临界.报.join('\n');
    }
    if (临界.大事.length) {
      const 记录 = ensure(stat, ['记录']);
      记录.最近事件 = [...(记录.最近事件 ?? []), `第${stat.世界.天数}天：${临界.大事.join('；')}`];
    }
  }
  if (['实力', '能力池', '生存', '主异能', '副异能', '伤势', '怀孕'].includes(组)) 派生人物(人, 键[0], Number(stat.世界?.天数 ?? 1));
  if (新值.阶位 !== undefined || 新值.身体 !== undefined || (组 === '人物资料' && 新值.状态 !== undefined)
    || (组 === '主异能' && 新值.品级 !== undefined)) 派生世界(stat);
}

function 保存手动编辑(会话: 编辑会话, 输入: Record<string, string>, 删除 = false) {
  if (window.parent.document.body.dataset.generating || Mvu.isDuringExtraAnalysis()) throw Error('请等当前回复和变量更新完成后再保存。');
  const { 目标, 楼层 } = 会话;
  if (['设施', '特殊建筑', '建造', '工事', '研究'].includes(目标.组)) throw Error('建筑与工事由工程册管理，请在基地建筑界面操作。');
  校验编辑中的消息(会话);
  const 选项 = { type: 'message', message_id: 楼层 } as const;
  const 变量 = 读快照变量(选项);
  const stat = 变量.stat_data;
  校验预定义技能编辑(stat, 目标);
  const 内容 = 读编辑内容(stat, 目标);
  if (内容.原值 !== 会话.原值) throw Error('字段已变化，请重新打开后编辑。');
  const 条目 = 是聚落条目组(目标.组);
  if (删除) {
    if (!条目 || 目标.新建) throw Error('该条目无法删除。');
    delete 路径值(stat, 内容.路径.slice(0, -1))[内容.路径.at(-1)!];
    写快照变量(变量, 选项);
    void eventEmit(数值编辑事件, 楼层).catch(error => console.warn('[星陨之后·编辑] 刷新事件失败', error));
    return;
  }
  if (条目) 内容.字段.forEach(f => 输入值(f.键, f.规则, 输入[f.键]));
  let 新异能;
  if (内容.标准异能) {
    if (Object.keys(输入).some(键 => !内容.字段.some(f => f.键 === 键)) || 内容.字段.some(f => !Object.hasOwn(输入, f.键))) {
      throw Error('标准异能仅可编辑觉醒系、品级和品级进度，请重新打开。');
    }
    const 标准输入 = Object.fromEntries(内容.字段.map(f => [f.键, 输入值(f.键, f.规则, 输入[f.键])]));
    if (内容.异能需纠错 && !标准输入.系别ID) throw Error('当前异能记录需纠错，请明确选择有效的觉醒系。');
    新异能 = 规范异能(标准输入, 内容.标准异能.允许欲系);
    if (!新异能 || 标准输入.品级 === '神阶' && (!内容.标准异能.允许欲系 || 标准输入.系别ID !== 'desire')) {
      throw Error('请选择有效的标准觉醒系和品级，神阶仅限已获准的欲系。');
    }
  }
  const 年龄需同步 = 目标.组 === '年龄' && (内容.字段[0].原 !== Number(输入.年龄)
    || 已确认年龄()[目标.键[0]] !== Number(输入.年龄));
  const 已改 = 内容.字段.filter(f => f.当前 !== 输入[f.键] || 年龄需同步);
  if (!已改.length && 内容.分工总人口 === undefined && !新异能) return;
  const 组合 = ['能力池', '人口', '基地资料', '建造'].includes(目标.组);
  if (组合) 校验组合(目标, Object.fromEntries(内容.字段.map(f => [f.键, 输入值(f.键, f.规则, 输入[f.键])])));
  const 新值: Record<string, 编辑值> = 新异能 ?? (内容.分工总人口 === undefined
    ? Object.fromEntries(已改.map(f => [f.键, 输入值(f.键, f.规则, 输入[f.键])]))
    : 校验职业分工(stat, Object.fromEntries(内容.字段.map(f => [f.键, 输入[f.键] ?? f.当前]))).分工);
  if (目标.组 === '情感' && 新值.名分伴侣 !== undefined) 新值.名分伴侣 = 校验女性名分伴侣(目标.键[0], 新值.名分伴侣);
  if (内容.分工总人口 !== undefined && Object.entries(新值).every(([键, 值]) => 自有(stat.聚落.分工, 键) === 值)) return;
  if (目标.组 === '人口' && !输入.男性人数.trim() && !输入.女性人数.trim()) {
    新值.男性人数 = undefined;
    新值.女性人数 = undefined;
  }
  if (目标.组 === '基地资料' && typeof 新值.名称 === 'string') 同步基地名称(stat, 新值.名称);
  if (目标.组 === '固有外貌') {
    const 外在 = stat.人物[目标.键[0]].外在 ??= {};
    if (plain(外在) && !plain(外在.固有外貌)) 外在.固有外貌 = 解析外貌(外在.固有外貌);
  }
  if (目标.组 === '人口') {
    // 人口表单显式填写完整男女计数即为本次确认；空白保持未知，不从旧记录猜测。
    const 候选人口 = { ...stat.聚落, ...新值 };
    const { 分工, 空闲 } = 校验职业分工(候选人口, stat.聚落.分工 ?? {});
    校验编辑保留建筑派工(stat, 分工);
    写字段(stat, ['聚落', '分工'], { 空闲 });
  }
  if (目标.组 === '分工') 校验编辑保留建筑派工(stat, 新值 as Record<string, number>);
  const 原身体 = 内容.路径[0] === '人物' ? stat.人物[目标.键[0]].身体 : undefined;
  const 原负重 = 背包负重(stat);
  const 原人 = 目标.组 === '实力' ? JSON.parse(JSON.stringify(stat.人物[目标.键[0]])) : undefined;
  if (原人) {
    const 原阶 = Number(原人.实力.阶位), 新阶 = Number(新值.阶位);
    if (原阶 === 0 && 新阶 > 0) throw Error('首次觉醒须在灵气冲击现场完成，不能手动跨入一阶。');
    if (新阶 > 原阶) {
      const 上限 = 阶位修炼上限(stat, 目标.键[0]);
      if (新阶 > 上限) throw Error(`当前世界与主异能品级最多允许 ${上限} 阶。`);
    }
  }
  if (目标.组 === '校正时钟') {
    if (时间分钟(新值.时间 ?? stat.世界.时间) === null) throw Error('请输入有效的 24 小时时间，例如 08:00。');
    const 结算 = ensure(stat, ['记录', '结算']);
    结算.食水结算分钟 = Math.max(num(结算.食水结算分钟, 0), 世界绝对分钟(stat.世界) ?? 0);
  }
  写字段(stat, 内容.路径, 新值);
  if (原人) 投影阶位资源(原人, stat.人物[目标.键[0]], 阶位修炼上限(stat, 目标.键[0]), 开局阶位数值);
  if (新异能) {
    const 异能 = 路径值(stat, 内容.路径);
    delete 异能.效果;
    delete 异能.熟练度;
  }
  手动派生(stat, 目标, 新值, 内容.路径, 原身体);
  维护离队超重警告(stat, 原负重, 楼层);
  const 聊天选项 = { type: 'chat' } as const;
  const 聊天原值 = 目标.组 === '年龄' ? getVariables(聊天选项) : null;
  if (聊天原值) {
    replaceVariables({ ...聊天原值, [年龄变量]: { ...聊天原值[年龄变量], [目标.键[0]]: 新值.年龄 } }, 聊天选项);
  }
  // getVariables 和 replaceVariables 在当前客户端同步绑定消息页，校验与写入之间不会切换分支。
  try {
    写快照变量(变量, 选项);
  } catch (error) {
    if (聊天原值) {
      try { replaceVariables(聊天原值, 聊天选项); }
      catch (回滚错误) { console.error('[星陨之后·编辑] 恢复年龄登记失败', 回滚错误); }
    }
    throw error;
  }
  void eventEmit(数值编辑事件, 楼层).catch(error => console.warn('[星陨之后·编辑] 刷新事件失败', error));
}

function 调设施人手() {
  throw Error('请在基地建筑界面的派工操作中调整人手。');
}

const 手动编辑服务: 数值编辑服务 = { 打开: 打开手动编辑, 保存: 保存手动编辑, 调设施人手 };
