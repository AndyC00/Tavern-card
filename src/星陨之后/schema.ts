// ===================== 《星陨之后》变量结构 v1 =====================
// z（Zod 4）由酒馆助手注入。本脚本只做校验与容错，不发奖、不结算。
// 字段注释：【AI】AI 按剧情写；【脚本】结算脚本计算，AI 不要写；【开局】开局页写入，之后锁定。

import z from 'zod';
import { 是聚落条目键, 聚落标题上限, 聚落正文上限 } from './共用/聚落条目.ts'; // @inline
import { 衣着部位, 规范外在 } from './共用/衣着.ts'; // @inline
import { 使用衣着记录 } from './共用/衣着范围.ts'; // @inline
import { 库存分类, 是物品分类, 库存品质, 默认物品重量, 物品重量克 } from './共用/库存.ts'; // @inline
import { 能力池初值, 能力池配对, 生存初值, 默认感染抗性 } from './共用/生存初值.ts'; // @inline
import { 职业名称列表, 派工职业列表 } from './共用/职业.ts'; // @inline
import { 异能系别ID } from './共用/异能目录.ts'; // @inline

// ---------- 一、容错工具 ----------
const MAX = 999999999;
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const asObject = v => plain(v) ? v : v == null ? {} : { _迁移原值: v };
const toInt = (v, fb = 0, min = 0, max = MAX) => {
  const n = v == null || v === '' ? fb : Number(String(v).replace(/[^\d.\-]/g, ''));
  return Math.min(max, Math.max(min, Number.isFinite(n) ? Math.trunc(n) : fb));
};
const number = (fb = 0, min = 0, max = MAX) => z.preprocess(v => toInt(v, fb, min, max), z.number()).prefault(fb);
const percent = (fb = 0) => number(fb, 0, 100);
const 修炼百分比 = z.preprocess(v => {
  const n = Number(String(v ?? 0).trim().replace(/[%％]$/, ''));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}, z.number()).prefault(0);
const signed = (fb = 0) => number(fb, -100, 100);
const text = (fb = '') => z.preprocess(v => v == null ? fb : typeof v === 'object' ? JSON.stringify(v) : String(v), z.string()).prefault(fb);
const flag = (fb = false) => z.preprocess(v => typeof v === 'string' ? /^(true|1|是|有|开|yes)$/i.test(v.trim()) : v == null ? fb : Boolean(v), z.boolean()).prefault(fb);
const pick = (values, fb, alias = {}) => z.preprocess(v => {
  if (v == null) return fb;
  const s = String(v).trim();
  const up = s.toUpperCase();
  if (values.includes(s)) return s;
  if (values.includes(up)) return up;                       // s → S
  for (const [k, to] of Object.entries(alias)) if (s.includes(k)) return to;
  return values.find(x => s.includes(x) || x.includes(s)) ?? fb;
}, z.enum(values)).prefault(fb);
const object = shape => z.preprocess(asObject, z.looseObject(shape)).prefault({});
const record = item => z.preprocess(v => plain(v) ? v : v == null ? {} : { 迁移原记录: v }, z.record(z.string(), item)).prefault({});
const list = item => z.preprocess(v => v == null ? [] : Array.isArray(v) ? v : String(v).split(/[、,，]/).map(s => s.trim()).filter(Boolean), z.array(item)).prefault([]);
const clock = (fb = '08:00') => z.preprocess(v => {
  const m = String(v ?? '').match(/(\d{1,2})[:：](\d{1,2})/);
  if (!m) return fb;
  return `${String(Math.min(23, +m[1])).padStart(2, '0')}:${String(Math.min(59, +m[2])).padStart(2, '0')}`;
}, z.string()).prefault(fb);

// ---------- 二、枚举 ----------
const 品级 = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', '神阶'];
const 熟练度 = ['入门', '熟练', '精通', '大成', '圆满'];
const 灵气浓度 = ['稀薄', '普通', '浓郁', '极浓', '狂暴'];
const 时段 = ['黎明前', '清晨', '上午', '正午', '下午', '黄昏', '夜晚', '深夜'];
const 天气 = ['晴天', '阴天', '雨天', '大雾', '暴风', '雷暴', '雪天', '干旱', '灵雾', '灵气潮涌'];
const 危险等级 = ['安全', '低', '中', '危险', '灾难'];
const 聚落类型 = ['无', '庇护所', '基地', '城镇', '城市'];
const 防御工事 = ['无', '简易路障', '木质围栏', '石墙', '城墙', '加固城墙'];
const 潮规模 = ['零星', '小股', '中等', '大规模', '灾难'];
const 区域类型 = ['城市碎片', '远古地貌', '遗迹', '资源区', '异兽领地', '禁飞区'];
const 建筑状态 = ['完好', '损坏', '建造中'];
const 部位 = ['头部', '颈部', '胸部', '腹部', '左臂', '右臂', '左手', '右手', '左腿', '右腿', '全身'];
const 伤势等级 = ['轻伤', '中伤', '重伤', '致残', '致命'];
const 人物状态 = ['同行', '在聚落', '外出', '失散', '失踪', '被俘', '阵亡', '未出现'];
const 身体 = ['健全', '植物人', '残疾', '尸变'];
const 关系 = ['无', '暗恋', '暧昧', '秘密恋人', '情人', '恋人', '夫妻', '分手', '离婚'];
const 品质 = 库存品质;
const 物品分类 = 库存分类;
const 势力状态 = ['未出现', '活跃', '覆灭', '归附', '结盟', '决裂', '离开'];

// ---------- 三、全局与开局 ----------
const 全局 = object({
  当前路线: pick(['待选择', '陆知行', '季伯常'], '待选择'),         // 【开局】之后锁定
  叙事视角: pick(['第三人称上帝'], '第三人称上帝'),
  欲系觉醒者: list(text()),                                          // 【开局】觉醒欲系的人：陆知行 / 季伯常
  欲系知情者: list(text()),                                          // 【AI】知道欲系秘密的人，写成“知情者→觉醒者”
  结构版本: number(1, 1, 2),                                         // 【脚本】2=预定义觉醒技能，1=旧档兼容
});

const 开局 = object({
  已完成: flag(false),                                               // 【开局】防止重复初始化
  时间点: pick(['灾变前一天', '陨石当天', '三个月', '一年', '三年', '十年'], '灾变前一天'),
  同行: list(text()),                                                // 【开局】开局同行者名单
  聚落规模: pick(聚落类型, '无'),
  待补全: list(text()),                                              // 【脚本】供旧界面显示
  已结算首轮: flag(false),
  AI基地生成: z.enum(['待生成', '成功', '失败']).optional(),
  灵气冲击已发生: z.boolean().optional().catch(undefined),              // 【脚本】第 1 天 11:50
  脚本初始化实力: z.boolean().optional().catch(undefined),
  待补全明细: z.array(z.object({
    路径: z.array(z.string()).min(1), 说明: z.string(),
    格式: z.enum(['文字', '地点', '整数', '正整数', '比例', '阶位', '品级', '状态', '身体', '关系', '支线', '表']),
    时机: z.enum(['立即', '在场', '灾后', '失散']), 非空: z.boolean().optional(), 已填写: z.boolean().optional(),
  })).optional().catch(undefined),
  改名: object({                                                     // 【开局】玩家给主角起的名字；变量键仍是 陆知行/季伯常，发给 AI 与显示时才换
    陆知行: object({ 姓: text(''), 名: text('') }),
    季伯常: object({ 姓: text(''), 名: text('') }),
  }),
});

// ---------- 四、世界 ----------
const 世界 = object({
  天数: number(1, 0),                       // 【AI】灾变第几天；0 = 灾变前一天
  时间: clock('08:00'),
  时段: pick(时段, '上午', { 凌晨: '黎明前', 早: '清晨', 中午: '正午', 午后: '下午', 傍晚: '黄昏', 晚: '夜晚', 半夜: '深夜', 午夜: '深夜' }),
  天气: pick(天气, '晴天', { 雷: '雷暴', 雪: '雪天', 雾: '大雾', 雨: '雨天', 风: '暴风', 阴: '阴天', 晴: '晴天', 旱: '干旱' }),
  当前地点: text('未知'),
  地点别名: z.record(z.string(), z.array(z.string())).optional().catch(undefined),
  地点待确认: z.object({ 原文: z.string(), 候选: z.array(z.string()) }).optional().catch(undefined),
  灵气浓度: pick(灵气浓度, '普通'),
  当前世界最高阶: number(4, 0, 10),          // 【脚本】按天数
  危险等级: pick(危险等级, '低'),             // 【脚本】
  威胁对比: object({
    周边最强异兽: number(1, 0, 11),           // 【AI】阶位
    周边最强丧尸: number(1, 0, 11),
    城内最强者: object({ 姓名: text('未知'), 阶位: number(0, 0, 11), 品级: pick(品级, 'F') }),
    异兽压力: percent(0),                     // 上涨【脚本】，清缴下降【AI】
    丧尸压力: percent(0),
  }),
  地图: record(object({
    类型: pick(区域类型, '远古地貌'),
    灵气浓度: pick(灵气浓度, '普通'),
    状态: text('待探索'),
    发现天数: number(0),
    最后到访天数: number(0),
    方位: text('未知'),
    路线: text('未知'),
    资源: text(''),
    风险: text('未知'),
    备注: text(''),
  })),
  路段: record(z.object({
    起: z.string().trim().min(1), 到: z.string().trim().min(1), 方式: z.enum(['地面', '行船']),
    状态: z.enum(['已确认', '封锁', '待确认']), 最短天数: z.number().min(0).optional(), 最长天数: z.number().min(0).optional(),
    风险: z.enum(['未知', '低', '中', '高']).default('未知'), 依据: z.string().trim().min(1),
  }).optional().catch(undefined)),
  行程: z.object({
    路段: z.array(z.object({ 起: z.string().min(1), 到: z.string().min(1), 分钟: z.number().int().nonnegative() })).min(1),
    本段已走: z.number().int().nonnegative(),
    未知路段: z.string().optional(),
    停在: z.string().optional(),
  }).optional().catch(undefined),
});

// ---------- 五、聚落 ----------
const 聚落条目文本 = (上限: number) => z.string().trim().min(1).max(上限).catch('');
const 聚落条目表 = z.preprocess(值 => plain(值) ? Object.fromEntries(Object.entries(值).filter(([键]) => 是聚落条目键(键))) : {}, z.record(z.string(), z.object({
  标题: 聚落条目文本(聚落标题上限), 正文: 聚落条目文本(聚落正文上限),
}).prefault({}).catch({ 标题: '', 正文: '' })));
// 新键缺省不填零：保留旧原始键供玩家预览确认，不能把旧职业静默接入运行池。
const 可选职业人数 = z.preprocess(值 => 值 === undefined ? undefined : toInt(值), z.number().optional());
const 正式职业分工 = z.preprocess(asObject, z.looseObject(Object.fromEntries(
  [...职业名称列表, '空闲'].map(名 => [名, 可选职业人数]),
))).prefault({});
// 不给旧实例/工程默认派工。loose 保留旧明细供一次性迁移确认。
const 建筑职业明细 = z.looseObject(Object.fromEntries(派工职业列表.map(名 => [名, z.number().int().nonnegative().optional()]))).optional();
const 聚落 = object({
  名称: text('无'),
  规矩: 聚落条目表,
  流言: 聚落条目表,
  类型: pick(聚落类型, '无'),                // 【脚本】按人口 + 防御工事判定
  控制者: text('无'),
  总人口: number(0),
  男性人数: 可选职业人数,
  女性人数: 可选职业人数,
  觉醒者人数: number(0),
  普通人人数: number(0),
  民心: percent(60),                         // 每日变化【脚本】，事件变化【AI】
  领地面积: text(''),                        // 平方公里，一句话
  防御工事: pick(防御工事, '无'),
  工事耐久: percent(100),
  特殊建筑: record(object({ 类型: text('未知'), 等级: number(1, 1), 状态: pick(建筑状态, '完好'), 效果: text('') })),
  设施: record(object({
    类型: text('未知'), 等级: number(1, 1), 状态: pick(建筑状态, '完好'),
    基础日产出: text(''),                     // 写成「食物+30，水+20」，换日时脚本按人手与民心折算
    日耗: text(''),                           // 写成「燃料+1」，换日时脚本扣除
    所需人手: number(0), 投入人手: number(0),
    投入岗位: text('自动'),
  })),
  建造队列: record(object({                  // 人手按岗位分配，竣工由脚本登记
    目标: pick(['设施', '特殊建筑'], '设施'), 类型: text(''), 材料: text(''),
    工期天数: number(1, 1), 已进行天数: number(0), 投入人手: number(0),
    操作: pick(['新建', '升级'], '新建'), 目标名称: text(''), 投入岗位: text('工匠'), 完工配置: z.record(z.string(), z.unknown()).optional().catch(undefined),
    工期余量: z.number().min(0).lt(1).optional().catch(undefined),
  })),
  // 缺省保持 undefined：老档必须经过玩家迁移确认，不可因 schema 解析被当成新系统。
  建筑开局草案: z.object({ 说明: text(''), 规模: text(''), 方案: z.enum(['标准', '空白', '自定义']).optional(), 已确认: flag(false) }).optional(),
  建筑系统: z.looseObject({
    版本: z.union([z.literal(1), z.literal(2)]), 目录版本: number(1, 1),
    实例: record(object({
      ID: text(''), 蓝图ID: text(''), 名称: text(''), 等级: number(1, 1),
      状态: pick(['完好', '损坏', '暂停'], '完好'), 投入人手: number(0), 耐久: percent(100),
      职业派工: 建筑职业明细, 实际职业人手: 建筑职业明细,
      实际人手: z.number().nonnegative().optional(), 运行日: z.number().nonnegative().optional(), 运行状态: z.string().optional(),
      生效日: z.number().int().nonnegative().optional(), 前等级: z.number().int().nonnegative().optional(),
      当日产出: z.record(z.string(), z.number().nonnegative()).optional(),
      鉴定队列: z.array(z.object({ 物品: z.string(), 提交日: z.number().int().nonnegative() })).optional(),
      最后鉴定日: z.number().int().nonnegative().optional(),
    })),
    工程: record(object({
      ID: text(''), 实例ID: text(''), 蓝图ID: text(''), 类型: pick(['建造', '升级', '修缮'], '建造'),
      目标等级: number(1, 1), 总人日: number(1, 1), 已完成人日: number(0), 投入人数: number(0),
      最大施工人数: number(1, 1), 状态: pick(['施工中', '暂停'], '施工中'), 优先级: number(0),
      职业派工: 建筑职业明细, 实际职业人手: 建筑职业明细,
      已付材料: list(object({ 资源ID: text(''), 名称: text(''), 单位: text('份'), 数量: number(0), 阶位: z.number().nonnegative().optional() })),
      开工日: number(0), 目录版本: number(1, 1),
      提交路线: z.string().optional(), 提案对象: z.string().optional(),
    })),
    已解锁: list(text()), 环境: record(z.boolean()), 最后结算日: number(0), 序号: number(0),
    回执: record(list(text())), 研究点: number(0),
    待领产出: record(object({ 资源ID: text(''), 名称: text(''), 单位: text('份'), 数量: number(0), 阶位: z.number().nonnegative().optional() })),
    // 迁移留档保留未知旧字段，不把它们当作可执行建筑数据。
    迁移备份: z.record(z.string(), z.unknown()).optional(),
    旧设施: z.record(z.string(), z.unknown()).optional(), 旧工程: z.record(z.string(), z.unknown()).optional(),
  }).optional(),
  研究: object({ 当前项目: text('无'), 进度: percent(0), 已解锁: list(text()) }),
  分工: 正式职业分工,
  攻城: object({                             // 日期与次数【脚本】
    成为基地日: number(0),
    下次兽潮日: number(0),
    下次丧尸潮日: number(0),
    兽潮次数: number(0),
    丧尸潮次数: number(0),
    预计兽潮规模: pick(潮规模, '零星'),
    预计丧尸潮规模: pick(潮规模, '零星'),
    已摸清兽潮: flag(false),
    已摸清丧尸潮: flag(false),
    记录: record(object({
      天数: number(1, 0), 类型: pick(['兽潮', '丧尸潮', '双潮同至'], '兽潮'), 规模: text('零星'), 结果: text(''), 伤亡: text(''),
      远方: z.boolean().optional(), 已收到: z.boolean().optional(),
      工事损失: z.number().int().nonnegative().optional(),
      物资损失: z.record(z.string(), z.number().nonnegative()).optional(),
    })),
    待处理: record(object({
      日期: number(1, 0), 类型: pick(['兽潮', '丧尸潮', '双潮同至'], '兽潮'), 规模: text(''),
      需玩家: flag(false), 已处理: flag(false), 应对楼层: z.number().int().nonnegative().optional(),
      决定: z.enum(['守城', '撤离', '交给守军', '等待']).optional(),
      远程: z.boolean().optional(), 历史待核对: z.boolean().optional(),
    })),
  }),
});

// ---------- 六、人物（玩家与所有有名角色共用） ----------
const 异能 = object({
  系别ID: z.enum(['', ...异能系别ID]).optional().catch(''), // 【脚本】非法 ID 不退回名称猜系
  名称: text('无'), 系别: text(''), 小系: text(''),
  品级: pick(品级, 'F'), 品级进度: percent(0),
});
const 心上人 = object({
  爱意: percent(0), 历史最高: percent(0),
  关系: pick(关系, '无'), 公开: flag(false),
});
const 情感 = object({                         // 只对陆知行身边的女性生效
  亲属身份: text(''),                         // 对陆知行：母亲/姐姐/妹妹/妻子/姨妈/表嫂
  爱意: percent(0), 爱意历史最高: percent(0),
  与陆知行关系: pick(关系, '无'),
  与陆知行关系公开: z.boolean().optional().catch(undefined),
  心上人: record(心上人),                     // 键 = 对方姓名
  堕落: percent(0),
  堕落日: number(0), 堕落当日涨幅: number(0),   // 【脚本】限速用：最近一次涨堕落的天数、当天已涨多少
  心爱之人: text('无'),
  名分伴侣: text('无'),
  契约: record(object({                        // 键 = 契约名；欲系
    立约者: text(''),                          // 与她立约的欲系觉醒者
    内容: text(''), 状态: pick(['进行中', '已完成', '违约'], '进行中'),
    订立天数: number(0), 特殊晶核: text('未产出'),
  })),
});
const 能力池 = z.preprocess(值 => {
  const 池 = { ...asObject(值) };
  for (const [当前, 上限] of 能力池配对) {
    池[当前] = toInt(池[当前], toInt(池[上限], 能力池初值[上限]), 0);
  }
  return 池;
}, object({
  生命: number(能力池初值.生命), 生命上限: number(能力池初值.生命上限),
  体力: number(能力池初值.体力), 体力上限: number(能力池初值.体力上限),
  精神力: number(能力池初值.精神力), 精神力上限: number(能力池初值.精神力上限),
  灵气值: number(能力池初值.灵气值), 灵气上限: number(能力池初值.灵气上限),
})).prefault({});

const 人物 = object({
  性别: pick(['女', '男', '未知'], '未知'),
  年龄: number(0, 0, Number.MAX_SAFE_INTEGER), // 【玩家】0 = 未确认
  身份: text(''),                              // 一句话：与主角的关系或来历（主要用于自定义角色、配角）
  状态: pick(人物状态, '同行', { 死: '阵亡', 走散: '失散', 下落不明: '失踪', 抓: '被俘', 掳: '被俘', 俘: '被俘', 身边: '同行', 基地: '在聚落' }),
  位置: text('未知'),
  当前行动: text(''),
  已知线索: text(''),                           // 主角亲历或听到的下落线索，可含未经证实的传闻
  身体: pick(身体, '健全'),
  能力池,
  生存: object({
    饱食度: percent(生存初值.饱食度), 水分: percent(生存初值.水分), 感染度: percent(生存初值.感染度), 理智: percent(生存初值.理智), 感染压制: z.boolean().optional(),
    食水余数: z.object({ 饱食度: z.number().int().min(0).max(1439), 水分: z.number().int().min(0).max(1439) }).optional().catch(undefined),
  }),
  实力: object({
    阶位: number(0, 0, 11),
    修炼进度: 修炼百分比,
    突破感应: pick(['未到', '将至', '已到'], '未到'),
    五维: object({ 力量: number(10), 智力: number(10), 体质: number(10), 精神: number(10), 敏捷: number(10) }),
    主异能: 异能,
    副异能: record(异能),
    功法: text('无'),
    规则感悟: record(object({ 系别: text(''), 档位: pick(['初窥', '入微', '小成', '大成', '圆满'], '初窥'), 主规则: flag(false) })),
    _技能进度: z.record(z.string(), object({ 经验: number(0, 0, 3000) })).optional(), // 【脚本】战斗与学习的十分点经验，只按可信前态恢复
    _传承技能: z.record(z.string(), object({ 编号: z.string(), 来源: z.string(), 楼层: z.number().int().nonnegative(), 功法: z.string().optional() })).optional(), // 【脚本】仅由已核验来源的一次性研读回执写入
  }),
  药效: z.object({ 体质扣除: z.number().optional(), 驻颜: z.boolean().optional(), 灵气稳定至: z.number().optional() }).optional(),
  装备: object({ 武器: text('无'), 防具: text('无'), 饰品1: text('无'), 饰品2: text('无') }),  // 填库存物品的键
  伤势: record(object({ 部位: pick(部位, '全身'), 等级: pick(伤势等级, '轻伤'), 描述: text(''), 受伤天数: number(0) })),
  异常状态: record(object({ 效果: text(''), 剩余: text(''), 来源: text('') })),
  外在: z.preprocess(值 => 规范外在(asObject(值)), z.looseObject({
    衣着: z.record(z.enum(衣着部位), z.string().regex(/^[^\r\n｜|]*$/)).optional(),
    外貌备注: text(''),
    _衣着旧记录: z.string().optional(),
  })).prefault({}),
  内心话: text(''),
  怀孕: object({ 状态: pick(['无', '怀孕', '分娩后'], '无'), 天数: number(0), 父亲: text(''), 类型: pick(['人类', '尸婴', '未知'], '人类') }),
  情感: 情感,
  身体记录: object({                           // 【脚本】仅核准反馈可增长；可信开局一次初始化/玩家编辑除外
    口腔: number(0), 阴道: number(0), 肛门: number(0),
    无保护内射: number(0),
    受孕窗风险: number(0),                      // 【脚本】无保护内射发生在受孕窗内时自动 +1
    最近: text(''),                              // 【脚本】事件入账后记录时间、对象、地点；保留旧文本与玩家编辑
  }),
  生理: object({ 周期偏移: number(-1, -1, 27) }), // 【脚本】-1 时按姓名自动生成
  名分伴侣: text(''),                          // 只对男性生效：公开的妻子、恋人，可以不止一人，用“、”分隔
  忠诚: object({                               // 只对男性生效：对效忠对象的真实忠心
    忠心: percent(50),
    忠心历史最高: percent(0),                  // 【脚本】
    效忠对象: text(''),                        // 空 = 当前主角
  }),
  支线: record(object({ 阶段: number(0, 0, 5), 备注: text('') })),   // 键 = 支线名
  暗线: object({                               // 失散时由 AI 维护，只给 AI 与玩家状态栏
    所在: text(''), 同伴: text(''), 处境: text(''), 近况: text(''),
    在寻找家人: flag(true), 更新天数: number(0),
  }),
  开局状态: text(''),                          // 【开局】玩家填写
  失散原因: text(''),                          // 【开局】玩家填写，空由 AI 编
  公开异能: text(''),
  开局相识: text(''),
  死亡: object({ 天数: number(0), 原因: text('') }),
  派生: object({                               // 【脚本】全部由结算脚本计算
    感染抗性: percent(默认感染抗性),
    感染抗性偏移: number(0, -MAX * 2, MAX * 2).optional(), // 开局基准与当时公式的差，后续只由脚本维护
    品级上限阶: number(4, 0, 11),
    生存惩罚: list(text()),
    倒地: z.boolean().optional().catch(undefined),
    有效五维: object({ 力量: number(10), 智力: number(10), 体质: number(10), 精神: number(10), 敏捷: number(10) }),
    周期日: number(0, 0, 28),                  // 女性：1–28；0 = 不适用
    生理期: pick(['不适用', '经期', '安全期', '受孕窗', '孕中'], '不适用'),
  }),
});

// ---------- 七、物资 ----------
const 单件重量 = z.preprocess(v => 物品重量克(v) / 1000, z.number());
const 物资 = object({
  库存: record(object({                        // 键 = 物品唯一 id 或名称；唯一事实源
    名称: text(''), 分类: pick(物品分类, '其他'),
    资源ID: z.string().optional(),
    阶位: number(0, 0, 11), 品质: pick(品质, '无'),
    数量: number(1), 单位: text('个'), 重量: 单件重量.prefault(默认物品重量),
    归属: text('聚落'), 位置: text('仓库'),
    污染: z.boolean().optional(),                 // 【AI】仅被污染的饮水写 true；净化后清除
    耐久: percent(100), 已鉴定: z.boolean().optional(),
    晶核来源: pick(['非人', '人类已处理', '人类未处理', '特殊', '未知'], '未知').optional(),
    说明: text(''), 特性: z.string().optional(),
    功法品级: z.enum(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS']).optional().catch(undefined),
  })),
  资源汇总: object({                           // 【脚本】由库存汇总
    食物: number(0), 水: number(0), 药品: number(0), 燃料: number(0), 电力: number(0), 建材: number(0),
    晶核: object({ 一阶: number(0), 二阶: number(0), 三阶: number(0), 四阶: number(0), 五阶及以上: number(0) }),
  }),
  贡献点: object({ 领地: number(0), 官方: number(0) }),
  交易记录: list(text()),                      // 【AI】「第N天｜地点｜对象｜给出→得到」，只留最近 10 条
});

// ---------- 八、势力 ----------
const 势力 = record(object({                   // 键 = 十七区/铁港基地/苍狼公会/秃鹫/归墟圣会/第三实验站/驼铃商队/黑鬃狼王/种公
  进度: number(-1, -1, 8),                     // 【脚本】-1 = 尚未初始化
  下次推进日: number(0),                       // 【脚本】0 = 尚未排期
  关系: signed(0),
  状态: pick(势力状态, '活跃'),
  备注: text(''),
}));

// ---------- 九、通讯、委托、记录 ----------
const 通讯 = object({
  设备: pick(['无', '手机', '对讲机', '无线电', '低级手环', '高级手环'], '手机'),
  范围: pick(['仅身边', '本聚落', '灵能塔覆盖范围', '无视距离', '正常（灾变前）'], '正常（灾变前）'),
  联系人: record(object({ 身份: text(''), 所在: text(''), 方式: text(''), 可联系: flag(false),
    已确认覆盖: z.boolean().optional(), 阻隔: z.boolean().optional() })),
  广播: text(''),
  阻隔: z.boolean().optional().catch(undefined),
  灵能塔覆盖: z.boolean().optional().catch(undefined),
});
const 搜刮分类字段 = {
  分类状态: z.enum(['待选', '已确认']).optional(),
  分类批次: z.string().optional(),
  分类标识: z.string().optional(),
  分类已请求: z.boolean().optional(),
  申报分类: z.enum(['晶核']).optional(),
};
const 物资变动项 = z.object({
  键: z.string().trim().min(1).max(100), 数量: z.number().int().min(1).max(999999999),
  名称: z.string().trim().min(1).max(100).optional(), 分类: z.enum(物品分类).optional(),
  单位: z.string().trim().min(1).max(20).optional(), 重量: 单件重量.optional(),
  阶位: z.number().int().min(0).max(11).optional(),
  品质: z.enum(品质).optional(), 来源总量: z.number().int().positive().max(999999999).optional(),
  晶核来源: z.enum(['非人', '人类已处理', '人类未处理', '特殊', '未知']).optional(),
  说明: z.string().optional(), 特性: z.string().optional(),
    功法品级: z.enum(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS']).optional(),
});
const 物资操作项 = z.object({
  类型: z.enum(['搜刮', '交易']), 来源: z.string().trim().min(1).max(100),
  给出: z.array(物资变动项).max(16).default([]), 获得: z.array(物资变动项).max(16).default([]),
  结算积分: z.object({ 账户: z.enum(['领地', '官方']), 变化: z.number().int().min(-999999999).max(999999999) }).optional(),
});
const 委托 = record(object({
  发布者: text(''), 内容: text(''), 要求: text(''), 报酬: text(''), 期限: text(''),
  地点: z.string().optional(), 截止天数: z.number().int().nonnegative().optional(),
  状态: pick(['可接', '进行中', '待交付', '已完成', '失败', '过期'], '可接'),
  交付物资: z.array(物资变动项).optional(), 报酬物资: z.array(物资变动项).optional(),
  报酬贡献点: z.object({ 账户: z.enum(['领地', '官方']), 变化: z.number().int().nonnegative() }).optional(),
  完成证据: z.object({ 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(), 原句: z.string() }).optional(),
  报酬已领: z.boolean().optional(),
}));
const 战斗对手档 = z.object({
  人物键: z.string(), 名称: z.string(), 阶位: number(0, 0, 11), 品级: pick(品级, 'F'),
  能力池: z.object({
    生命: number(100), 生命上限: number(100, 1), 体力: number(100), 体力上限: number(100),
    灵气值: number(0), 灵气上限: number(0),
  }),
  五维: z.object({ 力量: number(10), 体质: number(10), 精神: number(10), 敏捷: number(10) }).optional(),
});
const 对手物种 = z.enum(['人类', '丧尸', '异兽', '其他']);
const 感染招式 = z.enum(['抓击', '咬击']);
const 修炼事件提案 = z.object({
  类型: z.enum(['契机', '感悟', '功法']), 来源编号: z.string().trim().min(1).max(100),
  名称: z.string().trim().min(1).max(60), 证据: z.string().trim().min(4).max(120),
  等级: z.enum(['普通', '重大', '罕见', '唯一']).optional(),
  系别: z.string().trim().min(1).max(24).optional(),
  品级: z.enum(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS']).optional(),
});

const 遭遇反馈项 = z.object({
    操作: z.enum(['登记', '处置']), 编号: z.string().optional(),
    名称: z.string().trim().min(1).max(60).optional(), 人物键: z.string().optional(), 类型: 对手物种.optional(),
    阶位: z.number().int().min(0).max(11).optional(), 品级: z.enum(品级).optional(),
    当前生命: z.number().int().nonnegative().optional(), 招式: 感染招式.optional(),
    证据: z.string().trim().min(2).max(120),
  });
const 记录 = object({
  技能传承: z.object({
    编号: z.string(), 主角: z.string(), 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(),
    来源: z.string(), 奖励: z.string(), 事实: z.string(),
  }).optional().catch(undefined),
  技能外勤: z.object({
    编号: z.string(), 主角: z.string(), 动作: z.enum(['调息', '打坐', '安全休息', '睡眠', '治疗', '安神', '凝水', '练习', '急救']),
    目标: z.string().optional(), 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(), 事实: z.string(),
  }).optional().catch(undefined),
  NPC删除记录: z.record(z.string(), z.object({
    删除楼层: z.number().int().nonnegative(), 删除备选: z.number().int().nonnegative(),
    删除天数: z.number().int().nonnegative(), 身份版本: z.number().int().positive(),
    历史别称: z.array(z.string()), 旧事件: z.array(z.string()),
    旧纪要: z.array(z.string()).optional(),
  })).optional().catch(undefined), // 【脚本】仅玩家删除维护，历史存档缺省为空
  纪要提案: z.object({
    类型: z.enum(['转折', '约定', '发现', '状态变化']), 证据: z.string().trim().min(6).max(160),
    玩家证据: z.string().trim().min(2).max(160).optional(),
    接续编号: z.string().regex(/^XY-\d+-\d+-[a-z0-9]+$/).optional(),
  }).optional().catch(undefined),
  纪要: z.array(z.object({
    编号: z.string(), 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(), 天数: z.number().int().nonnegative(),
    类型: z.string(), 地点: z.string(), 摘要: z.string(), 来源: z.string(),
    来源楼层: z.array(z.object({ 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(),
      证据: z.string(), 正文指纹: z.number().int().nonnegative().optional() })).optional(),
  })).optional().catch(undefined),
  物资操作: 物资操作项.optional().catch(undefined),
  物资转移: z.array(z.object({
    方向: z.enum(['入库', '取出']), 库存键: z.string().trim().min(1).max(100),
    数量: z.number().int().positive().max(MAX),
  })).max(16).optional().catch(undefined),
  // 本轮的模型输入，结算时逐项整理，持久化的搜刮点仍按物资结构校验。
  搜刮反馈: z.unknown().optional(),
  搜刮地点待确认: z.record(z.string(), z.object({
    楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(), 玩家楼层: z.number().int().nonnegative(),
    序号: z.string(), 原文: z.string(), 候选: z.array(z.string()),
    反馈: z.object({ 操作: z.enum(['查看', '发现']), 来源: z.string(), 来源编号: z.string().optional(),
      风险: z.string(), 清单: z.array(物资变动项.extend(搜刮分类字段)).optional() }),
  })).optional().catch(undefined),
  搜刮结果: z.object({
    楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(), 正文: z.number(),
    提示: z.array(z.string()), 补单: z.object({
      地点: z.string(), 来源: z.string().optional(), 来源编号: z.string().optional(),
      证据: z.string().optional(), 已入账: z.record(z.string(), z.number().int().positive()).optional(),
    }).optional(),
  }).optional().catch(undefined),
  搜刮点: z.record(z.string(), z.object({
    名称: z.string(), 地点: z.string(), 风险: z.string(), 已打开: z.boolean(),
    物品: z.array(物资变动项.extend({
      ...搜刮分类字段, 编号: z.string(), 已取: z.number().int().nonnegative(), 重量: 单件重量.prefault(默认物品重量),
      地面属性: z.record(z.string(), z.unknown()).optional(),
    })),
  })).optional().catch(undefined),
  遭遇: z.record(z.string(), z.object({
    地点: z.string(), 类型: 对手物种, 状态: z.enum(['遭遇', '倒地', '击杀']), 对手: 战斗对手档,
    招式: 感染招式.optional(),
    来源: z.enum(['剧情', '玩家补录']), 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(),
    证据: z.string(),
  })).optional().catch(undefined),
  遭遇反馈: z.union([遭遇反馈项, z.array(遭遇反馈项.optional().catch(undefined)).transform(项 => 项.filter(Boolean))]).optional().catch(undefined),
  修炼事件反馈: 修炼事件提案.optional().catch(undefined),
  修炼事件: z.record(z.string(), 修炼事件提案.extend({
    主角: z.string(), 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(), 地点: z.string(),
  })).optional().catch(undefined),
  待确认交易: z.object({
    编号: z.string(), 条款: 物资操作项,
    场景: z.object({ 聊天: z.string(), 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(),
      正文: z.number().int().nonnegative(), 地点: z.string(), 对象: z.string() }).optional(),
  }).optional().catch(undefined),
  撤销报价: z.string().optional().catch(undefined),
  委托反馈: z.object({ 编号: z.string(), 操作: z.enum(['接取', '完成', '交付']), 证据: z.string().optional() }).optional().catch(undefined),
  独立物资变动: z.array(z.object({
    键: z.string().min(1), 增减: z.number().int().min(-999999999).max(999999999), 证据: z.string().trim().min(2).max(100),
  })).max(16).optional().catch(undefined),
  物资回执: z.record(z.string(), z.string()).optional().catch(undefined),
  已搜刮: z.record(z.string(), z.record(z.string(), z.object({
    已取: z.number().int().nonnegative(), 总量: z.number().int().positive(),
  }))).optional().catch(undefined),
  支线反馈: z.object({
    人物: z.string().min(1), 支线: z.string().min(1), 原阶段: z.number().int().min(0).max(4),
    已发生: z.string().trim().min(2), 暗线: z.boolean().optional(), 重逢证据: z.string().trim().min(2).optional(),
  }).optional().catch(undefined),
  基地开局反馈: z.unknown().optional(),
  身体记录反馈: z.array(z.object({
    人物: z.string().trim().min(1), 项目: z.enum(['口腔', '阴道', '肛门', '无保护内射']),
    增加: z.number().int().min(1).max(3).optional(), // 兼容旧反馈，脚本固定 +1
    对象: z.string().optional(), 地点: z.string().optional(), 时间: z.string().optional(),
  }).catch(undefined)).max(64).optional().catch(undefined),
  身体记录回执: z.object({
    轮次: z.string(), 额度: z.record(z.string(), z.number().int().min(0).max(3)),
    近期: z.array(z.string()).max(64),
    欲系修为: z.object({
      女性: z.record(z.string(), z.object({
        阶位: z.number(), 进度: z.number(), 主异能: z.record(z.string(), z.unknown()),
        停修: z.boolean(), 待补: z.boolean(), 收益: z.number(), 接管: z.boolean().optional(), 校正: z.boolean().optional(), 首醒: z.record(z.string(), z.unknown()).optional(),
      })),
      对象: z.record(z.string(), z.number()), 分组: z.record(z.string(), z.number()),
    }).optional(),
  }).optional().catch(undefined),              // 【脚本】续写共享额度，最近依据防重
  时间推进: z.object({
    分钟: z.number().int().min(0).max(1440 * 36600),
    节点: z.array(z.object({
      分钟: z.number().int().min(0).max(1440 * 36600),
      变化: z.array(z.object({ 路径: z.string().min(1), 值: z.unknown().optional(), 增减: z.number().int().optional() })).min(1),
    })).optional(),
  }).optional().catch(undefined),
  行程反馈: z.object({
    完成路段: z.number().int().nonnegative(), 本段经过: z.number().int().nonnegative().optional(), 停在: z.string().trim().max(100).optional(),
  }).optional().catch(undefined),
  上次行程楼层: z.number().int().nonnegative().optional().catch(undefined),
  聚落外出口粮: z.object({ 聚落: z.string(), 人员: z.array(z.string()) }).optional().catch(undefined),
  攻城反馈: z.object({
    编号: z.string().min(1), 结果: z.string().trim().min(1), 伤亡: z.string().trim().min(1),
    工事损失: z.number().int().min(0).max(100), 死亡人数: z.number().int().min(0),
    男性死亡: z.number().int().min(0).optional(), 女性死亡: z.number().int().min(0).optional(),
  }).optional().catch(undefined),
  攻城来报: z.object({ 编号: z.string(), 证据: z.string() }).optional().catch(undefined),
  当前目标: text(''),
  上次玩家声明楼层: z.number().int().nonnegative().optional().catch(undefined),
  最近事件: list(text()),                      // 【AI】「第N天：一句话」；超过 10 条由脚本移入归档
  归档事件: list(text()),                      // 【脚本】
  外置纪要关联: z.record(z.string(), z.object({
    指纹: z.string(), 聊天: z.string(), 楼层: z.number().int().nonnegative(), 页: z.number().int().nonnegative(), 证据: z.string(),
  })).optional().catch(undefined),
  势力反馈: z.object({
    名称: z.string(), 阶段: z.number().int().min(0).max(8),
    结果: z.enum(['阶段落实', '受挫', '重创', '获得机会']),
    编号: z.string().optional(), 证据: z.string().optional(),
  }).optional().catch(undefined),               // 【AI】单次事件，由脚本消费
  势力事件: z.record(z.string(), z.object({
    编号: z.string(), 阶段: z.number().int().nonnegative(), 日期: z.number().int().nonnegative(),
    预兆: z.string(), 提出楼层: z.number().int().min(-1),
  })).optional().catch(undefined),
  势力事件回执: z.record(z.string(), z.object({
    结果: z.string(), 玩家楼层: z.number().int().nonnegative(), 楼层: z.number().int().nonnegative(),
    页: z.number().int().nonnegative(), 证据: z.string(),
  })).optional().catch(undefined),
  最近事件推荐: z.object({
    类别: z.string(), 编号: z.string(), 玩家楼层: z.number().int().nonnegative(),
  }).optional().catch(undefined),               // 【脚本】
  结算: object({                               // 【脚本】
    上次结算天数: number(-1, -1),               // -1 = 尚未开始计时
    食水结算分钟: z.number().int().nonnegative().optional().catch(undefined),
    背包超重: z.object({ 楼层: z.number().int().nonnegative(), 种子: z.string() }).optional().catch(undefined),
    背包丢弃: z.object({
      楼层: z.number().int().nonnegative(), 地点: z.string(),
      物品: z.array(z.object({ 名称: z.string(), 数量: z.number().int().positive(), 单位: z.string() })),
    }).optional().catch(undefined),
    报告天数: number(-1, -1),
    报告: text(''),
  }),
});

const 回合战报 = list(z.object({
     反噬: z.number().int().nonnegative().optional(),
     治疗: z.number().int().nonnegative().optional(), 自损: z.number().int().nonnegative().optional(),
     吸血: z.number().int().nonnegative().optional(),
     护盾生成: z.number().int().nonnegative().optional(), 护盾吸收: z.number().int().nonnegative().optional(),
      反伤: z.number().int().nonnegative().optional(),
     返还灵气: z.number().int().nonnegative().optional(), 返还体力: z.number().int().nonnegative().optional(),
     再生: z.number().int().nonnegative().optional(), 灼烧: z.number().int().nonnegative().optional(),
     回溯: z.number().int().nonnegative().optional(),
     异常: list(z.string()).optional(),
    附带: 感染招式.optional(), 感染: z.number().int().nonnegative().optional(),
     行动者: z.enum(['主角', '队友', '对手']), 行动: z.string(),
     行动者人物键: z.string().optional(), 行动者名称: z.string().optional(),
     目标人物键: z.string().optional(), 目标名称: z.string().optional(), 未行动原因: z.string().optional(),
     连携: z.string().optional(),
     反应: z.string().optional(),
    骰点: list(number(1, 1, 100)), 修正: signed(0, -60, 60), 判定: z.string(),
    伤害: number(0), 体力: signed(0, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
    灵气: signed(0, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
    技能效果: z.boolean().optional(), 有效防护: z.number().int().nonnegative().optional(), 格挡: z.number().int().min(0).max(8).optional(),
    装备: z.array(z.object({
      物品键: z.string(), 名称: z.string(), 槽位: z.enum(['武器', '防具', '饰品1', '饰品2']),
      加成: z.number().min(0).max(35), 耐久前: percent(), 耐久后: percent(),
    })).optional(),
  }));
const 战斗 = z.object({
  编号: z.string(),
  回合: number(0, 0, Number.MAX_SAFE_INTEGER),
  主角: z.enum(['陆知行', '季伯常']),
  契机对手: flag(false).optional(),
  遭遇编号: z.string().optional(), 战果已发送: z.boolean().optional(),
  对手: 战斗对手档,
  队友: z.array(战斗对手档.extend({ 武器: z.string().optional() })).optional(),
  结果: z.enum(['交战中', '胜利', '败北', '撤退', '中断']),
  地点: z.string().optional(), 结束原因: z.string().optional(), 最后动作: z.string().optional(),
  状态: z.object({
     主角: z.record(z.string(), z.object({ 层: z.number().int().positive(), 余: z.number().int().positive() })),
     对手: z.record(z.string(), z.object({ 层: z.number().int().positive(), 余: z.number().int().positive() })),
     上招: z.object({ 主角: z.string().optional(), 对手: z.string().optional() }).optional(),
     已恢复: z.number().int().nonnegative().optional(),
      对手恢复: z.number().int().nonnegative().optional(),
      连续防御: z.object({ 主角: z.number().int().nonnegative(), 对手: z.number().int().nonnegative() }).optional(),
      护盾: z.object({ 主角: z.number().int().nonnegative(), 对手: z.number().int().nonnegative() }).optional(),
      上轮损失: z.object({ 主角: z.number().int().nonnegative(), 对手: z.number().int().nonnegative() }).optional(),
  }).optional(),
  历史战报: z.array(z.object({ 回合: z.number().int().positive(), 战报: 回合战报 })).optional(),
  战报: 回合战报,
}).optional().catch(undefined);

const 修炼 = z.object({
  功法品级: z.enum(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS']).optional(),
  上次突破日: z.number().int().nonnegative().optional(),
  来源: z.array(z.string()).prefault([]),
  已学功法: z.record(z.string(), z.object({ 品级: z.string(), 来源: z.string() })).optional(),
  契机: z.record(z.string(), z.object({
    等级: z.enum(['普通', '重大', '罕见', '唯一']), 名称: z.string(),
    来源: z.string().optional(), 楼层: z.number().int().nonnegative().optional(),
  })).prefault({}),
  最近结算: z.object({
    编号: z.string(), 主角: z.enum(['陆知行', '季伯常']), 动作: z.string(), 事实: z.string(),
    骰点: z.number().int().min(1).max(100).optional(), 成功率: z.number().int().optional(),
    楼层: z.number().int().nonnegative().optional(), 页: z.number().int().nonnegative().optional(),
    续写: flag(false), 正文: z.string().optional(),
  }).optional(),
}).optional().catch(undefined);

// ---------- 十、注册 ----------
export const Schema = z.object({
  全局, 开局, 世界, 聚落,
  人物: record(人物).transform(表 => {
    for (const [名, 人] of Object.entries(表)) {
      if (!使用衣着记录(名, 人.性别)) { delete 人.外在.衣着; delete 人.外在._衣着旧记录; }
    }
    return 表;
  }),                                        // 键 = 姓名
  物资, 势力, 通讯, 委托, 记录, 战斗, 修炼,
});
