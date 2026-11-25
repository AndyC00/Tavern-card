  // ---------- 小部件 ----------
  const 心形 = '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.8 6.6 4.8c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.6 4.2 7C19.5 16.4 12 21 12 21z"/></svg>';
  const 心条 = (值, 色) => {
    const v = Math.max(0, Math.min(100, num(值)));
    const 十 = 心形.repeat(10).replaceAll('<path ', `<path fill="${色}" `);
    return `<div class="hearts"><div class="row bg">${心形.repeat(10)}</div><div class="row" style="width:${v * 2}px">${十}</div></div>`;
  };
  const 头像色 = 名 => {
    const 表 = { 沈曼青: ['#9aa7ff', '#4b4fbf'], 苏婉: ['#ffe39a', '#e0a81f'], 沈清禾: ['#ff9f8a', '#c2413a'], 沈清溪: ['#9ae4ff', '#2f8fc2'], 沈曼丽: ['#ffb37a', '#d0661f'], 叶甜: ['#c7a6ff', '#7a4fbf'], 赵德华: ['#bdbdbd', '#5b5b5b'], 沈峥: ['#9ad1a6', '#3f8a52'] };
    const [a, b] = 表[名] || ['#ffb3cf', '#e2457f'];
    return `--a1:${a};--a2:${b}`;
  };
  // 头像：先看你在手机里上传的（存在本机浏览器），再看下面这张表；都没有就显示名字的最后一个字
  const 头像表 = {
    // '沈曼青': 'https://你的图床/沈曼青.png',
  };
  const 头像图 = 键 => {
    const [类别, 名] = JSON.parse(键);
    return 自定义头像(键) || (类别 === '头像' ? 头像表[名] || '' : '');
  };
  const 头像 = (名, 可改 = false, 类别 = '头像') => {
    const 键 = 头像键(名, 类别), 数据键 = esc(键);
    const 图 = 头像图(键);
    const 是基地 = 类别 === '基地图标';
    const 字 = 是基地 ? String(名).slice(0, 1) : 名 === 'NPC' ? '👥' : String(名).slice(-1);
    const 色 = 是基地 ? '--a1:#c9b48a;--a2:#6b5a3a' : 头像色(名);
    return `<span class="av${图 ? ' img' : ''}" data-avatar="${数据键}"${可改 ? '' : ' aria-hidden="true"'} style="${色}${图 ? `;background-image:url('${esc(图.replace(/'/g, '%27'))}')` : ''}">
      ${图 ? '' : esc(字)}${可改 && 图 ? `<button type="button" class="av-view" data-avview="${数据键}" title="查看${类别}原图" aria-label="查看${esc(名)}的${类别}原图"></button>` : ''}
      ${可改 ? `<button type="button" class="av-edit" data-av="${数据键}" title="换${类别}" aria-label="换${类别}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6l1.5-2h5L16 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.25"/></svg></button>` : ''}
    </span>`;
  };
