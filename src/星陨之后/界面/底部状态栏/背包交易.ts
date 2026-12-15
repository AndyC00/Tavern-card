type 背包交易界面服务 = { 查看: typeof 查看背包交易; 执行: typeof 执行背包交易; 登记报价: typeof 登记背包报价 };
let 交易服务: 背包交易界面服务 | undefined;
let 当前交易: ReturnType<typeof 查看背包交易> | undefined;
let 交易提交中 = false, 交易提示 = '';

function 当前报价草稿() {
  return 当前交易?.票据 ? 取界面草稿(当前交易.票据, '交易报价', '', { 来源: '', 账户: '领地', 变化: '0' }) : undefined;
}

function 读背包交易(s: BattleMvuData['stat_data'], 楼层: number) {
  交易服务 = (globalThis as typeof globalThis & { 星陨之后_背包交易?: 背包交易界面服务 }).星陨之后_背包交易 ?? 交易服务;
  当前交易 = 交易服务?.查看(s, 楼层);
  const 报价 = 当前报价草稿();
  const 操作 = 当前交易?.票据 ? 取界面草稿(当前交易.票据, '交易操作') : undefined;
  交易提交中 = Boolean(报价?.忙碌 || 操作?.忙碌);
  交易提示 = 操作?.提示 || 报价?.提示 || '';
  return 当前交易;
}

function 背包交易按钮() {
  if (!当前交易) return 交易提示 ? `<div class="sub" role="status">${esc(交易提示)}</div>` : '';
  const { 票据, 失效, 忙碌 } = 当前交易;
  if (!当前交易.待) return `<div class="sub" role="status" data-trade-status>${esc(交易提示)}</div>`;
  const 禁用 = !票据 || 忙碌 || 交易提交中;
  return `<div class="row">
    <button type="button" data-xingyun-trade="确认" ${禁用 || 失效 ? 'disabled' : ''}>确认交易</button>
    <button type="button" data-xingyun-trade="取消" ${禁用 ? 'disabled' : ''}>取消报价</button>
    <span class="sub" role="status" data-trade-status>${esc(交易提示 || 失效 || (!票据 ? '请在最新楼层处理报价。' : ''))}</span></div>`;
}

function 背包报价登记区() {
  const 交易 = 当前交易, 草稿 = 当前报价草稿();
  if (!交易?.票据 || !草稿 || 交易.待 && !交易.失效) return '';
  const 字段 = 草稿.原值.字段, 来源 = 字段.来源 ?? '', 账户 = 字段.账户 ?? '领地';
  const 不可用 = 来源 && !交易.对象.includes(来源);
  const 禁用 = Boolean(交易.忙碌 || 交易提交中 || 草稿.忙碌);
  const 旧稿 = 草稿复制控件(草稿);
  const 形状 = JSON.stringify([交易.对象, 交易.物品, 禁用, Boolean(不可用), 不可用 ? 来源 : '', 草稿.提示, 草稿.忙碌,
    Object.values(草稿.原值.清单).map(行 => 行.map(项 => 项.编号)), 旧稿]);
  return `<details class="local-form" data-trade-form data-ui-draft="${esc(草稿.编号)}" data-ui-shape="${esc(形状)}"${草稿.原值.展开 ? ' open' : ''}><summary>登记交易报价</summary><fieldset ${禁用 ? 'disabled' : ''}>
    <label>交易对象 <select name="来源"${不可用 ? ' aria-invalid="true"' : ''}><option value="">请选择交易对象</option>${不可用 ? `<option value="${esc(来源)}" selected>${esc(来源)}（当前不可用）</option>` : ''}${交易.对象.map(名 => `<option value="${esc(名)}"${来源 === 名 ? ' selected' : ''}>${esc(名)}</option>`).join('')}</select></label>
    <small data-counterparty-unavailable${不可用 ? '' : ' hidden'}>原交易对象当前不可用，请核对；不会自动改选。</small>
    <datalist id="xingyun-trade-stock">${交易.物品.map(物 => `<option value="${esc(物.键)}">${esc(物.名称)} ×${物.数量}</option>`).join('')}</datalist>
    ${物资登记清单('给出', 草稿, 交易.物品.map(物 => 物.键))}${物资登记清单('获得', 草稿)}
    <div class="row"><label>贡献点账户 <select name="账户">${['领地', '官方'].map(名 => `<option${账户 === 名 ? ' selected' : ''}>${名}</option>`).join('')}</select></label>
    <label>贡献点增减 <input name="变化" type="text" inputmode="numeric" value="${esc(字段.变化 ?? '0')}"></label></div>
    <button type="button" data-trade-save>保存报价</button></fieldset>
    <div class="sub" role="status" data-trade-draft-status>${esc(草稿.忙碌 || 草稿.提示)}</div>${旧稿}</details>`;
}

function 挂背包交易(渲染: () => void, 就绪: () => void = 渲染, 等待 = globalThis.waitGlobalInitialized) {
  if (typeof waitGlobalInitialized === 'function') 等待<背包交易界面服务>('星陨之后_背包交易').then(服务 => {
    交易服务 = (globalThis as typeof globalThis & { 星陨之后_背包交易?: 背包交易界面服务 }).星陨之后_背包交易 ?? 服务;
    就绪();
  }).catch(error => console.warn('[星陨之后·交易] 服务连接失败', error));
  选('#panes').addEventListener('click', async (e: Event) => {
    const 按钮 = (e.target as Element).closest<HTMLButtonElement>('[data-xingyun-trade], [data-trade-save]');
    const 交易 = 当前交易;
    if (!按钮 || 按钮.matches(':disabled') || !交易?.票据 || !交易服务 || 交易提交中) return;
    const 表 = 按钮.closest<HTMLElement>('[data-trade-form]');
    if (!表 && !交易.待) return;
    const 草稿 = 表 ? 找界面草稿(表.dataset.uiDraft ?? '') : 取界面草稿(交易.票据, '交易操作');
    if (!草稿) return;
    // 先读取仍启用的表单，再立刻锁定；busy 重绘不再依赖即将销毁的 DOM。
    const 输入 = 表 ? { 来源: 底栏字段(表, '来源'), 给出: 读取物资登记(表, '给出'), 获得: 读取物资登记(表, '获得'),
      结算积分: { 账户: 底栏字段(表, '账户') as '领地' | '官方', 变化: Number(底栏字段(表, '变化')) } } : undefined;
    const 请求 = 开始界面草稿请求(草稿, 表 ? '正在保存报价…' : '正在处理交易…');
    if (请求 === undefined) return;
    const 恢复焦点 = 记界面草稿焦点(选('#panes'));
    交易提交中 = true; 交易提示 = 草稿.忙碌;
    渲染();
    try {
      const 提示 = 输入 ? await 交易服务.登记报价(交易.票据, 输入) :
        await 交易服务.执行(交易.票据, 交易.待!.编号, 按钮.dataset.xingyunTrade === '确认');
      完成界面草稿请求(草稿, 请求, 提示, Boolean(输入));
    } catch (error) {
      完成界面草稿请求(草稿, 请求, (error as Error)?.message || '交易操作失败。');
    } finally {
      // 渲染从当前上下文重新取状态；旧请求只可更新它自身的草稿。
      渲染(); 恢复焦点();
    }
  });
}
