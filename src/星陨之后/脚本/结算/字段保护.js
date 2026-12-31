  // ---------- 二、受保护字段：以更新前为准 ----------
  const 受保护 = [
    ['全局', '结构版本'], ['开局', 'AI基地生成'],
    ['世界', '当前世界最高阶'], ['世界', '危险等级'],
    ['聚落', '类型'],
    ['聚落', '攻城', '成为基地日'], ['聚落', '攻城', '下次兽潮日'], ['聚落', '攻城', '下次丧尸潮日'],
    ['聚落', '攻城', '兽潮次数'], ['聚落', '攻城', '丧尸潮次数'],
    ['聚落', '攻城', '预计兽潮规模'], ['聚落', '攻城', '预计丧尸潮规模'],
    ['聚落', '攻城', '已摸清兽潮'], ['聚落', '攻城', '已摸清丧尸潮'],
    ['聚落', '攻城', '待处理'],
    ['物资', '资源汇总'],
    ['记录', '归档事件'], ['记录', '结算'],
  ];
  const 恢复年龄 = (stat, 前) => {
    const 已登记 = 已确认年龄();
    for (const [名, 人] of Object.entries(stat.人物 ?? {})) {
      if (!plain(人)) continue;
      const 同名新建 = 前?.记录?.NPC删除记录?.[名] && !Object.hasOwn(前.人物, 名);
      人.年龄 = 标准年龄(已登记[名]) || 标准年龄(同名新建 ? 人.年龄 : 前?.人物?.[名]?.年龄);
    }
  };

  const 恢复受保护 = (stat, 前) => {
    for (const [键, 物] of Object.entries(stat.物资?.库存 ?? {})) {
      const 原 = 前?.物资?.库存?.[键];
      if (物.位置?.includes('空间储物') && !原?.位置?.includes('空间储物')) 物.位置 = '随身';
      if (原?.分类 === '遗物') {
        for (const 字 of ['阶位', '品质', '特性', '已鉴定', '说明']) {
          if (原[字] === undefined) delete 物[字]; else 物[字] = clone(原[字]);
        }
      }
      if (物.分类 === '遗物') 固定遗物资料(物);
    }
    for (const [名, 人] of Object.entries(stat.人物 ?? {})) {
      const 药效 = 前?.人物?.[名]?.药效;
      if (药效) 人.药效 = clone(药效); else delete 人.药效;
      if (药效?.体质扣除 > 0 && 人.实力?.五维) 人.实力.五维.体质 = 前.人物[名].实力.五维.体质;
    }


    // 新建设公共库存只由可信操作写入；剧情拾取仍可正常写入主角背包。
    if (前?.开局?.AI基地生成 || [1, 2].includes(前?.聚落?.建筑系统?.版本)) {
      const 库 = ensure(stat, ['物资', '库存']), 原库 = 前.物资?.库存 ?? {};
      for (const 键 of new Set([...Object.keys(库), ...Object.keys(原库)])) {
        if (!是聚落库存(前, 键, 原库[键]) && !是聚落库存(stat, 键, 库[键])) continue;
        if (Object.hasOwn(原库, 键)) 库[键] = clone(原库[键]);
        else delete 库[键];
      }
    }
    // 建筑与职业配置只认可信前状态：开局待补也不是模型造建筑或分配职业的授权。
    // 旧值不存在时必须删除模型新增，而不是沿用 schema/补丁制造的值。
    for (const 字段 of 建筑只读字段) {
      if (plain(前?.聚落) && Object.hasOwn(前.聚落, 字段)) {
        set(stat, ['聚落', 字段], clone(前.聚落[字段]));
      } else if (plain(stat.聚落)) delete stat.聚落[字段];
    }
    if (!plain(前)) return;
    if (前.全局?.结构版本 === 2) {
      for (const [名, 人] of Object.entries(stat.人物 ?? {})) {
        if (!plain(人) || !plain(人.实力)) continue;
        delete 人.实力.技能; delete 人.自定义能力;
        const 原进度 = 前.人物?.[名]?.实力?._技能进度;
        if (plain(原进度)) 人.实力._技能进度 = clone(原进度);
        else delete 人.实力._技能进度;
        const 原传承 = 前.人物?.[名]?.实力?._传承技能;
        if (plain(原传承)) 人.实力._传承技能 = clone(原传承);
        else delete 人.实力._传承技能;
        const 原池 = 前.人物?.[名]?.能力池;
        if (plain(人.能力池) && plain(原池)) {
          人.能力池.灵气值 = 原池.灵气值;
          人.能力池.灵气上限 = 原池.灵气上限;
        }
        const 原实力 = 前.人物?.[名]?.实力;
        const 允许欲系 = 拥有欲系资格(名, 前.全局?.欲系觉醒者 ?? [], 前.记录?.NPC删除记录?.[名]?.身份版本 ?? 0);
        const 写标准 = (对象, 标准) => {
          Object.assign(对象, 标准);
          delete 对象.效果; delete 对象.熟练度;
        };
        // 已建档人物的身份只能由标准选项更正；普通回复只投影可信前态，不拿来路不明的新 ID 换系。
        const 已建档 = plain(前.人物?.[名]);
        if (已建档) {
          const 标准 = 规范异能(原实力?.主异能 ?? {}, 允许欲系) ?? 规范异能({ 系别ID: '' });
          const 首醒 = 首醒身份(原实力, 人.实力, 允许欲系);
          写标准(ensure(人.实力, ['主异能']), 首醒 ?? 标准);
          const 原副 = 原实力?.副异能 ?? {};
          for (const 键 of Object.keys(人.实力.副异能 ?? {})) if (!Object.hasOwn(原副, 键)) delete 人.实力.副异能[键];
          for (const [键, 异能] of Object.entries(原副)) {
            const 标准副 = 规范异能(异能, 允许欲系);
            if (标准副) 写标准(ensure(ensure(人.实力, ['副异能']), [键]), 标准副);
            else delete 人.实力.副异能?.[键];
          }
        } else {
          写标准(ensure(人.实力, ['主异能']), 规范异能(人.实力.主异能 ?? {}, false) ?? 规范异能({ 系别ID: '' }));
          for (const [键, 异能] of Object.entries(人.实力.副异能 ?? {})) {
            const 标准 = 规范异能(异能, false);
            if (标准) 写标准(异能, 标准);
            else delete 人.实力.副异能[键];
          }
        }
      }
    }
    if (Object.hasOwn(前.记录 ?? {}, 'NPC删除记录')) ensure(stat, ['记录']).NPC删除记录 = clone(前.记录.NPC删除记录);
    else if (plain(stat.记录)) delete stat.记录.NPC删除记录;
    for (const 键 of ['技能外勤', '技能觉醒', '技能传承']) {
      const 旧 = 前.记录?.[键];
      if (旧 !== undefined) set(stat, ['记录', 键], clone(旧));
      else if (plain(stat.记录)) delete stat.记录[键];
    }
    for (const ks of 受保护) { const v = get(前, ks); if (v !== undefined) set(stat, ks, clone(v)); }
    // 开局完成后锁定
    if (get(前, ['开局', '已完成']) === true) {
      stat.开局 = clone(前.开局);
      if (!开局字段待补(前, '聚落', '攻城', '记录')) set(stat, ['聚落', '攻城', '记录'], clone(前.聚落?.攻城?.记录 ?? {}));
      set(stat, ['全局', '当前路线'], get(前, ['全局', '当前路线']));
      set(stat, ['全局', '欲系觉醒者'], clone(前.全局?.欲系觉醒者 ?? []));
      for (const [名, 前人] of Object.entries(前.人物 ?? {})) {
        const 人 = stat.人物?.[名]; if (!plain(人)) continue;
        for (const f of ['开局状态', '失散原因', '自定义能力', '公开异能', '开局相识']) {
          if (前人[f] !== undefined && (前人[f] || !开局字段待补(前, '人物', 名, f))) 人[f] = 前人[f];
        }
      }
      // 主角的内心话由玩家填写，主角支线由玩家推进。
      const 主角 = get(前, ['全局', '当前路线']);
      const 主角数据 = stat.人物?.[主角];
      if (plain(主角数据)) {
        const 前主角 = 前.人物?.[主角];
        主角数据.内心话 = 前主角?.内心话 ?? '';
        主角数据.支线 = plain(前主角?.支线) ? clone(前主角.支线) : {};
      }
    }
    // 压力：AI 只能降，不能升
    for (const f of ['异兽压力', '丧尸压力']) {
      const a = num(get(前, ['世界', '威胁对比', f]), 0), b = num(get(stat, ['世界', '威胁对比', f]), a);
      if (b > a) set(stat, ['世界', '威胁对比', f], a);
    }
    // 身体记录与受孕窗风险由身体记录结算模块恢复，只按核准反馈计入新增风险。
  };

  const 限制单轮变动 = (当前, 上轮, 字段) => {
    const 旧 = num(上轮?.[字段] ?? NaN, NaN), 新 = num(当前[字段] ?? NaN, NaN);
    if (Math.abs(新 - 旧) > 人物数值单轮上限) {
      当前[字段] = clamp(新, 旧 - 人物数值单轮上限, 旧 + 人物数值单轮上限);
    }
  };

  const 核对女性名分伴侣 = (stat, 前) => {
    for (const [名, 人] of Object.entries(stat.人物 ?? {})) {
      if (!plain(人?.情感) || 人.性别 === '男' || (人.性别 !== '女' && (!已知人物.includes(名) || 已知男.includes(名)))) continue;
      const 原 = 前?.人物?.[名]?.情感?.名分伴侣;
      const 新 = 人.情感.名分伴侣;
      if (新 === 原 || 新 === undefined) continue;
      // 多人写入只能由玩家明确选择一位后修正，避免替存档选择关系。
      人.情感.名分伴侣 = 单一名分伴侣(新) ?? 原 ?? '无';
    }
  };

  const 结算人物数值 = (stat, 前) => {
    if (!plain(前)) return;
    const 开局 = 前.开局;
    const 今天 = num(stat.世界?.天数, 1);
    for (const [名, 人] of Object.entries(stat.人物 ?? {})) {
      const 前人 = 前.人物?.[名];
      const 前忠 = 前人?.忠诚, 忠 = 人?.忠诚;
      if (plain(忠)) {
        if (!开局字段待补(前, '人物', 名, '忠诚', '忠心')) 限制单轮变动(忠, 前忠, '忠心');
        if (num(前忠?.忠心, 0) >= 100) 忠.忠心 = 100;   // 忠心到 100 后不再下降
        忠.忠心历史最高 = Math.max(num(前忠?.忠心历史最高, 0), num(忠.忠心, 0));
      }
      const 前情 = 前人?.情感, 情 = 人?.情感;
      if (!plain(情)) continue;
      if (!开局字段待补(前, '人物', 名, '情感', '爱意')) 限制单轮变动(情, 前情, '爱意');
      const 补全堕落 = 开局字段待补(前, '人物', 名, '情感', '堕落');
      if (!补全堕落) 限制单轮变动(情, 前情, '堕落');
      if (plain(前情)) {
        情.堕落日 = num(前情.堕落日, 0);
        情.堕落当日涨幅 = num(前情.堕落当日涨幅, 0);
        const 旧 = num(前情.堕落 ?? NaN, NaN), 新 = num(情.堕落 ?? NaN, NaN);
        if (!补全堕落 && 开局?.已完成 === true && 新 > 旧) {
          const 已涨 = 情.堕落日 === 今天 ? 情.堕落当日涨幅 : 0;
          const 增 = clamp(新 - 旧, 0, Math.max(0, 堕落单日上限 - 已涨));
          情.堕落 = Math.min(100, 旧 + 增);
          情.堕落日 = 今天;
          情.堕落当日涨幅 = 已涨 + 增;
        }
      }
      情.爱意历史最高 = Math.max(num(前情?.爱意历史最高, 0), num(情.爱意, 0));
      for (const [对象, 份] of Object.entries(情.心上人 ?? {})) {
        if (!plain(份)) continue;
        const 前份 = 前情?.心上人?.[对象];
        if (!开局字段待补(前, '人物', 名, '情感', '心上人', 对象, '爱意')) 限制单轮变动(份, 前份, '爱意');
        份.历史最高 = Math.max(num(前份?.历史最高, 0), num(份.爱意, 0));
      }
    }
  };
