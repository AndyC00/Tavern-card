// @inline-module
export function 使用衣着记录(名: string, 性别: unknown) {
  if (性别 === '女') return true;
  return 性别 !== '男' && !['陆知行', '季伯常', '赵德华', '沈峥'].includes(名);
}
