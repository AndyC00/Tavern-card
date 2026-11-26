export type 界面草稿票据 = { 聊天: string; 楼层: number; 页: number; 正文: string };
export type 界面草稿行 = { 编号: string; 字段: Record<string, string> };
export type 界面草稿原值 = { 字段: Record<string, string>; 清单: Record<string, 界面草稿行[]>; 展开: boolean; 已输入?: boolean };
export type 界面草稿 = {
  编号: string; 键: string; 票据: 界面草稿票据; 类型: string; 记录: string; 原值: 界面草稿原值; 默认字段: Record<string, string>;
  提示: string; 忙碌: string; 请求: number;
};
type 草稿会话 = { 聊天: string; 草稿: Map<string, 界面草稿>; 序号: number; 已监听: boolean };

// 只挂在宿主 window 内存上；不写浏览器存储或 MVU。宿主监听不随消息 iframe 销毁。
function 界面草稿会话() {
  const 宿 = (window.parent ?? window) as Window & { __xingyunUiDrafts?: 草稿会话 };
  const 聊天 = typeof SillyTavern !== 'undefined' ? SillyTavern.getCurrentChatId() : '';
  const 会话 = 宿.__xingyunUiDrafts ??= { 聊天, 草稿: new Map(), 序号: 0, 已监听: false };
  if (会话.聊天 !== 聊天) { 会话.草稿.clear(); 会话.聊天 = 聊天; }
  if (!会话.已监听 && typeof SillyTavern !== 'undefined' && SillyTavern.eventSource) {
    会话.已监听 = true;
    SillyTavern.eventSource.on(tavern_events.CHAT_CHANGED, () => {
      会话.草稿.clear();
      会话.聊天 = SillyTavern.getCurrentChatId();
    });
  }
  return 会话;
}

export function 取界面草稿(票据: 界面草稿票据, 类型: string, 记录 = '', 初值: Record<string, string> = {}) {
  const 会话 = 界面草稿会话();
  if (票据.聊天 !== 会话.聊天) return undefined;
  const 键 = JSON.stringify([票据.聊天, 票据.楼层, 票据.页, 票据.正文, 类型, 记录]);
  let 草稿 = 会话.草稿.get(键);
  if (!草稿) {
    草稿 = { 编号: `draft-${++会话.序号}`, 键, 票据: { 聊天: 票据.聊天, 楼层: 票据.楼层, 页: 票据.页, 正文: 票据.正文 }, 类型, 记录,
      原值: { 字段: { ...初值 }, 清单: {}, 展开: false }, 默认字段: { ...初值 }, 提示: '', 忙碌: '', 请求: 0 };
    会话.草稿.set(键, 草稿);
  }
  return 草稿;
}

export function 找界面草稿(编号: string) {
  return Array.from(界面草稿会话().草稿.values()).find(草稿 => 草稿.编号 === 编号);
}

export function 旧正文草稿(当前: 界面草稿) {
  return Array.from(界面草稿会话().草稿.values()).filter(草稿 => 草稿 !== 当前 && 草稿.类型 === 当前.类型 && 草稿.记录 === 当前.记录 &&
    草稿.票据.聊天 === 当前.票据.聊天 && 草稿.票据.楼层 === 当前.票据.楼层 && 有界面草稿原值(草稿));
}

export function 有界面草稿原值(草稿: 界面草稿) {
  return Boolean(草稿.原值.已输入) || Object.entries(草稿.原值.字段).some(([名, 值]) => 值 !== (草稿.默认字段[名] ?? '')) ||
    Object.values(草稿.原值.清单).some(行 => 行.length > 0);
}

export function 复制界面草稿(来源: 界面草稿, 目标: 界面草稿, 确认: () => boolean) {
  if (来源.票据.聊天 !== 目标.票据.聊天 || 来源.票据.楼层 !== 目标.票据.楼层 ||
    来源.类型 !== 目标.类型 || 来源.记录 !== 目标.记录 || 目标.忙碌 || !找界面草稿(来源.编号) || !找界面草稿(目标.编号)) return false;
  if (有界面草稿原值(目标) && !确认()) return false;
  // 白名单只复制原始输入，不复制票据、忙碌、请求或任何操作结果。
  目标.原值 = JSON.parse(JSON.stringify(来源.原值));
  目标.提示 = '已复制原始输入，请核对当前正文、对象和物品后再提交。';
  return true;
}

export function 新界面草稿行(草稿: 界面草稿, 清单: string) {
  const 行 = { 编号: `row-${++界面草稿会话().序号}`, 字段: { 数量: '1' } };
  (草稿.原值.清单[清单] ??= []).push(行);
  return 行;
}

export function 开始界面草稿请求(草稿: 界面草稿, 提示: string) {
  if (草稿.忙碌 || 找界面草稿(草稿.编号) !== 草稿) return undefined;
  草稿.忙碌 = 提示; 草稿.提示 = '';
  return 草稿.请求 = ++界面草稿会话().序号;
}

export function 完成界面草稿请求(草稿: 界面草稿, 请求: number, 提示: string, 成功 = false) {
  if (!请求 || 找界面草稿(草稿.编号) !== 草稿 || 草稿.请求 !== 请求) return false;
  草稿.忙碌 = ''; 草稿.提示 = 提示; 草稿.请求 = 0;
  if (成功) 草稿.原值 = { 字段: {}, 清单: {}, 展开: false };
  return true;
}

// 输入/行号组成焦点地址，不依赖已被替换的 DOM 节点。禁用期间不强夺焦点。
export function 记界面草稿焦点(容器: Element) {
  const 文档 = 容器.ownerDocument, 当前 = 文档?.activeElement as HTMLInputElement | null;
  const 表 = 当前?.closest<HTMLElement>('[data-ui-draft]');
  if (!表 || !容器.contains(表)) return () => {};
  const 编号 = 表.dataset.uiDraft, 行 = 当前?.closest<HTMLElement>('[data-local-item]')?.dataset.localItem;
  const 名称 = 当前?.getAttribute('name'), 候选 = 当前?.getAttribute('data-location-option');
  const 原范围 = 当前?.closest('[data-local-item]') ?? 表;
  const 控件 = 'input, select, button, summary';
  const 索引 = Array.from(原范围.querySelectorAll(控件)).indexOf(当前!);
  const 起 = 当前?.selectionStart, 终 = 当前?.selectionEnd, 方向 = 当前?.selectionDirection;
  let 移动 = false;
  const 监听 = (event: Event) => { if (event.target !== 当前 && event.target !== 文档.body) 移动 = true; };
  const 点击 = () => { 移动 = true; };
  文档.addEventListener('focusin', 监听); 文档.addEventListener('pointerdown', 点击);
  return () => {
    文档.removeEventListener('focusin', 监听); 文档.removeEventListener('pointerdown', 点击);
    if (移动 || 当前?.isConnected && 文档.activeElement === 当前) return;
    const 表单 = Array.from(容器.querySelectorAll<HTMLElement>('[data-ui-draft]')).find(项 => 项.dataset.uiDraft === 编号);
    const 范围 = 行 ? Array.from(表单?.querySelectorAll<HTMLElement>('[data-local-item]') ?? []).find(项 => 项.dataset.localItem === 行) : 表单;
    const 字段们 = Array.from(范围?.querySelectorAll<HTMLInputElement>(控件) ?? []);
    const 字段 = 名称 || 候选 !== null ? 字段们.find(项 => 名称 ? 项.getAttribute('name') === 名称 : 项.getAttribute('data-location-option') === 候选) : 字段们[索引];
    if (!字段 || 字段.matches(':disabled')) return;
    字段.focus({ preventScroll: true });
    if (起 !== null && 起 !== undefined && 终 !== null && 终 !== undefined) {
      try { 字段.setSelectionRange(起, 终, 方向 ?? undefined); } catch { /* select 等无文本选区 */ }
    }
  };
}

function 界面草稿输入相同(旧: HTMLElement, 新: HTMLElement) {
  const 控件 = (表: HTMLElement) => Array.from(表.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea'));
  const 原 = 控件(旧), 后 = 控件(新);
  // 比较 live value，而非初始 value 属性：正常输入已同步模型时无需重建；
  // 另一 iframe 或复制更新模型时，即使结构与反馈相同也必须更新可见输入。
  return 原.length === 后.length && 原.every((字段, 索引) => 字段.getAttribute('name') === 后[索引].getAttribute('name') && 字段.value === 后[索引].value) &&
    (旧.tagName !== 'DETAILS' || (旧 as HTMLDetailsElement).open === (新 as HTMLDetailsElement).open);
}

export function 更新界面草稿容器(容器: Element, 内容: string) {
  // 无真实 DOM 的测试宿主亦可渲染；浏览器优先复用形状未改变的表单。
  if (!容器.ownerDocument?.createElement || !容器.querySelectorAll) { 容器.innerHTML = 内容; return; }
  const 恢复 = 记界面草稿焦点(容器), 模板 = 容器.ownerDocument.createElement('template');
  模板.innerHTML = 内容;
  for (const 新 of 模板.content.querySelectorAll<HTMLElement>('[data-ui-draft]')) {
    const 旧 = Array.from(容器.querySelectorAll<HTMLElement>('[data-ui-draft]')).find(项 => 项.dataset.uiDraft === 新.dataset.uiDraft);
    if (旧 && 旧.dataset.uiShape === 新.dataset.uiShape && 界面草稿输入相同(旧, 新)) 新.replaceWith(旧);
  }
  容器.replaceChildren(模板.content); 恢复();
}
