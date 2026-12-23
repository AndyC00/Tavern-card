  // ---------- 底部状态栏占位：给新的 AI 回复补上 ----------
  const 补占位 = id => {
    try {
      if (typeof getChatMessages !== 'function' || typeof setChatMessages !== 'function') return;
      const 楼 = Number(id);
      if (!Number.isFinite(楼) || 楼 <= 0) return;
      if (typeof 新版聊天可写 !== 'function' || !新版聊天可写()) return;
      const m = getChatMessages(楼)?.[0];
      if (!m || m.role !== 'assistant' || String(m.message).includes(占位)) return;
      setChatMessages([{ message_id: 楼, message: String(m.message).replace(/\s+$/, '') + '\n\n' + 占位 }], { refresh: 'affected' });
    } catch (e) { console.error('[星陨之后·状态栏] 补占位失败', e); }
  };
