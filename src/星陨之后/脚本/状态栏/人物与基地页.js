import { 挂衣着编辑, 衣着显示 } from '../../共用/衣着编辑.ts'; // @inline
import { 读取聚落人口 } from '../../共用/聚落人数.ts'; // @inline
import { 读取设施派工, 设施人手比例 } from '../../共用/设施派工.ts'; // @inline
import { 聚落库存, 汇总库存, 计算背包负重, 更新离队超重警告 } from '../../共用/库存.ts'; // @inline
import { 挂数值编辑, 数值编辑属性, 数值编辑显示 } from '../../共用/数值编辑界面.ts'; // @inline
import { 物资所在场景, 同场同行队友 } from '../../共用/地点地图.ts'; // @inline

  // ---------- 契约：读取既有变量，仅在人物详情末尾显示 ----------
  const 契约卡 = (人物名, 人, 可编辑) => {
    const 原 = 人.情感?.契约;
    const 列 = 原 && typeof 原 === 'object' && !Array.isArray(原)
      ? Object.entries(原).filter(([, x]) => x && typeof x === 'object' && !Array.isArray(x)) : [];
    const 文 = (v, 默认) => (typeof v === 'string' || typeof v === 'number') && String(v).trim() ? esc(v) : esc(默认);
    return `<div class="card contracts"><div class="h-title">契约${列.length ? ' · ' + 列.length : ''}</div>${列.length ? 列.map(([名, x]) => `
      <div class="contract"${数值编辑属性(可编辑, '契约', 人物名, 名)}>
        <div class="lbl"><b>${esc(名)}</b><span class="pill ${x.状态 === '违约' ? 'red' : x.状态 === '已完成' ? 'gray' : ''}">${文(x.状态, '进行中')}</span></div>
        <div class="t-soft">立约者：${文(x.立约者, '未填写')}<br>订立：第 ${Math.max(0, Math.trunc(num(x.订立天数)))} 天</div>
        <div class="t-sm contract-content">内容：${文(x.内容, '未填写')}</div>
        <div class="t-soft">特殊晶核：${文(x.特殊晶核, '未产出')}</div>
      </div>`).join('') : '<div class="t-soft">暂无契约</div>'}</div>`;
  };

  // ---------- 页面 ----------
  const 衣着卡 = (名, 人) => {
    const { 行, 旧 } = 衣着显示(人.外在, 名, esc);
    return `<div class="card"><div class="h-title outfit-heading">衣着<small>双击编辑</small></div>
      <dl class="outfit-list">${行}</dl>${旧 ? `<div class="t-soft outfit-note">旧衣着记录：${esc(旧)}</div>` : ''}</div>`;
  };
  const 年龄标签 = (名, 人, 登记表, 可编辑) => {
    const { 岁数, 来自聊天 } = 人物年龄(名, 人, 登记表);
    const 属性 = 数值编辑属性(可编辑, '年龄', 名);
    return 岁数
      ? `<span class="pill gray"${属性}>${岁数} 岁${来自聊天 ? ' · 聊天登记' : ''}</span>`
      : 可编辑 ? `<span class="pill age-prompt"${属性} data-xy-stat-single>填写年龄</span>` : '';
  };
  const 女页 = (s, 名, 人, 登记表, 可编辑) => {
    const 改 = (组, ...键) => 数值编辑属性(可编辑, 组, 名, ...键);
    const 情 = 人.情感 || {}, 记 = 人.身体记录 || {}, 派 = 人.派生 || {}, 孕 = 人.怀孕 || {};
    const 自加 = !固定女.includes(名) && s.开局?.同行?.includes(名);
    const 主名 = 自加 ? (情.心爱之人 === '无' ? '' : 情.心爱之人) : '陆知行';
    const 陆 = { 爱意: 情.爱意, 历史最高: 情.爱意历史最高, 关系: 情.与陆知行关系, 公开: 情.与陆知行关系公开 };
    const 对象编辑 = n => n === '陆知行' ? 改('情感') : 改('心上人', n);
    const 待补 = n => 自加 && s.开局.待补全明细?.some(({ 路径: 路 }) =>
      路[0] === '人物' && 路[1] === 名 && 路[2] === '情感' &&
      (n === '陆知行' ? 路[3] === '爱意' : 路[3] === '心上人' && 路[4] === n && 路[5] === '爱意'));
    const 主 = 主名 === '陆知行' ? 陆 : 主名 && 情.心上人?.[主名];
    const 有分 = 主 && !待补(主名);
    const 爱 = num(主?.爱意), 曾 = num(主?.历史最高);
    const 他 = Object.entries(情.心上人 || {}).filter(([n]) => n !== 主名 && n !== '陆知行');
    if (自加 && 主名 !== '陆知行' && (陆.爱意 || 陆.历史最高 || (陆.关系 && 陆.关系 !== '无'))) 他.push(['陆知行', 陆]);
    const 修为 = Math.max(0, Math.min(100, num(人.实力?.修炼进度)));
    let h = `<div class="card who">${头像(名, true)}<div>
      <h3>${esc(名)}</h3><p data-phone-action="identity">${情.亲属身份 ? 数值编辑显示(可编辑, esc(情.亲属身份), '情感', 名) : 数值编辑显示(可编辑, esc(人.身份 || '身份未记录'), '人物资料', 名)}${人.位置 ? ' · <span data-phone-action="position">' + 数值编辑显示(可编辑, esc(人.位置), '人物资料', 名) + '</span>' : ''}</p>
      <div><span class="pill ${['失散', '失踪', '被俘', '阵亡'].includes(人.状态) ? 'red' : 'gray'}" data-phone-action="status"${改('人物资料')}>${esc(人.状态 || '')}</span>
      ${年龄标签(名, 人, 登记表, 可编辑)}
      ${派.倒地 ? '<span class="pill red">倒地</span>' : ''}
      ${人.实力?.主异能?.名称 && 人.实力.主异能.名称 !== '无' ? `<span class="pill gray"${改('主异能')}>${esc(人.实力.主异能.名称)} ${esc(人.实力.主异能.品级 || '')}</span>` : ''}
      ${派.生理期 && 派.生理期 !== '不适用' ? `<span class="pill ${派.生理期 === '受孕窗' ? 'red' : ''}">${esc(派.生理期)}${num(派.周期日) ? ' · 第' + 派.周期日 + '天' : ''}</span>` : ''}</div></div></div>`;
    h += `<div class="card cultivation-card" data-phone-action="cultivation"${改('实力')}><b class="cultivation-tier">${num(人.实力?.阶位) > 0 ? num(人.实力.阶位) + ' 阶' : '未觉醒'}</b><div class="lbl"><span>${num(人.实力?.阶位) > 0 ? '修炼进度' : '觉醒进度'}</span><em>${esc(修为 > 0 && 修为 < 0.01 ? '不足0.01' : 修为 < 100 && 修为.toFixed(2) === '100.00' ? '99.99' : Number(修为.toFixed(2)))}%</em></div>${进度(修为, 'var(--c-accent)')}</div>`;
    h += `<div class="card"><div class="section-row" data-phone-action="affection"${有分 ? 对象编辑(主名) : ''}>
      <div class="lbl"><b>${主名 ? '对' + esc(主名) + '的爱意' : '对心爱之人的爱意'}</b>${有分 ? `<span><em style="color:var(--c-love)">${爱}</em>${曾 > 爱 ? `<small>曾到 ${曾}</small>` : ''}</span>` : ''}</div>
      ${有分 ? 心条(爱, 'var(--c-love)') : ''}
      ${主?.关系 && 主.关系 !== '无' ? `<span class="pill">${esc(主.关系)}${主.公开 === false ? ' · 未公开' : 主.公开 === true ? ' · 公开' : ''}</span>` : ''}</div>
      <div style="margin-top:8px"${改('情感')}><span class="pill gray">心爱之人：${esc(情.心爱之人 || '无')}</span><span class="pill gray">名分伴侣：${esc(情.名分伴侣 || '无')}</span></div>`;
    h += `<div class="section-row" data-phone-action="corruption"${改('情感')}><div class="lbl"><b>堕落</b><em style="color:var(--c-fall)">${num(情.堕落)}</em></div>${心条(情.堕落, 'var(--c-fall)')}</div>`;
    h += `<div class="section-row"><div class="h-title">对他人的爱意</div>${他.length ? 他.map(([n, x]) => {
      const 空 = 待补(n);
      return `<div class="other"${空 ? '' : 对象编辑(n)}><div class="lbl"><b>${esc(n)}<small>${esc(x.关系 || '')}${x.公开 === true ? ' · 公开' : x.公开 === false ? ' · 未公开' : ''}</small></b>
        ${空 ? '' : `<span><em style="color:var(--c-love)">${num(x.爱意)}</em>${num(x.历史最高) > num(x.爱意) ? `<small>曾到 ${num(x.历史最高)}</small>` : ''}</span>`}</div>${空 ? '' : 心条(x.爱意, 'var(--c-love)')}</div>`;
    }).join('') : '<div class="t-soft">心里还没有别人。</div>'}</div></div>`;
    h += `<div class="card"><div class="h-title">身体状态 · 累计</div><div class="counts">
      ${[['口腔', 记.口腔], ['阴道', 记.阴道], ['肛门', 记.肛门]].map(([k, v]) => `<div class="cnt" data-phone-action="${k}"${改('身体记录')}><b>${num(v)}</b><span>${k}</span></div>`).join('')}
      <div class="cnt ${num(记.无保护内射) ? 'hot' : ''}" data-phone-action="unprotected"${改('身体记录')}><b>${num(记.无保护内射)}</b><span>无保护内射</span></div>
      <div class="cnt ${num(记.受孕窗风险) ? 'hot' : ''}"><b>${num(记.受孕窗风险)}</b><span>受孕窗风险</span></div>
      <div class="cnt ${孕.状态 && 孕.状态 !== '无' ? 'hot' : ''}"${改('怀孕')}><b>${孕.状态 === '怀孕' ? num(孕.天数) + '天' : 孕.状态 === '分娩后' ? '产后' : '—'}</b><span>${孕.状态 === '怀孕' ? '孕期' + (孕.类型 && 孕.类型 !== '人类' ? '·' + esc(孕.类型) : '') : '怀孕'}</span></div></div>
      <div class="t-soft" style="margin-top:8px;overflow-wrap:anywhere" data-phone-action="recent"${改('身体记录')}><div class="h-title">最近一次</div>${记.最近 ? esc(记.最近).replace(/\n/g, '<br>') : '暂无记录'}</div></div>`;
    h += `<div class="card"${改('内心话')}><div class="h-title">内心想法</div><div class="bubble">${人.内心话 ? esc(人.内心话) : '……'}</div></div>`;
    h += 衣着卡(名, 人);
    if (性别(名, 人) === '女') h += 固有外貌卡(名, 可编辑);
    return h + 相册卡(名);
  };
  const 男页 = (s, 名, 人, 登记表, 可编辑) => {
    const 改 = 组 => 数值编辑属性(可编辑, 组, 名);
    const 忠 = 人.忠诚 || {};
    let h = `<div class="card who">${头像(名, true)}<div>
      <h3>${esc(名)}</h3><p data-phone-action="identity"${改('人物资料')}>${esc(人.身份 || '身份未记录')}${人.位置 ? ' · ' + esc(人.位置) : ''}</p>
      <div><span class="pill ${['失散', '失踪', '被俘', '阵亡'].includes(人.状态) ? 'red' : 'gray'}" data-phone-action="status"${改('人物资料')}>${esc(人.状态 || '')}</span>
      ${年龄标签(名, 人, 登记表, 可编辑)}
      ${人.身体 && 人.身体 !== '健全' ? `<span class="pill red" data-phone-action="body-status"${改('人物资料')}>${esc(人.身体)}</span>` : ''}
      ${人.派生?.倒地 ? '<span class="pill red">倒地</span>' : ''}
      <span class="pill gray"${改('实力')}>${num(人.实力?.阶位) ? num(人.实力.阶位) + ' 阶' : '未觉醒'}</span>
      ${人.实力?.主异能?.名称 && 人.实力.主异能.名称 !== '无' ? `<span class="pill gray"${改('主异能')}>${esc(人.实力.主异能.名称)} ${esc(人.实力.主异能.品级 || '')}</span>` : ''}</div></div></div>`;
    h += `<div class="card"><div class="section-row"${改('忠心')}><div class="lbl"><b>忠心<small>效忠：${esc(忠.效忠对象 || s.全局?.当前路线 || '主角')}</small></b><span><em style="color:var(--c-loyal)">${num(忠.忠心, 50)}</em>${num(忠.忠心历史最高) > num(忠.忠心, 50) ? `<small>曾到 ${num(忠.忠心历史最高)}</small>` : ''}</span></div>${进度(忠.忠心 ?? 50, 'var(--c-loyal)')}</div>`;
    h += `<div class="section-row"${改('伴侣')}><div class="lbl"><b>名分伴侣</b><span>${esc(人.名分伴侣 && 人.名分伴侣 !== '无' ? 人.名分伴侣 : '无')}</span></div></div></div>`;
    h += `<div class="card"${改('内心话')}><div class="h-title">内心想法</div><div class="bubble">${人.内心话 ? esc(人.内心话) : '……'}</div></div>`;
    return h + 相册卡(名);
  };
  const 男女计数卡 = ({ 男性人数, 女性人数 }, 属性) => `<div class="population-split section-row" data-phone-action="population-split"${属性}>
      <div><span>男性</span><b>${男性人数}</b></div>
      <div><span>女性</span><b>${女性人数}</b></div>
    </div>`;
  const 基地设施卡 = (聚, 可编辑, 可派工) => {
    const { 设施 } = 读取设施派工(聚);
    const 内容 = [...设施].map(([键, { 记录 }]) => {
      return `<div class="li facility-row"><div class="facility-name"${数值编辑属性(可编辑, '设施', 键)}>${esc(键)} <span class="t-soft">Lv${num(记录.等级, 1)} · ${esc(记录.状态)}</span></div>
        <div class="t-soft facility-output">待迁移：旧设施已冻结，不再结算产出或接受标量派工。请在基地建设中核对职业来源并确认迁移。</div></div>`;
    }).join('');
    return `<div class="card"><div class="h-title">设施</div>${内容 || '<div class="t-soft">暂无</div>'}</div>`;
  };

  const 基地页 = (s, 可编辑, 可派工) => {
    const 改 = (组, ...键) => 数值编辑属性(可编辑, 组, ...键);
    const 聚 = s.聚落 || {};
    const 入口 = `<div data-base-phone>${建筑面板.渲染()}`;
    if (!聚.名称 || 聚.名称 === '无') return 入口 + "</div>";
    const 人口 = 读取聚落人口(聚, s.开局?.待补全);
    const 民 = num(聚.民心, 60), 民态 = 民 >= 80 ? '安定' : 民 >= 60 ? '正常' : 民 >= 40 ? '不满' : 民 >= 20 ? '动荡' : '崩溃';
    let h = 入口 + `<details data-phone-key="base-info"><summary style="padding:14px">基地资料与编辑</summary><div class="card who base-profile">${头像(聚.名称, true, '基地图标')}<div>
      <h3 data-phone-action="base-name"${改('基地资料')}>${esc(聚.名称)}</h3><p data-phone-action="base-controller">${esc(聚.类型)} · ${数值编辑显示(可编辑, '控制者：' + esc(聚.控制者), '基地资料')}</p>
      ${聚.领地面积 ? `<div><span class="pill gray" data-phone-action="base-territory"${改('基地资料')}>领地 ${esc(聚.领地面积)}</span></div>` : ''}</div></div>`;
    h += `<div class="card"><div class="kv population" data-phone-action="population-total"${改('人口')}><div><b>${人口.总人口}</b><span>总人口</span></div><div><b>${num(聚.觉醒者人数)}</b><span>觉醒者</span></div><div><b>${num(聚.普通人人数)}</b><span>普通人</span></div></div>
      ${人口.分项 ? 男女计数卡(人口.分项, 改('人口')) : `<div class="section-row t-soft population-note"${改('人口')}>男女计数未确认</div>`}</div>`;
    h += `<div class="card"><div class="section-row"${改('民心')}><div class="lbl"><b>民心<small>${民态}</small></b><em>${民}</em></div>${进度(民, 民 >= 60 ? '#34c759' : 民 >= 40 ? '#ffb020' : '#ff3b30')}</div>
      <div class="section-row"><div class="lbl"><b>防御工事<small>${esc(聚.防御工事)}</small></b><em>${num(聚.工事耐久, 100)}%</em></div>${进度(聚.工事耐久 ?? 100, 'var(--c-accent)')}</div></div>`;
    h += 聚落条目卡('聚落规矩', 聚.规矩, 可编辑) + 聚落条目卡('聚落流言', 聚.流言, 可编辑);
    const 库存 = 聚落库存(s);
    const 仓库可编辑 = 可编辑 && 物资所在场景(s).在基地 && !s.聚落?.建筑系统;
    if (库存.length) h += `<div class="card"><details data-phone-key="warehouse-details"><summary>仓库明细</summary>${库存.map(([键, 物品]) => `<div class="li"><span>${esc(物品.名称 || 键)}</span><span class="s"${数值编辑属性(仓库可编辑, '仓库数量', 键)}>×${num(物品.数量)} ${esc(物品.单位)}</span></div>`).join('')}</details></div>`;
    return h + "</details></div>";
  };

  const 失联 = 人 => ['失散', '失踪', '被俘'].includes(人.状态);
  function 失联档案(人, 名, 可编辑, 档案) {
    const 暗 = 人.暗线 || {};
    const 线索 = `<div class="card"><div class="h-title">${esc(名)} · ${esc(人.状态)}</div>
      <b>已知线索</b><p>${esc(人.已知线索 || '暂时没有可靠的下落线索。')}</p></div>`;
    const 幕后 = `<div class="card"${数值编辑属性(可编辑, '暗线', 名)}><div class="h-title">暗线 · 主角不知道</div>
      <div class="t-sm">所在：${esc(暗.所在 || '不明')}<br>同伴：${esc(暗.同伴 || '—')}<br>处境：${esc(暗.处境 || '—')}<br>近况：${esc(暗.近况 || '—')}</div></div>`;
    return 线索 + (显示设置.值.防剧透
      ? `<details class="spoilers"><summary>查看幕后信息与完整档案（含剧透）</summary>${幕后}${档案}</details>`
      : 幕后 + 档案);
  }
