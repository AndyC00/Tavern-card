  // ---------------- 开局 ----------------
  const 提示 = 文本 => { 选('#提示').textContent = 文本; };
  const 开局消息键 = 'xingyun_opening';
  const 开局暂存键 = '星陨之后·结构2·开局写入中';
  const 旧局提示 = '这是旧版聊天。请使用旧版继续，或新建聊天；新版不会恢复、覆盖或重试此开局。';
  const 聊天选项 = { type: 'chat' };
  const 楼层选项 = message_id => ({ type: 'message', message_id });
  const 助手提示 = '酒馆助手尚未就绪。你可以继续填写；请确认卡内脚本已启用，再点开局或重试。';
  const 获取聊天 = () => typeof SillyTavern === 'undefined' ? undefined : SillyTavern?.getCurrentChatId?.();
  let 开局聊天, 开局任务, 切换监听, 首幕监听, 取消框架等待;
  let 开局页有效 = true;
  const 同一开局页 = () => 开局页有效 && 开局聊天 != null && 开局聊天 === 获取聊天();
  const 离开开局页 = () => {
    开局页有效 = false;
    取消框架等待?.();
    切换监听?.stop(); 首幕监听?.stop();
  };
  window.addEventListener('pagehide', 离开开局页, { once: true });

  // 只在表单就绪后连接酒馆；连接失败不得中断按钮绑定。重试前重新核对聊天身份。
  const 连接酒馆 = () => {
    if (!开局页有效) throw Error('聊天已切换，请回到原聊天继续。');
    const 当前 = 获取聊天();
    if (!当前) throw Error(助手提示);
    开局聊天 ??= 当前;
    检查开局页();
    if (typeof eventOn !== 'function' || typeof tavern_events === 'undefined' || !tavern_events.CHAT_CHANGED || !tavern_events.MESSAGE_RECEIVED ||
      typeof getLastMessageId !== 'function' || typeof getChatMessages !== 'function' || typeof getVariables !== 'function' ||
      typeof createChatMessages !== 'function' || typeof updateVariablesWith !== 'function' || typeof triggerSlash !== 'function') throw Error(助手提示);
    开局任务 = window.parent.__星陨开局任务__ ??= new Map();
    切换监听 ??= eventOn(tavern_events.CHAT_CHANGED, () => { if (!同一开局页()) 离开开局页(); });
    首幕监听 ??= eventOn(tavern_events.MESSAGE_RECEIVED, 楼层 => {
      if (楼层 === 2 && 同一开局页() && 已开局 && !开局任务.has(开局聊天)) 显示开局进度(读开局进度());
    });
  };

  const 检查开局页 = () => {
    if (!同一开局页()) throw Error('聊天已切换，请回到原聊天继续。');
  };
  const 刷新开局按钮 = () => {
    const 正忙 = 开局任务?.has(开局聊天) ?? false;
    for (const [路线, 键] of [['陆知行', '王'], ['季伯常', '季伯']]) {
      const 状态 = 开局按钮状态({ 正忙, 已保存: 已开局, 路线, 时间: 时(), 显示名: 显示姓名(路线) });
      选(`#开局-${键}`).disabled = 状态.禁用;
      const 原因 = 选(`#开局原因-${键}`);
      原因.textContent = 状态.原因;
      原因.hidden = !状态.禁用;
    }
    选('#重试第一幕').disabled = 正忙;
  };
  const 有首幕正文 = 消息 => 消息?.role === 'assistant' && !消息.is_hidden && Boolean(消息.message
    .replace(/<UpdateVariable\b[^>]*>[\s\S]*?<\/UpdateVariable\s*>|<StatusPlaceHolderImpl\s*\/>/gi, '').trim());

  const 读开局进度 = () => {
    const 末楼 = getLastMessageId();
    const 旧档 = 末楼 >= 0 ? getVariables(楼层选项(0)) : {};
    const 暂存 = getVariables(聊天选项)[开局暂存键];
    const 玩家楼 = 末楼 > 0 ? getChatMessages(1)[0] : undefined;
    const 编号 = 玩家楼?.extra?.[开局消息键];
    const 已有旧档 = 旧档.stat_data?.开局?.已完成 === true;
    const 开局楼 = 玩家楼?.role === 'user' && !玩家楼.is_hidden &&
      (编号 || 已有旧档 && /^【开局】(?:陆知行|季伯常)路线｜/.test(玩家楼.message)) ? 玩家楼 : undefined;
    // 只读原始归档与同一开局消息的在途副本，不按当前表单或新生成的状态判断版本。
    const 开局档 = 开局楼 && getVariables(楼层选项(1));
    const 基准 = 已有旧档 ? 旧档.stat_data : 开局档?.stat_data?.开局?.已完成 ? 开局档.stat_data
      : 编号 && 暂存?.编号 === 编号 ? 暂存.数据?.stat_data : undefined;
    const 旧局 = 基准 ? 基准.全局?.结构版本 !== 2 : 末楼 > 0;
    const 后续楼 = 开局楼 && 末楼 >= 2 ? getChatMessages(2)[0] : undefined;
    const 可重试 = 开局楼 ? 末楼 === 1 || 末楼 === 2 && 后续楼?.role === 'assistant' && !后续楼.is_hidden && !有首幕正文(后续楼)
      : 已有旧档 && 末楼 === 0;
    return { 旧档, 暂存, 末楼, 开局楼, 旧局, 已保存: 已有旧档 || Boolean(开局楼), 可重试: !旧局 && 可重试,
      首幕已写入: Boolean(有首幕正文(后续楼)), 旧档缺开局楼: 已有旧档 && 末楼 === 0 };
  };

  const 检查新版开局 = () => {
    检查开局页();
    const 进度 = 读开局进度();
    if (进度.旧局) throw Error(旧局提示);
    return 进度;
  };

  const 显示开局进度 = (进度, 说明 = '') => {
    if ((进度.已保存 || 进度.旧局) && !已开局) {
      已开局 = true;
      选('#root').classList.add('locked');
      选全('#root :is(.names, .page) :is(input, textarea, select, button)').forEach(控件 => { 控件.disabled = true; });
    }
    选('#重试第一幕').hidden = !进度.可重试;
    if (进度.旧局) {
      提示(旧局提示);
      选('#开局进度').textContent = '旧版聊天只读，新版开局与首幕重试已停用。';
    } else if (进度.已保存) {
      提示('');
      选('#开局进度').textContent = 进度.首幕已写入 ? '设定已保存，第一幕已写入。'
        : 说明 || (进度.旧档缺开局楼 ? '已找到保存的开局设定，原开局消息缺失。重试时将从已保存的设定恢复。'
          : 进度.可重试 ? '设定已保存，第一幕待生成。' : '本档案已归档。');
    } else if (说明) 提示(说明);
    刷新开局按钮();
  };

  const 写入开局楼 = async (数据, 消息) => {
    检查新版开局();
    if (getLastMessageId() !== 0) throw Error('聊天已出现其他消息，请检查当前开局进度。');
    const 编号 = crypto.randomUUID();
    // 在建楼前留存副本。若收到了消息但变量写入被中断，刷新后仍可修复同一楼。
    updateVariablesWith(变量 => ({ ...变量, [开局暂存键]: { 编号, 数据 } }), 聊天选项);
    if (getVariables(聊天选项)[开局暂存键]?.编号 !== 编号) throw Error('开局设定未能确认保存。');
    try {
      await createChatMessages([{ role: 'user', message: 消息, data: structuredClone(数据), extra: { [开局消息键]: 编号 } }]);
    } catch (error) {
      检查开局页();
      if (getChatMessages(1)[0]?.extra?.[开局消息键] !== 编号) throw error;
    }
    检查开局页();
    const 进度 = 读开局进度();
    if (进度.开局楼?.extra?.[开局消息键] !== 编号) throw Error('开局消息未能确认写入。');
    return 进度;
  };

  const 复核开局楼 = 原楼 => {
    const 进度 = 检查新版开局(), 楼 = 进度.开局楼;
    if (!楼 || 楼.message !== 原楼.message || 楼.extra?.[开局消息键] !== 原楼.extra?.[开局消息键]) throw Error('开局消息已变化。');
    return 进度;
  };

  const 生成第一幕 = async 进度 => {
    检查新版开局();
    const 楼 = 进度.开局楼, 选项 = 楼层选项(楼.message_id);
    const 编号 = 楼.extra?.[开局消息键];
    const 楼变量 = getVariables(选项);
    const 本次暂存 = 编号 && 进度.暂存?.编号 === 编号 ? 进度.暂存 : undefined;
    const 数据 = 本次暂存?.数据 ?? (楼变量.stat_data?.开局?.已完成 ? 楼变量 : 进度.旧档);
    if (!数据?.stat_data?.开局?.已完成) throw Error('没有找到此开局消息的初始变量。');
    if (!_.isEqual(楼变量.stat_data, 数据.stat_data)) {
      await Mvu.replaceMvuData(structuredClone(数据), 选项);
      进度 = 复核开局楼(楼);
      if (!_.isEqual(getVariables(选项).stat_data, 数据.stat_data)) throw Error('开局变量未能确认写入。');
    }
    if (!进度.可重试) return;
    显示开局进度(进度, '设定已保存，正在生成第一幕……');
    if (!进度.旧档.stat_data?.开局?.已完成) {
      await Mvu.replaceMvuData(structuredClone(数据), 楼层选项(0));
      进度 = 复核开局楼(楼);
      if (!进度.旧档.stat_data?.开局?.已完成) throw Error('开局页未能确认归档。');
    }
    if (!进度.可重试) return;
    const 年龄 = 开局年龄(数据.stat_data);
    if (Object.keys(年龄).length) 登记年龄(年龄);
    if (本次暂存) updateVariablesWith(变量 => {
      if (变量[开局暂存键]?.编号 === 编号) delete 变量[开局暂存键];
      return 变量;
    }, 聊天选项);
    进度 = 复核开局楼(楼);
    if (进度.可重试 && !window.parent.document.body.dataset.generating && !Mvu.isDuringExtraAnalysis()) {
      await triggerSlash(进度.末楼 === 1 ? '/trigger await=true' : '/regenerate await=true');
    }
  };

  const 开局年龄 = stat => Object.fromEntries(Object.entries(stat.人物 ?? {}).flatMap(([名, 人]) => {
    const 岁数 = 标准年龄(人.年龄);
    return 岁数 ? [[名, 岁数]] : [];
  }));
  let 框架就绪;
  const 等待开局框架 = async () => {
    const 未就绪 = 'MVU 尚未就绪，请启用酒馆助手与卡内四个脚本，稍后重试。';
    if (typeof waitGlobalInitialized !== 'function') throw Error(未就绪);
    // 框架就绪通知没有原生超时；重试复用同一次等待，迟到的通知本身绝不能写入聊天。
    框架就绪 ??= waitGlobalInitialized('Mvu').catch(error => { 框架就绪 = undefined; throw error; });
    let 定时器;
    try {
      await Promise.race([框架就绪, new Promise((_, reject) => {
        定时器 = setTimeout(() => reject(Error(未就绪)), 5000);
        取消框架等待 = () => reject(Error('聊天已切换，请回到原聊天继续。'));
      })]);
    } finally { clearTimeout(定时器); 取消框架等待 = undefined; }
    检查开局页();
    if (typeof Mvu === 'undefined' || typeof Mvu?.getMvuData !== 'function' || typeof Mvu?.replaceMvuData !== 'function' || typeof Mvu?.isDuringExtraAnalysis !== 'function') {
      框架就绪 = undefined;
      throw Error(未就绪);
    }
  };

  const 执行开局任务 = async 操作 => {
    try { 连接酒馆(); }
    catch (error) { 提示(error?.message || 助手提示); return; }
    if (开局任务.has(开局聊天)) return;
    提示('正在连接开局脚本……');
    const 任务 = Promise.resolve().then(async () => {
      检查新版开局();
      await 等待开局框架();
      if (window.parent.document.body.dataset.generating || Mvu.isDuringExtraAnalysis()) throw Error('请等当前回复和变量更新完成后再试。');
      await 操作(检查新版开局());
    });
    开局任务.set(开局聊天, 任务);
    刷新开局按钮();
    let 失败 = '';
    try { await 任务; }
    catch (error) {
      if (同一开局页()) console.error('[星陨之后·开局]', error);
      失败 = '未能完成开局：' + (error?.message || error);
    } finally {
      开局任务.delete(开局聊天);
      if (同一开局页()) {
        刷新开局按钮();
        try { 显示开局进度(读开局进度(), 失败); }
        catch (error) { 提示(失败 || 助手提示); console.error('[星陨之后·开局] 读取进度失败', error); }
      }
    }
  };

  const 初始化开局进度 = async () => {
    try {
      连接酒馆();
      // 档案来自真实楼层，恢复按钮无需等待 MVU 远程脚本加载。
      显示开局进度(读开局进度());
      const 在途 = 开局任务.get(开局聊天);
      if (在途) { await 在途.catch(() => {}); if (同一开局页()) 显示开局进度(读开局进度()); }
    } catch (error) {
      if (开局页有效) 提示(error?.message || 助手提示);
    }
  };

  const 重试第一幕 = () => 执行开局任务(async 进度 => {
    if (!进度.可重试) return;
    if (进度.旧档缺开局楼) {
      进度 = await 写入开局楼(进度.旧档, 恢复开局消息(进度.旧档.stat_data));
    }
    await 生成第一幕(进度);
  });

  const 标出开局错误 = 错误 => {
    const [首项] = 错误;
    提示(错误.map(项 => 项.消息).join('\n'));
    错误.forEach(({ 控件, 消息 }, i) => {
      const 注 = document.createElement('small');
      注.className = 'field-error';
      注.id = '开局错误-' + i;
      注.textContent = 消息;
      控件.after(注);
      控件.setAttribute('aria-invalid', 'true');
      控件.setAttribute('aria-errormessage', 注.id);
    });
    const 目标 = 首项.控件;
    const 页 = 目标.closest('.page');
    if (页 && !页.classList.contains('on')) 选('.tab[aria-controls="' + 页.id + '"]').click();
    const 卡 = 目标.closest('details');
    if (卡) 卡.open = true;
    目标.focus({ preventScroll: true });
    目标.scrollIntoView({ block: 'center' });
  };
  const 清除开局错误 = () => {
    选全('[aria-errormessage]').forEach(控件 => {
      控件.removeAttribute('aria-invalid');
      控件.removeAttribute('aria-errormessage');
    });
    选全('.field-error').forEach(注 => 注.remove());
  };
  const 开局 = 路线 => {
    if (已开局 || 开局任务?.has(开局聊天)) return;
    const t = 时();
    if (路线 === '季伯常' && t.灾前) return 提示(`季伯常开局不能选择${t.名}：那时他还没到魔都。`);
    清除开局错误();
    const 错误 = [], 名单 = new Set(人物表.map(p => p.名));
    const 名冲突 = 改名冲突();
    if (名冲突) 错误.push(名冲突);
    const 同行姓名 = 选全('#同行者列表 .a-姓名');
    for (const 控件 of 同行姓名) {
      const 名 = 控件.value.trim();
      if (名 && 名单.has(名)) 错误.push({ 控件, 消息: `同行者“${名}”与已有角色重名，请改一个名字。` });
      名单.add(名);
    }
    for (const 控件 of 选全('.age-entry')) {
      if (!控件.validity.valid || (控件.value && !标准年龄(控件.value))) 错误.push({ 控件, 消息: '年龄请填写正整数，未确定可留空。' });
    }
    if (错误.length) return 标出开局错误(错误);
    let 初始设定;
    try { 初始设定 = 生成(路线); }
    catch (error) {
      if (!error.字段) return 提示(error?.message || error);
      const { 人名, 字段 } = error;
      const 控件 = 名单.has(人名) && !人物表.some(p => p.名 === 人名)
        ? 同行姓名.find(el => el.value.trim() === 人名).closest('.ally').querySelector('.a-' + 字段)
        : 字段 === '名分伴侣' ? 选('.partners[data-owner="' + 人名 + '"] .partner')
          : document.getElementById((人名 === '季伯常' ? '季伯' : 人名) + '-' + 字段);
      return 标出开局错误([{ 控件, 消息: error.message }]);
    }
    return 执行开局任务(async 进度 => {
      if (进度.已保存) return;
      if (进度.末楼 !== 0) throw Error('请在只含开局页的新聊天中写入开局设定。');
      const { stat, 消息 } = 初始设定;
      const 已登记 = 已确认年龄();
      for (const [名, 人] of Object.entries(stat.人物)) 人.年龄 = 标准年龄(已登记[名]) || 人.年龄;
      提示(路线 === '季伯常' ? '契约已经落笔……' : '正在归档……');
      const 数据 = { ...Mvu.getMvuData(楼层选项(0)), stat_data: stat };
      await 生成第一幕(await 写入开局楼(数据, 消息));
    });
  };
