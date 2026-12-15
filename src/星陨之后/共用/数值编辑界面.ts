import { 数值编辑服务名, 数值编辑事件, 计算人员分工, 人口编辑字段, 人口分组, 校验整数输入, 校验人口分组 } from './数值编辑字段.ts'; // @inline
import type { 编辑字段, 编辑目标, 编辑表单, 数值编辑服务, 人口编辑键 } from './数值编辑字段';

export function 数值编辑属性(可编辑: boolean, 组: string, ...键: string[]) {
  if (!可编辑) return '';
  const 目标 = encodeURIComponent(JSON.stringify({ 组, 键 }));
  return ` data-xy-stat="${目标}" tabindex="0" role="button" title="双击编辑"`;
}

export function 数值编辑显示(可编辑: boolean, 内容: string, 组: string, ...键: string[]) {
  return 可编辑 ? `<span${数值编辑属性(可编辑, 组, ...键)}>${内容}</span>` : 内容;
}

export function 挂数值编辑(列表: HTMLElement, 挂载点: HTMLElement, 读楼: () => number | undefined, 刷新: () => void, 等待 = globalThis.waitGlobalInitialized) {
  const 文档 = 列表.ownerDocument;
  const 弹窗 = 文档.createElement('dialog');
  弹窗.className = 'outfit-editor xy-stat-editor';
  弹窗.setAttribute('aria-labelledby', 'xy-stat-title');
  弹窗.innerHTML = `<form novalidate>
    <b id="xy-stat-title"></b><div class="xy-stat-fields"></div>
    <output class="xy-stat-assignment" hidden></output>
    <div class="outfit-editor-status" role="status"></div>
    <div class="outfit-editor-actions"><button type="button" data-delete hidden>删除</button><button type="button" data-cancel>取消</button><button type="submit">确定</button></div>
  </form>`;
  挂载点.append(弹窗);
  const 标题 = 弹窗.querySelector('b')!;
  const 字段框 = 弹窗.querySelector('.xy-stat-fields')!;
  const 分工汇总 = 弹窗.querySelector<HTMLOutputElement>('.xy-stat-assignment')!;
  const 提示 = 弹窗.querySelector('[role=status]')!;
  const 确定 = 弹窗.querySelector<HTMLButtonElement>('[type=submit]')!;
  const 删除 = 弹窗.querySelector<HTMLButtonElement>('[data-delete]')!;
  const 解绑 = new AbortController();
  const 选项 = { signal: 解绑.signal };
  let 表单: 编辑表单 | undefined;
  let 已失效 = false;
  let 上次: { 元素: HTMLElement; 时间: number } | undefined;
  const 输入控件 = new Map<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>();
  const 人口依据 = new Map<人口编辑键, 人口编辑键>();
  let 就绪 = false;
  void 等待(数值编辑服务名)
    .then(() => { 就绪 = true; })
    .catch(error => console.warn('[星陨之后·编辑] 初始化失败', error));
  const 服务 = () => (globalThis as Record<string, unknown>)[数值编辑服务名] as 数值编辑服务;
  const 找目标 = (事件: Event) => (事件.target as Element | null)?.closest?.<HTMLElement>('[data-xy-stat]');
  const 错误文本 = (错误: unknown) => 错误 && typeof 错误 === 'object' && 'message' in 错误 && typeof 错误.message === 'string'
    ? 错误.message : '编辑失败，请重试。';
  const 读输入 = () => Object.fromEntries([...输入控件].map(([键, 控件]) => [键, 控件.value]));
  const 读人口输入 = (键: 人口编辑键, 总人口?: number) => {
    const 控件 = 输入控件.get(键)!;
    const 规则: 编辑字段 = 人口编辑字段[键];
    if (控件.validity.badInput) throw Error(`${键}须为非负整数。`);
    if (规则.可空 && !控件.value) return undefined;
    const 人数 = 校验整数输入(规则, 控件.value);
    if (总人口 !== undefined && 人数 > 总人口) throw Error(`${键}不能超过总人口 ${总人口} 人。`);
    return 人数;
  };
  const 更新人口 = (改动键: string | undefined) => {
    for (const { 字段: [甲, 乙] } of 人口分组) {
      if (改动键 === 甲 || 改动键 === 乙) 人口依据.set(甲, 改动键);
      if (改动键 === '总人口' && !人口依据.has(甲)) 人口依据.set(甲, 甲);
    }
    const 总人口 = 读人口输入('总人口')!;
    let 错误: unknown;
    for (const 分组 of 人口分组) {
      const [甲, 乙] = 分组.字段;
      输入控件.get(甲)!.setAttribute('max', String(总人口));
      输入控件.get(乙)!.setAttribute('max', String(总人口));
      try {
        const 依据 = 人口依据.get(甲);
        if (依据) {
          const 人数 = 读人口输入(依据, 总人口);
          if (人数 !== undefined) 输入控件.get(依据 === 甲 ? 乙 : 甲)!.value = String(总人口 - 人数);
        }
        校验人口分组(总人口, 读人口输入(甲, 总人口), 读人口输入(乙, 总人口), 分组);
      } catch (分组错误) {
        错误 ??= 分组错误;
      }
    }
    if (错误) throw 错误;
  };
  const 更新数值辅助 = (事件?: Event) => {
    if (!表单 || 已失效) return;
    const { 分工总人口 } = 表单;
    const 编辑人口 = 表单.会话.目标.组 === '人口';
    if (!编辑人口 && 分工总人口 === undefined) return;
    try {
      if (编辑人口) {
        const 改动键 = [...输入控件].find(([, 控件]) => 控件 === 事件?.target)?.[0];
        更新人口(改动键);
      } else if (分工总人口 !== undefined) {
        分工汇总.textContent = `总人口 ${分工总人口} 人`;
        if ([...输入控件.values()].some(控件 => 控件.validity.badInput)) throw Error('职业人数须为非负整数。');
        const { 已分配, 空闲 } = 计算人员分工(分工总人口, 读输入(), 表单.分工女性人数, 表单.分工女性已确认);
        分工汇总.textContent += ` · ${表单.分工女性已确认 ? `女性 ${表单.分工女性人数} 人` : '男女未确认，女性岗位不可用'} · 已分配 ${已分配} 人 · 空闲 ${空闲} 人（自动）`;
      }
      提示.textContent = '';
      确定.disabled = false;
    } catch (错误) {
      提示.textContent = 错误文本(错误);
      确定.disabled = true;
    }
  };

  const 打开 = (目标: HTMLElement) => {
    if (弹窗.open) return;
    const 楼层 = 读楼();
    if (楼层 === undefined) return;
    上次 = undefined;
    已失效 = false;
    字段框.replaceChildren();
    输入控件.clear();
    人口依据.clear();
    分工汇总.hidden = true;
    确定.disabled = true;
    删除.hidden = true;
    删除.textContent = '删除';
    提示.textContent = '';
    标题.textContent = '编辑';
    try {
      if (!就绪) throw Error('变量编辑正在初始化，请稍后重试。');
      const 请求 = JSON.parse(decodeURIComponent(目标.dataset.xyStat!)) as 编辑目标;
      表单 = 服务().打开(请求, 楼层);
      标题.textContent = 表单.标题;
      删除.hidden = !表单.可删除;
      for (const { 键, 规则, 当前 } of 表单.字段) {
        const 标签 = 文档.createElement('label');
        标签.textContent = 规则.名称;
        let 控件;
        if (规则.类型 === '选项') {
          控件 = 文档.createElement('select');
          const 取值 = 规则.选项 ?? [];
          const 列表 = 取值.includes(当前) ? 取值 : [当前, ...取值];
          for (const 取 of 列表) {
            const 项 = 文档.createElement('option');
            项.value = 取;
            项.textContent = 取 || '未记录';
            控件.append(项);
          }
        } else if (规则.类型 === '长文本' || 规则.类型 === '清单') {
          控件 = 文档.createElement('textarea');
          控件.rows = 3;
        } else {
          控件 = 文档.createElement('input');
          if (规则.类型 === '整数') {
            控件.type = 'number';
            控件.step = '1';
            控件.min = String(规则.下限);
            控件.max = String(规则.上限);
          }
        }
        控件.value = 当前;
        if (规则.字数上限 !== undefined && 'maxLength' in 控件) {
          控件.maxLength = 规则.字数上限;
          控件.required = true;
        }
        标签.append(控件);
        字段框.append(标签);
        输入控件.set(键, 控件);
      }
      确定.disabled = false;
      分工汇总.hidden = 表单.分工总人口 === undefined;
      更新数值辅助();
    } catch (错误) {
      表单 = undefined;
      提示.textContent = 错误文本(错误);
    }
    弹窗.showModal();
    输入控件.values().next().value?.focus();
  };

  列表.addEventListener('click', event => {
    if (event.button !== 0 || event.detail === 0) return;
    const 目标 = 找目标(event);
    const 前次 = 上次;
    上次 = 目标 ? { 元素: 目标, 时间: event.timeStamp } : undefined;
    if (目标 && (目标.hasAttribute('data-xy-stat-single') || (前次?.元素 === 目标 && event.timeStamp - 前次.时间 <= 500))) 打开(目标);
  }, 选项);
  列表.addEventListener('dblclick', event => {
    const 目标 = 找目标(event);
    if (event.button === 0 && 目标) 打开(目标);
  }, 选项);
  列表.addEventListener('keydown', event => {
    if (event.repeat || !['Enter', ' '].includes(event.key)) return;
    const 目标 = 找目标(event);
    if (!目标) return;
    event.preventDefault();
    打开(目标);
  }, 选项);
  弹窗.querySelector('[data-cancel]')!.addEventListener('click', () => 弹窗.close(), 选项);
  弹窗.addEventListener('close', () => { 表单 = undefined; }, 选项);
  弹窗.addEventListener('input', 更新数值辅助, 选项);
  删除.addEventListener('click', () => {
    if (!表单?.可删除 || 已失效) return;
    if (删除.textContent === '删除') {
      删除.textContent = '确认删除';
      return;
    }
    提交(true);
  }, 选项);
  弹窗.addEventListener('submit', event => {
    event.preventDefault();
    提交();
  }, 选项);
  function 提交(删除条目 = false) {
    if (!弹窗.open || !表单 || 确定.disabled) return;
    try {
      if (读楼() !== 表单.会话.楼层) throw Error('状态楼层已变化，请重新打开。');
      服务().保存(表单.会话, 读输入(), 删除条目);
    } catch (错误) {
      提示.textContent = 错误文本(错误);
      return;
    }
    弹窗.close();
    刷新();
  }
  const 刷新监听 = eventOn(数值编辑事件, 刷新);
  const 换聊天 = eventOn(tavern_events.CHAT_CHANGED, () => {
    if (表单 && 弹窗.open) {
      已失效 = true;
      确定.disabled = true;
      提示.textContent = '聊天已切换，请重新打开编辑。';
    }
    刷新();
  });
  const 切页 = eventOn(tavern_events.MESSAGE_SWIPED, id => {
    if (弹窗.open && 表单?.会话.楼层 === id) {
      已失效 = true;
      确定.disabled = true;
      提示.textContent = '回复分支已切换，请重新打开编辑。';
    }
    刷新();
  });
  return () => {
    刷新监听.stop();
    换聊天.stop();
    切页.stop();
    解绑.abort();
    弹窗.remove();
  };
}
