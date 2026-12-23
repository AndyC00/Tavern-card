const 开局页标题 = '<title>星陨之后·开局档案</title>';
const 首幕重试按钮 = 'id="重试第一幕"';

function 读取待恢复开局页() {
  const 末楼 = getLastMessageId();
  if (末楼 < 0 || 末楼 > 2) return;
  const 原档 = getVariables({ type: 'message', message_id: 0 }).stat_data;
  if (!原档?.开局?.已完成 || 原档.全局?.结构版本 !== 2) return;
  const 首楼 = getChatMessages(0, { include_swipes: true })[0];
  const 文 = 首楼?.swipes?.[首楼.swipe_id];
  if (首楼?.role !== 'assistant' || typeof 文 !== 'string' || !文.includes(开局页标题) || 文.includes(首幕重试按钮) ||
      !文.includes('window.__星陨开局__') || !/^```html\s*[\s\S]*\r?\n```\s*$/.test(文)) return;
  if (末楼 >= 1) {
    const 开局楼 = getChatMessages(1)[0];
    if (开局楼?.role !== 'user' || 开局楼.is_hidden || !/^【开局】(?:陆知行|季伯常)路线｜/.test(开局楼.message)) return;
  }
  if (末楼 === 2) {
    const 首幕 = getChatMessages(2)[0];
    if (首幕?.role !== 'assistant' || 首幕.is_hidden || 首幕.message.replace(变量块, '').replace(/<StatusPlaceHolderImpl\s*\/>/gi, '').trim()) return;
  }
  return { 文, 页: 首楼.swipe_id };
}

function 挂旧开局页恢复() {
  let 版本 = 0;
  const 恢复 = async () => {
    const 当前版本 = ++版本;
    try {
      const 旧页 = 读取待恢复开局页();
      if (!旧页 || window.parent.document.body.dataset.generating) return;
      const 聊天 = SillyTavern.getCurrentChatId();
      const { first_messages: 开场 } = await getCharacter('current');
      const 新页 = 开场.find(文 => 文.includes(开局页标题) && 文.includes(首幕重试按钮));
      if (!新页 || 版本 !== 当前版本 || 聊天 !== SillyTavern.getCurrentChatId() || window.parent.document.body.dataset.generating) return;
      const 最新 = 读取待恢复开局页();
      if (最新?.文 === 旧页.文 && 最新.页 === 旧页.页) {
        await setChatMessages([{ message_id: 0, swipe_id: 旧页.页, message: 新页 }], { refresh: 'affected' });
      }
    } catch (error) {
      console.warn('[星陨之后·开局] 无法刷新旧档开局页', error);
    }
  };
  const 切换 = eventOn(tavern_events.CHAT_CHANGED, 恢复);
  $(window).one('pagehide', () => { 版本++; 切换.stop(); });
  void 恢复();
}
