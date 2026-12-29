// 身体依据保留可见引文。地点识别使用的删引号规则不适用于事件摘录。
function 身体可见正文(原文: string) {
  return 搜刮可见正文(原文.replace(/<(think|thinking|analysis)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, ''));
}

function 本次身体正文(原文: string) {
  const 新 = 身体可见正文(原文), 旧 = 读取续写基准();
  if (!旧) return 新;
  const 前文 = 身体可见正文(旧.正文);
  return 新.startsWith(前文) ? 新.slice(前文.length).trim() : '';
}

function 身体标准化(文: string) {
  return 文.normalize('NFKC').replace(/[\s\p{P}]/gu, '');
}

function 身体编辑距离(甲: string, 乙: string, 上限: number) {
  let 前 = Array.from({ length: 乙.length + 1 }, (_, i) => i);
  for (let i = 1; i <= 甲.length; i++) {
    const 行 = Array(乙.length + 1).fill(上限 + 1);
    行[0] = i;
    let 最小 = 行[0];
    for (let j = Math.max(1, i - 上限); j <= Math.min(乙.length, i + 上限); j++) {
      行[j] = Math.min(前[j] + 1, 行[j - 1] + 1, 前[j - 1] + (甲[i - 1] === 乙[j - 1] ? 0 : 1));
      最小 = Math.min(最小, 行[j]);
    }
    if (最小 > 上限) return 上限 + 1;
    前 = 行;
  }
  return 前[乙.length];
}

function 创建身体依据匹配(正文: string, 人名: string[]) {
  const 位置: number[] = [];
  let 标准 = '';
  for (let i = 0; i < 正文.length; i++) {
    const 字 = 身体标准化(正文[i]);
    标准 += 字;
    for (let j = 0; j < 字.length; j++) 位置.push(i);
  }
  const 词 = [...人名, '没有', '并未', '并非', '并不', '未曾', '不曾', '尚未', '不会', '不能', '不', '没', '未', '无',
    '如果', '假如', '打算', '准备', '计划', '可能', '也许', '回忆', '曾经', '梦见', '听说',
    '口腔', '阴道', '肛门', '内射', '口交', '肛交', '同房', '无保护', '有保护', '避孕', '安全套', '保险套', '戴套', '体外', '体内'];
  const 保护词 = new RegExp([...new Set(词)].sort((a, b) => b.length - a.length)
    .map(字 => 字.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + '|[0-9一二三四五六七八九十百千万两]+', 'g');
  const 关键 = (文: string) => JSON.stringify(文.match(保护词) ?? []);
  const 句首们 = [0, ...[...正文.matchAll(/[。！？!?；;\n]/g)].map(项 => 项.index + 1), 正文.length + 1];
  const 句关键 = new Map<number, string>();
  const 取句关键 = (始: number) => {
    let 左 = 0, 右 = 句首们.length - 1;
    while (左 + 1 < 右) {
      const 中 = (左 + 右) >> 1;
      if (句首们[中] <= 始) 左 = 中; else 右 = 中;
    }
    if (!句关键.has(左)) 句关键.set(左, 关键(身体标准化(正文.slice(句首们[左], 句首们[左 + 1] - 1))));
    return 句关键.get(左)!;
  };
  const 缓存 = new Map<string, { 起点: number; 终点: number } | string>();
  return (依据: string) => {
    const 摘 = 身体标准化(依据.trim());
    if (缓存.has(摘)) return 缓存.get(摘)!;
    const 记 = (值: { 起点: number; 终点: number } | string) => { 缓存.set(摘, 值); return 值; };
    if (摘.length < 2) return 记('依据有效文字不足');
    const 精确 = 标准.indexOf(摘);
    if (精确 >= 0) return 记({ 起点: 位置[精确], 终点: 位置[精确 + 摘.length - 1] + 1 });
    const 上限 = 摘.length < 10 ? 0 : Math.min(4, Math.floor(摘.length / 10));
    if (!上限) return 记('缺少有效事件依据，未在本轮可见正文找到对应摘录');
    // 距离不超过 k 时，k+1 个不重叠片段中至少有一个完整命中。
    const 起点们 = new Set<number>();
    for (let i = 0; i <= 上限; i++) {
      const 偏移 = Math.floor(i * 摘.length / (上限 + 1));
      const 片 = 摘.slice(偏移, Math.floor((i + 1) * 摘.length / (上限 + 1)));
      for (let p = 标准.indexOf(片); p >= 0; p = 标准.indexOf(片, p + 1)) {
        for (let d = -上限; d <= 上限; d++) if (p - 偏移 + d >= 0) 起点们.add(p - 偏移 + d);
      }
    }
    let 最佳 = 上限 + 1, 冲突 = false, 关键冲突 = false;
    let 匹配: { 起点: number; 终点: number } | undefined;
    const 距离缓存 = new Map<string, number>();
    const 摘关键 = 关键(摘);
    for (const 起 of 起点们) for (let 长 = 摘.length - 上限; 长 <= 摘.length + 上限 && 起 + 长 <= 标准.length; 长++) {
      const 候选 = 标准.slice(起, 起 + 长);
      if (!距离缓存.has(候选)) 距离缓存.set(候选, 身体编辑距离(摘, 候选, 上限));
      const 距离 = 距离缓存.get(候选)!;
      if (距离 > 上限 || 距离 > 最佳) continue;
      const 始 = 位置[起], 末 = 位置[起 + 长 - 1] + 1;
      // 比较整句，避免通过截掉前置否定词得到近似命中。
      if (关键(候选) !== 摘关键 || 取句关键(始) !== 摘关键 || 取句关键(末 - 1) !== 摘关键) { 关键冲突 = true; continue; }
      if (距离 < 最佳) { 最佳 = 距离; 匹配 = { 起点: 始, 终点: 末 }; 冲突 = false; }
      else if (匹配 && (末 <= 匹配.起点 || 始 >= 匹配.终点)) 冲突 = true;
      if (冲突 && 最佳 === 1) return 记('存在多个相近正文片段，无法确认依据');
    }
    return 记(冲突 ? '存在多个相近正文片段，无法确认依据' : 匹配 ??
      (关键冲突 ? '反馈依据与正文关键事实不一致' : '缺少有效事件依据，未在本轮可见正文找到对应摘录'));
  };
}

function 身体具名到场(场景: 状态提示记录, 前: 状态提示记录, 名: string, 正文: string, 截止: number) {
  // 到场必须是叙述事实，不能用对话中的计划或转述取得授权。
  const 叙述 = 正文.slice(0, 截止).replace(/[“「『][^”」』\n]*[”」』]|"[^"\n]*"/g, '');
  let 到场 = false;
  for (const 句 of 叙述.split(/[。！？!?；;\n]/)) {
    const p = 句.indexOf(名);
    if (p < 0 || 非实际到达.test(句)) continue;
    const 动作 = 句.slice(p + 名.length).trim();
    if (/离开|离去|走出|离场|出发前往/.test(动作)) { 到场 = false; continue; }
    const 到达 = 到达动词.exec(动作);
    if (!到达) continue;
    const 地名 = 动作.slice(到达[0].length).replace(/^[了\s「“『]+/, '').split(/[，,的里内”」』]/)[0].trim().replace(/(?:以后|之后|后)$/, '');
    const 解 = 解析地点(前, 地名);
    到场 = Boolean(解.地点 && 同场地点(场景, 人物场景地点(场景), 解.地点));
  }
  return 到场;
}
