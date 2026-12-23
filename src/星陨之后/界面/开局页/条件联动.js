  // ---------------- 联动 ----------------
  // 不要在每次表单 change 时销毁原生选择器正在使用的 option。
  const 已载选项 = new WeakMap();
  function 更新选项(控件, 内容) {
    if (已载选项.get(控件) === 内容) return;
    const 原值 = 控件.value;
    控件.innerHTML = 内容;
    if ([...控件.options].some(项 => 项.value === 原值)) 控件.value = 原值;
    已载选项.set(控件, 内容);
  }
  function 刷新阶位(范围 = document) {
    const t = 时();
    const 阶选项 = t.灾前 ? opt(['0'], '未觉醒（0）') : opt(Array.from({ length: t.最高阶 + 1 }, (_, i) => String(i)), '由 AI 定');
    范围.querySelectorAll('.阶位选').forEach(s => 更新选项(s, 阶选项));
  }
  // ---------------- 主角改名 ----------------
  const 改名值 = id => { const el = document.getElementById(id); return el ? String(el.value ?? '').trim() : ''; };
  const 读改名 = () => ({ 陆知行: { 姓: 改名值('改名-陆-姓'), 名: 改名值('改名-陆-名') }, 季伯常: { 姓: 改名值('改名-季-姓'), 名: 改名值('改名-季-名') } });
  const 全名 = (o, 姓0, 名0) => (o.姓 || o.名 ? (o.姓 || 姓0) + (o.名 || 名0) : 姓0 + 名0);
  const 显示姓名 = 名 => {
    const 改 = 读改名();
    return 名 === '陆知行' ? 全名(改.陆知行, '陆', '知行') : 名 === '季伯常' ? 全名(改.季伯常, '季', '伯常') : 名;
  };
  const 刷新名字 = () => {
    const 陆 = 显示姓名('陆知行'), 季 = 显示姓名('季伯常');
    选('.tab[data-tab="wang"]').textContent = `${陆}档案`;
    选('.tab[data-tab="ono"]').textContent = `${季}档案`;
    选('#开局-王').textContent = `以 ${陆} 开局`;
    // 只改文字节点，保留契约的图案、条款与印章。
    选('#开局-季伯 .t2').textContent = `以 ${季} 开局`;
    选('#开局-季伯 .sign .line').textContent = 季;
    ['陆知行', '季伯常'].forEach(名 => { 选(`#card-${名} .who`).textContent = 显示姓名(名); });
  };
  const 刷新路线预览 = () => {
    const t = 时(), 规模 = 选('#聚落规模').value, 地点 = 选('#开局地点').value.trim();
    选('#开局摘要').textContent = `时间点：${t.名}（第 ${t.天} 天）｜开局地点：${地点 || '由 AI 决定'}｜聚落：${规模}`
      + (t.键 === '陨石当天' ? '\n没勾同行的人此刻也在婚礼上，灵气冲击降临时才和主角分开。' : '');
    for (const [路线, 键] of [['陆知行', '王'], ['季伯常', '季伯']]) {
      const 同行 = 读路线同行(路线).map(显示姓名);
      选(`#开局预览-${键}`).textContent = `以${显示姓名(路线)}开局 · 同行：${同行.join('、') || '无人'}`;
    }
  };
  const 改名冲突 = () => {
    const 改 = 读改名(), 陆 = 全名(改.陆知行, '陆', '知行'), 季 = 全名(改.季伯常, '季', '伯常');
    const 冲突 = (消息, 谁) => ({ 消息, 控件: 选('#改名-' + 谁 + '-' + (改[谁 === '陆' ? '陆知行' : '季伯常'].名 ? '名' : '姓')) });
    if (陆 === 季) return 冲突('两位主角不能同名。', 季 === '季伯常' ? '陆' : '季');
    const 他人 = [...人物表.map(p => p.名).filter(n => n !== '陆知行' && n !== '季伯常'), ...读同行者().map(a => a.姓名).filter(Boolean)];
    for (const n of [陆, 季]) if (他人.includes(n)) return 冲突(`主角名字“${n}”与已有角色重名，请换一个。`, n === 陆 ? "陆" : "季");
    if (陆 !== '陆知行' && 陆 === '季伯常') return 冲突('陆知行不能改成“季伯常”。', '陆');
    if (季 !== '季伯常' && 季 === '陆知行') return 冲突('季伯常不能改成“陆知行”。', '季');
    return '';
  };
  ['改名-陆-姓', '改名-陆-名', '改名-季-姓', '改名-季-名'].forEach(id => document.getElementById(id)?.addEventListener('input', () => { 刷新(); try { 存草稿(); } catch (e) { /* 忽略 */ } }));

  const 刷新 = () => {
    刷新名字();
    const t = 时();
    选全('.time').forEach(el => el.classList.toggle('on', el.dataset.k === 当前时间));
    刷新阶位();
    更新选项(选('#季伯-阶位'), opt(Array.from({ length: Math.max(1, t.最高阶) + 1 }, (_, i) => String(i)), '由 AI 定'));
    const 季有欲系 = ['季伯常', '两人'].includes(选('#欲系-觉醒者').value);
    ['#季伯-系别ID', '#季伯-品级'].forEach(s => { 选(s).disabled = 已开局 || 季有欲系; });
    选('#季伯-异能说明').textContent = 季有欲系 ? '季伯常在欲系名单内：灾后真实主异能固定为欲系、神阶；公开宣称只作叙事伪装。灾前仍未觉醒。'
      : '请从标准目录选择他的真实主异能与品级；公开宣称不会授予能力。灾前的选择只作计划，不提前觉醒。';
    // 聚落
    const 规 = 选('#聚落规模');
    更新选项(规, opt(t.规模));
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
      card.classList.toggle('is-with', 同 || p.名 === '陆知行' && t.灾前);
      if (p.名 === '陆知行') {
        tag.className = 'tag lead';
        tag.textContent = `${显示姓名(p.名)}路线：主角` + (t.灾前 ? '' : ` / ${显示姓名('季伯常')}路线：${同 ? '同行' : '不在身边'}`);
        return;
      }
      if (p.名 === '季伯常') { tag.className = 'tag ' + (同 ? 'with' : 'none'); tag.textContent = t.灾前 ? `${显示姓名(p.名)}：还没到魔都` : `${显示姓名(p.名)}路线：主角 / ${显示姓名('陆知行')}路线：${同 ? '同行' : '按档案'}`; return; }
      tag.className = 'tag ' + (同 ? 'with' : 'lost');
      tag.textContent = 同 ? '同行' : t.键 === '陨石当天' ? '在婚礼上，冲击后分开' : (选(`#${p.名}-下落`).value || '失散');
    });
    // 知情者（含自定义同行者）
    const 知 = 选('#知情者'), 已勾 = new Set(选全('#知情者 input:checked').map(x => x.value));
    const 名单 = [...人物表.filter(p => p.名 !== '季伯常').map(p => p.名), ...读同行者().map(a => a.姓名).filter(Boolean)];
    知.innerHTML = 名单.map(n => `<label><input type="checkbox" value="${esc(n)}"${已勾.has(n) ? ' checked' : ''}> ${esc(n)}</label>`).join('');
    // 契约对象
    const 女 = 女性名单();
    选全('.c-对象').forEach(s => 更新选项(s, opt(女)));
    刷新开局按钮();
    刷新路线预览();
  };
