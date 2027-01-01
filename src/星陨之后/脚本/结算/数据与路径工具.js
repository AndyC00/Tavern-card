  // ---------- 工具 ----------
  const plain = v => v && typeof v === 'object' && !Array.isArray(v);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const num = (v, fb = 0) => { const n = Number(v); return Number.isFinite(n) ? n : fb; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const get = (o, ks) => ks.reduce((a, k) => (a == null ? undefined : a[k]), o);
  const set = (o, ks, v) => { let t = o; ks.slice(0, -1).forEach(k => { if (!plain(t[k])) t[k] = {}; t = t[k]; }); t[ks.at(-1)] = v; };
  const ensure = (o, ks) => { let t = o; ks.forEach(k => { if (!plain(t[k])) t[k] = {}; t = t[k]; }); return t; };

  // 路径：a.b / /a/b / ["a"]["b"] / a['b'] / a[0] → ['a','b']
  const 拆路径 = p => {
    const s = String(p ?? '').trim().replace(/^['"`]|['"`]$/g, '');
    if (s.startsWith('/')) return s.slice(1).split('/').map(x => x.replace(/~1/g, '/').replace(/~0/g, '~')).filter(Boolean);
    const out = []; const re = /\[\s*(['"])(.*?)\1\s*\]|\[(\d+)\]|([^.[\]]+)/g; let m;
    while ((m = re.exec(s))) out.push(m[2] ?? m[3] ?? m[4]);
    return out.map(x => x.trim()).filter(Boolean);
  };
  const 合路径 = ks => ks.join('.');

  // MVU 将 JSONPatch add 拆为父路径、键、值。附加键是单个路径段，不能按点号再拆。
  const 命令目标路径 = ({ type, args }, stat) => {
    if (type === 'move') return args.slice(0, 2).map(拆路径);
    const 路 = 拆路径(args[0]);
    const 按键删除 = type === 'delete' && args.length === 2 && plain(get(stat, 路));
    if (按键删除 || type === 'insert' && args.length === 3) {
      try {
        const 键 = JSON.parse(args[1]);
        // 对象的数字删除参数按枚举顺序选项，前面的命令可能改变顺序，保留父级保护。
        if (typeof 键 === 'string') 路.push(按键删除 ? 键.replace(/^[\\"'` ]+|[\\"'` ]+$/g, '') : 键);
        else if (!按键删除 && Number.isInteger(键)) 路.push(String(键));
      } catch { /* 无法确定子键时仍按父路径保护。 */ }
    }
    return [路];
  };


  // ---------- 主角改名：开局页填的姓/名 → 显示用的替换表（内部变量键始终是 陆知行 / 季伯常） ----------
// @include ../../共用/主角改名.js

  // 反查：AI 用新名字写的路径与值，改回内部键
  const 反名 = stat => 改名映射(stat).filter(([a]) => a === '陆知行' || a === '季伯常');
  const 归名串 = (v, 表) => typeof v === 'string' ? 表.reduce((s, [a, b]) => s.split(b).join(a), v) : v;

