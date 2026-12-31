  let 修炼服务, 当前修炼界面;
let 技能服务, 当前技能界面, 当前技能行动者 = '', 当前技能动作 = '调息', 当前练习招式 = '', 当前急救药品 = '', 当前净水原料 = '', 当前觉醒系 = '', 当前传承来源 = '', 当前技能提示 = '';
  let 修炼连接提示 = '正在连接修炼脚本…';
  let 修炼界面提示 = '', 修炼续写中 = false, 展开修炼登记 = false, 展开修档 = false;
  let 修炼晶核编辑;
  const 修炼草稿 = { 动作: '打坐', 设施: '', 物品: '', 模式: undefined, 门槛: '', 契机: '', 机缘: '',
    登记类型: '事件', 名称: '', 登记物: '', 来源: '非人', 事件: '', 修档类型: '修档唯一', 修档名称: '', 修档品级: 'F' };

  const 修炼操作 = () => ({ 类型: 修炼草稿.动作, 设施: 修炼草稿.设施, 物品: 修炼草稿.物品,
    模式: 修炼草稿.模式, 门槛: 修炼草稿.门槛, 契机: 修炼草稿.契机, 机缘: 修炼草稿.机缘 });

  const 读修炼界面 = s => {
    try {
      修炼服务 = globalThis.星陨之后_修炼 ?? 修炼服务;
      const 资料 = 修炼服务?.查看(s, 本楼());
      const 操作 = 修炼操作();
      当前修炼界面 = 资料 ? { ...资料, 操作, 预览: 修炼服务.预览(s, 操作) } : { 提示: 修炼连接提示 };
    } catch (error) {
      console.warn('[星陨之后·修炼] 读取状态失败', error);
      当前修炼界面 = { 提示: '无法读取修炼状态。' };
    }
    let 技能界面 = null;
    try {
      技能服务 = globalThis.星陨之后_技能 ?? 技能服务;
      if (技能服务 && !当前修炼界面?.提示) {
        let 资料 = 技能服务.查看(s, 本楼());
        const 行动者名单 = 资料.行动者名单 || [资料.名];
        if (!行动者名单.includes(当前技能行动者)) 当前技能行动者 = 资料.名;
        if (当前技能行动者 !== 资料.名) 资料 = 技能服务.查看(s, 本楼(), 当前技能行动者);
        const 可选 = 资料.动作.filter(项 => 项.解锁).map(项 => 项.类型);
        if (!可选.includes(当前技能动作)) 当前技能动作 = 可选[0] || '调息';
        const 练技 = 资料.可练习 || [];
        if (!练技.some(项 => 项.编号 === 当前练习招式)) 当前练习招式 = 练技[0]?.编号 || '';
        const 药品 = 资料.可急救 || [];
        if (!药品.some(项 => 项.键 === 当前急救药品)) 当前急救药品 = 药品[0]?.键 || '';
        const 污染水 = 资料.可净水 || [];
        if (!污染水.some(项 => 项.键 === 当前净水原料)) 当前净水原料 = 污染水[0]?.键 || '';
        const 觉醒 = 技能服务.觉醒查看(s, 本楼());
        const 范畴 = 觉醒.选项.map(项 => 项.系别ID);
        if (!范畴.includes(当前觉醒系)) 当前觉醒系 = 范畴[0] || '';
        const 传承 = 技能服务.传承查看(s, 本楼());
        const 传承来源 = 传承.可研读 || [];
        if (!传承来源.some(项 => 项.键 === 当前传承来源)) 当前传承来源 = 传承来源[0]?.键 || '';
        当前技能界面 = { ...资料, 选择: 当前技能动作, 练技, 练习招式: 当前练习招式, 药品, 急救药品: 当前急救药品, 污染水, 净水原料: 当前净水原料,
          预览: 技能服务.预览(s, 资料.票据, 当前技能动作, 当前技能动作 === '练习' ? 当前练习招式 : 当前技能动作 === '急救' ? 当前急救药品 : 当前技能动作 === '净水' ? 当前净水原料 : '', 资料.名),
          觉醒: { ...觉醒, 选择: 当前觉醒系, 预览: 技能服务.觉醒预览(s, 觉醒.票据, 当前觉醒系) },
          传承: { ...传承, 选择: 当前传承来源, 预览: 技能服务.传承预览(s, 传承.票据, 当前传承来源) } };
        技能界面 = 当前技能界面;
      }
    } catch (error) {
      console.warn('[星陨之后·技能] 读取状态失败', error);
      技能界面 = { 提示: '无法读取技能状态。' };
    }
    return { ...当前修炼界面, 技能: 技能界面 };
  };

  const 觉醒强度文 = 项 => [
      项.伤害 ? `伤害 ${Math.round(项.伤害 * 100)}%` : '', 项.防护 ? `防护 ${Math.round(项.防护 * 100)}%` : '',
      项.治疗 ? `治疗 ${Math.round(项.治疗 * 100)}%` : '', 项.命中 ? `命中 ${项.命中 > 0 ? '+' : ''}${项.命中}` : '',
      项.破甲 ? `破甲 ${Math.round(项.破甲 * 100)}%` : '', 项.附加 ? `${项.附加}${项.附加层}层` : '',
    ].filter(Boolean).join(' · ');
  const 觉醒熟练文 = 项 => !项.熟练 ? '' : `熟练 ${esc(项.熟练.名称)} · ${esc((项.经验 / 10).toFixed(1))}${项.熟练.下一档 === undefined ? ' 点 · 已圆满' : `/${esc(项.熟练.下一档 / 10)} 点`} · 命中 +${esc(项.熟练.命中)} · 消耗优惠 ${esc(项.熟练.优惠)}%`;
  const 觉醒技能图鉴 = 资料 => !资料.图鉴?.length ? '' : `<details class="combat-skills" data-skill-book><summary>本命技能图鉴 · ${esc(资料.系)} ${esc(资料.图鉴.filter(项 => 项.已解锁).length)}/${esc(资料.图鉴.length)} 已解锁</summary>
      <div class="sub">阶位提升同时改变消耗与数值；标为“未解锁”的招式不会进入战斗招表。</div>
      ${资料.天赋?.length ? `<div class="sub" data-skill-talents>本命天赋（能力说明）：${资料.天赋.map(项 => `${esc(项.名称)}（${esc(项.用途)}）— ${esc(项.说明)}`).join('；')}</div>` : ''}
<div class="list">${资料.图鉴.map(项 => `<div class="item" data-skill-id="${esc(项.编号)}"><span class="n">${esc(项.名称)} · ${esc(项.类型)}</span><span class="q">${项.已解锁 ? `${esc(项.解锁)} 阶解锁 · 体力 ${esc(项.当前报价?.体力 ?? 项.体力)} / 灵气 ${esc(项.当前报价?.灵气 ?? 项.灵气)}` : 项.锁定原因 ? `${esc(项.解锁)} 阶已研读 · ${esc(项.锁定原因)}` : `${esc(项.解锁)} 阶解锁 · 未解锁`}</span><div class="sub">${esc(项.说明)} ${esc(项.特性)}</div>${项.已解锁 ? `<div class="sub">${esc(觉醒强度文(项))}${项.成长阶 ? ` · 已成长 ${esc(项.成长阶)} 阶` : ''}</div>${项.成长摘要 ? `<div class="sub" data-skill-growth>${esc(项.成长摘要)}</div>` : ''}<div class="sub" data-skill-mastery>${觉醒熟练文(项)}</div>` : ''}</div>`).join('')}</div></details>`;
  const 觉性技能栏 = 界面 => {
    if (!界面?.技能) return '';
    const 资料 = 界面.技能;
    if (资料.提示) return `<div class="card"><b>觉醒技能 · 战外（离线预定义）</b><div class="sub">${esc(资料.提示)}</div></div>`;
    const 预览 = 资料.预览, 可用 = 资料.动作.filter(项 => 项.解锁);
    const 停 = !资料.票据 || Boolean(资料.锁定) || !可用.length;
    const 图鉴 = 觉醒技能图鉴(资料);
    const 觉醒 = 资料.觉醒, 醒预 = 觉醒?.预览;
    const 正式觉醒 = 觉醒?.选项.length ? `<div class="card" data-skill-awaken><b>首次觉醒 · 选择本命系</b>
      <div class="sub">只能在灵气冲击现场觉醒一次；确认后按一阶标准初始化，旧的自定义技能不保留。</div>
      <div class="combat-form"><label>本命觉醒系<select data-awaken-choice data-skill-action="awaken-choose">${觉醒.选项.map(项 =>
        `<option value="${esc(项.系别ID)}"${觉醒.选择 === 项.系别ID ? ' selected' : ''}>${esc(项.名称)} · ${esc(项.系别)}</option>`).join('')}</select></label></div>
      <div class="sub">一阶：体力 ${esc(醒预.体力)} · 灵气 ${esc(醒预.灵气)} · 生命 ${esc(醒预.生命)}；战外调息与各系基础招式随觉醒开放。</div>
      ${醒预.原因.length ? `<div class="sub">${esc(醒预.原因.join(' '))}</div>` : ''}
      <button type="button" data-skill-action="awaken"${!觉醒.票据 || 资料.锁定 || 醒预.原因.length ? ' disabled' : ''}>确认觉醒为${esc(醒预.名称 || '所选系')}</button></div>` : '';
    const 传承 = 资料.传承, 传预 = 传承?.预览;
    const 正式传承 = 传承?.可研读.length ? `<div class="card" data-skill-legacy><b>传承研读 · 固定奖励</b>
      <div class="sub">只有已完成的同场搜刮点或地图中标记为“已探索”的遗迹才可作为来源；每项奖励只能领取一次。</div>
      <div class="combat-form"><label>完成传承来源<select data-skill-action="legacy-choose">${传承.可研读.map(项 =>
        `<option value="${esc(项.键)}"${传承.选择 === 项.键 ? ' selected' : ''}>${esc(项.名称)} · ${esc(项.技能)}</option>`).join('')}</select></label></div>
      <div class="sub">${esc(传预.说明)} · 研读 ${esc(传预.分钟)} 分钟 · 固定奖励：${esc(传预.技能)}（${esc(传预.类型)}）</div>
      <div class="sub">${esc(传预.特性)}</div>
      ${传预.原因.length ? `<div class="sub">${esc(传预.原因.join(' '))}</div>` : ''}
      <button type="button" data-skill-action="legacy"${!传预.来源 || !传承.票据 || 资料.锁定 || 传预.原因.length ? ' disabled' : ''}>研读并学会${esc(传预.技能)}</button></div>` : '';
    const 已学传承 = 传承?.已学传承?.length ? `<div class="sub">已学传承：${传承.已学传承.map(项 =>
      `${esc(项.名称)}（${esc(项.来源)}）`).join('、')}</div>` : '';
    return `<details class="combat-skills" data-skill-panel><summary>觉醒技能 · 战外（${esc(资料.系 || '未觉醒')} ${esc(资料.阶)} 阶）</summary>
      ${正式觉醒}
      ${正式传承}
      <div class="card"><div class="sub">生命 ${esc(资料.生命)}/${esc(资料.生命上限)} · 体力 ${esc(资料.体力)}/${esc(资料.体力上限)} · 灵气 ${esc(资料.灵气)}/${esc(资料.灵气上限)} · 理智 ${esc(资料.理智)} · 感染 ${esc(资料.感染度)}</div>
      <div class="combat-form"><label>行动者<select data-skill-action="actor-choose">${资料.行动者名单.map(名 =>
        `<option value="${esc(名)}"${资料.名 === 名 ? ' selected' : ''}>${esc(名 === 资料.名 ? `${名} · 本人` : `${名} · 同行`)}</option>`).join('')}</select></label>
      <label>战外用途<select data-skill-action="choose">${可用.map(项 =>
        `<option value="${esc(项.类型)}"${资料.选择 === 项.类型 ? ' selected' : ''}>${esc(项.类型)}</option>`).join('')}</select></label>
      ${资料.选择 === '练习' ? `<label>练习招式<select data-skill-action="practice-choose">${资料.练技.map(项 =>
        `<option value="${esc(项.编号)}"${资料.练习招式 === 项.编号 ? ' selected' : ''}>${esc(项.名称)}${项.来源 === '拟态' ? '（拟态）' : ''} · ${esc(项.熟练.名称)} ${esc((项.熟练.经验 / 10).toFixed(1))} 点</option>`).join('')}</select></label>` : ''}
      ${资料.选择 === '练习' && 资料.固定训练.some(项 => 项.编号 === 资料.练习招式) ? `<div class="sub">${esc(资料.固定训练.find(项 => 项.编号 === 资料.练习招式).说明)} ${esc(资料.固定训练.find(项 => 项.编号 === 资料.练习招式).用途)}</div>` : ''}
      ${资料.选择 === '急救' ? `<label>主角背包药品<select data-skill-action="aid-choose">${资料.药品.map(项 =>
        `<option value="${esc(项.键)}"${资料.急救药品 === 项.键 ? ' selected' : ''}>${esc(项.名称)} · 余 ${esc(项.数量)}</option>`).join('')}</select></label>` : ''}
      ${资料.选择 === '净水' ? `<label>主角背包污染水<select data-skill-action="water-choose">${资料.污染水.map(项 =>
        `<option value="${esc(项.键)}"${资料.净水原料 === 项.键 ? ' selected' : ''}>${esc(项.名称)} · 余 ${esc(项.数量)} ${esc(项.单位)}</option>`).join('')}</select></label>` : ''}
      <div class="sub">${esc(可用.find(项 => 项.类型 === 资料.选择)?.说明 || '当前觉醒系暂无可用的战外用途。')}</div>
      ${资料.选择 ? `<div class="sub">预计 ${esc(预览.分钟)} 分钟 · 灵气 ${esc(预览.灵气成本)} · 效果随 ${esc(资料.阶)} 阶成长（成长 ${esc(预览.等级)} 级）</div>
      ${资料.选择 === '急救' ? `<div class="sub">消耗一份主角背包药品，回复 ${esc(预览.急救量)} 点生命；熟练：${esc(资料.固定训练.find(项 => 项.编号 === 'training.firstaid').熟练.名称)}。</div>` : ''}
      ${资料.选择 === '净化' && 预览.净化量 > 0 ? `<div class="sub">清除 ${esc(预览.净化量)} 点感染，预计剩余 ${esc(Math.max(0, 资料.感染度 - 预览.净化量))} 点。</div>` : ''}
      ${资料.选择 === '净化' && 预览.压制感染 ? `<div class="sub">本次不降低感染，只压制下一次跨日恶化；结算消耗后不可叠加。</div>` : ''}
      ${预览.原因?.length ? `<div class="sub">${esc(预览.原因.join(' '))}</div>` : `<div class="sub">执行后会推进游戏时间并结算食水消耗。</div>`}
      <button type="button" data-skill-action="execute"${停 || 预览.原因?.length ? ' disabled' : ''}>确认${esc(资料.选择)}</button>` : ''}</div>
      ${资料.最近?.主角 === 资料.名 ? `<div class="sub">最近：${esc(资料.最近.动作)} · ${esc(资料.最近.事实)}</div>` : ''}
      ${图鉴}
      ${已学传承}
      <div class="sub">战外用途只读取当前阶位已解锁的预定义觉醒动作，不接收 AI 生成或玩家自填技能。</div>
      <div class="sub" role="status">${esc(当前技能提示 || 资料.锁定 || (资料.票据 ? '' : '请在最新助手楼层使用。'))}</div></div></details>`;
  };

  const 修炼项 = (值, 文 = 值, 禁用 = false) => ({ 值, 文, 禁用 });
  const 修炼选择 = (键, 标, 选项, 当前值 = 修炼草稿[键]) => `<label>${esc(标)}<select data-cultivation-field="${键}">${选项.map(({ 值, 文, 禁用 }) =>
    `<option value="${esc(值)}"${当前值 === 值 ? ' selected' : ''}${禁用 ? ' disabled' : ''}>${esc(文)}</option>`).join('')}</select></label>`;
  const 修炼输入 = (键, 标, type = 'text', 示例 = '') => `<label>${esc(标)}<input data-cultivation-field="${键}" type="${type}" value="${esc(修炼草稿[键])}" placeholder="${esc(示例)}"${type === 'number' ? ' min="1" step="1"' : ' maxlength="60"'}></label>`;
  const 显示修炼比例 = n => n > 0 && n < 0.01 ? '不足0.01' : String(n < 100 && num(n).toFixed(2) === '100.00' ? 99.99 : Number(num(n).toFixed(2)));
  const 晶核阶位文 = 值 => Number.isSafeInteger(值) && 值 >= 1 ? `${值} 阶` : '未登记';
  const 晶核动作文 = { 晶核补全: '补全资料', 晶核修档: '手动修正', 晶核已处理: '登记已处理' };

  const 修炼晶核栏 = (界面, 锁定) => {
    const 晶核 = 界面.物品.filter(物 => 物.类型 === '晶核');
    const 组 = 晶核.map(物 => {
      const 可用 = !物.问题.length;
      const 缺资料 = num(物.阶位) < 1 || 物.来源 === '未知';
      const 停 = Boolean(锁定) || Boolean(界面.禁用);
      const 按钮 = (动作, 文, 禁用) => `<button type="button" data-cultivation-action="${动作}" data-crystal-key="${esc(物.键)}"${禁用 ? ' disabled' : ''}>${文}</button>`;
      return `<div class="card" data-crystal-key="${esc(物.键)}"><div class="row"><b>${esc(物.名称)}</b><span>${esc(晶核阶位文(num(物.阶位)))} · ${esc(物.来源)}</span></div>
        <div class="sub">整组 ${esc(物.数量)} 枚 · 位置 ${esc(物.位置 || '未登记')} · 库存键 ${esc(物.键)}</div>
        ${物.问题.map(原因 => `<div class="sub">${esc(原因)}</div>`).join('')}
        <div class="row">${可用 ? 按钮('选晶核', '选择吸收', 停) : ''}
        ${缺资料 ? 按钮('晶核补全', '补全资料', 停) : ''}
        ${物.来源 === '人类未处理' ? 按钮('晶核已处理', 晶核动作文.晶核已处理, 停) : ''}
        ${按钮('晶核修档', 晶核动作文.晶核修档, Boolean(锁定))}</div></div>`;
    }).join('');
    return `<div class="cultivation-crystals"><b>吸收晶核</b>${组 || '<div class="sub">没有可取用的晶核。</div>'}
      ${晶核.some(物 => !物.问题.length) ? '' : '<div class="sub">可吸收晶核须在主角随身或当前基地仓库中，阶位不高于主角，且来源为非人或已处理的人类晶核。可补全或修正缺失资料；尚未处理的人类晶核须先有处理事实，再登记为已处理。</div>'}</div>`;
  };

  const 修炼晶核编辑栏 = 界面 => {
    const 编辑 = 修炼晶核编辑;
    if (!编辑) return '';
    const 原 = 编辑.原;
    const 补 = 编辑.操作 === '晶核补全';
    const 修 = 编辑.操作 === '晶核修档';
    const 处理 = 编辑.操作 === '晶核已处理';
    const 选源 = 当前值 => `<select data-crystal-field="来源">${(当前值 && !['非人', '人类已处理', '人类未处理', '特殊', '未知'].includes(当前值) ?
      `<option value="${esc(当前值)}" selected disabled>${esc(当前值)}（旧值，请重选）</option>` : '')}
      ${补 ? '<option value="">请选择</option>' : ''}${['非人', '人类未处理', '人类已处理', '特殊', '未知'].map(值 =>
        `<option value="${值}"${当前值 === 值 ? ' selected' : ''}>${值}</option>`).join('')}</select>`;
    const 填阶 = 处理 || 补 && 原.阶位 >= 1 ? `<div class="sub">阶位：${esc(晶核阶位文(原.阶位))}${补 ? '（只补缺失项）' : ''}</div>` :
      `<label>阶位<input type="number" min="1" max="11" step="1" data-crystal-field="阶位" value="${esc(编辑.阶位)}" placeholder="1–11"${补 ? ' required' : ''}></label>`;
    const 填源 = 处理 ? `<div class="sub">来源：${esc(原.来源)} → 人类已处理</div>` :
      补 && 原.来源 !== '未知' ? `<div class="sub">来源：${esc(原.来源)}（只补缺失项）</div>` :
      `<label>来源${选源(编辑.来源)}</label>`;
    const 草阶 = 编辑.阶位 === '' ? 0 : Number(编辑.阶位);
    const 新阶 = 处理 || 补 && 原.阶位 >= 1 ? 原.阶位 : Number.isSafeInteger(草阶) && 草阶 >= 1 && 草阶 <= 11 ? 草阶 : undefined;
    const 新源 = 处理 ? '人类已处理' : !修 && 补 && 原.来源 !== '未知' ? 原.来源 : 编辑.来源;
    const 差异 = `阶位 ${晶核阶位文(原.阶位)} → ${新阶 === undefined ? '待填写有效整数' : 晶核阶位文(新阶)}；来源 ${原.来源} → ${新源 || '待选择'}`;
    return `<div class="card"><div class="row"><b>${晶核动作文[编辑.操作]} · ${esc(原.名称 || 编辑.键)}</b><span>整组 ${esc(原.数量)} 枚</span></div>
      <div class="sub">位置 ${esc(原.位置 || '未登记')} · 库存键 ${esc(编辑.键)}</div>
      <div class="combat-form">${填阶}${填源}</div>
      <div><b>保存前核对：</b>${esc(差异)}</div>
      <div class="sub">${处理 ? '仅登记已有的人类晶核处理事实，不新增加工步骤。' : 修 ? '仅修正这组晶核的阶位或来源，未填阶位保持未登记；不消耗晶核、不推进时间，也不会自动吸收。' : '仅补全缺失资料，不覆盖已有值。'}</div>
      <button type="button" data-cultivation-action="晶核保存"${锁定 || !界面.票据 ? ' disabled' : ''}>确认保存</button>
      <button type="button" data-cultivation-action="晶核取消">取消</button></div>`;
  };

  const 修炼登记栏 = 界面 => {
    const { 登记类型: 类型 } = 修炼草稿;
    let 输入;
    if (类型 === '功法') {
      输入 = 修炼选择('名称', '功法', [修炼项('', '请选择'), ...界面.功法可登记.map(项 => 修炼项(项.名称, 项.名称 + ' · ' + 项.品级 + '级'))]);
    } else if (类型 === '晶核来源') {
      输入 = 修炼选择('登记物', '晶核', [修炼项('', '请选择'), ...界面.物品.filter(物 =>
        物.类型 === '晶核' && ['未知', '人类未处理'].includes(物.来源)).map(物 => 修炼项(物.键, 物.名称))]) +
        修炼选择('来源', '来源', ['非人', '人类未处理', '人类已处理'].map(项 => 修炼项(项)));
    } else {
      输入 = 修炼选择('事件', '可领取成果', [修炼项('', '请选择'), ...界面.成果.map(项 => 修炼项(项.编号,
        `${项.名称} · ${项.等级 || 项.系别 || 项.品级 || 项.类型} · 第 ${项.楼层} 楼`))]);
    }
    return `<details class="combat-skills"${展开修炼登记 ? ' open' : ''} data-cultivation-details><summary>登记已有成果</summary>
      <div class="combat-form">${修炼选择('登记类型', '登记内容', [修炼项('事件', '剧情成果'), 修炼项('功法', '换用功法'), 修炼项('晶核来源')])}
      ${输入}<button type="button" data-cultivation-action="登记">确认登记</button></div></details>`;
  };
  const 修档栏 = 禁用 => `<details class="combat-skills"${展开修档 ? ' open' : ''} data-cultivation-repair><summary>修档 · 玩家修正</summary>
    <fieldset class="cultivation-form"${禁用 ? ' disabled' : ''}><div class="combat-form">
    ${修炼选择('修档类型', '修档内容', [修炼项('修档唯一', '补发唯一机缘'), 修炼项('修档功法', '修正功法品级')])}
    ${修炼输入('修档名称', '名称')}${修炼草稿.修档类型 === '修档功法' ?
      修炼选择('修档品级', '品级', ['F','E','D','C','B','A','S','SS','SSS'].map(项 => 修炼项(项))) : ''}
    <button type="button" data-cultivation-action="修档">保存玩家修正</button></div></fieldset></details>`;

  const 修炼页 = 界面 => {
    if (!界面 || 界面.提示) return `<div class="empty">${esc(界面?.提示 || 修炼连接提示)}</div>`;
    const { 名, 阶, 进度, 感应, 上限, 品级, 功法, 最近, 预览, 锁定, 票据 } = 界面;
    const 突破 = 修炼草稿.动作 === '突破';
    const 已达上限 = 阶 >= 上限;
    const 突破封顶 = 突破 && 已达上限;
    const 选操作 = 修炼选择('动作', '操作', [修炼项('打坐'), 修炼项('晶核', '吸收晶核'), 修炼项('聚气丹', '服用聚气丹'),
      修炼项('突破', 已达上限 ? '突破（已达上限）' : '突破', 已达上限)]);
    const 双门槛 = 突破 && 预览.两种门槛;
    const 选门槛 = 双门槛 ? 修炼选择('门槛', '突破门槛', [
      修炼项('', '请选择'), 修炼项('丹药', '用同阶破境丹'), 修炼项('契机', '用契机')]) : '';
    const 设施 = 修炼选择('设施', '场地', [修炼项('', '当前位置'), ...界面.环境.建筑.map(项 => 修炼项(项.键, 项.名称))]);
    const 物品 = 突破 ? '破境丹' : 修炼草稿.动作;
    const 选物 = 物品 === '打坐' || 双门槛 && !修炼草稿.门槛 ? '' : 修炼选择('物品', 双门槛 && 修炼草稿.门槛 === '契机' ? '额外服丹（可选）' : '消耗品', [修炼项('', 突破 ? '本次不服丹' : '请选择'),
      ...界面.物品.filter(物 => 物.类型 === 物品 && (!双门槛 || 修炼草稿.门槛 !== '丹药' || 物.阶位 === 阶)).map(物 => 修炼项(物.键,
        `${物.名称} · ${物.阶位 || '?'}阶 · ${物.数量}份${物.禁用 ? ' · ' + 物.禁用 : ''}`, Boolean(物.禁用)))]);
    const 选契机 = 突破 && 预览.模式 === '普通' && (!双门槛 || 修炼草稿.门槛 === '契机') ? 修炼选择('契机', '契机', [修炼项('', '未选择'),
      ...界面.契机.map(项 => 修炼项(项.键, `${项.名称} · ${项.等级}${项.来源 === '玩家修正' ? ' · 玩家修正' : ''}`))]) : '';
    const 选机缘 = 突破 && 预览.目标 === 10 && 上限 === 10 ? 修炼选择('机缘', '唯一机缘', [修炼项('', '未选择'),
      ...界面.契机.filter(项 => 项.等级 === '唯一').map(项 => 修炼项(项.键, 项.名称 + (项.来源 === '玩家修正' ? ' · 玩家修正' : '')))]) : '';
    const 结果卡 = 最近 ? `<div class="card"><b>最近结算 · ${esc(最近.动作 === "undefined突破" ? "突破" : 最近.动作)}</b><div>${esc(最近.事实)}</div>${最近.骰点 ?
      `<div class="sub">骰点 ${最近.骰点} · 成功率 ${最近.成功率}%</div>` : ''}${最近.正文 ? `<p>${esc(最近.正文)}</p>` : ''}</div>` : '';
    const 禁操作 = !票据 || Boolean(界面.禁用) || 锁定;
    const 默认强行 = 突破 && 修炼草稿.模式 === undefined && 预览.模式 === '强行';
    const 预览文字 = [突破 ? `突破目标 ${阶} 阶 → ${预览.目标} 阶` : '', `${预览.小时} 小时`, 预览.时钟 ? `结束于第 ${预览.时钟.天数} 天 ${预览.时钟.时间}` : '',
      `有效灵气${预览.场地.名称}`, 预览.物名 ? `消耗 ${预览.物名} ×1${预览.用途 ? '（' + 预览.用途 + '）' : ''}` : '',
      预览.契机名 ? `消耗契机 ${预览.契机名}` : '', 预览.机缘名 && 预览.机缘 !== 预览.契机 ? `消耗机缘 ${预览.机缘名}` : '', 突破 ?
        `成功率 ${预览.成功率}% · 失败掉 ${预览.失败倒退} 个百分点并受${预览.伤势}` : `修炼进度 +${显示修炼比例(预览.收益)}%`].filter(Boolean).join(' · ');
    return `<section class="combat cultivation"><div class="card"><div class="row"><b>${esc(名 || '当前主角')}</b><span>${阶} 阶 · 当前上限 ${上限} 阶</span></div>
      <progress value="${num(进度)}" max="100" aria-label="修炼进度"></progress>
      <div class="sub">进度 ${esc(显示修炼比例(进度))}% · 感应${esc(感应)} · ${esc(功法)}${品级 ? `（${esc(品级)}级）` : ''}</div></div>
      ${结果卡}${界面.可续写 ? `<button type="button" data-cultivation-action="续写"${锁定 || 修炼续写中 ? ' disabled' : ''}>${修炼续写中 ? '正在续写…' : '续写这次结果'}</button>` : ''}
      ${票据 && !界面.禁用 ? `<fieldset class="cultivation-form"${禁操作 ? ' disabled' : ''}><div class="combat-form">
        ${选操作}${突破封顶 ? `<div class="sub">已达当前 ${上限} 阶上限。</div>` : `${设施}
        ${突破 ? 修炼选择('模式', '方式', [修炼项('普通', '普通突破'), 修炼项('强行', '强行突破')], 预览.模式) : ''}${选门槛}${选物}${选契机}${选机缘}
        ${默认强行 ? '<div class="sub">缺少普通突破条件，已预选强行突破。</div>' : ''}
        <div class="sub">${esc(预览文字)}</div>${预览.技能变化 ? `<div class="sub" data-cultivation-skill-changes>${esc(觉醒技能变化摘要(预览.技能变化))}</div>` : ''}${预览.原因.length ? `<div class="sub">${esc(预览.原因.join(' '))}</div>` : ''}
        <button type="button" data-cultivation-action="执行"${预览.原因.length ? ' disabled' : ''}>${突破 ? `确认突破至 ${预览.目标} 阶 · ${esc(预览.模式)} · ${预览.成功率}%` : `确认${esc(修炼草稿.动作)}`}</button>`}</div>
        ${修炼登记栏(界面)}</fieldset>` : `<div class="sub">${esc(界面.禁用 || '请在最新楼层操作。')}</div>`}
      ${票据 && 修炼草稿.动作 === '晶核' ? 修炼晶核栏(界面, 锁定) : ''}
      ${修炼晶核编辑 ? 修炼晶核编辑栏(界面) : ''}
      ${票据 ? 修档栏(锁定) : ''}
      ${觉性技能栏(界面)}
      <div class="sub combat-status" role="status">${esc(修炼界面提示 || 界面.繁忙 || '')}</div></section>`;
  };

  const 挂修炼页 = (渲染, 就绪 = 渲染, 等待 = globalThis.waitGlobalInitialized) => {
    if (typeof waitGlobalInitialized === 'function') {
      等待('星陨之后_修炼').then(接口 => {
        修炼服务 = globalThis['星陨之后_修炼'] ?? 接口;
        就绪();
      }).catch(error => {
        修炼连接提示 = '修炼脚本连接失败。';
        console.warn('[星陨之后·修炼] 服务连接失败', error);
        就绪();
      });
    } else 修炼连接提示 = '未连接酒馆助手的修炼脚本。';
    const 页 = 选('#panes');
    页.addEventListener('toggle', e => {
      if (e.target.matches('[data-cultivation-details]')) 展开修炼登记 = e.target.open;
      if (e.target.matches('[data-cultivation-repair]')) 展开修档 = e.target.open;
    }, true);
    页.addEventListener('input', e => {
      const 域 = e.target.closest('input[data-cultivation-field]');
      if (域) 修炼草稿[域.dataset.cultivationField] = 域.value;
      const 晶核域 = e.target.closest('input[data-crystal-field]');
      if (晶核域 && 修炼晶核编辑) 修炼晶核编辑[晶核域.dataset.crystalField] = 晶核域.value;
    });
    页.addEventListener('change', e => {
      const 晶核域 = e.target.closest('[data-crystal-field]');
      if (晶核域) {
        if (修炼晶核编辑) 修炼晶核编辑[晶核域.dataset.crystalField] = 晶核域.value;
        渲染();
        return;
      }
      const 域 = e.target.closest('select[data-cultivation-field]');
      if (!域) return;
      const 键 = 域.dataset.cultivationField;
      修炼草稿[键] = 域.value;
      if (键 === '动作') 修炼草稿.模式 = undefined;
      if (键 === '动作' || 键 === '模式' || 键 === '门槛') {
        修炼草稿.物品 = ''; 修炼草稿.契机 = ''; 修炼草稿.机缘 = '';
        if (键 !== '门槛') 修炼草稿.门槛 = '';
      }
      if (键 === '登记类型') 修炼草稿.名称 = '';
      渲染();
    });
    页.addEventListener('click', async e => {
      const 技能按钮 = e.target.closest('[data-skill-action]');
      if (技能按钮) {
        if (技能按钮.dataset.skillAction === 'legacy') {
          const 界面 = 当前技能界面?.传承;
          if (!界面?.票据 || !技能服务 || 技能按钮.matches(':disabled')) return;
          当前技能提示 = '';
          try {
            技能服务.传承执行(界面.票据, 界面.选择, 技能服务.传承确认(界面.预览));
            当前技能提示 = `研读完成，已学会${界面.预览.技能}。`;
            当前传承来源 = '';
          } catch (error) {
            当前技能提示 = error?.message || '传承研读失败。';
          }
          渲染();
          return;
        }
        if (技能按钮.dataset.skillAction === 'awaken') {
          const 界面 = 当前技能界面?.觉醒;
          if (!界面?.票据 || !技能服务 || 技能按钮.matches(':disabled')) return;
          当前技能提示 = '';
          try {
            技能服务.觉醒执行(界面.票据, 界面.选择, 技能服务.觉醒确认(界面.预览));
            当前技能提示 = `已觉醒为${界面.预览.名称}系。`;
            当前觉醒系 = '';
          } catch (error) {
            当前技能提示 = error?.message || '首次觉醒失败。';
          }
          渲染();
          return;
        }
        if (技能按钮.dataset.skillAction === 'execute') {
          const 界面 = 当前技能界面;
          if (!界面?.票据 || !技能服务 || 技能按钮.matches(':disabled')) return;
          当前技能提示 = '';
          try {
             技能服务.执行(界面.票据, 界面.选择, 技能服务.确认(界面.预览), 界面.选择 === '练习' ? 界面.练习招式 : 界面.选择 === '急救' ? 界面.急救药品 : 界面.选择 === '净水' ? 界面.净水原料 : '', 界面.名);
            当前技能提示 = `${界面.选择}完成。`;
          } catch (error) {
            当前技能提示 = error?.message || '技能操作失败。';
          }
          渲染();
        }
        return;
      }
      const 按钮 = e.target.closest('[data-cultivation-action]');
      const 界面 = 当前修炼界面;
      if (!按钮 || 按钮.matches(':disabled') || !界面?.票据) return;
      const 动作 = 按钮.dataset.cultivationAction;
      const 续写 = 动作 === '续写';
      if (续写 && 修炼续写中) return;
      if (续写) 修炼续写中 = true;
      修炼界面提示 = '';
      try {
        if (动作 === '晶核取消') { 修炼晶核编辑 = undefined; return; }
        if (动作 === '选晶核') {
          const 项 = 界面.物品.find(物 => 物.键 === 按钮.dataset.crystalKey && 物.类型 === '晶核' && !物.问题.length);
          if (项) 修炼草稿.物品 = 项.键;
          return;
        }
        if (动作 === '晶核补全' || 动作 === '晶核修档' || 动作 === '晶核已处理') {
          const 项 = 界面.物品.find(物 => 物.键 === 按钮.dataset.crystalKey && 物.类型 === '晶核');
          if (!项) return;
          修炼草稿.物品 = '';
          修炼晶核编辑 = { 操作: 动作, 键: 项.键, 原: { ...项.原资料 },
            阶位: 动作 === '晶核补全' ? '' : num(项.阶位) >= 1 ? String(项.阶位) : '',
            来源: 动作 === '晶核补全' ? (项.来源 === '未知' ? '' : 项.来源) : 项.来源 };
          return;
        }
        if (动作 === '晶核保存') {
          const 编辑 = 修炼晶核编辑;
          if (!编辑) return;
          const 登记 = { 类型: 编辑.操作 === '晶核已处理' ? '晶核已处理' : 编辑.操作 === '晶核补全' ? '补全晶核' : '修档晶核',
            物品: 编辑.键, 原: 编辑.原 };
          if (编辑.操作 === '晶核修档') 登记.阶位 = Number(编辑.阶位);
          if (编辑.操作 === '晶核补全' && num(编辑.原.阶位) < 1) 登记.阶位 = Number(编辑.阶位);
          if (编辑.操作 !== '晶核已处理' && 编辑.来源) 登记.来源 = 编辑.来源;
          修炼界面提示 = 修炼服务.登记(界面.票据, 登记) || '晶核资料已保存。';
          修炼晶核编辑 = undefined;
          修炼草稿.物品 = '';
          修炼草稿.门槛 = '';
        }
        if (动作 === '执行') {
          const 提交 = 修炼服务.执行(界面.票据, 界面.操作, JSON.stringify(界面.预览));
          if (界面.操作.类型 === '聚气丹' || 界面.操作.类型 === '突破' && 界面.预览.物品) await 提交;
          if (界面.操作.类型 === '突破') {
            修炼草稿.门槛 = ''; 修炼草稿.物品 = ''; 修炼草稿.契机 = ''; 修炼草稿.机缘 = '';
          }
        }
        if (续写) { 渲染(); await 修炼服务.续写(界面.票据); }
        if (动作 === '登记') 修炼服务.登记(界面.票据, { 类型: 修炼草稿.登记类型, 名称: 修炼草稿.名称,
          物品: 修炼草稿.登记物, 来源: 修炼草稿.来源, 编号: 修炼草稿.事件 });
        if (动作 === '修档') 修炼服务.登记(界面.票据, { 类型: 修炼草稿.修档类型, 名称: 修炼草稿.修档名称, 品级: 修炼草稿.修档品级 });
      } catch (error) {
        修炼界面提示 = error?.message || '修炼操作失败。';
      } finally {
        if (续写) 修炼续写中 = false;
        渲染();
      }
    });
    页.addEventListener('change', e => {
      const 传承 = e.target.closest('select[data-skill-action="legacy-choose"]');
      if (传承) {
        当前传承来源 = 传承.value;
        当前技能提示 = '';
        渲染();
        return;
      }
      const 觉醒 = e.target.closest('select[data-awaken-choice]');
      if (觉醒) {
        当前觉醒系 = 觉醒.value;
        当前技能提示 = '';
        渲染();
        return;
      }
      const 练技 = e.target.closest('select[data-skill-action="practice-choose"]');
      if (练技) {
        当前练习招式 = 练技.value;
        当前技能提示 = '';
        渲染();
        return;
      }
      const 急救品 = e.target.closest('select[data-skill-action="aid-choose"]');
      if (急救品) {
        当前急救药品 = 急救品.value;
        当前技能提示 = '';
        渲染();
        return;
      }
      const 污染水 = e.target.closest('select[data-skill-action="water-choose"]');
      if (污染水) {
        当前净水原料 = 污染水.value;
        当前技能提示 = '';
        渲染();
        return;
      }
      const 行动者 = e.target.closest('select[data-skill-action="actor-choose"]');
      if (行动者) {
        当前技能行动者 = 行动者.value;
        当前技能提示 = '';
        渲染();
        return;
      }
      const 域 = e.target.closest('select[data-skill-action="choose"]');
      if (!域) return;
      当前技能动作 = 域.value;
      当前技能提示 = '';
      渲染();
    });
  };
