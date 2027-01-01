import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script, runInNewContext } from 'node:vm';
import _ from 'lodash';
import { buildCard } from './打包.mjs';
import { 开局阶位数值, 品级上限 } from '../共用/阶位成长.ts';
import { 规范异能 } from '../共用/异能目录.ts';
import { 规范外在 } from '../共用/衣着.ts';
import { 开局补全明细 } from '../共用/开局补全.ts';

const 源码 = name => readFileSync(new URL(`../界面/开局页/${name}.js`, import.meta.url), 'utf8');
const 年龄源码 = readFileSync(new URL('../共用/年龄.js', import.meta.url), 'utf8');
const 恢复源码 = 源码('生成开局状态').split('  const 恢复开局消息 = ')[1];
const 脚本 = `(() => { let 已开局 = false; ${年龄源码} ${源码('路线预览')}
  const 恢复开局消息 = ${恢复源码}
  ${源码('写入开局')}
  return { 开局, 重试第一幕, 初始化开局进度 };
})()`;

function 初始设定(路线 = '陆知行') {
  return {
    全局: { 当前路线: 路线, 结构版本: 2 }, 开局: { 已完成: true, 时间点: '三个月', 同行: [] },
    世界: { 天数: 90, 当前地点: '总站' }, 人物: { [路线]: { 状态: '同行', 年龄: 27, 开局状态: '已经带好行李' } },
  };
}

function 环境() {
  const 新聊天 = () => ({ 消息: [{ role: 'assistant', message: '开局页', message_id: 0, data: {} }], 变量: {} });
  const 聊天 = { 甲: 新聊天(), 乙: 新聊天() };
  let 当前 = '甲', 编号 = 0;
  const 监听 = new Map(), 指令 = [];
  const 发事件 = (键, ...args) => 监听.get(键)?.forEach(fn => fn(...args));
  const 宿主 = { document: { body: { dataset: {} } } };
  const 当前聊天 = () => 聊天[当前];
  const 读变量 = ({ type, message_id }) => structuredClone(type === 'chat' ? 当前聊天().变量 : 当前聊天().消息[message_id]?.data ?? {});
  const 加消息 = (目标, 消息) => 目标.消息.push({ ...structuredClone(消息), message_id: 目标.消息.length });
  const 控制 = {
    建楼: async 消息 => 消息.forEach(项 => 加消息(当前聊天(), 项)),
    写楼: async (数据, { message_id }) => { 当前聊天().消息[message_id].data = structuredClone(数据); },
    生成: async () => 加消息(当前聊天(), { role: 'assistant', message: '列车驶进了站。', data: {} }),
  };
  const 打开 = (覆盖 = {}) => {
    const 页面 = new Map();
    const 选 = 键 => {
      if (!页面.has(键)) 页面.set(键, { classList: new Set() });
      return 页面.get(键);
    };
    const 关闭回调 = [];
    const 上下文 = {
      _, 选, 选全: () => [], console: { error() {} },
      window: { parent: 宿主, addEventListener: (_name, fn) => 关闭回调.push(fn) },
      SillyTavern: { getCurrentChatId: () => 当前 },
      tavern_events: { CHAT_CHANGED: 'chat', MESSAGE_RECEIVED: 'received' },
      eventOn: (键, fn) => {
        if (!监听.has(键)) 监听.set(键, new Set());
        const 表 = 监听.get(键);
        表.add(fn);
        return { stop: () => 表.delete(fn) };
      },
      crypto: { randomUUID: () => `uuid-${++编号}` },
      waitGlobalInitialized: async () => {},
      Mvu: { getMvuData: 读变量, replaceMvuData: (...args) => 控制.写楼(...args), isDuringExtraAnalysis: () => false },
      getLastMessageId: () => 当前聊天().消息.length - 1,
      getChatMessages: id => structuredClone(当前聊天().消息.slice(id, id + 1)),
      getVariables: 读变量,
      updateVariablesWith: fn => { 当前聊天().变量 = structuredClone(fn(structuredClone(当前聊天().变量))); return 当前聊天().变量; },
      createChatMessages: 消息 => 控制.建楼(消息),
      triggerSlash: async 命令 => { 指令.push(命令); await 控制.生成(命令); },
      structuredClone, 时间点表: [{ 键: '三个月', 名: '灾变后三个月' }],
      时: () => ({}), 显示姓名: 名 => 名, 读同行者: () => [], 人物表: [], 改名冲突: () => '',
      生成: 路线 => ({ stat: 初始设定(路线), 消息: `【开局】${路线}路线｜灾变后三个月` }),
      setTimeout, clearTimeout, ...覆盖,
    };
    const API = runInNewContext(脚本, 上下文);
    return { ...API, 选, 上下文, 关: () => 关闭回调.forEach(fn => fn()) };
  };
  return { 聊天, 控制, 指令, 打开, 加消息, 发事件, 切换: 名 => { 当前 = 名; 发事件('chat'); } };
}

test('按钮原因随真实任务从时间限制转为忙碌、已保存，完成后不再误报时间限制', async () => {
  const env = 环境();
  const 时间 = { 名: '灾变前一天', 灾前: true };
  let 放行;
  const 页 = env.打开({ 时: () => 时间, waitGlobalInitialized: () => new Promise(resolve => { 放行 = resolve; }) });
  await 页.初始化开局进度();
  assert.equal(页.选('#开局原因-王').hidden, true);
  assert.equal(页.选('#开局原因-季伯').hidden, false);
  assert.match(页.选('#开局原因-季伯').textContent, /灾变前一天.*还没到魔都/);
  const 首次 = 页.开局('陆知行');
  await new Promise(resolve => setImmediate(resolve));
  for (const 键 of ['王', '季伯']) {
    assert.equal(页.选(`#开局原因-${键}`).hidden, false);
    assert.match(页.选(`#开局原因-${键}`).textContent, /正在保存设定或生成第一幕/);
    assert.doesNotMatch(页.选(`#开局原因-${键}`).textContent, /还没到魔都/);
  }
  放行(); await 首次;
  for (const 键 of ['王', '季伯']) {
    assert.equal(页.选(`#开局-${键}`).disabled, true);
    assert.match(页.选(`#开局原因-${键}`).textContent, /设定已保存.*重试第一幕/);
    assert.doesNotMatch(页.选(`#开局原因-${键}`).textContent, /还没到魔都|正在保存/);
  }
});

test('开局页在酒馆接口延迟时仍能初始化，提示后可在同一表单重试', async () => {
  const env = 环境(), 页 = env.打开({ SillyTavern: undefined });
  await 页.初始化开局进度();
  await 页.开局('陆知行');
  assert.match(页.选('#提示').textContent, /酒馆助手.*重试/);
  assert.equal(env.聊天.甲.消息.length, 1);
  页.上下文.SillyTavern = { getCurrentChatId: () => '甲' };
  await 页.开局('陆知行');
  assert.equal(env.聊天.甲.消息.length, 3);
});

test('等待 MVU 超时不锁表单，迟到的框架不会自行建楼；手动重试只建一次', async () => {
  let 放行, 过期, 调用次数 = 0;
  const env = 环境(), 页 = env.打开({
    waitGlobalInitialized: () => { 调用次数++; return new Promise(resolve => { 放行 = resolve; }); },
    setTimeout: (fn, ms) => { assert.equal(ms, 5000); 过期 = fn; return 1; }, clearTimeout() {},
  });
  const 首次 = 页.开局('陆知行');
  await new Promise(resolve => setImmediate(resolve));
  await 页.开局('陆知行');
  assert.equal(页.选('#开局-王').disabled, true);
  过期(); await 首次;
  assert.equal(页.选('#开局-王').disabled, false);
  assert.match(页.选('#提示').textContent, /MVU.*重试/);
  放行(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(env.聊天.甲.消息.length, 1);
  assert.deepEqual(env.指令, []);
  await 页.开局('季伯常');
  assert.equal(调用次数, 1);
  assert.equal(env.聊天.甲.消息.length, 3);
  assert.match(env.聊天.甲.消息[1].message, /季伯常路线/);
});

test('等待 MVU 时离开聊天会立即解除原锁，迟到通知不写入新聊天', async () => {
  let 放行;
  const env = 环境(), 页 = env.打开({ waitGlobalInitialized: () => new Promise(resolve => { 放行 = resolve; }) });
  const 首次 = 页.开局('陆知行');
  await new Promise(resolve => setImmediate(resolve));
  env.切换('乙');
  await 首次;
  env.切换('甲');
  await env.打开().开局('季伯常');
  放行(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(env.指令, ['/trigger await=true']);
  assert.equal(env.聊天.甲.消息.length, 3);
  assert.equal(env.聊天.乙.消息.length, 1);
});

test('建楼失败前不会锁住表单，重新提交可以修改尚未写入的开局', async () => {
  const env = 环境(), 页 = env.打开(), 建楼 = env.控制.建楼;
  env.控制.建楼 = async () => { throw Error('模拟建楼失败'); };
  await 页.开局('陆知行');
  assert.equal(env.聊天.甲.消息.length, 1);
  assert.equal(env.聊天.甲.消息[0].data.stat_data, undefined);
  assert.equal(页.选('#开局-王').disabled, false);
  assert.equal(页.选('#重试第一幕').hidden, true);
  env.控制.建楼 = 建楼;
  await 页.开局('季伯常');
  assert.equal(env.聊天.甲.消息[1].data.stat_data.全局.当前路线, '季伯常');
  assert.deepEqual(env.指令, ['/trigger await=true']);
});

test('楼层已创建但变量写入中断时，从原消息恢复并复用已保存设定', async () => {
  const env = 环境(), 页 = env.打开(), 写楼 = env.控制.写楼;
  env.控制.建楼 = async ([消息]) => {
    env.加消息(env.聊天.甲, { ...消息, data: {} });
    throw Error('模拟建楼后报错');
  };
  env.控制.写楼 = async () => { throw Error('模拟写变量失败'); };
  await 页.开局('陆知行');
  assert.equal(env.聊天.甲.消息.length, 2);
  assert.deepEqual(env.指令, []);
  assert.equal(页.选('#开局-王').disabled, true);
  页.关();
  const 重开 = env.打开();
  await 重开.初始化开局进度();
  assert.equal(重开.选('#重试第一幕').hidden, false);
  env.控制.写楼 = 写楼;
  await 重开.重试第一幕();
  assert.deepEqual(env.聊天.甲.消息[1].data.stat_data, 初始设定());
  assert.equal(env.聊天.甲.消息.filter(m => m.role === 'user').length, 1);
  assert.equal(env.聊天.甲.变量['星陨之后·结构2·开局写入中'], undefined);
  assert.equal(重开.选('#重试第一幕').hidden, true);
});

test('等待生成期间阻止重复点击，取消后可从重开的界面重试一次', async () => {
  const env = 环境(), 页 = env.打开();
  let 取消;
  env.控制.生成 = () => new Promise((_, reject) => { 取消 = reject; });
  const 首次 = 页.开局('陆知行');
  await new Promise(resolve => setImmediate(resolve));
  await 页.开局('陆知行');
  await env.打开().重试第一幕();
  assert.deepEqual(env.指令, ['/trigger await=true']);
  取消(Error('模拟取消生成'));
  await 首次;
  assert.equal(页.选('#重试第一幕').hidden, false);
  const 重开 = env.打开();
  await 重开.初始化开局进度();
  env.控制.生成 = async () => {
    env.加消息(env.聊天.甲, { role: 'assistant', message: '第一幕已经到达。' });
    throw Error('模拟回复写入后报错');
  };
  await 重开.重试第一幕();
  assert.equal(重开.选('#重试第一幕').hidden, true);
  assert.match(重开.选('#开局进度').textContent, /第一幕已写入/);
  assert.deepEqual(env.指令, ['/trigger await=true', '/trigger await=true']);
  assert.equal(env.聊天.甲.消息.filter(m => m.role === 'user').length, 1);
});

test('新版归档只有第 0 楼时可恢复设定，空助手楼从原回复位置重试', async () => {
  const env = 环境(), 页 = env.打开();
  env.聊天.甲.消息[0].data.stat_data = 初始设定('季伯常');
  await 页.初始化开局进度();
  assert.match(页.选('#开局进度').textContent, /原开局消息缺失/);
  env.控制.生成 = async () => env.加消息(env.聊天.甲, { role: 'assistant', message: '<StatusPlaceHolderImpl/>' });
  await 页.重试第一幕();
  assert.match(env.聊天.甲.消息[1].message, /季伯常路线.*灾变后三个月/);
  assert.match(env.聊天.甲.消息[1].message, /已经带好行李/);
  assert.equal(页.选('#重试第一幕').hidden, false);
  env.控制.生成 = async () => { env.聊天.甲.消息[2].message = '第一幕已经到达。'; };
  await 页.重试第一幕();
  assert.deepEqual(env.指令, ['/trigger await=true', '/regenerate await=true']);
  assert.equal(env.聊天.甲.消息.length, 3);
});

test('结构1或缺版本的旧归档不重试、不覆盖，也不接受新版暂存替换版本依据', async () => {
  for (const 版本 of [1, undefined]) {
    const env = 环境(), 旧 = 初始设定();
    if (版本 === undefined) delete 旧.全局.结构版本;
    else 旧.全局.结构版本 = 版本;
    env.聊天.甲.消息[0].data.stat_data = 旧;
    env.聊天.甲.变量['星陨之后·结构2·开局写入中'] = { 编号: '伪新版', 数据: { stat_data: 初始设定() } };
    env.加消息(env.聊天.甲, { role: 'user', message: '【开局】陆知行路线｜灾变后三个月',
      extra: { xingyun_opening: '伪新版' }, data: { stat_data: 初始设定() } });
    const 前 = JSON.stringify(env.聊天.甲), 页 = env.打开();
    await 页.初始化开局进度();
    assert.match(页.选('#提示').textContent, /旧版继续，或新建聊天/);
    assert.equal(页.选('#重试第一幕').hidden, true);
    assert.equal(页.选('#开局-王').disabled, true);
    await 页.重试第一幕();
    await 页.开局('季伯常');
    assert.equal(JSON.stringify(env.聊天.甲), 前);
    assert.deepEqual(env.指令, []);
  }
});

test('等待框架时重读原归档版本，旧聊天拒写不影响新聊天另开', async () => {
  const env = 环境();
  let 放行;
  const 页 = env.打开({ waitGlobalInitialized: () => new Promise(resolve => { 放行 = resolve; }) });
  const 任务 = 页.开局('陆知行');
  await new Promise(resolve => setImmediate(resolve));
  const 旧 = 初始设定();
  旧.全局.结构版本 = 1;
  env.聊天.甲.消息[0].data.stat_data = 旧;
  const 前 = JSON.stringify(env.聊天.甲);
  放行(); await 任务;
  assert.equal(JSON.stringify(env.聊天.甲), 前);
  assert.deepEqual(env.指令, []);
  env.切换('乙');
  await env.打开().开局('陆知行');
  assert.equal(env.聊天.乙.消息[1].data.stat_data.全局.结构版本, 2);
  assert.deepEqual(env.指令, ['/trigger await=true']);
});

test('无新版开局归档的已有聊天不会被新版开局接管', async () => {
  const env = 环境();
  env.加消息(env.聊天.甲, { role: 'user', message: '继续旧冒险。', data: {} });
  const 前 = JSON.stringify(env.聊天.甲), 页 = env.打开();
  await 页.初始化开局进度();
  await 页.重试第一幕();
  assert.match(页.选('#提示').textContent, /旧版继续，或新建聊天/);
  assert.equal(JSON.stringify(env.聊天.甲), 前);
  assert.deepEqual(env.指令, []);
});

test('用酒馆原生入口完成第一幕后，界面收起重试按钮', async () => {
  const env = 环境(), 页 = env.打开();
  env.控制.生成 = async () => {};
  await 页.开局('陆知行');
  assert.equal(页.选('#重试第一幕').hidden, false);
  env.加消息(env.聊天.甲, { role: 'assistant', message: '第一幕已经到达。' });
  env.发事件('received', 2);
  assert.equal(页.选('#重试第一幕').hidden, true);
});

test('创建开局楼时切换聊天，不会在另一个聊天归档或生成', async () => {
  const env = 环境(), 页 = env.打开();
  env.控制.建楼 = async ([消息]) => {
    env.加消息(env.聊天.甲, 消息);
    env.切换('乙');
  };
  await 页.开局('陆知行');
  assert.equal(env.聊天.乙.消息.length, 1);
  assert.deepEqual(env.聊天.乙.消息[0].data, {});
  assert.deepEqual(env.指令, []);
  env.切换('甲');
  const 原页 = env.打开();
  await 原页.初始化开局进度();
  assert.equal(原页.选('#重试第一幕').hidden, false);
  await 原页.重试第一幕();
  assert.equal(env.聊天.甲.消息.length, 3);
  assert.deepEqual(env.指令, ['/trigger await=true']);
});

test('内存打包的开局模板包含重试按钮，脚本通过语法检查', () => {
  const html = buildCard().data.first_mes;
  assert.match(html, /id="重试第一幕"[^>]*>重试第一幕/);
  const [, js] = /<script>([\s\S]*?)<\/script>/.exec(html);
  assert.doesNotThrow(() => new Script(js));
});

test('发布包开局先解除未公开的名分伴侣，再同步仍公开的关系', () => {
  const html = buildCard().data.first_mes;
  const 生成脚本 = 源码('路线预览') + html.slice(html.indexOf('  const 值 = id'), html.indexOf('  const 恢复开局消息 = '));
  const 固定人物 = [['陆知行', '男'], ['沈曼丽', '女'], ['赵德华', '男'], ['苏婉', '女']]
    .map(([名, 性别]) => ({ 名, 性别, 亲: '同行者', 支线: [], 能: { 系别ID: 'space', 品级: 'A' } }));
  const 生成 = (填写, 名分, 开局时间 = { 天: 0, 灾前: true }, 自加) => structuredClone(runInNewContext(生成脚本 + '\n生成("陆知行").stat;', {
    document: { getElementById: id => ({ value: 填写[id] ?? '' }) },
    读改名: () => ({ 陆知行: { 姓: '顾', 名: '明' }, 季伯常: {} }),
    全名: (改, 姓, 名) => (改.姓 || 姓) + (改.名 || 名),
    关系: ['暧昧', '秘密恋人', '恋人', '夫妻'],
    选: 键 => ({ checked: true, value: 键 === '#聚落规模' ? '无' : '季伯常' }),
    选全: () => [], 读伴侣: 名 => 名分[名] ?? [], 读同行者: () => [
      { 姓名: '林悦', 性别: '女', 状态: '同行', 异能: '', 名分伴侣: '陈默', 心上人: '陈默 52 恋人 不公开', ...自加 },
      { 姓名: '陈默', 性别: '男', 状态: '同行', 异能: '', 名分伴侣: 自加 ? '' : '林悦' },
    ],
    时: () => 开局时间, 当前时间: '灾变前一天', 人物表: 固定人物, 地图表: [],
    规范外在, 标准年龄: () => 0, 开局阶位数值, 规范异能, 品级: ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'], 品级上限, 生存初值: {}, 默认感染抗性: 40,
    校验女性名分伴侣: (_名, 值) => 值 || '无',
    开局补全明细: () => [], 保存开局缺项: () => {},
  }));

  const 填写 = {
    '沈曼丽-心上人': '赵德华 60 夫妻 未公开\n赵德华 62 夫妻\n公开 40 暧昧',
    '苏婉-心上人': '赵德华 51 夫妻\n顾明 80 秘密恋人',
  };
  const { 人物, 开局 } = 生成(填写, { 沈曼丽: ['赵德华'], 赵德华: ['沈曼丽', '苏婉'], 陆知行: ['苏婉'] });
  for (const 名 of ['陆知行', '赵德华', '陈默']) {
    assert.equal(人物[名].外在.衣着, undefined);
    assert.doesNotMatch(开局.待补全.filter(项 => 项.startsWith(名 + '：')).join('\n'), /衣着/);
  }
  assert.equal(人物.林悦.外在.衣着.上身, '');
  assert.match(开局.待补全.filter(项 => 项.startsWith('林悦：')).join('\n'), /衣着/);
  assert.match(开局.待补全.filter(项 => 项.startsWith('陈默：')).join('\n'), /内心话/);
  const 明细 = 开局补全明细(['陈默：衣着（上身、下身、内衣、袜鞋）；内心话', '林悦：衣着（上身、下身、内衣、袜鞋）'], 人物);
  assert.equal(明细.filter(项 => 项.路径[1] === '陈默' && 项.路径.includes('衣着')).length, 0);
  assert.equal(明细.filter(项 => 项.路径[1] === '林悦' && 项.路径.includes('衣着')).length, 4);
  assert.ok(明细.some(项 => 项.路径[1] === '陈默' && 项.路径.includes('内心话')));
  assert.equal(人物.沈曼丽.情感.名分伴侣, '无');
  assert.deepEqual(人物.沈曼丽.情感.心上人.赵德华, { 爱意: 62, 关系: '夫妻', 公开: false });
  assert.equal(人物.沈曼丽.情感.心上人.公开.公开, undefined);
  assert.equal(人物.赵德华.名分伴侣, '苏婉');
  assert.equal(人物.苏婉.情感.名分伴侣, '赵德华');
  assert.equal(人物.苏婉.情感.心上人.赵德华.公开, true);
  assert.equal(人物.陆知行.名分伴侣, '无');
  assert.equal(人物.苏婉.情感.与陆知行关系, '秘密恋人');
  assert.equal(人物.苏婉.情感.与陆知行关系公开, false);
  assert.equal(人物.苏婉.情感.爱意, 80);
  assert.doesNotMatch(开局.待补全.join('\n'), /苏婉[^\n]*对陆知行的爱意/);
  assert.equal(人物.林悦.情感.名分伴侣, '无');
  assert.equal(人物.陈默.名分伴侣, '无');
  assert.equal(人物.林悦.情感.心上人.陈默.公开, false);

  for (const 名分 of [{ 沈曼丽: ['赵德华'] }, { 赵德华: ['沈曼丽'] }]) {
    const 人 = 生成(填写, 名分).人物;
    assert.equal(人.沈曼丽.情感.名分伴侣, '无');
    assert.equal(人.赵德华.名分伴侣, '无');
  }
  for (const [人, 分, 行, 期望, 待补] of [
    ['', '72', '', undefined, false], ['无', '', '', undefined, false],
    ['', '', '陈默 52 恋人 未公开', 52, false],
    ['陈默', '72', '', 72, false], ['陈默', '', '', undefined, true],
    ['陈默', '0', '陈默 52 恋人 未公开', 0, false],
    ['陈默', '', '陈默 52 恋人 未公开', 52, false],
    ['陈默', '72', '陈默 52 恋人 未公开', 72, false],
    ['顾明', '72', '', 72, false], ['陆知行', '', '', undefined, true], ['季伯常', '72', '', 72, false],
  ]) {
    const 自加 = { 心爱之人: 人, 心爱之人爱意: 分, 心上人: 行, 名分伴侣: '', 爱意: '99' };
    const 档 = 生成({}, {}, undefined, 自加), 情 = 档.人物.林悦.情感;
    const 名 = 人 === '顾明' ? '陆知行' : 人;
    const 缺 = 档.开局.待补全.find(x => x.startsWith('林悦：')).match(/对[^；]+的爱意/g) ?? [];
    assert.deepEqual(缺, 待补 ? ['对' + 名 + '的爱意'] : []);
    assert.equal(情.爱意, 名 === '陆知行' ? 期望 : undefined);
    assert.equal(情.心上人.陆知行, undefined);
    if (名 === '陆知行') assert.equal(情.心爱之人, 名);
    else if (行 || (名 && 名 !== '无')) assert.equal(情.心上人[名 || '陈默'].爱意, 期望);
    else assert.deepEqual(情.心上人, {});
    if (行) assert.deepEqual(情.心上人.陈默, { 爱意: 期望, 关系: '恋人', 公开: false });
  }
  const 公开 = 生成({ '沈曼丽-心上人': '赵德华 60 夫妻 公开' }, { 沈曼丽: ['赵德华'] }).人物;
  assert.equal(公开.赵德华.名分伴侣, '沈曼丽');
  assert.equal(公开.沈曼丽.情感.心上人.赵德华.公开, true);
  assert.throws(() => 生成({ '沈曼丽-心上人': '赵德华 60 夫妻 公开 未公开' }, {}), /沈曼丽对赵德华.*只保留一种/);

  const 自选 = 生成({ '陆知行-阶位': '2' }, {}, { 天: 90, 最高阶: 4 });
  assert.equal(自选.人物.陆知行.能力池.生命上限, 121);
  assert.equal(自选.人物.陆知行.能力池.灵气值, 55);
  assert.equal(自选.人物.陆知行.实力.五维.体质, 12);
  assert.equal(自选.人物.陆知行.实力.技能, undefined);
  assert.equal(自选.全局.结构版本, 2);
  assert.doesNotMatch(自选.开局.待补全.join('\n'), /能力池上限|陆知行：[^\n]*阶位/);
  assert.match(自选.开局.待补全.join('\n'), /苏婉：[^\n]*阶位/);
});

test('仅修复新版待首幕的旧模板，结构1或缺版本聊天绝不自动替换', async () => {
  const 卡 = buildCard().data;
  const 结算脚本 = 卡.extensions.tavern_helper.scripts.find(项 => 项.name.endsWith('_结算')).content;
  const 段 = 结算脚本.slice(结算脚本.indexOf('const 开局页标题'), 结算脚本.indexOf('  // ---------- 五、挂载'));
  const 旧页 = '```html\n<title>星陨之后·开局档案</title>\n<script>window.__星陨开局__ = {}</script>\n```';
  const 变量 = { stat_data: 初始设定() };
  const 楼 = [{ role: 'assistant', swipes: [旧页], swipe_id: 0 }, { role: 'user', message: '【开局】陆知行路线｜灾变后三个月' }];
  let 切换;
  const 写入 = [];
  runInNewContext(段 + '\n挂旧开局页恢复();', {
    window: { parent: { document: { body: { dataset: {} } } } },
    SillyTavern: { getCurrentChatId: () => '旧档' },
    getLastMessageId: () => 楼.length - 1,
    getChatMessages: 楼层 => [楼[楼层]], getVariables: () => 变量,
    getCharacter: async () => ({ first_messages: [卡.first_mes] }),
    setChatMessages: async ([变更]) => {
      写入.push(structuredClone(变更));
      楼[变更.message_id].swipes[变更.swipe_id] = 变更.message;
    },
    tavern_events: { CHAT_CHANGED: 'chat' }, eventOn: (_name, fn) => { 切换 = fn; return { stop() {} }; },
    $: () => ({ one() {} }), 变量块: /<UpdateVariable>[\s\S]*?<\/UpdateVariable>/g,
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(写入, [{ message_id: 0, swipe_id: 0, message: 卡.first_mes }]);
  assert.deepEqual(变量.stat_data, 初始设定());
  楼[0].swipes[0] = 旧页;
  for (const 版本 of [1, undefined]) {
    if (版本 === undefined) delete 变量.stat_data.全局.结构版本;
    else 变量.stat_data.全局.结构版本 = 版本;
    const 前 = JSON.stringify(变量);
    await 切换();
    assert.equal(写入.length, 1);
    assert.equal(楼[0].swipes[0], 旧页);
    assert.equal(JSON.stringify(变量), 前);
  }
  变量.stat_data.全局.结构版本 = 2;
  楼.push({ role: 'assistant', message: '这里已有第一幕。' });
  await 切换();
  assert.equal(写入.length, 1);
  assert.equal(楼[0].swipes[0], 旧页);
});
