  选('#body').addEventListener('click', event => {
    const 按钮 = event.target.closest('[data-facility-staff]');
    if (!按钮 || 按钮.disabled || 当前 !== '基地' || !基地派工) return;
    const { 票据, 名称 } = 基地派工;
    try {
      const 服务 = globalThis[数值编辑服务名];
      if (!服务?.调设施人手) throw Error('派工服务正在初始化，请稍后重试。');
      服务.调设施人手(票据, 名称, 按钮.dataset.facilityStaff, Number(按钮.dataset.staffDelta));
    } catch (error) {
      宿窗.toastr?.warning?.(error?.message || '派工失败，请重试。');
    }
    渲染();
  });

  // 头像原图查看器。
  const 原图弹窗 = 选('#image-dialog'), 原图区域 = 选('#image-pan');
  const 原图元素 = 原图区域.querySelector('img'), 原图尺寸 = 选('#image-size');
  let 正在查看;
  const 清空原图 = () => {
    if (!正在查看) return;
    释放图片链接(正在查看, 原图元素.src);
    原图元素.removeAttribute('src');
    正在查看 = undefined;
  };
  const 关闭原图 = () => {
    if (原图弹窗.open) 原图弹窗.close();
    清空原图();
  };
  const 查看原图 = (图, 描述) => {
    if (!图) return;
    清空原图();
    正在查看 = 图;
    原图元素.src = 图片链接(图);
    原图元素.alt = 描述;
    原图区域.classList.remove('original');
    原图尺寸.textContent = '原始尺寸';
    if (!原图弹窗.open) 原图弹窗.showModal();
    原图区域.scrollTo(0, 0);
  };
  选('#image-close').addEventListener('click', 关闭原图);
  原图弹窗.addEventListener('close', () => { if (!原图弹窗.open) 清空原图(); });
  原图尺寸.addEventListener('click', () => {
    const 原始 = 原图区域.classList.toggle('original');
    原图尺寸.textContent = 原始 ? '适应窗口' : '原始尺寸';
    原图区域.scrollTo(0, 0);
  });

  const 选图 = document.createElement('input'); 选图.type = 'file'; 选图.accept = 'image/*'; 选图.style.display = 'none'; 根.appendChild(选图);
  let 换谁 = '', 换图票;
  const 头像忙 = new Set();
  const 保存头像 = async (键, 图, 时票) => {
    if (头像忙.has(键)) return;
    头像忙.add(键);
    const 库键 = JSON.parse(键), [类别] = 库键;
    try {
      let 文件 = 图.图片;
      if (图.来源 === 'github') {
        try {
          文件 = await 人物图片.取头像副本(图);
          await 验证图片(文件);
        } catch { return; }
      } else await 验证图片(文件);
      if (!宿主.isConnected) return;
      if (类别 === '头像' && 头像键(库键[1]) !== 键) return;
      await 图库操作('readwrite', 表 => 表.put(文件, 库键));
      if (类别 === '头像' && 头像键(库键[1]) !== 键) return;
      更新头像缓存(键, 文件);
      if (手机交互状态.有效(时票)) {
        渲染(true);
        return true;
      }
    } catch (error) {
      console.warn(`[星陨之后·手机] ${类别}保存失败`, error);
      宿窗.toastr?.error?.(`${类别}保存失败，请检查图片格式和浏览器存储空间。`);
    } finally { 头像忙.delete(键); }
  };
  选图.addEventListener('change', () => {
    const 文件 = 选图.files?.[0];
    选图.value = '';
    if (文件 && 换谁 && 换图票) void 保存头像(换谁, { 来源: 'local', 图片: 文件 }, 换图票);
  });
  // 相册事件
  const 选相册 = document.createElement('input'); 选相册.type = 'file'; 选相册.accept = 'image/*'; 选相册.multiple = true; 选相册.style.display = 'none'; 根.appendChild(选相册);
  let 加给谁 = '', 加图票;
  选相册.addEventListener('change', async () => {
    const fs = [...(选相册.files || [])]; 选相册.value = ''; if (!fs.length || !加给谁) return;
    await 编辑相册(加给谁, async 列 => {
      const 原数量 = 列.length;
      let 失败 = 0;
      for (const 文件 of fs) {
        try { await 验证图片(文件); 列.push(文件); }
        catch { 失败++; }
      }
      if (失败) 宿窗.toastr?.warning?.(`有 ${失败} 张图片无法打开。`);
      if (列.length > 原数量) return 列.length - 1;
    }, 加图票);
  });
  选('#body').addEventListener('click', async e => {
    const t = e.target.closest('.g-add, .g-nav, .g-img, .g-avatar, .g-del, .g-first'); if (!t) return;
    e.stopPropagation();
    const 名 = t.dataset.g;
    相册.操作.add(名);
    if (t.classList.contains('g-add')) {
      if (!相册.忙.has(名)) { 加给谁 = 名; 加图票 = 手机交互状态.票(); 手机交互状态.选文件(选相册, t); }
      return;
    }
    if (t.classList.contains('g-nav')) return 翻(名, Number(t.dataset.d));
    if (t.classList.contains('g-img')) return 翻(名, 1);
    const 图 = 当前相册图(名);
    if (t.classList.contains('g-avatar')) {
      const 键 = 头像键(名);
      if (头像忙.has(键)) return;
      相册.删 = ''; 相册.删图 = undefined;
      t.textContent = '保存中…';
      const 成功 = await 保存头像(键, 图, 手机交互状态.票());
      if (成功) 宿窗.toastr?.success?.('已设为头像');
      else t.textContent = '设为头像';
      return;
    }
    if (!图 || 图.来源 !== 'local') return;
    const i = 图.本地序号;
    if (t.classList.contains('g-first') && i > 0) return 编辑相册(名, 列 => {
      列.unshift(列.splice(i, 1)[0]);
      return 0;
    });
    if (t.classList.contains('g-del')) {
      if (相册.忙.has(名)) return;
      if (相册.删 !== 名 || 相册.删图 !== 图.图片) { 相册.删 = 名; 相册.删图 = 图.图片; return 画相册(名); }
      return 编辑相册(名, 列 => {
        列.splice(i, 1);
        return Math.max(0, i - 1);
      });
    }
  });
  // 手机上左右滑动切换
  let 起点 = null;
  选('#body').addEventListener('touchstart', e => { const im = e.target.closest('.g-img'); 起点 = im ? { x: e.touches[0].clientX, n: im.dataset.g } : null; }, { passive: true });
  选('#body').addEventListener('touchend', e => { if (!起点) return; const dx = e.changedTouches[0].clientX - 起点.x; if (Math.abs(dx) > 40) { 翻(起点.n, dx < 0 ? 1 : -1); e.preventDefault(); } 起点 = null; });
  选('#body').addEventListener('click', e => {
    const 改 = e.target.closest('.av-edit'), 看 = e.target.closest('[data-avview]');
    if (改) {
      e.stopPropagation();
      if (!头像忙.has(改.dataset.av)) { 换谁 = 改.dataset.av; 换图票 = 手机交互状态.票(); 手机交互状态.选文件(选图, 改); }
      return;
    }
    if (看) {
      e.stopPropagation();
      const 键 = 看.dataset.avview, [类别, 名] = JSON.parse(键);
      查看原图(头像缓存.get(键)?.文件 || 头像图(键), `${名}的${类别}`);
    }
  });
  选('#body').addEventListener('click', e => {
    if (e.target.closest('[data-xy-stat]')) return;
    const r = e.target.closest('.npc-row'), b = e.target.closest('[data-back]');
    if (!r && !b) return;
    导航手机(r ? 'NPC:' + r.dataset.n : 'NPC', e.detail === 0);
  });
  选('#body').addEventListener('keydown', e => {
    if (e.repeat || !['Enter', ' '].includes(e.key) || !e.target.matches('.npc-row')) return;
    e.preventDefault();
    导航手机('NPC:' + e.target.dataset.n, true);
  });
  选('#chips').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    导航手机(c.dataset.n, e.detail === 0);
  });

