import assert from 'node:assert/strict';
import { request } from 'node:http';
import test from 'node:test';
import { FOLLOW_UP, MODEL, startModel, BUILDING_ATTACKS } from './model.mjs';

const OPENING = '【开局】陆知行路线｜灾变前一天（第 0 天）\n同行：无人\n请写下这一局的第一幕。';

async function fixture(t, options) {
  const server = await startModel({ port: 0, ...options });
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  assert.equal(server.address().address, '127.0.0.1');
  const base = `http://127.0.0.1:${server.address().port}/v1`;
  const chat = (messages, extra, signal) => fetch(`${base}/chat/completions`, {
    method: 'POST', body: JSON.stringify({ model: MODEL, messages, ...extra }),
    headers: { 'content-type': 'application/json', authorization: 'Bearer local-qa' }, signal,
  });
  return { base, chat };
}

const user = content => ({ role: 'user', content });

test('搜刮夹具先交清单，再以函数调用返回编号和分类', async t => {
  const { chat } = await fixture(t, {});
  const { patch } = parseReply(await nonStreaming(await chat([user('星陨QA：搜刮木箱')])));
  assert.equal(patch[0].path, '/记录/搜刮反馈');
  assert.equal(patch[0].value.清单.length, 5);
  const response = await chat([user(JSON.stringify({ items: [{ id: 'L1', name: '牛肉罐头' }, { id: 'L2', name: '旧照片' }] }))],
    { tools: [{ type: 'function', function: { name: 'classify_loot_items' } }], tool_choice: 'required' });
  const result = await response.json();
  assert.equal(result.choices[0].finish_reason, 'tool_calls');
  const call = result.choices[0].message.tool_calls[0];
  assert.equal(call.function.name, 'classify_loot_items');
  assert.deepEqual(JSON.parse(call.function.arguments).items, [{ id: 'L1', category: '食物' }, { id: 'L2', category: '其他' }]);
});

test('building attack fixture emits each requested attack plus a legal weather update', async t => {
  const { chat } = await fixture(t, { scenario: 'building-attack' });
  for (const [id, attack] of Object.entries(BUILDING_ATTACKS)) {
    const reply = await nonStreaming(await chat([user('星陨QA建筑攻击' + id)]));
    const { patch } = parseReply(reply);
    assert.deepEqual(patch.slice(0, -1), attack);
    assert.deepEqual(patch.at(-1), { op: 'replace', path: '/世界/天气', value: '雨天' });
  }
});

function parseReply(content) {
  const match = /^([^<]+)\n\n<UpdateVariable><JSONPatch>([^<]+)<\/JSONPatch><\/UpdateVariable>\n\n<StatusPlaceHolderImpl\/>$/.exec(content);
  assert.ok(match, 'raw reply contains prose, a JSON patch and the status placeholder');
  return { prose: match[1], patch: JSON.parse(match[2]) };
}

async function nonStreaming(response) {
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^application\/json/);
  const result = await response.json();
  assert.equal(result.object, 'chat.completion');
  assert.match(result.id, /^chatcmpl-starfall-qa-\d+$/);
  assert.equal(result.model, MODEL);
  assert.equal(result.choices[0].finish_reason, 'stop');
  assert.equal(result.choices[0].message.role, 'assistant');
  return result.choices[0].message.content;
}

async function streamText(response) {
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  const lines = (await response.text()).trimEnd().split('\n\n');
  assert.equal(lines.pop(), 'data: [DONE]');
  const packets = lines.map(line => {
    assert.ok(line.startsWith('data: '));
    const packet = JSON.parse(line.slice(6));
    assert.equal(packet.object, 'chat.completion.chunk');
    assert.equal(packet.model, MODEL);
    return packet;
  });
  assert.ok(packets.every(packet => packet.id === packets[0].id));
  assert.equal(packets[0].choices[0].delta.role, 'assistant');
  assert.equal(packets.findLast(packet => packet.choices.length).choices[0].finish_reason, 'stop');
  return { content: packets.map(packet => packet.choices[0]?.delta.content ?? '').join(''), packets };
}

test('lists the fixture model on loopback and authorizes local Tauri preflight', async t => {
  const { base } = await fixture(t);
  const response = await fetch(`${base}/models`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-starfall-qa-scenario'), 'happy');
  assert.equal(response.headers.get('x-starfall-qa-opening-count'), '0');
  const models = await response.json();
  assert.equal(models.object, 'list');
  assert.deepEqual(models.data.map(model => model.id), [MODEL]);
  const headers = { origin: 'tauri://localhost', 'access-control-request-method': 'POST' };
  const preflight = await fetch(`${base}/chat/completions`, { method: 'OPTIONS', headers });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), headers.origin);
  assert.match(preflight.headers.get('access-control-allow-methods'), /POST/);
});

test('opening and follow-up carry deterministic, distinct card patch blocks', async t => {
  const { chat } = await fixture(t);
  const first = await nonStreaming(await chat([user(OPENING)]));
  assert.match(parseReply(first).prose, /^窗边的灰光落在木桌上。/);
  assert.deepEqual(parseReply(first).patch, [
    { op: 'replace', path: '/世界/天气', value: '阴天' },
    { op: 'replace', path: '/世界/当前地点', value: '浦江城·街边小屋' },
    { op: 'replace', path: '/人物/陆知行/位置', value: '浦江城·街边小屋' },
  ]);
  const follow = [user(OPENING), { role: 'assistant', content: first }, user(`QA: ${FOLLOW_UP}`)];
  const next = await nonStreaming(await chat(follow));
  assert.match(parseReply(next).prose, /^细雨敲在窗玻璃上。/);
  assert.deepEqual(parseReply(next).patch, [{ op: 'replace', path: '/世界/天气', value: '雨天' }]);
});

test('reads latest multimodal text and does not echo custom location or use unrelated history', async t => {
  const { chat } = await fixture(t);
  const custom = 'DO-NOT-ECHO-QA-TEST-VALUE';
  const opening = user([{ type: 'text', text: `QA: ${OPENING.replace('陆知行', '季伯常')}\n开局地点：${custom}` }]);
  const content = await nonStreaming(await chat([opening]));
  assert.match(content, /^窗边的灰光落在木桌上。/);
  assert.doesNotMatch(content, new RegExp(custom));
  assert.deepEqual(parseReply(content).patch, [{ op: 'replace', path: '/世界/天气', value: '阴天' }]);
  const other = await nonStreaming(await chat([opening, { role: 'assistant', content: FOLLOW_UP }, user('ping')]));
  assert.deepEqual(parseReply(other).patch, []);
});

test('streams assistant deltas, optional usage and a DONE marker with identical content', async t => {
  const { chat } = await fixture(t);
  const messages = [user(OPENING)];
  const expected = await nonStreaming(await chat(messages));
  const { content, packets } = await streamText(await chat(messages, { stream: true, stream_options: { include_usage: true } }));
  assert.equal(content, expected);
  assert.ok(packets.filter(packet => packet.choices[0]?.delta.content).length > 1);
  assert.equal(packets.at(-1).choices.length, 0);
  assert.equal(packets.at(-1).usage.total_tokens, 0);
});

test('fail-first skips connectivity probes, fails once even in streaming mode and allows retry', async t => {
  const effects = [];
  const { base, chat } = await fixture(t, { scenario: 'fail-first', onEffect: effect => effects.push(effect) });
  const discovery = async () => (await fetch(`${base}/models`)).headers;
  assert.equal((await discovery()).get('x-starfall-qa-scenario'), 'fail-first');
  await nonStreaming(await chat([{ role: 'system', content: OPENING }, user('Hi')]));
  assert.equal((await discovery()).get('x-starfall-qa-opening-count'), '0');
  assert.deepEqual(effects, []);
  const rejected = await chat([user(OPENING)], { stream: true });
  assert.equal(rejected.status, 400);
  assert.match(rejected.headers.get('content-type'), /^application\/json/);
  assert.equal((await rejected.json()).error.code, 'qa_first_opening_failure');
  assert.equal((await discovery()).get('x-starfall-qa-opening-count'), '1');
  assert.deepEqual(effects, ['fail-first']);
  assert.match((await streamText(await chat([user(OPENING)], { stream: true }))).content, /^窗边的灰光落在木桌上。/);
  assert.equal((await discovery()).get('x-starfall-qa-opening-count'), '2');
  assert.deepEqual(effects, ['fail-first']);
});

for (const stream of [false, true]) {
  test(`pause-first withholds all reply bytes and permits retry after cancellation (stream=${stream})`, { timeout: 5_000 }, async t => {
    const { promise: pausing, resolve: notify } = Promise.withResolvers();
    const { chat } = await fixture(t, { scenario: 'pause-first', onEffect: notify });
    const abort = new AbortController();
    t.after(() => abort.abort());
    const pending = chat([user(OPENING)], { stream }, abort.signal);
    // Race against response headers so the assertion does not rely on a timed sleep.
    const [result] = await Promise.race([pausing.then(effect => [effect]), pending.then(response => [response.status])]);
    assert.equal(result, 'pause-first');
    abort.abort();
    await assert.rejects(pending, { name: 'AbortError' });
    const retry = await chat([user(OPENING)], { stream });
    const content = stream ? (await streamText(retry)).content : await nonStreaming(retry);
    assert.match(content, /^窗边的灰光落在木桌上。/);
  });
}

test('pause-first completes after the delay if the client does not stop', async t => {
  const { chat } = await fixture(t, { scenario: 'pause-first', delayMs: 2 });
  assert.match(await nonStreaming(await chat([user(OPENING)])), /^窗边的灰光落在木桌上。/);
});

test('rejects invalid routes, bodies, models, external origins and nonlocal Host headers', async t => {
  const { base, chat } = await fixture(t);
  const post = body => fetch(`${base}/chat/completions`, { method: 'POST', body });
  assert.equal((await fetch(`${base}/unknown`)).status, 404);
  assert.equal((await fetch(`${base}/chat/completions`)).status, 405);
  assert.equal((await post('{')).status, 400);
  assert.equal((await chat([user('ping')], { model: 'DO-NOT-ECHO' })).status, 404);
  assert.equal((await post('x'.repeat(4 * 1024 * 1024 + 1))).status, 413);
  assert.equal((await fetch(`${base}/models`, { headers: { origin: 'https://example.com' } })).status, 403);
  const hostStatus = await new Promise((resolve, reject) => {
    request(`${base}/models`, { headers: { host: 'example.com' } }, response => {
      response.resume();
      resolve(response.statusCode);
    }).on('error', reject).end();
  });
  assert.equal(hostStatus, 403);
});
