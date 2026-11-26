  let 上次本轮参考;
  function 渲染本轮参考(楼层) {
    const 消息 = 楼层 >= 0 && typeof getChatMessages === 'function' ? getChatMessages(楼层)[0] : undefined;
    const 参考 = 消息?.extra?.xingyun_plot_reference;
    const 面板 = 选('#plot-reference');
    if (!面板) return;
    const 可显示 = Array.isArray(参考?.纪要) && Array.isArray(参考?.补充);
    面板.hidden = !可显示;
    if (!可显示) return;
    const 签名 = JSON.stringify(参考);
    if (签名 === 上次本轮参考) return;
    上次本轮参考 = 签名;

    const 描述 = { 跳过: '助手未调用', 不可用: '助手未接入或未启用', 成功: '助手已完成', 失败: '助手失败，正文已继续' }[参考.结果];
    const 连接 = ['UnbirthDB', '正文 AI'].includes(参考.连接) ? ` · ${参考.连接}` : '';
    const 耗时 = Number.isFinite(参考.耗时) && 参考.耗时 >= 0 ? ` · 请求 ${参考.耗时} 毫秒` : '';
    选('#plot-reference-summary').textContent = `本轮参考 · 纪要 ${参考.纪要.length} · 补充 ${参考.补充.length} · ${描述 ?? '状态未知'}${连接}${耗时}`;
    const 内容 = 选('#plot-reference-content');
    内容.replaceChildren();
    const 条目 = [
      ...参考.纪要.map(项 => ({ 标题: `${项.编号} · ${项.来源}`, 正文: 项.摘要 })),
      ...参考.补充.map(项 => ({ 标题: `${项.待核实 ? '待核实' : '补充'} · ${项.依据.join('、')}`, 正文: 项.内容 })),
    ];
    for (const 项 of 条目) {
      const 段 = document.createElement('p');
      const 标题 = document.createElement('strong');
      标题.textContent = 项.标题;
      段.append(标题, document.createElement('br'), String(项.正文 ?? ''));
      内容.append(段);
    }
    if (!条目.length) 内容.textContent = '本轮没有附加参考资料。';
  }
