import { 读取建筑仓储, 建筑入料 } from '../../共用/建筑引擎.ts'; // @inline

const 物品服务名 = '星陨之后_物品';

function 可操作物品(s: 状态提示记录, 键: string) {
  const 物 = s.物资?.库存?.[键];
  if (!s.开局?.已完成 || !可用库存(物) || !Number.isSafeInteger(物.数量) || 物.数量 < 1) throw Error('物品已不可使用。');
  if (排队鉴定所(s, 键)) throw Error('遗物正在等待鉴定，请先取消排队。');
  if (s.战斗?.结果 === '交战中') throw Error('战斗结束后才能操作物品。');
  if (可转移范围(s).禁用) throw Error(可转移范围(s).禁用);
  if (!(是聚落库存(s, 键, 物) ? 物资所在场景(s).在基地 : 主角闲置物品(s, 键, 物))) throw Error('物品不在可取用范围。');
  return 物;
}

function 校验公共仓容(s: 状态提示记录) {
  const { 容量, 已用 } = 读取建筑仓储(s);
  if (Object.entries(已用).some(([单位, 数量]) => Number(数量) > 容量[单位])) throw Error('公共仓库容量不足，操作未执行。');
}

function 保存物品操作(票据: 物资操作票据, mv: BattleMvuData, s: 状态提示记录) {
  清除已解除的超重警告(s);
  派生全部(s);
  const 数据: Record<string, unknown> = { ...mv, stat_data: s };
  delete 数据[确定操作键];
  写快照变量(数据, { type: 'message', message_id: 票据.楼层 });
  通知底栏刷新(票据.楼层);
}

function 分解物品(票据: 物资操作票据, 键: string, 签名: string) {
  return 执行同步操作(() => {
    const { s, mv } = 校验物资操作档案(票据);
    const 物 = 可操作物品(s, 键);
    if (!物资所在场景(s).在基地) throw Error('回到基地后可以分解。');
    if (!['工具', '其他'].includes(物.分类)) throw Error('只能分解工具和其他物品。');
    if (签名 !== JSON.stringify(物)) throw Error('物品已变化，请重新操作。');
    const 新 = clone(s), 数量 = 分解建材数量(物品重量克(物.重量) / 1000);
    扣除转移物资(新, 键, 1, 日结仓库键(键));
    const 已有 = 聚落库存(新).find(([, 项]) => 项.名称 === '建材' && 资源归类(项) === '建材' && 项.单位 === '份');
    if (已有) 已有[1].数量 = 十分位(num(已有[1].数量) + 数量);
    else 建筑入料(新, { 资源ID: '建材', 名称: '建材', 单位: '份', 数量 });
    校验公共仓容(新);
    保存物品操作(票据, mv, 新);
    return `已分解一件${物.名称 || 键}，公共仓库增加${建材数量文本(数量)}份建材。`;
  });
}

function 查看物品操作(s: 状态提示记录, 楼层: number) {
  const 档 = 读物资操作档案(楼层);
  s = 档?.s ?? s;
  return { 票据: 档?.票据, 状态: s, 在基地: 物资所在场景(s).在基地,
    人员: [当前主角(s), ...同场同行队友(s)], 禁用: !档 ? '请在最新楼层操作。' : 脚本繁忙原因() };
}

function 挂物品服务() {
  initializeGlobal(物品服务名, { 查看: 查看物品操作, 分解: 分解物品, 用药预览, 使用药物 });
}
