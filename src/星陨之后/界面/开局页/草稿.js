  // ---------------- 草稿 ----------------
  const 草稿键 = '星陨之后·开局草稿·结构2';
  const 收集表单 = () => {
    const o = { 时间点: 当前时间, 字段: {}, 勾选: {}, 知情: [], 契约: [], 同行者: 读同行者(), 支持年龄预填: true };
    选全('#root input[id], #root select[id], #root textarea[id]').forEach(el => {
      if (el.closest('.saves') || el.type === 'file') return;
      if (el.type === 'checkbox') o.勾选[el.id] = el.checked; else o.字段[el.id] = el.value;
    });
    o.知情 = 选全('#知情者 input:checked').map(x => x.value);
    o.伴侣 = Object.fromEntries(选全('.partners').map(d => [d.dataset.owner, 选全(`.partners[data-owner="${d.dataset.owner}"] .partner`).map(x => x.value)]));
    o.契约 = 选全('#契约列表 .contract').map(d => ({ 对象: d.querySelector('.c-对象').value, 名: d.querySelector('.c-名').value.trim(), 状态: d.querySelector('.c-状态').value, 内容: d.querySelector('.c-内容').value.trim() }));
    return o;
  };
  const 存草稿 = () => { try { localStorage.setItem(草稿键, JSON.stringify(收集表单())); } catch (e) { /* 存储不可用时忽略 */ } };
  let 初始表单 = null;
  const 应用表单 = (o, 先清空 = false) => {
    if (!o) return;
    if (先清空) {
      选全('#同行者列表 .ally, .ally').forEach(d => d.remove());
      选全('#契约列表 .contract').forEach(d => d.remove());
      if (初始表单 && o !== 初始表单) 应用表单(初始表单);
    }
    if (时间点表.some(t => t.键 === o.时间点)) 当前时间 = o.时间点;
    (o.同行者 || []).forEach(a => 加同行者(a));
    刷新();
    for (const [k, v] of Object.entries(o.勾选 || {})) { const el = document.getElementById(k); if (el) el.checked = !!v; }
    刷新();
    for (const [k, v] of Object.entries(o.字段 || {})) {
      const el = document.getElementById(k);
      if (!el) continue;
      // 旧草稿会保存未填写的年龄，新草稿里的空值表示玩家主动清空。
      if (!o.支持年龄预填 && v === '' && el.classList.contains('age-entry') && el.defaultValue) continue;
      el.value = v;
    }
    (o.契约 || []).forEach(加契约);
    for (const [名, 列] of Object.entries(o.伴侣 || {})) { const d = document.querySelector(`.partners[data-owner="${名}"]`); if (d) d.innerHTML = (列.length ? 列 : ['']).map(v => `<input type="text" class="partner" value="${esc(v)}" placeholder="姓名">`).join(''); }
    刷新();
    选全('#知情者 input').forEach(x => { x.checked = (o.知情 || []).includes(x.value); });
  };
  const 读草稿 = () => {
    let o = null;
    try { o = JSON.parse(localStorage.getItem(草稿键) || 'null'); } catch (e) { o = null; }
    应用表单(o);
  };
