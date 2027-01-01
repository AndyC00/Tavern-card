import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildCard } from './打包.mjs';

const { data, first_mes: 兼容开场 } = buildCard();
const { entries } = data.character_book;
const 条目 = id => entries.find(item => item.id === id).content;
const 标记 = [85, 86, 100].map(条目).join('\n');
const 变量示例 = 条目(88);
const 补丁 = '<UpdateVariable><JSONPatch>[{"op":"replace","path":"/世界/天数","value":7}]</JSONPatch></UpdateVariable>';

const 结算 = data.extensions.tavern_helper.scripts.find(item => item.name.endsWith('_结算')).content;
const 内联 = 结算.replace(
  /  if \(typeof \$ === 'function'\) \$\(\(\) => \{ 挂载\(\); \}\); else 挂载\(\);/,
  '  挂MVU状态提示();',
);

function 测试状态(天数 = 7, 主角 = '陆知行') {
  return {
    全局: { 当前路线: 主角 },
    开局: { 已完成: true, 改名: { 季伯常: { 名: '今安' } }, 待补全: [] },
    世界: { 天数, 时间: '18:00', 当前地点: '渡口', 天气: '阴天', 灵气浓度: '普通', 危险等级: '低',
      地图: { 渡口: { 风险: '水深' }, 荒地: { 风险: '浓雾' } } },
    人物: {
      [主角]: { 状态: '同行', 位置: '渡口', 能力池: { 生命: 0, 体力: 30 }, 实力: { 阶位: 2 }, 装备: { 武器: '装备_刃' },
        伤势: { 腿伤: { 等级: '重伤' } }, 异常状态: { 虚弱: { 剩余: '2h' } } },
      同行者: { 状态: '同行', 位置: '渡口', 能力池: { 生命: 53 }, 支线: { 回家: { 阶段: 0 } } },
      远人: { 状态: '失散', 位置: '荒地', 能力池: { 生命: 74 }, 暗线: { 近况: '失散角色的近况' } },
      未点名: { 状态: '外出', 位置: '荒地', 能力池: { 生命: 49 }, 内心话: '无关内心' },
    },
    聚落: { 名称: '无', 设施: {}, 流言: { rumour: { 标题: '无关流言' } } },
    物资: { 库存: {
      装备_刃: { 名称: '刃', 数量: 1, 归属: 主角, 位置: '已装备' },
      仓库_药: { 名称: '退热药', 数量: 3, 归属: '聚落', 位置: '仓库' },
      仓库_闲置: { 名称: '桌布', 数量: 2, 归属: '聚落', 位置: '仓库' },
    }, 交易记录: ['无关交易'] },
    记录: { 当前目标: '查水路', 最近事件: [], 归档事件: ['无关归档'], 结算: { 报告天数: -1, 报告: '' } },
    战斗: { 战报: [{ 骰点: [53] }] },
  };
}

function 环境(楼层) {
  const 事件 = new Map();
  const 报告 = [];
  const 状态 = { 聊天: 'a', 读楼数: 0 };
  const 注册 = (名, 回调) => { 事件.set(名, 回调); return { stop() {} }; };
  runInNewContext(内联, {
    window: {}, $: () => ({ one() {} }),
    console: { warn: (...内容) => 报告.push(内容) },
    SillyTavern: { getCurrentChatId: () => 状态.聊天 },
    tavern_events: {
      GENERATION_AFTER_COMMANDS: 'commands', GENERATION_ENDED: 'end', GENERATION_STOPPED: 'stop', CHAT_CHANGED: 'switch',
      WORLDINFO_ENTRIES_LOADED: 'world',
      CHAT_COMPLETION_PROMPT_READY: 'chat', GENERATE_AFTER_COMBINE_PROMPTS: 'text',
    },
    eventOn: 注册, eventMakeFirst: 注册, eventMakeLast: 注册,
    getLastMessageId: () => 楼层.length - 1,
    getChatMessages: (id, 选项) => {
      const 消息 = typeof id === 'string' ? 楼层.slice(0, Number(id.split('-').at(-1)) + 1) : 楼层.slice(id, id + 1);
      return 选项?.role ? 消息.filter(m => m.role === 选项.role) : 消息;
    },
    getVariables: opt => { 状态.读楼数++; return 楼层[opt.message_id]?.变量 ? { stat_data: 楼层[opt.message_id].变量 } : {}; },
  });
  const 发 = (messages = [{ role: 'system', content: 标记 + '\n' + 变量示例 }]) => {
    事件.get('chat')({ chat: messages });
    return messages;
  };
  return { 事件, 报告, 状态, 发 };
}

const 正文快照 = 文本 => 文本.match(/<星陨之后·当前变量>[\s\S]+?<\/星陨之后·当前变量>/)?.[0];

test('相关女性与待确认性别NPC携带已有外貌，远处未参与者不带外貌', () => {
  const s = 测试状态();
  s.人物.林晓雨 = { 性别: '女', 状态: '同行', 位置: '渡口', 外在: {
    外貌备注: '发色：黑色；身高：166 cm', 固有外貌: { 发色: '银色', 五官: '左眉有痣' },
  } };
  s.人物.来客 = { 性别: '未知', 状态: '同行', 位置: '渡口', 外在: { 外貌备注: '发型：短发' } };
  s.人物.远人.外在 = { 固有外貌: { 五官: '远人秘密外貌' } };
  const 环 = 测试世界书轮次(s, '看林晓雨和来客的外貌。');
  const 文 = 正文快照(环.发()[0].content);
  assert.match(文, /人物\["林晓雨"\]\.性别 "女"/);
  assert.match(文, /人物\["林晓雨"\]\.外在\.固有外貌 .*"发色":"银色".*"身高":"166 cm"/);
  assert.match(文, /人物\["来客"\]\.性别 "未知"/);
  assert.match(文, /人物\["来客"\]\.外在\.固有外貌 .*"发型":"短发"/);
  assert.doesNotMatch(文, /远人秘密外貌/);
  assert.equal(s.人物.来客.性别, '未知');
  assert.equal(s.人物.林晓雨.外在.固有外貌.身高, undefined, '仅生成提示，不修改玩家快照');
});

test('外貌关键词能展开细则，常驻协议保留新建及旧档出场补录规则', () => {
  for (const 词 of ['外貌', '发型', '性别']) {
    const 提示 = 预览世界书(测试世界书轮次(测试状态(), `查看同行者的${词}。`));
    assert.match(提示[119], /所有女性人物均记录固有外貌/);
  }
  const 协议 = 条目(121);
  assert.match(协议, /新建或再次实际出场/);
  assert.match(协议, /缺项不写/);
  assert.match(协议, /性别未知者待剧情或已知设定明确为女性/);
});

test('通用输出格式首选delta变化量，明确错误写法的兼容与优先级', () => {
  const 格式 = 条目(88);
  assert.match(格式, /replace 改已有项/);
  assert.match(格式, /情感例外[\s\S]*首选 delta[\s\S]*不是新总值/);
  assert.match(格式, /绝对值不超过5按增量/);
  assert.match(格式, /同字段有合法delta时以delta为准/);
  const 示例 = /情感增量示例：(\[[^\n]+\])/.exec(格式);
  const 命令 = JSON.parse(示例[1]);
  assert.deepEqual(命令.map(x => [x.op, x.path.split('/').at(-1), x.value]), [['delta', '爱意', 2], ['delta', '堕落', 1]]);
});

test('刺激和骚扰及时展开情感更新细则与人物反应，连续新影响不必等事件结束', () => {
  const s = 测试状态(90);
  s.人物.苏婉 = { 性别: '女', 状态: '同行', 位置: '渡口', 情感: { 爱意: 40, 爱意历史最高: 40, 堕落: 10, 心上人: {} } };
  for (const 词 of ['刺激', '骚扰']) {
    const 测试 = 测试世界书轮次(s, `我问苏婉刚才受到${词}后的感受。`);
    const 规则 = 预览世界书(测试)[119];
    assert.match(规则, /一般\+1、明显\+2–3、重大\+4–5/);
    assert.match(规则, /不必等事件结束/);
    assert.match(规则, /重复叙述已经记录的旧内容不再增加/);
    assert.doesNotMatch(规则, /事件结束才结算一次/);
    const chat = [{ role: 'system', content: 标记 + 条目(120) }];
    测试.事件.get('chat')({ chat });
    assert.ok(chat.some(x => typeof x.content === 'string' && x.content.includes('<星陨之后·当前情感反应>')));
  }
  assert.match(条目(121), /每轮检查实际发生的刺激或骚扰/);
  assert.match(条目(53), /自愿参与不增加堕落/);
  assert.match(条目(16), /自愿或主动安抚不增加堕落/);
  for (const 文 of [条目(119), 条目(121)]) {
    assert.match(文, /本人不情愿且非本人主动发起/);
    assert.match(文, /仍坚守底线时仅有明确身体反应才可\+1，未见反应不涨/);
    assert.match(文, /两种情况不叠加/);
    assert.doesNotMatch(文, /发生即提交堕落变化|只要本轮实际受到/);
  }
});

test('情感请求聊天、多模态及纯文本都只载入当前反应，更新侧不演出并隐藏当前数值', () => {
  const s = 测试状态();
  s.人物.苏婉 = { 性别: '女', 状态: '同行', 位置: '渡口', 情感: {
    爱意: 42, 爱意历史最高: 87, 堕落: 37, 堕落日: 7, 堕落当日涨幅: 11,
    心上人: { 季伯常: { 爱意: 17, 历史最高: 82, 关系: '无' } }, 与陆知行关系: '夫妻',
  } };
  const 楼 = [{ message_id: 0, role: 'assistant', message: '开局' },
    { message_id: 1, role: 'assistant', message: '苏婉坐在旁边。', 变量: s },
    { message_id: 2, role: 'user', message: '我问苏婉对陆知行的感情。' }];
  const 单轮 = () => 环境(楼);
  const 前缀 = 标记 + 条目(120) + 条目(94) + 条目(95);
  for (const 多模态 of [false, true]) {
    const 环 = 单轮(), chat = [{ role: 'system', content: 多模态 ? [{ type: 'text', text: 前缀 }] : 前缀 }];
    环.事件.get('chat')({ chat }); 环.事件.get('chat')({ chat });
    const text = JSON.stringify(chat);
    assert.equal((text.match(/<星陨之后·当前情感反应>/g) ?? []).length, 1);
    assert.doesNotMatch(text, /XY_EMOTION_|爱意第|堕落第|"爱意"|"历史最高"|"堕落"/);
    assert.match(text, /仍会牵挂|感情未消/);
    assert.equal(s.人物.苏婉.情感.爱意, 42);
  }
  const textEnv = 单轮(), 请求 = { prompt: 前缀 };
  textEnv.事件.get('text')(请求);
  assert.equal((请求.prompt.match(/<星陨之后·当前情感反应>/g) ?? []).length, 1);
  assert.doesNotMatch(请求.prompt, /XY_EMOTION_|"爱意"|"历史最高"|"堕落"/);
  const 更新 = [{ role: 'system', content: 标记 + 条目(87) + 条目(121) }];
  单轮().事件.get('chat')({ chat: 更新 });
  assert.doesNotMatch(JSON.stringify(更新), /<星陨之后·当前情感反应>|"爱意":|"堕落":/);
});

test('情感重生成用回复前快照、续写用选中状态且只出现一份反应', () => {
  const a = 测试状态(), b = 测试状态();
  for (const [s, 值] of [[a, 10], [b, 90]]) s.人物.苏婉 = { 性别: '女', 状态: '同行', 位置: '渡口',
    情感: { 爱意: 值, 爱意历史最高: 值, 堕落: 值, 心上人: {} } };
  const 楼 = [{ message_id: 0, role: 'assistant', message: '开局' },
    { message_id: 1, role: 'assistant', message: '苏婉在旁边。', 变量: a },
    { message_id: 2, role: 'user', message: '我问苏婉对陆知行的感情。', 变量: a },
    { message_id: 3, role: 'assistant', message: '苏婉回应了对陆知行的感情。', 变量: b }];
  const 环 = 环境(楼);
  const 发 = 类型 => {
    环.事件.get('commands')(类型, {}, false);
    const chat = [{ role: 'system', content: 标记 + 条目(120) }]; 环.事件.get('chat')({ chat });
    return chat.map(x => x.content).join('\n');
  };
  assert.match(发('regenerate'), /记住对方照顾人的举动/);
  assert.match(发('continue'), /珍惜相守/);
});

test('欲系成长只在下一楼剧情请求注入一次，纯文本及结构化兼容，更新侧和续写不提示', () => {
  const s = 测试状态();
  s.记录.身体记录回执 = { 轮次: JSON.stringify(['a', 2, 0]), 额度: {}, 近期: [], 欲系修为: {
    女性: { 同行者: { 阶位: 0, 进度: 98, 收益: 6.5, 首醒: { 名称: '火' } } }, 对象: {}, 分组: {},
  } };
  const 楼 = [
    { message_id: 0, role: 'assistant', message: '开局', 变量: s },
    { message_id: 1, role: 'user', message: '继续' },
    { message_id: 2, role: 'assistant', message: '已经发生', 变量: s },
    { message_id: 3, role: 'user', message: '然后呢' },
  ];
  for (const 纯文 of [false, true]) {
    const 环 = 环境(楼); 环.事件.get('commands')('normal', {}, false);
    const 原 = 标记 + 条目(120) + 变量示例;
    const 发 = 文 => {
      if (纯文) { const d = { prompt: 文 }; 环.事件.get('text')(d); return d.prompt; }
      return 环.发([{ role: 'system', content: [{ type: 'text', text: 文 }] }])
        .flatMap(m => typeof m.content === 'string' ? [m.content] : m.content.map(x => x.text)).join('\n');
    };
    const 提示 = 发(原);
    assert.match(提示, /同行者已正式觉醒为一阶火系觉醒者/);
    assert.equal((提示.match(/<星陨之后·修为变化承接>/g) ?? []).length, 1);
    assert.doesNotMatch(提示.match(/<星陨之后·修为变化承接>[\s\S]*?<\/星陨之后·修为变化承接>/)[0], /6.5|98/);
    assert.doesNotMatch(发(条目(87) + 标记 + 变量示例), /<星陨之后·修为变化承接>/);
    环.事件.get('commands')('continue', {}, false);
    assert.doesNotMatch(发(原), /<星陨之后·修为变化承接>/);
    环.事件.get('commands')('normal', { quiet_prompt: '测试' }, false);
    assert.doesNotMatch(发(原), /<星陨之后·修为变化承接>/);
  }
});

test('剧情职责按本次格式条件生效，更新标记保留且格式兼容同轮、独立、工具与结构化应答', () => {
  const 更新 = entries.filter(项 => 项.comment.includes('[mvu_update]'));
  assert.deepEqual(更新.map(项 => 项.id).sort((a, b) => a - b), [87, 88, 119, 121]);
  const 正文 = entries.find(项 => 项.id === 120);
  assert.equal(正文.comment, '[mvu_plot]正文职责');
  assert.equal(正文.constant, true);
  assert.equal(正文.extensions.ignore_budget, true);
  // 迁出的可信开局路径沿用原入口的免预算属性，不能比公共事实更早被裁掉。
  assert.equal(entries.find(项 => 项.id === 100).extensions.ignore_budget, true);
  assert.equal(entries.find(项 => 项.id === 121).extensions.ignore_budget, true);
  assert.match(正文.content, /本次请求若没有《星陨之后·变量输出格式》.*只输出剧情.*不输出变量更新块、JSONPatch 或变量更新分析/);
  assert.match(正文.content, /有该格式时遵循其要求/);
  assert.ok(正文.content.length < 200);
  assert.match(变量示例, /随剧情同轮生成时.*正文末尾只输出一个变量更新块/);
  assert.match(变量示例, /独立变量解析时只提交更新结果.*遵循 MVU 本次请求指定的应答格式/);
  assert.match(变量示例, /工具调用或结构化输出.*不再强制包裹 UpdateVariable 或 JSONPatch 标签/);
  assert.match(变量示例, /无变更的更新结果为 \[\]/);
  assert.match(变量示例, /标签式应答在变量块之后结束回复/);
  assert.doesNotMatch(条目(87), /正文末尾/);
  assert.ok(条目(87).length < 条目(119).length / 4);
});

test('所有普通剧情条目不夹带写变量指令，更新侧保留迁移的路径、必填项与玩法约束', () => {
  for (const 项 of entries.filter(项 => 项.enabled && !/\[mvu_(?:update|plot)\]/.test(项.comment))) {
    assert.doesNotMatch(项.content, /\/(?:记录|人物|世界|聚落|物资|修炼)\/|_\.(?:set|add|assign)\s*\(|"op"\s*:|写进变量|写入状态|更新状态|记入状态|变量更新块|变量路径|XY_MVU_OPENING_UPDATE_CONTEXT/, 项.comment);
  }
  const 更新 = 条目(87) + '\n' + 条目(119) + '\n' + 条目(121);
  for (const 路径 of ['搜刮反馈', '攻城反馈', '攻城来报', '修炼事件反馈', '遭遇反馈', '行程反馈', '时间推进', '身体记录反馈']) {
    assert.ok(更新.includes('/记录/' + 路径), 路径);
  }
  const 协议 = 条目(121);
  const 攻城 = 协议.split('【结算与攻城】')[1].split('【搜刮】')[0];
  for (const 字段 of ['编号', '结果', '伤亡', '工事损失', '死亡人数', '男性死亡', '女性死亡', '证据']) assert.ok(攻城.includes(字段), 字段);
  assert.match(攻城, /攻城实际结束后 add \/记录\/攻城反馈/);
  assert.match(攻城, /信使实际送达特定旧战报时，另用 add \/记录\/攻城来报/);
  assert.match(攻城, /不重交战果或损失/);
  const 搜刮 = 协议.split('【搜刮】')[1].split('【修炼与战斗】')[0];
  for (const 字段 of ['操作', '来源', '风险', '清单', '键', '名称', '分类', '数量', '单位', '重量', '阶位', '晶核来源', '地点']) assert.ok(搜刮.includes(字段), 字段);
  assert.match(搜刮, /武器、防具、饰品逐件提交/);
  assert.match(搜刮, /独立分类确认后玩家点击领取才入包/);
  assert.match(搜刮, /实际时间节点「变化」里用同一路径和值/);
  const 行程 = 协议.split('【行程】')[1].split('【时间与截止】')[0];
  for (const 字段 of ['已确认出发', '完成路段', '本段经过', '停在']) assert.ok(行程.includes(字段), 字段);
  assert.match(行程, /不另交同笔时间或位置/);
  assert.match(协议, /只按当前适用清单路径/);
  assert.match(协议, /玩家已填值优先且不改/);
  assert.match(协议, /不初始化职业、建筑、经营活动或公共库存/);
  assert.match(协议, /可信待补末级初始化例外.*初值只含历史.*同轮真实事件另交反馈加一/);
  assert.match(条目(119), /冲击中人物实际觉醒时，阶位从0改为1/);
  assert.match(条目(119), /「上身」「下身」「内衣」「袜鞋」/);
  assert.match(条目(119), /知情者→觉醒者/);
});

function 发送分侧提示(测试, 侧, 形态) {
  // 按现有 MVU 条目筛选约定构造可见内容；标记不作为命令来源或写入授权。
  const 编号 = 侧 === '剧情' ? [85, 86, 100, 120] : [85, 86, 100, 87, 119, 88, 121];
  const 内容 = 编号.map(条目).join('\n');
  const 重复入口 = 条目(100) + (侧 === '更新' ? '\n' + 条目(121) : '');
  if (形态 === '纯文本') {
    const 数据 = { prompt: 内容 + '\n' + 重复入口 };
    测试.事件.get('text')(数据);
    return 数据.prompt;
  }
  const 消息 = 测试.发([{ role: 'system', content: 形态 === '多模态'
    ? [{ type: 'text', text: 内容 }, { type: 'image_url', image_url: { url: '图像引用' } }, { type: 'text', text: 重复入口 }]
    : 内容 + '\n' + 重复入口 }]);
  if (形态 === '标准') return 消息[0].content;
  assert.deepEqual(消息[0].content[1], { type: 'image_url', image_url: { url: '图像引用' } });
  return 消息[0].content.filter(项 => typeof 项.text === 'string').map(项 => 项.text).join('\n');
}

test('标准、多模态和纯文本两侧共享事实但仅更新侧得到开局路径，替换去重且不改源状态或世界书', () => {
  const s = 测试状态(7, '季伯常');
  s.开局.待补全明细 = [
    { 路径: ['人物', '同行者', '外在', '衣着', '上身'], 说明: '同行者：衣着', 格式: '文字', 时机: '在场' },
    { 路径: ['人物', '同行者', '身体记录', '口腔'], 说明: '同行者：身体记录', 格式: '整数', 时机: '在场' },
    { 路径: ['人物', '远人', '暗线', '近况'], 说明: '远人：暗线', 格式: '文字', 时机: '失散' },
    { 路径: ['人物', '季伯常', '实力', '主异能', '品级'], 说明: '季伯常：异能品级', 格式: '文字', 时机: '在场' },
  ];
  s.记录.结算 = { 报告天数: 7, 报告: '【攻城已结算】潮-7，无人阵亡。' };
  const 原状态 = structuredClone(s), 原世界书 = structuredClone(entries);
  const 路径 = s.开局.待补全明细.map(项 => '/' + 项.路径.join('/'));
  for (const 形态 of ['标准', '多模态', '纯文本']) {
    const 公共 = [];
    for (const 侧 of ['剧情', '更新']) {
      const 测试 = 测试世界书轮次(s, '打听远人的下落，然后看看同行者的衣着。');
      const 文本 = 发送分侧提示(测试, 侧, 形态);
      const 开局 = 文本.match(/<星陨之后·开局补全>[\s\S]*?<\/星陨之后·开局补全>/)?.[0];
      assert.ok(开局, `${形态}/${侧}`);
      assert.equal((文本.match(/<星陨之后·开局补全>/g) ?? []).length, 1);
      assert.doesNotMatch(开局, /\/人物\/|→/);
      for (const 项 of s.开局.待补全明细) assert.ok(开局.includes(项.说明.replaceAll('季伯常', '今安')), `${形态}/${侧}/${项.说明}`);
      assert.doesNotMatch(开局, /季伯常/);
      公共.push(开局);
      assert.match(正文快照(文本), /"天数":7/);
      assert.match(文本, /【攻城已结算】潮-7，无人阵亡/);
      assert.doesNotMatch(文本, /XY_MVU_/);
      if (侧 === '剧情') {
        assert.doesNotMatch(文本, /<星陨之后·开局写入>|\/人物\/|\/记录\/|"op"\s*:|写入状态|写进变量|更新状态/);
      } else {
        const 写入 = 文本.match(/<星陨之后·开局写入>[\s\S]*?<\/星陨之后·开局写入>/)?.[0];
        assert.ok(写入, 形态);
        assert.equal((文本.match(/<星陨之后·开局写入>/g) ?? []).length, 1);
        for (const 项 of 路径) assert.ok(写入.includes(项), `${形态}/${项}`);
        assert.doesNotMatch(写入, /\/人物\/今安\//);
        assert.ok(文本.includes('/记录/搜刮反馈'));
        assert.ok(文本.includes('/记录/攻城来报'));
        assert.ok(文本.includes(变量示例));
      }
      assert.deepEqual(s, 原状态);
      assert.deepEqual(entries, 原世界书);
    }
    assert.equal(公共[0], 公共[1]);
  }
});

test('开局已补完时所有请求形态都移除更新侧专用空入口，保留更新格式', () => {
  for (const 形态 of ['标准', '多模态', '纯文本']) {
    const 测试 = 测试世界书轮次(测试状态(), '继续。');
    const 文本 = 发送分侧提示(测试, '更新', 形态);
    assert.doesNotMatch(文本, /XY_MVU_|<星陨之后·开局(?:补全|写入)>/);
    assert.ok(文本.includes(变量示例));
  }
});

test('NPC删除隔离旧纪要和最近事件，同名新人新纪要正常注入，历史正文保留', () => {
  const s = 测试状态(), 旧文 = '林晓雨在青竹车站救了队长。', 新文 = '林晓雨在青竹车站加入搜救队。';
  s.记录.最近事件 = [旧文];
  s.记录.纪要 = [{ 编号: 'XY-OLD-NPC', 楼层: 0, 页: 0, 摘要: 旧文, 地点: '青竹车站' }];
  const 楼 = [{ role: 'assistant', message: 旧文, swipe_id: 0, 变量: s }, { role: 'user', message: '在青竹车站生成一个新人物。' }];
  const 环 = 环境(楼);
  assert.match(环.发()[0].content, /XY-OLD-NPC/);
  s.记录.NPC删除记录 = { 林晓雨: { 删除楼层: 0, 删除备选: 0, 删除天数: 8, 身份版本: 1, 历史别称: [], 旧事件: [旧文] } };
  const messages = 环.发([{ role: 'system', content: 标记 + '\n' + 变量示例 }, { role: 'assistant', content: 旧文 }]);
  assert.doesNotMatch(messages[0].content, /XY-OLD-NPC|林晓雨在青竹车站救了队长/);
  assert.equal(messages.find(项 => 项.role === 'assistant').content, 旧文);
  s.记录.NPC删除记录.林晓雨.旧纪要 = ['XY-OLD-NPC'];
  楼[0].message += 新文;
  s.记录.纪要.push({ 编号: 'XY-SAME-FLOOR-NPC', 楼层: 0, 页: 0, 摘要: 新文, 地点: '青竹车站' });
  assert.match(环.发()[0].content, /XY-SAME-FLOOR-NPC/);
  s.人物.林晓雨 = { 性别: '女', 状态: '同行', 位置: '青竹车站', 身份: '新人' };
  const 后文 = 新文 + '随后在青竹车站找到伤员。';
  s.记录.纪要.push({ 编号: 'XY-NEW-NPC', 楼层: 2, 页: 0, 摘要: 后文, 地点: '青竹车站' });
  楼.push({ role: 'assistant', message: 后文, swipe_id: 0, 变量: s }, { role: 'user', message: '问林晓雨青竹车站的事。' });
  const 新提示 = 环.发()[0].content;
  assert.match(新提示, /XY-NEW-NPC/);
  assert.doesNotMatch(新提示, /XY-OLD-NPC/);
});

const 世界书规则编号 = [3, 59, 60, 63, 65, 87, 101, 118, 119];

function 预览世界书(测试, 更改 = () => {}) {
  const 原条目 = entries.filter(项 => 世界书规则编号.includes(项.id)).map(项 => ({
    world: '-星陨之后', uid: 项.id, content: 项.content, constant: 项.constant, disable: !项.enabled,
    position: 项.extensions.position, order: 项.insertion_order, depth: 项.extensions.depth,
  }));
  更改(原条目);
  const 克隆 = structuredClone(原条目);
  const characterLore = [...原条目];
  测试.事件.get('world')({ characterLore, globalLore: [], chatLore: [], personaLore: [] });
  assert.deepEqual(原条目, 克隆);
  for (let i = 0; i < 原条目.length; i++) {
    for (const key of ['position', 'order', 'depth']) assert.equal(characterLore[i][key], 原条目[i][key]);
  }
  return Object.fromEntries(characterLore.filter(项 => 项.constant && !项.disable).map(项 => [项.uid, 项.content]));
}

function 测试世界书轮次(s, 输入, 前文 = '你们走出了门。') {
  return 环境([
    { message_id: 0, role: 'assistant', message: '开局页' },
    { message_id: 1, role: 'assistant', message: 前文, 变量: s },
    { message_id: 2, role: 'user', message: 输入 },
  ]);
}

test('普通回合只带总控核心和当前路线，保留可选条目的原文与禁用设置', () => {
  for (const [主角, 另一位] of [['陆知行', '季伯常'], ['季伯常', '陆知行']]) {
    const 测试 = 测试世界书轮次(测试状态(240, 主角), '我去看看院里有没有多余的水。');
    const 提示 = 预览世界书(测试);
    assert.deepEqual(Object.keys(提示), ['59', '63', '87']);
    assert.match(提示[59], /名分伴侣|只有玩家在状态栏看得到/);
    assert.match(提示[59], /实际经历/);
    assert.match(提示[59], /当前情感反应/);
    assert.doesNotMatch(提示[59], /【二、分段】|例：/);
    assert.ok(提示[59].length < 700);
    assert.ok(提示[63].includes('【共同】'));
    assert.ok(提示[63].includes('【主角的作为】'));
    assert.ok(提示[63].includes(`【${主角}路线】`));
    assert.ok(!提示[63].includes(`【${另一位}路线】`));
    assert.equal(预览世界书(测试, 表 => { 表.find(项 => 项.uid === 63).disable = true; })[63], undefined);
  }
  for (const uid of [3, 60, 65, 101, 118]) assert.equal(entries.find(项 => 项.id === uid).constant, false);
});

test('普通回合保留新版各类写入短入口，专项细则都能在相应场景展开', () => {
  const s = 测试状态(400);
  const 平时 = 预览世界书(测试世界书轮次(s, '我在窗边听风。'));
  assert.equal(平时[87], 条目(87));
  assert.equal(平时[119], undefined);
  assert.ok(平时[87].length < 条目(119).length / 4);
  for (const 入口 of ['时间推进', '身体记录反馈', '支线反馈', '攻城反馈', '物资操作', '势力反馈', '纪要提案', '当前目标']) {
    assert.ok(平时[87].includes(`/记录/${入口}`));
  }
  const 场景 = {
    '通用、职责与时间': '按我的要求快进三天。', '人物建档与状态': '给新队员建档。',
    '能力池与伤势': '先包扎伤口。', '生存、感染与理智': '看看他是否感染。',
    '修炼与技能': '修炼后尝试突破。', '衣着与行动': '换掉弄脏的外套。',
    '身体记录与怀孕': '查看怀孕状态。', '支线与暗线': '打听远人的下落。',
    '情感与契约': '讨论公开的名分伴侣。', '忠诚与效忠': '了解他的忠心。',
    '威胁与攻城': '准备应对丧尸潮。', '聚落人口与民心': '核实新加入的居民人数。',
    '设施与建造': '安排供电设施开工。', '地图与路线': '核对新发现的路段。',
    '聚落规矩与流言': '正式废止旧规矩。', '库存与装备': '把装备放回仓库。',
    '搜刮与交易': '和商队交易。', '势力反馈': '调查第三实验站。',
    '通讯与委托': '通过无线电联系并接受委托。', '近期事件与纪要': '记下这次约定。',
  };
  const 原章节 = [...条目(119).matchAll(/^【([^】]+)】$/gm)].map(m => m[1]);
  assert.deepEqual(原章节, Object.keys(场景));
  for (const [标题, 输入] of Object.entries(场景)) {
    assert.ok(预览世界书(测试世界书轮次(s, 输入))[119]?.includes(`【${标题}】`), 标题);
  }
  const 关系 = 预览世界书(测试世界书轮次(s, 场景.情感与契约))[119];
  assert.match(关系, /女性的名分伴侣.*最多一人/);
  assert.doesNotMatch(关系, /【设施与建造】|【搜刮与交易】/);
  assert.equal(预览世界书(测试世界书轮次(undefined, '继续。'))[119], 条目(119));
});

test('身体反馈核心常驻，增量协议、初始化例外与时间节点在细则和格式中一致', () => {
  const 核心 = 预览世界书(测试世界书轮次(测试状态(400), '我在窗边听风。'))[87];
  assert.match(核心, /add \/记录\/身体记录反馈/);
  assert.match(核心, /最多\s*64\s*项数组/);
  for (const 字段 of ['人物', '项目', '对象', '地点', '时间', '口腔', '阴道', '肛门', '无保护内射']) assert.ok(核心.includes(字段), 字段);
  assert.match(核心, /MVU Function Calling 或 JSONPatch/);
  assert.match(核心, /可选时间.*省略用事件时钟/);
  assert.match(核心, /未出现或阵亡不计，不要求到场或正文摘录/);
  assert.match(核心, /每助手楼层[／/]备选.*最多\s*\+1/);
  assert.match(核心, /脚本固定\+1/);
  assert.match(核心, /最近.*脚本.*AI不可直接修改/);
  assert.match(核心, /续写.*节点共享/);
  assert.match(核心, /同场同部位一次/);
  assert.match(核心, /只增不减/);
  assert.match(核心, /无事件不变/);
  assert.match(核心, /总值只读/);
  for (const 操作 of ['replace', 'add', 'delta', 'remove', 'move']) assert.ok(核心.includes(操作), 操作);
  assert.match(核心, /可信前状态.*具体开局待补字段.*一次.*末级.*非负整数初值/);
  assert.match(核心, /每轮提交前检查女性四项身体事件/);
  assert.match(核心, /身体反馈覆盖所有女性/);
  assert.match(核心, /已存在的未知性别本轮仅补正.*下一轮计数/);
  assert.match(条目(121), /首次建档须明确写性别为「女」/);
  assert.match(条目(121), /同轮即可提交反馈并计数/);
  assert.match(核心, /历史初值与本轮事件分别提交.*另加本次/);
  assert.match(核心, /漏补时脚本沿用现值或0/);
  for (const 文 of [核心, 条目(88), 条目(119), 条目(121)]) assert.doesNotMatch(文, /初始化同轮不叠增|不和同轮增量叠加/);
  assert.match(核心, /保留玩家手动编辑/);
  assert.match(核心, /受孕窗风险.*合法增量/);

  const 细则 = 条目(119).split('【身体记录与怀孕】')[1].split('【支线与暗线】')[0];
  assert.match(细则, /每人每项.*\+1/);
  assert.match(细则, /强度.*篇幅/);
  assert.match(细则, /可信前状态/);
  assert.match(细则, /截断.*不入账/);
  const 格式 = 条目(88);
  const 反馈 = JSON.parse(格式.match(/身体反馈示例：(\[.+\])/)[1]);
  assert.deepEqual(反馈, [{ op: 'add', path: '/记录/身体记录反馈', value: [{ 人物: '苏婉', 项目: '阴道', 对象: '陈明', 地点: '卧室' }] }]);
  const 时间 = JSON.parse(格式.match(/身体时间节点示例：(\[.+\])/)[1]);
  assert.equal(时间[0].path, '/记录/时间推进');
  assert.equal(时间[0].value.节点[0].变化[0].路径, '/记录/身体记录反馈');
  assert.deepEqual(时间[0].value.节点[0].变化[0].值, 反馈[0].value);
  assert.match(格式, /同一事实.*只选一处/);
});

test('身体、部位和反馈关键词展开兼容章节，续写承接而不污染普通回合', () => {
  const s = 测试状态(400);
  for (const 关键词 of ['身体', '身体记录', '身体记录反馈', '口腔', '阴道', '肛门', '内射', '无保护内射', '受孕窗风险']) {
    const 提示 = 预览世界书(测试世界书轮次(s, `查看${关键词}。`))[119];
    assert.match(提示, /【身体记录与怀孕】/, 关键词);
    assert.match(提示, /\/记录\/身体记录反馈/, 关键词);
    assert.doesNotMatch(提示, /【设施与建造】|【搜刮与交易】/, 关键词);
    assert.ok(entries.find(项 => 项.id === 119).keys.includes(关键词), 关键词);
  }
  const 续写 = 测试世界书轮次(s, '继续。', '刚才需要核对身体记录反馈。');
  续写.事件.get('commands')('continue');
  assert.match(预览世界书(续写)[119], /【身体记录与怀孕】/);
  assert.equal(预览世界书(测试世界书轮次(s, '我在窗边听风。'))[119], undefined);
});

test('确认词承接待处理攻城或交易，并按当前分支载入细则', () => {
  const s = 测试状态(400);
  s.聚落 = { 名称: '渡口', 攻城: { 待处理: { '潮-8': { 需玩家: true, 已处理: false, 日期: 400 } } } };
  s.记录.待确认交易 = { 编号: 'trade-1' };
  const 测试 = 测试世界书轮次(s, '就这么办。');
  assert.match(预览世界书(测试)[119], /【威胁与攻城】/);
  assert.match(预览世界书(测试)[119], /【搜刮与交易】/);
  s.聚落.攻城.待处理['潮-8'].已处理 = true;
  delete s.记录.待确认交易;
  assert.equal(预览世界书(测试)[119], undefined);
});

test('开局长版、失散细则和阶位各按场景激活，兼容旧存档与缺失快照', () => {
  const s = 测试状态(1);
  s.开局.时间点 = '陨石当天';
  const 婚礼 = 预览世界书(测试世界书轮次(s, '我走出婚礼大厅。'));
  assert.equal(婚礼[65], 条目(65));
  assert.equal(婚礼[3], 条目(3));
  assert.equal(婚礼[118], undefined);
  assert.doesNotMatch(婚礼[65], /<%/);
  s.世界.天数 = 400;
  const 寻人 = 预览世界书(测试世界书轮次(s, '问问远人的下落。'));
  assert.equal(寻人[118], 条目(118));
  assert.equal(寻人[65], undefined);
  assert.doesNotMatch(寻人[118], /<%|【六、支线的起点】/);
  assert.equal(预览世界书(测试世界书轮次(s, '三天以后。'))[118], 条目(118));
  assert.equal(预览世界书(测试世界书轮次(s, '比较那头异兽的实力。'))[3], 条目(3));
  s.开局.待补全 = ['旧版待补项目'];
  assert.equal(预览世界书(测试世界书轮次(s, '继续。'))[65], 条目(65));
  const 缺失 = 预览世界书(测试世界书轮次(undefined, '继续。'));
  for (const uid of [3, 59, 63, 65, 101]) assert.equal(缺失[uid], 条目(uid));
  assert.equal(缺失[60], undefined);
  assert.equal(缺失[118], undefined);
});

test('对他人的爱意世界书只含占位符，对象阶段由请求脚本提供', () => {
  const s = 测试状态(400);
  s.人物.沈曼丽 = { 性别: '女', 状态: '在聚落', 位置: '渡口', 情感: { 心上人: {
    赵德华: { 爱意: 47, 历史最高: 82 }, 季伯常: { 爱意: 84, 历史最高: 84 },
  } } };
  s.人物.赵德华 = { 性别: '男', 状态: '在聚落', 位置: '渡口' };
  s.人物.苏婉 = { 性别: '女', 状态: '在聚落', 位置: '渡口', 情感: { 心上人: {} } };
  const 提示 = 预览世界书(测试世界书轮次(s, '我问沈曼丽对赵德华的感情。'));
  assert.equal(提示[59], 条目(59));
  assert.equal(条目(60), '[XY_EMOTION_60]');
  assert.equal(提示[60], undefined);
  assert.doesNotMatch(条目(60), /【五｜80–99｜深爱】|^- 苏婉：/m);
  const 新关系 = 预览世界书(测试世界书轮次(s, '赵德华向苏婉示好。'))[60];
  assert.equal(新关系, undefined);
});

test('忠心切到当前分档，同场代词与重生成读取正确分支', () => {
  const s = 测试状态(400);
  s.人物.赵德华 = { 性别: '男', 状态: '在聚落', 位置: '渡口', 忠诚: { 忠心: 75 } };
  const 测试 = 测试世界书轮次(s, '把这件差事交给他。', '赵德华站在旁边等交代。');
  const 忠心 = 预览世界书(测试)[101];
  assert.match(忠心, /60–79 \| 可靠/);
  assert.match(忠心, /^1\. 赵德华：/m);
  assert.doesNotMatch(忠心, /80–99 \| 死忠|^2\. 沈峥：/m);
  assert.equal(预览世界书(测试世界书轮次(s, '招募一个新队员。'))[101], 条目(101));
  const 新状态 = structuredClone(s);
  新状态.人物.赵德华.忠诚.忠心 = 85;
  const 重生成 = 环境([
    { message_id: 0, role: 'assistant', message: '开局页' },
    { message_id: 1, role: 'assistant', message: '赵德华过来了。', 变量: s },
    { message_id: 2, role: 'user', message: '我将守门交给赵德华。' },
    { message_id: 3, role: 'assistant', message: '他应了下来。', 变量: 新状态 },
  ]);
  重生成.事件.get('commands')('regenerate');
  assert.match(预览世界书(重生成)[101], /60–79 \| 可靠/);
  重生成.事件.get('commands')('normal');
  assert.match(预览世界书(重生成)[101], /80–99 \| 死忠/);
});

test('提示词剔除完整开局页，保留前后的正文和其他 HTML', () => {
  const 规则 = data.extensions.regex_scripts.find(项 => 项.id === '5f1c2b7e-9a41-4d0e-8c3a-7b2e1f0a9d61');
  assert.equal(规则.promptOnly, true);
  const 边界 = 规则.findRegex.lastIndexOf('/');
  const 正则 = new RegExp(规则.findRegex.slice(1, 边界), 规则.findRegex.slice(边界 + 1));
  const 前文 = '```html\n<!DOCTYPE html>\n<title>其他页面</title>\n</html>\n```\n开场前的正文';
  const 后文 = '开场后的正文';
  assert.equal(兼容开场, data.first_mes);
  const 旧档开场 = readFileSync(new URL('./fixtures/兼容旧档开场.txt', import.meta.url), 'utf8');
  for (const 开场 of [data.first_mes, 旧档开场]) {
    for (const 换行 of ['\n', '\r\n']) {
      const 原消息 = `${前文}\n${开场.trimEnd()}\n${后文}`.replace(/\r?\n/g, 换行);
      const 预期 = `${前文}\n\n${后文}`.replace(/\r?\n/g, 换行);
      const 结果 = 原消息.replace(正则, 规则.replaceString);
      assert.equal(结果.length, 预期.length);
      assert.equal(结果, 预期);
    }
  }
});

test('三条世界书只含占位符和条件提示，聊天请求按场景展开并保留源数据', () => {
  for (const id of [85, 86, 100]) assert.doesNotMatch(条目(id), /<%/);
  const s = 测试状态();
  const 原状态 = structuredClone(s);
  const 楼层 = [
    { role: 'assistant', message: '上轮。' + 补丁, 变量: s },
    { role: 'user', message: '打听远人，查一下仓库有没有退热药。' },
  ];
  const { 发 } = 环境(楼层);
  const 消息 = 发([
    { role: 'system', content: [{ type: 'text', text: 标记 }, { type: 'text', text: 条目(85) + 变量示例 }] },
    { role: 'assistant', content: [{ type: 'output_text', text: 楼层[0].message }, { type: 'image_url', image_url: {} }] },
    { role: 'user', content: '引用' + 补丁 },
  ]);
  const 文本 = 消息[0].content.map(项 => 项.text).join('\n');
  const 快照 = 正文快照(文本);
  assert.equal((文本.match(/<星陨之后·当前变量>/g) ?? []).length, 1);
  assert.match(快照, /"天数":7/);
  assert.match(快照, /人物\["远人"\][^\n]*"生命":74/);
  assert.match(快照, /人物\["未点名"\] \{"状态":"外出","位置":"荒地"\}/);
  assert.match(快照, /物资.库存\["仓库_药"\]/);
  assert.match(快照, /物资.库存\["装备_刃"\]/);
  assert.match(快照, /"生命":0/);
  assert.match(快照, /伤势\["腿伤"\]/);
  assert.match(快照, /异常状态\["虚弱"\]/);
  assert.doesNotMatch(快照, /附近却未提及|无关内心|无关流言|无关交易|无关归档|桌布|骰点|浓雾/);
  assert.doesNotMatch(文本, /XY_MVU_|星陨之后·(开局补全|换日结算)/);
  assert.ok(文本.includes(变量示例));
  assert.equal(消息[1].content[0].text, '上轮。');
  assert.equal(消息[1].content[1].type, 'image_url');
  assert.ok(消息[2].content.includes(补丁));
  assert.ok(楼层[0].message.includes(补丁));
  assert.deepEqual(s, 原状态);
});

test('第一轮保留完整补全清单，换日通报只出现在匹配天数', () => {
  for (const 路线 of ['陆知行', '季伯常']) {
    const s = 测试状态(8, 路线);
    const 清单 = Array.from({ length: 50 }, (_, i) => '第' + i + '项：' + '开局资料'.repeat(24));
    s.开局.待补全 = 清单;
    s.记录.结算 = { 报告天数: 8, 报告: '【攻城】兽潮来袭。' };
    const { 发 } = 环境([{ role: 'user', message: '开始', 变量: s }]);
    const [首轮] = 发();
    for (const 项 of 清单) assert.ok(首轮.content.includes(项));
    assert.match(首轮.content, /<星陨之后·换日结算>[\s\S]*?【攻城】兽潮来袭。/);
    assert.ok(正文快照(首轮.content).length <= 4000);
    s.开局.待补全 = [];
    s.世界.天数++;
    const [下一轮] = 发();
    assert.doesNotMatch(下一轮.content, /开局补全|换日结算|XY_MVU_/);
  }
});

test('当前备选的本地修炼回执纳入下一次剧情请求', () => {
  const s = 测试状态(97);
  s.修炼 = { 最近结算: { 楼层: 1, 页: 0, 事实: '已吸收一份晶核。', 正文: '光散去。' } };
  const [当前] = 测试世界书轮次(s, '继续。').发();
  assert.match(当前.content, /【本地修炼已结算】已吸收一份晶核。 光散去。 同笔进度、耗时和物资已入账。/);
  s.修炼.最近结算.页 = 1;
  const [旧备选] = 测试世界书轮次(s, '继续。').发();
  assert.doesNotMatch(旧备选.content, /【本地修炼已结算】/);
});

test('重生成和新增备选读取目标前的状态，继续和新发送使用选中分支', () => {
  const 楼层 = [
    { role: 'assistant', message: '旧状态', 变量: 测试状态(1) },
    { role: 'assistant', message: '将被替换', 变量: 测试状态(2) },
  ];
  const { 事件, 发, 状态 } = 环境(楼层);
  事件.get('commands')('regenerate');
  楼层.pop();
  assert.match(发()[0].content, /"天数":1/);
  楼层.push({ role: 'assistant', message: '当前备选', 变量: 测试状态(3) });
  事件.get('commands')('swipe');
  assert.match(发()[0].content, /"天数":1/);
  事件.get('commands')('continue');
  assert.match(发()[0].content, /"天数":3/);
  事件.get('commands')('swipe');
  状态.聊天 = 'b';
  事件.get('switch')();
  assert.match(发()[0].content, /"天数":3/);
});

test('聚落规矩在重生成、续写和独立世界书入口中使用相同的分支快照', () => {
  const 旧 = 测试状态(), 新 = 测试状态();
  旧.聚落 = { 名称: '渡口', 规矩: { gate: { 标题: '岗亭签名', 正文: '外出人员须在东门签名。' } } };
  新.聚落 = { 名称: '渡口', 规矩: { gate: { 标题: '岗亭签名', 正文: '外出人员须在西门签名。' } } };
  const { 事件, 发 } = 环境([
    { message_id: 0, role: 'assistant', message: '上一幕', 变量: 旧 },
    { message_id: 1, role: 'user', message: '问岗亭签名怎么办。' },
    { message_id: 2, role: 'assistant', message: '本轮备选', 变量: 新 },
  ]);
  const 旧入口 = '[XY_SETTLEMENT_RULES_CONTEXT]';
  事件.get('commands')('swipe');
  assert.match(发()[0].content, /东门签名/);
  assert.doesNotMatch(发()[0].content, /西门签名/);
  const [独立入口] = 发([{ role: 'system', content: [
    { type: 'text', text: 旧入口 }, { type: 'text', text: 旧入口 },
  ] }]);
  assert.equal(独立入口.content.filter(项 => 项.text.includes('东门签名')).length, 1);
  事件.get('commands')('continue');
  assert.match(发()[0].content, /西门签名/);
  assert.doesNotMatch(发()[0].content, /东门签名/);
});

test('缺少可用快照时保留历史补丁，短战斗请求保持原样', () => {
  const { 发, 报告, 状态 } = 环境([{ role: 'assistant', message: '上轮。' + 补丁 }]);
  const 原样 = [{ role: 'system', content: '只写战报。' }, { role: 'user', content: '命中。' }];
  assert.deepEqual(发(原样), 原样);
  assert.equal(状态.读楼数, 0);
  const [系统, 历史] = 发([{ role: 'system', content: 标记 }, { role: 'assistant', content: 补丁 }]);
  assert.equal(系统.content.trim(), '');
  assert.equal(历史.content, 补丁);
  assert.equal(报告.length, 1);
});

test('纯文本请求只移除可从历史识别的助手补丁，保留格式示例与用户引用', () => {
  const 用户块 = 补丁.replace('value":7', 'value":8');
  const { 事件 } = 环境([
    { role: 'assistant', message: '剧情。\n' + 补丁, 变量: 测试状态() },
    { role: 'user', message: '引用：' + 用户块 },
  ]);
  const 数据 = { prompt: [标记, 变量示例, '剧情。\n' + 补丁, '引用：' + 用户块].join('\n') };
  事件.get('text')(数据);
  assert.ok(数据.prompt.includes(变量示例));
  assert.ok(数据.prompt.includes(用户块));
  assert.ok(!数据.prompt.includes(补丁));
  assert.match(正文快照(数据.prompt), /"天数":7/);
});

test('大档案保留所有已选长文本、后排设施和第九笔物资，并按改名识别点名', () => {
  const s = 测试状态();
  s.人物.季伯常 = { 状态: '失散', 位置: '荒地', 能力池: { 生命: 47 } };
  for (let i = 0; i < 200; i++) {
    s.人物['远处' + i] = { 状态: '外出', 位置: '远方'.repeat(125) };
    s.物资.库存['货物' + i] = { 名称: '库存' + i, 数量: 1, 位置: '仓库' };
  }
  const 长文本 = '原始工程观察结果'.repeat(600) + '末尾详情';
  s.聚落 = { 名称: '青竹', 设施: { 水质监测站: { 类型: '研究设施', 基础日产出: 长文本 } } };
  s.记录.待确认交易 = { 编号: '报价', 条款: { 来源: '商队', 给出: [], 获得: Array.from({ length: 9 }, (_, i) => ({ 键: `物件${i + 1}`, 数量: 1 })) } };
  const { 发 } = 环境([{ role: 'user', message: '季今安在哪里？也查水质监测站。', 变量: s }]);
  const [主] = 发();
  const 快照 = 正文快照(主.content);
  assert.ok(快照.length > 4000);
  assert.match(快照, /人物\["陆知行"\].*"阶位":2/);
  assert.match(快照, /人物\["季伯常"\].*"生命":47/);
  assert.ok(快照.includes(长文本));
  assert.match(快照, /待确认交易.*物件9/);
  assert.doesNotMatch(快照, /货物199/);
});

test('快照优先保留交战、仓库取水和当前状态', () => {
  const s = 测试状态();
  s.聚落 = { 名称: '青竹' };
  s.战斗 = { 主角: '陆知行', 回合: 9, 结果: '交战中', 对手: { 名称: '灰狼', 阶位: 2, 能力池: { 生命: 31 } }, 战报: ['详细战报'.repeat(1200)] };
  s.物资.库存.仓库_净水 = { 名称: '过滤后的水', 数量: 62, 分类: '饮水', 归属: '聚落', 位置: '仓库' };
  for (let i = 0; i < 150; i++) s.物资.库存['衣柜杂物' + i] = { 数量: 1, 名称: '衣物' + i, 归属: '陆知行', 位置: '随身' };
  const { 发 } = 环境([{ role: 'user', message: '仓库取水', 变量: s }]);
  const 快照 = 正文快照(发()[0].content);
  assert.ok(快照.length <= 4000);
  assert.match(快照, /战斗 .*"回合":9.*"对手生命":31/);
  assert.match(快照, /仓库_净水.*"数量":62/);
  assert.doesNotMatch(快照, /详细战报/);
});
