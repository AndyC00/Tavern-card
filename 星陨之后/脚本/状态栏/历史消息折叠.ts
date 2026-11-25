  const 历史保留深度 = 5;
  const 展开的历史楼 = new Set<number>();
  let 折叠刷新帧 = 0;
  const 折叠样式 = 宿.createElement('style');
  折叠样式.textContent = `
    #chat .xingyun-history-text-hidden { display: none !important; }
    #chat .xingyun-history-toggle { margin: .3rem 0; padding: .25rem .55rem; }
  `;
  宿.head.append(折叠样式);

  function 设置历史楼层(楼: HTMLElement, 编号: number, 可折叠: boolean) {
    const 文本 = 楼.querySelector<HTMLElement>('.mes_text');
    if (!文本) return;
    let 开关 = 楼.querySelector<HTMLButtonElement>('.xingyun-history-toggle');
    if (!可折叠) {
      开关?.remove();
      文本.classList.remove('xingyun-history-text-hidden');
      delete 楼.dataset.xingyunHistory;
      宿.dispatchEvent(new CustomEvent('xingyun_history_open', { detail: 编号 }));
      return;
    }
    const 展开 = 展开的历史楼.has(编号);
    文本.classList.toggle('xingyun-history-text-hidden', !展开);
    楼.dataset.xingyunHistory = 展开 ? 'open' : 'folded';
    if (!开关) {
      开关 = 宿.createElement('button');
      开关.type = 'button';
      开关.className = 'menu_button xingyun-history-toggle';
      开关.addEventListener('click', () => {
        if (!展开的历史楼.delete(编号)) 展开的历史楼.add(编号);
        设置历史楼层(楼, 编号, true);
      });
      文本.before(开关);
    }
    开关.textContent = 展开 ? '折叠第 ' + 编号 + ' 楼' : '展开第 ' + 编号 + ' 楼';
    开关.setAttribute('aria-expanded', String(展开));
    if (展开) 宿.dispatchEvent(new CustomEvent('xingyun_history_open', { detail: 编号 }));
  }

  function 更新历史折叠() {
    宿窗.cancelAnimationFrame(折叠刷新帧);
    折叠刷新帧 = 宿窗.requestAnimationFrame(() => {
      const 末 = getLastMessageId();
      for (const 楼 of 宿.querySelectorAll<HTMLElement>('#chat .mes[mesid]')) {
        const 编号 = Number(楼.getAttribute('mesid'));
        if (Number.isSafeInteger(编号) && 编号 > 0) 设置历史楼层(楼, 编号, 末 - 编号 >= 历史保留深度);
      }
    });
  }

  function 清理历史折叠() {
    宿窗.cancelAnimationFrame(折叠刷新帧);
    折叠样式.remove();
    宿.querySelectorAll('.xingyun-history-toggle').forEach(按钮 => 按钮.remove());
    宿.querySelectorAll<HTMLElement>('[data-xingyun-history]').forEach(楼 => {
      楼.querySelector('.mes_text')?.classList.remove('xingyun-history-text-hidden');
      delete 楼.dataset.xingyunHistory;
    });
  }
