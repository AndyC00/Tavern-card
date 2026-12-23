type 待删NPC = { 名: string; 聊天: string; 楼层: number; 消息页: number; 指纹: string; 数据库行: ReturnType<typeof 查NPC数据库行>; 数据库提示: string; 数据库身份: string };
const 删除对话框 = 选('#npc-delete-dialog') as HTMLDialogElement;
const 删除标题 = 选('#npc-delete-title') as HTMLElement;
const 删除提示 = 选('#npc-delete-error') as HTMLElement;
const 删除说明 = 选('#npc-delete-note') as HTMLElement;
const 删除确认 = 删除对话框.querySelector('button[type="submit"]') as HTMLButtonElement;
let 待删除: 待删NPC | undefined, 删除忙 = false, 删除完成 = false;
const 消息页 = (楼层: number) => getChatMessages(楼层, { include_swipes: true })[0]?.swipe_id ?? 0;

const 预览删除NPC = (名: string) => {
  校验新版聊天();
  const 楼 = 读状态楼层();
  if (!楼 || !是NPC(楼.状态, 名)) throw Error('当前存档中没有这名 NPC');
  let 数据库行: ReturnType<typeof 查NPC数据库行> = [], 数据库提示 = '', 数据库身份 = '';
  try {
    数据库行 = 查NPC数据库行(宿窗.AutoCardUpdaterAPI.exportTableAsJson(), 名);
    数据库身份 = JSON.stringify(宿窗.AutoCardUpdaterAPI.getTableHistoryContext());
  } catch { 数据库提示 = '数据库未启用或接口不兼容，无法确认数据库旧档案。'; }
  const 阻塞 = NPC删除阻塞(楼.状态, 名);
  删除标题.textContent = '删除「' + 换名(名, 改名映射(楼.状态)) + '」？';
  删除说明.textContent = 阻塞.length ? '请先处理以下关联事项。' : '清理人物、联系人、年龄、关系和当前存档图片关联。数据库档案 ' + 数据库行.length + ' 条。保留历史聊天和纪要原文。同一聊天其他备选共用的数据库也会受影响，之后可创建同名新人。';
  删除提示.textContent = 阻塞.length ? 阻塞.join('\n') : 数据库提示;
  删除确认.disabled = 阻塞.length > 0;
  删除确认.textContent = '确认删除';
  删除完成 = false;
  待删除 = { 名, 聊天: SillyTavern.getCurrentChatId(), 楼层: 楼.选项.message_id, 消息页: 消息页(楼.选项.message_id), 指纹: JSON.stringify(楼.状态), 数据库行, 数据库提示, 数据库身份 };
};

const 删除当前NPC资料 = async (票: 待删NPC) => {
  校验新版聊天();
  const { 名, 楼层, 聊天, 数据库行 } = 票;
  const 选项 = { type: 'message', message_id: 楼层 } as const;
  const 楼层变量 = structuredClone(读快照变量(选项)), 状态 = 楼层变量.stat_data;
  const 阻塞 = NPC删除阻塞(状态, 名);
  if (阻塞.length) throw Error(阻塞.join('\n'));
  const 原负重 = 计算背包负重(状态, 同场同行队友(状态).length);
  登记NPC删除(状态, 名, 楼层, 票.消息页, 数据库行.flatMap(行 => 行.别称));
  清理NPC变量(楼层变量, 名, 年龄变量);
  更新离队超重警告(状态, 原负重, 计算背包负重(状态, 同场同行队友(状态).length), 楼层, JSON.stringify([聊天, 楼层, 票.消息页]));
  const 聊天选项 = { type: 'chat' } as const;
  const 聊天原值 = getVariables(聊天选项), 聊天新值 = structuredClone(聊天原值);
  清理NPC变量(聊天新值, 名, 年龄变量);
  校验新版聊天();
  replaceVariables(聊天新值, 聊天选项);
  try { 写快照变量(楼层变量, 选项); }
  catch (error) { replaceVariables(聊天原值, 聊天选项); throw error; }
  解除NPC图片(名);
  await Promise.allSettled([eventEmit('xingyun_npc_deleted', { 聊天, 楼层, 名 }), eventEmit('xingyun_stat_edited', 楼层)]);
  let 数据库结果 = 票.数据库提示;
  const 有效 = () => {
    const 楼 = 读状态楼层();
    return 聊天 === SillyTavern.getCurrentChatId() && 楼.选项.message_id === 楼层 && 消息页(楼层) === 票.消息页 &&
      !Object.hasOwn(楼.状态.人物, 名) && JSON.stringify(楼.状态.记录.NPC删除记录) === JSON.stringify(状态.记录.NPC删除记录);
  };
  if (!数据库结果) try {
    const API = 宿窗.AutoCardUpdaterAPI;
    if (typeof API.getTableHistoryContext !== 'function' || typeof API.deleteRow !== 'function' || typeof API.refreshDataAndWorldbook !== 'function') throw Error('数据库版本不支持完整清理');
    if (API.getTableHistoryContext()?.chatId !== 聊天) throw Error('数据库聊天尚未就绪或不一致');
    if (JSON.stringify(API.getTableHistoryContext()) !== 票.数据库身份) throw Error('数据库来源已变化，未执行数据库删除');
    数据库结果 = await 删除NPC数据库行(API, 数据库行, 有效);
  } catch (error) { 数据库结果 = String(error) + '。数据库旧资料可能仍在。'; }
  return '当前存档的人物资料及关系已清理，头像和相册已解除关联。' + 数据库结果;
};

选('#body').addEventListener('click', (event: MouseEvent) => {
  const 按钮 = (event.target as Element).closest<HTMLElement>('[data-npc-delete]');
  const 名 = 按钮?.dataset.npcDelete;
  if (!名 || 删除对话框.open || 当前 !== 'NPC:' + 名) return;
  try { 预览删除NPC(名); 删除对话框.showModal(); }
  catch (error) { console.warn('[星陨之后·手机] 删除预览失败', error); }
});
选('#npc-delete-cancel').addEventListener('click', () => { if (!删除忙) 删除对话框.close(); });
删除对话框.addEventListener('cancel', event => { if (删除忙) event.preventDefault(); });
删除对话框.addEventListener('submit', async event => {
  event.preventDefault();
  if (删除完成) { 删除对话框.close(); return; }
  if (!删除对话框.open || !待删除 || 删除忙 || 删除确认.disabled) return;
  const 票 = 待删除, 楼 = 读状态楼层();
  if (!新版聊天可写()) { 删除提示.textContent = 旧局停写提示; return; }
  if (宿.body.dataset.generating || (typeof Mvu !== 'undefined' && Mvu.isDuringExtraAnalysis?.())) { 删除提示.textContent = '请等当前回复和变量更新完成后再确认。'; return; }
  if (票.聊天 !== SillyTavern.getCurrentChatId() || 当前 !== 'NPC:' + 票.名 || 楼?.选项.message_id !== 票.楼层 || 消息页(票.楼层) !== 票.消息页 || JSON.stringify(楼.状态) !== 票.指纹) { 删除提示.textContent = '当前存档或人物已变化，请取消后重新确认。'; return; }
  删除忙 = true; 删除确认.disabled = true; 删除确认.textContent = '正在删除…';
  try {
    const 结果 = await 删除当前NPC资料(票);
    if (票.聊天 !== SillyTavern.getCurrentChatId()) { 删除对话框.close(); return; }
    删除完成 = true; 待删除 = undefined;
    删除标题.textContent = '人物已删除'; 删除说明.textContent = 结果; 删除提示.textContent = '';
    导航手机('NPC', 手机交互状态.键盘操作());
  } catch (error) { 删除提示.textContent = '删除未完成。' + String(error); }
  finally { 删除忙 = false; 删除确认.disabled = false; 删除确认.textContent = 删除完成 ? '关闭' : '确认删除'; }
});
