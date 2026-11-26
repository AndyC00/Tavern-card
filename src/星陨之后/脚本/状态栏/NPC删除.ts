  type 待删NPC = { 名: string; 聊天: string; 楼层: number; 消息页: number };

  const 删除对话框 = 选('#npc-delete-dialog') as HTMLDialogElement;
  const 删除标题 = 选('#npc-delete-title') as HTMLElement;
  const 删除提示 = 选('#npc-delete-error') as HTMLElement;
  let 待删除: 待删NPC | undefined;

  const 清理NPC资料 = (变量: Record<string, any>, 名: string) => {
    const 表 = [变量[年龄变量]];
    for (const 数据 of [变量.stat_data, 变量.display_data, 变量.delta_data]) {
      表.push(数据?.人物, 数据?.通讯?.联系人);
    }
    let 改动 = false;
    for (const 记录 of 表) {
      if (记录 && typeof 记录 === 'object' && Object.hasOwn(记录, 名)) {
        delete 记录[名];
        改动 = true;
      }
    }
    return 改动;
  };

  const 删除当前NPC资料 = (选项: VariableOptionMessage & { message_id: number }, 名: string) => {
    const 楼层变量 = 读快照变量(选项);
    if (!是NPC(楼层变量.stat_data, 名)) throw new Error('当前存档中没有这名 NPC');
    const 状态 = 楼层变量.stat_data;
    const 原负重 = 计算背包负重(状态, 同场同行队友(状态).length);
    清理NPC资料(楼层变量, 名);
    const 楼层 = 选项.message_id;
    const 种子 = JSON.stringify([SillyTavern.getCurrentChatId(), 楼层, 消息页(楼层)]);
    更新离队超重警告(状态, 原负重, 计算背包负重(状态, 同场同行队友(状态).length), 楼层, 种子);

    const 聊天选项 = { type: 'chat' } as const;
    const 聊天原值 = getVariables(聊天选项);
    const 聊天新值 = structuredClone(聊天原值);
    const 改聊天 = 清理NPC资料(聊天新值, 名);
    if (改聊天) replaceVariables(聊天新值, 聊天选项);
    try {
      写快照变量(楼层变量, 选项);
      void eventEmit('xingyun_stat_edited', 选项.message_id).catch(error => console.warn('[星陨之后·手机] 刷新事件失败', error));
    } catch (error) {
      if (改聊天) {
        try { replaceVariables(聊天原值, 聊天选项); }
        catch (回滚错误) { console.error('[星陨之后·手机] 恢复聊天变量失败', 回滚错误); }
      }
      throw error;
    }
  };

  const 消息页 = (楼层: number) => getChatMessages(楼层, { include_swipes: true })[0]?.swipe_id ?? 0;

  选('#body').addEventListener('click', (event: MouseEvent) => {
    const 按钮 = (event.target as Element).closest<HTMLElement>('[data-npc-delete]');
    const 名 = 按钮?.dataset.npcDelete;
    if (!名 || 删除对话框.open || 当前 !== `NPC:${名}`) return;
    const 楼 = 读状态楼层();
    if (!楼 || !是NPC(楼.状态, 名)) return;
    const 聊天 = SillyTavern.getCurrentChatId();
    const 楼层 = 楼.选项.message_id;
    待删除 = { 名, 聊天, 楼层, 消息页: 消息页(楼层) };
    删除标题.textContent = `删除「${换名(名, 改名映射(楼.状态))}」？`;
    删除提示.textContent = '';
    删除对话框.showModal();
  });

  选('#npc-delete-cancel').addEventListener('click', () => 删除对话框.close());
  删除对话框.addEventListener('submit', event => {
    event.preventDefault();
    if (!删除对话框.open || !待删除) return;
    const { 名, 聊天, 楼层, 消息页: 原页 } = 待删除;
    if (宿.body.dataset.generating || (typeof Mvu !== 'undefined' && Mvu.isDuringExtraAnalysis?.())) {
      删除提示.textContent = '请等当前回复和变量更新完成后再确认。';
      return;
    }
    const 楼 = 读状态楼层();
    if (聊天 !== SillyTavern.getCurrentChatId() || 当前 !== `NPC:${名}` || 楼?.选项.message_id !== 楼层 || 消息页(楼层) !== 原页 || !是NPC(楼.状态, 名)) {
      删除提示.textContent = '当前存档或人物已变化，请取消后重新确认。';
      return;
    }
    try {
      删除当前NPC资料(楼.选项, 名);
      console.info('[星陨之后·手机] 已删除当前存档的 NPC');
    } catch (error) {
      console.error('[星陨之后·手机] 删除 NPC 失败', error);
      删除提示.textContent = '删除失败，请重试。';
      return;
    }
    待删除 = undefined;
    删除对话框.close();
    当前 = 'NPC';
    存.放('星陨手机·当前', 当前);
    渲染(true);
    选('#body').scrollTop = 0;
  });
