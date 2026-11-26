  // ---------- 三、派生 ----------
  const 世界最高阶 = d => {
    if (d <= 0) return 0;
    const 年 = 末日年(d);
    return 年 >= 30 ? 10 : 年 >= 20 ? 9 : 年 >= 12 ? 8 : 年 >= 7 ? 7 : 年 >= 4 ? 6 : 年 >= 2 ? 5 : 4;
  };
  const 压力修正 = p => p >= 80 ? 1.5 : p >= 60 ? 1 : p >= 40 ? 0.5 : 0;
  const 危险档 = 差 => 差 <= -2 ? '安全' : 差 <= -1 ? '低' : 差 <= 0 ? '中' : 差 <= 1 ? '危险' : '灾难';
  const 聚落类型 = 聚 => {
    const 人口 = num(聚.总人口, 0), 工事 = 工事序.indexOf(聚.防御工事);
    if (人口 <= 0 && (!聚.名称 || 聚.名称 === '无')) return '无';
    let t = 人口 >= 50000 ? 4 : 人口 >= 2000 ? 3 : 人口 >= 500 ? 2 : 1;
    if (t >= 3 && 工事 < 4) t = 2;          // 城镇、城市需城墙
    if (t >= 2 && 工事 < 2) t = 1;          // 基地需木质围栏
    return ['无', '庇护所', '基地', '城镇', '城市'][t];
  };
  const 感染抗性公式 = 人 => {
    const 实 = 人.实力 ?? {}, 池 = 人.能力池 ?? {};
    const 主 = 实.主异能 ?? {}, 品 = 品级序.includes(主.品级) ? 主.品级 : 'F';
    const 五 = 实.五维 ?? {};
    let 抗 = num(实.阶位, 0) * 5 + 品级抗性[品] + (num(五.精神, 10) - 10);
    if (/治愈|治疗|愈/.test(`${主.名称}${主.系别}${主.小系}`)) 抗 += 15;
    else if (Object.values(实.副异能 ?? {}).some(x => /治愈|治疗|愈/.test(`${x?.名称}${x?.系别}${x?.小系}`))) 抗 += 5;
    if (num(池.精神力上限, 0) > 0 && num(池.精神力, 0) < num(池.精神力上限, 0) * 0.3) 抗 -= 10;
    return Math.round(抗);
  };

  const 人物生存补丁路径 = (commands = []) => commands.flatMap(({ type, args }) => {
    if (type === 'delete' || !Array.isArray(args)) return [];
    const 路径 = 拆路径(type === 'move' ? args[1] : args[0]);
    if (路径[0] !== '人物') return [];
    if (type === 'insert' && args.length === 3) 路径.push(String(args[1]).trim().replace(/^['"]|['"]$/g, ''));
    if (路径.length >= 4 || type === 'move') return [路径];
    // 建立人物或整组赋值时，只标记补丁对象里实际写出的字段。
    try {
      const 展开 = (前缀, 值) => plain(值) && 前缀.length < 4
        ? Object.entries(值).flatMap(([键, 子值]) => 展开([...前缀, 键], 子值)) : [前缀];
      return 展开(路径, JSON.parse(args.at(-1)));
    } catch {
      return [路径];
    }
  });

  const 初始化人物生存 = (stat, 前, 补丁) => {
    if (!plain(前)) return;
    const 首轮 = !前.开局?.已结算首轮 && 读开局缺项(前).length > 0;
    const 已填写 = (...路径) => 补丁.some(写入 => 写入.length <= 路径.length && 写入.every((键, i) => 键 === 路径[i]));
    for (const [名, 人] of Object.entries(stat.人物 ?? {})) {
      if (!plain(人)) continue;
      const 原 = Object.hasOwn(前.人物 ?? {}, 名) ? 前.人物[名] : undefined;
      const 派 = ensure(人, ['派生']);
      const 池 = ensure(人, ['能力池']);
      for (const [当前, 上限] of 能力池配对) {
        池[上限] ??= 能力池初值[上限];
        const 原值 = 原?.能力池?.[当前];
        const 原上限 = 原?.能力池?.[上限] ?? 能力池初值[上限];
        const 初设上限 = !plain(原) || 开局字段待补(前, '人物', 名, '能力池', 上限);
        const 占位 = 初设上限 && (原值 == null || 原值 === 原上限)
          && 池[当前] === (原值 ?? 能力池初值[当前]) && !已填写('人物', 名, '能力池', 当前);
        if (池[当前] == null || 占位) 池[当前] = 池[上限];
      }
      const 生 = ensure(人, ['生存']);
      for (const [字段, 初值] of Object.entries(生存初值)) 生[字段] ??= 初值;
      if (plain(原) && !首轮) {
        const 原偏移 = 原.派生?.感染抗性偏移;
        if (原偏移 === undefined) delete 派.感染抗性偏移;
        else 派.感染抗性偏移 = 原偏移;
        continue;
      }
      const 未填写 = 首轮 && plain(原) && !已填写('人物', 名, '派生', '感染抗性')
        && 派.感染抗性 === 原.派生?.感染抗性;
      const 初始抗性 = 未填写 ? 默认感染抗性 : 派.感染抗性 ?? 默认感染抗性;
      派.感染抗性 = clamp(Math.round(num(初始抗性, 默认感染抗性)), 0, 90);
      // 后续按原公式的变化量增减，哪怕下一轮没有任何抗性相关更新也保留初值。
      派.感染抗性偏移 = 派.感染抗性 - 感染抗性公式(人);
    }
  };

  const 派生人物 = (人, 名 = '', 天 = 1) => {
    if (!plain(人)) return;
    const 实 = ensure(人, ['实力']), 池 = ensure(人, ['能力池']), 生 = ensure(人, ['生存']);
    for (const [f, 限] of 能力池配对) {
      if (池[限] === undefined) continue;
      池[f] = clamp(num(池[f], 0), 0, Math.max(0, num(池[限], 0)));
    }
    const 主 = 实.主异能 ?? {}, 品 = 品级序.includes(主.品级) ? 主.品级 : 'F';
    const 五 = 实.五维 ?? {};
    const 偏移 = 人.派生?.感染抗性偏移;
    const 抗 = 感染抗性公式(人) + num(偏移, 0);
    const 惩 = [];
    if (num(生.饱食度, 80) < 20) 惩.push('严重饥饿');
    if (num(生.水分, 80) < 20) 惩.push('严重脱水');
    if (num(池.灵气上限, 0) > 0 && num(池.灵气值, 0) <= 0) 惩.push('灵气枯竭');
    if (Object.values(人.伤势 ?? {}).some(x => ['致残', '致命'].includes(x?.等级))) 惩.push('重度伤残');
    if (num(生.理智, 100) < 40) 惩.push('理智濒危');
    const 有 = {}; for (const f of ['力量', '智力', '体质', '精神', '敏捷']) 有[f] = num(五[f], 10);
    const 乘 = (fs, r) => fs.forEach(f => { 有[f] *= r; });
    if (惩.includes('严重饥饿')) 乘(['力量', '体质', '敏捷'], 0.8);
    if (惩.includes('严重脱水')) 乘(['力量', '智力', '体质', '精神', '敏捷'], 0.85);
    if (惩.includes('理智濒危')) 乘(['智力', '精神'], 0.8);
    if (Object.values(人.伤势 ?? {}).some(x => ['重伤', '致残', '致命'].includes(x?.等级))) 乘(['力量', '敏捷'], 0.85);
    for (const f in 有) 有[f] = Math.round(有[f]);
    人.派生 = {
      感染抗性: clamp(抗, 0, 90),
      ...(偏移 === undefined ? {} : { 感染抗性偏移: 偏移 }),
      品级上限阶: 品级上限[品], 生存惩罚: 惩, 有效五维: 有, ...生理(人, 名, 天),
      倒地: 人.状态 !== '阵亡' && 人.身体 !== '尸变' && num(池.生命, 100) <= 0,
    };
  };
  // 生理周期：28 天，第 1–5 天经期，第 10–16 天受孕窗；偏移按姓名固定生成
  const 姓名散列 = 名 => [...String(名)].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 9973, 7);
  const 生理 = (人, 名, 天) => {
    if (!是女性(名, 人)) return { 周期日: 0, 生理期: '不适用' };
    const 理 = ensure(人, ['生理']);
    if (num(理.周期偏移, -1) < 0) 理.周期偏移 = 姓名散列(名) % 28;
    if (人.怀孕?.状态 === '怀孕') return { 周期日: 0, 生理期: '孕中' };
    const 日 = ((Math.max(0, 天) + num(理.周期偏移, 0)) % 28) + 1;
    return { 周期日: 日, 生理期: 日 <= 5 ? '经期' : 日 >= 10 && 日 <= 16 ? '受孕窗' : '安全期' };
  };
  const 固定女 = ['沈曼青', '苏婉', '沈清禾', '沈清溪', '沈曼丽', '叶甜'];
  const 是女性 = (名, 人) => 人?.性别 === '女' || (人?.性别 !== '男' && 固定女.includes(名));
  const 派生世界 = stat => {
    const 世 = ensure(stat, ['世界']), 威 = ensure(世, ['威胁对比']), 天 = num(世.天数, 1);
    const 灾后 = 灾变已经发生(stat);
    世.当前世界最高阶 = 灾后 ? 世界最高阶(天) : 0;
    if (!灾后 || (num(威.周边最强异兽, 1) <= 0 && num(威.周边最强丧尸, 1) <= 0)) 世.危险等级 = '安全';
    else {
      // 己方最强：城内最强者，与主角身边（同行/在聚落）的人取较强者
      let 己 = num(威.城内最强者?.阶位, 0) + (品级修正[威.城内最强者?.品级] ?? -0.5);
      for (const 人 of Object.values(stat.人物 ?? {})) {
        if (!plain(人) || !['同行', '在聚落'].includes(人.状态) || 人.身体 !== '健全') continue;
        const 阶 = num(人.实力?.阶位, 0); if (阶 <= 0) continue;
        己 = Math.max(己, 阶 + (品级修正[人.实力?.主异能?.品级] ?? -0.5));
      }
      const 差 = Math.max(num(威.周边最强异兽, 1) + 压力修正(num(威.异兽压力, 0)) - 己,
                          num(威.周边最强丧尸, 1) + 压力修正(num(威.丧尸压力, 0)) - 己);
      世.危险等级 = 危险档(差);
    }
  };
  const 派生全部 = stat => {
    派生世界(stat);
    const 威 = stat.世界.威胁对比, 天 = num(stat.世界.天数, 1);
    const 聚 = ensure(stat, ['聚落']); 聚.类型 = 聚落类型(聚);
    写入设施派工(读取设施派工(聚));
    const 攻 = ensure(聚, ['攻城']);
    攻.预计兽潮规模 = 规模[Math.min(4, Math.floor(num(威.异兽压力, 0) / 20))];
    攻.预计丧尸潮规模 = 规模[Math.min(4, Math.floor(num(威.丧尸压力, 0) / 20))];
    攻.已摸清兽潮 = num(攻.兽潮次数, 0) >= 2;
    攻.已摸清丧尸潮 = num(攻.丧尸潮次数, 0) >= 2;
    ensure(stat, ['物资']).资源汇总 = 汇总库存(Object.values(stat.物资?.库存 ?? {}));
    for (const [名, 人] of Object.entries(stat.人物 ?? {})) {
      派生人物(人, 名, 天);
      if (plain(人?.派生) && 修炼特殊路线(stat, 名)) 人.派生.品级上限阶 = 11;
    }
    // 事件归档
    const 记 = ensure(stat, ['记录']);
    const 近 = Array.isArray(记.最近事件) ? 记.最近事件 : [];
    if (近.length > 10) {
      记.归档事件 = [...(Array.isArray(记.归档事件) ? 记.归档事件 : []), ...近.slice(0, 近.length - 10)].slice(-200);
      记.最近事件 = 近.slice(-10);
    }
    const 交 = stat.物资?.交易记录; if (Array.isArray(交) && 交.length > 10) stat.物资.交易记录 = 交.slice(-10);
  };

