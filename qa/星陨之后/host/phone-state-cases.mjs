import assert from 'node:assert/strict';

export async function 验证身体计数同步(page, activate, close, ball) {
  const phone = page.locator('#星陨手机宿主 #phone');
  const body = phone.locator('#body');
  const 项目 = ['口腔', '阴道', '肛门', '无保护内射'];
  const 读计数 = () => body.locator('.counts .cnt[data-phone-action] b').allTextContents();
  const 等计数 = async 值 => {
    await page.waitForFunction(值 => {
      const 根 = document.getElementById('星陨手机宿主').shadowRoot;
      return JSON.stringify([...根.querySelectorAll('.counts .cnt[data-phone-action] b')].map(el => el.textContent)) === JSON.stringify(值);
    }, 值.map(String));
    assert.deepEqual(await 读计数(), 值.map(String));
  };
  await page.evaluate(() => {
    window.rows.at(-1).variables[0].stat_data.人物.苏婉 = {
      性别: '女', 状态: '同行', 身体记录: { 口腔: 0, 阴道: 2, 肛门: 3, 无保护内射: 4 },
    };
  });
  await activate(ball);
  await activate(phone.locator('#family-app'));
  await activate(phone.locator('#contact-strip [data-n="苏婉"]'));
  await 等计数([0, 2, 3, 4]);
  const bars = await phone.evaluate(el => {
    const style = selector => getComputedStyle(el.querySelector(selector), '::-webkit-scrollbar');
    return [style('#body').width, style('#contact-strip').height];
  });
  assert.deepEqual(bars, ['4px', '4px'], '手机滚动条不受正文样式影响');
  await phone.locator('#display-settings svg').waitFor();
  await body.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
  await phone.screenshot({ path: `qa-local/finish-family-${page.viewportSize().width}.png` });
  const 修为行 = body.locator('[data-phone-action="cultivation"]');
  assert.equal(await 修为行.locator('.cultivation-tier').textContent(), '未觉醒');
  assert.equal(await 修为行.locator('.hearts').count(), 0);
  assert.equal(await 修为行.locator('.meter i').evaluate(el => el.style.width), '0%');
  assert.match(await 修为行.innerText(), /觉醒进度.*0%/s);
  await page.evaluate(() => {
    window.rows.at(-1).variables[0].stat_data.人物.苏婉.实力 = { 阶位: 0, 修炼进度: 98.5 };
  });
  await 修为行.getByText('98.5%', { exact: false }).waitFor();
  assert.equal(await 修为行.locator('.meter i').evaluate(el => el.style.width), '98.5%');
  await page.evaluate(() => {
    window.rows.at(-1).variables[0].stat_data.人物.苏婉.实力 = { 阶位: 1, 修炼进度: 4.5,
      主异能: { 名称: '火', 品级: 'F' } };
  });
  await 修为行.getByText('修炼进度', { exact: true }).waitFor();
  await 修为行.getByText('4.5%', { exact: false }).waitFor();
  assert.equal(await 修为行.locator('.cultivation-tier').textContent(), '1 阶');
  assert.equal(await 修为行.locator('.meter i').evaluate(el => el.style.width), '4.5%');
  const 布局 = await 修为行.evaluate(el => {
    const 卡 = el.getBoundingClientRect(), 阶 = el.querySelector('.cultivation-tier').getBoundingClientRect();
    const 条 = el.querySelector('.meter').getBoundingClientRect();
    return { 先后: 阶.bottom <= 条.top, 不溢出: 条.left >= 卡.left && 条.right <= 卡.right };
  });
  assert.deepEqual(布局, { 先后: true, 不溢出: true });
  await 修为行.screenshot({ path: `qa-local/cultivation-card-${page.viewportSize().width}.png` });
  const 最近 = body.locator('[data-phone-action="recent"]');
  assert.match(await 最近.textContent(), /最近一次.*暂无记录/s);
  const 新记录 = '时间　第 8 天 22:35\n对象　陈明 <img src=x onerror=alert(1)>\n地点　二楼主卧';
  await page.evaluate(记录 => { window.rows.at(-1).variables[0].stat_data.人物.苏婉.身体记录.最近 = 记录; }, 新记录);
  await 最近.getByText('对象　陈明', { exact: false }).waitFor();
  assert.match(await 最近.innerText(), /时间　第 8 天 22:35\n对象　陈明.*\n地点　二楼主卧/s);
  assert.equal(await 最近.locator('img').count(), 0, '最近记录必须转义');
  await page.evaluate(() => { window.rows.at(-1).variables[0].stat_data.人物.苏婉.身体记录.最近 = '旧档自由格式的最近记录'; });
  await 最近.getByText('旧档自由格式的最近记录', { exact: false }).waitFor();

  // MVU 的结束事件发生在楼层写回之前；写回后的宿主事件应补上这次刷新。
  for (const [延迟, 事件, 值] of [
    [5, 'message-updated', [1, 2, 3, 4]],
    [150, 'message-rendered', [2, 5, 6, 7]],
    [500, 'message-updated', [3, 8, 9, 10]],
  ]) {
    await page.evaluate(async ({ 延迟, 事件, 项目, 值 }) => {
      for (const f of window.__phoneEvents['mvu-ended']) f();
      await new Promise(resolve => setTimeout(resolve, 延迟));
      Object.assign(window.rows.at(-1).variables[0].stat_data.人物.苏婉.身体记录, Object.fromEntries(项目.map((k, i) => [k, 值[i]])));
      for (const f of window.__phoneEvents[事件]) f(window.rows.length - 1);
    }, { 延迟, 事件, 项目, 值 });
    await 等计数(值);
  }

  // 丢失写回事件时仍能读到同楼新值，状态未变时保留现有 DOM。
  await page.evaluate(() => {
    const 根 = document.getElementById('星陨手机宿主').shadowRoot;
    window.__countNode = 根.querySelector('.counts');
  });
  await page.waitForTimeout(2200);
  assert.equal(await page.evaluate(() => window.__countNode.isConnected), true, '无变化的定时检查不能重绘');
  await page.evaluate(() => { window.rows.at(-1).variables[0].stat_data.人物.苏婉.身体记录.口腔 = 11; });
  await 等计数([11, 8, 9, 10]);
  assert.match(await 修为行.innerText(), /修炼进度.*4.5%/s);

  await close();
  const 收起读取 = await page.evaluate(() => window.__phoneReads);
  await page.waitForTimeout(2200);
  assert.equal(await page.evaluate(() => window.__phoneReads), 收起读取, '手机关闭时停止读取');
  await page.evaluate(() => { window.rows = JSON.parse(JSON.stringify(window.rows)); });
  await activate(ball);
  await 等计数([11, 8, 9, 10]);
  assert.match(await 最近.textContent(), /旧档自由格式的最近记录/);

  // 通讯录中的新女性使用同一读数与刷新链路，不能只验证固定家人。
  await page.evaluate(() => {
    const s = window.rows.at(-1).variables[0].stat_data;
    s.人物.林晓雨 = { 性别: '女', 年龄: 26, 状态: '同行', 位置: s.世界.当前地点,
      身体记录: { 口腔: 0, 阴道: 0, 肛门: 0, 无保护内射: 0, 最近: '' } };
  });
  await activate(phone.locator('#contacts-app'));
  await activate(body.locator('[data-n="林晓雨"]'));
  await 等计数([0, 0, 0, 0]);
  assert.match(await 最近.textContent(), /暂无记录/);
  const NPC最近 = '时间　第 8 天 22:35\n对象　陈明\n地点　甲地';
  await page.evaluate(async 最近 => {
    Object.assign(window.rows.at(-1).variables[0].stat_data.人物.林晓雨.身体记录,
      { 口腔: 1, 阴道: 1, 肛门: 1, 无保护内射: 1, 最近 });
    for (const f of window.__phoneEvents['message-updated']) await f(window.rows.length - 1);
  }, NPC最近);
  await 等计数([1, 1, 1, 1]);
  assert.equal((await 最近.innerText()).replace('最近一次', '').trim(), NPC最近);
  await close();
  await page.evaluate(() => { window.rows = JSON.parse(JSON.stringify(window.rows)); });
  await activate(ball);
  await 等计数([1, 1, 1, 1]);
  assert.equal((await 最近.innerText()).replace('最近一次', '').trim(), NPC最近);
  await page.evaluate(() => window.__星陨手机__.销毁());
  const 销毁读取 = await page.evaluate(() => window.__phoneReads);
  await page.waitForTimeout(2200);
  assert.equal(await page.evaluate(() => window.__phoneReads), 销毁读取, '销毁后停止读取');
  assert.equal(await page.evaluate(() => Object.values(window.__phoneEvents).every(项 => 项.size === 0)), true, '销毁后解绑事件');
  console.log('PASS 身体计数：固定与新女性NPC四项及最近记录、延迟写回、丢失事件、无变化不重绘、关闭/销毁、JSON重开');
}
