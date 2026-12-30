type 情感命令 = { type: string; args: string[] };

function 解析情感整数(值: unknown) {
  if (typeof 值 === 'string') {
    const 文 = 值.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(文)) return;
    值 = Number(文);
  }
  if (typeof 值 === 'number' && Number.isSafeInteger(值)) return 值;
}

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

// 标准delta优先。缺少delta时，兼容明确写入：±5按增量，其余按目标总值补差。
// 只处理源命令实际提供的字段，Schema默认值不构成更新许可。
function 保护情感结果(s: 状态提示记录, 前: 状态提示记录, 命令: 情感命令[]) {
  const 显示名 = new Map<string, string>(反名(前));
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
      const 值 = 解析情感整数(c.args[1]);
      if (值 !== undefined) {
        const 键 = JSON.stringify(路);
        增量.set(键, (增量.get(键) ?? 0) + 值);
      }
    }
    if (c.type === 'delete' && 路.length === 5 && 路[0] === '人物' && 路[2] === '情感' && 路[3] === '心上人') 删除.add(JSON.stringify(路));
    if (!['set', 'insert'].includes(c.type)) continue;
    if (c.type === 'set' && c.args.length === 3) {
      try { if (!_.isEqual(get(前, 路), JSON.parse(c.args[1]))) continue; }
      catch { continue; }
    }
    try {
      绝对写入.push({ 路径: 路, 值: JSON.parse(c.args.at(-1)!) });
    } catch {
      // 旧命令可能用单引号包整数，保留原字面量供已有值兼容，不授予初始化许可。
      绝对写入.push({ 路径: 路, 值: c.args.at(-1) });
    }
  }
  const 写入值 = (路径: string[]) => {
    for (const 项 of [...绝对写入].reverse()) {
      if (!项.路径.every((键, i) => 路径[i] === 键)) continue;
      const 值 = 路径.slice(项.路径.length).reduce((对象, 键) => {
        const 原值 = get(对象, [键]);
        return 原值 === undefined ? get(对象, [显示名.get(键) ?? 键]) : 原值;
      }, 项.值);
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
      if (初 !== undefined) return 初;
      const 键 = JSON.stringify(路径), 原值 = num(旧);
      let 变化 = 增量.get(键) ?? 0;
      if (!增量.has(键) && !允许初始化) {
        const 写 = 写入值(路径), 值 = 解析情感整数(写);
        if (值 !== undefined) {
          变化 = Math.abs(值) <= 5 ? 值 : 值 - 原值;
          console.debug('[星陨之后·情感兼容]', { 路径: 合路径(路径), 方式: Math.abs(值) <= 5 ? '小数值按增量' : '目标总值补差' });
        } else if (写 !== undefined) console.warn('[星陨之后·情感兼容] 已忽略无效数值，仅接受整数或整数字符串。', { 路径: 合路径(路径) });
      }
      return clamp(原值 + 变化, Math.max(0, 原值 - 5), Math.min(100, 原值 + 5));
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
