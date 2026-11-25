  // ---------------- 联动 ----------------
  function 刷新阶位(范围 = document) {
    const t = 时();
    const 阶选项 = t.灾前 ? opt(['0'], '未觉醒（0）') : opt(Array.from({ length: t.最高阶 + 1 }, (_, i) => String(i)), '由 AI 定');
    范围.querySelectorAll('.阶位选').forEach(s => { const v = s.value; s.innerHTML = 阶选项; if ([...s.options].some(o => o.value === v)) s.value = v; });
  }
  // ---------------- 主角改名 ----------------
  const 改名值 = id => { const el = document.getElementById(id); return el ? String(el.value ?? '').trim() : ''; };
  const 读改名 = () => ({ 陆知行: { 姓: 改名值('改名-陆-姓'), 名: 改名值('改名-陆-名') }, 季伯常: { 姓: 改名值('改名-季-姓'), 名: 改名值('改名-季-名') } });
  const 全名 = (o, 姓0, 名0) => (o.姓 || o.名 ? (o.姓 || 姓0) + (o.名 || 名0) : 姓0 + 名0);
  const 刷新名字 = () => {
    const 改 = 读改名(), 陆 = 全名(改.陆知行, '陆', '知行'), 季 = 全名(改.季伯常, '季', '伯常');
    const 签 = document.querySelector('.tab[data-tab="wang"]'), 签2 = document.querySelector('.tab[data-tab="ono"]'), 钮 = document.getElementById('开局-王');
    if (签) 签.textContent = `${陆}档案`; if (签2) 签2.textContent = `${季}档案`; if (钮) 钮.textContent = `以 ${陆} 开局`;
  };
  const 改名冲突 = () => {
    const 改 = 读改名(), 陆 = 全名(改.陆知行, '陆', '知行'), 季 = 全名(改.季伯常, '季', '伯常');
    if (陆 === 季) return '两位主角不能同名。';
    const 他人 = [...人物表.map(p => p.名).filter(n => n !== '陆知行' && n !== '季伯常'), ...读同行者().map(a => a.姓名).filter(Boolean)];
    for (const n of [陆, 季]) if (他人.includes(n)) return `主角名字“${n}”与已有角色重名，请换一个。`;
    if (陆 !== '陆知行' && 陆 === '季伯常') return '陆知行不能改成“季伯常”。';
    if (季 !== '季伯常' && 季 === '陆知行') return '季伯常不能改成“陆知行”。';
    return '';
  };
  ['改名-陆-姓', '改名-陆-名', '改名-季-姓', '改名-季-名'].forEach(id => document.getElementById(id)?.addEventListener('input', () => { 刷新名字(); try { 存草稿(); } catch (e) { /* 忽略 */ } }));

  const 刷新 = () => {
    刷新名字();
    const t = 时();
    选全('.time').forEach(el => el.classList.toggle('on', el.dataset.k === 当前时间));
    刷新阶位();
    const 小 = 选('#季伯-阶位'), 小v = 小.value;
    小.innerHTML = opt(Array.from({ length: Math.max(1, t.最高阶) + 1 }, (_, i) => String(i)), '由 AI 定');
    if ([...小.options].some(o => o.value === 小v)) 小.value = 小v;
    // 聚落
    const 规 = 选('#聚落规模'), 规v = 规.value;
    规.innerHTML = opt(t.规模);
    规.value = t.规模.includes(规v) ? 规v : t.规模[0];
    const 无聚落 = 规.value === '无';
    ['#聚落名称', '#聚落控制者', '#聚落人口', '#聚落觉醒者', '#聚落工事', '#聚落建筑', '#聚落物资'].forEach(s => { 选(s).disabled = 无聚落; });
    选('#聚落说明').textContent = t.灾前 ? `${t.名}没有聚落：只有主角和同行的人。`
      : 无聚落 ? '没有聚落：主角一行是流浪的小队，或者暂时寄居在别人的地盘上。'
      : '庇护所 <500 人｜基地 500–2000 人，需木质围栏｜城镇 2000–5 万人，需城墙｜城市 ≥5 万人。默认建在浦江城。';
    const 小同 = 选('#季伯常-同行');
    小同.disabled = !!t.灾前;
    if (t.灾前) 小同.checked = false;
    人物表.forEach(p => {
      const card = 选(`#card-${p.名}`), 同 = 选(`#${p.名}-同行`).checked, tag = 选(`#${p.名}-tag`);
      card.classList.toggle('is-with', 同 || p.名 === '陆知行');
      if (p.名 === '陆知行') { tag.className = 'tag lead'; tag.textContent = 同 ? '主角 / 同行' : '陆知行开局的主角'; return; }
      if (p.名 === '季伯常') { tag.className = 'tag ' + (同 ? 'with' : 'none'); tag.textContent = t.灾前 ? '还没到魔都' : 同 ? '同行' : '按季伯常档案'; return; }
      tag.className = 'tag ' + (同 ? 'with' : 'lost');
      tag.textContent = 同 ? '同行' : t.键 === '陨石当天' ? '在婚礼上，冲击后分开' : (选(`#${p.名}-下落`).value || '失散');
    });
    // 知情者（含自定义同行者）
    const 知 = 选('#知情者'), 已勾 = new Set(选全('#知情者 input:checked').map(x => x.value));
    const 名单 = [...人物表.filter(p => p.名 !== '季伯常').map(p => p.名), ...读同行者().map(a => a.姓名).filter(Boolean)];
    知.innerHTML = 名单.map(n => `<label><input type="checkbox" value="${esc(n)}"${已勾.has(n) ? ' checked' : ''}> ${esc(n)}</label>`).join('');
    // 契约对象
    const 女 = 女性名单();
    选全('.c-对象').forEach(s => { const v = s.value; s.innerHTML = opt(女); if (女.includes(v)) s.value = v; });
    刷新开局按钮();
    const 同行名 = [...人物表.filter(p => p.名 !== '陆知行' && 选(`#${p.名}-同行`).checked).map(p => p.名), ...读同行者().filter(a => a.姓名 && a.状态 === '同行').map(a => a.姓名)];
    选('#开局摘要').innerHTML = `时间点：<b>${t.名}</b>（第 ${t.天} 天）<br>同行：${同行名.length ? esc(同行名.join('、')) : '无人'}<br>聚落：${规.value}`
      + (t.灾前 ? `<br>${t.名}只能以陆知行开局。` : '')
      + (t.键 === '陨石当天' ? '<br>没勾同行的人此刻也在婚礼上，灵气冲击降临时才和主角分开。' : '');
  };

