import { 规范外在, 衣着部位 } from './衣着.ts'; // @inline
import { 使用衣着记录 } from './衣着范围.ts'; // @inline
declare const 读快照变量: typeof import('./楼层快照').读快照变量;
declare const 写快照变量: typeof import('./楼层快照').写快照变量;

type 衣着部位名 = (typeof 衣着部位)[number];
type 衣着档案 = { 选项: VariableOptionMessage & { message_id: number }; 状态: Record<string, any> };
type 衣着编辑目标 = { 名: string; 部位: 衣着部位名; 聊天: string; 楼层: number; 页: number; 原值: string };

export function 衣着显示(外在: unknown, 名: string, esc: (文本: string) => string, 可编辑 = true) {
  const { 衣着, _衣着旧记录 } = 规范外在(外在);
  const 行 = 衣着部位.map(部位 => {
    const 编辑属性 = 可编辑 ? ` data-outfit-person="${esc(名)}" data-outfit-part="${部位}" tabindex="0" role="button" title="双击编辑"` : '';
    return `<div${编辑属性}><dt>${部位}</dt><dd>${esc(衣着[部位] || '未记录')}</dd></div>`;
  }).join('');
  const 旧 = _衣着旧记录 && !/^[{\[]/.test(_衣着旧记录) ? _衣着旧记录 : '';
  return { 行, 旧 };
}

function 本楼消息页(楼层: number) {
  return getChatMessages(楼层, { include_swipes: true })[0]?.swipe_id ?? 0;
}

function 写入衣着(变量: Record<string, any>, { 名, 部位 }: 衣着编辑目标, 文本: string) {
  const 人 = 变量.stat_data?.人物?.[名];
  if (!人 || typeof 人 !== 'object') return false;
  if (!使用衣着记录(名, 人.性别)) return false;
  const 外在 = 规范外在(人.外在);
  外在.衣着[部位] = 文本;
  人.外在 = 规范外在(外在);
  return true;
}

function 保存衣着(选项: 衣着档案['选项'], 目标: 衣着编辑目标, 文本: string) {
  const 楼层变量 = 读快照变量(选项);
  if (!写入衣着(楼层变量, 目标, 文本)) throw new Error('找不到这名人物');
  const 聊天选项 = { type: 'chat' } as const;
  const 聊天原值 = getVariables(聊天选项);
  const 镜像 = structuredClone(聊天原值);
  const 改镜像 = 写入衣着(镜像, 目标, 文本);
  if (改镜像) replaceVariables(镜像, 聊天选项);
  try {
    写快照变量(楼层变量, 选项);
    if (typeof eventEmit === 'function') void eventEmit('xingyun_stat_edited', 选项.message_id)?.catch(error => console.warn('[星陨之后·衣着] 刷新事件失败', error));
  } catch (error) {
    if (改镜像) {
      try { replaceVariables(聊天原值, 聊天选项); }
      catch (回滚错误) { console.error('[星陨之后·衣着] 恢复聊天变量失败', 回滚错误); }
    }
    throw error;
  }
}

export function 挂衣着编辑(列表: HTMLElement, 挂载点: HTMLElement, 读档: () => 衣着档案 | null, 刷新: () => void) {
  const 文档 = 列表.ownerDocument;
  const 视窗 = 文档.defaultView!;
  const 对话框 = 文档.createElement('dialog');
  对话框.className = 'outfit-editor';
  对话框.setAttribute('aria-labelledby', 'outfit-editor-title');
  对话框.innerHTML = `<form><b id="outfit-editor-title"></b>
    <label>衣着<input name="outfit" type="text" placeholder="留空显示未记录"></label>
    <div class="outfit-editor-status" role="status"></div>
    <div class="outfit-editor-actions"><button type="button" data-cancel-outfit>取消</button><button type="submit">保存</button></div>
  </form>`;
  挂载点.append(对话框);
  const 标题 = 对话框.querySelector<HTMLElement>('b')!;
  const 输入 = 对话框.querySelector<HTMLInputElement>('input')!;
  const 提示 = 对话框.querySelector<HTMLElement>('[role=status]')!;
  const 解绑 = new AbortController();
  const 监听选项 = { signal: 解绑.signal };
  let 编辑中: 衣着编辑目标 | undefined;
  let 上次点击: { 目标: 衣着编辑目标; 时间: number } | undefined;

  const 找行 = (target: EventTarget | null) => (target as Element | null)?.closest?.<HTMLElement>('[data-outfit-part]');
  const 同一档案 = (档: 衣着档案 | null, 目标: 衣着编辑目标) => Boolean(
    档?.选项.message_id === 目标.楼层 && SillyTavern.getCurrentChatId() === 目标.聊天
    && 本楼消息页(目标.楼层) === 目标.页 && Object.hasOwn(档.状态.人物 ?? {}, 目标.名) && 档.状态.人物[目标.名],
  );
  const 取目标 = (事件: Event) => {
    const 行 = 找行(事件.target);
    if (!行 || 对话框.open) return;
    const 名 = 行.dataset.outfitPerson, 部位 = 行.dataset.outfitPart as 衣着部位名;
    if (!名 || !衣着部位.includes(部位)) return;
    const 档 = 读档();
    const 人 = 档?.状态.人物?.[名];
    if (!档 || !人) return;
    if (!使用衣着记录(名, 人.性别)) return;
    const 楼层 = 档.选项.message_id;
    return { 名, 部位, 聊天: SillyTavern.getCurrentChatId(), 楼层, 页: 本楼消息页(楼层), 原值: 规范外在(人.外在).衣着[部位] };
  };
  const 打开编辑 = (目标: 衣着编辑目标) => {
    上次点击 = undefined;
    编辑中 = 目标;
    标题.textContent = `编辑${目标.部位}衣着`;
    输入.value = 目标.原值;
    提示.textContent = '';
    对话框.showModal();
    输入.focus();
    输入.select();
  };

  // 连续两次点击也按人物和部位匹配，触屏和重新渲染后的衣着行都能识别。
  列表.addEventListener('click', event => {
    if (event.button !== 0 || event.detail === 0) return;
    const 目标 = 取目标(event);
    const 前次 = 上次点击;
    上次点击 = 目标 ? { 目标, 时间: event.timeStamp } : undefined;
    if (!目标 || !前次 || event.timeStamp - 前次.时间 > 500) return;
    const 前 = 前次.目标;
    if (前.名 === 目标.名 && 前.部位 === 目标.部位 && 前.聊天 === 目标.聊天 && 前.楼层 === 目标.楼层 && 前.页 === 目标.页) 打开编辑(目标);
  }, 监听选项);
  列表.addEventListener('dblclick', event => {
    if (event.button !== 0) return;
    const 目标 = 取目标(event);
    if (目标) 打开编辑(目标);
  }, 监听选项);
  列表.addEventListener('keydown', event => {
    if (event.repeat || !['Enter', ' '].includes(event.key)) return;
    const 目标 = 取目标(event);
    if (!目标) return;
    event.preventDefault();
    打开编辑(目标);
  }, 监听选项);

  对话框.querySelector('[data-cancel-outfit]')!.addEventListener('click', () => 对话框.close());
  对话框.addEventListener('close', () => { 编辑中 = undefined; });
  对话框.addEventListener('submit', event => {
    event.preventDefault();
    if (!对话框.open || !编辑中) return;
    const 目标 = 编辑中;
    if (视窗.parent.document.body.dataset.generating || (typeof Mvu !== 'undefined' && Mvu.isDuringExtraAnalysis?.())) {
      提示.textContent = '请等当前回复和变量更新完成后再保存。';
      return;
    }
    const 档 = 读档();
    if (!档 || !同一档案(档, 目标) || 规范外在(档.状态.人物[目标.名].外在).衣着[目标.部位] !== 目标.原值) {
      提示.textContent = '这项记录已变化，请重新打开后编辑。';
      return;
    }
    try {
      保存衣着(档.选项, 目标, 输入.value);
    } catch (error) {
      console.error('[星陨之后·衣着] 保存失败', error);
      提示.textContent = '保存失败，请重试。';
      return;
    }
    对话框.close();
    刷新();
  });
  return () => {
    解绑.abort();
    对话框.remove();
  };
}
