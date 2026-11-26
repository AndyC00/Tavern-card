export function 单一名分伴侣(值: unknown): string | undefined {
  if (typeof 值 !== 'string' || /^\s*[\[{]/u.test(值)) return undefined;
  const 姓名 = [...new Set(值.split(/[、,，;；／/|\r\n]+/).map(项 => 项.trim()).filter(项 => 项 && 项 !== '无'))];
  return 姓名.length <= 1 ? 姓名[0] ?? '无' : undefined;
}

export function 校验女性名分伴侣(姓名: string, 值: unknown) {
  const 伴侣 = 单一名分伴侣(值);
  if (伴侣 === undefined) throw Error(`${姓名}的名分伴侣最多一人，请只保留一个姓名。`);
  return 伴侣;
}
