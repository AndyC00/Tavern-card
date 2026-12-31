import { 十分位, 建材数量文本, 独立物品分类, 分解建材数量, 固定遗物资料, 物品展示资料, 排队鉴定所, 空间负重克 } from '../../共用/物品规则.ts'; // @inline

import { 创建服务恢复 } from '../../共用/服务恢复.ts'; // @inline
import { 挂显示偏好 } from '../../共用/显示偏好.ts'; // @inline
import { 创建建筑界面 } from '../../共用/建筑界面.ts'; // @inline
import { 挂历史界面 } from '../../共用/历史界面.ts'; // @inline
import { 取界面草稿, 找界面草稿, 旧正文草稿, 有界面草稿原值, 复制界面草稿, 新界面草稿行, 开始界面草稿请求, 完成界面草稿请求, 记界面草稿焦点, 更新界面草稿容器 } from '../../共用/界面草稿.ts'; // @inline
import { 可用库存, 随身位置, 主角背包物品, 主角闲置物品, 物品已穿戴, 是聚落库存, 聚落库存, 资源归类, 汇总库存, 库存分类, 是物品分类, 库存品质, 物品重量克, 计算背包负重, 千克文本 } from '../../共用/库存.ts'; // @inline
import { 创建界面刷新调度 } from './刷新调度.ts'; // @inline

挂历史界面(() => {
  const 选 = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
  const 有 = o => o && typeof o === 'object' && Object.keys(o).length > 0;
  const 页签 = ['人物', '战斗', '修炼', '背包', '基地', '攻城', '库存', '地图'];
  const 存键 = '星陨之后·底栏页签';
  let 当前页 = (() => {
    try { const 页 = localStorage.getItem(存键); return 页签.includes(页) ? 页 : '人物'; }
    catch { return '人物'; }
  })();


// @include ../../共用/年龄.js
// @include 角色改名与楼层变量.js
// @include 组件与日期.js
// @include 装备区.ts
// @include 物资登记表单.ts
// @include 背包食水.ts
// @include 搜刮面板.ts
// @include 背包交易.ts
// @include 物资转移.ts
// @include 物品操作.ts
// @include 攻城决定.ts
// @include 页签视图.js
// @include 战斗页.js
// @include 修炼页.js
// @include 本轮参考.js
// @include 预警交互.js
  // ---------- 总渲染 ----------
  const 临时展开 = new Map();
  const 连接 = 创建服务恢复(选('#service-status'));
  const 显示设置 = 挂显示偏好(选('#display-settings'), () => {
    临时展开.clear();
    上次 = '';
    渲染();
  });
  const 偏好 = 显示设置.值;
  if (页签.includes(偏好.首屏)) 当前页 = 偏好.首屏;
  const 展开模块 = 键 => (临时展开.get(键) ?? 偏好.展开.includes(键)) ? 'open' : '';
  选('#panes').addEventListener('toggle', ({ target }) => {
    if (target.isConnected && target.dataset.module) 临时展开.set(target.dataset.module, target.open);
  }, true);
  const 页签栏 = 选('#tabs');
  页签栏.innerHTML = 页签.map(页 => `<button type="button" class="tab" data-k="${页}">${页}</button>`).join('');
  const 页签按钮 = [...页签栏.querySelectorAll('.tab')];
  const 更新预警 = 挂预警(选('#survival'), 偏好, () => 页签按钮.find(钮 => 钮.dataset.k === '背包').click());
  const 更新页签 = (主角显示名 = '人物') => {
    for (const 按钮 of 页签按钮) {
      const 选中 = 按钮.dataset.k === 当前页;
      按钮.classList.toggle('on', 选中);
      按钮.setAttribute('aria-pressed', String(选中));
      if (按钮.dataset.k === '人物' && 按钮.textContent !== 主角显示名) 按钮.textContent = 主角显示名;
    }
  };
  let 上次 = '';
  let 最近渲染错误 = '';
  let 上次可编辑 = false;
  const 执行渲染 = () => {
    底栏.classList.toggle('compact', 偏好.精简);
    渲染本轮参考(本楼());
    const 编辑楼 = 读编辑楼层();
    const 物资页 = 当前页 === '背包' || 当前页 === '库存';
    const 档案 = 物资页 ? 读物资状态楼层(本楼()) : 编辑楼 ?? 读状态楼层(本楼());
    const s = 档案?.状态 ?? (typeof getVariables !== 'function' ? window.__测试数据__ : null);
    const 可编辑 = Boolean(编辑楼 && 编辑楼.选项.message_id === 档案?.选项.message_id);
    const 登记表 = 可编辑 ? 已确认年龄() : null;
    const 战斗界面 = s && 当前页 === '战斗' ? 读战斗界面(s) : null;
    const 修炼界面 = s && 当前页 === '修炼' ? 读修炼界面(s) : null;
    const 装备界面 = s && 当前页 === '人物' ? 读装备界面(s, 档案?.选项.message_id === 本楼() ? 本楼() : -1) : null;
    if (s) 读物品界面(s, 本楼());
    const 食水界面 = s && 当前页 === '背包' ? 读背包食水(s, 本楼()) : null;
    渲染搜刮面板(s, 档案?.选项.message_id === 本楼() && 本楼() === 末楼() ? 本楼() : -1);
    const 交易界面 = s && 当前页 === '背包' ? 读背包交易(s, 档案?.选项.message_id === 本楼() ? 本楼() : -1) : null;
    const 转移界面 = s && 物资页 ? 读物资转移(s, 本楼()) : null;
    const 建筑视图 = s && 当前页 === '基地' ? 建筑面板.读取(s, 档案?.选项.message_id === 本楼() ? 本楼() : -1) : null;
    const 攻城界面 = s && 当前页 === '攻城' ? 读攻城决定(s, 档案?.选项.message_id === 本楼() ? 本楼() : -1) : null;
    const 签名 = JSON.stringify([档案?.选项.message_id, s, 当前页, 可编辑, 登记表, 战斗界面, 战斗界面提示, 战斗提交中, 战斗续写中,
      修炼界面, 当前页 === '修炼' ? [修炼草稿.登记类型, 修炼草稿.修档类型, 修炼界面提示, 修炼续写中] : null, 装备界面,
      当前页 === '背包' ? [食水界面, 消耗提示, 交易界面, 交易提示, 交易提交中, 当前报价草稿()?.原值] : null,
      建筑视图, 转移界面, 当前页 === '攻城' ? [攻城界面, 攻城决定提示, 攻城决定提交中] : null]);
    更新预警(s, 档案, s ? 改名映射(s) : {});
    if (签名 === 上次) return;
    上次可编辑 = 可编辑;
    const 内容区 = 选('#panes');
    const 负重提示位置 = 选('#backpack-notice');
    const 负重提示 = s ? 背包结算提示(s, 本楼()) : '';
    负重提示位置.textContent = 负重提示;
    负重提示位置.hidden = !负重提示;
    if (!s) {
      更新页签();
      选('#head').innerHTML = '<span class="day">没有找到变量</span>';
      内容区.innerHTML = '<div class="pane on"><div class="empty">当前楼层没有可用状态。</div></div>';
      上次 = 签名;
      return;
    }
    const 世 = s.世界 || {}, 天 = num(世.天数, 1);
    选('#head').innerHTML = `<div class="survey-heading">
      <span class="survey-day"${数值编辑属性(可编辑, '校正时钟')}>第 <b>${天}</b> 天</span>
      <span class="clock"${数值编辑属性(可编辑, '校正时钟')}>${esc(世.时间 || '')} ${esc(世.时段 || '')}</span>
      <h2 class="survey-place">${世.地点待确认 ? '地点待确认' : esc(读取世界场景(s).地点 || '未知')}</h2>
      <span class="danger ${esc(世.危险等级)}">危险：${esc(世.危险等级 || '—')}</span>
    </div><div class="survey-sketch" aria-hidden="true"></div>
    <div class="meta">${档案 ? `第 ${档案.选项.message_id} 楼 · ` : ''}${日期(天)} · ${季(天)} · ${esc(世.天气 || '')} · 灵气${esc(世.灵气浓度 || '')}</div>`;
    const 主角 = ['陆知行', '季伯常'].includes(s.全局?.当前路线) ? s.全局.当前路线 : '';
    const 表 = 改名映射(s);
    更新页签(换名(主角 || '人物', 表));
    const 页 = {
      人物: () => 主角 ? 人物页(s, 主角, 可编辑, 登记表) : '<div class="empty">尚未选择主角。</div>',
      战斗: () => 战斗页(战斗界面), 修炼: () => 修炼页(修炼界面), 背包: () => 背包负重区(s) + 背包食水区(s) + 背包药品区(s) + 物资转移状态() + 背包页(s) + '<div class="sub">' + esc(物品提示) + '</div>',
      基地: () => 建筑面板.渲染(),
      攻城: () => 攻城页(s, 可编辑), 库存: () => esc(物品提示) + 物资转移状态() + 库存页(s, 可编辑), 地图: () => 地图页(s),
    };
    try {
      if (当前页 === '基地' && 建筑面板.活动?.()) { 上次 = 签名; return; }
      更新界面草稿容器(内容区, `<div class="pane on">${页[当前页]()}</div>`);
      显名(内容区, 表);
      上次 = 签名;
      最近渲染错误 = '';
    } catch (error) {
      上次 = '';
      内容区.innerHTML = `<div class="pane on"><div class="empty">${esc(当前页)}页加载失败，正在重新读取状态。</div></div>`;
      const 错误 = 当前页 + String(error);
      if (错误 !== 最近渲染错误) console.warn(`[星陨之后·底栏] ${当前页}页渲染失败`, error);
      最近渲染错误 = 错误;
    }
  };
  const 读取错误 = 选('#read-error');
  const 刷新调度 = 创建界面刷新调度(() => {
    try {
      执行渲染();
      读取错误.hidden = true;
      选('#panes').inert = 选('#loot').inert = 选('#survival').inert = false;
    } catch (错误) {
      if (读取错误.hidden) console.warn('[星陨之后·底栏] 状态读取失败', 错误);
      读取错误.hidden = false;
      选('#panes').inert = 选('#loot').inert = 选('#survival').inert = true;
      上次 = '';
    }
  });
  const 渲染 = 刷新调度.立即;
  读取错误.addEventListener('click', e => { if (e.target.matches('button')) 渲染(); });
  页签栏.addEventListener('click', e => {
    const t = e.target.closest('.tab'); if (!t) return;
    当前页 = t.dataset.k;
    try { localStorage.setItem(存键, 当前页); } catch (err) { /* 忽略 */ }
    渲染();
  });

  const 建筑面板 = 创建建筑界面(选('#panes'), () => { 上次 = ''; 渲染(); }, 连接.等待);
  const 底栏 = 选('#bar');
  const 是最新 = () => 本楼() < 0 || 本楼() >= 末楼();
  if (!是最新()) 底栏.classList.add('history');
  const 停止衣着编辑 = 挂衣着编辑(选('#panes'), 底栏, 读编辑楼层, 渲染);
  const 停止数值编辑 = 挂数值编辑(底栏, 底栏, () => 读编辑楼层()?.选项.message_id, 渲染, 连接.等待);
  挂战斗页(渲染, 刷新调度.请求, 连接.等待);
  挂修炼页(渲染, 刷新调度.请求, 连接.等待);
  挂装备区(渲染, 刷新调度.请求, 连接.等待);
  挂物资登记表单();
  挂背包食水(渲染, 刷新调度.请求, 连接.等待);
  挂搜刮面板(渲染, 刷新调度.请求, 连接.等待);
  挂背包交易(渲染, 刷新调度.请求, 连接.等待);
  挂物品操作(渲染, 刷新调度.请求, 连接.等待);
  挂物资转移(渲染, 刷新调度.请求, 连接.等待);
  挂攻城决定(渲染, 刷新调度.请求, 连接.等待);
  渲染();
  const 本地刷新 = typeof eventOn === 'function' ? eventOn(数值编辑事件, 楼层 => {
    if (楼层 === 本楼() && 是最新()) 渲染();
  }) : undefined;
  const 刷新当前界面 = () => { if (是最新() || 上次可编辑 || 当前搜刮?.票据) 刷新调度.请求(); };
  const 楼层刷新 = typeof eventOn === 'function' && typeof tavern_events !== 'undefined' ?
    [tavern_events.MESSAGE_SENT, tavern_events.MESSAGE_UPDATED, tavern_events.MESSAGE_SWIPED, tavern_events.GENERATION_STARTED,
      tavern_events.GENERATION_ENDED, tavern_events.GENERATION_STOPPED].filter(Boolean).map(事件 => eventOn(事件, 刷新当前界面)) : [];
  const 定时 = setInterval(刷新当前界面, 2000);
  const 变量刷新 = [];
  try { if (typeof eventOn === 'function' && typeof Mvu !== 'undefined') 变量刷新.push(eventOn(Mvu.events.VARIABLE_UPDATE_ENDED, () => { if (是最新()) 刷新调度.延后(50); })); } catch (e) { /* 忽略 */ }
  window.addEventListener('pagehide', () => {
    连接.销毁();
    显示设置.销毁();
    刷新调度.销毁();
    本地刷新?.stop();
    楼层刷新.forEach(监听 => 监听.stop());
    变量刷新.forEach(监听 => 监听.stop());
    clearInterval(定时);
    建筑面板.销毁();
    停止衣着编辑();
    停止数值编辑();
  });
});
