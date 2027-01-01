  // ---------------- 渲染：时间点与卡片 ----------------
  选('#times').innerHTML = 时间点表.map(t => `<button type="button" class="time" data-k="${t.键}"><b>${t.名}</b><span>第 ${t.天} 天｜${t.述}</span></button>`).join('');
  const 异能选项 = () => '<option value="">待补（请选择标准系别）</option>' + 读取异能目录().filter(项 => 项.系别ID !== 'desire')
    .map(项 => `<option value="${项.系别ID}">${esc(项.名称)} · ${esc(项.系别)}${项.小系 ? ' · ' + esc(项.小系) : ''}</option>`).join('');
  选('#季伯-系别ID').innerHTML = 异能选项();
  选('#季伯-品级').innerHTML = opt(品级, '由 AI 定');

  const 伴侣栏 = (名, 列 = [], 可多人 = true) => `<div class="f wide"><span style="display:block;margin-bottom:2px;font-family:var(--f-mono)">名分伴侣（${可多人 ? '公开的妻子或恋人，可填多人' : '公开的丈夫或恋人，最多一人'}，没有可留空）</span>
        <div class="partners" data-owner="${esc(名)}">${(列.length ? 列 : ['']).map(v => `<input type="text" class="partner" value="${esc(v)}" placeholder="姓名">`).join('')}</div>
        ${可多人 ? `<button type="button" class="btn small add-partner" data-owner="${esc(名)}">＋ 添加名分伴侣</button>` : ''}</div>`;
  const 读伴侣 = 名 => [...new Set(选全(`.partners[data-owner="${名}"] .partner`).map(x => x.value.trim()).filter(x => x && x !== '无'))];
  const 身体栏 = id => `<div class="sub-h">身体累计（开局前的经历，空着由 AI 按经历补）</div>
      <div class="grid">${['口腔', '阴道', '肛门', '无保护内射'].map(k => `<label class="f"><span>${k}（次）</span><input type="number" min="0" id="${id(k)}" placeholder="由 AI 定"></label>`).join('')}</div>`;
  const 感情栏 = (id, 预 = {}, 名 = '') => `<div class="sub-h">感情</div>
      <div class="grid">
        <label class="f"><span>对陆知行的爱意（0–100）</span><input type="number" min="0" max="100" id="${id('爱意')}" placeholder="由 AI 定"></label>
        <label class="f"><span>堕落（0–100）</span><input type="number" min="0" max="100" id="${id('堕落')}" placeholder="由 AI 定"></label>
        <label class="f"><span>与陆知行的关系</span><select id="${id('与陆知行关系')}">${opt(关系, 预.关系提示 || '由 AI 定')}</select></label>
        <label class="f"><span>心爱之人</span><input type="text" id="${id('心爱之人')}" placeholder="由 AI 定"></label>
        <label class="f wide"><span>心上人（每行一人：姓名 爱意 关系，可加「公开」或「未公开」）</span><textarea id="${id('心上人')}" placeholder="例：甲 35 暧昧&#10;乙 60 恋人 未公开">${esc(预.心上人 || '')}</textarea></label>
        ${伴侣栏(名, 预.伴侣 || [], false)}
      </div>` + 身体栏(id);
  const 忠诚栏 = (id, 说明) => `<div class="sub-h">忠诚</div>
      <div class="grid">
        <label class="f"><span>${说明}</span><input type="number" min="0" max="100" id="${id('忠心')}" placeholder="由 AI 定"></label>
      </div>`;

  const 人设年龄 = /* @人设年龄 */ {};
  const 卡片 = p => {
    const id = k => `${p.名}-${k}`;
    const 是王 = p.名 === '陆知行', 是季伯 = p.名 === '季伯常';
    let h = `<details class="card" data-name="${p.名}" id="card-${p.名}">
      <summary>
        <span class="who">${p.名}</span><span class="rel">${p.亲}</span>
        <span class="tag" id="${id('tag')}"></span>
        <label class="toggle" onclick="event.stopPropagation()"><input type="checkbox" id="${id('同行')}"> 同行</label>
      </summary>
      <div class="body">
        <div class="grid">
          <label class="f"><span>年龄（岁）</span><input type="number" class="age-entry" min="1" step="1" id="${id('年龄')}" value="${人设年龄[p.名] ?? ''}" placeholder="开局后锁定"></label>
        </div>`;
    if (是王) h += `<div class="note">陆知行开局时他就是主角；季伯常开局时，勾选“同行”他才在身边，否则他是失散的人。</div>`;
    if (是季伯) h += `<div class="note">他的能力、开局状态、相识、契约与忠心都在“季伯常档案”里填写。灾变前一天与陨石当天，他还没流落到魔都，不能同行。</div>`;
    if (!是季伯) h += `<div class="sub-h only-lost">不在身边${是王 ? '（仅季伯常路线使用；陆知行路线忽略以下两项）' : ''}</div>
      <div class="grid only-lost">
        <label class="f"><span>下落</span><select id="${id('下落')}">${opt(['失散', '失踪', '被俘', '阵亡'], '由 AI 定（默认失散）')}</select></label>
        <label class="f wide"><span>失散原因 / 现在在哪</span><textarea id="${id('失散原因')}" placeholder="例：灾变那天在杭州学校里，被新长出来的山脉隔开；现在在铁港基地……空着由 AI 编"></textarea></label>
      </div>
      <div class="sub-h">开局状态</div>
      <div class="grid">
        <label class="f wide"><span>此刻的处境、身体、心事、秘密</span><textarea id="${id('开局状态')}" placeholder="主角的心事由你填写，NPC 可留空"></textarea></label>
      </div>
      <div class="sub-h">实力</div>
      <div class="grid">
        <label class="f"><span>阶位</span><select id="${id('阶位')}" class="阶位选"></select></label>
        <label class="f"><span>主异能品级（${p.能.名称}）</span><select id="${id('品级')}">${opt(品级, `默认 ${p.能.品级}`)}</select></label>
        <label class="f wide"><span>伤势 / 异常</span><input type="text" id="${id('伤势')}" placeholder="例：左腿旧伤未愈，走路微跛；轻度感染……"></label>
        ${p.名 === '沈峥' ? `<label class="f"><span>身体</span><select id="${id('身体')}">${opt(['健全', '植物人'], '由 AI 定')}</select></label>` : ''}
      </div>`;
    if (p.性别 === '女') h += 感情栏(id, { ...(p.预 || {}), 关系提示: p.名 === '苏婉' ? '默认：第 0 天恋人，之后夫妻' : '由 AI 定' }, p.名);
    if (p.性别 === '男' && !是季伯) h += 忠诚栏(id, 是王 ? '对季伯常的忠心（仅季伯常开局时）' : '对主角的忠心（0–100）') + `<div class="sub-h">伴侣</div><div class="grid">${伴侣栏(p.名, p.预?.伴侣 || [])}</div>`;
    h += `<div class="sub-h">个人支线</div><div class="grid">` + p.支线.map(n =>
      `<label class="f"><span>${n}·阶段</span><select id="${id('支线-' + n)}">${opt(['0', '1', '2', '3', '4', '5'], '由 AI 定')}</select></label>`).join('') + `</div>`;
    h += `</div></details>`;
    return h;
  };
  选('#cards').innerHTML = 人物表.map(卡片).join('');
  选('#聚落工事').innerHTML = opt(工事, '由 AI 定');

  // ---------------- 自定义同行者 ----------------
  const 加同行者 = (v = {}) => {
    const div = document.createElement('div');
    div.className = 'ally g-' + (v.性别 || '女');
    div.innerHTML = `<div class="grid">
        <label class="f"><span>姓名</span><input type="text" class="a-姓名" placeholder="必填"></label>
        <label class="f"><span>性别</span><select class="a-性别">${opt(['女', '男'])}</select></label>
        <label class="f"><span>年龄（岁）</span><input type="number" class="a-年龄 age-entry" min="1" step="1" placeholder="开局后锁定"${已开局 ? ' disabled' : ''}></label>
        <label class="f"><span>此刻</span><select class="a-状态">${opt(['同行', '在聚落', '失散', '失踪', '被俘', '阵亡'])}</select></label>
        <label class="f wide"><span>身份（与主角、与家人的关系，来历）</span><input type="text" class="a-身份" placeholder="例：苏婉失散那几年里嫁的丈夫，铁港基地的猎人"></label>
        <label class="f"><span>阶位</span><select class="a-阶位 阶位选"></select></label>
        <label class="f"><span>主异能（标准系别）</span><select class="a-异能">${异能选项()}</select></label>
        <label class="f"><span>品级</span><select class="a-品级">${opt(品级, '由 AI 定')}</select></label>
        <label class="f wide"><span>开局状态</span><textarea class="a-开局状态" placeholder="外貌、性格、处境、和谁亲近……空着由 AI 补全"></textarea></label>
        <label class="f wide"><span>名分伴侣（女性最多一人，男性可用“、”分隔多人）</span><input type="text" class="a-名分伴侣" placeholder="姓名，没有可留空"></label>
      </div>
      <div class="only-female">
        <div class="grid" style="margin-top:8px">
          <label class="f"><span>心爱之人</span><input type="text" class="a-心爱之人" placeholder="没有请留空"></label>
          <label class="f"><span>对心爱之人的爱意（0–100）</span><input type="number" min="0" max="100" class="a-心爱之人爱意" placeholder="有姓名时可由 AI 补分"></label>
          <label class="f"><span>堕落</span><input type="number" min="0" max="100" class="a-堕落" placeholder="由 AI 定"></label>
          <label class="f wide"><span>心上人（每行一人：姓名 爱意 关系，可加「公开」或「未公开」）</span><textarea class="a-心上人"></textarea></label>
          ${['口腔', '阴道', '肛门', '无保护内射'].map(k => `<label class="f"><span>${k}（次）</span><input type="number" min="0" class="a-${k}" placeholder="由 AI 定"></label>`).join('')}
        </div>
      </div>
      <div class="only-male">
        <div class="grid" style="margin-top:8px">
          <label class="f"><span>对主角的忠心（0–100）</span><input type="number" min="0" max="100" class="a-忠心" placeholder="由 AI 定"></label>
        </div>
      </div>
      <button class="btn small a-删" type="button">删除此人</button>`;
    选('#同行者列表').appendChild(div);
    刷新阶位(div);
    for (const [k, x] of Object.entries(v)) { const el = div.querySelector('.a-' + k); if (el) el.value = x; }
    div.querySelector('.a-性别').onchange = e => { div.className = 'ally g-' + e.target.value; };
    div.querySelector('.a-删').onclick = () => { div.remove(); 刷新(); 存草稿(); };
  };
  const 读同行者 = () => 选全('#同行者列表 .ally').map(d => {
    const o = {};
    ['姓名', '性别', '年龄', '状态', '身份', '阶位', '异能', '品级', '开局状态', '心爱之人爱意', '堕落', '心爱之人', '名分伴侣', '心上人', '忠心', '口腔', '阴道', '肛门', '无保护内射'].forEach(k => { const el = d.querySelector('.a-' + k); o[k] = el ? String(el.value ?? '').trim() : ''; });
    return o;
  });
  选('#加同行者').onclick = () => { 加同行者(); 刷新(); 存草稿(); };

  // ---------------- 契约 ----------------
  const 女性名单 = () => [...人物表.filter(p => p.性别 === '女').map(p => p.名), ...读同行者().filter(a => a.姓名 && a.性别 === '女').map(a => a.姓名)];
  const 加契约 = (v = {}) => {
    const div = document.createElement('div');
    div.className = 'contract';
    div.innerHTML = `<div class="grid">
      <label class="f"><span>对象</span><select class="c-对象">${opt(女性名单())}</select></label>
      <label class="f"><span>契约名</span><input type="text" class="c-名" placeholder="例：第一份契约"></label>
      <label class="f"><span>状态</span><select class="c-状态">${opt(['进行中', '已完成', '违约'])}</select></label>
      <label class="f wide"><span>内容</span><textarea class="c-内容" placeholder="契约的具体内容"></textarea></label>
    </div><button class="btn small c-删" type="button">撕毁这份契约</button>`;
    选('#契约列表').appendChild(div);
    for (const k of ['对象', '名', '状态', '内容']) if (v[k]) div.querySelector('.c-' + k).value = v[k];
    div.querySelector('.c-删').onclick = () => { div.remove(); 存草稿(); };
  };
  选('#加契约').onclick = () => { 加契约(); 存草稿(); };
