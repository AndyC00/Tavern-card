import { 创建服务恢复 } from '../../共用/服务恢复.ts'; // @inline
import { 挂显示偏好 } from '../../共用/显示偏好.ts'; // @inline
import { 创建建筑界面 } from '../../共用/建筑界面.ts'; // @inline
import { 创建人物图片资源 } from './GitHub人物图片.ts'; // @inline
import { NPC删除阻塞, 清理NPC变量, 登记NPC删除, NPC身份版本, NPC图片存储键 } from '../../共用/NPC清理.ts'; // @inline
import { 查NPC数据库行, 删除NPC数据库行 } from '../../共用/NPC数据库.ts'; // @inline

// ===================== 《星陨之后》状态栏脚本 v1 =====================
// 放在「星陨之后·结算」之后。两件事：
//   1. 给每条新的 AI 回复末尾补上 <StatusPlaceHolderImpl/>，由正则渲染成底部状态栏；
//   2. 在酒馆页面上挂一个可拖动的悬浮球，点开是一部“手机”：女性角色的感情与身体、男性的忠心、基地。

(() => {
  const 宿窗 = (() => { try { return window.parent && window.parent.document ? window.parent : window; } catch (e) { return window; } })();
  const 宿 = 宿窗.document;
  try { 宿窗.__星陨手机__?.销毁?.(); } catch (e) { /* 旧实例已失效 */ }

  const 固定女 = ['沈曼青', '苏婉', '沈清禾', '沈清溪', '沈曼丽', '叶甜'];
  const 固定男 = ['赵德华', '沈峥', '陆知行', '季伯常'];
  const 占位 = '<StatusPlaceHolderImpl/>';
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
  const 存 = { 取: k => { try { return 宿窗.localStorage.getItem(k); } catch (e) { return null; } }, 放: (k, v) => { try { 宿窗.localStorage.setItem(k, v); } catch (e) { /* 忽略 */ } } };


// @include ../../共用/年龄.js
// @include 角色数据.js
// @include 手机外壳.js
  const 人物图片 = 创建人物图片资源(宿窗);
// @include 相册与存储.js
// @include 手机组件.js
// @include 固有外貌.ts
// @include 聚落条目卡.js
// @include 人物与基地页.js
// @include 渲染.js
// @include NPC删除.ts
// @include 手机交互.js
// @include 悬浮球.js
// @include 消息占位.js
// @include 历史消息折叠.ts
  const 连接 = 创建服务恢复(选('#service-status'));
  const 显示设置 = 挂显示偏好(选('#display-settings'), () => 渲染(true));
  const 建筑面板 = 创建建筑界面(选('#body'), () => 渲染(true), 连接.等待);
  const 停止衣着编辑 = 挂衣着编辑(选('#body'), 选('.screen'), 读状态楼层, () => 渲染(true));
  const 停止数值编辑 = 挂数值编辑(选('#body'), 选('.screen'), () => 读状态楼层()?.选项.message_id, () => 渲染(true), 连接.等待);
  // ---------- 事件 ----------
  const 解绑 = [];
  let 刷新定时, 自动刷新定时;
  const 设置自动刷新 = 开 => {
    clearTimeout(刷新定时);
    clearInterval(自动刷新定时);
    if (开) 自动刷新定时 = setInterval(() => 渲染(), 2000);
  };
  const 排队刷新 = () => {
    if (!机.classList.contains('on')) { 球.classList.add('new'); return; }
    clearTimeout(刷新定时);
    刷新定时 = setTimeout(() => 渲染(), 60);
  };
  const 监听 = (事件, 函数) => { try { const r = eventOn(事件, 函数); 解绑.push(() => { try { r?.stop?.(); } catch (e) { /* 忽略 */ } }); } catch (e) { /* 环境不支持 */ } };
  if (typeof eventOn === 'function') {
    监听('xingyun_stat_edited', 排队刷新);
    if (typeof tavern_events !== 'undefined') {
      监听(tavern_events.MESSAGE_RECEIVED, id => { setTimeout(() => 补占位(id), 600); 排队刷新(); });
      for (const e of ['CHAT_CHANGED', 'MESSAGE_SENT', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'CHARACTER_MESSAGE_RENDERED', 'GENERATION_ENDED', 'GENERATION_STOPPED']) {
        if (tavern_events[e]) 监听(tavern_events[e], 排队刷新);
      }
      for (const e of ['MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_UPDATED', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED']) {
        if (tavern_events[e]) 监听(tavern_events[e], 更新历史折叠);
      }
      监听(tavern_events.CHAT_CHANGED, () => {
        手机交互状态.清空();
        上次 = '';
        展开的历史楼.clear(); 更新历史折叠();
      });
    }
    (async () => {
      try { if (typeof waitGlobalInitialized === 'function') await waitGlobalInitialized('Mvu'); if (typeof Mvu !== 'undefined') 监听(Mvu.events.VARIABLE_UPDATE_ENDED, 排队刷新); } catch (e) { /* 忽略 */ }
    })();
  }

  更新历史折叠();
  const 手机 = {
    销毁: () => {
      设置自动刷新(false);
      手机交互状态.销毁();
      解绑.forEach(f => f());
      宿窗.removeEventListener('resize', 改尺寸);
      连接.销毁();
      显示设置.销毁();
      建筑面板.销毁();
      停止衣着编辑();
      停止数值编辑();
      清理历史折叠();
      关闭原图();
      宿主.remove();
      关闭图片库();
      if (宿窗.__星陨手机__ === 手机) delete 宿窗.__星陨手机__;
    },
    打开: () => 开关(true), 渲染: () => 渲染(true),
  };
  宿窗.__星陨手机__ = 手机;
  window.addEventListener('pagehide', 手机.销毁);
})();
