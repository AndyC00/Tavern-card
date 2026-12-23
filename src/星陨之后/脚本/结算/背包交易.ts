const 背包交易服务名 = '星陨之后_背包交易';

function 查看背包交易(s: 状态提示记录, 楼层: number) {
  const 待 = s.记录?.待确认交易 as 交易报价 | undefined;
  const 票据 = 装备楼层(楼层, s);
  const 失效 = 待 ? 报价校验(s, 待) : '';
  const 对象 = Object.keys(s.人物 ?? {}).filter(名 => 名 !== 当前主角(s) && 交易对象在场(s, 名));
  const 在聚落 = 物资所在场景(s).在基地;
  const 物品 = Object.entries(s.物资?.库存 ?? {}).filter(([键, 物]) => 可用库存(物) && num(物.数量) > 0 &&
    (是聚落库存(s, 键, 物) ? 在聚落 : 物.归属 === 当前主角(s) && 随身位置(物.位置)))
    .map(([键, 物]) => ({ 键, 名称: 物.名称 || 键, 数量: 物.数量 }));
  return { 票据: s.开局?.已完成 ? 票据 : undefined, 待, 失效, 对象, 物品, 忙碌: 脚本操作锁定() };
}

function 执行背包交易(票据: 装备票据, 编号: string, 确认: boolean) {
  return 执行底栏变更(票据, s => {
    if (确认 && s.记录?.物资回执?.[编号]) return '交易已结算。' + s.记录.物资回执[编号];
    const 待 = s.记录?.待确认交易 as 交易报价 | undefined;
    if (待?.编号 !== 编号) throw Error('这笔报价已变化，请重新查看。');
    if (确认) return '交易已结算。' + 成交报价(s, 待);
    delete s.记录.待确认交易;
    return '已取消报价。';
  });
}

function 登记背包报价(票据: 装备票据, 输入: Omit<物资条款, '类型'>) {
  return 执行底栏变更(票据, s => {
    const 对象 = 输入.来源;
    const 场景 = 对象 !== 当前主角(s) && Object.hasOwn(s.人物 ?? {}, 对象) && 当前交易场景(s, 对象);
    if (!场景) throw Error('请选择当前在场的交易对象。');
    const 记 = ensure(s, ['记录']);
    if (记.待确认交易 && !报价校验(s, 记.待确认交易)) throw Error('请先确认或取消当前报价。');
    const 点 = 输入.结算积分;
    if (点 && (!['领地', '官方'].includes(点.账户) || !Number.isSafeInteger(点.变化))) throw Error('请核对贡献点账户及增减值。');
    const 给出 = 输入.给出.map(物 => 校验登记物资(物, false));
    const 获得 = 输入.获得.map(物 => 校验登记物资(物, !Object.hasOwn(s.物资?.库存 ?? {}, 物.键)));
    for (const 物 of 获得) {
      const 原 = s.物资?.库存?.[物.键], 问题 = 晶核获得问题({ ...物, 分类: 物.分类 ?? 原?.分类 });
      if (问题) throw Error(`${问题}请先在修炼页补全或修正库存晶核资料。`);
    }
    if (!给出.length && !获得.length && !点?.变化) throw Error('请填写报价内容。');
    const 条款: 物资条款 = { 类型: '交易', 来源: 对象, 给出, 获得, 结算积分: 点?.变化 ? 点 : undefined };
    记.待确认交易 = { 编号: `交易-底栏-${crypto.randomUUID()}`, 条款, 场景 } satisfies 交易报价;
    return `已登记${对象}的报价，请核对后确认。`;
  });
}

function 挂背包交易服务() {
  initializeGlobal(背包交易服务名, { 查看: 查看背包交易, 执行: 执行背包交易, 登记报价: 登记背包报价 });
}
