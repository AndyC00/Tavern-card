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
  const 图片版本 = 名 => NPC身份版本(读() || {}, 名);
  const 头像键 = (名, 类别 = '头像') => JSON.stringify(类别 === '头像' ? NPC图片存储键(读() || {}, SillyTavern.getCurrentChatId(), 名, 类别) : [类别, 名]);
  const 相册库键 = 名 => 图片版本(名) ? NPC图片存储键(读(), SillyTavern.getCurrentChatId(), 名, '相册') : 名;
  const 可用远程图片 = 名 => 图片版本(名) ? [] : 人物图片.获取人物图片(名);
  const 旧头像键 = 键 => {
    if (JSON.parse(键).length > 2) return '';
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
        const [类别, 名] = JSON.parse(键);
        if (类别 === '头像' && 头像键(名) !== 键) return false;
        if (头像缓存.get(键) !== undefined || !宿主.isConnected) return false;
        更新头像缓存(键, 文件);
        return Boolean(文件);
      })().finally(() => 头像读取中.delete(键));
      头像读取中.set(键, 请求);
      return 请求;
    }));
    if (结果.some(Boolean) && 订阅序 === 头像订阅序 && 手机交互状态.有效(时票)) 渲染(true);
  };

  const 远程头像 = new Map();
  let 头像观察;
  const 挂远程头像 = () => {
    头像观察?.disconnect();
    const 时票 = 手机交互状态.票();
    头像观察 = new 宿窗.IntersectionObserver(项们 => {
      for (const 项 of 项们) {
        if (!项.isIntersecting) continue;
        头像观察.unobserve(项.target);
        const 键 = 项.target.dataset.avatar, [类别, 名] = JSON.parse(键);
        if (类别 !== '头像' || 图片版本(名) || 自定义头像(键) || 远程头像.has(名)) continue;
        人物图片.获取默认头像(名).then(链接 => {
          if (!链接 || !宿主.isConnected || 图片版本(名)) return;
          远程头像.set(名, 链接);
          if (!自定义头像(键) && 手机交互状态.有效(时票) && !项.target.classList.contains('img')) 渲染(true);
        });
      }
    });
    for (const el of 根.querySelectorAll('[data-avatar]')) 头像观察.observe(el);
  };

  const 相册 = { 图: new Map(), 展示: new Map(), 序: new Map(), 选: new Map(), 操作: new Set(), 画序: new Map(), 忙: new Set(), 删: '', 删图: undefined };
  const 相册身份 = new Map();
  const 核对相册身份 = 名 => {
    const 键 = JSON.stringify(相册库键(名));
    if (相册身份.has(名) && 相册身份.get(名) !== 键) {
      for (const 表 of [相册.图, 相册.展示, 相册.序, 相册.选, 相册.操作, 相册.画序]) 表.delete(名);
    }
    相册身份.set(名, 键);
    return 键;
  };
  const 相册列表 = 名 => { 核对相册身份(名); return [
    ...可用远程图片(名),
    ...(相册.图.get(名) || []).map((图片, 本地序号) => ({ 来源: 'local', 图片, 本地序号 })),
  ]; };
  const 图片身份 = 图 => 图.来源 === 'github' ? 图.链接 : 图.图片;
  // 点击目标以实际已绘制的列表为准，目录刚返回时不能让旧页码指向另一张图。
  const 当前相册图 = 名 => (相册.展示.get(名) || [])[相册.序.get(名) || 0];
  const 读相册 = async 名 => {
    const 身份 = 核对相册身份(名);
    if (!相册.图.has(名)) {
      const 列 = await 图库操作('readonly', 表 => 表.get(相册库键(名)));
      if (JSON.stringify(相册库键(名)) !== 身份) return [];
      if (!相册.图.has(名)) 相册.图.set(名, Array.isArray(列) ? 列 : []);
    }
    return 相册.图.get(名);
  };
  const 编辑相册 = async (名, 修改, 时票 = 手机交互状态.票()) => {
    const 库键 = 相册库键(名), 身份 = JSON.stringify(库键);
    if (相册.忙.has(名)) return;
    相册.操作.add(名);
    相册.忙.add(名);
    try {
      const 列 = [...await 读相册(名)];
      const 序 = await 修改(列);
      if (序 === undefined) return;
      if (JSON.stringify(相册库键(名)) !== 身份) return;
      await 图库操作('readwrite', 表 => 表.put(列, 库键));
      if (JSON.stringify(相册库键(名)) !== 身份) return;
      相册.图.set(名, 列);
      if (列.length) 相册.选.set(名, 列[序]);
      else 相册.选.delete(名);
      相册.序.set(名, 可用远程图片(名).length + 序);
      相册.删 = '';
      相册.删图 = undefined;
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
  const 画相册 = (名, 时票 = 手机交互状态.票(), 方向 = 1) => {
    if (!手机交互状态.有效(时票)) return;
    const 画序 = (相册.画序.get(名) || 0) + 1;
    相册.画序.set(名, 画序);
    手机交互状态.局部重绘(() => {
    const 卡 = 根.querySelector(`.gal[data-gal="${CSS.escape(名)}"] .g-body`); if (!卡) return;
    const 列 = 相册列表(名), 已选 = 列.findIndex(图 => 图片身份(图) === 相册.选.get(名));
    相册.展示.set(名, 列);
    const i = 已选 >= 0 ? 已选 : Math.min(相册.序.get(名) || 0, Math.max(0, 列.length - 1));
    相册.序.set(名, i);
    const 图 = 列[i];
    if (图) 相册.选.set(名, 图片身份(图));
    const 已就绪 = 图 && (图.来源 === 'local' || 人物图片.已加载(图));
    const 链接 = 设置相册预览(已就绪 ? (图.来源 === 'local' ? 图.图片 : 图.链接) : undefined);
    if (!列.length) { 卡.innerHTML = `<div class="g-frame"><div class="g-empty g-add" data-g="${esc(名)}">还没有图片<br>点这里或右上角“添加图片”上传（可以一次选多张）</div></div>`; return; }
    卡.innerHTML = `<div class="g-controls">
      <div class="g-pager">
        ${列.length > 1 ? `<button class="g-nav l" data-g="${esc(名)}" data-d="-1" aria-label="上一张">‹</button>` : ''}
        <span class="g-count">${i + 1} / ${列.length}</span>
        ${列.length > 1 ? `<button class="g-nav r" data-g="${esc(名)}" data-d="1" aria-label="下一张">›</button>` : ''}
      </div>
      <div class="g-tools">
        ${已就绪 ? `<button type="button" class="g-avatar" data-g="${esc(名)}">设为头像</button>` : ''}
        ${图.来源 === 'local' ? `<button class="g-first" data-g="${esc(名)}">设为本地首张</button><button class="g-del ${相册.删 === 名 && 相册.删图 === 图.图片 ? 'warn' : ''}" data-g="${esc(名)}">${相册.删 === 名 && 相册.删图 === 图.图片 ? '再点一次确认删除' : '删除这张'}</button>` : ''}
      </div>
    </div>
    <div class="g-frame">${已就绪 ? `<img class="g-img" data-g="${esc(名)}" src="${esc(链接)}" alt="${esc(名)}的相册图片">` : '<div class="g-empty">载入中……</div>'}</div>`;
    if (!已就绪) 人物图片.加载远程图片(图).then(成功 => {
      if (!手机交互状态.有效(时票) || 相册.画序.get(名) !== 画序) return;
      if (!成功) {
        const 新列 = 相册列表(名);
        const 下一序 = 新列.length ? (i + (方向 < 0 ? -1 : 0) + 新列.length) % 新列.length : 0;
        相册.序.set(名, 下一序);
        相册.选.delete(名);
      }
      画相册(名, 时票, 方向);
    });
    });
  };
  const 挂相册 = () => {
    const el = 根.querySelector('.gal[data-gal]');
    if (!el) { 设置相册预览(); return; }
    const 名 = el.dataset.gal;
    const 时票 = 手机交互状态.票();
    const 本地 = 相册.图.has(名) ? (画相册(名), Promise.resolve()) : 读相册(名).then(() => 画相册(名, 时票)).catch(() => {
      if (!手机交互状态.有效(时票) || !el.isConnected) return;
      手机交互状态.局部重绘(() => {
        const b = el.querySelector('.g-body');
        if (b) b.innerHTML = '<div class="g-empty">无法读取本地相册。</div>';
      });
    });
    人物图片.读取图片目录().then(async () => {
      const 首图 = 可用远程图片(名)[0];
      if (!首图) return;
      await 本地;
      if (!手机交互状态.有效(时票)) return;
      // 本地图片已经可看时，等远程首图解码完成再切换，期间保留玩家操作。
      const 链接 = await 人物图片.获取默认头像(名);
      if (!手机交互状态.有效(时票)) return;
      if (链接 && !相册.操作.has(名)) 相册.选.set(名, 链接);
      画相册(名, 时票);
    });
  };
  const 翻 = (名, d) => {
    相册.操作.add(名);
    const 列 = 相册列表(名); if (列.length < 2) return;
    相册.删 = ''; 相册.删图 = undefined;
    const 当前序 = 列.findIndex(图 => 图片身份(图) === 相册.选.get(名));
    const i = ((当前序 >= 0 ? 当前序 : 相册.序.get(名) || 0) + d + 列.length) % 列.length;
    相册.选.set(名, 图片身份(列[i])); 相册.序.set(名, i);
    画相册(名, 手机交互状态.票(), d);
  };
  const 关闭图片库 = () => {
    头像观察?.disconnect();
    人物图片.销毁(); 远程头像.clear();
    设置相册预览();
    for (const 图 of 头像缓存.values()) if (图) 释放图片链接(图.文件, 图.链接);
    头像缓存.clear();
    相册身份.clear();
    for (const 项 of [相册.图, 相册.展示, 相册.序, 相册.选, 相册.操作, 相册.画序]) 项.clear();
    图库?.then(db => db.close(), () => {});
  };
  const 解除NPC图片 = 名 => {
    头像订阅序++;
    for (const [键, 图] of 头像缓存) if (JSON.parse(键)[1] === 名) {
      if (图) 释放图片链接(图.文件, 图.链接);
      头像缓存.delete(键);
    }
    远程头像.delete(名);
    for (const 表 of [相册.图, 相册.展示, 相册.序, 相册.选, 相册.操作, 相册.画序]) 表.delete(名);
    设置相册预览();
  };
  const 进度 = (值, 色) => `<div class="meter"><i style="width:${Math.max(0, Math.min(100, num(值)))}%;background:${色}"></i></div>`;

