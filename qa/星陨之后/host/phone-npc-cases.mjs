import assert from 'node:assert/strict';

export async function 验证NPC删除(page, activate, close, ball) {
  const phone = page.locator('#星陨手机宿主 #phone');
  const dialog = phone.locator('#npc-delete-dialog');
  const submit = dialog.locator('button[type="submit"]');
  await page.evaluate(async () => {
    const s = window.rows.at(-1).variables[0].stat_data;
    s.人物.清理测试员 = { 性别: '女', 年龄: 26, 状态: '同行', 位置: s.世界.当前地点, 身体记录: { 口腔: 7 }, 身份: '旧身份' };
    s.人物.苏婉 ??= { 性别: '女', 状态: '同行' };
    s.人物.苏婉.情感 ??= {};
    s.人物.苏婉.情感.心上人 = { 清理测试员: { 爱意: 22 } };
    s.通讯 ??= {}; s.通讯.联系人 ??= {}; s.通讯.联系人.清理测试员 = {};
    s.委托 ??= {}; s.委托.阻塞任务 = { 发布者: '清理测试员', 状态: '进行中' };
    window.__npcDB = { table: { uid: 'sheet_xy_women', name: '女性角色表', content: [['row_id', '姓名', '别称'], [17, '清理测试员', '清理员']] } };
    window.__npcDBRefresh = 0;
    window.AutoCardUpdaterAPI = {
      exportTableAsJson: () => structuredClone(window.__npcDB),
      getTableHistoryContext: () => ({ chatId: 'phone-regression', isolationKey: '' }),
      deleteRow: async (name, i) => { assertName(name); window.__npcDB.table.content.splice(i, 1); return true; },
      refreshDataAndWorldbook: async () => { window.__npcDBRefresh++; return true; },
    };
    function assertName(name) { if (name !== '女性角色表') throw Error('unexpected table'); }
    const 图片 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('星陨之后·相册', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('图');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result, tx = db.transaction('图', 'readwrite'), store = tx.objectStore('图');
        store.put(图片, ['头像', '清理测试员']); store.put([图片], '清理测试员');
        tx.oncomplete = () => { db.close(); resolve(); }; tx.onerror = () => reject(tx.error);
      };
    });
  });
  await activate(ball);
  await activate(phone.locator('#contacts-app'));
  await activate(phone.locator('[data-n="清理测试员"]'));
  await phone.locator('.who .av.img').waitFor();
  await activate(phone.locator('[data-npc-delete="清理测试员"]'));
  assert.match(await dialog.innerText(), /阻塞任务/);
  assert.equal(await submit.isDisabled(), true);
  await activate(dialog.locator('#npc-delete-cancel'));
  await page.evaluate(() => { delete window.rows.at(-1).variables[0].stat_data.委托.阻塞任务; });
  // 确认期间发生状态变化应拒绝旧票据。
  await activate(phone.locator('[data-npc-delete="清理测试员"]'));
  await page.evaluate(() => { window.rows.at(-1).variables[0].stat_data.人物.清理测试员.身份 = '旧身份已更新'; });
  await activate(submit);
  assert.match(await dialog.innerText(), /当前存档或人物已变化/);
  await activate(dialog.locator('#npc-delete-cancel'));
  // 本地写回失败时不执行数据库删除，聊天年龄登记恢复。
  await page.evaluate(() => { window.__chatVariables = { '星陨之后·已确认年龄': { 清理测试员: 26 } }; });
  await activate(phone.locator('[data-npc-delete="清理测试员"]'));
  await page.evaluate(() => { window.__rejectNPCMessageWrite = true; });
  await activate(submit);
  await dialog.getByText('删除未完成。', { exact: false }).waitFor();
  assert.equal(await page.evaluate(() => window.__chatVariables['星陨之后·已确认年龄'].清理测试员), 26);
  assert.equal(await page.evaluate(() => window.__npcDB.table.content.length), 2);
  await page.evaluate(() => { window.__rejectNPCMessageWrite = false; });
  await activate(dialog.locator('#npc-delete-cancel'));
  await activate(phone.locator('[data-npc-delete="清理测试员"]'));
  await activate(submit);
  await submit.getByText('关闭', { exact: true }).waitFor();
  assert.match(await dialog.innerText(), /数据库档案已清理/);
  const result = await page.evaluate(() => ({ s: window.rows.at(-1).variables[0].stat_data, db: window.__npcDB, refresh: window.__npcDBRefresh }));
  assert.equal(result.s.人物.清理测试员, undefined);
  assert.equal(result.s.人物.苏婉.情感.心上人.清理测试员, undefined);
  assert.equal(result.s.通讯.联系人.清理测试员, undefined);
  assert.equal(result.db.table.content.length, 1);
  assert.equal(result.refresh, 1);
  await activate(submit);
  await close();
  await page.evaluate(() => {
    const s = window.rows.at(-1).variables[0].stat_data;
    s.人物.清理测试员 = { 性别: '女', 年龄: 21, 状态: '同行', 位置: s.世界.当前地点, 身份: '新身份' };
    window.rows = JSON.parse(JSON.stringify(window.rows));
  });
  await activate(ball);
  await activate(phone.locator('[data-n="清理测试员"]'));
  assert.match(await phone.locator('#body').innerText(), /新身份/);
  assert.equal(await phone.locator('.g-img').count(), 0);
  assert.equal(await phone.locator('.who .av.img').count(), 0);
  await phone.getByText('还没有图片', { exact: false }).waitFor();
  assert.deepEqual(await phone.locator('.counts .cnt[data-phone-action] b').allTextContents(), ['0', '0', '0', '0']);
  // 未安装插件时本地删除仍成功，必须向玩家提示数据库状态。
  await page.evaluate(() => { delete window.AutoCardUpdaterAPI; });
  await activate(phone.locator('[data-npc-delete="清理测试员"]'));
  await activate(submit);
  await submit.getByText('关闭', { exact: true }).waitFor();
  assert.match(await dialog.innerText(), /数据库未启用或接口不兼容/);
  await activate(submit);
  await close();
  console.log('PASS NPC删除：委托阻塞、数据库删行与刷新、关系清理、JSON重开同名新人、零旧累计及空相册、插件缺失提示');
}
