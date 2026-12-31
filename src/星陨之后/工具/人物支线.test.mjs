import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCard } from './打包.mjs';

const { data } = buildCard();
const entries = data.character_book.entries;
const 世界书标记 = entries.find(项 => 项.id === 117).content;
const 状态标记 = entries.find(项 => 项.id === 85).content;
const 脚本 = data.extensions.tavern_helper.scripts.find(项 => 项.name.endsWith('_结算')).content.replace(
  /  if \(typeof \$ === 'function'\) \$\(\(\) => \{ 挂载\(\); \}\); else 挂载\(\);/,
  '  globalThis.测试 = { 形成人物焦点, 挂MVU状态提示 };',
);

function 档案() {
  const 居所 = '基地·医务室';
  return {
    全局: { 当前路线: '陆知行' }, 开局: { 已完成: true, 待补全: [], 改名: { 季伯常: { 姓: '周', 名: '远山' } } },
    世界: { 天数: 240, 时间: '10:00', 当前地点: 居所 }, 聚落: { 名称: '基地' }, 记录: {},
    人物: Object.fromEntries(Object.entries({
      陆知行: {}, 季伯常: {}, 沈曼青: { 支线: { 实验站: { 阶段: 2, 备注: '已收到邀请函。' }, 种公: { 阶段: 1, 备注: '在旧巡逻路上见过异常脚印。' } } },
      沈清禾: { 支线: { 归队: { 阶段: 0 } } }, 沈清溪: {}, 沈曼丽: {}, 赵德华: {},
      苏婉: { 情感: { 爱意: 39, 爱意历史最高: 80, 堕落: 3 }, 实力: { 主异能: { 名称: '治愈', 品级: 'S' } }, 外在: { 衣着: { 上身: '灰外套' } } },
      沈峥: {}, 叶甜: {},
    }).map(([名, 特征]) => [名, { 状态: '在聚落', 身体: '健全', 位置: 居所, ...特征 }])),
  };
}

function 环境(消息 = []) {
  const 事件 = new Map();
  const 日志 = [];
  const 选项 = { 聊天: '新聊天' };
  const 注册 = (类型, 函数) => { 事件.set(类型, 函数); return { stop() {} }; };
  const ctx = {
    console: { warn: (...args) => { throw Error(String(args)); }, debug: (...args) => 日志.push(args) },
    window: {}, $: () => ({ one() {} }), SillyTavern: { getCurrentChatId: () => 选项.聊天 },
    tavern_events: {
      GENERATION_AFTER_COMMANDS: 'commands', GENERATION_ENDED: 'end', GENERATION_STOPPED: 'stop',
      CHAT_CHANGED: 'switch', CHAT_COMPLETION_PROMPT_READY: 'chat', GENERATE_AFTER_COMBINE_PROMPTS: 'text',
    },
    eventOn: 注册, eventMakeFirst: 注册, eventMakeLast: 注册,
    getLastMessageId: () => 消息.length - 1,
    getChatMessages: (id, filter) => {
      const [始, 到] = typeof id === 'number' ? [id, id] : id.split('-').map(Number);
      return 消息.map((项, message_id) => ({ ...项, message_id })).slice(始, 到 + 1)
        .filter(项 => (!filter?.role || 项.role === filter.role) && (!filter?.hide_state || !项.is_hidden));
    },
    getVariables: ({ message_id }) => ({ stat_data: 消息[message_id]?.状态 }),
  };
  runInNewContext(脚本, ctx);
  const 提示 = ({ dryRun = false, 重复 = false, 额外 = '' } = {}) => {
    const chat = [{ role: 'system', content: [状态标记, 世界书标记, 重复 ? 世界书标记 : '', 额外].join('\n') }];
    事件.get('chat')({ chat, dryRun });
    return chat[0].content;
  };
  return { ...ctx.测试, 事件, 选项, 日志, 提示 };
}

test('归档条目停用，十二个情感条目仅启用占位开关', () => {
  assert.equal(世界书标记, '[XY_MVU_CHARACTER_CONTEXT]');
  const 旧 = entries.filter(项 => /^\[(人物|支线)\]/.test(项.comment) && 项.id !== 19);
  assert.equal(旧.length, 46);
  const 情感 = new Set([61,62,90,91,92,93,94,95,96,97,98,99]);
  for (const 项 of 旧) {
    assert.equal(项.enabled, 情感.has(项.id), 项.comment);
    if (情感.has(项.id)) assert.equal(项.content, `[XY_EMOTION_${项.id}]`);
  }
  assert.doesNotMatch(脚本, /同步关键词|updateWorldbookWith|setLorebookEntries/);
});

test('泛词、人物点名和任意巡逻不会加载支线，专属线索按当前阶段挑选', () => {
  const { 形成人物焦点 } = 环境();
  const s = 档案();
  const 问 = 文 => 形成人物焦点(s, 文, -1, 'normal', false);
  for (const 文 of ['派一支小队巡逻，看看谁突破了。', '问苏婉有没有突破', '找沈曼青说话', '讨论今天的研究合作', '打听谁刚归队']) assert.equal(问(文).支线, undefined, 文);
  assert.match(问('找沈曼青谈陆文渊的邀请。').正文, /支线：沈曼青·实验站。阶段 2.*已收到邀请函/);
  assert.doesNotMatch(问('找沈曼青谈陆文渊的邀请。').正文, /种公|阶段 3|阶段 4|阶段 5/);
  assert.match(问('问沈曼青巡逻队有没有见过种公').正文, /支线：沈曼青·种公。阶段 1/);
  assert.doesNotMatch(问('问沈曼青巡逻队有没有见过种公').正文, /实验站/);
  assert.match(问('问沈清禾雷骁留下的呼号').正文, /阶段 0.*可选征兆/);
  assert.equal(问('不要调查沈曼青和陆文渊的事').支线, undefined);
  assert.equal(问('我不去调查沈曼青和陆文渊的事').支线, undefined);
  s.世界.天数 = 90;
  assert.equal(问('找沈曼青问陆文渊的邀请。').支线, undefined);
  s.世界.天数 = 240;
  s.势力 = { 第三实验站: { 状态: '覆灭' } };
  assert.equal(问('找沈曼青问陆文渊的邀请。').支线, undefined);
  assert.equal(s.人物.沈清禾.支线.归队.阶段, 0);
});

test('称呼、改名、阶段分段和专题按候选及角色状态限制', () => {
  const { 形成人物焦点 } = 环境();
  const s = 档案();
  const 问 = 文 => 形成人物焦点(s, 文, -1, 'normal', false);
  assert.match(问('问嫂子现在怎么样。').正文, /焦点 NPC：叶甜。/);
  assert.match(问('沈清溪说：“嫂子，听我讲。”').正文, /焦点 NPC：沈清溪、苏婉。/);
  assert.match(问('找周远山问话').正文, /焦点 NPC：周远山。/);
  assert.match(问('问苏婉的异能和能力。').正文, /苏婉·能力：治愈（S）/);
  s.人物.苏婉.实力.技能 = { 私炼禁术: { 名称: '私炼禁术', 类型: '异能招式', 品级: 'S' } };
  const 旧表问句 = 问('请苏婉说明异能、私炼禁术和能力。').正文;
  assert.match(旧表问句, /苏婉·能力：治愈（S）/);
  assert.doesNotMatch(旧表问句, /私炼禁术/);
  assert.doesNotMatch(问('问苏婉的异能和能力。').正文, /衣着|第 2 段/);
  s.人物.赵德华.外在 = { 衣着: { 上身: '男性测试外套' } };
  assert.doesNotMatch(问('问赵德华的衣着。').正文, /赵德华·衣着|男性测试外套/);
  assert.match(问('问苏婉的衣着。').正文, /苏婉·衣着：灰外套/);
  assert.doesNotMatch(问('问苏婉最近的关系').正文, /爱意第|堕落第|39|80/);
  const 多人 = 问('请苏婉、沈曼青、沈清溪、沈清禾、沈曼丽说明能力、衣着和关系。');
  assert.equal(多人.焦点.length, 3);
  assert.equal(多人.专题.length, 2);
  assert.ok(多人.正文.length <= 1800);
  s.人物.苏婉.状态 = '失散';
  s.人物.苏婉.已知线索 = '只听见未经确认的渡口广播。';
  s.人物.苏婉.暗线 = { 所在: '真实的秘密位置' };
  assert.match(问('打听苏婉的下落').正文, /主角已知线索：只听见未经确认的渡口广播/);
  assert.doesNotMatch(问('问苏婉的异能和圣女的来历').正文, /治愈|秘密位置|支线：/);
});

test('路线和身体状态挡住当前主角支线、错误分支、未确认或已结束阶段', () => {
  const { 形成人物焦点 } = 环境();
  const s = 档案();
  const 问 = 文 => 形成人物焦点(s, 文, -1, 'normal', false);
  assert.equal(问('问陆知行接管据点的经过').支线, undefined);
  assert.match(问('打听周远山的落脚安排').正文, /支线：周远山·风流/);
  s.全局.当前路线 = '季伯常';
  assert.equal(问('打听周远山的落脚安排').支线, undefined);
  assert.match(问('问陆知行接管据点的经过').正文, /支线：陆知行·当家/);
  assert.equal(问('问叶甜如何唤醒沈峥').支线, undefined);
  assert.match(问('问叶甜以后的家庭安排').正文, /唤醒（家）/);
  s.人物.沈峥.身体 = '植物人';
  assert.match(问('问叶甜如何唤醒沈峥').正文, /唤醒。阶段 0/);
  s.人物.沈清禾.支线.归队 = { 阶段: 5, 备注: '她已决定留在基地。' };
  assert.equal(问('问沈清禾雷骁留下的呼号').支线, undefined);
  assert.match(问('和沈清禾回顾归队的结局').正文, /已结束。她已决定留在基地/);
});

test('同场追问、继续、换场及重生成按各自分支快照', () => {
  const 原 = 档案(), 新 = structuredClone(原);
  新.世界.当前地点 = '桥头';
  for (const 人 of Object.values(新.人物)) 人.位置 = '桥头';
  const 楼 = [
    { role: 'assistant', message: '开局页', 状态: 原 },
    { role: 'user', message: '开局' },
    { role: 'assistant', message: '第一幕', 状态: 原 },
    { role: 'user', message: '问沈曼青陆文渊的邀请。' },
    { role: 'assistant', message: '她说了来意。', 状态: 原 },
    { role: 'user', message: '继续问她' },
  ];
  const { 挂MVU状态提示, 事件, 提示, 日志, 选项 } = 环境(楼);
  挂MVU状态提示();
  const 同场 = 提示({ 重复: true });
  assert.match(同场, /焦点 NPC：沈曼青。/);
  assert.match(同场, /实验站。阶段 2/);
  assert.equal((同场.match(/<星陨之后·人物与支线>/g) ?? []).length, 1);
  assert.equal(日志[0][1].命中[0].依据, '同场承接');
  assert.equal(日志[0][1].字符, 同场.match(/<星陨之后·人物与支线>[\s\S]*?<\/星陨之后·人物与支线>/)[0].length);
  楼.push({ role: 'assistant', message: '转场。', 状态: 新 });
  事件.get('commands')('continue');
  assert.doesNotMatch(提示(), /焦点 NPC|实验站/);
  事件.get('commands')('swipe');
  assert.match(提示(), /实验站。阶段 2/);
  楼.push({ role: 'user', message: '继续问她' });
  事件.get('commands')('normal');
  assert.doesNotMatch(提示(), /焦点 NPC|实验站/);
  选项.聊天 = '另一局';
  事件.get('switch')();
  const 另一局 = 档案();
  另一局.开局.改名.季伯常 = { 姓: '陈', 名: '安' };
  楼.splice(0, 楼.length, ...[
    { role: 'assistant', message: '开局页', 状态: 另一局 }, { role: 'user', message: '开局' },
    { role: 'assistant', message: '新一局开始', 状态: 另一局 }, { role: 'user', message: '找周远山或陈安谈一谈' },
  ]);
  const 目前 = 提示({ 额外: '季伯常坐在门外。' });
  assert.match(目前, /焦点 NPC：陈安。/);
  assert.match(目前, /陈安坐在门外/);
  assert.match(目前, /人物\["季伯常"\]|显示名映射 \{"季伯常":"陈安"\}/);
  assert.doesNotMatch(目前, /周远山/);
  const 文本请求 = { prompt: 世界书标记 + 世界书标记, dryRun: true };
  事件.get('text')(文本请求);
  assert.equal((文本请求.prompt.match(/<星陨之后·人物与支线>/g) ?? []).length, 1);
  const 战斗 = [{ role: 'system', content: '承接已结算战果。' }];
  事件.get('chat')({ chat: 战斗, dryRun: false });
  assert.deepEqual(战斗, [{ role: 'system', content: '承接已结算战果。' }]);
});

test('剧情推进预设复用背景中的人物结果，缺失时走同一个筛选入口', () => {
  const s = 档案();
  const 楼 = [
    { role: 'assistant', message: '开局页', 状态: s }, { role: 'user', message: '开局' },
    { role: 'assistant', message: '第一幕', 状态: s }, { role: 'user', message: '问沈曼青陆文渊的邀请' },
  ];
  const { 挂MVU状态提示, 事件, 提示, 日志 } = 环境(楼);
  挂MVU状态提示();
  const 正文 = 提示();
  const 包 = 正文.match(/<星陨之后·人物与支线>[\s\S]*?<\/星陨之后·人物与支线>/)[0];
  const 剧情 = { role: 'system', content: '[XY_MVU_PLOT_CHARACTER_CONTEXT]' };
  const 现成 = [{ ...剧情 }, { role: 'user', content: `<背景设定>\n${包}\n</背景设定>` }];
  事件.get('chat')({ chat: 现成, dryRun: false });
  assert.equal(现成[0].content, '');
  assert.equal(日志.length, 1);
  const 独立 = [{ ...剧情 }, { role: 'user', content: '<背景设定>无</背景设定>' }];
  事件.get('chat')({ chat: 独立, dryRun: false });
  assert.equal(独立[0].content, 包);
  assert.equal(日志[1][1].支线.依据, '相关线索');
});
