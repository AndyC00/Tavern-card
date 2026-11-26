  // ---------------- 邪眼 ----------------
  const 虹膜 = 选('#虹膜'), 眼 = 选('#邪眼');
  let 上次指向 = 0;
  const 看向 = (x, y) => { 虹膜.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); };
  document.addEventListener('pointermove', e => {
    if (!选('#page-ono').classList.contains('on')) return;
    const r = 眼.getBoundingClientRect(); if (!r.width) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 260);
    看向(dx / d * 70 * k, dy / d * 26 * k);
    上次指向 = Date.now();
  });
  setInterval(() => {
    if (Date.now() - 上次指向 < 2500) return;
    看向((Math.random() * 2 - 1) * 70, (Math.random() * 2 - 1) * 24);
  }, 1700);

