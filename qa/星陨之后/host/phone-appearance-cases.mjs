import assert from 'node:assert/strict';

export async function 验证女性外貌(page, activate, close, ball) {
  const phone = page.locator('#星陨手机宿主 #phone');
  const body = phone.locator('#body');
  await page.evaluate(() => {
    const s = window.rows.at(-1).variables[0].stat_data;
    const 基本 = { 状态: '同行', 位置: s.世界.当前地点 };
    s.人物.外貌测试员 = { ...基本, 性别: '女', 外在: { 衣着: { 上身: '灰外套' }, 固有外貌: {
      发型: '短发', 发色: '银色', 身高: '166 cm', 五官: '左眉有痣',
    } } };
    s.人物.空白测试员 = { ...基本, 性别: '女' };
    s.人物.未知来客 = { ...基本, 性别: '未知', 外在: { 外貌备注: '发型：长发' } };
    s.人物.男性来客 = { ...基本, 性别: '男', 外在: { 衣着: { 上身: '男性测试外套' } } };
    // 此桥只模拟编辑服务的传输。真实打开、保存与陈旧票据校验由手动编辑.test.mjs覆盖。
    window.星陨数值编辑 = {
      打开(目标, 楼层) {
        if (目标.组 !== '固有外貌') throw Error('Unexpected editor group');
        const 原 = window.rows.at(楼层).variables[0].stat_data.人物[目标.键[0]].外在.固有外貌;
        return { 标题: '固有外貌', 会话: { 目标, 楼层 }, 字段: ['发型', '发色', '身高', '三围', '体重', '肤色', '五官']
          .map(键 => ({ 键, 规则: { 名称: 键, 类型: '文本' }, 当前: 原[键] || '' })) };
      },
      保存({ 目标, 楼层 }, 输入) {
        window.rows.at(楼层).variables[0].stat_data.人物[目标.键[0]].外在.固有外貌 = { ...输入 };
      },
    };
  });
  await activate(ball);
  await activate(phone.locator('#contacts-app'));
  await activate(body.locator('[data-n="外貌测试员"]'));
  const 卡 = body.locator('[data-appearance-person="外貌测试员"]');
  assert.equal(await 卡.locator('dt').count(), 7);
  assert.deepEqual(await 卡.locator('dd').allTextContents(), ['短发', '银色', '166 cm', '未记录', '未记录', '未记录', '左眉有痣']);
  assert.equal(await 卡.getAttribute('title'), '双击编辑');
  const 弹窗 = phone.locator('dialog.xy-stat-editor');
  await activate(卡);
  if (!await 弹窗.isVisible()) await activate(卡);
  await 弹窗.waitFor({ state: 'visible' });
  assert.equal(await 弹窗.getByLabel('发型', { exact: true }).inputValue(), '短发');
  await 弹窗.getByLabel('发型', { exact: true }).fill('及肩卷发');
  await activate(弹窗.getByRole('button', { name: '确定', exact: true }));
  assert.equal(await 卡.locator('[data-appearance-field="发型"]').innerText(), '及肩卷发');
  await close();
  await page.evaluate(() => { window.rows = JSON.parse(JSON.stringify(window.rows)); });
  await activate(ball);
  assert.equal(await 卡.locator('[data-appearance-field="发型"]').innerText(), '及肩卷发');
  assert.match(await body.innerText(), /灰外套/);
  await activate(body.locator('[data-back]'));
  await activate(body.locator('[data-n="空白测试员"]'));
  assert.deepEqual(await body.locator('.appearance-list dd').allTextContents(), Array(7).fill('未记录'));
  await activate(body.locator('[data-back]'));
  await activate(body.locator('[data-n="未知来客"]'));
  assert.equal(await body.locator('[data-appearance-person]').count(), 0);
  await page.evaluate(() => {
    window.rows.at(-1).variables[0].stat_data.人物.未知来客.性别 = '女';
    window.__星陨手机__.渲染();
  });
  assert.equal(await body.locator('[data-appearance-field="发型"]').innerText(), '长发');
  await activate(body.locator('[data-back]'));
  await activate(body.locator('[data-n="男性来客"]'));
  assert.equal(await body.locator('[data-appearance-person]').count(), 0);
  assert.equal(await body.locator('.outfit-list').count(), 0);
  assert.doesNotMatch(await body.innerText(), /男性测试外套|双击编辑/);
  assert.match(await body.innerText(), /忠心/);
  await page.evaluate(() => {
    const 人 = window.rows.at(-1).variables[0].stat_data.人物.外貌测试员;
    人.状态 = '失踪';
    人.已知线索 = '商队传闻，尚未证实';
    人.外在.固有外貌.五官 = '隐藏外貌标记';
  });
  await activate(phone.locator('#display-settings'));
  await phone.locator('[name=safe]').check();
  await activate(phone.locator('.star-prefs [type=submit]'));
  await activate(body.locator('[data-back]'));
  await activate(body.locator('[data-n="外貌测试员"]'));
  assert.match(await body.innerText(), /商队传闻/);
  assert.doesNotMatch(await body.innerText(), /隐藏外貌标记/);
  await activate(body.locator('.spoilers summary'));
  assert.match(await body.innerText(), /隐藏外貌标记/);
  await close();
  console.log('PASS 女性外貌：非固定女性七栏、缺项、编辑保存及JSON重开、未知性别补正、男性隐藏、失踪防剧透');
}
