type 背包交易界面服务 = { 查看: typeof 查看背包交易; 执行: typeof 执行背包交易; 登记报价: typeof 登记背包报价 };
let 交易服务: 背包交易界面服务 | undefined;
let 当前交易: ReturnType<typeof 查看背包交易> | undefined;
let 交易提交中 = false, 交易提示 = '';

function 读背包交易(s: BattleMvuData['stat_data'], 楼层: number) {
  return 当前交易 = 交易服务?.查看(s, 楼层);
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
  const 交易 = 当前交易;
  if (!交易?.票据 || !交易.对象.length || 交易.待 && !交易.失效) return '';
  return `<details class="local-form" data-trade-form><summary>登记交易报价</summary><fieldset ${交易.忙碌 || 交易提交中 ? 'disabled' : ''}>
    <label>交易对象 <select name="来源">${交易.对象.map(名 => `<option value="${esc(名)}">${esc(名)}</option>`).join('')}</select></label>
    <datalist id="xingyun-trade-stock">${交易.物品.map(物 => `<option value="${esc(物.键)}">${esc(物.名称)} ×${物.数量}</option>`).join('')}</datalist>
    ${物资登记清单('给出')}${物资登记清单('获得')}
    <div class="row"><label>贡献点账户 <select name="账户"><option>领地</option><option>官方</option></select></label>
    <label>贡献点增减 <input name="变化" type="number" step="1" value="0"></label></div>
    <button type="button" data-trade-save>保存报价</button></fieldset></details>`;
}

function 挂背包交易(渲染: () => void) {
  if (typeof waitGlobalInitialized === 'function') waitGlobalInitialized<背包交易界面服务>('星陨之后_背包交易').then(服务 => {
    交易服务 = (globalThis as typeof globalThis & { 星陨之后_背包交易?: 背包交易界面服务 }).星陨之后_背包交易 ?? 服务;
    渲染();
  }).catch(error => console.warn('[星陨之后·交易] 服务连接失败', error));
  选('#panes').addEventListener('click', async (e: Event) => {
    const 按钮 = (e.target as Element).closest<HTMLButtonElement>('[data-xingyun-trade], [data-trade-save]');
    const 交易 = 当前交易;
    if (!按钮 || 按钮.matches(':disabled') || !交易?.票据 || !交易服务 || 交易提交中) return;
    const 表 = 按钮.closest('[data-trade-form]');
    if (!表 && !交易.待) return;
    交易提交中 = true;
    交易提示 = '';
    let 成功 = false;
    try {
      交易提示 = 表 ? await 交易服务.登记报价(交易.票据, { 来源: 底栏字段(表, '来源'), 给出: 读取物资登记(表, '给出'),
        获得: 读取物资登记(表, '获得'), 结算积分: { 账户: 底栏字段(表, '账户') as '领地' | '官方', 变化: Number(底栏字段(表, '变化')) } }) :
        await 交易服务.执行(交易.票据, 交易.待!.编号, 按钮.dataset.xingyunTrade === '确认');
      成功 = true;
    } catch (error) {
      const 状态 = 选('[data-trade-status]');
      if (状态) 状态.textContent = error instanceof Error ? error.message : '交易操作失败。';
    } finally { 交易提交中 = false; if (成功) 渲染(); }
  });
}
