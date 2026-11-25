  const 聚落条目字段 = ['规矩', '流言'];
  const 同一聚落条目 = (甲, 乙) => 甲 === 乙 || Boolean(甲 && 乙 && 甲.标题 === 乙.标题 && 甲.正文 === 乙.正文);
  const 有效聚落条目 = 项 => plain(项)
    && typeof 项.标题 === 'string' && 项.标题.trim() && 项.标题.length <= 聚落标题上限
    && typeof 项.正文 === 'string' && 项.正文.trim() && 项.正文.length <= 聚落正文上限;

  const 准备聚落条目 = (聚落, commands) => {
    for (const 字段 of 聚落条目字段) 聚落[字段] ??= {};
    for (let i = commands.length - 1; i >= 0; i--) {
      const 命令 = commands[i];
      const 路径 = (命令.type === 'move' ? 命令.args.slice(0, 2) : 命令.args.slice(0, 1)).map(拆路径);
      // 只准修改单条或其字段，整组替换会覆盖既有条目。
      if (路径.some(([根, 字段, 键, 属性, ...余]) => 根 === '聚落' && 聚落条目字段.includes(字段)
        && (!键 || !是聚落条目键(键) || (属性 && !['标题', '正文'].includes(属性)) || 余.length))) {
        commands.splice(i, 1);
      }
    }
  };

  const 结算聚落条目 = (stat, 前) => {
    const 聚落 = stat.聚落;
    if (!plain(聚落) || !plain(前)) return;
    for (const 字段 of 聚落条目字段) {
      const 旧 = plain(前.聚落?.[字段]) ? 前.聚落[字段] : {};
      const 候选 = plain(聚落[字段]) ? 聚落[字段] : 旧;
      const 新 = {};
      for (const [键, 项] of Object.entries(候选)) {
        if (!是聚落条目键(键)) continue;
        if (!有效聚落条目(项)) {
          if (Object.hasOwn(旧, 键)) 新[键] = 旧[键];
          continue;
        }
        const 条目 = { 标题: 项.标题.trim(), 正文: 项.正文.trim() };
        if (!Object.hasOwn(旧, 键) && Object.values(旧).some(旧项 => 同一聚落条目(旧项, 条目))) continue;
        新[键] = 条目;
      }
      const 改动 = [...new Set([...Object.keys(旧), ...Object.keys(新)])].filter(键 => !同一聚落条目(旧[键], 新[键]));
      if (!改动.length) {
        聚落[字段] = clone(旧);
      } else if (改动.length === 1) {
        聚落[字段] = 新;
      } else {
        // 多条补丁时只保留第一项实际变化，其余沿用上轮。
        const 键 = 改动[0];
        const 保留 = clone(旧);
        if (Object.hasOwn(新, 键)) 保留[键] = 新[键];
        else delete 保留[键];
        聚落[字段] = 保留;
      }
    }
  };
