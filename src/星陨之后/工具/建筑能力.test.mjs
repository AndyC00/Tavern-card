import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const source = name => readFileSync(new URL(`../共用/${name}.ts`, import.meta.url), 'utf8');
const code = ts.transpileModule(`${source('库存')}\n${source('建筑目录')}\n${source('建筑能力').replace(/^import .*$/gm,'')}`.replace(/^export /gm,''), {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText;
const {可用建筑能力,建筑威胁预警,执行建筑能力,建筑能力选项} = new Function(`${code}; return {可用建筑能力,建筑威胁预警,执行建筑能力,建筑能力选项};`)();
const state = (实例) => ({世界:{天数:20},聚落:{建筑系统:{版本:1,实例},攻城:{下次兽潮日:22,下次丧尸潮日:25}}});
test('建筑倍率来自稳定蓝图与等级，不靠名称、效果或超限等级',()=>{
  const s=state({a:{蓝图ID:'training',等级:3,状态:'完好',名称:'普通房间'},b:{蓝图ID:'rain',等级:1,状态:'完好',名称:'修炼塔'},c:{蓝图ID:'tower',等级:99,状态:'完好'}});
  assert.deepEqual(可用建筑能力(s,'修炼倍率'),[{ID:'a',蓝图ID:'training',名称:'普通房间',等级:3,数值:1.3}]);
  s.聚落.建筑系统.实例.a.状态='损坏';
  assert.deepEqual(可用建筑能力(s,'修炼倍率'),[]);
});
test('新建和修缮日末完工次日才有被动能力，升级日仍用旧级',()=>{
 const s=state({新塔:{蓝图ID:'tower',等级:1,状态:'完好',生效日:21,前等级:0},
   修复:{蓝图ID:'training',等级:3,状态:'完好',生效日:21,前等级:0},
   升级:{蓝图ID:'training',等级:3,状态:'完好',生效日:21,前等级:2}});
 assert.deepEqual(可用建筑能力(s,'修炼倍率').map(x=>[x.ID,x.等级,x.数值]),[['升级',2,1.25]]);
 s.世界.天数=21;
 assert.deepEqual(可用建筑能力(s,'修炼倍率').map(x=>[x.ID,x.等级,x.数值]),[['新塔',1,1.5],['修复',3,1.3],['升级',3,1.3]]);
});
test('待生效且缺失旧等级时不得用默认一级偷跑',()=>{
 const s=state({a:{蓝图ID:'tower',等级:2,状态:'完好',生效日:21}});
 assert.deepEqual(可用建筑能力(s,'修炼倍率'),[]);
});
test('运营建筑升级当日能力沿用旧级，且仍需当天运行记录',()=>{
 const s=state({a:{蓝图ID:'signal',等级:3,状态:'完好',生效日:21,前等级:1,运行日:20,运行状态:'运行'}});
 assert.equal(可用建筑能力(s,'远端联系')[0].数值,1);
 s.世界.天数=21;
 assert.deepEqual(可用建筑能力(s,'远端联系'),[]);
 s.聚落.建筑系统.实例.a.运行日=21;
 assert.equal(可用建筑能力(s,'远端联系')[0].数值,3);
});
test('运营建筑须当日有可用运行记录，旧日供能不能免费维持通信',()=>{
 const s=state({a:{蓝图ID:'signal',等级:2,状态:'完好',运行日:19,运行状态:'运行'}});
 assert.equal(可用建筑能力(s,'远端联系').length,0);
 s.聚落.建筑系统.实例.a.运行日=20;
 assert.equal(可用建筑能力(s,'远端联系')[0].数值,2);
 s.聚落.建筑系统.实例.a.运行状态='缺耗材';
 assert.equal(可用建筑能力(s,'远端联系').length,0);
});
test('测候只展示已排定窗口内威胁，不改变事件和存档',()=>{
 const s=state({a:{蓝图ID:'forecast',等级:2,状态:'完好',运行日:20,运行状态:'运行'}}), before=structuredClone(s);
 assert.deepEqual(建筑威胁预警(s),[{类型:'兽潮',天数:22,剩余天数:2}]);
 assert.deepEqual(s,before);
 assert.deepEqual(建筑威胁预警(state({})),[]);
});
const 操作档 = (id) => {
 const s=state({a:{蓝图ID:id,等级:1,状态:'完好',运行日:20,运行状态:'运行'}});
 s.开局={已完成:true};s.全局={当前路线:'陆知行'};s.物资={库存:{}};s.聚落.名称='据点';
 return s;
};
test('研究费用写死在脚本中；扣点解锁原子发生且不可重复',()=>{
 const s=操作档('research');s.聚落.建筑系统.研究点=120;s.聚落.建筑系统.已解锁=[];
 assert.deepEqual(建筑能力选项(s).研究选项.map(x=>[x.技术,x.成本]),[['修炼室',20],['灵田',40],['灵能通信',80],['塔图谱',120]]);
 const r=执行建筑能力(s,{类型:'研究',目标:'灵田'},{在基地:true});assert.equal(r.成功,true);
 assert.equal(r.新状态.聚落.建筑系统.研究点,80);assert.deepEqual(r.新状态.聚落.建筑系统.已解锁,['灵田']);
 assert.equal(s.聚落.建筑系统.研究点,120);
 assert.equal(执行建筑能力(r.新状态,{类型:'研究',目标:'灵田'},{在基地:true}).成功,false);
 assert.equal(执行建筑能力(r.新状态,{类型:'研究',目标:'塔图谱'},{在基地:true}).成功,false);
 assert.equal(执行建筑能力(s,{类型:'研究',目标:'免费一切科技'},{在基地:true}).成功,false);
});
test('通信只能绑定已知远端，限额生效，解绑不需再次供电',()=>{
 let s=操作档('signal');s.通讯={联系人:{甲:{所在:'远城'},乙:{所在:'港口'}}};
 assert.equal(执行建筑能力(s,{类型:'绑定远端',目标:'未知城'},{在基地:true}).成功,false);
 let r=执行建筑能力(s,{类型:'绑定远端',目标:'远城'},{在基地:true});assert.equal(r.成功,true);
 assert.equal(s.聚落.建筑系统.远端绑定,undefined);s=r.新状态;
 assert.equal(执行建筑能力(s,{类型:'绑定远端',目标:'港口'},{在基地:true}).成功,false);
 s.聚落.建筑系统.实例.a.运行状态='缺耗材';
 assert.equal(执行建筑能力(s,{类型:'解绑远端',目标:'远城'},{在基地:true}).成功,true);
});
test('鉴定锁定期间旧档有建筑和资料也不能绕过；无名额和库存变动',()=>{
 const s=操作档('identify');s.物资.库存.遗物={名称:'残片',分类:'遗物',数量:1,归属:'聚落',位置:'仓库'};
 s.聚落.建筑系统.隐藏遗物={遗物:{资料:'残片上记录了旧时代的坐标。',来源回执:'探索-1'}};
 const before=structuredClone(s),r=执行建筑能力(s,{类型:'鉴定',目标:'遗物'},{在基地:true});
 assert.equal(r.成功,false);assert.match(r.原因,/尚未开放/);assert.deepEqual(s,before);
 assert.deepEqual(建筑能力选项(s).鉴定,[]);assert.deepEqual(可用建筑能力(s,'鉴定名额'),[]);
});
test('传送锁定期间旧档有锚点及晶核也不能使用；不得先扣款',()=>{
 const s=操作档('teleport');s.聚落.建筑系统.已激活锚点={港:{地点:'旧港',来源回执:'探索-2'}};
 s.物资.库存.核={名称:'晶核',分类:'晶核',数量:2,阶位:3,单位:'枚',归属:'聚落',位置:'仓库'};
 const before=structuredClone(s),r=执行建筑能力(s,{类型:'传送',目标:'港'},{在基地:true});
 assert.equal(r.成功,false);assert.match(r.原因,/尚未开放/);assert.deepEqual(s,before);
 assert.deepEqual(建筑能力选项(s).锚点,[]);assert.deepEqual(可用建筑能力(s,'锚点'),[]);
});
