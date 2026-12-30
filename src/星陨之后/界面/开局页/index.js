import { 开局补全明细, 保存开局缺项 } from '../../共用/开局补全.ts'; // @inline
import { 基地开局生成提示 } from '../../共用/AI基地提示.ts'; // @inline
import { 校验女性名分伴侣 } from '../../共用/名分伴侣.ts'; // @inline
import { 读取异能目录, 规范异能 } from '../../共用/异能目录.ts'; // @inline
(() => {
// @include ../../共用/年龄.js
// @include 时间地点与人物.js
// @include 开局表单.js
// @include 路线预览.js
// @include 条件联动.js
// @include 草稿.js
// @include 存档.js
// @include 生成开局状态.js
// @include 写入开局.js
// @include 邪眼动画.js
  // ---------------- 事件 ----------------
  const 头 = {
    wang: ['幸存者登记处 · 第 0001 号档案', '请在灯熄灭之前填好这张表。空着的地方，命运会替你填。', '绝密 · 开局'],
    ono: ['欲 系 · 第 0000 号契约', '他在看着你。你也可以选择成为他。', '禁 · 契约'],
  };
  选全('.tab').forEach(tab => tab.onclick = () => {
    const k = tab.dataset.tab;
    选全('.tab').forEach(x => x.classList.toggle('on', x === tab));
    选全('.page').forEach(p => p.classList.toggle('on', p.id === 'page-' + k));
    选('#root').classList.toggle('mode-ono', k === 'ono');
    [选('#头-机构').textContent, 选('#头-副').textContent, 选('#头-章').textContent] = 头[k];
  });
  选('#root').addEventListener('click', e => {
    const b = e.target.closest('.add-partner'); if (!b) return;
    const d = document.querySelector(`.partners[data-owner="${b.dataset.owner}"]`);
    d.insertAdjacentHTML('beforeend', '<input type="text" class="partner" placeholder="姓名">');
    d.lastElementChild.focus();
  });
  选('#times').onclick = e => { const el = e.target.closest('.time'); if (已开局 || !el) return; 当前时间 = el.dataset.k; 刷新(); 存草稿(); };
  选('#root').addEventListener('change', e => { if (e.target.closest('.saves')) return; 刷新(); 存草稿(); });
  选('#root').addEventListener('input', e => { if (e.target.matches('textarea, input[type=text], input[type=number]')) { 刷新路线预览(); 存草稿(); } });
  const 清除字段提示 = e => {
    const 控件 = e.target;
    if (!控件.matches('[aria-errormessage]')) return;
    document.getElementById(控件.getAttribute('aria-errormessage')).remove();
    控件.removeAttribute('aria-errormessage');
    控件.removeAttribute('aria-invalid');
    提示(选全('.field-error').map(注 => 注.textContent).join('\n'));
  };
  选('#root').addEventListener('input', 清除字段提示);
  选('#root').addEventListener('change', 清除字段提示);
  选('#开局-王').onclick = () => 开局('陆知行');
  选('#开局-季伯').onclick = () => 开局('季伯常');
  选('#重试第一幕').onclick = 重试第一幕;

  刷新();
  初始表单 = 收集表单();
  读草稿();
  刷新();
  刷新存档();
  同步本地存档();
  选('#表单加载提示').hidden = true;
  void 初始化开局进度();
  window.__星陨开局__ = { 生成, 设时间: k => { 当前时间 = k; 刷新(); } };
})();
