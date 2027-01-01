  let 战斗服务 = null;
  let 战斗改名 = {};
  let 战斗连接提示 = '正在连接战斗脚本…';
  let 当前战斗界面 = null;
  let 战斗界面提示 = '';
  let 战斗提交中 = false, 技能系 = '', 已选技能 = '', 技能回合 = '';
  let 所选对手 = '', 战果处置 = '', 处置战斗 = '', 正在识别 = false;
  const 空遭遇草稿 = { 名称: '', 类型: '异兽', 阶位: '', 品级: '', 当前生命: '', 招式: '' };
  let 遭遇草稿 = { ...空遭遇草稿 };
  const 技能菜单分组 = 技能组 => {
    const 分组 = new Map();
    for (const 项 of 技能组) {
      const 系 = 项.系 || '其他';
      if (!分组.has(系)) 分组.set(系, []);
      分组.get(系).push(项);
    }
    return [...分组].map(([系, 技能]) => ({ 系, 技能 }));
  };

  const 读战斗界面 = s => {
    战斗改名 = 改名映射(s);
    战斗服务 = globalThis.星陨之后_战斗 ?? 战斗服务;
    try { 当前战斗界面 = 战斗服务?.查看(s, 本楼()) ?? { 战斗: s.战斗, 提示: 战斗连接提示 }; }
    catch (error) {
      当前战斗界面 = { 战斗: s.战斗, 提示: '无法读取战斗状态。' };
      console.warn('[星陨之后·战斗] 读取状态失败', error);
    }
    return 当前战斗界面;
  };

  const 读同伴 = s => (globalThis.星陨之后_战斗 ?? 战斗服务)?.同伴(s);
  const 同伴页 = 名册 => {
    if (!名册) return `<div class="empty">${esc(战斗连接提示)}</div>`;
    if (!名册.length) return '<div class="empty">当前没有可随队参战的同伴。</div>';
    return `<h3 class="sec-h">参战同伴 · ${名册.length} 人</h3>
      <p class="sub">攻击力按普攻正常命中、目标无防御计算。计入有效武器，饰品影响命中。</p>
      <div class="party-list">${名册.map(友 => {
        const 池 = 友.能力池;
        return `<article class="party-card">
          <div class="row"><b>${esc(友.名)}</b><span class="tag">${友.阶位} 阶</span><span class="sub">${esc(友.状态)}</span></div>
          <strong>攻击力 ${友.攻击力}</strong>
          <div class="meters">${条('生命', 池.生命, 池.生命上限, 'var(--c-hp)')}${条('体力', 池.体力, 池.体力上限, 'var(--c-sta)')}${条('灵气', 池.灵气值, 池.灵气上限, 'var(--c-qi)')}</div>
          <div class="grid5">${['力量','智力','体质','精神','敏捷'].map(项 => `<div><b>${num(友.五维[项])}</b>${项}</div>`).join('')}</div>
          <div class="sub">装备 · ${esc(友.装备.join('、') || '无')}</div>
        </article>`;
      }).join('')}</div>`;
  };

  const 战斗单位卡 = (单位, 异常 = {}, 护盾 = 0) => {
    if (!单位) return '';
    const 池 = 单位.能力池;
    const 状态 = [护盾 > 0 ? `护盾 ${护盾}/${Math.floor(池.生命上限 * .4)}` : '', ...Object.entries(异常).map(([名, 项]) => `${名} ${项.层}×${项.余}`)].filter(Boolean).join(' · ');
    return `<div class="combat-unit"><div class="row"><b>${esc(换名(单位.名称, 战斗改名))}</b><span class="sub">${num(单位.阶位)} 阶 · ${esc(单位.品级)}</span></div>
      ${状态 ? `<div class="sub">${esc(状态)}</div>` : ''}<div class="meters">${条('生命', 池.生命, 池.生命上限, 'var(--c-hp)')}${条('体力', 池.体力, 池.体力上限, 'var(--c-sta)')}${条('灵气', 池.灵气值, 池.灵气上限, 'var(--c-qi)')}</div></div>`;
  };
  const 战斗消耗 = (体力, 灵气) => [体力 && `体力 ${体力}`, 灵气 && `灵气 ${灵气}`].filter(Boolean).join(' · ') || '免费';
  const 有符号 = n => n > 0 ? '+' + n : String(n);
  const 战报行 = (步, 序号) => {
    const 谁 = 换名(步.行动者名称 || 步.行动者, 战斗改名);
    const 目标 = 换名(步.目标名称 || "", 战斗改名);
    const 骰 = 步.骰点?.length ? `骰 ${步.骰点.join(' / ')} · 修正 ${有符号(步.修正)}` : '';
    const 装备 = (步.装备 ?? []).map(项 => {
      const 效果 = 项.槽位 === '武器' ? `增伤 ${项.加成.toFixed(1).replace(/\.0$/, '')}%`
        : 项.槽位 === '防具' ? `减伤 ${项.加成.toFixed(1).replace(/\.0$/, '')}%` : `判定 +${项.加成}`;
      return `${项.槽位 === '防具' ? 目标 : 谁}的${项.名称} ${效果}，耐久 ${项.耐久前} → ${项.耐久后}${项.耐久后 === 0 ? '（损坏）' : ''}`;
    });
    return `<li><b>${序号 + 1}.【${esc(步.行动者)}】${esc(谁)}${目标 ? " → " + esc(目标) : ""} · ${esc(步.行动)}</b> ${esc(步.未行动原因 || 步.判定)}${!步.未行动原因 && ['失败', '大失败'].includes(步.判定) && 步.行动 !== '逃脱' ? '（未命中）' : ''}
<span class="sub">${[骰, 步.反应 && `元素反应「${步.反应}」`, 步.伤害 && `伤害 ${步.伤害}`, 步.护盾吸收 && `护盾吸收 ${步.护盾吸收}`, 步.护盾生成 && `护盾 +${步.护盾生成}`, 步.治疗 && `治疗 +${步.治疗}`, 步.回溯 && `回溯 +${步.回溯}`, 步.再生 && `再生 +${步.再生}`, 步.灼烧 && `灼烧 ${步.灼烧}`, 步.吸血 && `吸血 +${步.吸血}`, 步.反伤 && `反震 ${步.反伤}`, 步.自损 && `自损 ${步.自损}`, 步.返还体力 && `返还体力 +${步.返还体力}`, 步.返还灵气 && `返还灵气 +${步.返还灵气}`, 步.感染 && `感染 +${步.感染}`, 步.反噬 && `反噬 ${步.反噬}`, 步.体力 && `体力 ${有符号(步.体力)}`, 步.灵气 && `灵气 ${有符号(步.灵气)}`].filter(Boolean).map(esc).join(' · ')}</span>
      ${(步.异常 ?? []).map(内容 => `<div class="sub">${esc(内容)}</div>`).join('')}${装备.map(内容 => `<div class="sub">${esc(内容)}</div>`).join('')}</li>`;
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
      <button type="button" data-combat-action="生成" ${禁用}>${正在识别 ? '正在分析本条正文…' : '从本条正文生成对手'}</button>
      <button type="button" data-combat-action="手动" ${禁用}>手动补录</button>
      <span class="sub">已登记 ${遭遇对手.length} 名对手</span>
      <label>选择对手 <select data-combat-field="对手" ${禁用}>
        ${遭遇对手.map(项 => `<option value="${esc(项.键)}" ${项.键 === 所选对手 ? 'selected' : ''}>${esc(项.单位.名称)} · 实际遭遇</option>`).join('')}
        <option value="补录" ${补录 ? 'selected' : ''}>手动补录独立对手</option>
      </select></label>
      ${补录 ? `<label>对手名称 <input data-encounter-field="名称" maxlength="60" value="${esc(遭遇草稿.名称)}" ${禁用}></label>
        <label>类型 <select data-encounter-field="类型" ${禁用}>${补录选择('类型', ['人类','丧尸','异兽','其他'])}</select></label>
        <label>阶位 <input type="number" min="0" max="11" data-encounter-field="阶位" value="${esc(遭遇草稿.阶位)}" ${禁用}></label>
        <label>品级 <select data-encounter-field="品级" ${禁用}>${补录选择('品级', ['', 'F','E','D','C','B','A','S','SS','SSS','神阶'])}</select></label>
        <label>已知当前生命 <input type="number" min="1" data-encounter-field="当前生命" value="${esc(遭遇草稿.当前生命)}" ${禁用}></label>
        <label>已知招式 <select data-encounter-field="招式" ${禁用}>${补录选择('招式', ['', '抓击', '咬击'])}</select></label>
        <button type="button" data-combat-action="补录" ${禁用}>直接生成对手</button>`
        : `<span class="sub">${单位.阶位} 阶 · ${esc(单位.品级)} · 生命 ${单位.能力池.生命}/${单位.能力池.生命上限}${当前.招式 ? ' · ' + esc(当前.招式) : ''}</span>
        <button type="button" data-combat-action="开战" ${禁用}>开战</button>`}
    </div>`;
  };

  const 战斗页 = 界面 => {
    if (!界面) return '';
    const { 战斗: 存档战斗, 队友 = [], 主角, 票据, 锁定, 动作, 提示, 恢复次数 = { 已用: 0, 上限: 0 } } = 界面;
    const 战斗 = 存档战斗;
    const 当前回合 = JSON.stringify([票据?.聊天, 票据?.页, 战斗?.编号, 战斗?.回合]);
    if (技能回合 !== 当前回合) { 技能回合 = 当前回合; 已选技能 = ''; }
    const 待发送 = 票据 && 存档战斗 && 存档战斗.结果 !== '交战中' && !存档战斗.战果已发送;
    const 要处置 = 待发送 && 存档战斗.结果 === '胜利' && 存档战斗.遭遇编号;
    if (处置战斗 !== 存档战斗?.编号) { 处置战斗 = 存档战斗?.编号; 战果处置 = ''; 技能系 = ''; }
    const 禁用 = 锁定 || 战斗提交中 ? 'disabled' : '';
    const 回合记录 = (项, 展开) => `<details class="combat-log" data-open-key="战报:${项.回合}" ${展开 ? 'open' : ''}><summary>第 ${num(项.回合)} 回合战报</summary><ul>${项.战报.map(战报行).join('')}</ul></details>`;
    const 历史 = 战斗?.历史战报 ?? [];
    const 战报 = (战斗?.战报?.length ? 回合记录(战斗, true) : '') +
      (历史.length ? `<details class="combat-history"><summary>以往回合 · ${历史.length}</summary>${历史.slice().reverse().map(项 => 回合记录(项, false)).join('')}</details>` : '');
    const 同行 = 队友.length ? `<details class="combat-companions" open><summary>同行参战 · ${队友.length} 人</summary>
      <div class="combat-units">${队友.map((友, i) => `<div>${战斗单位卡(友)}
        <div class="sub">${i + 1}. 敏捷 ${num(友.五维?.敏捷)} · ${esc(友.武器 || '')} · ${友.能力池.生命 <= 0 ? '已倒地' : 战斗?.结果 !== '交战中' ? '战斗已结束' : 友.能力池.体力 >= 6 ? '自动普攻' : '体力不足·防御'}</div></div>`).join('')}</div></details>` : '';
    const 按钮 = (键, 标签, 消耗, 原因 = '') => `<button type="button" data-combat-action="行动" data-combat-key="${esc(键)}" ${原因 ? 'disabled' : 禁用}>
        ${esc(标签)}<small>${esc(原因 || 消耗)}</small></button>`;
    const 技能组 = 动作?.filter(项 => 项.技能) ?? [];
    const 技能分组 = 技能菜单分组(技能组);
    const 技能效果 = 项 => {
      const 治疗比例 = (项.治疗 ?? 0) + (项.连携就绪 ? 项.连携.治疗 : 0);
      const 比例 = 项.类型 === '恢复' ? '治疗 ' + Math.round(治疗比例 * 100) + '% 生命'
        : 项.类型 === '防御' ? '防护 ' + Math.round(项.预览.防护 * 100) + '%' : '基础伤害 ' + Math.round(项.预览.伤害比例 * 100) + '%';
      return 比例;
    };
    const 技能预览 = 项 => [
      技能效果(项), `招式命中 ${有符号(项.预览.命中修正)}`,
      项.预览.命中率 === undefined ? '' : `正常命中 ${有符号(项.预览.正常命中)}（${项.预览.命中率}%）`,
      项.拟态 ? '拟态 · 固定 A 级 · 单骰 · 独立熟练' : '',
      项.技能熟练 ? `熟练 ${项.技能熟练} ${(项.技能经验 / 10).toFixed(1)}点` + (项.技能下一档 === undefined ? ' · 已达圆满' : `/${项.技能下一档 / 10}点`) : '',
      项.类型 === '恢复' ? `回复 ${Math.round((项.回复体力 ?? 0) * 100)}% 体力、${Math.round((项.回复灵气 ?? 0) * 100)}% 灵气` : '',
      项.护盾 ? `护盾 ${Math.round(项.护盾 * 100)}% 标准生命` : '',
      项.反伤 ? `反震 ${Math.round(项.反伤 * 100)}% 实际承伤` : '',
      项.附加 ? `附加${项.附加} ${项.附加层 + (项.连携就绪 ? 项.连携.额外层 : 0)} 层` : '',
      项.连携 ? `${项.连携就绪 ? '连携就绪' : '连携'}「${项.连携.名称}」：${项.连携.说明}` : '',
      项.引爆 ? `${项.引爆就绪 ? '引爆就绪' : '引爆'}：命中持有${项.引爆.异常}的目标时消耗 1 层并提高伤害（+${项.引爆.伤害基点}基点）` : '',
      项.反应提示 ?? '',
      项.预览.越阶 ? '越阶 ' + 项.预览.越阶 + ' · 可能反噬' : ''
    ].filter(Boolean);
    const 当前组 = 技能分组.find(组 => 组.系 === 技能系);
    if (!当前组) 技能系 = '';
    const 可见技能 = 当前组 ? 当前组.技能 : 技能组;
    const 选中 = 可见技能.find(项 => 项.键 === 已选技能);
    const 技能面板 = () => `<section class="combat-deck">
      <div class="row"><b>觉醒技能</b><span class="sub">${技能组.length ? '选择技能查看效果，再确认施放' : '本阶暂无战斗技能'}</span></div>
      ${技能分组.length > 1 ? `<div class="combat-filters">${[{ 系: '', 技能: 技能组 }, ...技能分组].map(({ 系, 技能 }) =>
        `<button type="button" data-combat-action="筛选" data-combat-key="${esc(系)}" aria-pressed="${技能系 === 系}">${系 ? esc(系) + '系' : '全部'} · ${技能.length}</button>`).join('')}</div>` : ''}
      <div class="combat-grid">${可见技能.map(项 => `<button type="button" class="combat-card" data-combat-action="选技能" data-combat-key="${esc(项.键)}" aria-pressed="${项 === 选中}" data-kind="${esc(项.类型)}">
        <span>${esc(项.系 || '其他')}系 · ${esc(项.类型)}</span><b>${esc(项.名称)}</b>
        <small>${esc(技能效果(项))}${项.预览.命中率 === undefined ? '' : ' · 命中 ' + 项.预览.命中率 + '%'}</small>
        <small>${esc(战斗消耗(项.体力, 项.灵气))}</small>
        ${项.禁用原因 ? `<strong>${esc(项.禁用原因)}</strong>` : 项.连携就绪 || 项.引爆就绪 ? '<em>联动就绪</em>' : ''}
      </button>`).join('')}</div>
      ${选中 ? `<div class="combat-preview"><div class="row"><b>${esc(选中.名称)}</b><span>${esc(战斗消耗(选中.体力, 选中.灵气))}</span></div>
        <div class="combat-effects">${技能预览(选中).map(文 => `<span>${esc(文)}</span>`).join('')}</div>
        ${按钮(选中.键, '施放 · ' + 选中.名称, 战斗消耗(选中.体力, 选中.灵气), 选中.禁用原因)}</div>` : ''}
    </section>`;
    return `<div class="combat">
      ${提示 ? `<div class="empty">${esc(提示)}</div>` : ''}
      ${战斗 ? `<div class="row"><b>${esc(战斗.结果)}</b><span class="sub">第 ${num(战斗.回合)} 回合${战斗.结果 === '交战中' ? ` · 恢复 ${num(恢复次数.已用)}/${num(恢复次数.上限)}` : ''}</span></div>
        <div class="combat-units">${战斗单位卡(主角, 战斗.状态?.主角, 战斗.状态?.护盾?.主角)}${战斗单位卡(战斗.对手, 战斗.状态?.对手, 战斗.状态?.护盾?.对手)}</div>${同行}${战斗.结束原因 ? `<div class="sub">${esc(战斗.结束原因)}</div>` : ''}${战报}` : ''}
      ${票据 && 战斗?.结果 === '交战中' ? `<div class="combat-actions">
        ${动作.filter(项 => !项.技能).map(项 => 按钮(项.键, 项.名称, 战斗消耗(项.体力, 项.灵气), 项.禁用原因)).join('')}
        ${技能面板()}
        <button type="button" data-combat-action="终止" ${禁用}>强制终止战斗</button>
      </div>` : ''}
      ${待发送 ? `<div class="combat-form">
        <b>战斗${esc(存档战斗.结果)} · ${esc(存档战斗.对手.名称)} · ${num(存档战斗.回合)} 回合</b>
        ${要处置 ? `<label>处置倒地对手 <select data-combat-field="处置" ${禁用}>
          <option value="">请选择处置方式</option>
          <option value="击杀" ${战果处置 === '击杀' ? 'selected' : ''}>击杀对手并搜刮</option>
          <option value="保留" ${战果处置 === '保留' ? 'selected' : ''}>保留倒地状态</option>
        </select></label>` : ''}
        <button type="button" data-combat-action="发送" ${要处置 && !战果处置 ? 'disabled' : 禁用}>发送战果到正文</button>
      </div>` : ''}
      ${票据 && 主角 && 战斗?.结果 !== '交战中' ? 对手表单(界面, 禁用) : ''}
      ${!票据 && !战斗 && !提示 ? '<div class="empty">请在最新回复的战斗页选择对手。</div>' : ''}
      <div class="sub combat-status" role="status">${esc(战斗界面提示 || (战斗提交中 || 锁定 ? '正在处理，请稍候。' : ''))}</div>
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
       const 键 = el => el.dataset?.openKey || el.className;
       const 开着 = [...容器.querySelectorAll('details[open]')].map(键).filter(Boolean);
       上次 = '';
       渲染();
       for (const el of 容器.querySelectorAll('details')) if (开着.includes(键(el))) el.open = true;
    };
    容器.addEventListener('input', e => {
      if (e.target.dataset?.encounterField) 遭遇草稿[e.target.dataset.encounterField] = e.target.value;
    });
    容器.addEventListener('change', e => {
      if (e.target.dataset?.encounterField) 遭遇草稿[e.target.dataset.encounterField] = e.target.value;
      const 字段 = e.target.dataset?.combatField;
      if (字段 === '处置') { 战果处置 = e.target.value; 刷新(); }
      if (字段 === '对手') {
        所选对手 = e.target.value;
        刷新();
      }
    });
    容器.addEventListener('click', async e => {
      const 按钮 = e.target.closest('button[data-combat-action]');
      const 票据 = 当前战斗界面?.票据;
      if (!按钮 || 按钮.disabled || !票据 || 战斗提交中) return;
      if (按钮.dataset.combatAction === '终止' && !window.confirm('确认强制终止战斗？已结算的损耗会保留。')) return;
      const { combatAction, combatKey } = 按钮.dataset;
      if (combatAction === '手动') { 所选对手 = '补录'; 刷新(); return; }
      正在识别 = combatAction === '生成';
      if (combatAction === '筛选') { 技能系 = combatKey; 已选技能 = ''; 刷新(); return; }
      if (combatAction === '选技能') {
        已选技能 = combatKey;
        刷新();
        容器.querySelector('.combat-preview').scrollIntoView({ block: 'nearest' });
        return;
      }
      战斗提交中 = true;
      战斗界面提示 = '';
      刷新();
      try {
        if (combatAction === '发送') await 战斗服务.发送战果(票据, 战果处置);
        if (combatAction === '生成') {
          const { 新增, 复用, 失败 } = await 战斗服务.生成对手(票据);
          所选对手 = 新增[0] ?? 复用[0] ?? 所选对手;
          战斗界面提示 = 新增.length || 复用.length || 失败.length
            ? ['新增 ' + 新增.length + ' 名，沿用 ' + 复用.length + ' 名。', ...失败].join(' ')
            : '本条正文未发现可交战目标。';
        }
        if (combatAction === '补录') {
          const { 阶位, 当前生命, 招式 } = 遭遇草稿;
          所选对手 = await 战斗服务.补录(票据, { ...遭遇草稿, 阶位: 阶位 === '' ? undefined : Number(阶位),
            当前生命: 当前生命 === '' ? undefined : Number(当前生命), 招式: 招式 || undefined });
          战斗界面提示 = '对手已登记，核对资料后可开战。';
        }
        if (combatAction === '开战') {
          try { localStorage.setItem(存键, '战斗'); } catch (err) { /* 忽略 */ }
          await 战斗服务.开始(票据, 所选对手);
        }
        if (combatAction === '行动') await 战斗服务.行动(票据, combatKey);
        if (combatAction === '终止') {
          await 战斗服务.终止(票据);
          所选对手 = '';
          遭遇草稿 = { ...空遭遇草稿 };
        }
      } catch (error) {
        战斗界面提示 = typeof error?.message === 'string' ? error.message : '战斗操作失败。';
      } finally {
        正在识别 = false;
        战斗提交中 = false;
        刷新();
      }
    });
  };
