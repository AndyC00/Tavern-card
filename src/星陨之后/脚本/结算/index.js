import { 十分位, 建材数量文本, 独立物品分类, 分解建材数量, 固定遗物资料, 物品展示资料, 排队鉴定所, 空间负重克 } from '../../共用/物品规则.ts'; // @inline
// ===================== 《星陨之后》结算脚本 v1 =====================
import { 是已删除NPC旧资料 } from '../../共用/NPC清理.ts'; // @inline
// 放在「变量结构」之后。职责：
//   1. 命令改道：AI 写错位置的路径（苏婉.爱意、好感度.苏婉、世界.攻城……）改到正确位置；
//   2. 保护脚本字段、开局锁定字段和只许下降的压力，限制人物数值的单轮变动；
//   3. 派生值：世界最高阶、危险等级、聚落类型、资源汇总、感染抗性、有效五维、历史最高……；
//   4. 换日结算：天数增加时，逐日处理感染、理智、收支、民心、建造、压力、攻城、孕期。
// 日结可重算。离队超重的丢弃顺序由警告的种子固定。

import { 可用库存, 随身位置, 主角背包物品, 主角闲置物品, 物品已穿戴, 是聚落库存, 聚落库存, 资源归类, 扣除聚落资源, 汇总库存, 库存分类, 是物品分类, 库存品质, 默认物品重量, 物品重量克, 物品负重克, 计算背包负重, 更新离队超重警告, 千克文本 } from '../../共用/库存.ts'; // @inline
import { 补全变动人口分项, 读取聚落人口 } from '../../共用/聚落人数.ts'; // @inline
import { 读开局缺项, 开局字段待补, 开局待补操作, 保存开局缺项, 校验补全值, 开局补全是否适用 } from '../../共用/开局补全.ts'; // @inline
import { 单一名分伴侣, 校验女性名分伴侣 } from '../../共用/名分伴侣.ts'; // @inline
import { 突破后上限, 开局阶位数值, 品级上限 } from '../../共用/阶位成长.ts'; // @inline
import { 能力池初值, 能力池配对 } from '../../共用/生存初值.ts'; // @inline
import { 读取觉醒技能, 读取本命觉醒系, 规范觉醒系 } from '../../共用/觉醒技能.ts'; // @inline
import { 读取固定训练, 固定训练格挡 } from '../../共用/固定训练.ts'; // @inline
import { 首醒身份, 投影阶位资源 } from '../../共用/觉醒投影.ts'; // @inline
import { 读取异能目录 } from '../../共用/异能目录.ts'; // @inline
import 剧情推进系统提示 from '../../插件/剧情推进/提示词/主系统提示词.txt?raw';
import 剧情推进用户提示 from '../../插件/剧情推进/提示词/拦截任务详细指令.txt?raw';
import 剧情推进注入指令 from '../../插件/剧情推进/提示词/最终注入指令.txt?raw';
import 情感剧情资料文本 from '../../共用/情感剧情资料.json?raw';
import { 情感阶段, 情感回落, 隐藏情感数值 } from '../../共用/情感阶段.ts'; // @inline

(() => {
// @include ../../共用/年龄.js
// @include 配置.js
// @include 数据与路径工具.js
// @include ../../共用/末日日历.js
// @include ../../共用/地域资料.js
// @include 世界动态资料.js
// @include 势力钟.ts
// @include 世界动态.ts
// @include 地点同步.ts
// @include 剧情地点.ts
// @include 人物支线资料.ts
// @include 人物支线提示.ts
// @include 情感剧情提示.ts
// @include 情感更新保护.ts
// @include 支线结算.ts
// @include 背包负重.ts
// @include 物资结算.ts
// @include 搜刮结算.ts
// @include 搜刮分类.ts
// @include 背包交易.ts
// @include 通讯委托.ts
// @include 操作回执.ts
// @include 剧情纪要.ts
// @include 剧情推进.ts
// @include 装备规则.ts
// @include 战斗判定.ts
// @include 实际遭遇.ts
// @include 战斗服务.ts
// @include 装备服务.ts
// @include 修炼判定.ts
// @include 修炼服务.ts
// @include 技能服务.ts
// @include 修炼事件.ts
// @include 命令改道.js
// @include 玩家声明.ts
// @include 开局补全结算.ts
// @include 身体正文.ts
// @include 欲系修为.ts
// @include 身体记录.ts
// @include 衣着记录.ts
// @include 字段保护.js
// @include 聚落条目结算.js
// @include 派生属性.js
// @include 世界时钟.ts
// @include 行程结算.ts
// @include 食水结算.ts
// @include 时间节点.ts
// @include 背包食水.ts
// @include 物资转移.ts
// @include 攻城结算.ts
// @include 聚落运营.ts
// @include 建筑服务.ts
// @include 物品服务.ts
// @include 用药服务.ts
// @include 遗物服务.ts
// @include 跨日结算.js
// @include 空补丁结算.ts
// @include 改名同步.js
// @include 手动编辑.ts
// @include 聚落条目提示.ts
// @include 世界书提示.ts
// @include MVU状态提示.ts
// @include 开局页恢复.ts
  // ---------- 五、挂载 ----------
  let 快照 = null;
  let 人物补丁 = [];
  let 情感命令 = [];
  let 开局写入 = [];
  let 库存顺序 = [];
  let 变量原文 = '';
  let 身体命令通报 = [];
  let 更新聊天;
  let 可结算 = false;
  const 挂载 = async () => {
    await waitGlobalInitialized('Mvu');
    initializeGlobal(数值编辑服务名, 手动编辑服务);
    挂战斗服务();
    挂装备服务();
    挂背包食水服务();
    挂物资转移服务();
    挂搜刮服务();
    挂背包交易服务();
    挂通讯委托服务();
    挂攻城服务();
    挂建筑服务();
    挂物品服务();
    挂玩家操作结算();
    挂纪要服务();
    挂剧情推进();
    挂修炼服务();
    挂技能服务();
    挂MVU状态提示();
    挂空补丁结算();
    挂旧开局页恢复();
    eventOn(Mvu.events.VARIABLE_UPDATE_STARTED, variables => {
      更新聊天 = SillyTavern.getCurrentChatId();
      可结算 = 新版聊天可写();
      快照 = clone(variables?.stat_data);
      人物补丁 = []; 开局写入 = []; 库存顺序 = []; 变量原文 = ''; 身体命令通报 = [];
      if (!可结算) return;
      const 旧回复 = 读取续写基准();
      const 操作基准 = 旧回复?.变量 ?? 玩家操作回执()?.数据;
      if (操作基准?.stat_data) variables.stat_data = clone(操作基准.stat_data);
      else if (variables.xingyun_snapshot_ref && !variables.stat_data) {
        const 上楼 = getLastMessageId() - 1;
        variables.stat_data = clone(读状态楼层(上楼)?.状态);
      } else variables.stat_data = 恢复快照档案(variables, getLastMessageId()).stat_data;
      快照 = clone(variables?.stat_data ?? null);
      情感命令 = [];
      人物补丁 = [];
      开局写入 = [];
      库存顺序 = [];
      变量原文 = '';
      身体命令通报 = [];
    });
    eventOn(Mvu.events.COMMAND_PARSED, (variables, commands, 正文) => {
      if (!可结算 || 更新聊天 !== SillyTavern.getCurrentChatId() || !新版聊天可写()) {
        commands.splice(0);
        return;
      }
      try {
        变量原文 = typeof 正文 === 'string' ? 正文 : '';
        检查MVU更新(变量原文, commands.length);
        略过已结算续写命令(commands, 变量原文);
        const 聚落 = variables?.stat_data?.聚落;
        if (plain(聚落)) {
          聚落.男性人数 ??= 0;
          聚落.女性人数 ??= 0;
        }
        整理人物衣着(variables?.stat_data);
        改道命令(variables, commands);
        过滤情感移动(commands);
        过滤预定义技能命令(variables?.stat_data, commands);
        过滤身体记录命令(commands, 快照 ?? variables.stat_data, 身体命令通报);
        过滤建筑命令(commands, variables?.stat_data);
        库存顺序 = 读取库存顺序(commands);
        if (plain(variables.stat_data) && commands.some(命令 => 拆路径(命令.args?.[0])[0] === '修炼')) {
          const 案 = variables.stat_data.修炼 = 读修炼案(variables.stat_data);
          案.已学功法 ??= {};
        }
        if (plain(聚落)) 准备聚落条目(聚落, commands);
        人物补丁 = 人物生存补丁路径(commands);
        if (读开局缺项(variables?.stat_data).length) 开局写入 = 读取开局写入(commands);
        情感命令.push(...clone(commands));
      } catch (e) { console.error('[星陨之后·结算] 准备更新命令失败', e); }
    });
    eventOn(Mvu.events.VARIABLE_UPDATE_ENDED, (variables, 第二参) => {
      try {
        if (!可结算 || 更新聊天 !== SillyTavern.getCurrentChatId()) return;
        if (!新版聊天可写()) {
          if (快照 === undefined) delete variables.stat_data;
          else variables.stat_data = clone(快照);
          return;
        }
        const 前 = 读取续写基准()?.变量?.stat_data ?? 玩家操作回执()?.数据?.stat_data
          ?? 快照 ?? 第二参?.stat_data;
        if (plain(前)) 保护情感结果(variables.stat_data, 前, 情感命令);
        结算(variables, 前, 人物补丁, 开局写入, 库存顺序, 变量原文, 身体命令通报);
        标记空补丁结算(variables, 变量原文);
        调度搜刮分类(variables.stat_data);
      } catch (e) { console.error('[星陨之后·结算] 结算失败', e); }
      finally { 快照 = null; 人物补丁 = []; 情感命令 = []; 开局写入 = []; 库存顺序 = []; 变量原文 = ''; 身体命令通报 = []; MVU诊断 = undefined; }
    });
    if (Mvu.events.BEFORE_MESSAGE_UPDATE) eventOn(Mvu.events.BEFORE_MESSAGE_UPDATE, 上下文 => {
      if (!可结算 || 更新聊天 !== SillyTavern.getCurrentChatId() || !新版聊天可写()) return;
      const 楼 = getLastMessageId(), 消息 = 读当前消息页(楼);
      if (消息?.role !== 'assistant' || 消息.extra?.[战斗记录键] || 消息.extra?.[修炼楼层键]) return;
      delete 上下文.variables[确定操作键];
      Object.assign(上下文.variables, 压缩快照档案(上下文.variables, 楼));
      delete 上下文.variables.xingyun_snapshot_ref;
    });
    恢复末尾操作楼();
  };
  globalThis.__星陨结算__ = { 拆路径, 改道, 改道命令, 恢复受保护, 派生全部, 换日, 结算 };   // 供调试
  if (typeof $ === 'function') $(() => { 挂载(); }); else 挂载();
})();
