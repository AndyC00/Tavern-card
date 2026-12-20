import assert from 'node:assert/strict';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const data = `data:image/png;base64,${png.toString('base64')}`;

// 所有网络夹具均留在隔离 Chromium，不连接玩家资料或真实图床。
export async function 安装图片夹具(context) {
  let 放行;
  const 等待 = new Promise(resolve => { 放行 = resolve; });
  const 状态 = { 目录次数: 0, 图片: [], 放行, 版本: 1, 副本请求: [], 副本失败: false };
  await context.route('https://api.github.com/repos/AndyC00/Tavern-card/git/trees/**', async route => {
    状态.目录次数++;
    await 等待;
    if (状态.版本 === 3) { await route.fulfill({ status: 403, json: { message: 'rate limited' } }); return; }
    await route.fulfill({ json: { sha: `test-revision-${状态.版本}`, truncated: false, tree: (状态.版本 === 2
      ? ['人物头像/图库测试/3-更新.webp'] : [
      '人物头像/图库测试/10-休息.png', '人物头像/图库测试/子目录/2-日常.PNG', '人物头像/图库测试/1-坏图.png',
      '人物头像/无图测试/1-坏图.png', '人物头像/迟到测试/1-默认.png',
      ...Array.from({ length: 1000 }, (_, i) => `人物头像/未显示人物${i}/1.png`),
      '人物头像/README.md',
    ]).map(path => ({ type: 'blob', path })) } });
  });
  await context.route('https://raw.githubusercontent.com/AndyC00/Tavern-card/**', async route => {
    const url = decodeURIComponent(route.request().url()); 状态.图片.push(url);
    if (route.request().resourceType() === 'fetch') {
      状态.副本请求.push(url);
      await 状态.等待副本;
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'image/png',
        body: 状态.副本失败 ? Buffer.from('invalid') : png });
    }
    await route.fulfill({ status: url.includes('坏图') ? 404 : 200, contentType: 'image/png', body: url.includes('坏图') ? '' : png });
  });
  return 状态;
}

export async function 验证人物图片(page, 网络) {
  const phone = page.locator('#星陨手机宿主 #phone'), body = phone.locator('#body');
  await page.evaluate(async ({ data }) => {
    const db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('星陨之后·相册', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('图');
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
    await new Promise((resolve, reject) => {
      const t = db.transaction('图', 'readwrite');
      t.objectStore('图').put([data, data + '#second'], '图库测试');
      t.oncomplete = resolve; t.onabort = reject;
    });
    db.close();
    const s = window.rows.at(-1).variables[0].stat_data;
    for (const 名 of ['图库测试', '无图测试', '迟到测试']) s.人物[名] = { 性别: '男', 状态: '同行', 身份: '图片验证' };
    window.__星陨手机__.渲染();
  }, { data });
  await phone.locator('#contacts-app').click();
  await body.locator('[data-n="图库测试"]').click();
  const gallery = body.locator('.gal'), image = gallery.locator('.g-img');
  const 设为头像 = gallery.getByRole('button', { name: '设为头像', exact: true });
  const 头像地址 = () => body.locator('.who .av').evaluate(el => el.style.backgroundImage);
  const 等待头像更新 = 旧地址 => page.waitForFunction(旧 => {
    const 地址 = document.getElementById('星陨手机宿主').shadowRoot.querySelector('.who .av').style.backgroundImage;
    return 地址.includes('blob:') && 地址 !== 旧;
  }, 旧地址);
  const 设为新头像 = async () => {
    const 旧 = await 头像地址();
    await 设为头像.click();
    await 等待头像更新(旧);
  };
  await gallery.getByText('1 / 2', { exact: true }).waitFor();
  await image.click();
  await gallery.getByText('2 / 2', { exact: true }).waitFor();
  网络.放行();
  await gallery.getByText('4 / 4', { exact: true }).waitFor();
  assert.ok((await image.getAttribute('src')).endsWith('#second'), '远程返回不能覆盖玩家已翻到的本地图');
  assert.equal(网络.目录次数, 1);
  assert.ok(!网络.图片.some(x => x.includes('未显示人物')), '目录数量不应导致全量下载');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), gallery.locator('.g-add').click()]);
  await chooser.setFiles({ name: 'local.png', mimeType: 'image/png', buffer: png });
  await gallery.getByText('5 / 5', { exact: true }).waitFor();
  await 设为新头像();
  assert.equal(await gallery.locator('.g-count').innerText(), '5 / 5');
  assert.equal(网络.副本请求.length, 0, '本地照片设为头像无需联网');
  const 本地头像 = await 头像地址();
  await gallery.getByRole('button', { name: '设为本地首张' }).click();
  await gallery.getByText('3 / 5', { exact: true }).waitFor();
  await gallery.getByRole('button', { name: '删除这张', exact: true }).click();
  await gallery.getByRole('button', { name: '再点一次确认删除', exact: true }).click();
  await gallery.getByText('3 / 4', { exact: true }).waitFor();
  assert.equal(await 头像地址(), 本地头像, '删除相册原图不会删除独立头像');
  await 设为头像.click();
  await page.waitForFunction(() => document.getElementById('星陨手机宿主').shadowRoot.querySelector('.who .av').style.backgroundImage.includes('data:'));
  await gallery.getByRole('button', { name: '上一张' }).click();
  await gallery.getByRole('button', { name: '上一张' }).click();
  await page.waitForFunction(() => document.getElementById('星陨手机宿主').shadowRoot.querySelector('.g-img')?.src.includes('/2-'));
  assert.equal(await gallery.locator('.g-del, .g-first').count(), 0, '远程照片不能编辑');
  await image.evaluate(el => {
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [new Touch({ identifier: 1, target: el, clientX: 180 })] }));
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [new Touch({ identifier: 1, target: el, clientX: 80 })] }));
  });
  await gallery.getByText('2 / 4', { exact: true }).waitFor();
  await page.waitForFunction(() => document.getElementById('星陨手机宿主').shadowRoot.querySelector('.g-img')?.src.includes('/10-'));
  assert.equal(await body.locator('.who .av').evaluate(el => el.classList.contains('img')), true);
  网络.副本失败 = true;
  await 设为头像.click();
  await 设为头像.waitFor();
  assert.ok((await 头像地址()).includes('data:'), '无法解码远程副本时保留原头像');
  网络.副本失败 = false;
  await 设为新头像();
  assert.ok(网络.副本请求.at(-1).endsWith('/图库测试/10-休息.png'), '以点击时显示的第二张远程图为准');
  assert.equal(await gallery.locator('.g-count').innerText(), '2 / 4');
  const 远程头像 = await 头像地址();
  const [avatarChooser] = await Promise.all([page.waitForEvent('filechooser'), body.locator('.who .av-edit').click()]);
  await avatarChooser.setFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: png });
  await 等待头像更新(远程头像);
  await body.locator('.av-view').click();
  await page.locator('#星陨手机宿主 #image-dialog[open]').waitFor();
  await page.locator('#星陨手机宿主 #image-close').click();
  await body.locator('[data-back]').click();
  await body.locator('[data-n="无图测试"]').click();
  await gallery.getByText('还没有图片', { exact: false }).waitFor();
  assert.equal(await image.count(), 0);
  assert.equal(await 设为头像.count(), 0);
  await body.locator('[data-back]').click();
  await body.locator('[data-n="迟到测试"]').click();
  await phone.locator('#base-app').click();
  await body.getByText('青竹', { exact: false }).first().waitFor();
  await body.locator('.gal').waitFor({ state: 'detached' });
  assert.equal(网络.目录次数, 1, '切换人物不得再次查询目录');
  const stored = await page.evaluate(() => new Promise(resolve => {
    const r = indexedDB.open('星陨之后·相册', 1);
    r.onsuccess = () => { const t = r.result.transaction('图'); const q = t.objectStore('图').get('图库测试');
      q.onsuccess = () => { resolve(q.result); r.result.close(); }; };
  }));
  assert.deepEqual(stored, [data, data + '#second'], '编辑只写本地数组，远程图片不进入数据库');
  const 重载 = async () => {
    await page.evaluate(() => {
      document.querySelector('iframe[src="/phone"]').remove();
      const frame = document.createElement('iframe'); frame.src = '/phone'; document.body.append(frame);
    });
    await page.locator('#星陨手机宿主 #ball').click();
    await phone.locator('#contacts-app').click();
    await body.locator('[data-n="图库测试"]').click();
  };
  网络.版本 = 2;
  await 重载();
  await gallery.getByText('1 / 3', { exact: true }).waitFor();
  await page.waitForFunction(() => document.getElementById('星陨手机宿主').shadowRoot.querySelector('.g-img')?.src.includes('/3-'));
  await page.waitForFunction(() => document.getElementById('星陨手机宿主').shadowRoot.querySelector('.who .av').style.backgroundImage.includes('blob:'));
  assert.equal(网络.目录次数, 2, '新脚本实例重新发现仓库增删后的图片');
  // 副本未返回时翻到本地图，最后保存的必须仍是点击时的 GitHub 照片。
  const 旧头像 = await 头像地址();
  let 放行副本;
  网络.等待副本 = new Promise(resolve => { 放行副本 = resolve; });
  await Promise.all([page.waitForRequest(r => r.resourceType() === 'fetch' && r.url().includes('/3-')), 设为头像.click()]);
  await gallery.getByRole('button', { name: '下一张' }).click();
  await gallery.getByText('2 / 3', { exact: true }).waitFor();
  放行副本();
  await 等待头像更新(旧头像);
  assert.equal(await gallery.locator('.g-count').innerText(), '2 / 3');
  网络.版本 = 3;
  await phone.locator('#base-app').click();
  await 重载();
  await gallery.getByText('1 / 2', { exact: true }).waitFor();
  await page.waitForFunction(() => document.getElementById('星陨手机宿主').shadowRoot.querySelector('.g-img')?.src.startsWith('data:'));
  assert.equal(网络.目录次数, 3);
  await page.waitForFunction(() => document.getElementById('星陨手机宿主').shadowRoot.querySelector('.who .av').style.backgroundImage.includes('blob:'));
  await body.locator('.av-view').click();
  await page.locator('#星陨手机宿主 #image-dialog[open] img').evaluate(el => el.decode());
  await page.locator('#星陨手机宿主 #image-close').click();
  await phone.locator('#base-app').click();
  console.log('PASS dynamic phone images: shared directory, natural order, failed images, local edits, avatar override, navigation, updated/rejected directory after reload');
}
