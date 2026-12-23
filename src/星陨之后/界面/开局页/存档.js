  const 存档键 = '星陨之后开局存档·结构2';
  const 存档选项 = { type: 'global' };
  const 存档映射 = 值 => 值 && typeof 值 === 'object' && !Array.isArray(值) ? 值 : {};
  const 存档版本 = 项 => Number.isSafeInteger(项?.版本) && 项.版本 >= 0 ? 项.版本 : Date.parse(项?.时间) || 0;
  const 有效存档 = 项 => Boolean(项?.已删除 === true || 项?.数据 && typeof 项.数据 === 'object' && !Array.isArray(项.数据));
  const 合并存档 = (本地, 全局) => Object.fromEntries([...new Set([...Object.keys(本地), ...Object.keys(全局)])].flatMap(名 => {
    const 前 = Object.hasOwn(本地, 名) && 有效存档(本地[名]) ? 本地[名] : null;
    const 后 = Object.hasOwn(全局, 名) && 有效存档(全局[名]) ? 全局[名] : null;
    const 项 = !前 || 后 && 存档版本(后) >= 存档版本(前) ? 后 : 前;
    return 项 ? [[名, 项]] : [];
  }));
  const 本地存档 = () => {
    try { return 存档映射(JSON.parse(localStorage.getItem(存档键) || '{}')); }
    catch { return {}; }
  };
  const 酒馆存档 = () => {
    try { return 存档映射(getVariables(存档选项)?.[存档键]); }
    catch { return {}; }
  };
  const 全部存档 = () => 合并存档(本地存档(), 酒馆存档());
  const 同份存档 = (甲, 乙) => 有效存档(甲) && 有效存档(乙)
    && 存档版本(甲) === 存档版本(乙) && Boolean(甲.已删除) === Boolean(乙.已删除)
    && JSON.stringify(甲.数据) === JSON.stringify(乙.数据);
  let 存档写入队列 = Promise.resolve();

  async function 写入存档(修改) {
    const 原 = 全部存档();
    const 写入 = Object.fromEntries(Object.entries(修改).map(([名, 项]) => {
      const 版本 = Math.max(Date.now(), 存档版本(Object.hasOwn(原, 名) ? 原[名] : null) + 1);
      return [名, { ...项, 版本, 时间: new Date(版本).toISOString() }];
    }));
    const 候选 = { ...原, ...写入 };
    let 全局成功 = false;
    try {
      const 变量 = getVariables(存档选项) ?? {};
      const 写前 = 存档映射(变量[存档键]);
      const 新全局 = 合并存档(候选, 写前);
      if (Object.entries(新全局).some(([名, 项]) => !同份存档(项, 写前[名]))) {
        await replaceVariables({ ...变量, [存档键]: 新全局 }, 存档选项);
      }
      const 回读 = 酒馆存档();
      全局成功 = Object.entries(写入).every(([名, 项]) => 同份存档(项, 回读[名]));
    } catch { /* 本地仍可保存本轮改动。 */ }
    try {
      const 镜像 = 合并存档(本地存档(), 合并存档(候选, 酒馆存档()));
      localStorage.setItem(存档键, JSON.stringify(镜像));
    } catch { /* 酒馆回读成功时仍可使用。 */ }
    if (全局成功) return '已同步';
    const 回读 = 全部存档();
    return Object.entries(写入).every(([名, 项]) => 同份存档(项, 回读[名])) ? '仅浏览器' : '失败';
  }

  const 存档 = {
    取() {
      return Object.fromEntries(Object.entries(全部存档()).filter(([, 项]) => !项.已删除));
    },
    写(修改) {
      const 完成 = 存档写入队列.then(() => 写入存档(修改));
      存档写入队列 = 完成.catch(() => {});
      return 完成;
    },
  };
  const 存档提示 = (t, 类 = '') => { const m = 选('#存档-提示'); m.textContent = t; m.className = 'saves-msg ' + 类; };
  const 提示存档结果 = (结果, 正文, 失败) => {
    if (结果 === '失败') return 存档提示(失败, 'err');
    存档提示(正文 + (结果 === '仅浏览器' ? ' 本次改动只保存在此浏览器，待同步到酒馆。' : ''), 'ok');
  };
  const 刷新存档 = (选中 = '') => {
    const 全 = 存档.取(), 名 = Object.keys(全).sort((a, b) => String(全[b].时间 || '').localeCompare(String(全[a].时间 || '')));
    选('#存档-列表').innerHTML = 名.length ? 名.map(n => `<option value="${esc(n)}"${n === 选中 ? ' selected' : ''}>${esc(n)}${全[n].时间 ? '（' + esc(new Date(全[n].时间).toLocaleString('zh-CN', { hour12: false }).slice(5, 16)) + '）' : ''}</option>`).join('') : '<option value="">（还没有存档）</option>';
  };
  选('#存档-存').onclick = async () => {
    const 名 = 选('#存档-名').value.trim() || `${时().名}·${new Date().toLocaleString('zh-CN', { hour12: false }).slice(5, 16)}`;
    const 覆盖 = Object.hasOwn(存档.取(), 名);
    const 结果 = await 存档.写({ [名]: { 数据: 收集表单() } });
    刷新存档(名);
    if (结果 !== '失败') 选('#存档-名').value = '';
    提示存档结果(结果, `已${覆盖 ? '覆盖' : '保存'}存档「${名}」。`, '保存失败，当前表单仍可继续使用。');
  };
  选('#存档-读').onclick = () => {
    if (已开局) return 存档提示('本档案已开局，不能再读取存档；请新建聊天后读取。', 'err');
    const 名 = 选('#存档-列表').value, 全 = 存档.取();
    if (!Object.hasOwn(全, 名)) return 存档提示('先在左边选一个存档。', 'err');
    const 项 = 全[名];
    应用表单(项.数据, true); 刷新(); 存草稿();
    存档提示(`已读取「${名}」。可以继续修改，再点开局。`, 'ok');
  };
  let 待删 = '';
  选('#存档-删').onclick = async () => {
    const 名 = 选('#存档-列表').value; if (!名) return;
    if (待删 !== 名) { 待删 = 名; return 存档提示(`再点一次“删除”，确认删除「${名}」。`, 'err'); }
    待删 = '';
    const 结果 = await 存档.写({ [名]: { 已删除: true } });
    刷新存档();
    提示存档结果(结果, `已删除「${名}」。`, `删除「${名}」失败。`);
  };
  选('#存档-导出').onclick = async () => {
    const 全 = 存档.取(); if (!Object.keys(全).length) return 存档提示('还没有存档可以导出。', 'err');
    const 文 = JSON.stringify({ 类型: '星陨之后开局存档', 版本: 2, 存档: 全 }, null, 1);
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([文], { type: 'application/json' }));
      a.download = '星陨之后_开局存档.json'; document.body.appendChild(a); a.click(); a.remove();
      存档提示('已导出“星陨之后_开局存档.json”。换设备或换酒馆时用“导入文件”读回来。', 'ok');
    } catch (e) {
      try { await navigator.clipboard.writeText(文); 存档提示('浏览器不让下载，已把存档复制到剪贴板，粘贴到一个 .json 文件里保存即可。', 'ok'); }
      catch (e2) { 存档提示('导出失败：浏览器既不让下载也不让复制。', 'err'); }
    }
  };
  选('#存档-导入').onclick = () => 选('#存档-文件').click();
  选('#存档-文件').onchange = () => {
    const f = 选('#存档-文件').files?.[0]; 选('#存档-文件').value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const j = JSON.parse(r.result);
        const 入 = j?.类型 === '星陨之后开局存档' && j?.版本 === 2 ? Object.entries(存档映射(j.存档)) : [];
        if (!入.length || !入.every(([, 项]) => 有效存档(项) && !项.已删除)) throw new Error('不是有效的开局存档文件');
        const 结果 = await 存档.写(Object.fromEntries(入.map(([名, 项]) => [名, { 数据: 项.数据 }])));
        刷新存档(入[0][0]);
        提示存档结果(结果, `已导入 ${入.length} 个存档（同名的已覆盖）。`, '导入失败，无法保存这些存档。');
      } catch (e) { 存档提示('导入失败：' + e.message, 'err'); }
    };
    r.readAsText(f);
  };

  function 同步本地存档() {
    const 远端 = 酒馆存档();
    const 待同步 = Object.entries(本地存档()).some(([名, 项]) => 有效存档(项) &&
      (!有效存档(远端[名]) || 存档版本(项) > 存档版本(远端[名])));
    if (待同步) void 存档.写({}).then(() => 刷新存档(选('#存档-列表').value));
  }
