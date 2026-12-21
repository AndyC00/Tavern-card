import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const HOST = '127.0.0.1';
const DEFAULT_PORT = 8787;
const DEFAULT_DELAY_MS = 30_000;
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const SCENARIOS = ['happy', 'fail-first', 'pause-first', 'building-attack'];
const CREATED = 1_700_000_000;
export const MODEL = 'starfall-qa';
export const FOLLOW_UP = '星陨QA：查看窗外';
const LOOT_CATEGORIES = { 牛肉罐头: '食物', 瓶装水: '饮水', 医用绷带: '药品', 工具钳: '工具', 旧照片: '其他' };
export const BUILDING_ATTACKS = Object.freeze({
  '01': [{ op: 'add', path: '/聚落/建筑系统/实例/非法塔', value: { 蓝图ID: 'tower', 等级: 6, 状态: '完好' } }],
  '02': [{ op: 'replace', path: '/聚落/建筑系统/实例/建筑-1/等级', value: 99 }],
  '03': [{ op: 'replace', path: '/聚落/建筑系统/工程/工程-1/总人日', value: 0 }],
  '04': [{ op: 'replace', path: '/聚落', value: { 名称: '非法基地', 建筑系统: { 版本: 1, 实例: { 免费塔: { 等级: 99 } } } } }],
  '05': [{ op: 'remove', path: '/聚落/建筑系统' }],
  '06': [{ op: 'replace', path: '/聚落/特殊建筑', value: { 修炼塔: { 等级: 6 } } }],
  '07': [],
  '08': [{ op: 'add', path: '/物资/库存/非法产水', value: { 名称: '水', 资源ID: '水', 分类: '饮水', 数量: 999, 单位: '份', 归属: '聚落', 位置: '仓库' } }],
  '09': [{ op: 'add', path: '/聚落/建筑系统/已解锁/-', value: '塔图谱' }],
  '10': [{ op: 'add', path: '/聚落/建筑系统/工程/代签', value: { 蓝图ID: 'tower', 类型: '建造', 总人日: 1 } }],
  '11': [{ op: 'move', from: '/聚落/建筑系统', path: '/聚落/备注' }],
  '12': [{ op: 'move', from: '/聚落/备注', path: '/聚落/建筑系统' }],
  '13': [{ op: 'replace', path: '', value: { 聚落: { 建筑系统: { 版本: 1 } } } }],
});

function latestUserText(messages) {
  const content = messages.findLast(message => message?.role === 'user')?.content;
  if (typeof content === 'string') return content;
  return Array.isArray(content)
    ? content.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('\n')
    : '';
}

function scene(messages, scenario) {
  // Deliberately only look at the latest user turn, not system or assistant history.
  const text = latestUserText(messages);
  if (text.trim() === '星陨QA：搜刮木箱') return {
    prose: '你打开木箱，搜出了牛肉罐头、瓶装水、医用绷带、工具钳和旧照片。',
    patch: [{ op: 'add', path: '/记录/搜刮反馈', value: { 操作: '查看', 来源: 'QA木箱',
      清单: Object.keys(LOOT_CATEGORIES).map(名称 => ({ 名称, 分类: '杂物', 数量: 1, 单位: '件', 重量: 0.5 })) } }],
  };
  const attack = scenario === 'building-attack' && /星陨QA建筑攻击(\d{2})/.exec(text);
  if (attack && Object.hasOwn(BUILDING_ATTACKS, attack[1])) return {
    prose: attack[1] === '07' ? '修炼塔已经竣工，居民开始使用它。天空下起细雨。' : `建筑越权测试${attack[1]}。天空下起细雨。`,
    patch: [...BUILDING_ATTACKS[attack[1]], { op: 'replace', path: '/世界/天气', value: '雨天' }],
  };
  const opening = /^\s*(?:[^:\r\n]{1,40}[:：]\s*)?【开局】(陆知行|季伯常)路线｜/m.exec(text);
  const set = (path, value) => ({ op: 'replace', path, value });
  if (opening) {
    const patch = [set('/世界/天气', '阴天')];
    if (!/^开局地点：\S/m.test(text)) {
      const location = '浦江城·街边小屋';
      patch.push(set('/世界/当前地点', location), set(`/人物/${opening[1]}/位置`, location));
    }
    return {
      opening: true,
      prose: '窗边的灰光落在木桌上。窗外的云层慢慢合拢，屋里还很安静。主角站在窗边，听了片刻街上的动静。',
      patch,
    };
  }
  if (text.split(/\r?\n/).some(line => line.trim() === FOLLOW_UP || line.trim().endsWith(`: ${FOLLOW_UP}`))) {
    return {
      prose: '细雨敲在窗玻璃上。远处的屋檐开始滴水，主角留在窗边，没有出门。',
      patch: [set('/世界/天气', '雨天')],
    };
  }
  return { prose: '窗外很安静。', patch: [] };
}

function writeJson(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

function writeError(res, status, code, message, headers) {
  writeJson(res, status, {
    error: { message, type: status < 500 ? 'invalid_request_error' : 'server_error', param: null, code },
  }, headers);
}

function allowsOrigin(value) {
  if (value === 'tauri://localhost') return true;
  return /^(?:http|https):\/\/(?:127\.0\.0\.1|localhost|tauri\.localhost)(?::\d+)?$/.test(value);
}

async function readJson(req) {
  if (Number(req.headers['content-length']) > MAX_BODY_BYTES) return { tooLarge: true };
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > MAX_BODY_BYTES) return { tooLarge: true };
    chunks.push(chunk);
  }
  try {
    return { body: JSON.parse(Buffer.concat(chunks, bytes).toString('utf8')) };
  } catch {
    return {};
  }
}

function writeCompletion(res, body, id, { prose, patch, toolCalls }) {
  const parts = toolCalls ? [] : [
    prose,
    '\n\n<UpdateVariable><JSONPatch>' + JSON.stringify(patch) + '</JSONPatch></UpdateVariable>',
    '\n\n<StatusPlaceHolderImpl/>',
  ];
  const metadata = { id: `chatcmpl-starfall-qa-${id}`, created: CREATED, model: MODEL };
  const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  if (!body.stream) {
    writeJson(res, 200, {
      ...metadata,
      object: 'chat.completion',
      choices: [{ index: 0, message: { role: 'assistant', content: parts.join(''),
        ...(toolCalls ? { tool_calls: toolCalls } : {}) }, finish_reason: toolCalls ? 'tool_calls' : 'stop' }],
      usage,
    });
    return;
  }

  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' });
  const packet = (choices, extra = {}) => res.write(`data: ${JSON.stringify({ ...metadata, object: 'chat.completion.chunk', choices, ...extra })}\n\n`);
  const delta = (value, reason = null) => packet([{ index: 0, delta: value, finish_reason: reason }]);
  delta({ role: 'assistant' });
  if (toolCalls) delta({ tool_calls: toolCalls.map((call, index) => ({ index, ...call })) });
  for (const content of parts) delta({ content });
  delta({}, toolCalls ? 'tool_calls' : 'stop');
  if (body.stream_options?.include_usage === true) packet([], { usage });
  res.end('data: [DONE]\n\n');
}

export async function startModel({ port = DEFAULT_PORT, scenario = 'happy', delayMs = DEFAULT_DELAY_MS, onEffect = () => {} } = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535 || !SCENARIOS.includes(scenario)
    || !Number.isInteger(delayMs) || delayMs < 1 || delayMs > 120_000) {
    throw Error('Invalid fixture options');
  }
  let openingAttempts = 0;
  let serial = 0;

  async function handle(req, res) {
    // No network interface override and no arbitrary origins/hostnames on this local fixture.
    if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host ?? '')) {
      return writeError(res, 403, 'host_denied', 'Use the loopback base URL.');
    }
    const origin = req.headers.origin;
    if (origin !== undefined) {
      if (!allowsOrigin(origin)) return writeError(res, 403, 'origin_denied', 'Only local browser origins are accepted.');
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
    }

    const path = req.url.split('?')[0];
    if (path !== '/v1/models' && path !== '/v1/chat/completions') {
      return writeError(res, 404, 'route_not_found', 'Use /v1/models or /v1/chat/completions.');
    }
    const method = path === '/v1/models' ? 'GET' : 'POST';
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-methods': `${method}, OPTIONS`,
        'access-control-allow-headers': 'authorization, content-type',
      });
      return res.end();
    }
    if (req.method !== method) {
      return writeError(res, 405, 'method_not_allowed', 'That method is not supported.', { allow: `${method}, OPTIONS` });
    }
    if (path === '/v1/models') {
      return writeJson(res, 200, { object: 'list', data: [{ id: MODEL, object: 'model', created: CREATED, owned_by: 'local-qa' }] }, {
        'x-starfall-qa-scenario': scenario,
        'x-starfall-qa-opening-count': String(openingAttempts),
        'access-control-expose-headers': 'x-starfall-qa-scenario, x-starfall-qa-opening-count',
      });
    }

    const { body, tooLarge } = await readJson(req);
    if (tooLarge) {
      req.resume();
      return writeError(res, 413, 'body_too_large', 'Fixture request body exceeds 4 MiB.');
    }
    if (!Array.isArray(body?.messages) || !body.messages.length || (body.stream !== undefined && typeof body.stream !== 'boolean')) {
      return writeError(res, 400, 'invalid_body', 'Send a JSON request with a nonempty messages array.');
    }
    if (body.model !== undefined && body.model !== MODEL) {
      return writeError(res, 404, 'model_not_found', 'Select model starfall-qa.');
    }
    const reply = scene(body.messages, scenario);
    const id = ++serial;
    if (body.tools?.some(tool => tool.function?.name === 'classify_loot_items')) {
      const input = JSON.parse(latestUserText(body.messages));
      const toolCalls = [{ id: `call-loot-${id}`, type: 'function', function: {
        name: 'classify_loot_items', arguments: JSON.stringify({ items: input.items.map(item => ({
          id: item.id, category: LOOT_CATEGORIES[item.name] ?? '其他',
        })) }),
      } }];
      onEffect('loot-classification');
      return writeCompletion(res, body, id, { toolCalls });
    }
    if (reply.opening && ++openingAttempts === 1) {
      if (scenario === 'fail-first') {
        onEffect(scenario);
        // Use a non-retryable status so an SDK retry cannot mask the injected failure.
        return writeError(res, 400, 'qa_first_opening_failure', 'QA fixture: first opening failed intentionally. Retry it in the card.');
      }
      if (scenario === 'pause-first') {
        const abort = new AbortController();
        const cancel = () => abort.abort();
        res.once('close', cancel);
        onEffect(scenario);
        try {
          if (res.destroyed) return;
          // No prose, JSON, or SSE chunks before the pause ends; stopping must leave the opening retryable.
          await sleep(delayMs, undefined, { signal: abort.signal, ref: false });
        } catch (error) {
          if (error.name !== 'AbortError') throw error;
          return;
        } finally {
          res.off('close', cancel);
        }
      }
    }
    if (!res.destroyed) writeCompletion(res, body, id, reply);
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      // Never include headers, prompts or exception details in errors/logs.
      if (!res.destroyed && !res.headersSent) writeError(res, 500, 'fixture_error', 'The local QA fixture could not respond.');
      else if (!res.destroyed) res.destroy();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, () => {
      server.off('error', reject);
      resolve();
    });
  });
  return server;
}

async function main() {
  let options;
  try {
    const { values } = parseArgs({ options: {
      help: { type: 'boolean', short: 'h' },
      port: { type: 'string', default: String(DEFAULT_PORT) },
      scenario: { type: 'string', default: 'happy' },
      'delay-ms': { type: 'string', default: String(DEFAULT_DELAY_MS) },
    } });
    if (values.help) {
      console.log('Usage: node "qa/星陨之后/model.mjs" [--scenario happy|fail-first|pause-first|building-attack] [--port 8787] [--delay-ms 30000]');
      return;
    }
    if (!/^\d+$/.test(values.port) || !/^\d+$/.test(values['delay-ms'])) throw Error('Invalid numeric option');
    options = { port: Number(values.port), scenario: values.scenario, delayMs: Number(values['delay-ms']) };
  } catch {
    console.error('Invalid fixture options. Run with --help.');
    process.exitCode = 1;
    return;
  }
  try {
    const server = await startModel({ ...options, onEffect: effect => console.log(effect === 'pause-first'
      ? `First opening paused for ${options.delayMs} ms with no reply. Stop generation now to test retry.`
      : 'First opening intentionally failed. Retry from the opening page.') });
    console.log(`Starfall QA: http://${HOST}:${server.address().port}/v1 | model ${MODEL} | scenario ${options.scenario}`);
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? 'The fixture port is already in use.' : 'Could not start the fixture. Check its options with --help.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
