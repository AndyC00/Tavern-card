import assert from 'node:assert/strict';
import test from 'node:test';
import { 创建人物图片资源, 建立人物图片索引 } from '../脚本/状态栏/GitHub人物图片.ts';

const tree = paths => ({ sha: 'revision', truncated: false, tree: paths.map(path => ({ path, type: 'blob' })) });
const 图树 = tree(['人物头像/新人物/10-休息.png', '人物头像/新人物/2-日常.PNG', '人物头像/新人物/目录/1-图 #%.webp',
  '人物头像/新人/1.jpg', '人物头像/README.md', '人物头像/新人物/提示词.md', '人物头像/无人物.png', '其他/新人物/图.png']);
function 环境(数据 = 图树, 解码 = () => Promise.resolve()) {
  const 请求 = [], 图片 = [], 移除 = [];
  return { 请求, 图片, 移除,
    fetch: async (url, options) => { 请求.push({ url, options }); return { ok: true, json: async () => 数据 }; },
    Image: class { set src(url) { this.url = url; 图片.push(url); } decode() { return 解码(this.url); }
      removeAttribute() { 移除.push(this.url); } },
  };
}

test('动态人物、子目录、扩展名、自然排序与 URL 特殊字符', () => {
  const 索引 = 建立人物图片索引(图树);
  assert.deepEqual([...索引.keys()], ['新人物', '新人']);
  const 列 = 索引.get('新人物');
  assert.deepEqual(列.map(x => x.路径.split('/').at(-1)), ['1-图 #%.webp', '2-日常.PNG', '10-休息.png']);
  assert.match(列[0].链接, /revision\/%E4%BA%BA/);
  assert.ok(列[0].链接.endsWith('1-%E5%9B%BE%20%23%25.webp'));
  assert.throws(() => 建立人物图片索引({ ...图树, truncated: true }));
});

test('目录只读一次，头像与相册共享图片请求，不预取其他图片', async () => {
  let 完成;
  const env = 环境(图树, () => new Promise(resolve => { 完成 = resolve; }));
  const 资源 = 创建人物图片资源(env);
  assert.equal(env.请求.length, 0);
  await Promise.all([资源.读取图片目录(), 资源.读取图片目录()]);
  assert.equal(env.请求.length, 1); assert.equal(env.图片.length, 0);
  assert.equal(env.请求[0].options.credentials, 'omit');
  const 图 = 资源.获取人物图片('新人物')[0];
  const a = 资源.加载远程图片(图), b = 资源.加载远程图片(图), c = 资源.获取默认头像('新人物');
  await Promise.resolve();
  assert.equal(a, b); assert.equal(env.图片.length, 1);
  完成(); assert.equal(await a, true); assert.equal(await c, 图.链接);
  await 资源.加载远程图片(图); assert.equal(env.图片.length, 1);
  assert.equal(env.移除.length, 1); 资源.销毁();
});

test('坏图跳过且不重试，头像取第一张有效图，全部失败静默为空', async () => {
  const env = 环境(图树, url => url.includes('2-') ? Promise.resolve() : Promise.reject(Error('bad')));
  const 资源 = 创建人物图片资源(env);
  const url = await 资源.获取默认头像('新人物');
  assert.match(url, /2-/); assert.equal(env.图片.length, 2);
  assert.equal(资源.获取人物图片('新人物').length, 2);
  await 资源.获取默认头像('新人物'); assert.equal(env.图片.length, 2);
  assert.equal(await 资源.获取默认头像('新人'), '');
  assert.deepEqual(资源.获取人物图片('新人'), []);
  资源.销毁();
});

test('403、坏 JSON、截断目录均不重试，重载实例可以读取最新列表', async () => {
  for (const 数据 of [null, { ...图树, truncated: true }]) {
    const env = 环境(数据), 资源 = 创建人物图片资源(env);
    await 资源.读取图片目录(); await 资源.读取图片目录();
    assert.equal(env.请求.length, 1); assert.deepEqual(资源.获取人物图片('新人物'), []);
  }
  let 次数 = 0;
  const 资源 = 创建人物图片资源({ ...环境(), fetch: async () => { 次数++; return { ok: false, status: 403 }; } });
  assert.equal(await 资源.获取默认头像('新人物'), '');
  await 资源.读取图片目录(); assert.equal(次数, 1);
  const 新资源 = 创建人物图片资源(环境(tree(['人物头像/新人物/新图.webp'])));
  await 新资源.读取图片目录(); assert.equal(新资源.获取人物图片('新人物').length, 1);
});

test('目录、图片超时与销毁及时结束，迟到成功不恢复资源', async () => {
  const env = 环境(图树, () => new Promise(() => {}));
  const 资源 = 创建人物图片资源(env, 15);
  await 资源.读取图片目录();
  assert.equal(await 资源.加载远程图片(资源.获取人物图片('新人物')[0]), false);
  const 图 = 资源.获取人物图片('新人物')[0], pending = 资源.加载远程图片(图);
  资源.销毁(); assert.equal(await pending, false); assert.equal(资源.已加载(图), false);
  const 慢 = 创建人物图片资源({ ...环境(), fetch: (_, { signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(Error('aborted')));
  }) }, 15);
  await 慢.读取图片目录(); assert.deepEqual(慢.获取人物图片('新人物'), []);
});
