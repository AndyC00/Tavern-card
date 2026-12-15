type 攻城界面服务 = {
  查看: (s: Record<string, any>, 楼: number) => { 票据?: unknown; 忙碌: boolean; 选项: string[]; 待选: string[]; 待结算: string[]; 分项: boolean };
  执行: (票据: unknown, 编号: string, 决定: string) => Promise<string>;
  登记战果: (票据: unknown, 编号: string, 表: 攻城战果) => Promise<string>;
};

let 攻城服务: 攻城界面服务 | undefined;
let 当前攻城界面: ReturnType<攻城界面服务['查看']> | undefined;
let 攻城决定提示 = '', 攻城决定提交中 = false;

function 读攻城决定(s: Record<string, any>, 楼层: number) {
  攻城服务 = (globalThis as typeof globalThis & { 星陨之后_攻城?: 攻城界面服务 }).星陨之后_攻城 ?? 攻城服务;
  return 当前攻城界面 = 攻城服务?.查看(s, 楼层);
}

function 攻城决定按钮(编号: string) {
  const 当前 = 当前攻城界面;
  if (!当前) return '';
  const 禁用 = 当前.票据 && !当前.忙碌 && !攻城决定提交中 ? '' : 'disabled';
  if (当前.待选.includes(编号)) return `<div class="row">${当前.选项.map(决定 => `<button type="button" data-siege-decision="${esc(决定)}" data-siege-id="${esc(编号)}" ${禁用}>${esc(决定)}</button>`).join('')}</div>`;
  if (!当前.票据 || !当前.待结算.includes(编号)) return '';
  return `<details class="local-form" data-siege-form><summary>登记攻城战果</summary><fieldset ${禁用}>
    <label>战果 <input name="结果" maxlength="120"></label><label>伤亡情况 <input name="伤亡" maxlength="120"></label>
    <div class="row"><label>死亡人数 <input name="死亡人数" type="number" min="0" step="1" value="0"></label>
    <label>工事损失 % <input name="工事损失" type="number" min="0" max="100" step="1" value="0"></label></div>
    ${当前.分项 ? '<div class="row"><label>男性死亡 <input name="男性死亡" type="number" min="0" step="1" value="0"></label><label>女性死亡 <input name="女性死亡" type="number" min="0" step="1" value="0"></label></div>' : ''}
    <button type="button" data-siege-save data-siege-id="${esc(编号)}">确认入账</button></fieldset></details>`;
}

function 挂攻城决定(渲染: () => void, 就绪: () => void = 渲染, 等待 = globalThis.waitGlobalInitialized) {
  if (typeof waitGlobalInitialized === 'function') void 等待<攻城界面服务>('星陨之后_攻城')
    .then(服务 => { 攻城服务 = 服务; 就绪(); })
    .catch(error => console.warn('[星陨之后·攻城] 服务连接失败', error));
  选('#panes').addEventListener('click', async (event: Event) => {
    const 按钮 = (event.target as Element)?.closest<HTMLButtonElement>('[data-siege-decision], [data-siege-save]');
    const 票据 = 当前攻城界面?.票据;
    if (!按钮 || 按钮.matches(':disabled') || !票据 || !攻城服务 || 攻城决定提交中) return;
    攻城决定提交中 = true;
    攻城决定提示 = '';
    let 成功 = false;
    try {
      const 表 = 按钮.closest('[data-siege-form]'), 编号 = 按钮.dataset.siegeId ?? '';
      攻城决定提示 = 表 ? await 攻城服务.登记战果(票据, 编号, { 结果: 底栏字段(表, '结果'), 伤亡: 底栏字段(表, '伤亡'),
        死亡人数: Number(底栏字段(表, '死亡人数')), 工事损失: Number(底栏字段(表, '工事损失')),
        男性死亡: Number(底栏字段(表, '男性死亡')), 女性死亡: Number(底栏字段(表, '女性死亡')) }) :
        await 攻城服务.执行(票据, 编号, 按钮.dataset.siegeDecision ?? '');
      成功 = true;
    } catch (error) {
      const 状态 = 选('[data-siege-status]');
      if (状态) 状态.textContent = error instanceof Error ? error.message : String(error);
    } finally { 攻城决定提交中 = false; if (成功) 渲染(); }
  });
}
