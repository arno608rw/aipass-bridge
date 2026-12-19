import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { startBridge, FakeExtension, waitFor } from './harness.mjs';

const key = randomUUID();
const extensionKey = randomUUID();
const headers = { authorization: 'Bearer ' + key, 'content-type': 'application/json' };
let bridge;
before(async () => {
  bridge = await startBridge({
    AIPASS_CUSTOM_MODE: '1',
    AIPASS_API_KEY: key,
    AIPASS_EXTENSION_KEY: extensionKey,
    AIPASS_CONVERSATION_ID: 'pinned',
  });
});
after(() => bridge.stop());
const post = (body = {}, signal) =>
  fetch(bridge.base + '/v1/chat/completions', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({ model: 'aipass/demo', messages: [{ role: 'user', content: 'hello' }], ...body }),
  });
async function connect(t, onChat) {
  const ext = await new FakeExtension(bridge.base, { onChat, extensionKey }).connect();
  t.after(() => ext.disconnect());
  return ext;
}
test('G9 requires authorization and limits status data', async () => {
  for (const path of ['/v1/models', '/ext/reload', '/config', '/v1/chat/completions']) {
    const res = await fetch(bridge.base + path, {
      method: 'POST',
      headers: { authorization: 'Bearer wrong' },
    });
    assert.equal(res.status, 401);
  }
  assert.equal((await fetch(bridge.base + '/status').then((r) => r.json())).conversation, undefined);
  assert.equal((await post({ stream: 'false' })).status, 400);
  assert.ok(!bridge.logText().includes(key));
});
test('G9 isolates requests even with a pinned conversation', async (t) => {
  const ext = await connect(t);
  for (const content of ['private-first', 'second']) {
    const body = await (await post({ messages: [{ role: 'user', content }] })).json();
    assert.equal(body.choices[0].message.content, 'ok');
    assert.equal(body.model, 'demo');
  }
  assert.equal(ext.created.length, 2);
  assert.ok(ext.created.every((j) => j.temporary));
  assert.ok(ext.chats.every((j) => j.temporary && j.conversationId !== 'pinned'));
  assert.ok(!ext.chats[1].text.includes('private-first'));
});
test('G2 sends live SSE before completion and closes once', async (t) => {
  let finish;
  await connect(t, async (_, e) => {
    finish = e.done;
    await e.text('live');
  });
  const reader = (await post({ stream: true })).body.pipeThrough(new TextDecoderStream()).getReader();
  let data = '';
  while (!data.includes('live')) {
    const chunk = await reader.read();
    assert.ok(!chunk.done);
    data += chunk.value;
  }
  await finish();
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    data += chunk.value;
  }
  assert.match(data, /"finish_reason":"stop"/);
  assert.equal(data.split('[DONE]').length, 2);
});
test('G4 buffers split tool JSON and emits indexed OpenAI deltas', async (t) => {
  await connect(t, async (_, e) => {
    await e.text('{"tool_calls":[');
    await e.text('{"name":"lookup","arguments":{}}]}');
    await e.done();
  });
  const tools = [{ type: 'function', function: { name: 'lookup', parameters: { type: 'object' } } }];
  const data = await (await post({ tools, stream: true, tool_choice: 'required' })).text();
  const frames = data
    .split('\n')
    .filter((l) => l.startsWith('data: {'))
    .map((l) => JSON.parse(l.slice(6)).choices[0]);
  assert.equal(frames.length, 3);
  assert.equal(frames[1].delta.tool_calls[0].index, 0);
  assert.equal(frames[1].delta.tool_calls[0].function.arguments, '{}');
  assert.equal(frames[2].finish_reason, 'tool_calls');
});
test('G9 queues concurrent requests and frees the slot after cancellation', async (t) => {
  const ext = await connect(t, async () => {});
  const controller = new AbortController();
  const response = await post({ stream: true }, controller.signal);
  await waitFor(() => ext.chats.length === 1);
  const queued = post({ messages: [{ role: 'user', content: 'other' }] });
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(ext.chats.length, 1);
  ext.onChat = async (_, e) => {
    await e.text('other');
    await e.done();
  };
  controller.abort();
  await response.body.cancel().catch(() => {});
  assert.equal((await (await queued).json()).choices[0].message.content, 'other');
  assert.ok(!ext.chats[1].text.includes('hello'));
  ext.onChat = async (_, e) => {
    await e.text('ok');
    await e.done();
  };
  assert.equal((await post()).status, 200);
});
test('G1 returns model list and redacts upstream errors', async (t) => {
  await connect(t, async (_, e) => e.error('sensitive diagnostic'));
  const models = await fetch(bridge.base + '/v1/models', { headers }).then((r) => r.json());
  assert.ok(models.data.length);
  const res = await post();
  assert.equal(res.status, 502);
  assert.doesNotMatch(await res.text(), /sensitive/);
  const stream = await (await post({ stream: true })).text();
  assert.match(stream, /upstream_error/);
  assert.doesNotMatch(stream, /sensitive/);
  assert.ok(stream.endsWith('data: [DONE]\n\n'));
});

test('G2 identifies estimated usage in JSON and the final SSE usage frame', async (t) => {
  await connect(t);
  const { usage } = await (await post()).json();
  assert.equal(usage.estimated, true);
  assert.equal(usage.total_tokens, usage.prompt_tokens + usage.completion_tokens);
  const data = await (await post({ stream: true, stream_options: { include_usage: true } })).text();
  const frame = JSON.parse(data.trim().split('\n\n').at(-2).slice(6));
  assert.deepEqual(frame.choices, []);
  assert.deepEqual(frame.usage, usage);
});

test('G9 checks browser origins, transport, readiness and duplicate keys', async (t) => {
  assert.equal((await fetch(bridge.base + '/ready')).status, 503);
  assert.equal((await fetch(bridge.base + '/ext/events', { headers })).status, 401);
  assert.equal((await fetch(bridge.base + '/v1/models', { headers })).status, 503);
  const ext = await connect(t);
  assert.equal((await fetch(bridge.base + '/ready')).status, 200);
  for (const route of ['/ext/events', '/v1/models']) {
    assert.equal(
      (await fetch(bridge.base + route, { headers: { ...headers, origin: 'https://invalid.example' } }))
        .status,
      403,
    );
  }
  const send = () =>
    fetch(bridge.base + '/v1/chat/completions', {
      method: 'POST',
      headers: { ...headers, 'idempotency-key': 'test-id' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'test' }] }),
    });
  assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 409);
  assert.equal(ext.chats.length, 1);
});
test('G10 no retry after 429 and cooldown advertised', async (t) => {
  const ext = await connect(t, async (_, e) => e.error('HTTP 429'));
  for (let i = 0; i < 2; i++) {
    const res = await post();
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get('retry-after')) > 0);
  }
  assert.equal(ext.chats.length, 1);
});

test('G10 idle timeout, recovery, bounded queue and graceful shutdown', async (t) => {
  const local = await startBridge({
    AIPASS_CUSTOM_MODE: '1',
    AIPASS_API_KEY: key,
    AIPASS_IDLE_TIMEOUT_MS: '300',
  });
  t.after(() => local.stop());
  const ext = await new FakeExtension(local.base, { extensionKey: key, onChat: async () => {} }).connect();
  const send = () =>
    fetch(local.base + '/v1/chat/completions', {
      method: 'POST',
      headers,
      body: JSON.stringify({ messages: [{ role: 'user', content: 'test' }] }),
    });
  const first = send();
  await waitFor(() => ext.chats.length === 1);
  ext.onChat = async (_, e) => {
    await e.text('ok');
    await e.done();
  };
  const rest = await Promise.all(Array.from({ length: 5 }, send));
  assert.equal((await first).status, 502);
  assert.deepEqual(rest.map((r) => r.status).sort(), [200, 200, 200, 200, 429]);
  for (let i = 0; i < 20; i++) assert.equal((await send()).status, 200);
  assert.equal((await fetch(local.base + '/status').then((r) => r.json())).activeJobs, 0);
  await ext.disconnect();
  // Windows terminates the process immediately on SIGTERM.
  if (process.platform !== 'win32') assert.equal(await local.shutdown(), 0);
});
