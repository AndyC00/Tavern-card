export type 远程写真 = { 来源: 'github'; 路径: string; 链接: string };

const 图片扩展名 = /\.(png|jpe?g|webp|gif|avif|bmp|apng)$/i;
const 自然序 = new Intl.Collator('zh-CN', { numeric: true });

export function 建立人物图片索引(数据: { sha: string; truncated: boolean; tree: { path: string; type: string }[] }) {
  if (数据.truncated) throw Error('Incomplete tree');
  const 索引 = new Map<string, 远程写真[]>();
  for (const 项 of 数据.tree) {
    const 段 = 项.path.split('/');
    if (项.type !== 'blob' || 段[0] !== '人物头像' || 段.length < 3 || !图片扩展名.test(项.path)) continue;
    const 名 = 段[1];
    const 图: 远程写真 = { 来源: 'github', 路径: 项.path,
      链接: `https://raw.githubusercontent.com/AndyC00/Tavern-card/${encodeURIComponent(数据.sha)}/${段.map(encodeURIComponent).join('/')}` };
    if (!索引.has(名)) 索引.set(名, []);
    索引.get(名)!.push(图);
  }
  for (const 列 of 索引.values()) 列.sort((a, b) => 自然序.compare(a.路径.split('/').at(-1)!, b.路径.split('/').at(-1)!)
    || 自然序.compare(a.路径, b.路径) || (a.路径 < b.路径 ? -1 : a.路径 > b.路径 ? 1 : 0));
  return 索引;
}

// 只缓存目录、URL 与加载结果，不持有解码后的图片或远程 Blob。
export function 创建人物图片资源(环境 = window, 超时 = 10000) {
  let 目录请求: Promise<void> | undefined, 索引 = new Map<string, 远程写真[]>(), 销毁 = false;
  const 成功 = new Set<string>(), 失败 = new Set<string>(), 读取中 = new Map<string, Promise<boolean>>();
  const 取消 = new Set<() => void>();
  const 读取资源 = async <T>(地址: string, 解析: (响应: Response) => Promise<T>, cache: RequestCache) => {
    const 控制 = new AbortController(), 停止 = () => 控制.abort();
    取消.add(停止);
    const 定时 = setTimeout(停止, 超时);
    try {
      if (销毁) throw Error('disposed');
      const 响应 = await 环境.fetch(地址, { signal: 控制.signal, credentials: 'omit', cache });
      if (!响应.ok) throw Error(String(响应.status));
      return await 解析(响应);
    } finally { clearTimeout(定时); 取消.delete(停止); }
  };
  const 读取图片目录 = () => 目录请求 ??= 读取资源(
    'https://api.github.com/repos/AndyC00/Tavern-card/git/trees/main?recursive=1',
    async 响应 => 建立人物图片索引(await 响应.json()), 'no-cache',
  ).then(新索引 => { if (!销毁) 索引 = 新索引; }).catch(() => { /* 读取失败保留本地相册。 */ });
  const 获取人物图片 = (名: string) => (索引.get(名) || []).filter(图 => !失败.has(图.链接));
  const 加载远程图片 = (图: 远程写真): Promise<boolean> => {
    const 链接 = 图.链接;
    if (销毁 || 失败.has(链接)) return Promise.resolve(false);
    if (成功.has(链接)) return Promise.resolve(true);
    if (读取中.has(链接)) return 读取中.get(链接)!;
    const 请求 = new Promise<boolean>(resolve => {
      const 图片 = new 环境.Image();
      let 完成 = false;
      const 结束 = (有效: boolean) => {
        if (完成) return;
        完成 = true;
        clearTimeout(定时); 取消.delete(停止);
        图片.removeAttribute('src');
        if (!销毁) (有效 ? 成功 : 失败).add(链接);
        resolve(有效 && !销毁);
      };
      const 停止 = () => 结束(false), 定时 = setTimeout(停止, 超时);
      取消.add(停止);
      图片.src = 链接;
      图片.decode().then(() => 结束(true), 停止);
    }).finally(() => 读取中.delete(链接));
    读取中.set(链接, 请求);
    return 请求;
  };
  const 获取默认头像 = async (名: string) => {
    await 读取图片目录();
    for (const 图 of 获取人物图片(名)) if (await 加载远程图片(图)) return 图.链接;
    return '';
  };
  return {
    读取图片目录, 获取人物图片, 加载远程图片, 获取默认头像,
    取头像副本: (图: 远程写真) => 读取资源(图.链接, 响应 => 响应.blob(), 'force-cache'),
    已加载: (图: 远程写真) => 成功.has(图.链接),
    销毁: () => { 销毁 = true; for (const 停止 of [...取消]) 停止(); 索引.clear(); 成功.clear(); 失败.clear(); 读取中.clear(); },
  };
}
