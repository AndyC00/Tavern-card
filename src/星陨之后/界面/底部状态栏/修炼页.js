  let 修炼服务, 当前修炼界面;
  let 修炼连接提示 = '正在连接修炼脚本…';
  let 修炼界面提示 = '', 修炼续写中 = false, 展开修炼登记 = false, 展开修档 = false;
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
    return 当前修炼界面;
  };

  const 修炼项 = (值, 文 = 值, 禁用 = false) => ({ 值, 文, 禁用 });
  const 修炼选择 = (键, 标, 选项, 当前值 = 修炼草稿[键]) => `<label>${esc(标)}<select data-cultivation-field="${键}">${选项.map(({ 值, 文, 禁用 }) =>
    `<option value="${esc(值)}"${当前值 === 值 ? ' selected' : ''}${禁用 ? ' disabled' : ''}>${esc(文)}</option>`).join('')}</select></label>`;
  const 修炼输入 = (键, 标, type = 'text', 示例 = '') => `<label>${esc(标)}<input data-cultivation-field="${键}" type="${type}" value="${esc(修炼草稿[键])}" placeholder="${esc(示例)}"${type === 'number' ? ' min="1" step="1"' : ' maxlength="60"'}></label>`;
  const 显示修炼比例 = n => n > 0 && n < 0.01 ? '不足0.01' : String(n < 100 && num(n).toFixed(2) === '100.00' ? 99.99 : Number(num(n).toFixed(2)));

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
        <div class="sub">${esc(预览文字)}</div>${预览.原因.length ? `<div class="sub">${esc(预览.原因.join(' '))}</div>` : ''}
        <button type="button" data-cultivation-action="执行"${预览.原因.length ? ' disabled' : ''}>${突破 ? `确认突破至 ${预览.目标} 阶 · ${esc(预览.模式)} · ${预览.成功率}%` : `确认${esc(修炼草稿.动作)}`}</button>`}</div>
        ${修炼登记栏(界面)}</fieldset>` : `<div class="sub">${esc(界面.禁用 || '请在最新楼层操作。')}</div>`}
      ${票据 ? 修档栏(锁定) : ''}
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
    });
    页.addEventListener('change', e => {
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
      const 按钮 = e.target.closest('[data-cultivation-action]');
      const 界面 = 当前修炼界面;
      if (!按钮 || 按钮.matches(':disabled') || !界面?.票据) return;
      const 动作 = 按钮.dataset.cultivationAction;
      const 续写 = 动作 === '续写';
      if (续写 && 修炼续写中) return;
      if (续写) 修炼续写中 = true;
      修炼界面提示 = '';
      try {
        if (动作 === '执行') {
          修炼服务.执行(界面.票据, 界面.操作, JSON.stringify(界面.预览));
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
  };
