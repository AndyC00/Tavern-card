export const 衣着部位 = ['上身', '下身', '内衣', '袜鞋'] as const;
type 部位 = (typeof 衣着部位)[number];

const 衣着别名: Record<部位, string[]> = {
  上身: ['上身', '上装', '上衣'],
  下身: ['下身', '下装'],
  内衣: ['内衣', '文胸', '胸罩', '内裤'],
  袜鞋: ['袜鞋', '鞋袜', '袜子', '鞋子', '袜', '鞋'],
};
const 已知衣着标签 = Object.values(衣着别名).flat();
const 衣着分隔 = /[\r\n｜|]+/g;
const 衣着字典 = (值: unknown): 值 is Record<string, unknown> => Boolean(值 && typeof 值 === 'object' && !Array.isArray(值));

function 读衣着JSON(值: string): unknown {
  const 文 = 值.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
  if (/^[{\["]/.test(文)) {
    try { return JSON.parse(文); } catch { /* 旧记录也可能是带标签的普通文本 */ }
  }
  return 文;
}

function 衣着文字(值: unknown): string {
  if (typeof 值 === 'string') {
    const 原 = 读衣着JSON(值);
    if (typeof 原 !== 'string') return 衣着文字(原);
    return 原.trim().replace(衣着分隔, '、');
  }
  if (Array.isArray(值)) return 值.map(衣着文字).filter(Boolean).join('、');
  if (衣着字典(值)) return Object.entries(值).map(([键, 项]) => {
    const 文 = 衣着文字(项);
    return 文 ? `${键.replace(衣着分隔, '、')}：${文}` : '';
  }).filter(Boolean).join('、');
  return typeof 值 === 'number' ? String(值) : '';
}

function 旧衣着标签(原: string): Record<string, string> {
  const 匹配 = [...原.matchAll(new RegExp(`(?:^|[\\s,，、;；|｜{])[\\s"“']*(${已知衣着标签.join('|')})["”']*\\s*[:：=]\\s*`, 'g'))];
  return Object.fromEntries(匹配.map((项, i) => [
    项[1],
    原.slice(项.index + 项[0].length, 匹配[i + 1]?.index).replace(/^[\s"“']+|[\s,，、;；|｜}"”']+$/g, ''),
  ]));
}

export function 规范外在(值: unknown) {
  const { _衣着旧记录: 历史, ...外在 } = 衣着字典(值) ? 值 : {};
  const 原 = typeof 外在.衣着 === 'string' ? 读衣着JSON(外在.衣着) : 外在.衣着;
  const 字段 = 衣着字典(原) ? 原 : typeof 原 === 'string' ? 旧衣着标签(原) : {};
  const 衣着 = { 上身: '', 下身: '', 内衣: '', 袜鞋: '' };
  for (const 部位 of 衣着部位) {
    const 记录 = 衣着别名[部位].map(键 => 衣着文字(字段[键])).filter(Boolean);
    衣着[部位] = [...new Set(记录)].join('、');
  }

  const 未归类 = 衣着字典(原)
    ? Object.fromEntries(Object.entries(原).filter(([键]) => !已知衣着标签.includes(键)))
    : Object.values(衣着).some(Boolean) ? undefined : 原;
  const 旧衣着 = 衣着文字(未归类) || 衣着文字(历史);
  return { ...外在, 衣着, ...(旧衣着 ? { _衣着旧记录: 旧衣着 } : {}) };
}
