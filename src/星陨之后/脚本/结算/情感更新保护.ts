type 情感命令 = { type: string; args: string[] };

function 过滤情感移动(命令: 情感命令[]) {
  const 禁区 = [
    ['人物', '*', '情感', '爱意'], ['人物', '*', '情感', '爱意历史最高'],
    ['人物', '*', '情感', '堕落'], ['人物', '*', '情感', '堕落日'], ['人物', '*', '情感', '堕落当日涨幅'],
    ['人物', '*', '情感', '心上人', '*', '爱意'], ['人物', '*', '情感', '心上人', '*', '历史最高'],
  ];
  for (let i = 命令.length - 1; i >= 0; i--) {
    if (命令[i].type !== 'move') continue;
    if (命令[i].args.some(值 => {
      const 路 = 拆路径(值);
      return 禁区.some(禁 => 路.slice(0, Math.min(路.length, 禁.length)).every((键, j) => 禁[j] === '*' || 禁[j] === 键));
    })) 命令.splice(i, 1);
  }
}

// 在 MVU 完成原生命令后恢复受保护数值，只认可信前态与本轮相对增量。
// 父级覆盖中的其他合法字段交由原结算处理，不以整条拒绝代替字段保护。
function 保护情感结果(s: 状态提示记录, 前: 状态提示记录, 命令: 情感命令[]) {
  const 绝对写入: { 路径: string[]; 值: any }[] = [];
  const 增量 = new Map<string, number>();
  const 删除 = new Set<string>();
  for (const c of 命令) {
    const 路 = 拆路径(c.args[0]);
    if (c.type === 'delete' && c.args.length === 2 || c.type === 'insert' && c.args.length === 3) {
      try { 路.push(String(JSON.parse(c.args[1]))); }
      catch { 路.push(c.args[1].replace(/^['"]|['"]$/g, '')); }
    }
    if (c.type === 'add') {
      try {
        const 值 = JSON.parse(c.args[1]);
        if (typeof 值 === 'number' && Number.isSafeInteger(值)) {
          const 键 = JSON.stringify(路);
          增量.set(键, (增量.get(键) ?? 0) + 值);
        }
      } catch { /* 无效数字不取得修改许可。 */ }
    }
    if (c.type === 'delete' && 路.length === 5 && 路[0] === '人物' && 路[2] === '情感' && 路[3] === '心上人') 删除.add(JSON.stringify(路));
    if (!['set', 'insert'].includes(c.type)) continue;
    try {
      绝对写入.push({ 路径: 路, 值: JSON.parse(c.args.at(-1)!) });
    } catch { /* 无效字面量不能初始化。 */ }
  }
  const 写入值 = (路径: string[]) => {
    for (const 项 of [...绝对写入].reverse()) {
      if (!项.路径.every((键, i) => 路径[i] === 键)) continue;
      const 值 = 路径.length === 项.路径.length ? 项.值 : get(项.值, 路径.slice(项.路径.length));
      if (值 !== undefined) return 值;
    }
  };
  const 初值 = (路径: string[]) => {
    const 值 = 写入值(路径);
    if (typeof 值 === 'number' && Number.isInteger(值) && 值 >= 0 && 值 <= 100) return 值;
  };
  for (const [名, 原人] of Object.entries<状态提示记录>(前.人物 ?? {})) {
    if (!plain(原人.情感) && !plain(s.人物?.[名]?.情感)) continue;
    const 人 = ensure(s, ['人物', 名]);
    const 情 = ensure(人, ['情感']), 原 = 原人.情感 ?? {};
    const 数 = (路径: string[], 旧: number) => {
      const 项 = 读开局缺项(前).find(项 => _.isEqual(项.路径, 路径));
      const 允许初始化 = 项 && 开局补全是否适用(前, 项, 灾变已经发生(前), 世界动态点名(前, 本轮玩家输入()?.message ?? '', 名));
      const 初 = 允许初始化 ? 初值(路径) : undefined;
      return 初 ?? clamp(num(旧) + (增量.get(JSON.stringify(路径)) ?? 0), Math.max(0, num(旧) - 5), Math.min(100, num(旧) + 5));
    };
    for (const 字段 of ['爱意', '堕落']) 情[字段] = 数(['人物', 名, '情感', 字段], 原[字段]);
    情.爱意历史最高 = num(原.爱意历史最高);
    情.堕落日 = num(原.堕落日); 情.堕落当日涨幅 = num(原.堕落当日涨幅);
    const 心 = ensure(情, ['心上人']);
    for (const [对象, 原份] of Object.entries<状态提示记录>(原.心上人 ?? {})) {
      const 路 = ['人物', 名, '情感', '心上人', 对象];
      const 份 = plain(心[对象]) ? 心[对象] : { ...clone(原份) };
      if (!plain(心[对象]) && 写入值([...路, '关系']) === '无') 份.关系 = '无';
      份.爱意 = 数([...路, '爱意'], 原份.爱意);
      份.历史最高 = num(原份.历史最高);
      if (删除.has(JSON.stringify(路)) && 份.爱意 === 0 && 份.关系 === '无') delete 心[对象];
      else 心[对象] = 份;
    }
    for (const 对象 of Object.keys(心)) {
      if (Object.hasOwn(原.心上人 ?? {}, 对象)) continue;
      const 值 = 初值(['人物', 名, '情感', '心上人', 对象, '爱意']);
      if (值 === undefined || 值 < 1 || 值 > 5) { delete 心[对象]; continue; }
      心[对象].爱意 = 值; 心[对象].历史最高 = 值;
    }
  }
  for (const [名, 人] of Object.entries<状态提示记录>(s.人物 ?? {})) {
    if (Object.hasOwn(前.人物 ?? {}, 名) || !plain(人.情感)) continue;
    人.情感.爱意历史最高 = num(人.情感.爱意);
    人.情感.堕落日 = 0; 人.情感.堕落当日涨幅 = 0;
    for (const 份 of Object.values<状态提示记录>(人.情感.心上人 ?? {})) 份.历史最高 = num(份.爱意);
  }
}
