import { 处理AI基地开局 } from '../../共用/AI基地开局.ts'; // @inline
import { 核料总量, 建筑扣料, 读取建筑系统, 预览建筑操作, 预览建筑决策, 提交建筑操作, 预览建筑迁移, 迁移建筑旧档, 结算建筑日, 登记建筑居民日账, 结算建筑民心, 预览建筑收支, 读取建筑仓储, 建筑可用劳动力, 同步建筑镜像, 预测建筑工期 } from '../../共用/建筑引擎.ts'; // @inline
import { 预览建筑开局, 确认建筑开局 } from '../../共用/建筑开局.ts'; // @inline
import { 建筑能力选项, 执行建筑能力 } from '../../共用/建筑能力.ts'; // @inline
import { 建筑资源规格, 建筑蓝图表, 建筑目录版本 } from '../../共用/建筑目录.ts'; // @inline

// 建筑确认不发聊天消息、不触发生成；沿用已有楼层/分支票据和同步写锁。
const 建筑服务名 = '星陨之后_建筑';
const 建筑预测线程源码 = ''; // @base-worker
let 建筑预测线程: Worker | undefined, 建筑预测序号 = 0;
let 建筑查看缓存: { 签名: string; 结果: any; 重试时间?: number } | undefined;
const 建筑预测等待 = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
function 释放建筑预测线程() {
  建筑预测线程?.terminate(); 建筑预测线程 = undefined;
  for (const 等待 of 建筑预测等待.values()) { clearTimeout(等待.timer); 等待.reject(Error('建筑预测已中止，请重新核算。')); }
  建筑预测等待.clear();
}
function 异步建筑预测(s: any, 操作: any, 人口: number): Promise<any> {
  // Raw-source harnesses do not embed the worker. Packed production always does.
  if (!建筑预测线程源码 || typeof Worker === 'undefined') return Promise.resolve(预览建筑决策(s, 操作, 人口));
  if (!建筑预测线程) {
    const 链接 = URL.createObjectURL(new Blob([建筑预测线程源码], { type: 'text/javascript' }));
    try { 建筑预测线程 = new Worker(链接); $(window).one('pagehide', 释放建筑预测线程); } finally { URL.revokeObjectURL(链接); }
    建筑预测线程.onmessage = e => {
      const 等待 = 建筑预测等待.get(e.data.id); if (!等待) return;
      clearTimeout(等待.timer); 建筑预测等待.delete(e.data.id);
      if (e.data.error) 等待.reject(Error(e.data.error)); else 等待.resolve(e.data.result);
    };
    建筑预测线程.onerror = event => { console.warn('[星陨之后·建筑] 预测线程异常', event.message); event.preventDefault(); 释放建筑预测线程(); };
    建筑预测线程.onmessageerror = () => 释放建筑预测线程();
  }
  return new Promise((resolve, reject) => {
    const id = ++建筑预测序号, timer = setTimeout(释放建筑预测线程, 60000);
    建筑预测等待.set(id, { resolve, reject, timer });
    try { 建筑预测线程!.postMessage({ id, state: s, action: 操作, population: 人口 }); }
    catch (error) { clearTimeout(timer); 建筑预测等待.delete(id); reject(error); }
  });
}
function 建筑操作限制(s: 状态提示记录) {
  return !s?.开局?.已完成 ? '请先完成开局。'
    : !s.聚落?.名称 || s.聚落.名称 === '无' ? '建立据点后才能签发工程单。'
    : 脚本繁忙原因();
}
function 工匠坊修复清单(s: 状态提示记录) {
  const 交战 = s.战斗?.结果 === '交战中';
  const 队伍 = [当前主角(s), ...读取参战队友(s, 交战 ? s.战斗.对手.人物键 : '').map(人 => 人.人物键)];
  const 库存: Record<string, 装备库存项> = s.物资.库存;
  const 穿戴 = new Map(队伍.flatMap(名 => 读取装备槽(s.人物[名], 名, 库存)
    .map(({ 键, 槽位 }) => [键, { 名, 槽位 }] as const)));
  const 建材 = 核料总量(s, 建筑资源规格('建材'));
  const 清单 = Object.entries(库存).flatMap(([键, 物]) => {
    if (!物品装备分类(物.分类) || 物.分类 === '空间物品' || !装备件数(物) || 装备耐久(物) === 100) return [];
    const 已装 = 穿戴.get(键);
    const 来源 = 已装 ? 已装.名 + ' · ' + 已装.槽位 : 主角闲置物品(s, 键, 物) ? '背包' : 是聚落库存(s, 键, 物) ? '仓库' : '';
    if (!来源) return [];
    const 每份 = 20 - 2 * 装备品质档(物);
    const 修满 = Math.ceil((100 - 装备耐久(物)) / 每份);
    return [{ ...装备显示(键, 物), 分类: 物.分类, 来源, 已装, 每份, 修满, 上限: Math.min(修满, Math.floor(建材)) }];
  });
  const 禁用 = 交战 ? '战斗中无法修复。' : !物资所在场景(s).在基地 ? '请回到基地后修复。'
    : !可用建筑能力(s, '遗物铸造').length ? '工匠坊今日未正常运营，请检查派工与供给。' : '';
  return { 清单, 建材, 禁用 };
}

function 计算耐久修复(s: 状态提示记录, 操作: { 目标: string; 份数: number }) {
  const { 清单, 禁用 } = 工匠坊修复清单(s);
  if (禁用) throw Error(禁用);
  const 项 = 清单.find(物 => 物.键 === 操作.目标);
  if (!项) throw Error('装备已满耐久或不在可修复范围。');
  const 数量 = 操作.份数;
  if (!Number.isSafeInteger(数量) || 数量 < 1 || 数量 > 项.上限) throw Error('建材不足或份数超出修复范围。');
  const 新状态 = clone(s);
  const 缺 = 建筑扣料(新状态, [{ ...建筑资源规格('建材'), 数量 }]);
  if (缺) throw Error(缺);
  const 库存 = 新状态.物资.库存;
  const 键 = 单件装备(库存, 项.键, 库存[项.键]);
  if (项.已装) {
    const 装备 = 新状态.人物[项.已装.名].装备;
    for (const 槽 of 装备槽位) if (装备[槽] === 项.键) 装备[槽] = '无';
    装备[项.已装.槽位] = 键;
    库存[键].位置 = '已装备';
  }
  const 修后 = Math.min(100, 项.耐久 + 数量 * 项.每份);
  库存[键].耐久 = 修后;
  新状态.物资.资源汇总 = 汇总库存(Object.values(库存));
  const 事实 = [`${项.名称}（${项.来源}）耐久 ${项.耐久} → ${修后}，消耗可用建材 ${数量} 份。`];
  return { 成功: true, 新状态, 事实 };
}

function 查看建筑(s: 状态提示记录, 楼层: number) {
  const 档案 = 读物资操作档案(楼层);
  s = 档案?.s ?? s;
  const 只读原因 = !档案 ? '历史楼层仅供查看，请在最新回复操作。' : 建筑操作限制(s);
  const 状态签名 = JSON.stringify(s), 上下文 = { 聊天: SillyTavern.getCurrentChatId(), 楼层, 页: 读当前消息页(楼层)?.swipe_id ?? 0 };
  const 查看签名 = JSON.stringify([上下文, 档案?.票据, 只读原因, 状态签名]);
  if (建筑查看缓存?.签名 === 查看签名 && (!建筑查看缓存.重试时间 || Date.now() < 建筑查看缓存.重试时间)) return 建筑查看缓存.结果;
  const 基础 = 预览建筑开局(s, '基础'), 空白 = 预览建筑开局(s, '空白');
  const 可初始化 = 基础.可执行 || 空白.可执行;
  const 后台预测 = !!建筑预测线程源码 && typeof Worker !== 'undefined' && !!读取建筑系统(s);
  const 收支 = !后台预测 && 读取建筑系统(s) ? 预览建筑收支(s, 公共口粮人数(s)) : undefined;
  const 结果 = { 票据: !只读原因 ? { ...档案!.票据, 建筑状态签名: 状态签名, 建筑报价版本: 建筑目录版本 } : undefined,
    状态: s, 耐久修复: Object.values<any>(s.聚落?.建筑系统?.实例 ?? {}).some(项 => 项.蓝图ID === 'workshop')
      ? 工匠坊修复清单(s) : undefined, 遗物: 遗物建筑选项(s), 设施运行预测: 收支?.设施运行预测,
    上下文,
    只读原因, 系统: 读取建筑系统(s), 迁移: 可初始化 ? { 需要迁移: false } : 预览建筑迁移(s),
    开局: { 可初始化, 需确认: 可初始化, 基础, 空白 }, 能力: 建筑能力选项(s),
    预测中: 后台预测,
    工期: 后台预测 ? {} : 预测建筑工期(s),
    蓝图状态: Object.fromEntries(建筑蓝图表.map(x => [x.ID, 预览建筑操作(s, { 类型: '建造', 蓝图ID: x.ID, 人数: 0 })])),
    收支,
    仓储: 读取建筑系统(s) ? 读取建筑仓储(s) : undefined,
    劳动力: 预览建筑操作(s, { 类型: '建造', 蓝图ID: 'rain', 人数: 0 }).劳动力 ?? 建筑可用劳动力(s) };
  建筑查看缓存 = { 签名: 查看签名, 结果 };
  if (后台预测) 异步建筑预测(s, { 类型: '__总览预测' }, 公共口粮人数(s)).then(预测 => {
    if (建筑查看缓存?.签名 !== 查看签名) return;
    建筑查看缓存.结果 = { ...结果, ...预测, 设施运行预测: 预测.收支?.设施运行预测, 预测中: false };
    通知底栏刷新(楼层);
  }).catch(error => {
    if (建筑查看缓存?.签名 !== 查看签名) return;
    console.warn('[星陨之后·建筑] 总览预测失败', error);
    建筑查看缓存.重试时间 = Date.now() + 10000;
    建筑查看缓存.结果 = { ...结果, 预测中: false, 预测错误: '收支预测暂不可用；请稍后重新打开基地重试。' };
    通知底栏刷新(楼层);
  });
  return 结果;
}
function 校验建筑票据(票据: 物资操作票据 & { 建筑状态签名: string; 建筑报价版本: number }) {
  const { 建筑状态签名, 建筑报价版本, ...位置票据 } = 票据;
  if (建筑报价版本 !== 建筑目录版本) throw Error('建筑报价版本已变化，请重新预览后确认。');
  const 档案 = 校验物资操作档案(位置票据);
  if (JSON.stringify(档案.s) !== 票据.建筑状态签名) throw Error('状态已变化，请重新查看报价后确认。');
  const 原因 = 建筑操作限制(档案.s);
  if (原因) throw Error(原因);
  return 档案;
}
function 预览建筑(票据: Parameters<typeof 校验建筑票据>[0], 操作: any) {
  const { s } = 校验建筑票据(票据);
  if (操作?.类型 === '耐久修复') return { 可执行: true, 说明: 计算耐久修复(s, 操作).事实 };
  if (遗物建筑动作.includes(操作?.类型)) return 预览遗物建筑(票据, 操作);
  if (操作?.类型 === '初始化') return 预览建筑开局(s, 操作.方案);
  if (操作?.类型 === '迁移') {
    const 迁移 = 预览建筑迁移(s, 操作);
    const 结果 = 迁移.需要迁移 ? 迁移建筑旧档(s, 操作) : undefined;
    return { 可执行: Boolean(迁移.需要迁移 && 结果?.成功), 原因: 结果?.原因, 迁移,
      说明: [...(迁移.警告 ?? []), ...(结果?.事实 ?? []), ...(结果?.原因 ? [结果.原因] : []), '保留旧档备份及可识别工程的已付材料；不会重复扣款。'] };
  }
  if (['研究', '绑定远端', '解绑远端', '鉴定', '传送'].includes(操作?.类型)) {
    const 结果 = 计算建筑能力操作(s, 操作);
    return { 可执行: 结果.成功, 原因: 结果.原因, 说明: 结果.事实 ? [结果.事实] : [] };
  }
  return 异步建筑预测(s, 操作, 公共口粮人数(s)).then(结果 => { 校验建筑票据(票据); return 结果; });
}
function 计算建筑能力操作(s: 状态提示记录, 操作: any) {
  // 尚无可信探索奖励源，按玩家决定锁定；旧档也不得绕过。
  if (操作?.类型 === '鉴定') return { 成功: false, 原因: '请使用鉴定所队列，跨日鉴定一件。' };
  if (操作?.类型 === '传送') return { 成功: false, 原因: '探索奖励来源尚未开放，该建筑仅供图鉴查看。' };
  return 执行建筑能力(s, 操作, { 在基地: 物资所在场景(s).在基地 });
}
function 确认建筑(票据: Parameters<typeof 校验建筑票据>[0], 操作: any) {
  if (遗物建筑动作.includes(操作?.类型)) return 提交遗物建筑(票据, 操作);
  return 执行同步操作(() => {
    const { s, mv } = 校验建筑票据(票据);
    if (操作?.类型 === '迁移' && !预览建筑迁移(s).需要迁移) throw Error('该据点已完成迁移，无需重复执行。');
    const 结果 = 操作?.类型 === '初始化' ? 确认建筑开局(s, 操作.方案)
      : 操作?.类型 === '迁移' ? 迁移建筑旧档(s, 操作)
      : ['研究', '绑定远端', '解绑远端', '鉴定', '传送'].includes(操作?.类型) ? 计算建筑能力操作(s, 操作)
      : 操作?.类型 === '耐久修复' ? 计算耐久修复(s, 操作)
      : 提交建筑操作(s, 操作);
    if (!结果.成功) throw Error(结果.原因 || '工程操作未完成。');
    const 新 = 结果.新状态;
    const 拥有者 = s.聚落.控制者 && !['无', '待定', '未知'].includes(s.聚落.控制者) ? s.聚落.控制者 : '据点拥有者';
    const 事实 = Array.isArray(结果.事实) ? 结果.事实 : [结果.事实].filter(Boolean);
    const 系统 = 新.聚落.建筑系统;
    同步建筑镜像(新);
    系统.操作记录 = [...(系统.操作记录 ?? []), { 天数: 新.世界.天数, 路线: 新.全局.当前路线,
      对象: 拥有者, 类型: 操作.类型, 事实 }].slice(-100);
    新.记录 ??= {};
    新.记录.最近事件 = [...(新.记录.最近事件 ?? []), `第${新.世界.天数}天：${新.全局.当前路线 === '季伯常' ? `向${拥有者}推动建设；` : ''}${事实.join('；')}`].slice(-30);
    派生全部(新);
    const 写入: Record<string, unknown> = { ...mv, stat_data: 新 };
    delete 写入[确定操作键];
    写快照变量(写入, { type: 'message', message_id: 票据.楼层 });
    通知底栏刷新(票据.楼层);
    console.info('[星陨之后·建筑] 工程操作已保存', 操作.类型);
    return 结果;
  });
}
function 挂建筑服务() {
  initializeGlobal(建筑服务名, { 查看: 查看建筑, 预览: 预览建筑, 提交: async (...参数: Parameters<typeof 确认建筑>) => 确认建筑(...参数) });
}
