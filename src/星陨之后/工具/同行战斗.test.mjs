import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { card, Schema, 模拟 } from './战斗夹具.mjs';
import { packedBottomPrelude, readPackedBottom } from './读取打包界面.mjs';

function 环境(路线 = '陆知行') {
  const 环 = 模拟(路线), s = 环.末层();
  const 主 = s.人物[路线];
  主.位置 = '渡口';
  for (const 名 of Object.keys(s.人物)) if (名 !== 路线) s.人物[名].状态 = '在聚落';
  const 加 = (名, 敏捷 = 20, 体力 = 100) => {
    s.人物[名] = structuredClone(主);
    Object.assign(s.人物[名], { 状态: '同行', 位置: '渡口' });
    s.人物[名].派生.有效五维.敏捷 = 敏捷;
    s.人物[名].能力池.体力 = 体力;
  };
  加('甲', 30); 加('乙', 20); 加('丙', 20, 3);
  return { ...环, 加 };
}

test('服务按有效敏捷及稳定人物顺序行动，敌人最后只攻击主角，资源按人保存', async () => {
  for (const 路线 of ['陆知行', '季伯常']) {
    const { battle, 末层, 票据 } = 环境(路线);
    await battle.开始战斗(票据(), '自定义', '强敌');
    末层().战斗.对手.能力池.生命 = 1000;
    末层().战斗.对手.能力池.生命上限 = 1000;
    await battle.执行战斗回合(票据(), '防御');
    const s = 末层(), 报 = s.战斗.战报;
    assert.deepEqual(Array.from(报, 步 => 步.行动者人物键), [路线, '甲', '乙', '丙', '']);
    assert.equal(报.at(-1).目标人物键, 路线);
    assert.equal(报.filter(步 => 步.行动者 === '对手').length, 1);
    assert.equal(s.人物.甲.能力池.体力, 94);
    assert.equal(s.人物.乙.能力池.体力, 94);
    assert.equal(s.人物.丙.能力池.体力, 7);
    assert.match(报[3].异常.join(''), /体力不足/);
    assert.equal(s.人物.甲.能力池.生命, 100);
    assert.deepEqual(Schema.parse(s).战斗.战报, structuredClone(报));
  }
});

test('每回合重取名单，排除留守、异地、倒地和本场敌人', () => {
  const { battle, 末层, 加 } = 环境();
  加('异地'); 末层().人物.异地.位置 = '森林';
  加('倒地'); 末层().人物.倒地.能力池.生命 = 0;
  加('留守'); 末层().人物.留守.状态 = '在聚落';
  assert.deepEqual(Array.from(battle.读取参战队友(末层(), '甲'), 人 => 人.人物键), ['乙', '丙']);
  末层().人物.乙.状态 = '外出'; 加('新队友', 40);
  assert.deepEqual(Array.from(battle.读取参战队友(末层(), '甲'), 人 => 人.人物键), ['新队友', '丙']);
});

function 计算环境() {
  const { battle, 末层 } = 环境();
  const 人 = 名 => battle.读取战斗单位(名, 末层().人物[名]);
  return { battle, 主: 人('陆知行'), 友: [人('甲'), 人('乙'), 人('丙')], 敌: 人('对练者') };
}

test('队友补刀立即结束，未出手者不扣费，主角倒地或成功撤退也停止后续行动', () => {
  const { battle, 主, 友, 敌 } = 计算环境();
  敌.能力池.生命 = 20;
  const 果 = battle.结算队伍回合(主, 友, 敌, battle.基础战斗动作.攻击, () => 70);
  assert.equal(果.结果, '胜利');
  assert.equal(果.战报[1].行动者人物键, '甲');
  assert.equal(果.战报[2].未行动原因, '战斗已结束');
  assert.equal(友[1].能力池.体力, 100);
  assert.equal(果.战报.at(-1).未行动原因, '已倒地');
  const 逃 = 计算环境();
  const 撤 = battle.结算队伍回合(逃.主, 逃.友, 逃.敌, battle.基础战斗动作.撤退, () => 100);
  assert.equal(撤.结果, '撤退');
  assert.ok(撤.战报.slice(1).every(步 => 步.未行动原因));
  const 败 = 计算环境(); 败.主.能力池.生命 = 1;
  const 果败 = battle.结算队伍回合(败.主, 败.友, 败.敌,
    { ...battle.基础战斗动作.攻击, 技能: true, 阶位: 4, 指定伤害: .2 }, () => 1);
  assert.equal(果败.结果, '败北');
  assert.ok(果败.战报.slice(1).every(步 => 步.未行动原因));
});

test('失败逃脱后队友跟进，季伯常作为队友使用单骰，体力恰好6可攻击', () => {
  const { battle, 主, 友, 敌 } = 计算环境();
  友[0].人物键 = '季伯常'; 友[0].能力池.体力 = 6;
  敌.能力池.生命 = 1000;
  const 果 = battle.结算队伍回合(主, 友, 敌, battle.基础战斗动作.撤退, () => 1);
  assert.equal(果.战报[0].判定, '大失败');
  assert.equal(果.战报[1].骰点.length, 1);
  assert.equal(友[0].能力池.体力, 0);
  assert.equal(果.战报.at(-1).行动者, '对手');
});

test('主角恢复时队友普攻，不占用主角恢复次数', () => {
  const { battle, 主, 友, 敌 } = 计算环境();
  主.能力池.生命 = 50; 敌.能力池.生命 = 1000;
  const 果 = battle.结算队伍回合(主, 友, 敌,
    { 名称: '恢复', 类型: '恢复', 技能: true, 体力: 0, 灵气: 3, 治疗: .2 }, () => 70);
  assert.equal(果.战报[0].治疗, 20);
  assert.equal(果.状态.已恢复, 1);
  assert.equal(果.战报[1].行动, '攻击');
  assert.equal(友[0].能力池.体力, 94);
});

test('队友补刀实际遭遇仍登记主角契机，倒地队友下回合不再参战', async () => {
  const { battle, 末层, 票据, 最后 } = 环境();
  最后().message = '渡口出现了一只异兽。';
  await battle.补录实际遭遇(票据(), { 名称: '异兽', 类型: '异兽', 阶位: 2, 品级: 'F', 当前生命: 30 });
  const 对手 = battle.查看战斗(末层(), 票据().楼层).对手.find(项 => 项.键.startsWith('遭遇:'));
  await battle.开始战斗(票据(), 对手.键);
  await battle.执行战斗回合(票据(), '攻击');
  const s = 末层();
  assert.equal(s.战斗.结果, '胜利');
  assert.ok(s.战斗.战报.some(步 => 步.行动者 === '队友' && 步.伤害 > 0));
  assert.ok(s.修炼.契机[对手.键]);
  assert.equal(s.记录.遭遇[s.战斗.遭遇编号].状态, '倒地');
  s.人物.甲.能力池.生命 = 0;
  assert.ok(!battle.读取参战队友(s).some(友 => 友.人物键 === '甲'));
});

test('敌人护盾和防具逐次消耗，敌方灼烧只结算一次，队友不清主角连携', () => {
  const { battle, 主, 友, 敌 } = 计算环境();
  敌.能力池.生命 = 1000;
  敌.装备 = { 防具: { 键: '敌甲', 名称: '敌甲', 加成: 20, 耐久: 3 } };
  const 状态 = { 主角: {}, 对手: { 灼烧: { 层: 1, 余: 2 } }, 护盾: { 主角: 0, 对手: 25 }, 上招: { 主角: 'fire.spark' } };
  const 果 = battle.结算队伍回合(主, 友, 敌, battle.基础战斗动作.防御, () => 70, [], 状态);
  assert.equal(果.战报[1].护盾吸收, 19);
  assert.equal(果.战报[2].护盾吸收, 6);
  assert.equal(敌.装备.防具.耐久, 0);
  assert.equal(果.状态.对手.灼烧.余, 1);
  assert.equal(果.战报.filter(步 => 步.灼烧).length, 1);
  assert.equal(果.状态.上招.主角, 'fire.spark');
});

test('敌方防御反伤对每名攻击者生效，队友倒地不导致主角败北', () => {
  const { battle, 主, 友, 敌 } = 计算环境();
  敌.能力池.生命 = 40; 友[0].能力池.生命 = 1;
  const 招 = { 名称: '反击护体', 类型: '防御', 体力: 0, 灵气: 0, 技能: true, 指定防护: .5, 反伤: 1 };
  const 果 = battle.结算队伍回合(主, 友, 敌, battle.基础战斗动作.防御, () => 70, [招]);
  assert.equal(果.战报[1].反伤, 1);
  assert.ok(果.战报[2].反伤 > 0);
  assert.equal(友[0].能力池.生命, 0);
  assert.equal(主.能力池.生命, 100);
  assert.equal(果.结果, '交战中');
  assert.equal(果.战报.at(-1).行动, '反击护体');
});

test('队友装备加成、耐久与能力池保存，正文重写及过期操作不会重复扣取', async () => {
  const { battle, 末层, 票据, 模拟状态 } = 环境();
  const s = 末层();
  s.人物.甲.装备.武器 = '剑'; s.人物.甲.装备.饰品1 = '戒';
  s.物资.库存 = Object.fromEntries(['剑', '戒'].map((键, i) => [键, {
    名称: 键, 分类: i ? '饰品' : '武器', 归属: '甲', 位置: '已装备', 已装备: true,
    阶位: 2, 品质: '蓝', 数量: 1, 单位: '件', 重量: 1, 耐久: 70,
  }]));
  await battle.开始战斗(票据(), '自定义', '强敌');
  末层().战斗.对手.能力池.生命 = 1000;
  末层().战斗.对手.能力池.生命上限 = 1000;
  const 旧票 = 票据();
  await battle.执行战斗回合(旧票, '攻击');
  const 后 = structuredClone(末层()), 骰数 = 模拟状态.随机次数;
  assert.equal(后.物资.库存.剑.耐久, 68);
  assert.equal(后.物资.库存.戒.耐久, 69);
  assert.ok(后.战斗.战报[1].伤害 > 24);
  await assert.rejects(battle.执行战斗回合(旧票, '攻击'), /已变化/);
  await battle.重写战斗正文(票据());
  assert.match(模拟状态.请求[0].user_input, /甲使用攻击/);
  assert.equal(模拟状态.随机次数, 骰数);
  assert.deepEqual(末层().物资.库存, 后.物资.库存);
  const 篡改 = structuredClone(后);
  篡改.人物.甲.能力池.体力 = 100; 篡改.物资.库存.剑.耐久 = 70;
  battle.恢复脚本战斗(篡改, 后);
  assert.equal(篡改.人物.甲.能力池.体力, 94);
  assert.equal(篡改.物资.库存.剑.耐久, 68);
});

test('打包战斗UI展示队友、改名、逐人顺序和未行动原因，并转义名称', async () => {
  const { battle, 末层, 票据 } = 环境();
  await battle.开始战斗(票据(), '自定义', '<强敌>');
  末层().战斗.对手.能力池.生命 = 30;
  await battle.执行战斗回合(票据(), '攻击');
  const js = readPackedBottom(card).match(/<script>([\s\S]+?)<\/script>/)[1];
  const context = { window: {}, getCurrentCharacterId: () => 'fixture', getCurrentMessageId: () => 0,
    星陨之后_战斗: { 查看: () => battle.查看战斗(末层(), 票据().楼层) } };
  runInNewContext(packedBottomPrelude(js, 'globalThis.测试战斗 = { 战斗页, 读战斗界面 }; });'), context);
  const html = context.测试战斗.战斗页(context.测试战斗.读战斗界面(末层()));
  assert.match(html, /同行参战 · 3 人/);
  assert.match(html, /【主角】陆远山/);
  assert.match(html, /【队友】甲/);
  assert.match(html, /战斗已结束/);
  assert.match(html, /&lt;强敌&gt;/);
  assert.doesNotMatch(html, /<强敌>/);
  assert.ok(html.indexOf('【主角】') < html.indexOf('【队友】'));
});

test('同伴页与参战名单一致，排除异地、倒地及当前对手，按有效五维与耐久预览普攻，不修改存档', () => {
  for (const 路线 of ['陆知行', '季伯常']) {
    const { battle, 末层, 模拟状态 } = 环境(路线);
    battle.挂战斗服务();
    const { 同伴 } = 模拟状态.选自.get('星陨之后_战斗');
    const s = 末层(), 甲 = s.人物.甲;
    甲.派生.有效五维.智力 = 33;
    s.人物.乙.位置 = '山顶';
    s.人物.丙.能力池.生命 = 0;
    甲.装备.武器 = '剑';
    甲.装备.饰品1 = '戒';
    s.物资.库存 = Object.fromEntries(['剑', '戒'].map((键, i) => [键, {
      名称: 键, 分类: i ? '饰品' : '武器', 归属: '甲', 位置: '已装备', 已装备: true,
      阶位: 2, 品质: '蓝', 数量: 1, 单位: '件', 重量: 1, 耐久: 70,
    }]));
    const before = JSON.stringify(s);
    const team = 同伴(s);
    assert.equal(JSON.stringify(s), before);
    assert.deepEqual(Array.from(team, x => x.名), ['甲']);
    const 对战 = { ...s, 战斗: { 结果: '交战中', 对手: { 人物键: '甲' } } };
    assert.equal(同伴(对战).length, 0);
    对战.战斗.结果 = '胜利';
    assert.equal(同伴(对战)[0].名, '甲');
    s.人物.丙.能力池.生命 = 1;
    s.人物.丙.派生.有效五维.敏捷 = 50;
    assert.deepEqual(Array.from(同伴(s), x => x.名), ['丙', '甲']);
    assert.equal(同伴(s)[0].状态, '体力不足 · 防御');
    s.人物.丙.身体 = '植物人';
    assert.equal(同伴(s).length, 1);
    assert.equal(team[0].五维.智力, 33);
    const base = battle.开局阶位数值(team[0].阶位).池.生命 * .2;
    const bonus = battle.战斗装备加成('武器', s.物资.库存.剑, team[0].阶位);
    assert.equal(team[0].攻击力, Math.round(base * (1 + bonus / 100)));
    s.物资.库存.戒.耐久 = 0;
    assert.equal(同伴(s)[0].攻击力, team[0].攻击力);
    s.物资.库存.剑.耐久 = 0;
    assert.equal(同伴(s)[0].攻击力, Math.round(base));
  }
});
