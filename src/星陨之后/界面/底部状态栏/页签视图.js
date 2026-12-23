import { 挂衣着编辑, 衣着显示 } from '../../共用/衣着编辑.ts'; // @inline
import { 挂数值编辑, 数值编辑属性, 数值编辑显示 } from '../../共用/数值编辑界面.ts'; // @inline
import { 地图路段清单, 读取世界场景, 物资所在场景, 同场同行队友 } from '../../共用/地点地图.ts'; // @inline
import { 建筑威胁预警 } from '../../共用/建筑能力.ts'; // @inline
import { 读取觉醒技能 } from '../../共用/觉醒技能.ts'; // @inline

  // ---------- 人物页 ----------
  const 人物页 = (s, 名, 可编辑, 登记表) => {
    const 改 = (组, ...键) => 数值编辑属性(可编辑, 组, 名, ...键);
    const 人 = s.人物?.[名];
    const 主角 = s.全局?.当前路线;
    if (!人 || 人.状态 === '未出现') return `<div class="empty">${名}尚未登场。</div>`;
    const 实 = 人.实力 || {}, 池 = 人.能力池 || {}, 生 = 人.生存 || {}, 派 = 人.派生 || {}, 五 = 实.五维 || {}, 效 = 派.有效五维 || 五;
    const 主 = 实.主异能 || {};
    const 预定义技能 = s.全局?.结构版本 === 2;
    const 可改异能 = 可编辑;
    const { 岁数, 来自聊天 } = 人物年龄(名, 人, 登记表);
    let h = `<div class="row"><span class="name">${名}</span>
      <span class="tag ${名 === 主角 ? 'gold' : ''}"${改('人物资料')}>${名 === 主角 ? '主角' : esc(人.状态 || '')}</span>
      ${岁数 || 可编辑 ? `<span class="tag"${改('年龄')}>${岁数 ? 岁数 + ' 岁' : '填写年龄'}${来自聊天 ? ' · 聊天登记' : ''}</span>` : ''}
      ${人.身体 && 人.身体 !== '健全' ? `<span class="tag red"${改('人物资料')}>${esc(人.身体)}</span>` : ''}
      ${人.派生?.倒地 ? '<span class="tag red">倒地</span>' : ''}
      <span class="sub"${改('人物资料')}>${esc(人.位置 || '')}${人.当前行动 ? ' · ' + esc(人.当前行动) : ''}</span></div>`;
    if (人.状态 === '阵亡') return h + `<div class="empty"${改('死亡')}>第 ${num(人.死亡?.天数)} 天阵亡：${esc(人.死亡?.原因 || '')}</div>`;
    h += `<div class="sec"><details data-module="生存" ${展开模块('生存')}><summary class="sec-h">能力池 · 生存 <small class="vital-summary">生命 ${esc(池.生命 ?? '—')} · 饱食 ${esc(生.饱食度 ?? '—')} · 水分 ${esc(生.水分 ?? '—')}</small></summary><div class="meters">
      ${条('生命', 池.生命, 池.生命上限, 'var(--c-hp)', '', 改('能力池', '生命'))}${条('体力', 池.体力, 池.体力上限, 'var(--c-sta)', '', 改('能力池', '体力'))}
      ${条('精神力', 池.精神力, 池.精神力上限, 'var(--c-mp)', '', 改('能力池', '精神力'))}${num(池.灵气上限) > 0 ? 条('灵气', 池.灵气值, 池.灵气上限, 'var(--c-qi)', '', 改('能力池', '灵气值')) : ''}
      ${条('饱食', 生.饱食度, 100, '#8a6a3a', '', 改('生存'))}${条('水分', 生.水分, 100, '#3a7aa8', '', 改('生存'))}
      ${条('感染', 生.感染度, 100, num(生.感染度) >= 80 ? '#5a0000' : num(生.感染度) >= 40 ? '#8a1a1a' : '#6a8a3a', '', 改('生存'))}${条('理智', 生.理智, 100, num(生.理智) < 40 ? '#7a3fb0' : '#4a4a6a', '', 改('生存'))}
      ${派.感染抗性 != null ? 条('感染抗性', 派.感染抗性, 100, '#6a8a6a', '%') : ''}
    </div></details></div>`;
    h += `<div class="sec"><details data-module="实力" ${展开模块('实力')}><summary class="sec-h">实力</summary>
      <div class="row"><span${改('实力')}><b>${num(实.阶位) > 0 ? num(实.阶位) + ' 阶' : '未觉醒'}</b></span>
      <span class="sub"${改('实力')}>修炼 ${num(实.修炼进度)}%</span><span class="sub"${改('实力')}>突破感应：${esc(实.突破感应 || '未到')}</span>
      ${派.品级上限阶 ? `<span class="sub">品级上限 ${派.品级上限阶} 阶</span>` : ''}${实.功法 && 实.功法 !== '无' ? `<span class="sub"${改('实力')}>功法：${esc(实.功法)}</span>` : ''}</div>`;
    const 异能卡 = (a, 标, 属性) => a && a.名称 && a.名称 !== '无' ? `<div class="ability"${属性}><span class="t">${标}·${esc(a.名称)}</span> <span class="tag">${esc(a.系别 || '')}${a.小系 ? '·' + esc(a.小系) : ''}</span><span class="tag red">${esc(a.品级 || '')}</span><span class="tag">${esc(a.熟练度 || '')}</span><span class="sub">品级进度 ${num(a.品级进度)}%</span>${a.效果 ? `<div class="sub">${esc(a.效果)}</div>` : ''}</div>` : '';
    h += 异能卡(主, '主', 可改异能 ? 改('主异能') : '') + Object.entries(实.副异能 || {}).map(([k, a]) => 异能卡(a, '副', 可改异能 ? 改('副异能', k) : '')).join('');
    if (!预定义技能 && 人.自定义能力) h += `<div class="ability"${改('自定义能力')}><span class="t">自定义能力</span><div class="sub">${esc(人.自定义能力)}</div></div>`;
    h += '</details></div>';
    h += `<div class="sec"><details data-module="五维" ${展开模块('五维')}><summary class="sec-h">五维（实际 / 原值）</summary><div class="grid5">${['力量', '智力', '体质', '精神', '敏捷'].map(k => `<div><b class="${num(效[k]) < num(五[k]) ? 'down' : ''}">${num(效[k], 10)}</b><small>${k} · ${num(五[k], 10)}</small></div>`).join('')}</div></details></div>`;
    const 伤 = Object.entries(人.伤势 || {}), 异 = Object.entries(人.异常状态 || {}), 惩 = 派.生存惩罚 || [];
    if (伤.length || 异.length || 惩.length) h += `<div class="sec"><div class="sec-h">伤势 · 异常</div>
      ${伤.map(([k, x]) => `<span class="tag red"${可编辑 ? 改('伤势', k) : ` title="${esc(x.描述)}"`}>${esc(k)}｜${esc(x.部位)}·${esc(x.等级)}</span>`).join('')}
      ${异.map(([k, x]) => `<span class="tag"${可编辑 ? 改('异常', k) : ` title="${esc(x.效果)}"`}>${esc(k)}${x.剩余 ? '｜' + esc(x.剩余) : ''}</span>`).join('')}
      ${惩.map(x => `<span class="tag red">${esc(x)}</span>`).join('')}</div>`;
    h += 装备区(人, s.物资?.库存 ?? {}, 展开模块('装备'));
    const { 行, 旧 } = 衣着显示(人.外在, 名, esc, 可编辑);
    h += `<div class="sec"><details data-module="衣着" ${展开模块('衣着')}><summary class="sec-h outfit-heading">衣着${可编辑 ? '<small>双击编辑</small>' : ''}</summary>
      <dl class="outfit-list">${行}</dl>${旧 ? `<div class="sub outfit-note">旧衣着记录：${esc(旧)}</div>` : ''}</details></div>`;
    if (预定义技能) {
      const 觉醒 = 读取觉醒技能(人, 名, s.全局?.欲系觉醒者, s.记录?.NPC删除记录?.[名]?.身份版本 ?? 0);
    if (觉醒.length) h += `<div class="sec"><details data-module="技能" ${展开模块('技能')}><summary>觉醒技能 · ${esc(觉醒[0].系)}系（已解锁 ${觉醒.filter(x => x.已解锁).length}/${觉醒.length}）</summary><div class="list">${觉醒.map(x => `<div class="item${x.已解锁 ? '' : ' locked'}"><span class="n">${esc(x.名称)}</span><span class="q">${x.已解锁 ? esc(x.类型) : x.锁定原因 ? esc(x.锁定原因) : num(x.解锁) + '阶解锁'}</span><span class="d">${esc(x.说明)}${x.已解锁 ? `｜体力 ${x.体力} · 灵气 ${x.灵气}${x.伤害 ? ` · 伤害 +${(x.伤害 * 100).toFixed(1)}%` : ''}${x.防护 ? ` · 减伤 ${(x.防护 * 100).toFixed(1)}%` : ''}${x.治疗 ? ` · 恢复 ${(x.治疗 * 100).toFixed(1)}% 生命` : ''}${x.下一阶 ? `<br>下一阶：${esc(觉醒技能成长摘要(x.下一阶))}` : ''}` : x.锁定原因 ? '｜重新启用对应功法后恢复。' : '｜阶位越高，已解锁技能的效果越强。'}</span></div>`).join('')}</div></details></div>`;
    } else {
      const 技 = Object.entries(实.技能 || {});
      if (技.length) h += `<div class="sec"><details data-module="技能" ${展开模块('技能')}><summary>技能（${技.length}）</summary><div class="list">${技.map(([k, x]) => `<div class="item"${改('技能', k)}><span class="n">${esc(k)}</span><span class="q">${esc(x.类型)}·${num(x.技能阶位)}阶·${esc(x.熟练度)}</span><span class="d">${esc(x.效果)}${x.消耗 ? '｜消耗：' + esc(x.消耗) : ''}${x.施法时间 ? '｜' + esc(x.施法时间) : ''}</span></div>`).join('')}</div></details></div>`;
    }
    if (名 !== 主角 && 人.忠诚) h += `<div class="sec"><div class="sec-h">忠诚</div>${条('忠心', 人.忠诚.忠心, 100, 'var(--c-loyal)', '', 改('忠心'))}<div class="sub"${改('忠心')}>效忠对象：${esc(人.忠诚.效忠对象 || 主角 || '主角')}</div>${人.名分伴侣 && 人.名分伴侣 !== '无' ? `<div class="sub"${改('伴侣')}>名分伴侣：${esc(人.名分伴侣)}</div>` : ''}</div>`;
    if (人.内心话) h += `<div class="sec"><div class="quote"${改('内心话')}>“${esc(人.内心话)}”</div></div>`;
    if (人.状态 === '失散' || 人.状态 === '失踪' || 人.状态 === '被俘') {
      const 暗 = 人.暗线 || {};
      h += `<div class="sec"><div class="sec-h">暗线（主角不知道）</div><div class="sub"${改('暗线')}>所在：${esc(暗.所在 || '不明')}｜同伴：${esc(暗.同伴 || '—')}<br>处境：${esc(暗.处境 || '—')}<br>近况：${esc(暗.近况 || '—')}</div></div>`;
    }
    return h;
  };

  // ---------- 背包 ----------
  const 背包物品 = s => {
    const 主角 = s.全局?.当前路线;
    if (!主角 || 主角 === '待选择') return [];
    return Object.entries(s.物资?.库存 ?? {}).filter(([键, 物品]) => 可用库存(物品)
      && (物品.归属 === 主角 || 随身位置(物品.位置)) && !是聚落库存(s, 键, 物品));
  };
  const 背包物品行 = (k, it, 操作 = '') =>
    `<div class="item item-transfer"><span class="n q-${esc(it.品质)}">${esc(it.名称 || k)}</span><span class="q">${esc(it.分类)}${num(it.阶位) ? '·' + it.阶位 + '阶' : ''}${it.品质 && it.品质 !== '无' ? '·' + esc(it.品质) : ''}${num(it.耐久, 100) < 100 ? '·耐久' + it.耐久 : ''}</span><span class="d">${esc(it.说明 || '')}</span><span class="c">×${num(it.数量)}${esc(it.单位 || '')} · ${千克文本(物品重量克(it.重量))}/件</span>${操作}${物资转移按钮(k, it.名称 || k, '入库')}</div>`;
  const 背包负重 = s => 计算背包负重(s, 同场同行队友(s).length);
  const 背包结算提示 = (s, 楼层) => {
    const { 背包超重, 背包丢弃 } = s.记录?.结算 ?? {};
    if (背包超重) {
      const { 当前, 上限 } = 背包负重(s);
      if (当前 > 上限) {
        const 说明 = 物资所在场景(s).地点 ? '下一轮剧情结算仍超重时会自动丢下物品。' : '确认地点后，剧情结算仍超重时会自动丢下物品。';
        return `离队超重：${千克文本(当前)} / ${千克文本(上限)}，超出 ${千克文本(当前 - 上限)}。${说明}`;
      }
    }
    if (背包丢弃?.楼层 === 楼层) {
      const 清单 = 背包丢弃.物品.map(物 => `${物.名称} ×${物.数量}${物.单位}`).join('、');
      return `已在${背包丢弃.地点}丢下${清单}，可在现场的搜刮面板拾回。`;
    }
    return '';
  };
  const 背包负重区 = s => {
    if (!s.开局?.已完成) return '';
    const { 当前, 上限 } = 背包负重(s);
    return `<div class="backpack-load${当前 > 上限 ? ' overweight' : ''}">背包负重 ${千克文本(当前)} / ${千克文本(上限)}${当前 > 上限 ? ' · 已超重' : ''}</div>`;
  };
  const 待确认交易视图 = (s, 可操作 = false) => {
    const 待 = s.记录?.待确认交易, 条款 = 待?.条款;
    if (!条款) return 可操作 ? 背包交易按钮() : '';
    const 清单 = 项目 => (项目 || []).map(物 => `${esc(物.名称 || s.物资?.库存?.[物.键]?.名称 || 物.键)} ×${num(物.数量)}`).join('、') || '无';
    const 点 = 条款.结算积分;
    return `<div class="sec"><div class="sec-h">待确认交易 · ${esc(条款.来源)}</div><div class="sub">给出 ${清单(条款.给出)}｜获得 ${清单(条款.获得)}${点 ? `｜${esc(点.账户)}贡献点 ${点.变化 > 0 ? '+' : ''}${num(点.变化)}` : ''}</div>${可操作 ? 背包交易按钮() :
      `<div class="sub">${待.场景 ? '可在背包或聊天中处理报价。' : '旧报价需向原交易对象重新确认。'}</div>`}</div>`;
  };
  const 背包页 = s => {
    const 主角 = s.全局?.当前路线;
    if (!主角 || 主角 === '待选择') return `<div class="empty">尚未开局。</div>`;
    const 全部 = 背包物品(s);
    const 项 = 全部.filter(([, 物品]) => !['食物', '水', '药品'].includes(资源归类(物品)));
    const 待 = 待确认交易视图(s, true) + 背包报价登记区();
    if (!项.length) return 待 + (全部.length ? '' : `<div class="empty">${esc(主角)}身上什么都没带。</div>`);
    const 组 = {};
    for (const [k, it] of 项) (组[it.位置 || '随身'] ||= []).push([k, it]);
    return 待 + Object.entries(组).map(([位, arr]) => `<div class="sec"><div class="sec-h">${esc(位)}</div><div class="list">${arr.map(([k, it]) => 背包物品行(k, it)).join('')}</div></div>`).join('');
  };

  // ---------- 攻城 ----------
  const 攻城页 = (s, 可编辑) => {
    const 改 = (组, ...键) => 数值编辑属性(可编辑 && Boolean(s.聚落?.名称 && s.聚落.名称 !== '无'), 组, ...键);
    const 聚 = s.聚落 || {}, 攻 = 聚.攻城 || {}, 威 = s.世界?.威胁对比 || {}, 天 = num(s.世界?.天数);
    const 测候预警 = 建筑威胁预警(s);
    let h = `<div class="row"><span class="name"${改('基地资料')}>${esc(聚.名称 && 聚.名称 !== '无' ? 聚.名称 : '无聚落')}</span><span class="tag">${esc(聚.类型 || '无')}</span><span class="sub"${改('工事')}>防御工事：${esc(聚.防御工事 || '无')}（耐久 ${num(聚.工事耐久, 100)}%）</span></div>`;
    if (测候预警.length) h += `<div class="sec"><div class="sec-h">星象测候台预警</div>${测候预警.map(x => `<p>${esc(x.类型)}：第 ${x.天数} 天（${x.剩余天数} 天后）</p>`).join('')}</div>`;
    const 待 = Object.entries(攻.待处理 || {}).filter(([, 项]) => !项.已处理).sort(([, a], [, b]) => a.日期 - b.日期);
    if (待.length) h += `<div class="sec"><div class="sec-h">待处理攻城</div><div class="list">${待.map(([编号, 项]) => `<div class="item"><span class="q">第 ${num(项.日期)} 天</span><span class="n">${esc(编号)} · ${esc(项.规模)}</span><span class="d">${项.历史待核对 ? '历史战况待核对' : 项.决定 ? esc(项.决定) + '，等待战果' : 项.远程 ? '等待远程决定' : '等待玩家决定'}</span>${攻城决定按钮(编号)}</div>`).join('')}</div></div>`;
    if (待.length || 攻城决定提示) h += `<div class="sub" role="status" data-siege-status>${esc(攻城决定提示)}</div>`;
    if (num(攻.成为基地日) <= 0) h += `<div class="empty">聚落还没有成长为基地，攻城尚未开始计时。</div>`;
    else {
      const 卡 = (种, 日, 规, 摸清, 次) => {
        const 剩 = num(日) - 天;
        return `<div class="wave"><div class="sub">${种}｜已经历 ${num(次)} 次</div>${摸清
          ? `<div class="big">${剩 > 0 ? `还有 ${剩} 天` : '就在今天'}</div><div class="sub">预计规模：${esc(规)}｜第 ${num(日)} 天</div>`
          : `<div class="unk">城外异动</div><div class="sub">规律尚未摸清（经历两次后可预判）</div>`}</div>`;
      };
      h += `<div class="sec siege">${卡('兽潮', 攻.下次兽潮日, 攻.预计兽潮规模, 攻.已摸清兽潮, 攻.兽潮次数)}${卡('丧尸潮', 攻.下次丧尸潮日, 攻.预计丧尸潮规模, 攻.已摸清丧尸潮, 攻.丧尸潮次数)}</div>`;
    }
    h += `<div class="sec"><div class="sec-h">周边压力</div><div class="meters">${条('异兽压力', 威.异兽压力, 100, '#7a4a1a')}${条('丧尸压力', 威.丧尸压力, 100, '#4a5a2a')}</div>
      <div class="sub">周边最强异兽 ${num(威.周边最强异兽)} 阶｜周边最强丧尸 ${num(威.周边最强丧尸)} 阶｜城内最强者：${esc(威.城内最强者?.姓名 || '未知')} ${num(威.城内最强者?.阶位)} 阶 ${esc(威.城内最强者?.品级 || '')}</div></div>`;
    const 记 = Object.entries(攻.记录 || {}).filter(([, 战报]) => 战报.已收到 !== false);
    if (记.length) h += `<div class="sec"><div class="sec-h">攻城记录</div><div class="list">${记.map(([k, x]) => `<div class="item"${改('攻城记录', k)}><span class="n">${esc(k)}</span><span class="q">第${num(x.天数)}天·${esc(x.类型)}·${esc(x.规模)}</span><span class="d">${esc(x.结果)}${x.伤亡 ? '｜伤亡：' + esc(x.伤亡) : ''}</span></div>`).join('')}</div></div>`;
    return h;
  };

  // ---------- 库存 ----------
  const 库存页 = (s, 可编辑) => {
    const { 在基地 } = 物资所在场景(s);
    const 可信仓库 = [1, 2].includes(s.聚落?.建筑系统?.版本);
    const 改 = (组, ...键) => 数值编辑属性(可编辑 && 在基地 && (组 !== '仓库数量' || !可信仓库), 组, ...键);
    const 项 = 聚落库存(s);
    const 汇 = 汇总库存(项.map(([, 物]) => 物)), 晶 = 汇.晶核, 贡 = s.物资?.贡献点 || {};
    let h = 待确认交易视图(s) + (在基地 ? '' : '<div class="sub">回到基地后可操作仓库。</div>')
      + (可信仓库 ? `<div class="sub">公共库存由可信操作结算，不可直接改数。${s.聚落.建筑系统.版本 === 1 ? '职业与建筑派工待迁移，生产和建筑服务暂停。' : ''}</div>` : '')
      + `<div class="sec-h">仓库库存汇总</div><div class="tiles">${[['食物', 汇.食物], ['水', 汇.水], ['药品', 汇.药品], ['燃料', 汇.燃料], ['建材', 汇.建材]].map(([k, v]) => `<div class="tile"><b>${num(v)}</b><small>${k}</small></div>`).join('')}
      ${[['一阶', 晶.一阶], ['二阶', 晶.二阶], ['三阶', 晶.三阶], ['四阶', 晶.四阶], ['五阶+', 晶.五阶及以上]].map(([k, v]) => `<div class="tile"><b>${num(v)}</b><small>${k}晶核</small></div>`).join('')}</div>
      <div class="sub" style="margin-top:4px"><span${改('贡献点')}>领地贡献点 ${num(贡.领地)}｜官方贡献点 ${num(贡.官方)}</span>${num(s.聚落?.总人口) ? `｜<span${改('人口')}>聚落 ${num(s.聚落.总人口)} 人</span>，每天吃喝各 ${num(s.聚落.总人口)} 份` : ''}</div>`;
    h += 项.length ? `<div class="sec"><div class="sec-h">聚落仓库</div><div class="list">${项.map(([k, it]) => `<div class="item item-transfer"><span class="n q-${esc(it.品质)}">${esc(it.名称 || k)}</span><span class="q">${esc(it.分类)}${num(it.阶位) ? '·' + it.阶位 + '阶' : ''}</span><span class="d">${esc(it.位置 || '')}</span><span class="c"${改('仓库数量', k)}>×${num(it.数量)}${esc(it.单位 || '')}</span>${物资转移按钮(k, it.名称 || k, '取出')}</div>`).join('')}</div></div>` : `<div class="empty">聚落仓库里没有登记的东西。</div>`;
    const 交 = s.物资?.交易记录 || [];
    if (交.length) h += `<div class="sec"><details><summary>最近交易（${交.length}）</summary><div class="sub">${交.map(esc).join('<br>')}</div></details></div>`;
    const 运营 = String(s.记录?.结算?.报告 || '').split('\n').filter(行 => /^【(?:派工不足|停产|短缺)】/.test(行));
    if (运营.length) h += `<div class="sec"><div class="sec-h">最近日结</div><div class="sub">${运营.map(esc).join('<br>')}</div></div>`;
    return h;
  };

  // ---------- 地图 ----------
  const 地图页 = s => {
    const 图 = Object.entries(s.世界?.地图 || {});
    const 未确认 = s.世界?.地点待确认;
    const 待 = 未确认 ? `<div class="sub">地点待确认 · ${esc(未确认.原文)}${未确认.候选.length ? `（${esc(未确认.候选.join('、'))}）` : ''}</div>`
      : 读取世界场景(s).冲突 ? '<div class="sub">世界地点与主角位置有冲突，请确认实际所在。</div>' : '';
    if (!图.length) return 待 + `<div class="empty">还没有绘制任何区域。</div>`;
    const 路段 = 地图路段清单(s);
    return 待 + `<div class="list">${图.map(([k, r]) => `<div class="region"><span class="rn">${esc(k)}</span> <span class="tag">${esc(r.类型)}</span><span class="tag">灵气${esc(r.灵气浓度)}</span><span class="tag ${r.状态 === '已探索' ? 'green' : ''}">${esc(r.状态)}</span>
      <div class="rk">方位：${esc(r.方位)}｜路程：${esc(r.路线)}${num(r.最后到访天数) ? `｜最后到访：第 ${r.最后到访天数} 天` : ''}</div>
      <div class="rk">资源：${esc(r.资源 || '—')}｜风险：${esc(r.风险 || '—')}</div>${r.备注 ? `<div class="rk">${esc(r.备注)}</div>` : ''}</div>`).join('')}</div>` +
      (路段.length ? `<div class="sec"><div class="sec-h">已登记路段</div><div class="list">${路段.map(段 =>
        `<div class="item"><span class="n">${esc(段.起)} → ${esc(段.到)}</span><span class="q">${段.方式} · ${段.状态}</span><span class="d">${esc(段.文)}${段.风险 && 段.风险 !== '未知' ? ' · 风险' + esc(段.风险) : ''}</span></div>`).join('')}</div></div>` : '');
  };
