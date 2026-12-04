import { 可用建筑能力 } from '../../共用/建筑能力.ts'; // @inline

const 通讯委托服务名 = '星陨之后_通讯委托';
type 通讯委托动作 = '联系' | '接取' | '交付';

function 联系可达(s: 状态提示记录, 名: string, 联系人 = s.通讯?.联系人?.[名]) {
  const 场景 = 当前世界场景(s), 人 = s.人物?.[名];
  if (人?.状态 === '阵亡' || s.势力?.[名]?.状态 === '离开') return { 可联系: false, 原因: '联系人已离开或无法回应。' };
  const 所在 = 人?.位置 || 联系人?.所在;
  if (!场景.冲突 && (人物在场(s, 人) || 同场地点(s, 场景.地点, 所在))) return { 可联系: true, 原因: '可以当面联系。' };
  const 设备 = s.通讯?.设备, 方式 = 联系人?.方式 ?? '';
  if (s.通讯?.阻隔 === true || 联系人?.阻隔 === true || /遗迹深处|遗迹核心/.test(场景.地点)) return { 可联系: false, 原因: '信号被阻隔。' };
  if (设备 === '手机' && !灾变已经发生(s) && /手机|电话/.test(方式)) return { 可联系: true, 原因: '灾前手机网络可用。' };
  if (!设备 || ['无', '手机'].includes(设备)) return { 可联系: false, 原因: '当前只能联系在场的人。' };
  if (!联系人 || !方式) return { 可联系: false, 原因: '范围未确认。' };
  if (设备 === '高级手环' && /手环|灵能塔/.test(方式)) return { 可联系: true, 原因: '高级手环可以远程联系。' };
  if (设备 === '低级手环' && /手环|灵能塔/.test(方式)) {
    if (场景.在聚落) {
      if (s.聚落?.建筑系统?.版本 !== 2) return { 可联系: false, 原因: '请先确认职业与建筑派工迁移，再使用本地灵能塔。' };
      const 上限 = Math.max(0, ...可用建筑能力(s, '远端联系').map(项 => 项.数值));
      const 绑定 = s.聚落.建筑系统.远端绑定;
      const 已绑定 = Array.isArray(绑定) && 绑定.includes(所在);
      const 有效绑定 = Array.isArray(绑定) && 绑定.slice(0, 上限).includes(所在);
      if (联系人.已确认覆盖 === true && 有效绑定) return { 可联系: true, 原因: '双方覆盖已确认，目标据点已绑定到本地灵能塔。' };
      if (!已绑定) return { 可联系: false, 原因: '请先在基地灵能塔绑定该远端据点。' };
      if (!有效绑定) return { 可联系: false, 原因: '本地灵能塔未运行，或目标超过当前可用联系数。' };
    } else if (联系人.已确认覆盖 === true && s.通讯?.灵能塔覆盖 === true) return { 可联系: true, 原因: '双方处于已确认的灵能塔覆盖内。' };
  }
  if (设备 === '无线电' && /无线电|电台/.test(方式) &&
    (联系人.已确认覆盖 === true || 场景.在聚落 && 是基地位置(解析地点(s, 所在).地点, 场景.聚落))) {
    return { 可联系: true, 原因: '无线电覆盖当前地点。' };
  }
  if (设备 === '对讲机' && /对讲机/.test(方式) && 联系人.已确认覆盖 === true) return { 可联系: true, 原因: '对讲机短距覆盖已确认。' };
  return { 可联系: false, 原因: 联系人.已确认覆盖 === false ? '已知不在覆盖范围。' : '范围未确认。' };
}

function 通讯查询(文: string) {
  return /^(?:请|我想|帮我)?(?:看(?:看|一下)?|查(?:询|看|一下)?|列(?:一下|出)?|现在)?\s*(?:能联系谁|可以联系谁|联系人(?:列表|清单)?|有哪些联系人|广播(?:内容)?|有什么广播|还有哪些委托|有哪些委托|委托(?:列表|清单|总览|进度))\s*[？?。！!]*$/.test(文.trim());
}

function 委托发布方可达(s: 状态提示记录, 项: 状态提示记录, 实物: boolean) {
  const 此地 = 当前世界场景(s), 名 = 项.发布者;
  if (!名 || 此地.冲突 || s.人物?.[名] && !人物在场(s, s.人物[名])) {
    return !实物 && Boolean(名 && 联系可达(s, 名).可联系);
  }
  if (人物在场(s, s.人物?.[名]) || 同场地点(s, 此地.地点, 项.地点)) return true;
  return !实物 && 联系可达(s, 名).可联系;
}

function 委托操作原因(s: 状态提示记录, 项: 状态提示记录 | undefined, 动作: '接取' | '交付') {
  if (!项 || !s.开局?.已完成) return '委托已不存在。';
  if (动作 === '接取' && 项.状态 !== '可接' || 动作 === '交付' && (项.状态 !== '待交付' || 项.报酬已领)) return '委托当前不可办理这一步。';
  if (!委托发布方可达(s, 项, 动作 === '交付' && Boolean(项.交付物资?.length))) return '无法联系委托发布者，或需要返回现场交付物资。';
  if (动作 === '交付') {
    const 证据 = 项.完成证据;
    const 楼 = 证据 && getChatMessages(证据.楼层, { include_swipes: true })[0];
    if (!楼 || 楼.role !== 'assistant' || 楼.is_hidden || (楼.swipe_id ?? 0) !== 证据.页 ||
      !楼.message.replace(变量块, '').includes(证据.原句)) return '原完成证据尚未确认或分支已变化。';
    if (项.报酬 && !/^(无|无报酬)$/.test(项.报酬) && !Array.isArray(项.报酬物资) && !项.报酬贡献点) return '报酬仍是文字说明，请先确认实际付款条款。';
    const 给出 = 项.交付物资 ?? [], 获得 = 项.报酬物资 ?? [], 结算积分 = 项.报酬贡献点;
    if (给出.length || 获得.length || 结算积分?.变化) {
      try { 应用物资条款({ ...s, 物资: { ...s.物资 } }, { 类型: '交易', 来源: 项.发布者, 给出, 获得, 结算积分 }); }
      catch (error) { return (error as Error).message; }
    }
  }
  return '';
}

function 办理委托(s: 状态提示记录, 键: string, 动作: '接取' | '交付') {
  const 项 = s.委托?.[键], 原因 = 委托操作原因(s, 项, 动作);
  if (原因) throw Error(原因);
  if (动作 === '接取') {
    项.状态 = '进行中';
    return `已接取「${键}」。`;
  }
  const 给出 = 项.交付物资 ?? [], 获得 = 项.报酬物资 ?? [], 结算积分 = 项.报酬贡献点;
  if (给出.length || 获得.length || 结算积分?.变化) 应用物资条款(s, { 类型: '交易', 来源: 项.发布者, 给出, 获得, 结算积分 });
  项.状态 = '已完成';
  项.报酬已领 = true;
  return `「${键}」已交付，报酬已结算。`;
}

function 更新委托期限(s: 状态提示记录) {
  for (const 项 of Object.values<状态提示记录>(s.委托 ?? {})) {
    const 截止 = 项.截止天数 ?? Number(/^\s*(?:截至|截止至|截止)?\s*第\s*(\d+)\s*天\s*$/.exec(项.期限 ?? '')?.[1] ?? NaN);
    if (['可接', '进行中', '待交付'].includes(项.状态) && Number.isSafeInteger(截止) && s.世界.天数 > 截止) 项.状态 = '过期';
  }
}

function 结算通讯委托(s: 状态提示记录, 前: 状态提示记录 | null, 通报: string[]) {
  const 反馈 = s.记录?.委托反馈;
  if (s.记录) delete s.记录.委托反馈;
  if (!前?.开局?.已完成) return;
  const 输入 = 人物输入正文(本轮玩家输入()?.message ?? '');
  if (通讯查询(输入)) return;
  for (const [键, 原] of Object.entries<状态提示记录>(前.委托 ?? {})) ensure(s, ['委托'])[键] = clone(原);
  for (const [键, 新] of Object.entries<状态提示记录>(s.委托 ?? {})) {
    if (Object.hasOwn(前.委托 ?? {}, 键)) continue;
    新.状态 = '可接';
    新.地点 = 解析地点(s, 新.地点).地点 || 当前世界场景(s).地点;
    delete 新.报酬已领;
    delete 新.完成证据;
  }
  更新委托期限(s);
  if (!反馈 || ['__proto__', 'constructor', 'prototype'].includes(反馈.编号)) return;
  const 项 = s.委托?.[反馈.编号];
  if (!项 || /[？?]|如果|不要|先不|假如|回顾|听说/.test(输入)) return;
  const 回执 = 玩家操作回执()?.回执;
  if (回执?.操作 === '委托' && 回执.编号 === 反馈.编号 && 回执.委托操作 === 反馈.操作) return;
  if (反馈.操作 === '完成') {
    if (项.状态 !== '进行中' || !反馈.证据?.trim() ||
      /传闻|尚未|拟将|可能|没能|计划/.test(反馈.证据) || !/完成|收齐|送到|带回|核实|确认|交齐/.test(反馈.证据)) return;
    const 楼层 = getLastMessageId(), 消息 = getChatMessages(楼层, { include_swipes: true })[0];
    if (消息?.role !== 'assistant' || !消息.message.replace(变量块, '').includes(反馈.证据)) return;
    项.完成证据 = { 楼层, 页: 消息.swipe_id ?? 0, 原句: 反馈.证据 };
    项.状态 = '待交付';
    通报.push(`【委托】「${反馈.编号}」已经完成要求，等待交付。`);
    return;
  }
  const 动词 = 反馈.操作 === '接取' ? /接取|接下|接受/ : /交付|提交委托|交任务/;
  if (!动词.test(输入) || !输入.includes(反馈.编号) && !(项.内容?.trim() && 输入.includes(项.内容))) return;
  try { 通报.push('【委托】' + 办理委托(s, 反馈.编号, 反馈.操作)); }
  catch (error) { 通报.push('【委托暂缓】' + (error as Error).message); }
}

function 通讯委托摘要(s: 状态提示记录, 输入: string) {
  if (!通讯查询(输入)) return '';
  const 通讯 = Object.entries<状态提示记录>(s.通讯?.联系人 ?? {}).map(([名, 条]) => `${名}：${联系可达(s, 名, 条).原因}`);
  const 委托 = Object.entries<状态提示记录>(s.委托 ?? {}).map(([键, 项]) => `${键}：${项.状态}，${项.内容 || 项.要求 || '无细节'}`);
  const 行 = /委托/.test(输入) ? 委托 : /广播/.test(输入) ? [s.通讯?.广播].filter(Boolean) : 通讯;
  return `【查询通讯或委托】${行.join('；') || '没有已知记录。'}。保持当前状态。`;
}

function 查看通讯委托(s: 状态提示记录, 楼层: number) {
  const 票据 = 装备楼层(楼层, s);
  const 人 = Object.entries<状态提示记录>(s.通讯?.联系人 ?? {}).map(([名, 条]) => ({ 名, ...条, ...联系可达(s, 名, 条) }));
  const 委 = Object.entries<状态提示记录>(s.委托 ?? {}).map(([键, 项]) => ({ 键, ...项,
    接取限制: 委托操作原因(s, 项, '接取'), 交付限制: 委托操作原因(s, 项, '交付') }));
  return { 票据, 人, 委, 设备: s.通讯?.设备, 范围: s.通讯?.范围, 广播: s.通讯?.广播, 忙碌: 脚本操作锁定() };
}

async function 执行通讯委托(票据: 装备票据, 动作: 通讯委托动作, 键: string) {
  let 指令 = '';
  const 结果 = await 执行聊天楼层操作(async () => {
    const { s } = 校验装备楼层(票据);
    if (动作 === '联系') {
      if (!Object.hasOwn(s.通讯?.联系人 ?? {}, 键)) throw Error('联系人已不存在。');
      const 检查 = 联系可达(s, 键);
      if (!检查.可联系) throw Error(检查.原因);
      指令 = `联系${键}。`;
      await 写入玩家指令(票据, 指令);
      return `已请求联系${键}。`;
    }
    if (!['接取', '交付'].includes(动作) || ['__proto__', 'constructor', 'prototype'].includes(键)) throw Error('委托操作无效。');
    const 限制 = 委托操作原因(s, s.委托?.[键], 动作);
    if (限制) throw Error(限制);
    指令 = `${动作}委托「${键}」。`;
    return 提交确定操作指令(票据, 指令);
  });
  await 触发已提交操作(票据, 指令);
  return 结果;
}

function 挂通讯委托服务() {
  initializeGlobal(通讯委托服务名, { 查看: 查看通讯委托, 执行: 执行通讯委托 });
}
