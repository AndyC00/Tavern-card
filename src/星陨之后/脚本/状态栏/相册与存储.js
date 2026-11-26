  // ---------- 图片库：原文件保存在本机 IndexedDB ----------
  let 图库;
  const 开库 = () => 图库 ??= new Promise((resolve, reject) => {
    const 请求 = 宿窗.indexedDB.open('星陨之后·相册', 1);
    请求.onupgradeneeded = () => 请求.result.createObjectStore('图');
    请求.onsuccess = () => resolve(请求.result);
    请求.onerror = () => reject(请求.error);
  }).catch(error => { 图库 = undefined; throw error; });
  const 图库操作 = async (模式, 操作) => {
    const db = await 开库();
    return new Promise((resolve, reject) => {
      const 事务 = db.transaction('图', 模式);
      const 请求 = 操作(事务.objectStore('图'));
      事务.oncomplete = () => resolve(请求.result);
      事务.onabort = () => reject(事务.error ?? 请求.error);
    });
  };
  const 图片链接 = 图 => typeof 图 === 'string' ? 图 : 宿窗.URL.createObjectURL(图);
  const 释放图片链接 = (图, 链接) => { if (typeof 图 !== 'string') 宿窗.URL.revokeObjectURL(链接); };
  const 验证图片 = async 文件 => {
    const 链接 = 图片链接(文件);
    try {
      const 图 = new 宿窗.Image();
      图.src = 链接;
      await 图.decode();
    } finally { 释放图片链接(文件, 链接); }
  };

  // 人物头像和基地图标在 IndexedDB 中按类别与名称存储。
  const 头像键 = (名, 类别 = '头像') => JSON.stringify([类别, 名]);
  const 旧头像键 = 键 => {
    const [类别, 名] = JSON.parse(键);
    return 类别 === '头像' ? '星陨头像:' + 名 : '';
  };
  const 头像缓存 = new Map(), 头像读取中 = new Map();
  let 头像订阅序 = 0;
  const 自定义头像 = 键 => {
    const 旧键 = 旧头像键(键);
    return 头像缓存.get(键)?.链接 || (旧键 && 存.取(旧键)) || '';
  };
  const 更新头像缓存 = (键, 文件) => {
    if (!宿主.isConnected) return;
    const 旧 = 头像缓存.get(键);
    if (旧) 释放图片链接(旧.文件, 旧.链接);
    头像缓存.set(键, 文件 ? { 文件, 链接: 图片链接(文件) } : null);
  };
  const 挂头像 = async () => {
    const 时票 = 手机交互状态.票(), 订阅序 = ++头像订阅序;
    const 键列表 = new Set([...根.querySelectorAll('[data-avatar]')].map(el => el.dataset.avatar));
    // 新页面也订阅仍在读取的可见头像；旧页面只填缓存，不携带旧位置或焦点去重绘新页。
    const 结果 = await Promise.all([...键列表].map(键 => {
      if (头像读取中.has(键)) return 头像读取中.get(键);
      if (头像缓存.has(键)) return false;
      头像缓存.set(键, undefined);
      const 请求 = (async () => {
        let 文件;
        try { 文件 = await 图库操作('readonly', 表 => 表.get(JSON.parse(键))); }
        catch (error) { console.warn('[星陨之后·手机] 头像读取失败', error); }
        if (头像缓存.get(键) !== undefined || !宿主.isConnected) return false;
        更新头像缓存(键, 文件);
        return Boolean(文件);
      })().finally(() => 头像读取中.delete(键));
      头像读取中.set(键, 请求);
      return 请求;
    }));
    if (结果.some(Boolean) && 订阅序 === 头像订阅序 && 手机交互状态.有效(时票)) 渲染(true);
  };

  const 相册 = { 图: new Map(), 序: new Map(), 忙: new Set(), 删: '' };
  const 读相册 = async 名 => {
    if (!相册.图.has(名)) {
      const 列 = await 图库操作('readonly', 表 => 表.get(名));
      if (!相册.图.has(名)) 相册.图.set(名, Array.isArray(列) ? 列 : []);
    }
    return 相册.图.get(名);
  };
  const 编辑相册 = async (名, 修改, 时票 = 手机交互状态.票()) => {
    if (相册.忙.has(名)) return;
    相册.忙.add(名);
    try {
      const 列 = [...await 读相册(名)];
      const 序 = await 修改(列);
      if (序 === undefined) return;
      await 图库操作('readwrite', 表 => 表.put(列, 名));
      相册.图.set(名, 列);
      相册.序.set(名, 序);
      相册.删 = '';
      画相册(名, 时票);
    } catch (error) {
      console.warn('[星陨之后·手机] 相册保存失败', error);
      宿窗.toastr?.error?.('相册保存失败，请检查浏览器存储空间。');
    } finally { 相册.忙.delete(名); }
  };
  let 相册预览 = null;
  const 设置相册预览 = 图 => {
    if (相册预览?.图 !== 图) {
      if (相册预览) 释放图片链接(相册预览.图, 相册预览.链接);
      相册预览 = 图 ? { 图, 链接: 图片链接(图) } : null;
    }
    return 相册预览?.链接 || '';
  };

  const 相册卡 = 名 => `<div class="card gal" data-gal="${esc(名)}"><div class="h-title"><span>相册</span><button class="g-add" data-g="${esc(名)}">＋ 添加图片</button></div><div class="g-body"><div class="g-empty">载入中……</div></div></div>`;
  const 画相册 = (名, 时票 = 手机交互状态.票()) => {
    if (!手机交互状态.有效(时票)) return;
    手机交互状态.局部重绘(() => {
    const 卡 = 根.querySelector(`.gal[data-gal="${CSS.escape(名)}"] .g-body`); if (!卡) return;
    const 列 = 相册.图.get(名) || [];
    const i = Math.min(相册.序.get(名) || 0, Math.max(0, 列.length - 1));
    相册.序.set(名, i);
    const 链接 = 设置相册预览(列[i]);
    if (!列.length) { 卡.innerHTML = `<div class="g-frame"><div class="g-empty g-add" data-g="${esc(名)}">还没有图片<br>点这里或右上角“添加图片”上传（可以一次选多张）</div></div>`; return; }
    卡.innerHTML = `<div class="g-controls">
      <div class="g-pager">
        ${列.length > 1 ? `<button class="g-nav l" data-g="${esc(名)}" data-d="-1" aria-label="上一张">‹</button>` : ''}
        <span class="g-count">${i + 1} / ${列.length}</span>
        ${列.length > 1 ? `<button class="g-nav r" data-g="${esc(名)}" data-d="1" aria-label="下一张">›</button>` : ''}
      </div>
      <div class="g-tools"><button class="g-first" data-g="${esc(名)}">设为第一张</button><button class="g-del ${相册.删 === 名 ? 'warn' : ''}" data-g="${esc(名)}">${相册.删 === 名 ? '再点一次确认删除' : '删除这张'}</button></div>
    </div>
    <div class="g-frame"><img class="g-img" data-g="${esc(名)}" src="${esc(链接)}" alt="${esc(名)}的相册图片"></div>`;
    });
  };
  const 挂相册 = () => {
    const el = 根.querySelector('.gal[data-gal]');
    if (!el) { 设置相册预览(); return; }
    const 名 = el.dataset.gal;
    if (相册.图.has(名)) { 画相册(名); return; }
    设置相册预览();
    const 时票 = 手机交互状态.票();
    读相册(名).then(() => 画相册(名, 时票)).catch(() => {
      if (!手机交互状态.有效(时票) || !el.isConnected) return;
      手机交互状态.局部重绘(() => {
        const b = el.querySelector('.g-body');
        if (b) b.innerHTML = '<div class="g-empty">无法读取本地相册。</div>';
      });
    });
  };
  const 翻 = (名, d) => { const 列 = 相册.图.get(名) || []; if (列.length < 2) return; 相册.删 = ''; 相册.序.set(名, ((相册.序.get(名) || 0) + d + 列.length) % 列.length); 画相册(名); };
  const 关闭图片库 = () => {
    设置相册预览();
    for (const 图 of 头像缓存.values()) if (图) 释放图片链接(图.文件, 图.链接);
    头像缓存.clear();
    图库?.then(db => db.close(), () => {});
  };
  const 进度 = (值, 色) => `<div class="meter"><i style="width:${Math.max(0, Math.min(100, num(值)))}%;background:${色}"></i></div>`;

