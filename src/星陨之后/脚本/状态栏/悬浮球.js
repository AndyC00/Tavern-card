  // ---------- 悬浮球：拖动、点击、定位 ----------
  const 视口 = () => ({ w: 宿窗.innerWidth, h: 宿窗.innerHeight });
  let 位 = (() => { try { return JSON.parse(存.取('星陨手机·位置') || 'null'); } catch (e) { return null; } })() || { x: 视口().w - 74, y: 视口().h * 0.55 };
  const 摆球 = () => {
    const { w, h } = 视口();
    位.x = Math.max(6, Math.min(w - 60, 位.x)); 位.y = Math.max(6, Math.min(h - 60, 位.y));
    球.style.left = 位.x + 'px'; 球.style.top = 位.y + 'px';
  };
  const 摆机 = () => {
    const { w, h } = 视口(), r = 机.getBoundingClientRect(), pw = r.width || Math.min(360, w * .94), ph = r.height || Math.min(720, h * .88);
    if (w < 560) { 机.style.left = (w - pw) / 2 + 'px'; 机.style.top = Math.max(8, (h - ph) / 2) + 'px'; return; }
    let x = 位.x < w / 2 ? 位.x + 66 : 位.x - pw - 12;
    let y = Math.max(8, Math.min(h - ph - 8, 位.y - ph / 2));
    机.style.left = Math.max(8, Math.min(w - pw - 8, x)) + 'px'; 机.style.top = y + 'px';
  };
  const 开关 = 开 => {
    if (!开) 手机交互状态.收起();
    机.classList.toggle('on', 开);
    球.classList.toggle('hide', 开);   // 窄屏时手机打开就藏起小球，用右上角的 ✕ 收起
    if (开) { 球.classList.remove('new'); 摆机(); 渲染(true); }
  };
  let 拖 = null;
  球.addEventListener('pointerdown', e => { 拖 = { sx: e.clientX, sy: e.clientY, x: 位.x, y: 位.y, 动: false }; 球.setPointerCapture(e.pointerId); });
  球.addEventListener('pointermove', e => {
    if (!拖) return;
    const dx = e.clientX - 拖.sx, dy = e.clientY - 拖.sy;
    if (Math.hypot(dx, dy) > 5) 拖.动 = true;
    if (拖.动) { 位.x = 拖.x + dx; 位.y = 拖.y + dy; 摆球(); if (机.classList.contains('on')) 摆机(); }
  });
  球.addEventListener('pointerup', () => {
    if (!拖) return;
    if (拖.动) 存.放('星陨手机·位置', JSON.stringify(位)); else 开关(!机.classList.contains('on'));
    拖 = null;
  });
  选('#close').addEventListener('click', () => 开关(false));
  const 改尺寸 = () => { 摆球(); if (机.classList.contains('on')) 摆机(); };
  宿窗.addEventListener('resize', 改尺寸);
  摆球();

