  // 内部保留人物原键，生成请求时按本局显示名渲染剧情文字。
  const 归名 = stat => {
    const 表 = 反名(stat); if (!表.length) return;
    const 人们 = stat.人物 ?? {};
    for (const [原, 新] of 表) {           // AI 新建了以新名字为键的人物：并回原键
      if (plain(人们[新])) { 人们[原] = plain(人们[原]) ? { ...人们[新], ...人们[原] } : 人们[新]; delete 人们[新]; }
    }
    for (const 人 of Object.values(人们)) {
      if (!plain(人)) continue;
      const 情 = 人.情感;
      if (plain(情)) {
        情.心爱之人 = 归名串(情.心爱之人, 表); 情.名分伴侣 = 归名串(情.名分伴侣, 表);
        if (plain(情.心上人)) for (const [原, 新] of 表) if (情.心上人[新] !== undefined) { if (情.心上人[原] === undefined) 情.心上人[原] = 情.心上人[新]; delete 情.心上人[新]; }
        if (plain(情.契约)) for (const 约 of Object.values(情.契约)) if (plain(约)) 约.立约者 = 归名串(约.立约者, 表);
      }
      人.名分伴侣 = 归名串(人.名分伴侣, 表);
      if (plain(人.忠诚)) 人.忠诚.效忠对象 = 归名串(人.忠诚.效忠对象, 表);
    }
    if (Array.isArray(stat.全局?.欲系知情者)) stat.全局.欲系知情者 = stat.全局.欲系知情者.map(v => 归名串(v, 表));
  };
  const 换请求显示名 = (文本, 表 = []) => {
    if (!表.length) return 文本;
    const 技术块 = /<星陨之后·(当前变量|变量更新规则|变量更新细则|变量输出格式|玩法写入协议|开局写入|人物与支线)>[\s\S]*?<\/星陨之后·\1>|<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>/gi;
    let 起点 = 0, 结果 = '';
    for (const 匹配 of 文本.matchAll(技术块)) {
      结果 += 换名(文本.slice(起点, 匹配.index), 表) + 匹配[0];
      起点 = 匹配.index + 匹配[0].length;
    }
    return 结果 + 换名(文本.slice(起点), 表);
  };
