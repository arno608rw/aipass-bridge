// Explicit opt-in only. Sends synthetic prompts to a real AiPASS account.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { codingTask } from './agent-sandbox.mjs';
const base = 'http://127.0.0.1:8787';
const apiKey = process.env.AIPASS_API_KEY;
const modelId = process.env.AIPASS_TEST_MODEL;
if (!process.argv[2] || !apiKey || !modelId)
  throw Error('Provide OpenCodex directory, AIPASS_API_KEY and AIPASS_TEST_MODEL');
const src = resolve(process.argv[2], 'src');
const { createOpenAIChatAdapter } = await import(src + '/adapters/openai-chat.ts');
const { createTranslatorBudget } = await import(src + '/lib/translator-budget.ts');
async function request(path, body, auth = true) {
  return fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + apiKey } : {}) },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
  });
}
const ready = await request('/ready');
if (!ready.ok) throw Error('Bridge not ready');
assert.equal((await request('/v1/models', undefined, false)).status, 401);
const models = await (await request('/v1/models')).json();
assert.ok(models.data.some((m) => m.id === modelId));
console.log('G1 discovered requested model');
const adapter = createOpenAIChatAdapter({
  adapter: 'openai-chat',
  authMode: 'key',
  baseUrl: base + '/v1',
  apiKey,
});
const nonce = crypto.randomUUID();
for (const stream of [false, true]) {
  const messages = stream
    ? [{ role: 'user', content: 'Reply only with OK' }]
    : [
        { role: 'system', content: 'Remember this test string ' + nonce },
        { role: 'developer', content: 'Return only the remembered string when asked.' },
        { role: 'user', content: 'What was the string?' },
      ];
  const req = await adapter.buildRequest({ modelId, stream, context: { messages, tools: [] }, options: {} });
  const res = await fetch(req.url, { ...req, redirect: 'error', signal: AbortSignal.timeout(90000) });
  assert.equal(res.status, 200);
  const events = stream
    ? await Array.fromAsync(adapter.parseStream(res, createTranslatorBudget()))
    : await adapter.parseResponse(res, createTranslatorBudget());
  const output = events
    .filter((e) => e.type === 'text_delta')
    .map((e) => e.text)
    .join('')
    .trim();
  assert.ok(output === (stream ? 'OK' : nonce));
  console.log('Adapter text OK', { stream });
}
const tools = [
  {
    type: 'function',
    function: {
      name: 'lookup',
      parameters: {
        type: 'object',
        properties: { id: { type: 'integer' } },
        required: ['id'],
        additionalProperties: false,
      },
    },
  },
];
for (const ids of [[1], [1, 2]]) {
  const res = await request('/v1/chat/completions', {
    model: modelId,
    tools,
    tool_choice: 'required',
    parallel_tool_calls: ids.length > 1,
    messages: [{ role: 'user', content: 'Call lookup once per id in order: ' + ids.join(',') }],
  });
  assert.equal(res.status, 200);
  const [choice] = (await res.json()).choices;
  assert.equal(choice.finish_reason, 'tool_calls');
  const calls = choice.message.tool_calls;
  assert.equal(new Set(calls.map((c) => c.id)).size, ids.length);
  assert.deepEqual(
    calls.map((c) => JSON.parse(c.function.arguments).id),
    ids,
  );
  console.log('Validated live tool calls', ids.length);
}
await codingTask(adapter, createTranslatorBudget, modelId);
