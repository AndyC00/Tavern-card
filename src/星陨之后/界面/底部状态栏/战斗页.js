  let 战斗服务 = null;
  let 战斗连接提示 = '正在连接战斗脚本…';
  let 当前战斗界面 = null;
  let 战斗界面提示 = '';
  let 战斗提交中 = false, 战斗续写中 = false;
  let 所选对手 = '';
  const 空遭遇草稿 = { 名称: '', 类型: '异兽', 阶位: '', 品级: '', 当前生命: '', 招式: '' };
  let 遭遇草稿 = { ...空遭遇草稿 };
  let 技能草稿 = { 名称: '', 类型: '攻击', 体力: '0', 灵气: '0' };

  const 读战斗界面 = s => {
    战斗服务 = globalThis.星陨之后_战斗 ?? 战斗服务;
    try { 当前战斗界面 = 战斗服务?.查看(s, 本楼()) ?? { 战斗: s.战斗, 提示: 战斗连接提示 }; }
    catch (error) {
      当前战斗界面 = { 战斗: s.战斗, 提示: '无法读取战斗状态。' };
      console.warn('[星陨之后·战斗] 读取状态失败', error);
    }
    return 当前战斗界面;
  };

  const 战斗单位卡 = 单位 => {
    if (!单位) return '';
    const 池 = 单位.能力池;
    return `<div class="combat-unit"><div class="row"><b>${esc(单位.名称)}</b><span class="sub">${num(单位.阶位)} 阶 · ${esc(单位.品级)}</span></div>
      <div class="meters">${条('生命', 池.生命, 池.生命上限, 'var(--c-hp)')}${条('体力', 池.体力, 池.体力上限, 'var(--c-sta)')}${条('灵气', 池.灵气值, 池.灵气上限, 'var(--c-qi)')}</div></div>`;
  };
  const 战斗消耗 = (体力, 灵气) => [体力 && `体力 ${体力}`, 灵气 && `灵气 ${灵气}`].filter(Boolean).join(' · ') || '免费';
  const 有符号 = n => n > 0 ? '+' + n : String(n);
  const 战报行 = 步 => {
    const 骰 = 步.骰点?.length ? `骰 ${步.骰点.join(' / ')} · 修正 ${有符号(步.修正)}` : '';
    const 装备 = (步.装备 ?? []).map(项 => {
      const 效果 = 项.槽位 === '武器' ? `增伤 ${项.加成.toFixed(1).replace(/\.0$/, '')}%`
        : 项.槽位 === '防具' ? `减伤 ${项.加成.toFixed(1).replace(/\.0$/, '')}%` : `判定 +${项.加成}`;
      return `${项.名称} ${效果}，耐久 ${项.耐久前} → ${项.耐久后}${项.耐久后 === 0 ? '（损坏）' : ''}`;
    });
    return `<li><b>${esc(步.行动者)} · ${esc(步.行动)}</b> ${esc(步.判定)}
      <span class="sub">${[骰, 步.伤害 && `伤害 ${步.伤害}`, 步.感染 && `感染 +${步.感染}`, 步.反噬 && `反噬 ${步.反噬}`, 步.体力 && `体力 ${有符号(步.体力)}`, 步.灵气 && `灵气 ${有符号(步.灵气)}`].filter(Boolean).map(esc).join(' · ')}</span>
      ${装备.map(内容 => `<div class="sub">${esc(内容)}</div>`).join('')}</li>`;
  };

  const 对手表单 = ({ 对手, 开战禁用 }, 禁用) => {
    if (开战禁用) return `<div class="empty">${esc(开战禁用)}</div>`;
    const 遭遇对手 = 对手.filter(项 => 项.键.startsWith('遭遇:'));
    const 当前 = 遭遇对手.find(项 => 项.键 === 所选对手) ?? 遭遇对手[0];
    if (所选对手 !== '补录') 所选对手 = 当前?.键 ?? '补录';
    const 补录 = 所选对手 === '补录';
    const 单位 = 当前?.单位;
    const 补录选择 = (字段, 值) => 值.map(项 => `<option value="${esc(项)}" ${项 === 遭遇草稿[字段] ? 'selected' : ''}>${esc(项 || '未填写')}</option>`).join('');
    return `<div class="combat-form">
      <label>选择对手 <select data-combat-field="对手" ${禁用}>
        ${遭遇对手.map(项 => `<option value="${esc(项.键)}" ${项.键 === 所选对手 ? 'selected' : ''}>${esc(项.单位.名称)} · 实际遭遇</option>`).join('')}
        <option value="补录" ${补录 ? 'selected' : ''}>补录剧情对手</option>
      </select></label>
      ${补录 ? `<label>正文中的对手名称 <input data-encounter-field="名称" maxlength="60" value="${esc(遭遇草稿.名称)}" ${禁用}></label>
        <label>类型 <select data-encounter-field="类型" ${禁用}>${补录选择('类型', ['人类','丧尸','异兽','其他'])}</select></label>
        <label>阶位 <input type="number" min="0" max="11" data-encounter-field="阶位" value="${esc(遭遇草稿.阶位)}" ${禁用}></label>
        <label>品级 <select data-encounter-field="品级" ${禁用}>${补录选择('品级', ['', 'F','E','D','C','B','A','S','SS','SSS','神阶'])}</select></label>
        <label>已知当前生命 <input type="number" min="1" data-encounter-field="当前生命" value="${esc(遭遇草稿.当前生命)}" ${禁用}></label>
        <label>已知招式 <select data-encounter-field="招式" ${禁用}>${补录选择('招式', ['', '抓击', '咬击'])}</select></label>
        <button type="button" data-combat-action="补录" ${禁用}>补录对手</button>`
        : `<span class="sub">${单位.阶位} 阶 · ${esc(单位.品级)} · 生命 ${单位.能力池.生命}/${单位.能力池.生命上限}${当前.招式 ? ' · ' + esc(当前.招式) : ''}</span>
        <button type="button" data-combat-action="开战" ${禁用}>开战</button>`}
    </div>`;
  };

  const 读技能草稿 = (名称, 登记) => {
    const 已登记 = Object.hasOwn(登记, 名称) ? 登记[名称] : null;
    return { 名称, 类型: 已登记?.类型 ?? '攻击', 体力: String(已登记?.体力 ?? 0), 灵气: String(已登记?.灵气 ?? 0) };
  };

  const 技能表单 = ({ 技能, 登记 }, 禁用) => {
    if (!技能.length) return '';
    if (!技能.includes(技能草稿.名称)) 技能草稿 = 读技能草稿(技能[0], 登记);
    const { 名称, 类型, 体力, 灵气 } = 技能草稿;
    return `<details class="combat-skills"><summary>登记战斗技能</summary><div class="combat-form">
      <label>已学技能 <select data-combat-field="名称" ${禁用}>${技能.map(名 => `<option value="${esc(名)}" ${名 === 名称 ? 'selected' : ''}>${esc(名)}${Object.hasOwn(登记, 名) ? '（已登记）' : ''}</option>`).join('')}</select></label>
      <label>效果 <select data-combat-field="类型" ${禁用}><option value="攻击" ${类型 === '攻击' ? 'selected' : ''}>攻击</option><option value="防御" ${类型 === '防御' ? 'selected' : ''}>防护</option></select></label>
      <label>体力 <input type="number" min="0" step="1" data-combat-field="体力" value="${esc(体力)}" ${禁用}></label>
      <label>灵气 <input type="number" min="0" step="1" data-combat-field="灵气" value="${esc(灵气)}" ${禁用}></label>
      <button type="button" data-combat-action="登记" ${禁用}>保存技能</button>
    </div></details>`;
  };

  const 战斗页 = 界面 => {
    if (!界面) return '';
    const { 战斗: 存档战斗, 主角, 票据, 锁定, 动作, 可重写, 提示 } = 界面;
    const 强制终止 = 存档战斗?.结果 === '中断' && 存档战斗.最后动作 === '强制终止';
    const 战斗 = 强制终止 ? undefined : 存档战斗;
    const 续写失败 = 战斗 && 界面.续写失败;
    const 禁用 = 锁定 || 战斗提交中 ? 'disabled' : '';
    const 战报 = 战斗?.战报?.length ? `<details class="combat-log" open><summary>第 ${num(战斗.回合)} 回合战报</summary><ul>${战斗.战报.map(战报行).join('')}</ul></details>` : '';
    const 按钮 = (键, 标签, 消耗, 原因 = '') => `<button type="button" data-combat-action="行动" data-combat-key="${esc(键)}" ${原因 ? 'disabled' : 禁用}>
        ${esc(标签)}<small>${esc(原因 || 消耗)}</small></button>`;
    const 技能组 = 动作?.filter(项 => 项.技能) ?? [];
    const 技能预览 = 项 => {
      const 比例 = 项.类型 === '防御' ? '防护 ' + Math.round(项.预览.防护 * 100) + '%' : '基础伤害 ' + Math.round(项.预览.伤害比例 * 100) + '%';
      return [战斗消耗(项.体力, 项.灵气), 比例, 项.预览.越阶 ? '越阶 ' + 项.预览.越阶 + ' · 可能反噬' : ''].filter(Boolean).join(' · ');
    };
    return `<div class="combat">
      ${提示 ? `<div class="empty">${esc(提示)}</div>` : ''}
      ${战斗 ? `<div class="row"><b>${esc(战斗.结果)}</b><span class="sub">第 ${num(战斗.回合)} 回合</span></div>
        <div class="combat-units">${战斗单位卡(主角)}${战斗单位卡(战斗.对手)}</div>${战斗.结束原因 ? `<div class="sub">${esc(战斗.结束原因)}</div>` : ''}${战报}` : ''}
      ${票据 && 战斗?.结果 === '交战中' ? `<div class="combat-actions">
        ${动作.filter(项 => !项.技能).map(项 => 按钮(项.键, 项.名称, 战斗消耗(项.体力, 项.灵气), 项.禁用原因)).join('')}
        <details class="combat-skill-menu"><summary>技能 <small>${技能组.length ? `已登记 ${技能组.length} 项` : '未登记'} </small></summary>${技能组.map(项 =>
          按钮(项.键, 项.名称, 技能预览(项), 项.禁用原因)).join('')}</details>
        <button type="button" data-combat-action="终止" ${禁用}>强制终止战斗</button>
      </div>` : ''}
      ${票据 && 主角 && 战斗?.结果 !== '交战中' ? 对手表单(界面, 禁用) : ''}
      ${!票据 && !战斗 && !提示 ? '<div class="empty">请在最新回复的战斗页选择对手。</div>' : ''}
      ${票据 && 主角 ? 技能表单(界面, 禁用) : ''}
      ${战斗 && 可重写 ? `<button type="button" data-combat-action="重写" ${战斗续写中 ? 'disabled' : 禁用}>${战斗续写中 ? '正在续写…' : 续写失败 ? '重试正文' : '续写战况'}</button>` : ''}
      <div class="sub combat-status" role="status">${esc(战斗界面提示 || (战斗提交中 || 锁定 ? '正在处理，请稍候。' : 续写失败 ? '正文生成失败，战果已保存。' : ''))}</div>
    </div>`;
  };

  const 挂战斗页 = (渲染, 就绪 = 渲染, 等待 = globalThis.waitGlobalInitialized) => {
    if (typeof waitGlobalInitialized === 'function') {
      等待('星陨之后_战斗').then(接口 => {
        战斗服务 = globalThis['星陨之后_战斗'] ?? 接口;
        就绪();
      }).catch(error => {
        战斗连接提示 = '战斗脚本连接失败。';
        console.warn('[星陨之后·战斗] 服务连接失败', error);
        就绪();
      });
    } else 战斗连接提示 = '未连接酒馆助手的战斗脚本。';
    const 容器 = 选('#panes');
    const 刷新 = () => {
      const 开着 = [...容器.querySelectorAll('details[open]')].map(el => el.className).filter(Boolean);
      上次 = '';
      渲染();
      for (const el of 容器.querySelectorAll('details')) if (开着.includes(el.className)) el.open = true;
    };
    容器.addEventListener('input', e => {
      if (e.target.dataset?.encounterField) 遭遇草稿[e.target.dataset.encounterField] = e.target.value;
      const 字段 = e.target.dataset?.combatField;
      if (['体力', '灵气'].includes(字段)) 技能草稿[字段] = e.target.value;
    });
    容器.addEventListener('change', e => {
      if (e.target.dataset?.encounterField) 遭遇草稿[e.target.dataset.encounterField] = e.target.value;
      const 字段 = e.target.dataset?.combatField;
      if (字段 === '对手') {
        所选对手 = e.target.value;
        刷新();
      }
      if (字段 === '名称') { 技能草稿 = 读技能草稿(e.target.value, 当前战斗界面.登记); 刷新(); }
      if (字段 === '类型') 技能草稿.类型 = e.target.value;
    });
    容器.addEventListener('click', async e => {
      const 按钮 = e.target.closest('button[data-combat-action]');
      const 票据 = 当前战斗界面?.票据;
      if (!按钮 || 按钮.disabled || !票据 || 战斗提交中) return;
      if (按钮.dataset.combatAction === '终止' && !window.confirm('确认强制终止战斗？已结算的损耗会保留。')) return;
      const { combatAction, combatKey } = 按钮.dataset;
      const 续写 = combatAction === '重写';
      if (续写 && 战斗续写中) return;
      if (续写) 战斗续写中 = true;
      else 战斗提交中 = true;
      战斗界面提示 = '';
      刷新();
      try {
        if (combatAction === '补录') {
          const { 阶位, 当前生命, 招式 } = 遭遇草稿;
          所选对手 = await 战斗服务.补录(票据, { ...遭遇草稿, 阶位: 阶位 === '' ? undefined : Number(阶位),
            当前生命: 当前生命 === '' ? undefined : Number(当前生命), 招式: 招式 || undefined });
          战斗界面提示 = '对手已登记，核对资料后可开战。';
        }
        if (combatAction === '开战') {
          try { localStorage.setItem(存键, '战斗'); } catch (err) { /* 忽略 */ }
          await 战斗服务.开始(票据, 所选对手);
          const 新楼层 = 票据.楼层 + 1;
          if (SillyTavern.getCurrentChatId() === 票据.聊天 && 末楼() === 新楼层) {
            retrieveDisplayedMessage(新楼层).get(0)?.scrollIntoView({ block: 'end' });
          }
        }
        if (combatAction === '行动') await 战斗服务.行动(票据, combatKey);
        if (combatAction === '终止') {
          await 战斗服务.终止(票据);
          所选对手 = '';
          遭遇草稿 = { ...空遭遇草稿 };
        }
        if (combatAction === '重写') await 战斗服务.重写(票据);
        if (combatAction === '登记') {
          const { 名称, 类型, 体力, 灵气 } = 技能草稿;
          await 战斗服务.登记(票据, 名称, { 类型, 体力: 体力.trim() === '' ? NaN : Number(体力), 灵气: 灵气.trim() === '' ? NaN : Number(灵气) });
          战斗界面提示 = '技能已保存。';
        }
      } catch (error) {
        战斗界面提示 = typeof error?.message === 'string' ? error.message : '战斗操作失败。';
      } finally {
        if (续写) 战斗续写中 = false;
        else 战斗提交中 = false;
        刷新();
      }
    });
  };
