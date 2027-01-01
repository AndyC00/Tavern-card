import { 生存状态卡 } from './生存状态卡.ts'; // @inline
import { 创建手机交互状态 } from './手机交互状态.ts'; // @inline

  // ---------- 渲染 ----------
  let 当前 = 存.取('星陨手机·当前') || '沈曼青', 上次 = '';
  let 基地派工;
  const 手机交互状态 = 创建手机交互状态(根, 宿主);
  const 导航手机 = (页面, 键盘 = false) => {
    手机交互状态.导航(键盘);
    if (当前 !== 页面 && !宿窗.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      选('#body').animate([{ opacity: .65, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], 140);
    }
    当前 = 页面;
    存.放('星陨手机·当前', 当前);
    渲染(true);
  };
  // 家人：人设里的女性与赵德华、沈峥，加上开局时的自定义同行者；其余都算 NPC
  const 是家人 = (s, 名) => 固定女.includes(名) || ['赵德华', '沈峥'].includes(名) || (s.开局?.同行 || []).includes(名);
  const 名单 = s => {
    const 主角 = s.全局?.当前路线;
    const 全 = Object.entries(s.人物 || {}).filter(([n, p]) => n !== 主角 && p && p.状态 !== '未出现' && 是家人(s, n));
    const 女 = 全.filter(([n, p]) => 性别(n, p) === '女').sort(([a], [b]) => (固定女.indexOf(a) + 1 || 99) - (固定女.indexOf(b) + 1 || 99));
    const 男 = 全.filter(([n, p]) => 性别(n, p) !== '女');
    return [...女, ...男];
  };
  const 是NPC = (s, 名) => {
    const 人物 = s?.人物 ?? {};
    const 人 = Object.hasOwn(人物, 名) ? 人物[名] : null;
    return Boolean(人 && 名 !== s.全局?.当前路线 && 人.状态 !== '未出现' && !是家人(s, 名));
  };
  const NPC名单 = s => Object.entries(s.人物 ?? {}).filter(([名]) => 是NPC(s, 名));
  const NPC列表页 = (s, 可编辑) => {
    const 单 = NPC名单(s);
    if (!单.length) return '<div class="empty">还没有记下其他人。<br>剧情里遇到的人会出现在这里。</div>';
    return `<div class="card contact-list">${单.map(([n, p]) => {
      const 女 = 性别(n, p) === '女';
      const 值 = 女 ? `<span class="r" style="color:var(--c-love)"${数值编辑属性(可编辑, '情感', n)}>♥ ${num(p.情感?.爱意)}</span>` : `<span class="r" style="color:var(--c-loyal)"${数值编辑属性(可编辑, '忠心', n)}>忠 ${num(p.忠诚?.忠心, 50)}</span>`;
      return `<div class="npc-row" data-n="${esc(n)}" role="button" tabindex="0">${头像(n)}<div class="t"><b>${esc(n)}</b><p>${esc([p.身份, p.状态, 失联(p) && 显示设置.值.防剧透 ? p.已知线索 : p.位置].filter(Boolean).join(' · '))}</p></div>${值}</div>`;
    }).join('')}</div>`;
  };
  const 头像条 = 选('#contact-strip'), 底栏 = 选('#app-dock'), 家人入口 = 选('#family-app');
  const 渲染 = (强制 = false) => {
    if (!宿主.isConnected) return;
    if (!机.classList.contains('on')) {
      球.classList.add('new');
      return;
    }
    const 楼 = 读状态楼层(), s = 读(楼);
    const 票据 = 楼 && s?.聚落?.名称 && s.聚落.名称 !== '无' ? 读状态编辑票据(楼.选项.message_id) : undefined;
    const 登记表 = 已确认年龄();
    const 单 = s ? 名单(s) : [];
    if (s) {
      if (当前.startsWith('NPC:') && !是NPC(s, 当前.slice(4))) 当前 = 'NPC';
      if (当前 !== '基地' && !当前.startsWith('NPC') && !单.some(([n]) => n === 当前)) 当前 = 单[0]?.[0] || '基地';
    }
    const 建筑视图 = s && 当前 === '基地' ? 建筑面板.读取(s, 楼?.选项.message_id ?? -1) : null;
    const 签 = JSON.stringify([楼?.选项.message_id, s, 当前, 登记表, 票据, 建筑视图]);
    if (!强制 && 签 === 上次) return;
    上次 = 签;
    if (!s) {
      基地派工 = undefined;
      手机交互状态.重绘('未开局', () => {
        选('#day').textContent = '';
        头像条.innerHTML = '';
        底栏.hidden = true;
        选('#body').innerHTML = '<div class="empty">还没有开局。</div>';
        设置相册预览();
      });
      return;
    }
    const 世 = s.世界 || {};
    选('#clock').textContent = 世.时间 || '--:--';
    选('#day').textContent = `第 ${num(世.天数)} 天${楼 ? ` · 第 ${楼.选项.message_id} 楼` : ''}`;
    const 主 = s.人物?.[s.全局?.当前路线]?.能力池 || {};
    选('#battery').style.width = `${Math.max(5, Math.min(100, num(主.体力, 80) / Math.max(1, num(主.体力上限, 100)) * 100))}%`;
    const NPC详情 = 当前.startsWith('NPC:');
    const 通讯录页 = 当前 === 'NPC' || NPC详情;
    const 是基地页 = 当前 === '基地';
    基地派工 = 是基地页 && 票据 ? { 票据, 名称: s.聚落.名称 } : undefined;
    const 家人页 = !通讯录页 && !是基地页;
    手机交互状态.重绘(当前, () => {
    头像条.innerHTML = 家人页 ? 单.map(([n, p]) => `
      <button type="button" class="chip ${['失散', '失踪', '被俘', '阵亡'].includes(p.状态) ? 'lost' : ''}" data-n="${esc(n)}" aria-pressed="${n === 当前}">
        ${头像(n)}<span class="contact-name">${esc(n)}</span>
      </button>`).join('') : '';
    家人入口.dataset.n = 家人页 ? 当前 : 单[0]?.[0] ?? '';
    家人入口.disabled = !单.length;
    家人入口.classList.toggle('chip', !家人入口.disabled);
    家人入口.setAttribute('aria-current', 家人页 ? 'page' : 'false');
    选('#contacts-app').setAttribute('aria-current', 通讯录页 ? 'page' : 'false');
    选('#base-app').setAttribute('aria-current', 是基地页 ? 'page' : 'false');
    底栏.hidden = false;
    选('#apptitle').textContent = 是基地页 ? '基地' : 通讯录页 ? '通讯录' : '家人';
    const 名 = NPC详情 ? 当前.slice(4) : 当前;
    const 人 = s.人物?.[名];
    const 可编辑 = Boolean(楼);
    const 删除 = NPC详情 ? `<button type="button" class="npc-delete" data-npc-delete="${esc(名)}">删除人物</button>` : '';
    const 档案 = 人
      ? (性别(名, 人) === '男' ? 男页(s, 名, 人, 登记表, 可编辑) : 女页(s, 名, 人, 登记表, 可编辑))
        + 契约卡(名, 人, 可编辑) + 删除 + 生存状态卡(人)
      : '<div class="empty">没有这个人。</div>';
    const 详情 = 人 && 失联(人) ? 失联档案(人, 名, 可编辑, 档案) : 档案;
    const 列表 = 选('#body');
    if (是基地页 && 建筑面板.活动?.()) return;
    列表.innerHTML = 是基地页 ? 基地页(s, 可编辑, Boolean(基地派工)) : 当前 === 'NPC' ? NPC列表页(s, 可编辑)
      : NPC详情 ? `<button type="button" class="back" data-back="1">‹ 通讯录</button>${详情}` : 详情;
    { const 表 = 改名映射(s); 显名(头像条, 表); 显名(列表, 表); }
    刷新固有外貌(s);
    挂相册();
    });
    void 挂头像();
    挂远程头像();
  };
