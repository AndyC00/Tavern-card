import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { 规范异能, 拥有欲系资格 } from '../共用/异能目录.ts';
import { 投影阶位资源 } from '../共用/觉醒投影.ts';
import { 开局阶位数值 } from '../共用/阶位成长.ts';
import { 能力池配对 } from '../共用/生存初值.ts';

const 源 = readFileSync(new URL('../脚本/结算/欲系修为.ts', import.meta.url), 'utf8');
function 环境() {
  const ctx = { num: (x, d = 0) => Number(x) || d, plain: x => x && typeof x === 'object', clone: structuredClone,
    规范异能, 拥有欲系资格, 投影阶位资源, 开局阶位数值, 能力池配对,
    读开局缺项: s => s.开局.待补全明细 ?? [], 开局写入候选: (_s, 项, 写) => 写.some(x => JSON.stringify(x.路径) === JSON.stringify(项.路径)),
    灾变已经发生: s => s.世界.天数 > 1, 改名映射: s => s.开局.改名测试 ?? [],
    阶位修炼上限: () => 4, SillyTavern: { getCurrentChatId: () => 'test' },
    Mvu: { isDuringExtraAnalysis: () => false },
    getChatMessages: () => [{ role: 'assistant', message_id: 2 }],
  };
  runInNewContext(stripTypeScriptTypes(源) + '\nglobalThis.api={欲系收益,准备欲系修为,结算欲系事件,落实欲系修为,欲系成长提示};', ctx);
  return { ...ctx.api, ctx };
}
const 初值 = (进度 = 0, 女阶 = 0, 男阶 = 1) => ({ 全局: { 欲系觉醒者: ['季伯常'] }, 世界: { 天数: 2 }, 开局: {},
  人物: {
    苏婉: { 性别: '女', 实力: { 阶位: 女阶, 修炼进度: 进度, 五维: 开局阶位数值(女阶).五维,
      主异能: 规范异能({ 系别ID: 女阶 ? 'heal' : '', 品级: 'F' }) }, 能力池: 开局阶位数值(女阶).池 },
    季伯常: { 性别: '男', 实力: { 阶位: 男阶, 主异能: 规范异能({ 系别ID: 'desire', 品级: '神阶' }, true) } },
  }, 记录: { 身体记录回执: { 轮次: JSON.stringify(['test', 2, 0]), 额度: {}, 近期: [] } } });
const 事件 = (项目, 对象 = '季伯常') => ({ 人物: '苏婉', 项目, 对象 });

test('欲系四部位公式覆盖各阶及阶差，小数不丢失', () => {
  const api = 环境();
  for (let 男阶 = 1; 男阶 <= 11; 男阶++) for (const [差, 修正] of [[-1, 1], [0, 1], [1, .5], [2, .2], [3, .05]]) {
    for (const [项, 倍率] of [['口腔', .6], ['肛门', .8], ['阴道', 1], ['无保护内射', 1.3]])
      assert.equal(api.欲系收益(Math.max(0, 男阶 + 差), 男阶, 项), 5 * 男阶 * 修正 * 倍率);
  }
});

test('同组取高补差且其他部位叠加，重放不增，JSON重开继承本楼起始阶位', () => {
  for (const 顺序 of [['阴道', '无保护内射'], ['无保护内射', '阴道']]) {
    const api = 环境(), 前 = 初值(), s = structuredClone(前), 报 = [];
    api.准备欲系修为(s, 前, []);
    for (const 项 of [...顺序, '口腔', '肛门', '无保护内射']) api.结算欲系事件(s, 前, 事件(项), 报);
    api.落实欲系修为(s, 前, 报);
    assert.equal(s.人物.苏婉.实力.修炼进度, 13.5);
    const 重 = JSON.parse(JSON.stringify(s));
    api.准备欲系修为(重, s, []);
    api.结算欲系事件(重, s, 事件('口腔'), 报);
    api.落实欲系修为(重, s, 报);
    assert.equal(重.人物.苏婉.实力.修炼进度, 13.5);
  }
});

test('零阶九系F首醒、溢出及容量投影，预设主异能不重抽', () => {
  for (const [i, 系] of ['fire','water','ice','thunder','wind','earth','mind','heal','body'].entries()) {
    const api = 环境(), 前 = 初值(98), s = structuredClone(前), 报 = [];
    api.准备欲系修为(s, 前, []);
    api.结算欲系事件(s, 前, 事件('无保护内射'), 报, () => (i + .5) / 9);
    api.落实欲系修为(s, 前, 报);
    assert.equal(s.人物.苏婉.实力.主异能.系别ID, 系);
    assert.equal(s.人物.苏婉.实力.主异能.品级, 'F');
    assert.equal(s.人物.苏婉.实力.修炼进度, 4.5);
    assert.equal(s.人物.苏婉.实力.阶位, 1);
    assert.equal(s.人物.苏婉.能力池.灵气上限, 50);
    assert.equal(s.人物.苏婉.能力池.生命, 前.人物.苏婉.能力池.生命);
    assert.equal(s.人物.苏婉.实力.五维.体质, 11);
  }
  const api = 环境(), 前 = 初值(97), s = structuredClone(前);
  前.人物.苏婉.实力.主异能 = 规范异能({ 系别ID: 'time', 品级: 'A' });
  前.人物.苏婉.实力.主异能.自定义 = '保留';
  const 引用 = s.人物.苏婉.实力.主异能;
  api.准备欲系修为(s, 前, []);
  api.结算欲系事件(s, 前, 事件('口腔'), [], () => { throw Error('不能重抽'); });
  api.落实欲系修为(s, 前, []);
  assert.equal(s.人物.苏婉.实力.主异能.系别ID, 'time');
  assert.equal(s.人物.苏婉.实力.主异能.品级, 'A');
  assert.equal(s.人物.苏婉.实力.主异能, 引用);
  assert.equal(s.人物.苏婉.实力.主异能.自定义, '保留');
});

test('一阶以上只封顶，零阶单楼最多首醒一次', () => {
  const api = 环境();
  for (const 阶 of [0, 1]) {
    const 前 = 初值(99, 阶, 11), s = structuredClone(前);
    api.准备欲系修为(s, 前, []);
    for (const 项 of ['口腔','肛门','无保护内射']) api.结算欲系事件(s, 前, 事件(项), []);
    api.落实欲系修为(s, 前, []);
    assert.equal(s.人物.苏婉.实力.阶位, 1);
    assert.equal(s.人物.苏婉.实力.修炼进度, 100);
  }
});

test('满修为的有效事件仍接管AI重复突破，不制造成长提示', () => {
  const api = 环境(), 前 = 初值(100, 1), s = structuredClone(前);
  s.人物.苏婉.实力.阶位 = 3; s.人物.苏婉.实力.修炼进度 = 0;
  api.准备欲系修为(s, 前, []); api.结算欲系事件(s, 前, 事件('口腔'), []);
  api.落实欲系修为(s, 前, []);
  assert.equal(s.人物.苏婉.实力.阶位, 1);
  assert.equal(s.人物.苏婉.实力.修炼进度, 100);
  assert.equal(api.欲系成长提示(s, 'normal', 3), '');
});

test('两位欲系与多女性分别记账，陆知行副异能生效，删除后身份不继承', () => {
  const api = 环境(), 前 = 初值(), s = structuredClone(前);
  前.全局.欲系觉醒者.push('陆知行');
  前.人物.陆知行 = { 性别: '男', 实力: { 阶位: 2, 主异能: 规范异能({系别ID:'space'}),
    副异能: { 欲: 规范异能({系别ID:'desire', 品级:'神阶'}, true) } } };
  前.人物.林晓雨 = structuredClone(前.人物.苏婉); s.人物.林晓雨 = structuredClone(前.人物.林晓雨);
  api.准备欲系修为(s, 前, []);
  api.结算欲系事件(s, 前, 事件('阴道'), []);
  api.结算欲系事件(s, 前, 事件('无保护内射', '陆知行'), []);
  api.结算欲系事件(s, 前, { ...事件('口腔'), 人物:'林晓雨' }, []);
  api.落实欲系修为(s, 前, []);
  assert.equal(s.人物.苏婉.实力.修炼进度, 18);
  assert.equal(s.人物.林晓雨.实力.修炼进度, 3);
});

test('契约、待补、灾前、身份版本、未知及普通对象不给修为，可信改名可认', () => {
  const api = 环境();
  for (const 改 of [
    s => { s.人物.苏婉.情感 = { 契约: { 约: { 状态: '进行中' } } }; },
    s => { s.人物.苏婉.情感 = { 契约: { 约: { 状态: '违约' } } }; },
    s => { s.开局.待补全明细 = [{ 路径: ['人物','苏婉','实力','阶位'] }]; },
    s => { s.世界.天数 = 0; }, s => { s.记录.NPC删除记录 = { 季伯常: { 身份版本: 1 } }; },
    s => { s.全局.欲系觉醒者 = []; },
  ]) {
    const 前 = 初值(); 改(前); const s = structuredClone(前);
    api.准备欲系修为(s, 前, []); api.结算欲系事件(s, 前, 事件('口腔'), []); api.落实欲系修为(s, 前, []);
    assert.equal(s.人物.苏婉.实力.修炼进度, 0);
  }
  const 前 = 初值(), s = structuredClone(前);
  前.开局.改名测试 = [['季伯常','陈明']]; api.准备欲系修为(s, 前, []);
  api.结算欲系事件(s, 前, 事件('口腔', '伴侣'), []);
  api.结算欲系事件(s, 前, 事件('口腔', '陈明'), []);
  api.落实欲系修为(s, 前, []); assert.equal(s.人物.苏婉.实力.修炼进度, 3);
});

test('成长提示限下一剧情楼、无数值，续写和额外解析不提前提示', () => {
  const api = 环境(), 前 = 初值(), s = structuredClone(前);
  api.准备欲系修为(s, 前, []); api.结算欲系事件(s, 前, 事件('口腔'), []);
  assert.match(api.欲系成长提示(s, 'normal', 3), /体内力量有所积累/);
  assert.doesNotMatch(api.欲系成长提示(s, 'normal', 3), /3%|季伯常|口腔/);
  assert.equal(api.欲系成长提示(s, 'continue', 3), '');
  assert.equal(api.欲系成长提示(s, 'normal', 1), '');
  api.ctx.getChatMessages = () => [{ message_id: 4 }];
  assert.equal(api.欲系成长提示(s, 'normal', 5), '');
  api.ctx.Mvu.isDuringExtraAnalysis = () => true;
  assert.equal(api.欲系成长提示(s, 'normal', 3), '');
});

test('首醒保留本轮伤害消耗，合法开局补值优先且契约/阶差同楼锁定', () => {
  const api = 环境(), 前 = 初值(99), s = structuredClone(前);
  s.人物.苏婉.能力池.生命 = 17;
  s.人物.苏婉.能力池.体力 = 11;
  api.准备欲系修为(s, 前, []);
  api.结算欲系事件(s, 前, 事件('口腔'), []);
  s.人物.苏婉.情感 = { 契约: { 新约: { 状态: '进行中' } } };
  s.人物.季伯常.实力.阶位 = 9;
  api.结算欲系事件(s, 前, 事件('阴道'), []);
  api.落实欲系修为(s, 前, []);
  assert.equal(s.人物.苏婉.实力.修炼进度, 7);
  assert.equal(s.人物.苏婉.能力池.生命, 17);
  assert.equal(s.人物.苏婉.能力池.体力, 11);
  const 新楼 = structuredClone(s); 新楼.记录.身体记录回执.轮次 = JSON.stringify(['test', 4, 0]);
  api.准备欲系修为(新楼, s, []);
  api.结算欲系事件(新楼, s, 事件('口腔'), []);
  assert.equal(新楼.记录.身体记录回执.欲系修为.女性.苏婉.收益, 0);
  const 待 = 初值(); 待.开局.待补全明细 = [{ 路径: ['人物','苏婉','实力','阶位'] }];
  const 补 = structuredClone(待); 补.人物.苏婉.实力.阶位 = 3;
  api.准备欲系修为(补, 待, [{ 路径: ['人物','苏婉','实力','阶位'], 值: 3 }]);
  api.结算欲系事件(补, 待, 事件('阴道'), []);
  assert.equal(补.记录.身体记录回执.欲系修为.女性.苏婉.收益, 1);
});
