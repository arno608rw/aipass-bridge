import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareContext, decodeToolReply } from '../bridge/custom-context.mjs';

const messages = ['system', 'developer', 'user'].map((role) => ({ role, content: role }));
const tools = [{ type: 'function', function: { name: 'lookup' } }];
const call = { name: 'lookup', arguments: { key: 'ไทย' } };
const reply = JSON.stringify({ tool_calls: [call] });

test('G3 preserves role order, multipart text and Unicode', () => {
  const content = [{ type: 'text', text: 'ไทย' }];
  const { text } = prepareContext({ messages: [...messages, { role: 'user', content }] });
  assert.deepEqual(JSON.parse(text.split('\n').at(-1)).messages, [
    ...messages,
    { role: 'user', content: 'ไทย' },
  ]);
});
test('G3 rejects oversized and unsupported input', () => {
  for (const content of ['a'.repeat(262144), [{ type: 'image_url' }]]) {
    assert.throws(() => prepareContext({ messages: [{ role: 'user', content }] }));
  }
});
test('G6 correlates function results across turns', () => {
  const answer = decodeToolReply(reply, prepareContext({ messages, tools }));
  const [c] = answer.tool_calls;
  assert.deepEqual(JSON.parse(c.function.arguments), call.arguments);
  const history = [...messages, { role: 'assistant', ...answer }];
  assert.throws(() => prepareContext({ messages: history }));
  history.push({ role: 'tool', tool_call_id: c.id, content: 'result' });
  assert.ok(prepareContext({ messages: history }).text.includes(c.id));
  assert.throws(() => prepareContext({ messages: [...history, history.at(-1)] }));
});
test('G4 enforces tool choice and parallel limits', () => {
  const ctx = prepareContext({ messages, tools, tool_choice: tools[0], parallel_tool_calls: false });
  for (const raw of [
    'bad',
    '{"content":"x"}',
    reply.replace('lookup', 'unknown'),
    JSON.stringify({ tool_calls: [call, call] }),
  ]) {
    assert.throws(() => decodeToolReply(raw, ctx));
  }
  assert.equal(
    decodeToolReply(reply, prepareContext({ messages, tools, tool_choice: 'none' })).content,
    reply,
  );
});

test('G5 validates each parallel call and rejects fabricated results', () => {
  const parameters = {
    type: 'object',
    required: ['key'],
    properties: { key: { type: 'string' } },
    additionalProperties: false,
  };
  const ctx = prepareContext({
    messages,
    tools: [{ type: 'function', function: { name: 'lookup', parameters } }],
    tool_choice: 'required',
  });
  const calls = decodeToolReply(JSON.stringify({ tool_calls: [call, call] }), ctx).tool_calls;
  assert.equal(new Set(calls.map((c) => c.id)).size, 2);
  for (const invalid of [{ arguments: {} }, { arguments: { key: 1 } }, { result: 'fake' }]) {
    assert.throws(() =>
      decodeToolReply(JSON.stringify({ tool_calls: [call, { ...call, ...invalid }] }), ctx),
    );
  }
  assert.throws(() => decodeToolReply('{"content":"hi","tool_results":[]}', ctx));
  assert.throws(() =>
    prepareContext({
      messages,
      tools: [{ type: 'function', function: { name: 'f', parameters: { type: 'bogus' } } }],
    }),
  );
});
