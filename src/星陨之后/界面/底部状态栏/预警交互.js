import { 生存预警 } from './生存预警.ts'; // @inline

  function 挂预警(区, 偏好, 打开背包) {
    let 上次预警 = '';
    const 最新 = 档 => 本楼() >= 0 && 档?.选项.message_id === 本楼() && 本楼() === 末楼();
    function 更新(s, 档, 表) {
      const 列 = s ? 生存预警(s, 偏好.预警, 同场同行队友(s)) : [];
      const 可用 = 最新(档) && Boolean(读食水服务());
      const 签名 = JSON.stringify([列, 可用, 表]);
      if (签名 === 上次预警) return;
      上次预警 = 签名;
      区.hidden = !列.length;
      const 行 = 列.map(({ 名, 文, 严重, 入口 }) =>
        `<div class="risk-row"><span><b>${严重 ? '严重' : '注意'}</b> ${esc(换名(名, 表))} · ${esc(文)}</span>` +
        (入口 && 可用 ? `<button type="button" data-aid="${入口}" data-who="${esc(名)}">查看${入口}</button>` : '') + '</div>');
      区.innerHTML = 行.slice(0, 3).join('') + (行.length > 3
        ? `<details><summary>另有 ${行.length - 3} 条预警</summary>${行.slice(3).join('')}</details>` : '') + '<span role="status"></span>';
    }
    区.addEventListener('click', e => {
      const 按钮 = e.target.closest('[data-aid]');
      if (!按钮) return;
      const { aid, who } = 按钮.dataset;
      const 档 = 读物资状态楼层(本楼());
      const 仍有效 = 最新(档) && 生存预警(档.状态, 偏好.预警, 同场同行队友(档.状态)).some(项 => 项.名 === who && 项.入口 === aid);
      const 状态 = 仍有效 && 读食水服务()?.查看(档.状态, 本楼(), who);
      if (!状态?.票据 || 状态.禁用 || 状态.目标 !== who) {
        区.querySelector('[role=status]').textContent = 状态?.禁用 || '楼层或人物状态已变化，请刷新后重试。';
        return;
      }
      吃喝对象 = who;
      打开背包();
      const 目标 = 选(aid === '食水' ? '[data-xingyun-food-target]' : '[data-medicine-area]');
      目标.focus({ preventScroll: true });
      目标.scrollIntoView({ block: 'center' });
    });
    return 更新;
  }
